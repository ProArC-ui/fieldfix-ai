"""Feedback, notifications, and in-app AI help assistant endpoints."""

from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException

from app.config import get_settings
from app.schemas import (
    AssistantHelpRequest,
    AssistantHelpResponse,
    FeedbackRequest,
    FeedbackResponse,
    NotificationItem,
)
from app.services.assistant_service import answer_app_help
from app.services.feedback_service import (
    list_notifications,
    mark_all_notifications_read,
    mark_notification_read,
    submit_feedback,
)

router = APIRouter(prefix="/api", tags=["feedback-and-help"])


@router.post("/feedback", response_model=FeedbackResponse, summary="Submit user feedback")
def post_feedback(payload: FeedbackRequest) -> FeedbackResponse:
    data = submit_feedback(
        name=payload.name,
        email=payload.email,
        category=payload.category,
        rating=payload.rating,
        message=payload.message,
    )
    return FeedbackResponse(**data)


@router.get("/notifications", response_model=list[NotificationItem], summary="List notifications")
def get_notifications() -> list[NotificationItem]:
    return [NotificationItem(**item) for item in list_notifications()]


@router.post("/notifications/{notification_id}/read", response_model=NotificationItem, summary="Mark notification read")
def read_notification(notification_id: str) -> NotificationItem:
    item = mark_notification_read(notification_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Notification not found.")
    return NotificationItem(**item)


@router.post("/notifications/read-all", response_model=list[NotificationItem], summary="Mark all notifications read")
def read_all_notifications() -> list[NotificationItem]:
    return [NotificationItem(**item) for item in mark_all_notifications_read()]


@router.post("/assistant/help", response_model=AssistantHelpResponse, summary="In-app AI guide & troubleshooting help")
async def assistant_help(payload: AssistantHelpRequest) -> AssistantHelpResponse:
    settings = get_settings()
    data = await asyncio.to_thread(
        answer_app_help,
        payload.question,
        payload.current_view,
        settings.gemini_api_key,
        settings.gemini_model,
        payload.language,
    )
    return AssistantHelpResponse(**data)
