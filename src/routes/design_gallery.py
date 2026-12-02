from fastapi import APIRouter, Query

from src.controllers.design_gallery import list_design_gallery
from src.jwt.auth import CurrentUser
from src.schemas.design_gallery import DesignGalleryResponse

router = APIRouter()


@router.get("/design-images", response_model=DesignGalleryResponse)
async def list_design_gallery_route(
    current_user: CurrentUser,
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> DesignGalleryResponse:
    return await list_design_gallery(current_user.id, limit, offset)
