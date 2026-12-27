"""Application configuration loaded from environment variables."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv


def _sanitize_ssl_env() -> None:
    """Clears invalid SSL_CERT_FILE / SSL_CERT_DIR paths that break httpx/google-genai on Windows."""
    for var in ("SSL_CERT_FILE", "SSL_CERT_DIR", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE"):
        val = os.environ.get(var)
        if val and not Path(val).exists():
            os.environ.pop(var, None)


_sanitize_ssl_env()

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent


def get_data_dir() -> Path:
    """Returns writable data directory (uses /tmp on Vercel serverless)."""
    if os.getenv("VERCEL"):
        return Path("/tmp/fieldfix_data")
    return BACKEND_DIR / ".data"

# Load backend/.env first; fall back to root .env if present
load_dotenv(BACKEND_DIR / ".env")
load_dotenv(ROOT_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings for the FieldFix AI backend."""

    app_name: str
    app_version: str
    app_env: str
    gemini_api_key: str
    gemini_model: str
    cors_origins: list[str]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Returns cached application settings."""
    raw_origins = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    )
    cors_origins = [origin.strip().rstrip("/") for origin in raw_origins.split(",") if origin.strip()]

    return Settings(
        app_name=os.getenv("APP_NAME", "FieldFix AI API"),
        app_version=os.getenv("APP_VERSION", "1.0.0"),
        app_env=os.getenv("APP_ENV", "development").strip().lower(),
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip(),
        cors_origins=cors_origins,
    )
