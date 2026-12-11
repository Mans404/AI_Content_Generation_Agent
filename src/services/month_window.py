"""Turn an optional "YYYY-MM" value into the UTC window of that month.

Kept free of database and network imports so it can be checked on its own.
"""

from datetime import datetime, timezone


def month_start_from(value: str | None, now: datetime | None = None) -> datetime:
    """First moment of the requested month, or of the current one.

    Raises ValueError for anything that is not "YYYY-MM".
    """
    current = now or datetime.now(timezone.utc)
    if value is None or not value.strip():
        return current.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    text = value.strip()
    try:
        parsed = datetime.strptime(text, "%Y-%m")
    except ValueError:
        raise ValueError('month must look like "YYYY-MM"') from None
    return parsed.replace(tzinfo=timezone.utc)


def next_month_start(start: datetime) -> datetime:
    """First moment of the month after `start`."""
    if start.month == 12:
        return start.replace(year=start.year + 1, month=1)
    return start.replace(month=start.month + 1)
