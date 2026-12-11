from datetime import date, datetime

from pydantic import BaseModel

from src.models.companies import DoctorLanguage


class ProfileReadResponse(BaseModel):
    doctor_name: str
    city: str | None = None
    doctor_specialization: str
    language: DoctorLanguage
    audiences: list[str]
    types_of_medical_procedures: list[str]
    strengths: list[str]
    designs_per_month: int
    picture_url: str | None = None
    logo_url: str | None = None
    # The permanent answers, and when they were last saved. permanent_due is
    # true when they have never been answered or are older than six months,
    # which is what the refresh banner on the site reads.
    cases_seen: str | None = None
    ideal_patient: str | None = None
    common_questions: str | None = None
    misconceptions: str | None = None
    off_limits: str | None = None
    tone: str | None = None
    on_camera: str | None = None
    admired_doctors: str | None = None
    address: str | None = None
    opening_hours: str | None = None
    prices: str | None = None
    booking_channels: str | None = None
    credentials: str | None = None
    permanent_answered_at: datetime | None = None
    permanent_due: bool = True


class OccasionSuggestion(BaseModel):
    date: date
    name: str
    name_ar: str | None = None
    value: str


class OccasionsResponse(BaseModel):
    month_start: datetime
    occasions: list[OccasionSuggestion]


class GeneratedIdea(BaseModel):
    idea: str
    post_type: str | None = None


class MonthlyOverviewResponse(BaseModel):
    month_start: datetime
    topics_saved: bool
    doctor_offers: list[str]
    advice_and_matters_that_most_people_find_confusing: list[str]
    whats_new: str | None = None
    offers_valid_until: date | None = None
    key_message: str | None = None
    changes_from_last_month: str | None = None
    occasions: list[str] | None = None
    repeated_cases: str | None = None
    standout_case: str | None = None
    focus_service: str | None = None
    new_offers: str | None = None
    seasonal_angle: str | None = None
    social_questions: str | None = None
    guidance_changes: str | None = None
    last_month_feedback: str | None = None
    story_to_tell: str | None = None
    ideas_generated: bool
    ideas_created_at: datetime | None = None
    ideas: list[GeneratedIdea]
