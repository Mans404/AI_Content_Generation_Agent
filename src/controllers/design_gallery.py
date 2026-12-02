"""Read-only list of the designs made for the signed-in doctor.

Reads only. It never calls the image provider, never writes to the database
or to storage, and never publishes anything.
"""
from uuid import UUID

from sqlalchemy import func, select

from src.database.companies import async_session_factory
from src.models.companies import DesignImageGenerationModel, DoctorModel, IdeasModel
from src.schemas.design_gallery import DesignGalleryItem, DesignGalleryResponse
from src.services.storage import DESIGN_IMAGES_BUCKET, supabase_storage


def _at(values: list[str] | None, index: int) -> str | None:
    if values is None or index < 0 or index >= len(values):
        return None
    return values[index]


async def list_design_gallery(
    owner_id: UUID, limit: int = 30, offset: int = 0
) -> DesignGalleryResponse:
    async with async_session_factory() as session:
        doctor = await session.scalar(
            select(DoctorModel).where(DoctorModel.owner_id == owner_id)
        )
        if doctor is None:
            return DesignGalleryResponse(total=0, items=[])
        total = await session.scalar(
            select(func.count())
            .select_from(DesignImageGenerationModel)
            .where(DesignImageGenerationModel.company_id == doctor.id)
        )
        rows = (
            await session.execute(
                select(DesignImageGenerationModel, IdeasModel)
                .join(IdeasModel, IdeasModel.id == DesignImageGenerationModel.ideas_id)
                .where(DesignImageGenerationModel.company_id == doctor.id)
                .order_by(
                    DesignImageGenerationModel.created_at.desc(),
                    DesignImageGenerationModel.id,
                )
                .limit(limit)
                .offset(offset)
            )
        ).all()
        items = [
            DesignGalleryItem(
                generation_id=generation.id,
                image_url=supabase_storage.public_url(
                    DESIGN_IMAGES_BUCKET, generation.file_path
                ),
                prompt_index=generation.prompt_index,
                idea=_at(ideas.ideas, generation.prompt_index),
                caption=_at(ideas.captions, generation.prompt_index),
                approved=generation.stored,
                created_at=generation.created_at,
            )
            for generation, ideas in rows
        ]
    return DesignGalleryResponse(total=total or 0, items=items)
