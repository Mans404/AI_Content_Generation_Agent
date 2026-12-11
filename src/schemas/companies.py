from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from src.models.companies import DoctorLanguage, DoctorSpecialization
from src.schemas.doctor_agent import AgentOutput


class DoctorDataResponse(BaseModel):
    doctor_name: str
    city: str | None = None
    doctor_specialization: str
    yourPicture_filename: str
    yourPicture_size: int
    logo_url: str | None = None
    language: DoctorLanguage
    audiences: list[str]
    types_of_medical_procedures: list[str]
    strengths: list[str]
    designs_per_month: int


MONTHLY_QUESTION_FIELDS = (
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


class PermanentDetailsRequest(BaseModel):
    """The permanent answers: asked once, then re-asked every six months.

    Every field is optional, so a partial save keeps the answers it does not
    mention. A field sent as an empty string or null clears it.
    """

    cases_seen: str | None = Field(default=None, max_length=2000)
    ideal_patient: str | None = Field(default=None, max_length=2000)
    common_questions: str | None = Field(default=None, max_length=4000)
    misconceptions: str | None = Field(default=None, max_length=2000)
    off_limits: str | None = Field(default=None, max_length=2000)
    tone: Literal["formal_scientific", "simple_friendly"] | None = None
    on_camera: Literal["yes", "no", "sometimes"] | None = None
    admired_doctors: str | None = Field(default=None, max_length=2000)
    address: str | None = Field(default=None, max_length=500)
    opening_hours: str | None = Field(default=None, max_length=500)
    prices: str | None = Field(default=None, max_length=1000)
    booking_channels: str | None = Field(default=None, max_length=500)
    credentials: str | None = Field(default=None, max_length=2000)


class PermanentDetailsResponse(PermanentDetailsRequest):
    permanent_answered_at: datetime | None = None


class MonthlyIdeasRequest(BaseModel):
    doctor_offers: list[str] = Field(default_factory=list, max_length=10)
    advice_and_matters_that_most_people_find_confusing: list[str] = Field(
        default_factory=list,
        max_length=10,
    )
    # Optional intake fields. They default to empty so a client that only
    # sends the two lists above behaves exactly as before.
    whats_new: str | None = Field(default=None, max_length=2000)
    offers_valid_until: date | None = None
    key_message: str | None = Field(default=None, max_length=2000)
    changes_from_last_month: str | None = Field(default=None, max_length=2000)
    occasions: list[str] | None = Field(default=None, max_length=20)
    # The nine monthly questions. Optional for the same reason as the fields
    # above: a client that does not send them keeps what is stored.
    repeated_cases: str | None = Field(default=None, max_length=4000)
    standout_case: str | None = Field(default=None, max_length=4000)
    focus_service: str | None = Field(default=None, max_length=1000)
    new_offers: str | None = Field(default=None, max_length=2000)
    seasonal_angle: str | None = Field(default=None, max_length=2000)
    social_questions: str | None = Field(default=None, max_length=4000)
    guidance_changes: str | None = Field(default=None, max_length=2000)
    last_month_feedback: str | None = Field(default=None, max_length=2000)
    story_to_tell: str | None = Field(default=None, max_length=2000)


class MonthlyIdeasResponse(MonthlyIdeasRequest):
    month_start: datetime


class StartPlanningResponse(MonthlyIdeasResponse):
    agent_output: AgentOutput
    novelty_note: str | None = None


class DesignPromptsResponse(BaseModel):
    design_prompts: list[str]


class CaptionsResponse(BaseModel):
    captions: list[str]


class DesignImageResponse(BaseModel):
    image_url: str
    prompt_index: int
    remaining_prompts: int


class DesignImageGenerationResponse(BaseModel):
    generation_id: UUID
    image_url: str
    prompt_index: int
    remaining_prompts: int


class DesignImageBatchGenerationResponse(BaseModel):
    generations: list[DesignImageGenerationResponse]


class DesignImageRegenerateRequest(BaseModel):
    feedback: str | None = Field(default=None, max_length=1000)


class DesignImageStatusResponse(BaseModel):
    generation_id: UUID
    image_url: str
    prompt_index: int
    prompt: str
    stored: bool  # False = waiting for user review, True = approved


class DesignImageListResponse(BaseModel):
    total: int
    items: list[DesignImageStatusResponse]
    missing_indexes: list[int]  # designs not generated yet or that failed


class FacebookPostScheduleRequest(BaseModel):
    generation_id: UUID
    schedule_for: datetime | Literal["now"] = "now"
    scheduled_for: datetime | None = None
    live: bool = False


class FacebookPostScheduleResponse(BaseModel):
    schedule_id: UUID
    generation_id: UUID
    image_url: str
    caption: str
    scheduled_for: datetime
    live: bool
    status: str
    facebook_post_id: str | None = None