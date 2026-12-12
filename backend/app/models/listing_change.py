
from datetime import datetime

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ListingChange(Base):
    __tablename__ = "listing_changes"

    __table_args__ = (
        Index("ix_listing_changes_listing_created", "listing_id", "created_at"),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    listing_id: Mapped[int] = mapped_column(
        ForeignKey("listings.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    actor_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    old_values: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
    )

    new_values: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
    )

    change_reason: Mapped[str | None] = mapped_column(
        String(250),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    listing: Mapped["Listing"] = relationship(
        back_populates="changes",
    )

    actor: Mapped["User"] = relationship(
        back_populates="listing_changes",
    )
