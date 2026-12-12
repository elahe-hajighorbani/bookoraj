
"""add book snapshot to requests

Revision ID: 418526083352
Revises: a1811274c966
Create Date: 2026-12-10 18:52:42.229231
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "418526083352"
down_revision: Union[str, Sequence[str], None] = "a1811274c966"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "book_requests",
        sa.Column(
            "book_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )


def downgrade() -> None:
    op.drop_column("book_requests", "book_snapshot")
