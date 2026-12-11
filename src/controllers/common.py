import logging
from pathlib import Path

from src.models.companies import DoctorModel, MonthlyIdeasModel
from src.schemas.doctor_agent import DoctorContext
from src.services.occasions import future_egypt_occasions

logger = logging.getLogger(__name__)

UPLOAD_DIR = Path("uploads/Doctor_designs")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
COMPANY_DESIGN_DIR = Path("uploads/company_designs")
COMPANY_DESIGN_DIR.mkdir(parents=True, exist_ok=True)

MAX_PICTURE_SIZE_BYTES = 5 * 1024 * 1024
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/jpg"}
ALLOWED_EXTENSIONS = (".jpg", ".jpeg")
JPEG_START = b"\xff\xd8\xff"
JPEG_END = b"\xff\xd9"
MAX_MONTHLY_IDEAS = 10

# The permanent and monthly answers, read with getattr so the context still
# builds for a caller that hands over a partial record (the offline tests do)
# and for a database that has not run the latest migration yet.
PERMANENT_CONTEXT_FIELDS = (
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

MONTHLY_CONTEXT_FIELDS = (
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


def _answered(
    doctor: DoctorModel,
    monthly_ideas: MonthlyIdeasModel | None,
) -> dict[str, str]:
    values = {
        name: getattr(doctor, name, None) or "" for name in PERMANENT_CONTEXT_FIELDS
    }
    for name in MONTHLY_CONTEXT_FIELDS:
        values[name] = (
            (getattr(monthly_ideas, name, None) or "")
            if monthly_ideas is not None
            else ""
        )
    return values


def build_doctor_context(
    doctor: DoctorModel,
    monthly_ideas: MonthlyIdeasModel | None = None,
) -> DoctorContext:
    return DoctorContext(
        doctor_id=doctor.id,
        doctor_name=doctor.name,
        doctor_specialization=doctor.doctor_specialization,
        language=doctor.language,
        picture_path=doctor.picture_path,
        audiences=doctor.audiences,
        types_of_medical_procedures=doctor.types_of_medical_procedures,
        doctor_offers=monthly_ideas.doctor_offers if monthly_ideas is not None else [],
        advice_and_matters_that_most_people_find_confusing=(
            monthly_ideas.advice_and_matters_that_most_people_find_confusing
            if monthly_ideas is not None
            else []
        ),
        strengths=doctor.strengths,
        designs_per_month=doctor.designs_per_month,
        # A saved selection wins, even when it is empty ("none this month").
        # No selection at all falls back to the calendar, as before.
        upcoming_occasions=(
            list(monthly_ideas.occasions)
            if monthly_ideas is not None and monthly_ideas.occasions is not None
            else future_egypt_occasions()
        ),
        city=doctor.city or "",
        **_answered(doctor, monthly_ideas),

        whats_new=(monthly_ideas.whats_new or "") if monthly_ideas is not None else "",
        offers_valid_until=(
            monthly_ideas.offers_valid_until if monthly_ideas is not None else None
        ),
        key_message=(
            (monthly_ideas.key_message or "") if monthly_ideas is not None else ""
        ),
        changes_from_last_month=(
            (monthly_ideas.changes_from_last_month or "")
            if monthly_ideas is not None
            else ""
        ),
    )
