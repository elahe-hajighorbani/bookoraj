
"""add completion confirmations

Revision ID: 0a84c538d030
Revises: e2ab643ed821
Create Date: 2026-11-27 20:50:17.119356
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0a84c538d030"
down_revision: Union[str, Sequence[str], None] = "e2ab643ed821"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add completion confirmation columns."""

    op.add_column(
        "book_requests",
        sa.Column(
            "owner_confirmed_completion",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    op.add_column(
        "book_requests",
        sa.Column(
            "requester_confirmed_completion",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    """Remove completion confirmation columns."""

    op.drop_column(
        "book_requests",
        "requester_confirmed_completion",
    )

    op.drop_column(
        "book_requests",
        "owner_confirmed_completion",
    )
