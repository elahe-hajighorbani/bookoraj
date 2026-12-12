
"""add admin role to users

Revision ID: b0f5b78d08dd
Revises: 66c604a41921
Create Date: 2026-12-11 19:31:16.468604
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b0f5b78d08dd"
down_revision: Union[str, Sequence[str], None] = "66c604a41921"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "is_admin",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "is_admin")
