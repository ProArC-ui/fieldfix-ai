"""System health and status endpoints."""

from __future__ import annotations

from fastapi import APIRouter

from app.config import get_settings
from app.schemas import HealthResponse, StatusResponse
from app.services.agent_pipeline import SCENARIO_PRESETS
from app.tools import MACHINERY_CATALOG

router = APIRouter(tags=["system"])


@router.get("/health", response_model=HealthResponse, summary="Health check")
def health_check() -> HealthResponse:
    """Lightweight liveness probe for load balancers and Render."""
    settings = get_settings()
    return HealthResponse(status="ok", service=settings.app_name)


@router.get("/api/status", response_model=StatusResponse, summary="System status")
def system_status() -> StatusResponse:
    """Reports configuration readiness, active Gemini model, and catalog counts."""
    settings = get_settings()
    gemini_configured = bool(settings.gemini_api_key)
    return StatusResponse(
        status="ready" if gemini_configured else "degraded",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        model=settings.gemini_model,
        gemini_configured=gemini_configured,
        catalog_faults_count=len(MACHINERY_CATALOG),
        presets_count=len(SCENARIO_PRESETS),
    )
