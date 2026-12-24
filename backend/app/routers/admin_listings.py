
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, func, or_, String
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.dependencies import get_admin_user

from app.models.user import User
from app.models.book import Book
from app.models.listing import Listing
from app.models.listing_change import ListingChange
from app.models.payment import PaidListingSlot


router = APIRouter(
    prefix="/admin/listings",
    tags=["Admin Listings"],
)


class ListingStatusUpdate(BaseModel):
    status: str
    reason: str | None = Field(default=None, max_length=250)

    @field_validator("status")
    @classmethod
    def validate_status(cls, value: str):
        if value not in {"available", "inactive"}:
            raise ValueError(
                "Admin can only activate or deactivate listings"
            )
        return value

    @field_validator("reason")
    @classmethod
    def normalize_reason(cls, value: str | None):
        if value is None:
            return None

        value = value.strip()
        return value or None


def listing_query():
    return (
        select(Listing)
        .options(
            selectinload(Listing.book),
            selectinload(Listing.owner),
            selectinload(Listing.images),
        )
    )


def listing_to_dict(listing: Listing):
    return {
        "id": listing.id,
        "status": listing.status,
        "listing_type": listing.listing_type,
        "condition": listing.condition,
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
            "is_active": listing.owner.is_active,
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
                key=lambda image: (
                    image.sort_order,
                    image.id,
                ),
            )
        ],
    }


@router.get("")
def get_admin_listings(
    q: str | None = Query(default=None, max_length=200),
    status: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    filters = []

    if q and q.strip():
        search = f"%{q.strip()}%"

        filters.append(
            or_(
                Listing.id.cast(String).ilike(search),
                User.full_name.ilike(search),
                User.phone_number.ilike(search),
                Book.title.ilike(search),
                Book.author.ilike(search),
                Book.isbn.ilike(search),
            )
        )

    if status:
        if status not in {
            "available",
            "reserved",
            "completed",
            "inactive",
        }:
            raise HTTPException(
                status_code=400,
                detail="Invalid listing status",
            )

        filters.append(Listing.status == status)

    base_query = (
        select(Listing)
        .join(Listing.owner)
        .join(Listing.book)
        .where(*filters)
    )

    count_query = (
        select(func.count(Listing.id))
        .select_from(Listing)
        .join(Listing.owner)
        .join(Listing.book)
        .where(*filters)
    )

    total = db.scalar(count_query) or 0

    listings = db.scalars(
        base_query
        .options(
            selectinload(Listing.owner),
            selectinload(Listing.book),
            selectinload(Listing.images),
        )
        .order_by(
            Listing.created_at.desc(),
            Listing.id.desc(),
        )
        .offset(offset)
        .limit(limit)
    ).unique().all()

    return {
        "items": [
            listing_to_dict(listing)
            for listing in listings
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/{listing_id}")
def get_admin_listing_detail(
    listing_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    listing = db.scalar(
        listing_query()
        .options(
            selectinload(Listing.changes).selectinload(
                ListingChange.actor
            )
        )
        .where(Listing.id == listing_id)
    )

    if listing is None:
        raise HTTPException(
            status_code=404,
            detail="Listing not found",
        )

    result = listing_to_dict(listing)

    result["history"] = [
        {
            "id": change.id,
            "actor_id": change.actor_id,
            "actor_name": (
                change.actor.full_name
                if change.actor
                else None
            ),
            "old_values": change.old_values or {},
            "new_values": change.new_values or {},
            "reason": change.change_reason,
            "created_at": change.created_at,
        }
        for change in listing.changes
    ]

    return result


@router.patch("/{listing_id}/status")
def update_admin_listing_status(
    listing_id: int,
    payload: ListingStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    if payload.status == "inactive" and not payload.reason:
        raise HTTPException(
            status_code=400,
            detail="A reason is required when deactivating a listing",
        )

    try:
        # قفل آگهی برای جلوگیری از تغییر هم‌زمان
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

        if listing.status in {"reserved", "completed"}:
            raise HTTPException(
                status_code=409,
                detail=(
                    "Reserved or completed listings "
                    "cannot be changed here"
                ),
            )

        old_status = listing.status
        new_status = payload.status

        # آزادسازی ظرفیت فقط هنگام غیرفعال‌سازی
        paid_slot_released = False

        if new_status == "inactive":
            paid_slot = db.scalar(
                select(PaidListingSlot)
                .where(
                    PaidListingSlot.listing_id == listing.id,
                    PaidListingSlot.status == "used",
                )
                .with_for_update()
            )

            if paid_slot is not None:
                paid_slot.status = "available"
                paid_slot.listing_id = None
                paid_slot_released = True

        # ثبت تغییر وضعیت فقط در صورت تغییر واقعی
        if old_status != new_status:
            listing.status = new_status

            change = ListingChange(
                listing_id=listing.id,
                actor_id=admin.id,
                old_values={
                    "status": old_status,
                },
                new_values={
                    "status": new_status,
                },
                change_reason=payload.reason,
            )

            db.add(change)

        # ثبت هم‌زمان وضعیت آگهی و ظرفیت آزادشده
        db.commit()
        db.refresh(listing)

        if old_status == new_status:
            message = "Listing status is already set"
        else:
            message = "Listing status updated successfully"

        return {
            "message": message,
            "listing_id": listing.id,
            "status": listing.status,
            "old_status": old_status,
            "new_status": listing.status,
            "paid_slot_released": paid_slot_released,
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update listing status",
        )
