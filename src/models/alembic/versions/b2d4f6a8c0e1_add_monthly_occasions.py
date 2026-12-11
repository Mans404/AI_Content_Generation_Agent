"""Add monthly_ideas.occasions: the occasions the doctor chose for the month.

Nullable on purpose. NULL means "not answered, use the calendar", while an
empty list means "none this month", which is a real answer.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "b2d4f6a8c0e1"
down_revision: Union[str, Sequence[str], None] = "a9f3c1e7d5b2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "monthly_ideas",
        sa.Column("occasions", sa.JSON(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("monthly_ideas", "occasions")
