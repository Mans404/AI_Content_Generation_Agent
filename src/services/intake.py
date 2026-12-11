"""Small, pure rules for the intake saves.

Kept out of the controllers so they can be checked without a database.
"""

from datetime import datetime, timedelta, timezone

# How long a permanent answer stays fresh before the doctor is asked again.
PERMANENT_REFRESH_DAYS = 183

MONTHLY_FIELDS = (
    "doctor_offers",
    "advice_and_matters_that_most_people_find_confusing",
    "whats_new",
    "offers_valid_until",
    "key_message",
    "changes_from_last_month",
    "occasions",
    # The nine monthly questions.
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

PERMANENT_DETAIL_FIELDS = (
    "cases_seen",
    "ideal_patient",
    "common_questions",
    "misconceptions",
    "off_limits",
    "tone",
    "on_camera",
    "admired_doctors",
    "address",
    "opening_hours",
    "prices",
    "booking_channels",
    "credentials",
)


def provided_writes(
    provided: set[str] | None,
    values: dict[str, object],
) -> dict[str, object]:
    """Keep only the fields the caller actually sent.

    `provided` is the set of JSON keys in the request body. None means "the
    caller sent everything", which is what older callers do. Dropping the
    absent keys is what stops a partial save, or an old client, from wiping
    answers it never mentioned.
    """
    if provided is None:
        return dict(values)
    return {name: value for name, value in values.items() if name in provided}


def monthly_writes(
    provided: set[str] | None,
    values: dict[str, object],
) -> dict[str, object]:
    """Keep only the monthly fields the caller actually sent."""
    return provided_writes(provided, values)


def permanent_writes(
    provided: set[str] | None,
    values: dict[str, object],
) -> dict[str, object]:
    """Keep only the permanent fields the caller actually sent.

    This is what makes the wizard work as an edit: a question the doctor left
    alone is not sent, so it keeps its stored answer, while a question they
    cleared on purpose arrives as an empty value and is cleared.
    """
    return provided_writes(provided, values)


def clean_text(value: object) -> str | None:
    """A blank answer means "not answered", not the literal empty string."""
    if value is None:
        return None
    if not isinstance(value, str):
        return value  # type: ignore[return-value]
    return value.strip() or None


def clean_city(value: str | None) -> str | None:
    """A blank city means "no city", not the literal empty string."""
    if value is None:
        return None
    return value.strip() or None


def permanent_due(
    answered_at: datetime | None,
    now: datetime | None = None,
) -> bool:
    """Whether the permanent questions should be asked again.

    Never answered counts as due. A stored answer older than six months counts
    as due, so the doctor is asked to refresh what has changed.
    """
    if answered_at is None:
        return True
    current = now or datetime.now(timezone.utc)
    if answered_at.tzinfo is None:
        answered_at = answered_at.replace(tzinfo=timezone.utc)
    return current - answered_at >= timedelta(days=PERMANENT_REFRESH_DAYS)
