from fastapi import APIRouter

from src.controllers.overview import get_monthly_overview, get_profile
from src.jwt.auth import CurrentUser
from src.schemas.overview import MonthlyOverviewResponse, ProfileReadResponse

router = APIRouter()


@router.get("/", response_model=ProfileReadResponse)
async def read_profile_route(current_user: CurrentUser) -> ProfileReadResponse:
    return await get_profile(owner_id=current_user.id)


@router.get("/monthly-ideas", response_model=MonthlyOverviewResponse)
async def read_monthly_overview_route(
    current_user: CurrentUser,
) -> MonthlyOverviewResponse:
    return await get_monthly_overview(owner_id=current_user.id)
