"""Rename companies.posts_per_week to designs_per_month (max 10).

Old values were posts per week, planned as 4 weeks. The new value is the number
of designs per month, so each old value becomes min(old * 4, 10).
"""

from typing import Sequence, Union

from alembic import op


revision: str = "c8d9e0f1a2b3"
down_revision: Union[str, Sequence[str], None] = "b7c8d9e0f1a2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE companies RENAME COLUMN posts_per_week TO designs_per_month")
    op.execute(
        "UPDATE companies SET designs_per_month = "
        "CASE WHEN designs_per_month * 4 > 10 THEN 10 ELSE designs_per_month * 4 END"
    )


def downgrade() -> None:
    # Approximate: designs per month back to posts per week (rounded up, at least 1).
    op.execute(
        "UPDATE companies SET designs_per_month = (designs_per_month + 3) / 4"
    )
    op.execute("ALTER TABLE companies RENAME COLUMN designs_per_month TO posts_per_week")
