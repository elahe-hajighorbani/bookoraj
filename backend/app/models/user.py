
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.listing import Listing
    from app.models.request import BookRequest
    from app.models.notification import Notification
    from app.models.listing_change import ListingChange
    from app.models.chat_message import ChatMessage
    from app.models.conversation import Conversation
    from app.models.payment import PaymentTransaction, PaidListingSlot


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    full_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    phone_number: Mapped[str] = mapped_column(
        String(20),
        unique=True,
        index=True,
        nullable=False,
    )

    student_number: Mapped[str | None] = mapped_column(
        String(30),
        unique=True,
        nullable=True,
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False,
    )

    is_admin: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
    )

    last_seen_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # Listings
    listings: Mapped[list["Listing"]] = relationship(
        "Listing",
        back_populates="owner",
    )

    # Book requests created by this user
    book_requests: Mapped[list["BookRequest"]] = relationship(
        "BookRequest",
        back_populates="requester",
        foreign_keys="BookRequest.requester_id",
    )

    # Book requests cancelled by this admin
    admin_cancelled_requests: Mapped[list["BookRequest"]] = relationship(
        "BookRequest",
        back_populates="admin_cancelled_by",
        foreign_keys="BookRequest.admin_cancelled_by_id",
    )

    # Notifications
    notifications: Mapped[list["Notification"]] = relationship(
        "Notification",
        back_populates="user",
        cascade="all, delete-orphan",
    )

    # Listing changes
    listing_changes: Mapped[list["ListingChange"]] = relationship(
        "ListingChange",
        back_populates="actor",
    )

    # Chat messages
    sent_messages: Mapped[list["ChatMessage"]] = relationship(
        "ChatMessage",
        back_populates="sender",
    )

    # Conversations
    conversations_as_participant_1: Mapped[list["Conversation"]] = relationship(
        "Conversation",
        back_populates="participant_1",
        foreign_keys="Conversation.participant_1_id",
    )

    conversations_as_participant_2: Mapped[list["Conversation"]] = relationship(
        "Conversation",
        back_populates="participant_2",
        foreign_keys="Conversation.participant_2_id",
    )

    # Payment transactions
    payment_transactions: Mapped[list["PaymentTransaction"]] = relationship(
        "PaymentTransaction",
        back_populates="user",
        cascade="all, delete-orphan",
    )

    # Purchased listing slots
    paid_listing_slots: Mapped[list["PaidListingSlot"]] = relationship(
        "PaidListingSlot",
        back_populates="user",
        cascade="all, delete-orphan",
    )
