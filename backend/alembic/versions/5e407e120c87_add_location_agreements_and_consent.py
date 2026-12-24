
"""add location agreements and consent

Revision ID: 5e407e120c87
Revises: e717249e6059
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "5e407e120c87"
down_revision: Union[str, Sequence[str], None] = "e717249e6059"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "location_agreements",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("proposer_id", sa.Integer(), nullable=False),
        sa.Column("latitude", sa.Numeric(10, 7), nullable=False),
        sa.Column("longitude", sa.Numeric(10, 7), nullable=False),
        sa.Column("place_name", sa.String(250)),
        sa.Column("description", sa.Text()),
        sa.Column("is_current", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("superseded_at", sa.DateTime(timezone=True)),
        sa.Column("owner_approved_at", sa.DateTime(timezone=True)),
        sa.Column("requester_approved_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("latitude >= -90 AND latitude <= 90", name="ck_location_agreement_latitude"),
        sa.CheckConstraint("longitude >= -180 AND longitude <= 180", name="ck_location_agreement_longitude"),
        sa.ForeignKeyConstraint(["proposer_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["request_id"], ["book_requests.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_location_agreements_id", "location_agreements", ["id"])
    op.create_index("ix_location_agreements_proposer_id", "location_agreements", ["proposer_id"])
    op.create_index("ix_location_agreements_request_id", "location_agreements", ["request_id"])
    op.create_index(
        "uq_location_agreement_current",
        "location_agreements",
        ["request_id"],
        unique=True,
        postgresql_where=sa.text("is_current = true"),
    )

    op.create_table(
        "location_sharing_consents",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("granted_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.ForeignKeyConstraint(["request_id"], ["book_requests.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_location_sharing_consents_id", "location_sharing_consents", ["id"])
    op.create_index("ix_location_sharing_consents_request_id", "location_sharing_consents", ["request_id"])
    op.create_index("ix_location_sharing_consents_user_id", "location_sharing_consents", ["user_id"])
    op.create_index(
        "uq_location_consent_active",
        "location_sharing_consents",
        ["request_id", "user_id"],
        unique=True,
        postgresql_where=sa.text("revoked_at IS NULL"),
    )

    op.create_table(
        "location_agreement_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("agreement_id", sa.Integer()),
        sa.Column("actor_id", sa.Integer(), nullable=False),
        sa.Column("event_type", sa.String(50), nullable=False),
        sa.Column("details", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["agreement_id"], ["location_agreements.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["request_id"], ["book_requests.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_location_agreement_events_actor_id", "location_agreement_events", ["actor_id"])
    op.create_index("ix_location_agreement_events_agreement_id", "location_agreement_events", ["agreement_id"])
    op.create_index("ix_location_agreement_events_id", "location_agreement_events", ["id"])
    op.create_index("ix_location_agreement_events_request_id", "location_agreement_events", ["request_id"])

    op.create_table(
        "shared_user_locations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("request_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("consent_id", sa.Integer(), nullable=False),
        sa.Column("latitude", sa.Numeric(10, 7)),
        sa.Column("longitude", sa.Numeric(10, 7)),
        sa.Column("accuracy_m", sa.Numeric(8, 2)),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("latitude IS NULL OR (latitude >= -90 AND latitude <= 90)", name="ck_shared_location_latitude"),
        sa.CheckConstraint("longitude IS NULL OR (longitude >= -180 AND longitude <= 180)", name="ck_shared_location_longitude"),
        sa.ForeignKeyConstraint(["consent_id"], ["location_sharing_consents.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["request_id"], ["book_requests.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )
    op.create_index("ix_shared_user_locations_consent_id", "shared_user_locations", ["consent_id"])
    op.create_index("ix_shared_user_locations_id", "shared_user_locations", ["id"])
    op.create_index("ix_shared_user_locations_request_id", "shared_user_locations", ["request_id"])
    op.create_index("ix_shared_user_locations_user_id", "shared_user_locations", ["user_id"])


def downgrade() -> None:
    op.drop_table("shared_user_locations")
    op.drop_table("location_agreement_events")
    op.drop_table("location_sharing_consents")
    op.drop_table("location_agreements")
