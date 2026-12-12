
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.request import BookRequest
from app.models.request_offer import RequestOffer
from app.models.listing import Listing
from app.models.user import User
from sqlalchemy.dialects.postgresql import insert as pg_insert
from app.models.conversation import Conversation

router = APIRouter(prefix="/requests", tags=["Book Requests"])


class RequestCreate(BaseModel):
    listing_id: int
    message: str | None = Field(default=None, max_length=1000)


class RequestStatusUpdate(BaseModel):
    status: Literal["approved", "rejected"]


class OfferCreate(BaseModel):
    duration_days: int | None = Field(default=None, gt=0, le=3650)
    start_date: date | None = None
    return_date: date | None = None
    exchange_deadline: datetime | None = None
    handover_at: datetime | None = None
    message: str | None = Field(default=None, max_length=1000)


def request_response(request: BookRequest):
    listing = request.listing
    book = listing.book

    return {
        "id": request.id,
        "listing_id": request.listing_id,
        "requester_id": request.requester_id,
        "requester_name": request.requester.full_name,
        "message": request.message,
        "status": request.status,
        "owner_confirmed_completion": request.owner_confirmed_completion,
        "requester_confirmed_completion": request.requester_confirmed_completion,
        "created_at": request.created_at,
        "book": {
            "title": book.title,
            "author": book.author,
            "isbn": book.isbn,
            "publisher": book.publisher,
            "publication_year": listing.publication_year,
            "description": book.description,
        },
        "owner": {
            "id": listing.owner.id,
            "full_name": listing.owner.full_name,
        },
    }

def offer_response(offer: RequestOffer):
    return {
        "id": offer.id,
        "request_id": offer.request_id,
        "proposer_id": offer.proposer_id,
        "duration_days": offer.duration_days,
        "start_date": offer.start_date,
        "return_date": offer.return_date,
        "exchange_deadline": offer.exchange_deadline,
        "handover_at": offer.handover_at,
        "message": offer.message,
        "status": offer.status,
        "created_at": offer.created_at,
    }


def load_request(db: Session, request_id: int):
    return db.scalar(
        select(BookRequest)
        .where(BookRequest.id == request_id)
        .options(
            joinedload(BookRequest.listing).joinedload(Listing.book),
            joinedload(BookRequest.listing).joinedload(Listing.owner),
            joinedload(BookRequest.requester),
        )
    )


def lock_request_context(db: Session, request_id: int):
    """
    ابتدا آگهی و سپس درخواست را قفل می‌کند.
    تمام عملیات حساس روی یک آگهی باید همین ترتیب قفل را رعایت کنند.
    """

    listing_id = db.scalar(
        select(BookRequest.listing_id).where(
            BookRequest.id == request_id
        )
    )

    if listing_id is None:
        raise HTTPException(404, "Request not found")

    listing = db.scalar(
        select(Listing)
        .where(Listing.id == listing_id)
        .with_for_update()
    )

    if listing is None:
        raise HTTPException(404, "Listing not found")

    request = db.scalar(
        select(BookRequest)
        .where(BookRequest.id == request_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )

    if request is None:
        raise HTTPException(404, "Request not found")

    return listing, request


def supersede_pending_offers(
    db: Session,
    listing_id: int,
    accepted_offer_id: int | None = None,
):
    """
    پیشنهادهای در انتظار تمام درخواست‌های یک آگهی را می‌بندد.
    پیشنهاد پذیرفته‌شده، در صورت وجود، دست‌نخورده باقی می‌ماند.
    """

    query = (
        select(RequestOffer)
        .join(BookRequest, RequestOffer.request_id == BookRequest.id)
        .where(
            BookRequest.listing_id == listing_id,
            RequestOffer.status == "pending",
        )
    )

    if accepted_offer_id is not None:
        query = query.where(RequestOffer.id != accepted_offer_id)

    offers = db.scalars(query).all()

    for offer in offers:
        offer.status = "superseded"


def approve_request(
    db: Session,
    listing: Listing,
    request: BookRequest,
    accepted_offer_id: int | None = None,
):
    """
    درخواست انتخاب‌شده را می‌پذیرد و سایر درخواست‌های باز را می‌بندد.
    """

    if listing.status != "available":
        raise HTTPException(
            400,
            "This listing is no longer available",
        )

    if request.status != "pending":
        raise HTTPException(
            400,
            "This request has already been processed",
        )

    request.status = "approved"
    listing.status = "reserved"

    other_requests = db.scalars(
        select(BookRequest).where(
            BookRequest.listing_id == listing.id,
            BookRequest.id != request.id,
            BookRequest.status == "pending",
        )
    ).all()

    for other_request in other_requests:
        other_request.status = "rejected"

    supersede_pending_offers(
        db,
        listing.id,
        accepted_offer_id=accepted_offer_id,
    )


def validate_offer(data: OfferCreate, listing_type: str):
    now = datetime.now(timezone.utc)

    if listing_type == "loan":
        if (
            data.duration_days is None
            or data.start_date is None
            or data.return_date is None
        ):
            raise HTTPException(
                422,
                "Loan offers require duration, start date and return date",
            )

        if data.start_date < date.today():
            raise HTTPException(
                422,
                "Loan start date cannot be in the past",
            )

        if data.return_date <= data.start_date:
            raise HTTPException(
                422,
                "Return date must be after start date",
            )

        actual_duration = (data.return_date - data.start_date).days

        if actual_duration != data.duration_days:
            raise HTTPException(
                422,
                "Duration must match the difference between start and return dates",
            )

        if (
            data.exchange_deadline is not None
            or data.handover_at is not None
        ):
            raise HTTPException(
                422,
                "Exchange deadline is not valid for loan offers",
            )

    elif listing_type == "exchange":
        if (
            data.exchange_deadline is None
            or data.handover_at is None
        ):
            raise HTTPException(
                422,
                "Exchange offers require deadline and handover time",
            )

        if (
            data.duration_days is not None
            or data.start_date is not None
            or data.return_date is not None
        ):
            raise HTTPException(
                422,
                "Loan dates are not valid for exchange offers",
            )

        if (
            data.exchange_deadline.tzinfo is None
            or data.handover_at.tzinfo is None
        ):
            raise HTTPException(
                422,
                "Exchange dates must include a timezone",
            )

        if data.exchange_deadline <= now:
            raise HTTPException(
                422,
                "Exchange deadline must be in the future",
            )

        if data.handover_at <= now:
            raise HTTPException(
                422,
                "Handover time must be in the future",
            )

        if data.handover_at > data.exchange_deadline:
            raise HTTPException(
                422,
                "Handover time cannot be after exchange deadline",
            )

    elif listing_type == "donation":
        if data.handover_at is None:
            raise HTTPException(
                422,
                "Donation offers require a handover time",
            )

        if (
            data.duration_days is not None
            or data.start_date is not None
            or data.return_date is not None
            or data.exchange_deadline is not None
        ):
            raise HTTPException(
                422,
                "Loan and exchange dates are not valid for donation offers",
            )

        if data.handover_at.tzinfo is None:
            raise HTTPException(
                422,
                "Handover time must include a timezone",
            )

        if data.handover_at <= now:
            raise HTTPException(
                422,
                "Handover time must be in the future",
            )



# ثبت درخواست کتاب
@router.post("/", status_code=201)
def create_request(
    data: RequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        # قفل آگهی برای جلوگیری از ثبت درخواست هم‌زمان
        listing = db.scalar(
            select(Listing)
            .where(Listing.id == data.listing_id)
            .with_for_update()
        )

        if not listing or listing.status != "available":
            raise HTTPException(
                404,
                "Listing not found or unavailable",
            )

        if listing.owner_id == current_user.id:
            raise HTTPException(
                400,
                "You cannot request your own listing",
            )

        existing = db.scalar(
            select(BookRequest).where(
                BookRequest.listing_id == data.listing_id,
                BookRequest.requester_id == current_user.id,
                BookRequest.status == "pending",
            )
        )

        if existing:
            raise HTTPException(
                400,
                "You already have a pending request",
            )

        # مرتب‌سازی شناسه‌ها برای جلوگیری از گفت‌وگوی تکراری
        participant_1_id, participant_2_id = sorted(
            (listing.owner_id, current_user.id)
        )

        # ایجاد گفت‌وگو؛ اگر قبلاً وجود داشته باشد، رکورد جدید ساخته نمی‌شود
        db.execute(
            pg_insert(Conversation)
            .values(
                participant_1_id=participant_1_id,
                participant_2_id=participant_2_id,
            )
            .on_conflict_do_nothing(
                constraint="uq_conversations_participants"
            )
        )

        conversation = db.scalar(
            select(Conversation)
            .where(
                Conversation.participant_1_id == participant_1_id,
                Conversation.participant_2_id == participant_2_id,
            )
            .with_for_update()
        )

        if conversation is None:
            raise HTTPException(
                500,
                "Could not create conversation",
            )

        book = listing.book

        request = BookRequest(
            listing_id=data.listing_id,
            requester_id=current_user.id,
            conversation_id=conversation.id,
            message=data.message,
            status="pending",
            book_snapshot={
                "title": book.title,
                "author": book.author,
                "isbn": book.isbn,
                "publisher": book.publisher,
                "publication_year": book.publication_year,
                "description": book.description,
            },
        )

        db.add(request)
        db.commit()
        db.refresh(request)

        return request_response(load_request(db, request.id))

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not create request",
        )

# درخواست‌های ارسال‌شده
@router.get("/sent")
def get_sent_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    requests = db.scalars(
        select(BookRequest)
        .where(BookRequest.requester_id == current_user.id)
        .options(
            joinedload(BookRequest.listing).joinedload(Listing.book),
            joinedload(BookRequest.listing).joinedload(Listing.owner),
            joinedload(BookRequest.requester),
        )
        .order_by(
            BookRequest.created_at.desc(),
            BookRequest.id.desc(),
        )
    ).all()

    return [request_response(r) for r in requests]


# درخواست‌های دریافتی؛ قدیمی‌ترین درخواست در ابتدا
@router.get("/received")
def get_received_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    requests = db.scalars(
        select(BookRequest)
        .join(BookRequest.listing)
        .where(Listing.owner_id == current_user.id)
        .options(
            joinedload(BookRequest.listing).joinedload(Listing.book),
            joinedload(BookRequest.listing).joinedload(Listing.owner),
            joinedload(BookRequest.requester),
        )
        .order_by(
            BookRequest.created_at.asc(),
            BookRequest.id.asc(),
        )
    ).all()

    return [request_response(r) for r in requests]


# ثبت پیشنهاد اولیه یا پیشنهاد متقابل
@router.post("/{request_id}/offers", status_code=201)
def create_offer(
    request_id: int,
    data: OfferCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        listing, request = lock_request_context(db, request_id)

        if request.status != "pending":
            raise HTTPException(
                400,
                "This request is no longer open for negotiation",
            )

        if listing.status != "available":
            raise HTTPException(
                400,
                "This listing is no longer available",
            )

        participants = [request.requester_id, listing.owner_id]

        if current_user.id not in participants:
            raise HTTPException(
                403,
                "You are not part of this request",
            )

        validate_offer(data, listing.listing_type)

        active_offer = db.scalar(
            select(RequestOffer)
            .where(
                RequestOffer.request_id == request_id,
                RequestOffer.status == "pending",
            )
            .with_for_update()
        )

        if active_offer:
            if active_offer.proposer_id == current_user.id:
                raise HTTPException(
                    400,
                    "Wait for the other participant to respond to your offer",
                )

            active_offer.status = "superseded"

        offer = RequestOffer(
            request_id=request.id,
            proposer_id=current_user.id,
            duration_days=data.duration_days,
            start_date=data.start_date,
            return_date=data.return_date,
            exchange_deadline=data.exchange_deadline,
            handover_at=data.handover_at,
            message=data.message,
            status="pending",
        )

        db.add(offer)
        db.commit()
        db.refresh(offer)

        return offer_response(offer)

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not create offer",
        )


# مشاهده تاریخچه پیشنهادها
@router.get("/{request_id}/offers")
def get_request_offers(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    request = load_request(db, request_id)

    if not request:
        raise HTTPException(404, "Request not found")

    if current_user.id not in (
        request.requester_id,
        request.listing.owner_id,
    ):
        raise HTTPException(
            403,
            "You are not part of this request",
        )

    offers = db.scalars(
        select(RequestOffer)
        .where(RequestOffer.request_id == request_id)
        .order_by(
            RequestOffer.created_at.asc(),
            RequestOffer.id.asc(),
        )
    ).all()

    return [offer_response(offer) for offer in offers]


# پذیرش پیشنهاد توسط طرف مقابل
@router.patch("/{request_id}/offers/{offer_id}/accept")
def accept_offer(
    request_id: int,
    offer_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        listing, request = lock_request_context(db, request_id)

        if request.status != "pending":
            raise HTTPException(
                400,
                "This request has already been processed",
            )

        if listing.status != "available":
            raise HTTPException(
                400,
                "This listing is no longer available",
            )

        if current_user.id not in (
            request.requester_id,
            listing.owner_id,
        ):
            raise HTTPException(
                403,
                "You are not part of this request",
            )

        offer = db.scalar(
            select(RequestOffer)
            .where(
                RequestOffer.id == offer_id,
                RequestOffer.request_id == request_id,
            )
            .with_for_update()
        )

        if not offer:
            raise HTTPException(404, "Offer not found")

        if offer.status != "pending":
            raise HTTPException(
                400,
                "This offer is no longer active",
            )

        if offer.proposer_id == current_user.id:
            raise HTTPException(
                403,
                "You cannot accept your own offer",
            )

        offer.status = "accepted"

        approve_request(
            db,
            listing,
            request,
            accepted_offer_id=offer.id,
        )

        db.commit()

        return {
            "message": "Offer accepted successfully",
            "request_id": request.id,
            "offer_id": offer.id,
            "request_status": request.status,
            "listing_status": listing.status,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not accept offer",
        )


# رد پیشنهاد توسط طرف مقابل
@router.patch("/{request_id}/offers/{offer_id}/reject")
def reject_offer(
    request_id: int,
    offer_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        listing, request = lock_request_context(db, request_id)

        if current_user.id not in (
            request.requester_id,
            listing.owner_id,
        ):
            raise HTTPException(
                403,
                "You are not part of this request",
            )

        if request.status != "pending":
            raise HTTPException(
                400,
                "This request is no longer open",
            )

        offer = db.scalar(
            select(RequestOffer)
            .where(
                RequestOffer.id == offer_id,
                RequestOffer.request_id == request_id,
            )
            .with_for_update()
        )

        if not offer:
            raise HTTPException(404, "Offer not found")

        if offer.status != "pending":
            raise HTTPException(
                400,
                "This offer is no longer active",
            )

        if offer.proposer_id == current_user.id:
            raise HTTPException(
                403,
                "You cannot reject your own offer",
            )

        offer.status = "rejected"
        db.commit()

        return {
            "message": "Offer rejected successfully",
            "request_id": request.id,
            "offer_id": offer.id,
            "offer_status": offer.status,
            "request_status": request.status,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not reject offer",
        )


# پذیرش مستقیم یا رد درخواست توسط مالک آگهی
@router.patch("/{request_id}/status")
def update_request_status(
    request_id: int,
    data: RequestStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        listing, request = lock_request_context(db, request_id)

        if listing.owner_id != current_user.id:
            raise HTTPException(
                403,
                "You do not own this listing",
            )

        if request.status != "pending":
            raise HTTPException(
                400,
                "This request has already been processed",
            )

        if data.status == "approved":
            # پذیرش مستقیم؛ بدون نیاز به ثبت پیشنهاد
            approve_request(db, listing, request)

        else:
            request.status = "rejected"

            # پیشنهادهای باز همین درخواست نیز بسته می‌شوند
            offers = db.scalars(
                select(RequestOffer).where(
                    RequestOffer.request_id == request.id,
                    RequestOffer.status == "pending",
                )
            ).all()

            for offer in offers:
                offer.status = "superseded"

        db.commit()

        return {
            "message": (
                "Request approved successfully"
                if request.status == "approved"
                else "Request rejected successfully"
            ),
            "request_id": request.id,
            "status": request.status,
            "listing_status": listing.status,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not update request",
        )


# لغو درخواست توسط درخواست‌دهنده
@router.patch("/{request_id}/cancel")
def cancel_request(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        listing, request = lock_request_context(db, request_id)

        if request.requester_id != current_user.id:
            raise HTTPException(
                403,
                "You do not own this request",
            )

        if request.status != "pending":
            raise HTTPException(
                400,
                "Only pending requests can be cancelled",
            )

        request.status = "cancelled"

        offers = db.scalars(
            select(RequestOffer).where(
                RequestOffer.request_id == request.id,
                RequestOffer.status == "pending",
            )
        ).all()

        for offer in offers:
            offer.status = "superseded"

        db.commit()

        return {
            "message": "Request cancelled successfully",
            "request_id": request.id,
            "status": request.status,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not cancel request",
        )


# تأیید تحویل کتاب توسط مالک یا درخواست‌دهنده
@router.patch("/{request_id}/confirm-completion")
def confirm_completion(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        listing, request = lock_request_context(db, request_id)

        if request.status != "approved":
            raise HTTPException(
                400,
                "Only approved requests can be completed",
            )

        if listing.status != "reserved":
            raise HTTPException(
                400,
                "Listing is not reserved",
            )

        if current_user.id == listing.owner_id:
            request.owner_confirmed_completion = True

        elif current_user.id == request.requester_id:
            request.requester_confirmed_completion = True

        else:
            raise HTTPException(
                403,
                "You are not part of this request",
            )

        if (
            request.owner_confirmed_completion
            and request.requester_confirmed_completion
        ):
            request.status = "completed"
            listing.status = "completed"

        db.commit()
        db.refresh(request)

        return {
            "message": "Completion confirmation registered successfully",
            "request_id": request.id,
            "status": request.status,
            "owner_confirmed_completion": request.owner_confirmed_completion,
            "requester_confirmed_completion": request.requester_confirmed_completion,
            "listing_status": listing.status,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not confirm completion",
        )
