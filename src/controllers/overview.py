"""Read-only views of the company profile and this month's topics and ideas.

Nothing here writes to the database, calls an LLM or touches storage.
"""

from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select

from src.database.companies import async_session_factory
from src.models.companies import DoctorModel, IdeasModel, MonthlyIdeasModel
from src.schemas.overview import (
    GeneratedIdea,
    MonthlyOverviewResponse,
    ProfileReadResponse,
)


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
        doctor_specialization=getattr(
            doctor.doctor_specialization, "value", doctor.doctor_specialization
        ),
        language=doctor.language,
        audiences=list(doctor.audiences or []),
        types_of_medical_procedures=list(doctor.types_of_medical_procedures or []),
        strengths=list(doctor.strengths or []),
        designs_per_month=doctor.designs_per_month,
        picture_url=picture if picture.startswith("http") else None,
        logo_url=doctor.logo_path or None,
    )


async def get_monthly_overview(owner_id: UUID) -> MonthlyOverviewResponse:
    month_start = datetime.now(timezone.utc).replace(
        day=1, hour=0, minute=0, second=0, microsecond=0
    )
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
        ideas_generated=ideas is not None,
        ideas_created_at=ideas.created_at if ideas is not None else None,
        ideas=items,
    )
