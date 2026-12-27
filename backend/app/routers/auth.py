"""Authentication, password reset, and phase permission endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException

from app.config import get_settings
from app.schemas import (
    AuthResponse,
    AuthUserInfo,
    ForgotPasswordRequest,
    LoginRequest,
    PermissionsUpdateRequest,
    RegisterRequest,
    ResetPasswordRequest,
)
from app.services.auth_service import (
    AuthError,
    create_password_reset,
    get_user_by_token,
    login_user,
    register_user,
    reset_password,
    update_user_permissions,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, summary="Register operator account")
def register(payload: RegisterRequest) -> AuthResponse:
    try:
        data = register_user(payload.name, payload.email, payload.password, payload.role)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    return AuthResponse(**data)


@router.post("/login", response_model=AuthResponse, summary="Sign in to FieldFix AI")
def login(payload: LoginRequest) -> AuthResponse:
    try:
        data = login_user(payload.email, payload.password)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    return AuthResponse(**data)


@router.get("/me", response_model=AuthUserInfo, summary="Get current authenticated user")
def get_me(authorization: str | None = Header(default=None)) -> AuthUserInfo:
    user = get_user_by_token(authorization)
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    return AuthUserInfo(**user)


@router.patch("/permissions", response_model=AuthUserInfo, summary="Update phase permissions")
def patch_permissions(
    payload: PermissionsUpdateRequest,
    authorization: str | None = Header(default=None),
) -> AuthUserInfo:
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header required.")
    try:
        user = update_user_permissions(authorization, payload.allowed_phases, payload.role)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    return AuthUserInfo(**user)


@router.post("/forgot-password", summary="Request password reset code")
def forgot_password_endpoint(payload: ForgotPasswordRequest) -> dict[str, object]:
    settings = get_settings()
    try:
        return create_password_reset(payload.email, app_env=settings.app_env)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/reset-password", summary="Reset password using code")
def reset_password_endpoint(payload: ResetPasswordRequest) -> dict[str, str]:
    try:
        return reset_password(payload.email, payload.reset_code, payload.new_password)
    except AuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
