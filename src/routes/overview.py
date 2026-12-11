from fastapi import APIRouter, Query

from src.controllers.overview import (
    get_monthly_overview,
    get_occasions,
    get_profile,
)
from src.jwt.auth import CurrentUser
from src.schemas.overview import (
    MonthlyOverviewResponse,
    OccasionsResponse,
    ProfileReadResponse,
)

router = APIRouter()


@router.get("/", response_model=ProfileReadResponse)
async def read_profile_route(current_user: CurrentUser) -> ProfileReadResponse:
    return await get_profile(owner_id=current_user.id)


@router.get("/occasions", response_model=OccasionsResponse)
async def read_occasions_route(
    current_user: CurrentUser,
    month: str | None = Query(
        None,
        description='Month to read as "YYYY-MM". Defaults to the current month.',
    ),
) -> OccasionsResponse:
    return await get_occasions(month=month)


@router.get("/monthly-ideas", response_model=MonthlyOverviewResponse)
async def read_monthly_overview_route(
    current_user: CurrentUser,
    month: str | None = Query(
        None,
        description='Month to read as "YYYY-MM". Defaults to the current month.',
    ),
) -> MonthlyOverviewResponse:
    return await get_monthly_overview(owner_id=current_user.id, month=month)
