"""extend chat messages and add attachments

Revision ID: 66c604a41921
Revises: b7e4c9a21f63
Create Date: 2026-12-11 11:45:31.607290

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '66c604a41921'
down_revision: Union[str, Sequence[str], None] = 'b7e4c9a21f63'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "chat_attachments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("message_id", sa.Integer(), nullable=False),
        sa.Column("file_type", sa.String(length=10), nullable=False),
        sa.Column("storage_key", sa.String(length=500), nullable=False),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=100), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("duration_seconds", sa.Integer(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "file_type IN ('image', 'voice')",
            name="ck_chat_attachments_file_type",
        ),
        sa.CheckConstraint(
            "size_bytes > 0",
            name="ck_chat_attachments_size_positive",
        ),
        sa.ForeignKeyConstraint(
            ["message_id"],
            ["chat_messages.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("storage_key"),
    )

    op.create_index(
        "ix_chat_attachments_id",
        "chat_attachments",
        ["id"],
    )
    op.create_index(
        "ix_chat_attachments_message_id",
        "chat_attachments",
        ["message_id"],
    )

    op.create_table(
        "chat_message_hidden",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("message_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column(
            "hidden_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["message_id"],
            ["chat_messages.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "message_id",
            "user_id",
            name="uq_chat_message_hidden_user",
        ),
    )

    op.create_index(
        "ix_chat_message_hidden_message_id",
        "chat_message_hidden",
        ["message_id"],
    )
    op.create_index(
        "ix_chat_message_hidden_user_id",
        "chat_message_hidden",
        ["user_id"],
    )

    op.create_table(
        "chat_message_reports",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("message_id", sa.Integer(), nullable=False),
        sa.Column("reporter_id", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(length=100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="pending",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "status IN ('pending', 'reviewed', 'dismissed')",
            name="ck_chat_message_reports_status",
        ),
        sa.ForeignKeyConstraint(
            ["message_id"],
            ["chat_messages.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["reporter_id"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_chat_message_reports_id",
        "chat_message_reports",
        ["id"],
    )
    op.create_index(
        "ix_chat_message_reports_message_id",
        "chat_message_reports",
        ["message_id"],
    )
    op.create_index(
        "ix_chat_message_reports_reporter_id",
        "chat_message_reports",
        ["reporter_id"],
    )

    # Add new message fields.
    op.add_column(
        "chat_messages",
        sa.Column(
            "message_type",
            sa.String(length=10),
            server_default="text",
            nullable=False,
        ),
    )
    op.add_column(
        "chat_messages",
        sa.Column("reply_to_id", sa.Integer(), nullable=True),
    )
    op.add_column(
        "chat_messages",
        sa.Column("edited_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "chat_messages",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "chat_messages",
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
    )

    # Existing messages remain text messages.
    op.alter_column(
        "chat_messages",
        "content",
        existing_type=sa.TEXT(),
        nullable=True,
    )

    op.create_check_constraint(
        "ck_chat_messages_message_type",
        "chat_messages",
        "message_type IN ('text', 'image', 'voice')",
    )

    op.create_index(
        "ix_chat_messages_reply_to_id",
        "chat_messages",
        ["reply_to_id"],
    )

    # Replace the old request foreign key.
    op.drop_constraint(
        "chat_messages_request_id_fkey",
        "chat_messages",
        type_="foreignkey",
    )

    op.create_foreign_key(
        "fk_chat_messages_request_id_book_requests",
        "chat_messages",
        "book_requests",
        ["request_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # Self-referencing foreign key for replies.
    op.create_foreign_key(
        "fk_chat_messages_reply_to_chat_messages",
        "chat_messages",
        "chat_messages",
        ["reply_to_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # Last activity of each user.
    op.add_column(
        "users",
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "last_seen_at")

    op.drop_constraint(
        "fk_chat_messages_reply_to_chat_messages",
        "chat_messages",
        type_="foreignkey",
    )

    op.drop_constraint(
        "fk_chat_messages_request_id_book_requests",
        "chat_messages",
        type_="foreignkey",
    )

    op.create_foreign_key(
        "chat_messages_request_id_fkey",
        "chat_messages",
        "book_requests",
        ["request_id"],
        ["id"],
        ondelete="CASCADE",
    )

    op.drop_index(
        "ix_chat_messages_reply_to_id",
        table_name="chat_messages",
    )

    op.drop_constraint(
        "ck_chat_messages_message_type",
        "chat_messages",
        type_="check",
    )

    op.alter_column(
        "chat_messages",
        "content",
        existing_type=sa.TEXT(),
        nullable=False,
    )

    op.drop_column("chat_messages", "read_at")
    op.drop_column("chat_messages", "deleted_at")
    op.drop_column("chat_messages", "edited_at")
    op.drop_column("chat_messages", "reply_to_id")
    op.drop_column("chat_messages", "message_type")

    op.drop_index(
        "ix_chat_message_reports_reporter_id",
        table_name="chat_message_reports",
    )
    op.drop_index(
        "ix_chat_message_reports_message_id",
        table_name="chat_message_reports",
    )
    op.drop_index(
        "ix_chat_message_reports_id",
        table_name="chat_message_reports",
    )
    op.drop_table("chat_message_reports")

    op.drop_index(
        "ix_chat_message_hidden_user_id",
        table_name="chat_message_hidden",
    )
    op.drop_index(
        "ix_chat_message_hidden_message_id",
        table_name="chat_message_hidden",
    )
    op.drop_table("chat_message_hidden")

    op.drop_index(
        "ix_chat_attachments_message_id",
        table_name="chat_attachments",
    )
    op.drop_index(
        "ix_chat_attachments_id",
        table_name="chat_attachments",
    )
    op.drop_table("chat_attachments")
