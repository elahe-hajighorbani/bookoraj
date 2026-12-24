
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class BookRequest(Base):
    __tablename__ = "book_requests"

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    listing_id: Mapped[int] = mapped_column(
        ForeignKey("listings.id"),
        nullable=False,
        index=True,
    )

    requester_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("conversations.id"),
        nullable=False,
        index=True,
    )

    message: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    status: Mapped[str] = mapped_column(
        Enum(
            "pending",
            "approved",
            "rejected",
            "cancelled",
            "completed",
            name="request_status",
        ),
        default="pending",
        nullable=False,
    )

    book_snapshot: Mapped[dict | None] = mapped_column(
        JSONB,
        nullable=True,
    )

    # Donation / Exchange completion confirmation

    owner_confirmed_completion: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
    )

    requester_confirmed_completion: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
    )

    # Loan handover confirmation

    owner_confirmed_handover: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
    )

    requester_confirmed_handover: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
    )

    # Loan return confirmation

    owner_confirmed_return: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
    )

    requester_confirmed_return: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default="false",
        nullable=False,
    )

    # Admin cancellation information

    admin_cancelled_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"),
        nullable=True,
        index=True,
    )

    admin_cancellation_reason: Mapped[str | None] = mapped_column(
        String(250),
        nullable=True,
    )

    admin_cancelled_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    # Timestamps

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # Relationships

    listing: Mapped["Listing"] = relationship(
        back_populates="requests",
    )

    requester: Mapped["User"] = relationship(
        back_populates="book_requests",
        foreign_keys=[requester_id],
    )

    admin_cancelled_by: Mapped["User | None"] = relationship(
        back_populates="admin_cancelled_requests",
        foreign_keys=[admin_cancelled_by_id],
    )

    conversation: Mapped["Conversation"] = relationship(
        back_populates="requests",
    )

    offers: Mapped[list["RequestOffer"]] = relationship(
        back_populates="request",
        cascade="all, delete-orphan",
        order_by="RequestOffer.created_at",
    )

    messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="request",
        passive_deletes=True,
        order_by="ChatMessage.created_at",
    )
