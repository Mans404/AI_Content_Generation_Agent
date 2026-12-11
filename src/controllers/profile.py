import logging
from datetime import date, datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import select

from src.controllers.common import (
    ALLOWED_CONTENT_TYPES,
    ALLOWED_EXTENSIONS,
    JPEG_END,
    JPEG_START,
    MAX_MONTHLY_IDEAS,
    MAX_PICTURE_SIZE_BYTES,
)
from src.database.companies import async_session_factory
from src.models.companies import (
    DoctorLanguage,
    DoctorModel,
    DoctorSpecialization,
    MonthlyIdeasModel,
)
from src.schemas.companies import (
    DoctorDataResponse,
    MonthlyIdeasResponse,
    PermanentDetailsResponse,
)
from src.services.intake import (
    PERMANENT_DETAIL_FIELDS,
    clean_city,
    clean_text,
    monthly_writes,
    permanent_writes,
)
from src.services.logo_overlay import MAX_LOGO_BYTES, LogoError, validate_logo
from src.services.storage import (
    DOCTOR_IMAGES_BUCKET,
    filename_from_path,
    storage_path_from_url,
    supabase_storage,
)

logger = logging.getLogger(__name__)


async def _read_and_validate_picture(picture: UploadFile) -> bytes:
    # 1. Filename
    if not picture.filename:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The profile picture must have a filename.",
        )

    # 2. Content type
    if picture.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="The profile picture must be a JPG image.",
        )

    # 3. Extension
    if not picture.filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="The profile picture filename must end with .jpg or .jpeg.",
        )

    # 4. Read with a hard size cap (never load an unbounded upload into memory)
    try:
        image_data = await picture.read(MAX_PICTURE_SIZE_BYTES + 1)
    finally:
        await picture.close()

    # 5. Empty / too large
    if not image_data:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The uploaded profile picture is empty.",
        )

    if len(image_data) > MAX_PICTURE_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=(
                "The profile picture must not exceed "
                f"{MAX_PICTURE_SIZE_BYTES // (1024 * 1024)} MB."
            ),
        )

    # 6. JPEG signature (start marker + end marker, ignoring trailing zero padding)
    if not image_data.startswith(JPEG_START) or not image_data.rstrip(b"\x00").endswith(
        JPEG_END
    ):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="The uploaded file is not a valid JPG image.",
        )

    return image_data


async def _read_and_validate_logo(logo: UploadFile) -> bytes:
    """Logo rules: PNG, up to 2 MB. Fails before anything is stored."""
    try:
        data = await logo.read(MAX_LOGO_BYTES + 1)
    finally:
        await logo.close()
    if not data:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The uploaded logo is empty.",
        )
    if len(data) > MAX_LOGO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="The logo must not exceed 2 MB.",
        )
    try:
        validate_logo(data)
    except LogoError as error:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=str(error),
        ) from error
    return data


async def _save_logo(doctor_id: UUID, logo_data: bytes, old_logo_url: str | None) -> str:
    """Upload the logo, point the profile at it, then delete the old one."""
    new_path = f"logos/{uuid4()}.png"
    try:
        new_url = await supabase_storage.upload(
            DOCTOR_IMAGES_BUCKET, new_path, logo_data, "image/png"
        )
    except Exception:
        logger.exception("The profile was saved, but the logo upload failed.")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The profile was saved, but the logo could not be uploaded. Send the logo again.",
        )
    try:
        async with async_session_factory() as session:
            row = await session.get(DoctorModel, doctor_id)
            if row is None:
                raise RuntimeError("The doctor profile disappeared.")
            row.logo_path = new_url
            await session.commit()
    except Exception:
        logger.exception("The logo was uploaded, but saving it on the profile failed.")
        try:
            await supabase_storage.delete(DOCTOR_IMAGES_BUCKET, new_path)
        except Exception:
            logger.warning("Could not remove the unused logo %s", new_path, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The profile was saved, but the logo could not be saved. Send the logo again.",
        )
    if old_logo_url:
        old_path = storage_path_from_url(old_logo_url, DOCTOR_IMAGES_BUCKET)
        if old_path is not None:
            try:
                await supabase_storage.delete(DOCTOR_IMAGES_BUCKET, old_path)
            except Exception:
                logger.warning("Could not delete the old logo %s", old_logo_url, exc_info=True)
    return new_url


async def create_or_update_company(
    owner_id: UUID,
    doctor_name: str,
    doctor_specialization: DoctorSpecialization,
    yourPicture: UploadFile | None,
    language: DoctorLanguage,
    audiences: list[str],
    types_of_medical_procedures: list[str],
    strengths: list[str],
    designs_per_month: int,
    logo: UploadFile | None = None,
    city: str | None = None,
) -> tuple[DoctorDataResponse, bool]:
    # Validate the upload first: it needs no DB access, so bad files fail fast.
    image_data: bytes | None = None
    if yourPicture is not None:
        image_data = await _read_and_validate_picture(yourPicture)

    logo_data: bytes | None = None
    if logo is not None:
        logo_data = await _read_and_validate_logo(logo)

    storage_path: str | None = None
    storage_url: str | None = None
    old_picture_path: str | None = None
    database_committed = False

    try:
        async with async_session_factory() as session:
            doctor = await session.scalar(
                select(DoctorModel)
                .where(DoctorModel.owner_id == owner_id)
                .with_for_update()
            )
            created = doctor is None

            # Fail fast: creating a profile requires a picture. Checked before
            # anything is written to disk.
            if created and image_data is None:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="The profile picture is required when creating a profile.",
                )

            # All request checks passed; only now upload the new object.
            if image_data is not None:
                storage_path = f"{uuid4()}.jpg"
                storage_url = await supabase_storage.upload(
                    DOCTOR_IMAGES_BUCKET,
                    storage_path,
                    image_data,
                    "image/jpeg",
                )

            if doctor is None:
                if storage_url is None:
                    raise RuntimeError("The doctor picture upload did not return a URL.")
                doctor = DoctorModel(
                    id=uuid4(),
                    owner_id=owner_id,
                    picture_path=storage_url,
                )
                session.add(doctor)
            elif storage_url is not None:
                old_picture_path = doctor.picture_path
                doctor.picture_path = storage_url

            doctor.doctor_specialization = doctor_specialization
            doctor.name = doctor_name
            if city is not None:
                # An absent city keeps the stored one; an empty city clears it.
                doctor.city = clean_city(city)
            doctor.language = language
            doctor.audiences = audiences
            doctor.types_of_medical_procedures = types_of_medical_procedures
            month_start = datetime.now(timezone.utc).replace(
                day=1,
                hour=0,
                minute=0,
                second=0,
                microsecond=0,
            )
            monthly_ideas = await session.scalar(
                select(MonthlyIdeasModel)
                .where(
                    MonthlyIdeasModel.company_id == doctor.id,
                    MonthlyIdeasModel.month_start == month_start,
                )
            )
            doctor.strengths = strengths
            doctor.designs_per_month = designs_per_month

            await session.commit()
            database_committed = True

            saved_doctor = await session.scalar(
                select(DoctorModel).where(DoctorModel.id == doctor.id)
            )
            if saved_doctor is None:
                raise RuntimeError(
                    f"Doctor {doctor.id} was committed but could not be retrieved."
                )

        # Remove the replaced object. A failure here must not fail the request.
        if old_picture_path is not None:
            old_storage_path = storage_path_from_url(
                old_picture_path, DOCTOR_IMAGES_BUCKET
            )
            if old_storage_path is not None:
                try:
                    await supabase_storage.delete(
                        DOCTOR_IMAGES_BUCKET, old_storage_path
                    )
                except Exception:
                    logger.warning(
                        "Could not delete old doctor picture %s",
                        old_picture_path,
                        exc_info=True,
                    )

    except HTTPException:
        # Client errors: no stack trace in the logs. Clean up any new object.
        if not database_committed and storage_path is not None:
            try:
                await supabase_storage.delete(DOCTOR_IMAGES_BUCKET, storage_path)
            except Exception:
                logger.warning(
                    "Could not remove the uncommitted doctor picture %s",
                    storage_path,
                    exc_info=True,
                )
        raise

    except Exception:
        if database_committed:
            logger.exception(
                "Doctor profile was saved, but generating or saving agent output failed."
            )
        else:
            logger.exception("Failed to save doctor profile; removing new picture.")
            if storage_path is not None:
                try:
                    await supabase_storage.delete(DOCTOR_IMAGES_BUCKET, storage_path)
                except Exception:
                    logger.warning(
                        "Could not remove the uncommitted doctor picture %s",
                        storage_path,
                        exc_info=True,
                    )
        raise

    logo_url: str | None = saved_doctor.logo_path
    if logo_data is not None:
        logo_url = await _save_logo(saved_doctor.id, logo_data, saved_doctor.logo_path)

    saved_picture_path = saved_doctor.picture_path
    saved_picture_storage_path = storage_path_from_url(
        saved_picture_path, DOCTOR_IMAGES_BUCKET
    )
    if image_data is not None:
        picture_size = len(image_data)
    elif saved_picture_storage_path is not None:
        picture_size = await supabase_storage.size(
            DOCTOR_IMAGES_BUCKET, saved_picture_storage_path
        )
    else:
        picture_size = Path(saved_picture_path).stat().st_size

    return (
        DoctorDataResponse(
            doctor_name=saved_doctor.name,
            city=saved_doctor.city,
            doctor_specialization=saved_doctor.doctor_specialization,
            yourPicture_filename=filename_from_path(saved_picture_path),
            yourPicture_size=picture_size,
            logo_url=logo_url,
            language=saved_doctor.language,
            audiences=saved_doctor.audiences,
            types_of_medical_procedures=saved_doctor.types_of_medical_procedures,
            strengths=saved_doctor.strengths,
            designs_per_month=saved_doctor.designs_per_month,
        ),
        created,
    )


async def create_or_update_monthly_ideas(
    owner_id: UUID,
    doctor_offers: list[str] | None = None,
    advice_and_matters_that_most_people_find_confusing: list[str] | None = None,
    whats_new: str | None = None,
    offers_valid_until: date | None = None,
    key_message: str | None = None,
    changes_from_last_month: str | None = None,
    occasions: list[str] | None = None,
    repeated_cases: str | None = None,
    standout_case: str | None = None,
    focus_service: str | None = None,
    new_offers: str | None = None,
    seasonal_angle: str | None = None,
    social_questions: str | None = None,
    guidance_changes: str | None = None,
    last_month_feedback: str | None = None,
    story_to_tell: str | None = None,
    provided: set[str] | None = None,
) -> MonthlyIdeasResponse:
    writes = monthly_writes(
        provided,
        {
            "doctor_offers": list(doctor_offers or []),
            "advice_and_matters_that_most_people_find_confusing": list(
                advice_and_matters_that_most_people_find_confusing or []
            ),
            "whats_new": whats_new,
            "offers_valid_until": offers_valid_until,
            "key_message": key_message,
            "changes_from_last_month": changes_from_last_month,
            "occasions": occasions,
            "repeated_cases": clean_text(repeated_cases),
            "standout_case": clean_text(standout_case),
            "focus_service": clean_text(focus_service),
            "new_offers": clean_text(new_offers),
            "seasonal_angle": clean_text(seasonal_angle),
            "social_questions": clean_text(social_questions),
            "guidance_changes": clean_text(guidance_changes),
            "last_month_feedback": clean_text(last_month_feedback),
            "story_to_tell": clean_text(story_to_tell),
        },
    )
    if (
        len(writes.get("doctor_offers") or []) > MAX_MONTHLY_IDEAS
        or len(writes.get("advice_and_matters_that_most_people_find_confusing") or [])
        > MAX_MONTHLY_IDEAS
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "Doctor offers and confusing matters are limited to "
                f"{MAX_MONTHLY_IDEAS} items per month."
            ),
        )

    month_start = datetime.now(timezone.utc).replace(
        day=1,
        hour=0,
        minute=0,
        second=0,
        microsecond=0,
    )

    async with async_session_factory() as session:
        doctor = await session.scalar(
            select(DoctorModel)
            .where(DoctorModel.owner_id == owner_id)
            .with_for_update()
        )
        if doctor is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Create a company profile before adding monthly ideas.",
            )

        monthly_ideas = await session.scalar(
            select(MonthlyIdeasModel)
            .where(
                MonthlyIdeasModel.company_id == doctor.id,
                MonthlyIdeasModel.month_start == month_start,
            )
            .with_for_update()
        )
        if monthly_ideas is None:
            monthly_ideas = MonthlyIdeasModel(
                company_id=doctor.id,
                month_start=month_start,
            )
            session.add(monthly_ideas)

        for name, value in writes.items():
            setattr(monthly_ideas, name, value)
        await session.commit()

        # Answer with what is stored, not with what was sent: an absent field
        # keeps its old value and the client needs to see that.
        return MonthlyIdeasResponse(
            month_start=month_start,
            doctor_offers=list(monthly_ideas.doctor_offers or []),
            advice_and_matters_that_most_people_find_confusing=list(
                monthly_ideas.advice_and_matters_that_most_people_find_confusing
                or []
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


async def create_or_update_permanent_details(
    owner_id: UUID,
    provided: set[str] | None,
    values: dict[str, object],
) -> PermanentDetailsResponse:
    """Save the permanent answers, keeping the ones that were not sent.

    A question the doctor did not touch is absent from the request, so it keeps
    its stored answer; a question they cleared arrives empty and is cleared.
    Every save stamps permanent_answered_at, which is what the six-month
    refresh reads.
    """
    writes = permanent_writes(provided, values)
    async with async_session_factory() as session:
        doctor = await session.scalar(
            select(DoctorModel)
            .where(DoctorModel.owner_id == owner_id)
            .with_for_update()
        )
        if doctor is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Create a company profile before answering the questions.",
            )
        for name, value in writes.items():
            if name in ("tone", "on_camera"):
                setattr(doctor, name, clean_text(value))
            else:
                setattr(doctor, name, clean_text(value))
        doctor.permanent_answered_at = datetime.now(timezone.utc)
        await session.commit()

        stored = {
            name: getattr(doctor, name) for name in PERMANENT_DETAIL_FIELDS
        }
        return PermanentDetailsResponse(
            **stored,
            permanent_answered_at=doctor.permanent_answered_at,
        )
