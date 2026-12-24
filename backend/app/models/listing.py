from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

from app.models.book import Book
from app.models.user import User
from app.models.book_image import BookImage
from app.models.request import BookRequest
from app.models.listing_change import ListingChange
from app.models.payment import PaidListingSlot

class Listing(Base):
    __tablename__ = "listings"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    book_id: Mapped[int] = mapped_column(
        ForeignKey("books.id"),
        nullable=False,
        index=True,
    )

    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    listing_type: Mapped[str] = mapped_column(
        Enum("exchange", "donation", "loan", name="listing_type"),
        nullable=False,
    )

    condition: Mapped[str] = mapped_column(
        Enum(
            "new",
            "like_new",
            "good",
            "acceptable",
            name="book_condition",
        ),
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        Enum(
            "available",
            "reserved",
            "completed",
            "inactive",
            name="listing_status",
        ),
        default="available",
        nullable=False,
    )

    publication_year: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    book: Mapped["Book"] = relationship(
        back_populates="listings",
    )

    owner: Mapped["User"] = relationship(
        back_populates="listings",
    )

    images: Mapped[list["BookImage"]] = relationship(
        back_populates="listing",
    )

    requests: Mapped[list["BookRequest"]] = relationship(
        back_populates="listing",
    )

    changes: Mapped[list["ListingChange"]] = relationship(
        back_populates="listing",
        cascade="all, delete-orphan",
        order_by="ListingChange.created_at.desc()",
    )

    paid_listing_slots: Mapped[list["PaidListingSlot"]] = relationship(
        back_populates="listing",
    )
