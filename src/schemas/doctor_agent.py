from datetime import date
from uuid import UUID

from pydantic import BaseModel, Field, ValidationInfo, model_validator

from src.models.companies import DoctorLanguage, DoctorSpecialization


TONE_LABELS = {
    "formal_scientific": "formal and scientific",
    "simple_friendly": "simple and friendly",
}

ON_CAMERA_LABELS = {
    "yes": "yes, comfortable appearing in video and reels",
    "no": "no, do not build ideas around the doctor appearing on camera",
    "sometimes": "sometimes, when the topic suits it",
}


class DoctorContext(BaseModel):
    doctor_id: UUID
    doctor_name: str
    doctor_specialization: DoctorSpecialization
    language: DoctorLanguage
    picture_path: str
    audiences: list[str]
    types_of_medical_procedures: list[str]
    doctor_offers: list[str]
    advice_and_matters_that_most_people_find_confusing: list[str]
    strengths: list[str]
    designs_per_month: int = Field(..., ge=1, le=10)
    upcoming_occasions: list[str] = Field(default_factory=list)

    # The permanent answers. Empty means "not answered", and an empty set
    # leaves the prompt exactly as it was before they existed.
    city: str = ""
    cases_seen: str = ""
    ideal_patient: str = ""
    common_questions: str = ""
    misconceptions: str = ""
    off_limits: str = ""
    tone: str = ""
    on_camera: str = ""
    admired_doctors: str = ""
    address: str = ""
    opening_hours: str = ""
    prices: str = ""
    booking_channels: str = ""
    credentials: str = ""

    # The nine monthly answers.
    repeated_cases: str = ""
    standout_case: str = ""
    focus_service: str = ""
    new_offers: str = ""
    seasonal_angle: str = ""
    social_questions: str = ""
    guidance_changes: str = ""
    last_month_feedback: str = ""
    story_to_tell: str = ""

    # The older monthly fields. Only used when a month has none of the nine,
    # so a month answered before the question set changed still plans well.
    whats_new: str = ""
    offers_valid_until: date | None = None
    key_message: str = ""
    changes_from_last_month: str = ""

    permanent_details: str = ""
    monthly_update: str = ""

    @model_validator(mode="after")
    def render_permanent_details(self) -> "DoctorContext":
        """Build the permanent block, or leave it empty.

        One bullet per answered question; nothing answered means an empty
        string, so the rendered prompt stays exactly as it was.
        """
        if self.permanent_details:
            return self

        def text(value: str) -> str:
            return (value or "").strip()

        lines: list[str] = []
        city = text(self.city)
        if city:
            lines.append(f"Clinic city: {city}")
        if text(self.address):
            lines.append(f"Clinic address: {text(self.address)}")
        if text(self.cases_seen):
            lines.append(f"Cases the doctor most likes to see: {text(self.cases_seen)}")
        if text(self.ideal_patient):
            lines.append(f"The doctor's ideal patient: {text(self.ideal_patient)}")
        if text(self.common_questions):
            lines.append(
                "Questions patients ask the doctor every day: "
                f"{text(self.common_questions)}"
            )
        if text(self.misconceptions):
            lines.append(
                f"Misconceptions the doctor wants to correct: {text(self.misconceptions)}"
            )
        if text(self.off_limits):
            lines.append(f"Topics that are off-limits: {text(self.off_limits)}")
        if text(self.tone):
            label = TONE_LABELS.get(self.tone, self.tone)
            lines.append(f"Preferred tone: {label}")
        if text(self.on_camera):
            label = ON_CAMERA_LABELS.get(self.on_camera, self.on_camera)
            lines.append(f"Appearing in video or reels: {label}")
        if text(self.admired_doctors):
            lines.append(
                "Doctors whose content the doctor admires: "
                f"{text(self.admired_doctors)}"
            )
        if text(self.opening_hours):
            lines.append(f"Opening hours: {text(self.opening_hours)}")
        if text(self.prices):
            lines.append(f"Prices the doctor is willing to publish: {text(self.prices)}")
        if text(self.booking_channels):
            lines.append(f"Booking channels: {text(self.booking_channels)}")
        if text(self.credentials):
            lines.append(
                "Certificates, awards and past workplaces: "
                f"{text(self.credentials)}"
            )

        if lines:
            self.permanent_details = (
                "<permanent_details>\n"
                "What the doctor told us about their practice. Use it where it "
                "fits, and never invent anything beyond it:\n"
                + "\n".join(f"- {line}" for line in lines)
                + "\n</permanent_details>\n"
            )
        return self

    @model_validator(mode="after")
    def render_monthly_update(self) -> "DoctorContext":
        """Build this month's block, or leave it empty.

        The nine monthly answers win. When a month has none of them, the older
        fields are rendered instead, so a month saved before the question set
        changed still reaches the planner.
        """
        if self.monthly_update:
            return self

        def text(value: str) -> str:
            return (value or "").strip()

        # The nine answers, or the older fields when a month has none of them.
        # The offer validity belongs to whichever set is used, so it is added
        # after the choice instead of making the choice for us.
        new_lines: list[str] = []
        if text(self.repeated_cases):
            new_lines.append(
                f"Cases and questions that came up repeatedly: {text(self.repeated_cases)}"
            )
        if text(self.standout_case):
            new_lines.append(f"A standout case this month: {text(self.standout_case)}")
        if text(self.focus_service):
            new_lines.append(f"Service to focus on next month: {text(self.focus_service)}")
        if text(self.new_offers):
            new_lines.append(
                f"New offers, slots, equipment or conferences: {text(self.new_offers)}"
            )
        if text(self.seasonal_angle):
            new_lines.append(f"Seasonal angle: {text(self.seasonal_angle)}")
        if text(self.social_questions):
            new_lines.append(
                "Questions that came in on social media and WhatsApp: "
                f"{text(self.social_questions)}"
            )
        if text(self.guidance_changes):
            new_lines.append(
                f"Changes in medical guidance or research: {text(self.guidance_changes)}"
            )
        if text(self.last_month_feedback):
            new_lines.append(
                "What the doctor thought of last month's content: "
                f"{text(self.last_month_feedback)}"
            )
        if text(self.story_to_tell):
            new_lines.append(
                "Something that happened that they want turned into content: "
                f"{text(self.story_to_tell)}"
            )

        legacy_lines: list[str] = []
        if text(self.whats_new):
            legacy_lines.append(f"What is new this month: {text(self.whats_new)}")
        if text(self.key_message):
            legacy_lines.append(
                "One message the doctor wants to get across this month: "
                f"{text(self.key_message)}"
            )
        if text(self.changes_from_last_month):
            legacy_lines.append(
                f"Changes from last month: {text(self.changes_from_last_month)}"
            )

        lines = new_lines or legacy_lines
        if lines and self.offers_valid_until is not None:
            lines.append(
                "The current offers are valid until "
                f"{self.offers_valid_until.isoformat()}."
            )

        if lines:
            self.monthly_update = (
                "<monthly_update>\n"
                "This month's answers. Use them where they fit the profile and "
                "do not invent anything beyond them:\n"
                + "\n".join(f"- {line}" for line in lines)
                + "\n</monthly_update>\n"
            )
        return self


class AgentOutput(BaseModel):
    ideas: list[str]
    post_types: list[str]

    @model_validator(mode="after")
    def validate_post_counts(self, info: ValidationInfo) -> "AgentOutput":
        designs_per_month = info.context.get("designs_per_month") if info.context else None

        if designs_per_month is not None:
            expected_count = designs_per_month

            
            self.ideas = self.ideas[:expected_count]
            self.post_types = self.post_types[:expected_count]

            if len(self.ideas) < expected_count or len(self.post_types) < expected_count:
                raise ValueError(
                    "ideas and post_types must each contain "
                    f"{expected_count} items for {designs_per_month} designs per month"
                )

        if len(self.ideas) != len(self.post_types):
            raise ValueError("ideas and post_types must have the same length")

        return self


class DesignPromptOutput(BaseModel):
    design_prompts: list[str]

    @model_validator(mode="after")
    def validate_prompt_count(self) -> "DesignPromptOutput":
        if not self.design_prompts:
            raise ValueError("design_prompts must contain at least one prompt")
        return self


class CaptionOutput(BaseModel):
    captions: list[str]

    @model_validator(mode="after")
    def validate_captions(self) -> "CaptionOutput":
        if not self.captions:
            raise ValueError("captions must contain at least one caption")
        return self