
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    __table_args__ = (
        CheckConstraint(
            "message_type IN ('text', 'image', 'voice')",
            name="ck_chat_messages_message_type",
        ),
    )

    id: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        index=True,
    )

    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    request_id: Mapped[int | None] = mapped_column(
        ForeignKey("book_requests.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    sender_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )

    content: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    message_type: Mapped[str] = mapped_column(
        String(10),
        default="text",
        server_default="text",
        nullable=False,
    )

    reply_to_id: Mapped[int | None] = mapped_column(
        ForeignKey("chat_messages.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    edited_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    read_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    conversation: Mapped["Conversation"] = relationship(
        back_populates="messages",
    )

    request: Mapped["BookRequest | None"] = relationship(
        back_populates="messages",
    )

    sender: Mapped["User"] = relationship(
        back_populates="sent_messages",
    )

    reply_to: Mapped["ChatMessage | None"] = relationship(
        back_populates="replies",
        remote_side="ChatMessage.id",
        foreign_keys=[reply_to_id],
    )

    replies: Mapped[list["ChatMessage"]] = relationship(
        back_populates="reply_to",
        foreign_keys=[reply_to_id],
    )

    attachments: Mapped[list["ChatAttachment"]] = relationship(
        back_populates="message",
        cascade="all, delete-orphan",
        order_by="ChatAttachment.id",
    )

    hidden_records: Mapped[list["ChatMessageHidden"]] = relationship(
        back_populates="message",
        cascade="all, delete-orphan",
    )

    reports: Mapped[list["ChatMessageReport"]] = relationship(
        back_populates="message",
    )
