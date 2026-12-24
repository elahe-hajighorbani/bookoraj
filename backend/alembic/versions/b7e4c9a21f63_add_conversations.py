
"""add conversations

Revision ID: b7e4c9a21f63
Revises: cd6118b09f01
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b7e4c9a21f63"
down_revision: Union[str, Sequence[str], None] = "cd6118b09f01"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ساخت جدول گفت‌وگوها
    op.create_table(
        "conversations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("participant_1_id", sa.Integer(), nullable=False),
        sa.Column("participant_2_id", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "participant_1_id < participant_2_id",
            name="ck_conversations_participants_order",
        ),
        sa.ForeignKeyConstraint(
            ["participant_1_id"],
            ["users.id"],
        ),
        sa.ForeignKeyConstraint(
            ["participant_2_id"],
            ["users.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "participant_1_id",
            "participant_2_id",
            name="uq_conversations_participants",
        ),
    )

    op.create_index(
        "ix_conversations_id",
        "conversations",
        ["id"],
        unique=False,
    )
    op.create_index(
        "ix_conversations_participant_1_id",
        "conversations",
        ["participant_1_id"],
        unique=False,
    )
    op.create_index(
        "ix_conversations_participant_2_id",
        "conversations",
        ["participant_2_id"],
        unique=False,
    )

    # ستون‌های ارتباط با گفت‌وگو را ابتدا nullable می‌سازیم
    op.add_column(
        "book_requests",
        sa.Column("conversation_id", sa.Integer(), nullable=True),
    )

    op.add_column(
        "chat_messages",
        sa.Column("conversation_id", sa.Integer(), nullable=True),
    )

    op.create_foreign_key(
        "fk_book_requests_conversation_id",
        "book_requests",
        "conversations",
        ["conversation_id"],
        ["id"],
    )

    op.create_foreign_key(
        "fk_chat_messages_conversation_id",
        "chat_messages",
        "conversations",
        ["conversation_id"],
        ["id"],
        ondelete="CASCADE",
    )

    op.create_index(
        "ix_book_requests_conversation_id",
        "book_requests",
        ["conversation_id"],
        unique=False,
    )

    op.create_index(
        "ix_chat_messages_conversation_id",
        "chat_messages",
        ["conversation_id"],
        unique=False,
    )

    # ایجاد یک گفت‌وگو برای هر جفت کاربر دارای درخواست قبلی
    op.execute(
        """
        INSERT INTO conversations (
            participant_1_id,
            participant_2_id
        )
        SELECT DISTINCT
            LEAST(l.owner_id, br.requester_id),
            GREATEST(l.owner_id, br.requester_id)
        FROM book_requests br
        JOIN listings l ON l.id = br.listing_id
        WHERE l.owner_id <> br.requester_id
        """
    )

    # اتصال تمام درخواست‌های قبلی به گفت‌وگوی مربوط
    op.execute(
        """
        UPDATE book_requests br
        SET conversation_id = c.id
        FROM listings l, conversations c
        WHERE l.id = br.listing_id
          AND c.participant_1_id =
              LEAST(l.owner_id, br.requester_id)
          AND c.participant_2_id =
              GREATEST(l.owner_id, br.requester_id)
        """
    )

    # انتقال ارتباط پیام‌های قبلی به گفت‌وگوی مشترک
    op.execute(
        """
        UPDATE chat_messages cm
        SET conversation_id = br.conversation_id
        FROM book_requests br
        WHERE cm.request_id = br.id
        """
    )

    # پس از انتقال اطلاعات، ستون‌ها اجباری می‌شوند
    op.alter_column(
        "book_requests",
        "conversation_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.alter_column(
        "chat_messages",
        "conversation_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    # پیام جدید می‌تواند مستقل از یک درخواست خاص باشد
    op.alter_column(
        "chat_messages",
        "request_id",
        existing_type=sa.Integer(),
        nullable=True,
    )


def downgrade() -> None:
    # برای برگشت، پیام‌های جدید بدون request_id را به یک درخواست
    # از همان گفت‌وگو متصل می‌کنیم.
    op.execute(
        """
        UPDATE chat_messages cm
        SET request_id = source.request_id
        FROM (
            SELECT conversation_id, MIN(id) AS request_id
            FROM book_requests
            GROUP BY conversation_id
        ) source
        WHERE cm.conversation_id = source.conversation_id
          AND cm.request_id IS NULL
        """
    )

    op.alter_column(
        "chat_messages",
        "request_id",
        existing_type=sa.Integer(),
        nullable=False,
    )

    op.drop_index(
        "ix_chat_messages_conversation_id",
        table_name="chat_messages",
    )
    op.drop_index(
        "ix_book_requests_conversation_id",
        table_name="book_requests",
    )

    op.drop_constraint(
        "fk_chat_messages_conversation_id",
        "chat_messages",
        type_="foreignkey",
    )
    op.drop_constraint(
        "fk_book_requests_conversation_id",
        "book_requests",
        type_="foreignkey",
    )

    op.drop_column("chat_messages", "conversation_id")
    op.drop_column("book_requests", "conversation_id")

    op.drop_index(
        "ix_conversations_participant_2_id",
        table_name="conversations",
    )
    op.drop_index(
        "ix_conversations_participant_1_id",
        table_name="conversations",
    )
    op.drop_index(
        "ix_conversations_id",
        table_name="conversations",
    )

    op.drop_table("conversations")
