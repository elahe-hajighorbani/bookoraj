from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Conversation(Base):
    __tablename__ = "conversations"

    __table_args__ = (
        UniqueConstraint(
            "participant_1_id",
            "participant_2_id",
            name="uq_conversations_participants",
        ),
        CheckConstraint(
            "participant_1_id < participant_2_id",
            name="ck_conversations_participants_order",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    participant_1_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    participant_2_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    participant_1: Mapped["User"] = relationship(
        foreign_keys=[participant_1_id],
        back_populates="conversations_as_participant_1",
    )

    participant_2: Mapped["User"] = relationship(
        foreign_keys=[participant_2_id],
        back_populates="conversations_as_participant_2",
    )

    requests: Mapped[list["BookRequest"]] = relationship(
        back_populates="conversation",
        order_by="BookRequest.created_at",
    )

    messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="ChatMessage.created_at",
    )