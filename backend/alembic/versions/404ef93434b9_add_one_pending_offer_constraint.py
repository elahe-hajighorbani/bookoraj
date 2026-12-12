
"""add one pending offer constraint

Revision ID: 404ef93434b9
Revises: b71c9f2a6d40
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "404ef93434b9"
down_revision: Union[str, Sequence[str], None] = "b71c9f2a6d40"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "uq_request_offers_one_pending_per_request",
        "request_offers",
        ["request_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
    )


def downgrade() -> None:
    op.drop_index(
        "uq_request_offers_one_pending_per_request",
        table_name="request_offers",
    )
