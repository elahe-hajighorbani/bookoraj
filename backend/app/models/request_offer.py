
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class RequestOffer(Base):
    __tablename__ = "request_offers"

    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'accepted', 'rejected', 'superseded')",
            name="ck_request_offers_status",
        ),
        CheckConstraint(
            "duration_days IS NULL OR duration_days > 0",
            name="ck_request_offers_duration_positive",
        ),
        Index(
            "uq_request_offers_one_pending_per_request",
            "request_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True, index=True
    )

    request_id: Mapped[int] = mapped_column(
        ForeignKey("book_requests.id"),
        nullable=False,
        index=True,
    )

    proposer_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    duration_days: Mapped[int | None] = mapped_column(
        Integer, nullable=True
    )

    start_date: Mapped[date | None] = mapped_column(
        Date, nullable=True
    )

    return_date: Mapped[date | None] = mapped_column(
        Date, nullable=True
    )

    exchange_deadline: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    handover_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    message: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default="pending",
        server_default="pending",
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    request: Mapped["BookRequest"] = relationship(
        back_populates="offers"
    )
