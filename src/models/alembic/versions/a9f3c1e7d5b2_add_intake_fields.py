"""Add the intake fields: companies.city and four monthly text fields.

Every column is nullable, so existing rows keep their values and a client
that does not send the new fields behaves exactly as it did before.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "a9f3c1e7d5b2"
down_revision: Union[str, Sequence[str], None] = "c8d9e0f1a2b3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "companies",
        sa.Column("city", sa.String(length=200), nullable=True),
    )
    op.add_column(
        "monthly_ideas",
        sa.Column("whats_new", sa.Text(), nullable=True),
    )
    op.add_column(
        "monthly_ideas",
        sa.Column("offers_valid_until", sa.Date(), nullable=True),
    )
    op.add_column(
        "monthly_ideas",
        sa.Column("key_message", sa.Text(), nullable=True),
    )
    op.add_column(
        "monthly_ideas",
        sa.Column("changes_from_last_month", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("monthly_ideas", "changes_from_last_month")
    op.drop_column("monthly_ideas", "key_message")
    op.drop_column("monthly_ideas", "offers_valid_until")
    op.drop_column("monthly_ideas", "whats_new")
    op.drop_column("companies", "city")
