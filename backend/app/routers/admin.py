
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, aliased, joinedload

from app.database import get_db
from app.dependencies import get_admin_user
from app.models.user import User
from app.models.book import Book
from app.models.listing import Listing
from app.models.listing_change import ListingChange
from app.models.chat_message import ChatMessage
from app.models.chat_message_report import ChatMessageReport
from app.models.chat_attachment import ChatAttachment
from app.models.request import BookRequest


router = APIRouter(prefix="/admin", tags=["Admin"])

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads" / "chat"


# --------------------------------------------------
# Schemas
# --------------------------------------------------

class UserStatusUpdate(BaseModel):
    is_active: bool


class ListingStatusUpdate(BaseModel):
    status: Literal["available", "inactive"]


class AdminReportStatusUpdate(BaseModel):
    status: Literal["pending", "reviewed", "dismissed"]


class AdminRequestCancellation(BaseModel):
    reason: str


# --------------------------------------------------
# Serializers
# --------------------------------------------------

def user_to_dict(user: User) -> dict:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "phone_number": user.phone_number,
        "student_number": user.student_number,
        "is_active": user.is_active,
        "is_admin": user.is_admin,
        "created_at": user.created_at,
        "last_seen_at": user.last_seen_at,
    }


def admin_request_to_dict(request: BookRequest) -> dict:
    listing = request.listing

    return {
        "id": request.id,
        "listing_id": request.listing_id,
        "conversation_id": request.conversation_id,
        "status": request.status,
        "message": request.message,
        "created_at": request.created_at,
        "listing_type": listing.listing_type,
        "listing_status": listing.status,
        "owner_confirmed_completion": (
            request.owner_confirmed_completion
        ),
        "requester_confirmed_completion": (
            request.requester_confirmed_completion
        ),
        "admin_cancelled_by_id": request.admin_cancelled_by_id,
        "admin_cancellation_reason": (
            request.admin_cancellation_reason
        ),
        "admin_cancelled_at": request.admin_cancelled_at,
        "book": {
            "title": listing.book.title,
            "author": listing.book.author,
        },
        "requester": {
            "id": request.requester.id,
            "full_name": request.requester.full_name,
        },
        "owner": {
            "id": listing.owner.id,
            "full_name": listing.owner.full_name,
        },
        "admin_cancelled_by": (
            {
                "id": request.admin_cancelled_by.id,
                "full_name": request.admin_cancelled_by.full_name,
            }
            if request.admin_cancelled_by
            else None
        ),
    }


# --------------------------------------------------
# Users
# --------------------------------------------------

@router.get("/users")
def get_users(
    q: str | None = Query(default=None, max_length=100),
    is_active: bool | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    conditions = []

    if q and q.strip():
        search = f"%{q.strip()}%"
        conditions.append(
            or_(
                User.full_name.ilike(search),
                User.phone_number.ilike(search),
                User.student_number.ilike(search),
            )
        )

    if is_active is not None:
        conditions.append(User.is_active == is_active)

    total = db.scalar(
        select(func.count(User.id)).where(*conditions)
    ) or 0

    users = db.scalars(
        select(User)
        .where(*conditions)
        .order_by(User.created_at.desc(), User.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    return {
        "items": [user_to_dict(user) for user in users],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/users/{user_id}")
def get_user_details(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    user = db.get(User, user_id)

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        )

    listings = sorted(
        user.listings,
        key=lambda item: item.created_at,
        reverse=True,
    )

    requests = sorted(
        user.book_requests,
        key=lambda item: item.created_at,
        reverse=True,
    )

    result = user_to_dict(user)

    result["listings_count"] = len(listings)
    result["requests_count"] = len(requests)

    result["listings"] = [
        {
            "id": listing.id,
            "listing_type": listing.listing_type,
            "condition": listing.condition,
            "status": listing.status,
            "publication_year": listing.publication_year,
            "created_at": listing.created_at,
            "title": listing.book.title,
            "author": listing.book.author,
        }
        for listing in listings
    ]

    result["requests"] = [
        {
            "id": request.id,
            "listing_id": request.listing_id,
            "status": request.status,
            "message": request.message,
            "created_at": request.created_at,
        }
        for request in requests
    ]

    return result


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    payload: UserStatusUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    user = db.get(User, user_id)

    if user is None:
        raise HTTPException(
            status_code=404,
            detail="User not found",
        )

    if user.id == current_admin.id and not payload.is_active:
        raise HTTPException(
            status_code=400,
            detail="You cannot deactivate your own account",
        )

    if user.is_admin and user.is_active and not payload.is_active:
        active_admins = db.scalar(
            select(func.count(User.id)).where(
                User.is_admin.is_(True),
                User.is_active.is_(True),
            )
        ) or 0

        if active_admins <= 1:
            raise HTTPException(
                status_code=400,
                detail="Cannot deactivate the last active admin",
            )

    user.is_active = payload.is_active

    db.commit()
    db.refresh(user)

    return {
        "message": (
            "User activated successfully"
            if user.is_active
            else "User deactivated successfully"
        ),
        "user": user_to_dict(user),
    }


# --------------------------------------------------
# Listings
# --------------------------------------------------

@router.get("/listings")
def get_admin_listings(
    q: str | None = Query(default=None, max_length=100),
    status: Literal[
        "available",
        "reserved",
        "completed",
        "inactive",
    ] | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    conditions = []

    if q and q.strip():
        search = f"%{q.strip()}%"
        conditions.append(
            or_(
                Book.title.ilike(search),
                Book.author.ilike(search),
                User.full_name.ilike(search),
                User.phone_number.ilike(search),
            )
        )

    if status is not None:
        conditions.append(Listing.status == status)

    total = db.scalar(
        select(func.count(Listing.id))
        .join(Listing.book)
        .join(Listing.owner)
        .where(*conditions)
    ) or 0

    listings = db.scalars(
        select(Listing)
        .join(Listing.book)
        .join(Listing.owner)
        .options(
            joinedload(Listing.book),
            joinedload(Listing.owner),
        )
        .where(*conditions)
        .order_by(Listing.created_at.desc(), Listing.id.desc())
        .offset(offset)
        .limit(limit)
    ).unique().all()

    return {
        "items": [
            {
                "id": listing.id,
                "title": listing.book.title,
                "author": listing.book.author,
                "owner_id": listing.owner.id,
                "owner_name": listing.owner.full_name,
                "listing_type": listing.listing_type,
                "condition": listing.condition,
                "status": listing.status,
                "created_at": listing.created_at,
            }
            for listing in listings
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/listings/{listing_id}")
def get_admin_listing_details(
    listing_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    listing = db.execute(
        select(Listing)
        .options(
            joinedload(Listing.book),
            joinedload(Listing.owner),
            joinedload(Listing.images),
        )
        .where(Listing.id == listing_id)
    ).unique().scalar_one_or_none()

    if listing is None:
        raise HTTPException(
            status_code=404,
            detail="Listing not found",
        )

    return {
        "id": listing.id,
        "listing_type": listing.listing_type,
        "condition": listing.condition,
        "status": listing.status,
        "publication_year": listing.publication_year,
        "created_at": listing.created_at,
        "book": {
            "id": listing.book.id,
            "title": listing.book.title,
            "author": listing.book.author,
            "isbn": listing.book.isbn,
            "publisher": listing.book.publisher,
            "publication_year": listing.book.publication_year,
            "description": listing.book.description,
        },
        "owner": {
            "id": listing.owner.id,
            "full_name": listing.owner.full_name,
            "phone_number": listing.owner.phone_number,
        },
        "images": [
            {
                "id": image.id,
                "image_url": image.image_url,
                "image_type": image.image_type,
                "sort_order": image.sort_order,
            }
            for image in sorted(
                listing.images,
                key=lambda item: (item.sort_order, item.id),
            )
        ],
    }


@router.patch("/listings/{listing_id}/status")
def update_admin_listing_status(
    listing_id: int,
    payload: ListingStatusUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    listing = db.scalar(
        select(Listing)
        .where(Listing.id == listing_id)
        .with_for_update()
    )

    if listing is None:
        raise HTTPException(
            status_code=404,
            detail="Listing not found",
        )

    if listing.status not in ("available", "inactive"):
        raise HTTPException(
            status_code=409,
            detail="Only available or inactive listings can be changed",
        )

    if listing.status == payload.status:
        return {
            "message": "Listing status is already set",
            "listing_id": listing.id,
            "status": listing.status,
        }

    old_status = listing.status
    new_status = payload.status

    try:
        listing.status = new_status

        db.add(
            ListingChange(
                listing_id=listing.id,
                actor_id=current_admin.id,
                old_values={"status": old_status},
                new_values={"status": new_status},
                change_reason="تغییر وضعیت توسط مدیر",
            )
        )

        db.commit()
        db.refresh(listing)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Listing status updated successfully",
        "listing_id": listing.id,
        "status": listing.status,
    }


# --------------------------------------------------
# Requests - Admin management
# --------------------------------------------------

@router.get("/requests")
def get_admin_requests(
    q: str | None = Query(default=None, max_length=100),
    status: Literal[
        "pending",
        "approved",
        "rejected",
        "cancelled",
        "completed",
    ] | None = None,
    listing_type: Literal[
        "exchange",
        "donation",
        "loan",
    ] | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    Requester = aliased(User)
    Owner = aliased(User)

    base_query = (
        select(BookRequest)
        .join(Listing, BookRequest.listing_id == Listing.id)
        .join(Book, Listing.book_id == Book.id)
        .join(Requester, BookRequest.requester_id == Requester.id)
        .join(Owner, Listing.owner_id == Owner.id)
    )

    conditions = []

    if q and q.strip():
        search = f"%{q.strip()}%"

        conditions.append(
            or_(
                Book.title.ilike(search),
                Requester.full_name.ilike(search),
                Requester.phone_number.ilike(search),
                Owner.full_name.ilike(search),
                Owner.phone_number.ilike(search),
            )
        )

    if status is not None:
        conditions.append(BookRequest.status == status)

    if listing_type is not None:
        conditions.append(Listing.listing_type == listing_type)

    total = db.scalar(
        select(func.count(BookRequest.id))
        .join(Listing, BookRequest.listing_id == Listing.id)
        .join(Book, Listing.book_id == Book.id)
        .join(Requester, BookRequest.requester_id == Requester.id)
        .join(Owner, Listing.owner_id == Owner.id)
        .where(*conditions)
    ) or 0

    requests = db.scalars(
        base_query
        .options(
            joinedload(BookRequest.listing).joinedload(Listing.book),
            joinedload(BookRequest.listing).joinedload(Listing.owner),
            joinedload(BookRequest.requester),
            joinedload(BookRequest.admin_cancelled_by),
        )
        .where(*conditions)
        .order_by(
            BookRequest.created_at.desc(),
            BookRequest.id.desc(),
        )
        .offset(offset)
        .limit(limit)
    ).unique().all()

    return {
        "items": [
            admin_request_to_dict(request)
            for request in requests
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/requests/{request_id}")
def get_admin_request_details(
    request_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    request = db.scalar(
        select(BookRequest)
        .options(
            joinedload(BookRequest.listing).joinedload(Listing.book),
            joinedload(BookRequest.listing).joinedload(Listing.owner),
            joinedload(BookRequest.requester),
            joinedload(BookRequest.admin_cancelled_by),
            joinedload(BookRequest.conversation),
        )
        .where(BookRequest.id == request_id)
    )

    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Request not found",
        )

    listing = request.listing
    book = listing.book

    result = admin_request_to_dict(request)

    result.update({
        "condition": listing.condition,
        "book": {
            "id": book.id,
            "title": book.title,
            "author": book.author,
            "isbn": book.isbn,
            "publisher": book.publisher,
        },
        "requester": {
            "id": request.requester.id,
            "full_name": request.requester.full_name,
            "phone_number": request.requester.phone_number,
        },
        "owner": {
            "id": listing.owner.id,
            "full_name": listing.owner.full_name,
            "phone_number": listing.owner.phone_number,
        },
    })

    return result


# --------------------------------------------------
# Requests - Admin cancellation
# --------------------------------------------------

@router.patch("/requests/{request_id}/cancel")
def cancel_admin_request(
    request_id: int,
    payload: AdminRequestCancellation,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    reason = payload.reason.strip()

    if not reason:
        raise HTTPException(
            status_code=422,
            detail="Cancellation reason is required",
        )

    if len(reason) > 250:
        raise HTTPException(
            status_code=422,
            detail="Cancellation reason cannot exceed 250 characters",
        )

    try:
        request = db.scalar(
            select(BookRequest)
            .where(BookRequest.id == request_id)
            .with_for_update()
        )

        if request is None:
            raise HTTPException(
                status_code=404,
                detail="Request not found",
            )

        # فقط درخواست‌های pending و approved قابل لغو هستند.
        original_status = request.status

        if original_status not in ("pending", "approved"):
            raise HTTPException(
                status_code=409,
                detail="Only pending or approved requests can be cancelled",
            )

        # اگر یکی از طرفین تکمیل را تأیید کرده باشد،
        # مدیر اجازه لغو درخواست را ندارد.
        if (
            request.owner_confirmed_completion
            or request.requester_confirmed_completion
        ):
            raise HTTPException(
                status_code=409,
                detail=(
                    "Request cannot be cancelled after "
                    "completion confirmation"
                ),
            )

        listing = db.scalar(
            select(Listing)
            .where(Listing.id == request.listing_id)
            .with_for_update()
        )

        if listing is None:
            raise HTTPException(
                status_code=404,
                detail="Listing not found",
            )

        old_listing_status = listing.status

        # بررسی‌های مربوط به درخواست تأییدشده
        if original_status == "approved":

            # آگهی تکمیل‌شده نباید آزاد شود.
            if listing.status == "completed":
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "A completed listing cannot be released "
                        "by cancelling this request"
                    ),
                )

            # بررسی وجود درخواست تأییدشده دیگر
            another_approved_request = db.scalar(
                select(BookRequest.id)
                .where(
                    BookRequest.listing_id == listing.id,
                    BookRequest.status == "approved",
                    BookRequest.id != request.id,
                )
                .limit(1)
            )

            if another_approved_request is not None:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "Another approved request exists "
                        "for this listing"
                    ),
                )

        # ثبت اطلاعات لغو درخواست
        request.status = "cancelled"
        request.admin_cancelled_by_id = current_admin.id
        request.admin_cancellation_reason = reason
        request.admin_cancelled_at = func.now()

        # فقط اگر درخواست از ابتدا approved بوده،
        # آگهی reserved بوده و درخواست تأییدشده دیگری وجود نداشته،
        # آگهی دوباره available می‌شود.
        #
        # لغو pending هرگز وضعیت آگهی را تغییر نمی‌دهد.
        if (
            original_status == "approved"
            and old_listing_status == "reserved"
        ):
            listing.status = "available"

            db.add(
                ListingChange(
                    listing_id=listing.id,
                    actor_id=current_admin.id,
                    old_values={
                        "status": old_listing_status,
                    },
                    new_values={
                        "status": "available",
                    },
                    change_reason=(
                        f"لغو درخواست شماره {request.id} "
                        f"توسط مدیر: {reason}"
                    )[:250],
                )
            )

        db.commit()

        db.refresh(request)
        db.refresh(listing)

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Request cancelled successfully",
        "request_id": request.id,
        "status": request.status,
        "admin_cancelled_by_id": request.admin_cancelled_by_id,
        "admin_cancellation_reason": (
            request.admin_cancellation_reason
        ),
        "admin_cancelled_at": request.admin_cancelled_at,
        "listing_status": listing.status,
    }


# --------------------------------------------------
# Reports
# --------------------------------------------------

@router.get("/reports")
def get_admin_reports(
    status: Literal[
        "pending",
        "reviewed",
        "dismissed",
    ] | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    Reporter = aliased(User)
    Sender = aliased(User)

    base_query = (
        select(
            ChatMessageReport,
            ChatMessage,
            Reporter,
            Sender,
        )
        .join(
            ChatMessage,
            ChatMessageReport.message_id == ChatMessage.id,
        )
        .join(
            Reporter,
            ChatMessageReport.reporter_id == Reporter.id,
        )
        .join(
            Sender,
            ChatMessage.sender_id == Sender.id,
        )
    )

    if status is not None:
        base_query = base_query.where(
            ChatMessageReport.status == status
        )

    count_query = select(
        func.count(ChatMessageReport.id)
    )

    if status is not None:
        count_query = count_query.where(
            ChatMessageReport.status == status
        )

    total = db.scalar(count_query) or 0

    rows = db.execute(
        base_query
        .order_by(
            ChatMessageReport.created_at.desc(),
            ChatMessageReport.id.desc(),
        )
        .limit(limit)
        .offset(offset)
    ).all()

    reports = []

    for report, message, reporter, sender in rows:
        reports.append({
            "id": report.id,
            "message_id": message.id,
            "conversation_id": message.conversation_id,
            "message_content": message.content,
            "message_type": message.message_type,
            "message_created_at": message.created_at,
            "message_deleted_at": message.deleted_at,
            "sender": {
                "id": sender.id,
                "full_name": sender.full_name,
            },
            "reporter": {
                "id": reporter.id,
                "full_name": reporter.full_name,
            },
            "reason": report.reason,
            "description": report.description,
            "status": report.status,
            "created_at": report.created_at,
        })

    return {
        "items": reports,
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/reports/{report_id}/context")
def get_admin_report_context(
    report_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    report = db.scalar(
        select(ChatMessageReport).where(
            ChatMessageReport.id == report_id
        )
    )

    if report is None:
        raise HTTPException(
            status_code=404,
            detail="گزارش موردنظر پیدا نشد.",
        )

    target = db.scalar(
        select(ChatMessage)
        .options(
            joinedload(ChatMessage.attachments),
        )
        .where(ChatMessage.id == report.message_id)
    )

    if target is None:
        raise HTTPException(
            status_code=404,
            detail="پیام گزارش‌شده پیدا نشد.",
        )

    Sender = aliased(User)

    before_rows = db.execute(
        select(ChatMessage, Sender)
        .join(Sender, ChatMessage.sender_id == Sender.id)
        .options(
            joinedload(ChatMessage.attachments),
        )
        .where(
            ChatMessage.conversation_id == target.conversation_id,
            or_(
                ChatMessage.created_at < target.created_at,
                and_(
                    ChatMessage.created_at == target.created_at,
                    ChatMessage.id < target.id,
                ),
            ),
        )
        .order_by(
            ChatMessage.created_at.desc(),
            ChatMessage.id.desc(),
        )
        .limit(5)
    ).unique().all()

    after_rows = db.execute(
        select(ChatMessage, Sender)
        .join(Sender, ChatMessage.sender_id == Sender.id)
        .options(
            joinedload(ChatMessage.attachments),
        )
        .where(
            ChatMessage.conversation_id == target.conversation_id,
            or_(
                ChatMessage.created_at > target.created_at,
                and_(
                    ChatMessage.created_at == target.created_at,
                    ChatMessage.id > target.id,
                ),
            ),
        )
        .order_by(
            ChatMessage.created_at.asc(),
            ChatMessage.id.asc(),
        )
        .limit(5)
    ).unique().all()

    def serialize_message(message, sender):
        return {
            "id": message.id,
            "content": message.content,
            "message_type": message.message_type,
            "created_at": message.created_at,
            "deleted_at": message.deleted_at,
            "sender": {
                "id": sender.id,
                "full_name": sender.full_name,
            },
            "is_reported": message.id == target.id,
            "attachments": [
                {
                    "id": attachment.id,
                    "file_type": attachment.file_type,
                    "original_filename": attachment.original_filename,
                    "mime_type": attachment.mime_type,
                    "size_bytes": attachment.size_bytes,
                    "duration_seconds": attachment.duration_seconds,
                    "url": (
                        f"/admin/reports/attachments/"
                        f"{attachment.id}"
                    ),
                }
                for attachment in message.attachments
            ],
        }

    before_messages = [
        serialize_message(message, sender)
        for message, sender in reversed(before_rows)
    ]

    target_sender = db.get(User, target.sender_id)

    if target_sender is None:
        raise HTTPException(
            status_code=404,
            detail="فرستنده پیام پیدا نشد.",
        )

    after_messages = [
        serialize_message(message, sender)
        for message, sender in after_rows
    ]

    messages = (
        before_messages
        + [serialize_message(target, target_sender)]
        + after_messages
    )

    return {
        "report_id": report.id,
        "conversation_id": target.conversation_id,
        "reported_message_id": target.id,
        "messages": messages,
    }


@router.get("/reports/attachments/{attachment_id}")
def get_admin_report_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    attachment = db.get(ChatAttachment, attachment_id)

    if attachment is None:
        raise HTTPException(
            status_code=404,
            detail="Attachment not found",
        )

    message = db.get(ChatMessage, attachment.message_id)

    if message is None:
        raise HTTPException(
            status_code=404,
            detail="Message not found",
        )

    safe_filename = Path(attachment.storage_key).name

    if safe_filename != attachment.storage_key:
        raise HTTPException(
            status_code=404,
            detail="File not found",
        )

    file_path = (UPLOAD_DIR / safe_filename).resolve()

    if file_path.parent != UPLOAD_DIR.resolve():
        raise HTTPException(
            status_code=404,
            detail="File not found",
        )

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="File not found",
        )

    return FileResponse(
        path=file_path,
        media_type=attachment.mime_type,
        filename=attachment.original_filename,
        content_disposition_type="inline",
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.patch("/reports/{report_id}/status")
def update_admin_report_status(
    report_id: int,
    payload: AdminReportStatusUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    report = db.scalar(
        select(ChatMessageReport).where(
            ChatMessageReport.id == report_id
        )
    )

    if report is None:
        raise HTTPException(
            status_code=404,
            detail="گزارش موردنظر پیدا نشد.",
        )

    if report.status == payload.status:
        return {
            "message": "وضعیت گزارش تغییری نکرده است.",
            "id": report.id,
            "status": report.status,
        }

    try:
        report.status = payload.status

        db.commit()
        db.refresh(report)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "وضعیت گزارش با موفقیت تغییر کرد.",
        "id": report.id,
        "status": report.status,
    }
