
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b71c9f2a6d40"
down_revision: Union[str, Sequence[str], None] = "0a84c538d030"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "request_offers",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("proposer_id", sa.Integer(), nullable=False),
        sa.Column("duration_days", sa.Integer(), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column(
            "return_date",
            sa.Date(),
            nullable=True,
        ),
        sa.Column(
            "exchange_deadline",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.Column(
            "handover_at",
            sa.DateTime(timezone=True),
            nullable=True,
        ),
        sa.Column("message", sa.Text(), nullable=True),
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
            "status IN ('pending', 'accepted', 'rejected', 'superseded')",
            name="ck_request_offers_status",
        ),
        sa.CheckConstraint(
            "duration_days IS NULL OR duration_days > 0",
            name="ck_request_offers_duration_positive",
        ),
        sa.ForeignKeyConstraint(
            ["request_id"], ["book_requests.id"]
        ),
        sa.ForeignKeyConstraint(
            ["proposer_id"], ["users.id"]
        ),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index(
        "ix_request_offers_request_id",
        "request_offers",
        ["request_id"],
    )

    op.create_index(
        "ix_request_offers_proposer_id",
        "request_offers",
        ["proposer_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_request_offers_proposer_id",
        table_name="request_offers",
    )
    op.drop_index(
        "ix_request_offers_request_id",
        table_name="request_offers",
    )
    op.drop_table("request_offers")
