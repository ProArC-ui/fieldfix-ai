"""Authentication, password reset, and phase-wise permission service."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import smtplib
import threading
import time
from email.message import EmailMessage
from pathlib import Path
from typing import Any

ALL_PHASES: tuple[str, ...] = ("diagnosis", "research", "parts", "service")

ROLE_PHASE_DEFAULTS: dict[str, list[str]] = {
    "admin": ["diagnosis", "research", "parts", "service"],
    "technician": ["diagnosis", "research", "parts", "service"],
    "operator": ["diagnosis", "research", "parts"],
    "viewer": ["diagnosis"],
}

DATA_DIR = Path(__file__).resolve().parent.parent.parent / ".data"
USERS_FILE = DATA_DIR / "users.json"
_LOCK = threading.Lock()


class AuthError(RuntimeError):
    """Raised on authentication, registration, or permission errors."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def _hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    use_salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), use_salt.encode("utf-8"), 120_000).hex()
    return use_salt, digest


def _verify_password(password: str, salt: str, expected_hash: str) -> bool:
    _, candidate = _hash_password(password, salt=salt)
    return hmac.compare_digest(candidate, expected_hash)


def _normalize_phases(phases: list[str] | None, role: str) -> list[str]:
    if not phases:
        return list(ROLE_PHASE_DEFAULTS.get(role, ["diagnosis"]))
    ordered = [p for p in ALL_PHASES if p in phases]
    return ordered or ["diagnosis"]


def _load_store() -> dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if USERS_FILE.exists():
        try:
            data = json.loads(USERS_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict) and "users" in data:
                data.setdefault("tokens", {})
                data.setdefault("resets", {})
                return data
        except Exception:
            pass

    salt, pw_hash = _hash_password("fieldfix123")
    store: dict[str, Any] = {
        "users": {
            "operator@fieldfix.ai": {
                "name": "Field Operator",
                "email": "operator@fieldfix.ai",
                "role": "admin",
                "allowed_phases": list(ALL_PHASES),
                "salt": salt,
                "password_hash": pw_hash,
                "created_at": int(time.time()),
            }
        },
        "tokens": {},
        "resets": {},
    }
    USERS_FILE.write_text(json.dumps(store, indent=2), encoding="utf-8")
    return store


def _save_store(store: dict[str, Any]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    USERS_FILE.write_text(json.dumps(store, indent=2), encoding="utf-8")


def _public_user(record: dict[str, Any]) -> dict[str, Any]:
    return {
        "name": record["name"],
        "email": record["email"],
        "role": record.get("role", "technician"),
        "allowed_phases": record.get("allowed_phases", list(ALL_PHASES)),
    }


def register_user(name: str, email: str, password: str, role: str = "technician") -> dict[str, Any]:
    clean_email = email.strip().lower()
    clean_name = name.strip()
    clean_role = role.strip().lower() if role else "technician"
    if clean_role not in ROLE_PHASE_DEFAULTS:
        clean_role = "technician"

    with _LOCK:
        store = _load_store()
        if clean_email in store["users"]:
            raise AuthError("An account with this email already exists.", status_code=409)

        salt, pw_hash = _hash_password(password)
        record = {
            "name": clean_name,
            "email": clean_email,
            "role": clean_role,
            "allowed_phases": list(ROLE_PHASE_DEFAULTS[clean_role]),
            "salt": salt,
            "password_hash": pw_hash,
            "created_at": int(time.time()),
        }
        store["users"][clean_email] = record
        token = secrets.token_urlsafe(32)
        store["tokens"][token] = {"email": clean_email, "created_at": int(time.time())}
        _save_store(store)
        return {"token": token, "user": _public_user(record)}


def login_user(email: str, password: str) -> dict[str, Any]:
    clean_email = email.strip().lower()
    with _LOCK:
        store = _load_store()
        record = store["users"].get(clean_email)
        if not record or not _verify_password(password, record["salt"], record["password_hash"]):
            raise AuthError("Invalid email or password.", status_code=401)
        token = secrets.token_urlsafe(32)
        store["tokens"][token] = {"email": clean_email, "created_at": int(time.time())}
        _save_store(store)
        return {"token": token, "user": _public_user(record)}


def get_user_by_token(token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    clean_token = token.removeprefix("Bearer ").strip()
    if not clean_token:
        return None
    with _LOCK:
        store = _load_store()
        session = store["tokens"].get(clean_token)
        if not session:
            return None
        record = store["users"].get(session["email"])
        return _public_user(record) if record else None


def update_user_permissions(token: str, allowed_phases: list[str], role: str | None = None) -> dict[str, Any]:
    clean_token = token.removeprefix("Bearer ").strip()
    with _LOCK:
        store = _load_store()
        session = store["tokens"].get(clean_token)
        if not session:
            raise AuthError("Invalid or expired session token.", status_code=401)
        record = store["users"].get(session["email"])
        if not record:
            raise AuthError("User account not found.", status_code=404)
        if role and role.strip().lower() in ROLE_PHASE_DEFAULTS:
            record["role"] = role.strip().lower()
        record["allowed_phases"] = _normalize_phases(allowed_phases, record["role"])
        _save_store(store)
        return _public_user(record)


def _try_send_reset_email(recipient: str, code: str) -> bool:
    host = os.getenv("SMTP_HOST", "").strip()
    if not host:
        return False
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASS", "").strip()
    sender = os.getenv("SMTP_FROM", user or "noreply@fieldfix.ai").strip()

    msg = EmailMessage()
    msg["Subject"] = "FieldFix AI — Password Reset Code"
    msg["From"] = sender
    msg["To"] = recipient
    msg.set_content(
        f"Your FieldFix AI password reset code is: {code}\n\n"
        "This code expires in 15 minutes. If you did not request a reset, ignore this message."
    )
    try:
        with smtplib.SMTP(host, port, timeout=10) as server:
            server.starttls()
            if user and password:
                server.login(user, password)
            server.send_message(msg)
        return True
    except Exception:
        return False


def create_password_reset(email: str, app_env: str = "development") -> dict[str, Any]:
    clean_email = email.strip().lower()
    with _LOCK:
        store = _load_store()
        if clean_email not in store["users"]:
            raise AuthError("No account found with that email address.", status_code=404)
        code = f"{secrets.randbelow(1_000_000):06d}"
        store["resets"][clean_email] = {
            "code": code,
            "expires_at": int(time.time()) + 900,
        }
        _save_store(store)

    smtp_sent = _try_send_reset_email(clean_email, code)
    response: dict[str, Any] = {
        "message": "Password reset code generated.",
        "email": clean_email,
        "smtp_sent": smtp_sent,
        "expires_in_seconds": 900,
    }
    if app_env != "production":
        response["reset_code"] = code
    return response


def reset_password(email: str, reset_code: str, new_password: str) -> dict[str, Any]:
    clean_email = email.strip().lower()
    with _LOCK:
        store = _load_store()
        record = store["users"].get(clean_email)
        if not record:
            raise AuthError("Account not found.", status_code=404)
        reset_entry = store["resets"].get(clean_email)
        if not reset_entry or reset_entry.get("code") != reset_code.strip():
            raise AuthError("Invalid password reset code.", status_code=400)
        if int(time.time()) > int(reset_entry.get("expires_at", 0)):
            raise AuthError("Password reset code has expired.", status_code=400)

        salt, pw_hash = _hash_password(new_password)
        record["salt"] = salt
        record["password_hash"] = pw_hash
        store["resets"].pop(clean_email, None)
        _save_store(store)
        return {"message": "Password updated successfully. You can now sign in.", "email": clean_email}


def check_phase_permissions(user: dict[str, Any] | None, requested_phases: list[str] | None) -> list[str]:
    """Validates that the authenticated user is permitted to run all requested phases."""
    phases = [p for p in ALL_PHASES if not requested_phases or p in requested_phases]
    if not phases:
        raise AuthError("Select at least one valid phase.", status_code=400)
    if user is None:
        return phases
    allowed = set(user.get("allowed_phases", list(ALL_PHASES)))
    denied = [p for p in phases if p not in allowed]
    if denied:
        raise AuthError(
            f"Permission denied for phase(s): {', '.join(denied)}. "
            f"Your role ({user.get('role', 'user')}) allows: {', '.join(sorted(allowed))}.",
            status_code=403,
        )
    return phases
