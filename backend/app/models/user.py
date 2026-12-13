
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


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
        back_populates="owner",
    )

    # Book requests created by this user

    book_requests: Mapped[list["BookRequest"]] = relationship(
        back_populates="requester",
        foreign_keys="BookRequest.requester_id",
    )

    # Book requests cancelled by this admin

    admin_cancelled_requests: Mapped[list["BookRequest"]] = relationship(
        back_populates="admin_cancelled_by",
        foreign_keys="BookRequest.admin_cancelled_by_id",
    )

    # Notifications

    notifications: Mapped[list["Notification"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )

    # Listing changes

    listing_changes: Mapped[list["ListingChange"]] = relationship(
        back_populates="actor",
    )

    # Chat messages

    sent_messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="sender",
    )

    # Conversations

    conversations_as_participant_1: Mapped[list["Conversation"]] = relationship(
        back_populates="participant_1",
        foreign_keys="Conversation.participant_1_id",
    )

    conversations_as_participant_2: Mapped[list["Conversation"]] = relationship(
        back_populates="participant_2",
        foreign_keys="Conversation.participant_2_id",
    )
