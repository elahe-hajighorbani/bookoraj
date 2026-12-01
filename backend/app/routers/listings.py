
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, or_
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.dependencies import get_current_user
from app.models.book import Book
from app.models.listing import Listing
from app.models.user import User


router = APIRouter(prefix="/listings", tags=["Listings"])


class ListingCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    author: str | None = Field(default=None, max_length=150)
    isbn: str | None = Field(default=None, max_length=20)
    publisher: str | None = Field(default=None, max_length=150)
    publication_year: int | None = Field(default=None, ge=0, le=2100)
    description: str | None = None

    listing_type: Literal["exchange", "donation", "loan"]
    condition: Literal["new", "like_new", "good", "acceptable"]


class ListingUpdate(BaseModel):
    listing_type: Literal["exchange", "donation", "loan"] | None = None
    condition: Literal["new", "like_new", "good", "acceptable"] | None = None
    publication_year: int | None = Field(default=None, ge=0, le=2100)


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
        book = None

        if data.isbn:
            book = db.scalar(
                select(Book).where(Book.isbn == data.isbn)
            )

        if book is None:
            book = Book(
                title=data.title.strip(),
                author=data.author,
                isbn=data.isbn,
                publisher=data.publisher,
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

    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not create listing")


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
    listing = db.get(Listing, listing_id)

    if listing is None:
        raise HTTPException(404, "Listing not found")

    if listing.owner_id != current_user.id:
        raise HTTPException(403, "You do not own this listing")

    updates = data.model_dump(exclude_unset=True, exclude_none=True)

    if not updates:
        raise HTTPException(400, "No valid changes provided")

    for field, value in updates.items():
        setattr(listing, field, value)

    try:
        db.commit()
        db.refresh(listing)

        listing = db.scalar(
            select(Listing)
            .options(
                joinedload(Listing.book),
                joinedload(Listing.owner),
            )
            .where(Listing.id == listing_id)
        )

        return listing_response(listing)

    except Exception:
        db.rollback()
        raise HTTPException(500, "Could not update listing")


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
