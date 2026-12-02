"""Glue between the pipeline and logo_overlay: load the doctor's logo, stamp images.

Both functions never raise: a missing logo, a network problem or a bad file
means the image is used as it is. A paid image is never lost because of the logo.
"""
import logging
from uuid import UUID

import httpx
from sqlalchemy import select

from src.agents.design_image_agent import GeneratedImage
from src.database.companies import async_session_factory
from src.models.companies import DoctorModel
from src.services.logo_overlay import MAX_LOGO_BYTES, apply_logo_safe

logger = logging.getLogger(__name__)


async def load_logo(owner_id: UUID) -> bytes | None:
    """The owner's logo bytes, or None (no logo, or it could not be fetched)."""
    try:
        async with async_session_factory() as session:
            url = await session.scalar(
                select(DoctorModel.logo_path).where(DoctorModel.owner_id == owner_id)
            )
        if not url or not str(url).startswith("http"):
            return None
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(url)
            response.raise_for_status()
        if len(response.content) > MAX_LOGO_BYTES:
            logger.warning("Logo file is too large; images are made without it.")
            return None
        return response.content
    except Exception:
        logger.warning("Could not load the logo; images are made without it.",
                       exc_info=True)
        return None


def stamp_image(generated: GeneratedImage, logo_bytes: bytes | None) -> GeneratedImage:
    """The image with the logo on it (PNG), or the same image when not possible."""
    data, extension = apply_logo_safe(generated.data, generated.extension, logo_bytes)
    if data is generated.data:
        return generated
    return GeneratedImage(data=data, extension=extension)
