
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app.config import settings
from app.database import get_db
from app.dependencies import get_current_user

from app.models.book import Book
from app.models.listing import Listing
from app.models.user import User
from app.models.request import BookRequest
from app.models.notification import Notification
from app.models.listing_change import ListingChange
from app.models.payment import PaidListingSlot


router = APIRouter(prefix="/listings", tags=["Listings"])

MAX_PAID_LISTING_SLOTS = 10


class ListingCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    author: str = Field(min_length=2, max_length=150)
    isbn: str = Field(min_length=10, max_length=20)
    publisher: str = Field(min_length=2, max_length=150)
    publication_year: int = Field(ge=1, le=2100)
    description: str | None = None

    listing_type: Literal["exchange", "donation", "loan"]
    condition: Literal["new", "like_new", "good", "acceptable"]


class ListingUpdate(BaseModel):
    listing_type: Literal["exchange", "donation", "loan"] | None = None
    condition: Literal["new", "like_new", "good", "acceptable"] | None = None

    title: str | None = Field(default=None, min_length=1, max_length=200)
    author: str | None = Field(default=None, min_length=1, max_length=150)
    isbn: str | None = Field(default=None, min_length=1, max_length=20)
    publisher: str | None = Field(default=None, min_length=1, max_length=150)
    publication_year: int | None = Field(default=None, ge=0, le=2100)
    description: str | None = None


def listing_response(listing: Listing):
    return {
        "id": listing.id,
        "listing_type": listing.listing_type,
        "condition": listing.condition,
        "status": listing.status,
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
        },
        "images": [
            {
                "id": image.id,
                "image_type": image.image_type,
                "image_url": image.image_url,
                "sort_order": image.sort_order,
            }
            for image in sorted(
                listing.images,
                key=lambda item: item.sort_order,
            )
        ],
    }


def listing_load_options():
    return (
        joinedload(Listing.book),
        joinedload(Listing.owner),
        selectinload(Listing.images),
    )


# --------------------------------------------------
# ایجاد آگهی
# --------------------------------------------------

@router.post("/")
def create_listing(
    payload: ListingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        # قفل کاربر برای جلوگیری از ثبت هم‌زمان چند آگهی
        locked_user = db.scalar(
            select(User)
            .where(User.id == current_user.id)
            .with_for_update()
        )

        if locked_user is None:
            raise HTTPException(404, "User not found")

        # شمارش آگهی‌های فعال
        active_count = db.scalar(
            select(func.count(Listing.id)).where(
                Listing.owner_id == current_user.id,
                Listing.status.in_(["available", "reserved"]),
            )
        ) or 0

        # حداکثر ظرفیت: ۳ رایگان + ۱۰ خریداری‌شده
        max_active_listings = (
            settings.FREE_LISTING_LIMIT + MAX_PAID_LISTING_SLOTS
        )

        if active_count >= max_active_listings:
            raise HTTPException(
                status_code=409,
                detail="به حداکثر تعداد آگهی فعال رسیده‌اید.",
            )

        paid_slot = None

        # سه آگهی اول رایگان هستند
        if active_count >= settings.FREE_LISTING_LIMIT:
            paid_slot = db.scalar(
                select(PaidListingSlot)
                .where(
                    PaidListingSlot.user_id == current_user.id,
                    PaidListingSlot.status == "available",
                    PaidListingSlot.listing_id.is_(None),
                )
                .order_by(PaidListingSlot.id)
                .with_for_update()
            )

            if paid_slot is None:
                raise HTTPException(
                    status_code=402,
                    detail={
                        "code": "PAYMENT_REQUIRED",
                        "message": (
                            "ظرفیت رایگان شما تمام شده است. "
                            "برای ثبت آگهی جدید باید ظرفیت خریداری کنید."
                        ),
                        "price": settings.FAKE_LISTING_SLOT_PRICE,
                    },
                )

        # پیدا کردن کتاب با ISBN
        book = db.scalar(
            select(Book).where(Book.isbn == payload.isbn)
        )

        if book is None:
            book = Book(
                title=payload.title,
                author=payload.author,
                isbn=payload.isbn,
                publisher=payload.publisher,
                publication_year=payload.publication_year,
                description=payload.description,
            )
            db.add(book)
            db.flush()

        # ساخت آگهی
        listing = Listing(
            book_id=book.id,
            owner_id=current_user.id,
            listing_type=payload.listing_type,
            condition=payload.condition,
            status="available",
            publication_year=payload.publication_year,
        )

        db.add(listing)
        db.flush()

        # اتصال ظرفیت خریداری‌شده به آگهی
        if paid_slot is not None:
            paid_slot.listing_id = listing.id
            paid_slot.status = "used"

        db.commit()

        listing = db.scalar(
            select(Listing)
            .options(*listing_load_options())
            .where(Listing.id == listing.id)
        )

        return listing_response(listing)

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="خطا در ثبت آگهی.",
        )


# --------------------------------------------------
# دریافت همه آگهی‌های عمومی
# --------------------------------------------------

@router.get("/")
def get_listings(
    q: str | None = Query(default=None, min_length=1),
    listing_type: Literal["exchange", "donation", "loan"] | None = None,
    condition: Literal["new", "like_new", "good", "acceptable"] | None = None,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = (
        select(Listing)
        .join(Listing.book)
        .options(*listing_load_options())
        .where(Listing.status == "available")
    )

    if q:
        search = f"%{q.strip()}%"
        query = query.where(
            or_(
                Book.title.ilike(search),
                Book.author.ilike(search),
                Book.isbn.ilike(search),
            )
        )

    if listing_type:
        query = query.where(Listing.listing_type == listing_type)

    if condition:
        query = query.where(Listing.condition == condition)

    listings = db.scalars(
        query
        .order_by(Listing.created_at.desc())
        .offset(skip)
        .limit(limit)
    ).all()

    return [listing_response(item) for item in listings]


# --------------------------------------------------
# آگهی‌های کاربر واردشده
# --------------------------------------------------

@router.get("/my")
def get_my_listings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listings = db.scalars(
        select(Listing)
        .options(*listing_load_options())
        .where(Listing.owner_id == current_user.id)
        .order_by(Listing.created_at.desc())
    ).all()

    return [listing_response(item) for item in listings]


# --------------------------------------------------
# آگهی‌هایی که با ظرفیت خریداری‌شده ثبت شده‌اند
# --------------------------------------------------

@router.get("/my/paid")
def get_my_paid_listings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    statement = (
        select(Listing)
        .join(
            PaidListingSlot,
            PaidListingSlot.listing_id == Listing.id,
        )
        .where(
            PaidListingSlot.user_id == current_user.id,
            PaidListingSlot.status == "used",
            PaidListingSlot.listing_id.is_not(None),
        )
        .options(*listing_load_options())
        .distinct()
        .order_by(Listing.created_at.desc())
    )

    listings = db.scalars(statement).all()

    return [listing_response(item) for item in listings]


# --------------------------------------------------
# ویرایش آگهی
# --------------------------------------------------

@router.patch("/{listing_id}")
def update_listing(
    listing_id: int,
    data: ListingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = db.scalar(
        select(Listing)
        .options(*listing_load_options())
        .where(Listing.id == listing_id)
    )

    if listing is None:
        raise HTTPException(404, "Listing not found")

    if listing.owner_id != current_user.id:
        raise HTTPException(403, "You do not own this listing")

    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(400, "No valid changes provided")

    for field, value in updates.items():
        if field != "description" and value is None:
            raise HTTPException(
                422,
                f"{field} cannot be null",
            )

    book_fields = {
        "title",
        "author",
        "isbn",
        "publisher",
        "publication_year",
        "description",
    }

    book_updates = {
        key: value
        for key, value in updates.items()
        if key in book_fields
    }

    listing_updates = {
        key: value
        for key, value in updates.items()
        if key in {"listing_type", "condition"}
    }

    approved_request = db.scalar(
        select(BookRequest.id)
        .where(
            BookRequest.listing_id == listing_id,
            BookRequest.status.in_(["approved", "completed"]),
        )
        .limit(1)
    )

    if approved_request:
        raise HTTPException(
            409,
            "This listing has an approved request. "
            "Editing is not allowed until the agreement is completed.",
        )

    pending_requests = db.scalars(
        select(BookRequest).where(
            BookRequest.listing_id == listing_id,
            BookRequest.status == "pending",
        )
    ).all()

    old_values = {}
    new_values = {}

    try:
        for field in book_updates:
            old_values[field] = getattr(listing.book, field)
            new_values[field] = book_updates[field]

        for field in listing_updates:
            old_values[field] = getattr(listing, field)
            new_values[field] = listing_updates[field]

        for request in pending_requests:
            if request.book_snapshot is None:
                book = listing.book

                request.book_snapshot = {
                    "title": book.title,
                    "author": book.author,
                    "isbn": book.isbn,
                    "publisher": book.publisher,
                    "publication_year": book.publication_year,
                    "description": book.description,
                }

        if book_updates:
            shared_count = db.scalar(
                select(func.count(Listing.id)).where(
                    Listing.book_id == listing.book_id
                )
            )

            if shared_count > 1:
                old_book = listing.book

                new_book = Book(
                    title=old_book.title,
                    author=old_book.author,
                    isbn=old_book.isbn,
                    publisher=old_book.publisher,
                    publication_year=old_book.publication_year,
                    description=old_book.description,
                )

                db.add(new_book)
                db.flush()

                listing.book_id = new_book.id
                listing.book = new_book

            for field, value in book_updates.items():
                setattr(listing.book, field, value)

            if "publication_year" in book_updates:
                listing.publication_year = book_updates[
                    "publication_year"
                ]

        for field, value in listing_updates.items():
            setattr(listing, field, value)

        if old_values:
            change = ListingChange(
                listing_id=listing.id,
                actor_id=current_user.id,
                old_values=old_values,
                new_values=new_values,
            )
            db.add(change)

        if old_values:
            for request in pending_requests:
                notification = Notification(
                    user_id=request.requester_id,
                    notification_type="listing_updated",
                    title="اطلاعات آگهی تغییر کرد",
                    body=(
                        f"اطلاعات کتاب مورد درخواست شما "
                        f"«{listing.book.title}» تغییر کرده است. "
                        "لطفاً اطلاعات جدید را بررسی کنید."
                    ),
                    data={
                        "listing_id": listing.id,
                        "request_id": request.id,
                    },
                )
                db.add(notification)

        db.commit()

        listing = db.scalar(
            select(Listing)
            .options(*listing_load_options())
            .where(Listing.id == listing_id)
        )

        return listing_response(listing)

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not update listing",
        )


# --------------------------------------------------
# غیرفعال‌کردن آگهی
# --------------------------------------------------

@router.delete("/{listing_id}")
def deactivate_listing(
    listing_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = db.get(Listing, listing_id)

    if listing is None:
        raise HTTPException(404, "Listing not found")

    if listing.owner_id != current_user.id:
        raise HTTPException(403, "You do not own this listing")

    try:
        paid_slot = db.scalar(
            select(PaidListingSlot)
            .where(
                PaidListingSlot.listing_id == listing.id,
                PaidListingSlot.user_id == current_user.id,
                PaidListingSlot.status == "used",
            )
            .with_for_update()
        )

        # آزادسازی ظرفیت خریداری‌شده برای استفاده مجدد
        if paid_slot is not None:
            paid_slot.status = "available"
            paid_slot.listing_id = None

        listing.status = "inactive"

        db.commit()

        return {
            "message": "Listing deactivated successfully",
            "listing_id": listing.id,
            "status": listing.status,
            "paid_slot_released": paid_slot is not None,
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            500,
            "Could not deactivate listing",
        )


# --------------------------------------------------
# دریافت جزئیات یک آگهی
# --------------------------------------------------

@router.get("/{listing_id}")
def get_listing(
    listing_id: int,
    db: Session = Depends(get_db),
):
    listing = db.scalar(
        select(Listing)
        .options(*listing_load_options())
        .where(Listing.id == listing_id)
    )

    if listing is None:
        raise HTTPException(404, "Listing not found")

    return listing_response(listing)
