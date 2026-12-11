"""Read-only views of the company profile and this month's topics and ideas.

Nothing here writes to the database, calls an LLM or touches storage.
"""

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select

from src.database.companies import async_session_factory
from src.models.companies import DoctorModel, IdeasModel, MonthlyIdeasModel
from src.schemas.overview import (
    GeneratedIdea,
    MonthlyOverviewResponse,
    OccasionSuggestion,
    OccasionsResponse,
    ProfileReadResponse,
)
from src.services.intake import permanent_due
from src.services.month_window import month_start_from, next_month_start
from src.services.occasions import egypt_occasions_in_month


async def _get_doctor(session, owner_id: UUID) -> DoctorModel:
    doctor = await session.scalar(
        select(DoctorModel).where(DoctorModel.owner_id == owner_id)
    )
    if doctor is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Create a company profile first.",
        )
    return doctor


async def get_profile(owner_id: UUID) -> ProfileReadResponse:
    async with async_session_factory() as session:
        doctor = await _get_doctor(session, owner_id)
    picture = doctor.picture_path or ""
    return ProfileReadResponse(
        doctor_name=doctor.name,
        city=doctor.city,
        doctor_specialization=getattr(
            doctor.doctor_specialization, "value", doctor.doctor_specialization
        ),
        language=doctor.language,
        audiences=list(doctor.audiences or []),
        types_of_medical_procedures=list(doctor.types_of_medical_procedures or []),
        strengths=list(doctor.strengths or []),
        designs_per_month=doctor.designs_per_month,
        cases_seen=doctor.cases_seen,
        ideal_patient=doctor.ideal_patient,
        common_questions=doctor.common_questions,
        misconceptions=doctor.misconceptions,
        off_limits=doctor.off_limits,
        tone=doctor.tone,
        on_camera=doctor.on_camera,
        admired_doctors=doctor.admired_doctors,
        address=doctor.address,
        opening_hours=doctor.opening_hours,
        prices=doctor.prices,
        booking_channels=doctor.booking_channels,
        credentials=doctor.credentials,
        permanent_answered_at=doctor.permanent_answered_at,
        permanent_due=permanent_due(doctor.permanent_answered_at),
        picture_url=picture if picture.startswith("http") else None,
        logo_url=doctor.logo_path or None,
    )


async def get_occasions(month: str | None = None) -> OccasionsResponse:
    """The Egyptian occasions in one month, for the intake screen.

    Read-only and free: the same calendar the planner already uses.
    """
    try:
        month_start = month_start_from(month)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from None
    return OccasionsResponse(
        month_start=month_start,
        occasions=[
            OccasionSuggestion(**item)
            for item in egypt_occasions_in_month(month_start)
        ],
    )


async def get_monthly_overview(
    owner_id: UUID,
    month: str | None = None,
) -> MonthlyOverviewResponse:
    """Read one month of intake.

    `month` is "YYYY-MM" and defaults to the current month, so callers that
    send nothing get exactly the same month they got before.
    """
    try:
        month_start = month_start_from(month)
    except ValueError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from None
    month_end = next_month_start(month_start)
    async with async_session_factory() as session:
        doctor = await _get_doctor(session, owner_id)
        monthly = await session.scalar(
            select(MonthlyIdeasModel).where(
                MonthlyIdeasModel.company_id == doctor.id,
                MonthlyIdeasModel.month_start == month_start,
            )
        )
        ideas = await session.scalar(
            select(IdeasModel)
            .where(
                IdeasModel.company_id == doctor.id,
                IdeasModel.created_at >= month_start,
                IdeasModel.created_at < month_end,
            )
            .order_by(IdeasModel.created_at.desc())
        )

    items: list[GeneratedIdea] = []
    if ideas is not None:
        types = list(ideas.post_types or [])
        for index, text in enumerate(ideas.ideas or []):
            items.append(
                GeneratedIdea(
                    idea=text,
                    post_type=types[index] if index < len(types) else None,
                )
            )
    return MonthlyOverviewResponse(
        month_start=month_start,
        topics_saved=monthly is not None,
        doctor_offers=list(monthly.doctor_offers) if monthly else [],
        advice_and_matters_that_most_people_find_confusing=(
            list(monthly.advice_and_matters_that_most_people_find_confusing)
            if monthly
            else []
        ),
        whats_new=monthly.whats_new if monthly else None,
        offers_valid_until=monthly.offers_valid_until if monthly else None,
        key_message=monthly.key_message if monthly else None,
        changes_from_last_month=monthly.changes_from_last_month if monthly else None,
        occasions=monthly.occasions if monthly else None,
        repeated_cases=monthly.repeated_cases if monthly else None,
        standout_case=monthly.standout_case if monthly else None,
        focus_service=monthly.focus_service if monthly else None,
        new_offers=monthly.new_offers if monthly else None,
        seasonal_angle=monthly.seasonal_angle if monthly else None,
        social_questions=monthly.social_questions if monthly else None,
        guidance_changes=monthly.guidance_changes if monthly else None,
        last_month_feedback=monthly.last_month_feedback if monthly else None,
        story_to_tell=monthly.story_to_tell if monthly else None,
        ideas_generated=ideas is not None,
        ideas_created_at=ideas.created_at if ideas is not None else None,
        ideas=items,
    )
