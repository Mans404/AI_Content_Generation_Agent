from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class DesignGalleryItem(BaseModel):
    generation_id: UUID
    image_url: str
    prompt_index: int
    idea: str | None = None
    caption: str | None = None
    approved: bool  # True = approved (stored); False = still waiting for review
    created_at: datetime


class DesignGalleryResponse(BaseModel):
    total: int
    items: list[DesignGalleryItem]
