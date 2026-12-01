
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.request import BookRequest
from app.models.listing import Listing
from app.models.user import User


router = APIRouter(prefix="/requests", tags=["Book Requests"])


class RequestCreate(BaseModel):
    listing_id: int
    message: str | None = Field(default=None, max_length=1000)


class RequestStatusUpdate(BaseModel):
    status: Literal["approved", "rejected"]


def request_response(request: BookRequest):
    listing = request.listing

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
            "title": listing.book.title,
            "author": listing.book.author,
        },
        "owner": {
            "id": listing.owner.id,
            "full_name": listing.owner.full_name,
        },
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


# ثبت درخواست کتاب
@router.post("/")
def create_request(
    data: RequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = db.get(Listing, data.listing_id)

    if not listing or listing.status != "available":
        raise HTTPException(404, "Listing not found or unavailable")

    if listing.owner_id == current_user.id:
        raise HTTPException(400, "You cannot request your own listing")

    existing = db.scalar(
        select(BookRequest).where(
            BookRequest.listing_id == data.listing_id,
            BookRequest.requester_id == current_user.id,
            BookRequest.status == "pending",
        )
    )

    if existing:
        raise HTTPException(400, "You already have a pending request")

    request = BookRequest(
        listing_id=data.listing_id,
        requester_id=current_user.id,
        message=data.message,
        status="pending",
    )

    try:
        db.add(request)
        db.commit()
        db.refresh(request)

        return request_response(load_request(db, request.id))

    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not create request")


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
        .order_by(BookRequest.created_at.desc())
    ).all()

    return [request_response(r) for r in requests]


# درخواست‌های دریافتی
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
        .order_by(BookRequest.created_at.desc())
    ).all()

    return [request_response(r) for r in requests]


# تأیید یا رد درخواست توسط مالک
@router.patch("/{request_id}/status")
def update_request_status(
    request_id: int,
    data: RequestStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    request = db.scalar(
        select(BookRequest)
        .where(BookRequest.id == request_id)
        .options(joinedload(BookRequest.listing))
    )

    if not request:
        raise HTTPException(404, "Request not found")

    if request.listing.owner_id != current_user.id:
        raise HTTPException(403, "You do not own this listing")

    if request.status != "pending":
        raise HTTPException(400, "This request has already been processed")

    if data.status == "approved":
        if request.listing.status != "available":
            raise HTTPException(400, "This listing is no longer available")

        request.listing.status = "reserved"

        other_requests = db.scalars(
            select(BookRequest).where(
                BookRequest.listing_id == request.listing_id,
                BookRequest.id != request.id,
                BookRequest.status == "pending",
            )
        ).all()

        for other in other_requests:
            other.status = "rejected"

    request.status = data.status

    try:
        db.commit()

        return {
            "message": "Request status updated successfully",
            "request_id": request.id,
            "status": request.status,
        }

    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not update request")


# لغو درخواست توسط درخواست‌دهنده
@router.patch("/{request_id}/cancel")
def cancel_request(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    request = db.get(BookRequest, request_id)

    if not request:
        raise HTTPException(404, "Request not found")

    if request.requester_id != current_user.id:
        raise HTTPException(403, "You do not own this request")

    if request.status != "pending":
        raise HTTPException(400, "Only pending requests can be cancelled")

    request.status = "cancelled"

    try:
        db.commit()

        return {
            "message": "Request cancelled successfully",
            "request_id": request.id,
            "status": request.status,
        }

    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not cancel request")


# تأیید تحویل کتاب توسط مالک یا درخواست‌دهنده
@router.patch("/{request_id}/confirm-completion")
def confirm_completion(
    request_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    request = load_request(db, request_id)

    if not request:
        raise HTTPException(404, "Request not found")

    if request.status != "approved":
        raise HTTPException(
            400,
            "Only approved requests can be completed",
        )

    if request.listing.status != "reserved":
        raise HTTPException(
            400,
            "Listing is not reserved",
        )

    if current_user.id == request.listing.owner_id:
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
        request.listing.status = "completed"

    try:
        db.commit()
        db.refresh(request)

        return {
            "message": "Completion confirmation registered successfully",
            "request_id": request.id,
            "status": request.status,
            "owner_confirmed_completion": request.owner_confirmed_completion,
            "requester_confirmed_completion": request.requester_confirmed_completion,
            "listing_status": request.listing.status,
        }

    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not confirm completion")
