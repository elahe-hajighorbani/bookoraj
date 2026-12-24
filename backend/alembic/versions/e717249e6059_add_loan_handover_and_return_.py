
"""add loan handover and return confirmations

Revision ID: e717249e6059
Revises: d9c7a4e21f63
Create Date: 2026-12-18 20:23:40.469012
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e717249e6059"
down_revision: Union[str, Sequence[str], None] = "d9c7a4e21f63"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "book_requests",
        sa.Column(
            "owner_confirmed_handover",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    op.add_column(
        "book_requests",
        sa.Column(
            "requester_confirmed_handover",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    op.add_column(
        "book_requests",
        sa.Column(
            "owner_confirmed_return",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    op.add_column(
        "book_requests",
        sa.Column(
            "requester_confirmed_return",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column(
        "book_requests",
        "requester_confirmed_return",
    )

    op.drop_column(
        "book_requests",
        "owner_confirmed_return",
    )

    op.drop_column(
        "book_requests",
        "requester_confirmed_handover",
    )

    op.drop_column(
        "book_requests",
        "owner_confirmed_handover",
    )
