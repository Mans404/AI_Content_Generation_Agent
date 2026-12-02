from datetime import datetime

from pydantic import BaseModel

from src.models.companies import DoctorLanguage


class ProfileReadResponse(BaseModel):
    doctor_name: str
    doctor_specialization: str
    language: DoctorLanguage
    audiences: list[str]
    types_of_medical_procedures: list[str]
    strengths: list[str]
    designs_per_month: int
    picture_url: str | None = None
    logo_url: str | None = None


class GeneratedIdea(BaseModel):
    idea: str
    post_type: str | None = None


class MonthlyOverviewResponse(BaseModel):
    month_start: datetime
    topics_saved: bool
    doctor_offers: list[str]
    advice_and_matters_that_most_people_find_confusing: list[str]
    ideas_generated: bool
    ideas_created_at: datetime | None = None
    ideas: list[GeneratedIdea]
