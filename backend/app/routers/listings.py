
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.book import Book
from app.models.listing import Listing
from app.models.user import User
from app.models.request import BookRequest
from app.models.notification import Notification
from app.models.listing_change import ListingChange

router = APIRouter(prefix="/listings", tags=["Listings"])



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
    }


@router.post("/", status_code=201)
def create_listing(
    data: ListingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        normalized_isbn = data.isbn.strip().replace("-", "").replace(" ", "")

        book = db.scalar(
            select(Book).where(Book.isbn == normalized_isbn)
        )

        if book is not None:
            same_metadata = (
                book.title.strip().casefold() == data.title.strip().casefold()
                and book.author.strip().casefold() == data.author.strip().casefold()
                and book.publisher.strip().casefold() == data.publisher.strip().casefold()
                and book.publication_year == data.publication_year
            )

            if not same_metadata:
                raise HTTPException(
                    status_code=409,
                    detail="This ISBN is already registered with different book information.",
                )

        else:
            book = Book(
                title=data.title.strip(),
                author=data.author.strip(),
                isbn=normalized_isbn,
                publisher=data.publisher.strip(),
                publication_year=data.publication_year,
                description=data.description,
            )
            db.add(book)
            db.flush()

        listing = Listing(
            book_id=book.id,
            owner_id=current_user.id,
            listing_type=data.listing_type,
            condition=data.condition,
            publication_year=data.publication_year,
        )

        db.add(listing)
        db.commit()
        db.refresh(listing)

        listing = db.scalar(
            select(Listing)
            .options(
                joinedload(Listing.book),
                joinedload(Listing.owner),
            )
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
            detail="Could not create listing",
        )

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
        .options(
            joinedload(Listing.book),
            joinedload(Listing.owner),
        )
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
        query.order_by(Listing.created_at.desc())
        .offset(skip)
        .limit(limit)
    ).all()

    return [listing_response(item) for item in listings]


# نمایش آگهی‌های کاربر واردشده
@router.get("/my")
def get_my_listings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listings = db.scalars(
        select(Listing)
        .options(
            joinedload(Listing.book),
            joinedload(Listing.owner),
        )
        .where(Listing.owner_id == current_user.id)
        .order_by(Listing.created_at.desc())
    ).all()

    return [listing_response(item) for item in listings]

# ویرایش آگهی
@router.patch("/{listing_id}")
def update_listing(
    listing_id: int,
    data: ListingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = db.scalar(
        select(Listing)
        .options(
            joinedload(Listing.book),
            joinedload(Listing.owner),
        )
        .where(Listing.id == listing_id)
    )

    if listing is None:
        raise HTTPException(404, "Listing not found")

    if listing.owner_id != current_user.id:
        raise HTTPException(403, "You do not own this listing")

    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(400, "No valid changes provided")

    # فقط توضیحات می‌تواند عمداً خالی شود.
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

    # بررسی درخواست‌های تأییدشده
    approved_request = db.scalar(
        select(BookRequest.id).where(
            BookRequest.listing_id == listing_id,
            BookRequest.status.in_(["approved", "completed"]),
        ).limit(1)
    )

    if approved_request:
        raise HTTPException(
            409,
            "This listing has an approved request. "
            "Editing is not allowed until the agreement is completed.",
        )

    # خواندن درخواست‌های در انتظار
    pending_requests = db.scalars(
        select(BookRequest).where(
            BookRequest.listing_id == listing_id,
            BookRequest.status == "pending",
        )
    ).all()

    old_values = {}
    new_values = {}

    try:
        # ثبت اطلاعات قبلی کتاب
        for field in book_updates:
            old_values[field] = getattr(listing.book, field)
            new_values[field] = book_updates[field]

        # ثبت اطلاعات قبلی آگهی
        for field in listing_updates:
            old_values[field] = getattr(listing, field)
            new_values[field] = listing_updates[field]

        # اگر درخواست قدیمی Snapshot ندارد،
        # اطلاعات کتاب قبل از ویرایش را برای آن ذخیره می‌کنیم.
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

        # ویرایش اطلاعات کتاب
        if book_updates:
            shared_count = db.scalar(
                select(func.count(Listing.id)).where(
                    Listing.book_id == listing.book_id
                )
            )

            # اگر کتاب بین چند آگهی مشترک باشد،
            # یک نسخه مستقل برای این آگهی ایجاد می‌کنیم.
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

            # هماهنگ‌سازی سال انتشار تکراری در Listing
            if "publication_year" in book_updates:
                listing.publication_year = book_updates[
                    "publication_year"
                ]

        # ویرایش اطلاعات خود آگهی
        for field, value in listing_updates.items():
            setattr(listing, field, value)

        # ثبت تاریخچه تغییرات
        if old_values:
            change = ListingChange(
                listing_id=listing.id,
                actor_id=current_user.id,
                old_values=old_values,
                new_values=new_values,
            )
            db.add(change)

        # اطلاع‌رسانی به درخواست‌دهندگان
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

        # بارگذاری مجدد اطلاعات برای پاسخ API
        listing = db.scalar(
            select(Listing)
            .options(
                joinedload(Listing.book),
                joinedload(Listing.owner),
            )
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
# غیرفعال‌کردن آگهی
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

    listing.status = "inactive"

    try:
        db.commit()
        return {
            "message": "Listing deactivated successfully",
            "listing_id": listing.id,
            "status": listing.status,
        }

    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not deactivate listing")


@router.get("/{listing_id}")
def get_listing(
    listing_id: int,
    db: Session = Depends(get_db),
):
    listing = db.scalar(
        select(Listing)
        .options(
            joinedload(Listing.book),
            joinedload(Listing.owner),
        )
        .where(Listing.id == listing_id)
    )

    if listing is None:
        raise HTTPException(404, "Listing not found")

    return listing_response(listing)
