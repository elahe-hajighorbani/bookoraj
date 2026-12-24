"""add admin request cancellation metadata

Revision ID: d9c7a4e21f63
Revises: b0f5b78d08dd
"""

from alembic import op
import sqlalchemy as sa


revision = "d9c7a4e21f63"
down_revision = "b0f5b78d08dd"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "book_requests",
        sa.Column(
            "admin_cancelled_by_id",
            sa.Integer(),
            nullable=True,
        ),
    )

    op.add_column(
        "book_requests",
        sa.Column(
            "admin_cancellation_reason",
            sa.String(length=250),
            nullable=True,
        ),
    )

    op.add_column(
        "book_requests",
        sa.Column(
            "admin_cancelled_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
    )

    op.create_index(
        "ix_book_requests_admin_cancelled_by_id",
        "book_requests",
        ["admin_cancelled_by_id"],
    )

    op.create_foreign_key(
        "fk_book_requests_admin_cancelled_by_id_users",
        "book_requests",
        "users",
        ["admin_cancelled_by_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_book_requests_admin_cancelled_by_id_users",
        "book_requests",
        type_="foreignkey",
    )

    op.drop_index(
        "ix_book_requests_admin_cancelled_by_id",
        table_name="book_requests",
    )

    op.drop_column("book_requests", "admin_cancelled_at")
    op.drop_column("book_requests", "admin_cancellation_reason")
    op.drop_column("book_requests", "admin_cancelled_by_id")