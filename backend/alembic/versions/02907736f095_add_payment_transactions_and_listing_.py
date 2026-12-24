
"""add payment transactions and listing slots

Revision ID: 02907736f095
Revises: 5e407e120c87
Create Date: 2026-12-21 16:33:17.021263
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "02907736f095"
down_revision: Union[str, Sequence[str], None] = "5e407e120c87"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "payment_transactions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(length=10), nullable=False),
        sa.Column("purpose", sa.String(length=50), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("reference", sa.String(length=100), nullable=False),
        sa.Column("idempotency_key", sa.String(length=100), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("idempotency_key"),
    )

    op.create_index(
        op.f("ix_payment_transactions_id"),
        "payment_transactions",
        ["id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_payment_transactions_reference"),
        "payment_transactions",
        ["reference"],
        unique=True,
    )
    op.create_index(
        op.f("ix_payment_transactions_status"),
        "payment_transactions",
        ["status"],
        unique=False,
    )
    op.create_index(
        op.f("ix_payment_transactions_user_id"),
        "payment_transactions",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "paid_listing_slots",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("payment_id", sa.Integer(), nullable=False),
        sa.Column("listing_id", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["listing_id"], ["listings.id"], ondelete="SET NULL"
        ),
        sa.ForeignKeyConstraint(
            ["payment_id"],
            ["payment_transactions.id"],
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("payment_id", name="uq_paid_slot_payment"),
    )

    op.create_index(
        op.f("ix_paid_listing_slots_id"),
        "paid_listing_slots",
        ["id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_paid_listing_slots_listing_id"),
        "paid_listing_slots",
        ["listing_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_paid_listing_slots_status"),
        "paid_listing_slots",
        ["status"],
        unique=False,
    )
    op.create_index(
        op.f("ix_paid_listing_slots_user_id"),
        "paid_listing_slots",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_paid_listing_slots_user_id"),
        table_name="paid_listing_slots",
    )
    op.drop_index(
        op.f("ix_paid_listing_slots_status"),
        table_name="paid_listing_slots",
    )
    op.drop_index(
        op.f("ix_paid_listing_slots_listing_id"),
        table_name="paid_listing_slots",
    )
    op.drop_index(
        op.f("ix_paid_listing_slots_id"),
        table_name="paid_listing_slots",
    )
    op.drop_table("paid_listing_slots")

    op.drop_index(
        op.f("ix_payment_transactions_user_id"),
        table_name="payment_transactions",
    )
    op.drop_index(
        op.f("ix_payment_transactions_status"),
        table_name="payment_transactions",
    )
    op.drop_index(
        op.f("ix_payment_transactions_reference"),
        table_name="payment_transactions",
    )
    op.drop_index(
        op.f("ix_payment_transactions_id"),
        table_name="payment_transactions",
    )
    op.drop_table("payment_transactions")
