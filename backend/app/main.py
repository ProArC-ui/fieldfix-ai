"""FastAPI application entry point for FieldFix AI."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routers import auth, feedback, identify, repair, system

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="4-agent autonomous machinery diagnosis and repair planning API powered by Google Gemini.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    """Returns concise, structured validation error responses."""
    errors = [
        {"field": ".".join(str(loc) for loc in err["loc"]), "message": err["msg"]}
        for err in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={"detail": "Invalid request payload.", "errors": errors},
    )


app.include_router(system.router)
app.include_router(auth.router)
app.include_router(feedback.router)
app.include_router(repair.router)
app.include_router(identify.router)
