from typing import Annotated

from fastapi import APIRouter, File, Form, Response, UploadFile, status
from pydantic import StringConstraints

from src.controllers.profile import (
    create_or_update_company,
    create_or_update_monthly_ideas,
    create_or_update_permanent_details,
)
from src.jwt.auth import CurrentUser
from src.models.companies import DoctorLanguage, DoctorSpecialization
from src.schemas.companies import (
    DoctorDataResponse,
    MonthlyIdeasRequest,
    MonthlyIdeasResponse,
    PermanentDetailsRequest,
    PermanentDetailsResponse,
)


router = APIRouter()

MAX_LIST_ITEMS = 20
MAX_DESIGNS_PER_MONTH = 10

DoctorName = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
]

DoctorProfileItem = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=500),
]


@router.post("/", response_model=DoctorDataResponse)
async def create_companies_route(
    current_user: CurrentUser,
    response: Response,
    doctor_name: DoctorName = Form(...),
    doctor_specialization: DoctorSpecialization = Form(DoctorSpecialization.OTHER),
    yourPicture: UploadFile | None = File(None),
    logo: UploadFile | None = File(None),
    language: DoctorLanguage = Form(DoctorLanguage.EN),
    audiences: list[DoctorProfileItem] = Form([], max_length=MAX_LIST_ITEMS),
    types_of_medical_procedures: list[DoctorProfileItem] = Form(
        [], max_length=MAX_LIST_ITEMS
    ),
    strengths: list[DoctorProfileItem] = Form([], max_length=MAX_LIST_ITEMS),
    designs_per_month: int = Form(10, ge=1, le=MAX_DESIGNS_PER_MONTH),
    city: str | None = Form(None, max_length=200),
) -> DoctorDataResponse:
    doctor_response, created = await create_or_update_company(
        owner_id=current_user.id,
        doctor_name=doctor_name,
        doctor_specialization=doctor_specialization,
        yourPicture=yourPicture,
        logo=logo,
        language=language,
        audiences=audiences,
        types_of_medical_procedures=types_of_medical_procedures,
        strengths=strengths,
        designs_per_month=designs_per_month,
        city=city,
    )
    response.status_code = (
        status.HTTP_201_CREATED if created else status.HTTP_200_OK
    )
    return doctor_response


@router.post("/monthly-ideas", response_model=MonthlyIdeasResponse)
async def create_monthly_ideas_route(
    current_user: CurrentUser,
    monthly_ideas: MonthlyIdeasRequest,
) -> MonthlyIdeasResponse:
    return await create_or_update_monthly_ideas(
        owner_id=current_user.id,
        # Only the keys he actually sent are written; the rest keep their
        # stored value, so a partial save never wipes an answer.
        provided=set(monthly_ideas.model_fields_set),
        doctor_offers=monthly_ideas.doctor_offers,
        advice_and_matters_that_most_people_find_confusing=(
            monthly_ideas.advice_and_matters_that_most_people_find_confusing
        ),
        whats_new=monthly_ideas.whats_new,
        offers_valid_until=monthly_ideas.offers_valid_until,
        key_message=monthly_ideas.key_message,
        changes_from_last_month=monthly_ideas.changes_from_last_month,
        occasions=monthly_ideas.occasions,
        repeated_cases=monthly_ideas.repeated_cases,
        standout_case=monthly_ideas.standout_case,
        focus_service=monthly_ideas.focus_service,
        new_offers=monthly_ideas.new_offers,
        seasonal_angle=monthly_ideas.seasonal_angle,
        social_questions=monthly_ideas.social_questions,
        guidance_changes=monthly_ideas.guidance_changes,
        last_month_feedback=monthly_ideas.last_month_feedback,
        story_to_tell=monthly_ideas.story_to_tell,
    )


@router.post("/details", response_model=PermanentDetailsResponse)
async def create_permanent_details_route(
    current_user: CurrentUser,
    details: PermanentDetailsRequest,
) -> PermanentDetailsResponse:
    # Only the keys he actually sent are written; the rest keep their stored
    # answer, so editing the wizard never wipes a question left alone.
    return await create_or_update_permanent_details(
        owner_id=current_user.id,
        provided=set(details.model_fields_set),
        values=details.model_dump(exclude_unset=True),
    )
