"""Company route assembly and public router export."""

from fastapi import APIRouter

from src.routes import autopilot, content, images, overview, profile, design_gallery

companies_router = APIRouter(
    prefix="/api/v1/companies",
    tags=["companies"],
)

companies_router.include_router(profile.router)
companies_router.include_router(overview.router)
companies_router.include_router(content.router)
companies_router.include_router(images.router)
companies_router.include_router(autopilot.router)
companies_router.include_router(design_gallery.router)
