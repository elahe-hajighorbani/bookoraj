
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.user import User
from app.models.book import Book
from app.models.listing import Listing
from app.models.request import BookRequest


router = APIRouter(prefix="/dev", tags=["Development"])


def check_test_mode():
    if not settings.test_login_enabled:
        raise HTTPException(
            status_code=403,
            detail="Development endpoints are disabled",
        )


DEMO_ACCOUNTS = [
    {
        "full_name": "علی رضایی",
        "phone_number": "09120000001",
    },
    {
        "full_name": "سارا احمدی",
        "phone_number": "09120000002",
    },
]


DEMO_LISTINGS = [
    {
        "owner_phone": "09120000001",
        "title": "بوف کور",
        "author": "صادق هدایت",
        "listing_type": "exchange",
        "condition": "good",
    },
    {
        "owner_phone": "09120000001",
        "title": "مزرعه حیوانات",
        "author": "جورج اورول",
        "listing_type": "donation",
        "condition": "like_new",
    },
    {
        "owner_phone": "09120000001",
        "title": "کافه پیانو",
        "author": "فرهاد جعفری",
        "listing_type": "donation",
        "condition": "good",
    },
    {
        "owner_phone": "09120000002",
        "title": "سووشون",
        "author": "سیمین دانشور",
        "listing_type": "loan",
        "condition": "like_new",
    },
    {
        "owner_phone": "09120000002",
        "title": "خواب غفلت",
        "author": None,
        "listing_type": "exchange",
        "condition": "good",
    },
    {
        "owner_phone": "09120000002",
        "title": "مسخ",
        "author": "فرانتس کافکا",
        "listing_type": "exchange",
        "condition": "like_new",
    },
]


FINAL_REQUEST_STATUSES = {
    "completed",
    "cancelled",
    "rejected",
}


@router.get("/demo-accounts")
def get_demo_accounts():
    check_test_mode()
    return {"accounts": DEMO_ACCOUNTS}


@router.post("/seed")
def seed_demo_data(db: Session = Depends(get_db)):
    check_test_mode()

    created_books = 0
    created_listings = 0

    try:
        # Create demo users if they do not already exist.
        users = {}

        for account in DEMO_ACCOUNTS:
            user = db.scalar(
                select(User).where(
                    User.phone_number == account["phone_number"]
                )
            )

            if user is None:
                user = User(
                    full_name=account["full_name"],
                    phone_number=account["phone_number"],
                )
                db.add(user)
                db.flush()

            users[account["phone_number"]] = user

        # Create books and listings.
        for item in DEMO_LISTINGS:
            owner = users[item["owner_phone"]]

            book = db.scalar(
                select(Book).where(
                    Book.title == item["title"],
                    Book.author == item["author"],
                )
            )

            if book is None:
                book = Book(
                    title=item["title"],
                    author=item["author"],
                )
                db.add(book)
                db.flush()
                created_books += 1

            existing_listing = db.scalar(
                select(Listing).where(
                    Listing.book_id == book.id,
                    Listing.owner_id == owner.id,
                    Listing.listing_type == item["listing_type"],
                )
            )

            if existing_listing is None:
                listing = Listing(
                    book_id=book.id,
                    owner_id=owner.id,
                    listing_type=item["listing_type"],
                    condition=item["condition"],
                    status="available",
                )
                db.add(listing)
                created_listings += 1

            elif existing_listing.status == "completed":
                related_requests = db.scalars(
                    select(BookRequest).where(
                        BookRequest.listing_id == existing_listing.id
                    )
                ).all()

                # Reopen only when every related request is final.
                if all(
                    request.status in FINAL_REQUEST_STATUSES
                    for request in related_requests
                ):
                    existing_listing.status = "available"

        db.commit()

        return {
            "message": "Demo data seeded successfully",
            "users": len(users),
            "books_created": created_books,
            "listings_created": created_listings,
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="An error occurred while creating demo data",
        )
