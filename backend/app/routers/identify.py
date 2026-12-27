"""Machine identification conversational endpoints."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException, status

from app.config import get_settings
from app.schemas import (
    IdentificationProfilePatchRequest,
    IdentificationStepRequest,
    IdentificationStepResponse,
    MachineCategoryInfo,
)
from app.services.machine_identifier import (
    get_identification_session,
    list_machine_categories,
    patch_identification_session,
    process_identification_step,
)

router = APIRouter(prefix="/api/identify", tags=["identification"])


@router.get("/categories", response_model=list[MachineCategoryInfo], summary="List machine categories")
def get_categories() -> list[MachineCategoryInfo]:
    """Returns supported specialized machine categories and their identification fields."""
    return list_machine_categories()


@router.post("/step", response_model=IdentificationStepResponse, summary="Start or advance identification")
async def step_identification(payload: IdentificationStepRequest) -> IdentificationStepResponse:
    """Starts or advances the conversational machine identification workflow."""
    settings = get_settings()
    return await asyncio.to_thread(
        process_identification_step,
        payload,
        settings.gemini_api_key,
        settings.gemini_model,
    )


@router.get("/{session_id}", response_model=IdentificationStepResponse, summary="Get identification session")
def fetch_identification_session(session_id: str) -> IdentificationStepResponse:
    """Retrieves a persisted machine identification session."""
    result = get_identification_session(session_id)
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Identification session '{session_id}' not found.",
        )
    return result


@router.patch("/{session_id}", response_model=IdentificationStepResponse, summary="Edit machine profile")
async def update_identification_profile(
    session_id: str,
    payload: IdentificationProfilePatchRequest,
) -> IdentificationStepResponse:
    """Applies direct edits or confirms extracted fields on the Machine Identity Card."""
    settings = get_settings()
    result = await asyncio.to_thread(
        patch_identification_session,
        session_id,
        payload,
        settings.gemini_api_key,
        settings.gemini_model,
    )
    if result is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Identification session '{session_id}' not found.",
        )
    return result
