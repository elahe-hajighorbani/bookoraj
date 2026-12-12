
"""add chat messages

Revision ID: cd6118b09f01
Revises: 418526083352
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "cd6118b09f01"
down_revision: Union[str, Sequence[str], None] = "418526083352"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "chat_messages",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("sender_id", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["request_id"],
            ["book_requests.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["sender_id"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_chat_messages_id",
        "chat_messages",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_chat_messages_request_id",
        "chat_messages",
        ["request_id"],
        unique=False,
    )
    op.create_index(
        "ix_chat_messages_sender_id",
        "chat_messages",
        ["sender_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_chat_messages_sender_id", table_name="chat_messages")
    op.drop_index("ix_chat_messages_request_id", table_name="chat_messages")
    op.drop_index("ix_chat_messages_id", table_name="chat_messages")
    op.drop_table("chat_messages")
