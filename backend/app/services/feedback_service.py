"""Feedback submission (targeting ratnadipchavan06@gmail.com) and notifications store."""

from __future__ import annotations

import json
import os
import secrets
import smtplib
import threading
import time
from email.message import EmailMessage
from pathlib import Path
from typing import Any
from urllib.parse import quote

FEEDBACK_RECIPIENT = "ratnadipchavan06@gmail.com"
DATA_DIR = Path(__file__).resolve().parent.parent.parent / ".data"
FEEDBACK_FILE = DATA_DIR / "feedback.json"
NOTIFICATIONS_FILE = DATA_DIR / "notifications.json"
_LOCK = threading.Lock()


def _load_json_list(path: Path, default: list[dict[str, Any]]) -> list[dict[str, Any]]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return data
        except Exception:
            pass
    path.write_text(json.dumps(default, indent=2), encoding="utf-8")
    return list(default)


def _save_json_list(path: Path, items: list[dict[str, Any]]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(items, indent=2), encoding="utf-8")


def _default_notifications() -> list[dict[str, Any]]:
    now = int(time.time())
    return [
        {
            "id": "notif-welcome-beta",
            "title": "FieldFix AI v1.0.0 BETA",
            "message": "Independent phase execution, PDF/Excel exports, and AI Help Assistant are live.",
            "type": "release",
            "read": False,
            "created_at": now - 300,
        },
        {
            "id": "notif-location-finder",
            "title": "Local Repair Shop Finder",
            "message": "Search nearby machinery technicians by city or GPS directly from any diagnosis report.",
            "type": "feature",
            "read": False,
            "created_at": now - 120,
        },
    ]


def _try_send_feedback_email(entry: dict[str, Any]) -> bool:
    host = os.getenv("SMTP_HOST", "").strip()
    if not host:
        return False
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASS", "").strip()
    sender = os.getenv("SMTP_FROM", user or "noreply@fieldfix.ai").strip()

    msg = EmailMessage()
    msg["Subject"] = f"[FieldFix AI Feedback] {entry['category'].title()} ({entry['rating']}/5)"
    msg["From"] = sender
    msg["To"] = FEEDBACK_RECIPIENT
    msg.set_content(
        f"From: {entry['name']} <{entry['email']}>\n"
        f"Category: {entry['category']}\n"
        f"Rating: {entry['rating']}/5\n\n"
        f"Message:\n{entry['message']}\n"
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


def submit_feedback(
    name: str,
    email: str,
    category: str,
    rating: int,
    message: str,
) -> dict[str, Any]:
    feedback_id = f"fb-{secrets.token_hex(4)}"
    entry = {
        "id": feedback_id,
        "name": name.strip() or "Anonymous Operator",
        "email": email.strip() or "not-provided",
        "category": category.strip().lower() or "general",
        "rating": max(1, min(5, int(rating))),
        "message": message.strip(),
        "recipient": FEEDBACK_RECIPIENT,
        "created_at": int(time.time()),
    }
    email_dispatched = _try_send_feedback_email(entry)
    entry["email_dispatched"] = email_dispatched

    with _LOCK:
        feedback_items = _load_json_list(FEEDBACK_FILE, [])
        feedback_items.insert(0, entry)
        _save_json_list(FEEDBACK_FILE, feedback_items[:200])

        notifications = _load_json_list(NOTIFICATIONS_FILE, _default_notifications())
        notifications.insert(
            0,
            {
                "id": f"notif-{feedback_id}",
                "title": "Feedback Received",
                "message": f"Thank you, {entry['name']}! Your {entry['category']} feedback was logged for {FEEDBACK_RECIPIENT}.",
                "type": "feedback",
                "read": False,
                "created_at": int(time.time()),
            },
        )
        _save_json_list(NOTIFICATIONS_FILE, notifications[:50])

    subject = quote(f"FieldFix AI Feedback ({entry['category']}, {entry['rating']}/5)")
    body = quote(f"From: {entry['name']} ({entry['email']})\n\n{entry['message']}")
    entry["mailto_url"] = f"mailto:{FEEDBACK_RECIPIENT}?subject={subject}&body={body}"
    return entry


def list_notifications() -> list[dict[str, Any]]:
    with _LOCK:
        return _load_json_list(NOTIFICATIONS_FILE, _default_notifications())


def mark_notification_read(notification_id: str) -> dict[str, Any] | None:
    with _LOCK:
        items = _load_json_list(NOTIFICATIONS_FILE, _default_notifications())
        for item in items:
            if item.get("id") == notification_id:
                item["read"] = True
                _save_json_list(NOTIFICATIONS_FILE, items)
                return item
    return None


def mark_all_notifications_read() -> list[dict[str, Any]]:
    with _LOCK:
        items = _load_json_list(NOTIFICATIONS_FILE, _default_notifications())
        for item in items:
            item["read"] = True
        _save_json_list(NOTIFICATIONS_FILE, items)
        return items
