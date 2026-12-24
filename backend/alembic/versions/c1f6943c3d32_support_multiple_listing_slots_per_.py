
"""support multiple listing slots per payment"""

from alembic import op
import sqlalchemy as sa


revision = "c1f6943c3d32"
down_revision = "02907736f095"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "payment_transactions",
        sa.Column(
            "quantity",
            sa.Integer(),
            nullable=False,
            server_default="1",
        ),
    )

    op.drop_constraint(
        "uq_paid_slot_payment",
        "paid_listing_slots",
        type_="unique",
    )

    op.create_index(
        "ix_paid_listing_slots_payment_id",
        "paid_listing_slots",
        ["payment_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_paid_listing_slots_payment_id",
        table_name="paid_listing_slots",
    )

    op.create_unique_constraint(
        "uq_paid_slot_payment",
        "paid_listing_slots",
        ["payment_id"],
    )

    op.drop_column(
        "payment_transactions",
        "quantity",
    )
