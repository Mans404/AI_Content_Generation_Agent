"""Add the permanent and monthly question sets.

The permanent answers live on companies and are asked once, then re-asked
every six months; permanent_answered_at is when they were last saved. The nine
monthly answers live on monthly_ideas, one row per month.

Every column is nullable, so existing rows keep their values, and a client that
does not send the new fields behaves exactly as it did before.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "c3e5a7b9d1f2"
down_revision: Union[str, Sequence[str], None] = "b2d4f6a8c0e1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


PERMANENT_TEXT_COLUMNS = (
    "cases_seen",
    "ideal_patient",
    "common_questions",
    "misconceptions",
    "off_limits",
    "admired_doctors",
    "address",
    "opening_hours",
    "prices",
    "booking_channels",
    "credentials",
)

MONTHLY_TEXT_COLUMNS = (
    "repeated_cases",
    "standout_case",
    "focus_service",
    "new_offers",
    "seasonal_angle",
    "social_questions",
    "guidance_changes",
    "last_month_feedback",
    "story_to_tell",
)


def upgrade() -> None:
    for name in PERMANENT_TEXT_COLUMNS:
        op.add_column("companies", sa.Column(name, sa.Text(), nullable=True))
    op.add_column(
        "companies",
        sa.Column("tone", sa.String(length=32), nullable=True),
    )
    op.add_column(
        "companies",
        sa.Column("on_camera", sa.String(length=32), nullable=True),
    )
    op.add_column(
        "companies",
        sa.Column("permanent_answered_at", sa.DateTime(timezone=True), nullable=True),
    )
    for name in MONTHLY_TEXT_COLUMNS:
        op.add_column("monthly_ideas", sa.Column(name, sa.Text(), nullable=True))


def downgrade() -> None:
    for name in MONTHLY_TEXT_COLUMNS:
        op.drop_column("monthly_ideas", name)
    op.drop_column("companies", "permanent_answered_at")
    op.drop_column("companies", "on_camera")
    op.drop_column("companies", "tone")
    for name in PERMANENT_TEXT_COLUMNS:
        op.drop_column("companies", name)
