
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.book import Book
from app.database import get_db
from app.dependencies import get_admin_user
from app.models.listing import Listing
from app.models.listing_change import ListingChange
from app.models.request import BookRequest
from app.models.request_offer import RequestOffer
from app.models.user import User


router = APIRouter(
    prefix="/admin/requests",
    tags=["Admin Requests"],
)


AdminRequestStatus = Literal[
    "pending",
    "approved",
    "rejected",
    "cancelled",
    "completed",
]

AdminListingType = Literal[
    "exchange",
    "donation",
    "loan",
]


class AdminCancelRequestBody(BaseModel):
    reason: str = Field(min_length=1, max_length=250)


def admin_request_load_options():
    return (
        joinedload(BookRequest.listing).joinedload(Listing.book),
        joinedload(BookRequest.listing).joinedload(Listing.owner),
        joinedload(BookRequest.requester),
        joinedload(BookRequest.admin_cancelled_by),
        selectinload(BookRequest.offers),
    )


def admin_request_response(request: BookRequest, include_condition=False):
    listing = request.listing
    book = listing.book

    result = {
        "id": request.id,
        "listing_id": request.listing_id,
        "conversation_id": getattr(request, "conversation_id", None),

        "status": request.status,
        "message": request.message,
        "created_at": request.created_at,

        "listing_type": listing.listing_type,
        "listing_status": listing.status,

        "owner_confirmed_completion": request.owner_confirmed_completion,
        "requester_confirmed_completion": request.requester_confirmed_completion,

        "owner_confirmed_handover": request.owner_confirmed_handover,
        "requester_confirmed_handover": request.requester_confirmed_handover,

        "owner_confirmed_return": request.owner_confirmed_return,
        "requester_confirmed_return": request.requester_confirmed_return,

        "admin_cancelled_by_id": request.admin_cancelled_by_id,
        "admin_cancellation_reason": request.admin_cancellation_reason,
        "admin_cancelled_at": request.admin_cancelled_at,

        "admin_cancelled_by": (
            {
                "id": request.admin_cancelled_by.id,
                "full_name": request.admin_cancelled_by.full_name,
            }
            if request.admin_cancelled_by
            else None
        ),

        "book": {
            "title": book.title,
            "author": book.author,
        },

        "requester": {
            "id": request.requester.id,
            "full_name": request.requester.full_name,
        },

        "owner": {
            "id": listing.owner.id,
            "full_name": listing.owner.full_name,
        },
    }

    if include_condition:
        result["condition"] = listing.condition

    return result


@router.get("")
def get_admin_requests(
    q: str | None = Query(default=None, max_length=200),
    status: AdminRequestStatus | None = Query(default=None),
    listing_type: AdminListingType | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    filters = []

    if status:
        filters.append(BookRequest.status == status)

    if listing_type:
        filters.append(Listing.listing_type == listing_type)

    if q and q.strip():
        search = f"%{q.strip()}%"

        filters.append(
            or_(
                BookRequest.requester.has(
                    User.full_name.ilike(search)
                ),
                Listing.owner.has(
                    User.full_name.ilike(search)
                ),
                Listing.book.has(
                    or_(
                        Book.title.ilike(search),
                        Book.author.ilike(search),
                    )
                ),
            )
        )

    base_query = (
        select(BookRequest)
        .join(BookRequest.listing)
        .where(*filters)
    )

    count_query = (
        select(func.count(BookRequest.id))
        .join(BookRequest.listing)
        .where(*filters)
    )

    total = db.scalar(count_query) or 0

    requests = db.scalars(
        base_query
        .options(*admin_request_load_options())
        .order_by(
            BookRequest.created_at.desc(),
            BookRequest.id.desc(),
        )
        .offset(offset)
        .limit(limit)
    ).unique().all()

    return {
        "items": [
            admin_request_response(request)
            for request in requests
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/{request_id}")
def get_admin_request_details(
    request_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    request = db.scalar(
        select(BookRequest)
        .where(BookRequest.id == request_id)
        .options(*admin_request_load_options())
    )

    if request is None:
        raise HTTPException(
            status_code=404,
            detail="Request not found",
        )

    return admin_request_response(
        request,
        include_condition=True,
    )


@router.patch("/{request_id}/cancel")
def cancel_request_by_admin(
    request_id: int,
    data: AdminCancelRequestBody,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_admin_user),
):
    reason = data.reason.strip()

    if not reason:
        raise HTTPException(
            status_code=400,
            detail="Cancellation reason is required",
        )

    if len(reason) > 250:
        raise HTTPException(
            status_code=400,
            detail="Cancellation reason must be at most 250 characters",
        )

    try:
        # ابتدا شناسه آگهی را پیدا می‌کنیم.
        request_listing_id = db.scalar(
            select(BookRequest.listing_id).where(
                BookRequest.id == request_id
            )
        )

        if request_listing_id is None:
            raise HTTPException(
                status_code=404,
                detail="Request not found",
            )

        # ترتیب قفل‌گذاری: ابتدا آگهی، سپس درخواست.
        listing = db.scalar(
            select(Listing)
            .where(Listing.id == request_listing_id)
            .with_for_update()
        )

        if listing is None:
            raise HTTPException(
                status_code=404,
                detail="Listing not found",
            )

        request = db.scalar(
            select(BookRequest)
            .where(
                BookRequest.id == request_id,
                BookRequest.listing_id == listing.id,
            )
            .with_for_update()
        )

        if request is None:
            raise HTTPException(
                status_code=404,
                detail="Request not found",
            )

        if request.status not in ("pending", "approved"):
            raise HTTPException(
                status_code=400,
                detail="Only pending or approved requests can be cancelled",
            )

        confirmation_fields = (
            "owner_confirmed_completion",
            "requester_confirmed_completion",
            "owner_confirmed_handover",
            "requester_confirmed_handover",
            "owner_confirmed_return",
            "requester_confirmed_return",
        )

        if any(
            bool(getattr(request, field, False))
            for field in confirmation_fields
        ):
            raise HTTPException(
                status_code=400,
                detail=(
                    "This request cannot be cancelled because its "
                    "completion, handover, or return process has started"
                ),
            )

        old_listing_status = listing.status
        listing_status_changed = False

        if request.status == "approved" and listing.status == "reserved":
            another_approved_request = db.scalar(
                select(BookRequest.id)
                .where(
                    BookRequest.listing_id == listing.id,
                    BookRequest.id != request.id,
                    BookRequest.status == "approved",
                )
                .limit(1)
            )

            if another_approved_request is None:
                listing.status = "available"
                listing_status_changed = True

        # فقط پیشنهادهای مربوط به همین درخواست بسته می‌شوند.
        pending_offers = db.scalars(
            select(RequestOffer)
            .where(
                RequestOffer.request_id == request.id,
                RequestOffer.status == "pending",
            )
            .with_for_update()
        ).all()

        for offer in pending_offers:
            offer.status = "superseded"

        now = datetime.now(timezone.utc)

        request.status = "cancelled"
        request.admin_cancelled_by_id = current_admin.id
        request.admin_cancellation_reason = reason
        request.admin_cancelled_at = now

        if listing_status_changed:
            db.add(
                ListingChange(
                    listing_id=listing.id,
                    actor_id=current_admin.id,
                    old_values={
                        "status": old_listing_status,
                    },
                    new_values={
                        "status": listing.status,
                    },
                    change_reason=(
                        f"Listing reopened after admin cancellation "
                        f"of request #{request.id}: {reason}"
                    )[:250],
                )
            )

        db.commit()
        db.refresh(request)
        db.refresh(listing)

        return {
            "id": request.id,
            "status": request.status,
            "admin_cancelled_by": current_admin.full_name,
            "admin_cancelled_by_id": current_admin.id,
            "admin_cancellation_reason": request.admin_cancellation_reason,
            "admin_cancelled_at": (
                request.admin_cancelled_at.isoformat()
                if request.admin_cancelled_at
                else None
            ),
            "listing_id": listing.id,
            "listing_status": listing.status,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to cancel request",
        ) from exc
