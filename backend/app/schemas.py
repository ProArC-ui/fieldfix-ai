"""Pydantic schemas for FieldFix AI REST API requests and responses."""

from __future__ import annotations

import base64
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

ALLOWED_IMAGE_MIME_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB


class HealthResponse(BaseModel):
    """Response schema for GET /health."""

    status: Literal["ok"] = "ok"
    service: str


class StatusResponse(BaseModel):
    """Response schema for GET /api/status."""

    status: Literal["ready", "degraded"]
    service: str
    version: str
    environment: str
    model: str
    gemini_configured: bool
    catalog_faults_count: int
    presets_count: int


class ScenarioPreset(BaseModel):
    """A quick-select equipment troubleshooting scenario."""

    id: str
    label: str
    machine_type: str
    symptoms: str


class AgentStageInfo(BaseModel):
    """Metadata describing one stage in the 4-agent pipeline."""

    step: int
    id: str
    name: str
    subtitle: str
    tool: str


class CatalogFaultSummary(BaseModel):
    """Summary of a known fault record in the local machinery catalog."""

    fault_code: str
    machine_type: str
    aliases: list[str]
    fault_name: str
    severity: str
    confidence_base: str
    estimated_hours: float


class RepairRequest(BaseModel):
    """Request payload for running the 4-agent repair pipeline (text and/or machine photo)."""

    machine_type: str = Field(
        default="General Machinery",
        max_length=120,
        description="Equipment or machine type (e.g., Water Pump, Diesel Generator).",
    )
    symptoms: str = Field(
        default="",
        max_length=2500,
        description="Observed symptoms, noises, leaks, or operating conditions.",
    )
    image_base64: str | None = Field(
        default=None,
        description="Optional base64-encoded machine/fault photo (without data URL prefix).",
    )
    image_mime_type: str | None = Field(
        default=None,
        description="MIME type of the uploaded photo (image/jpeg, image/png, image/webp).",
    )
    machine_profile: "MachineProfile | None" = Field(
        default=None,
        description="Optional structured machine identity profile gathered before diagnosis.",
    )
    selected_phases: list[Literal["diagnosis", "research", "parts", "service"]] | None = Field(
        default=None,
        description="Optional subset of pipeline phases to run independently.",
    )
    language: str = Field(default="en", max_length=16, description="Preferred output language code (en, hi, mr, ta, te).")

    @field_validator("machine_type", mode="before")
    @classmethod
    def normalize_machine_type(cls, value: Any) -> str:
        text = str(value or "").strip()
        return text or "General Machinery"

    @field_validator("symptoms", mode="before")
    @classmethod
    def normalize_symptoms(cls, value: Any) -> str:
        return str(value or "").strip()

    @model_validator(mode="after")
    def validate_inputs(self) -> "RepairRequest":
        has_image = bool(self.image_base64 and self.image_base64.strip())
        if not has_image and len(self.symptoms) < 3:
            raise ValueError("Please provide observed symptoms (at least 3 characters) or upload a photo.")
        if has_image and not self.symptoms:
            self.symptoms = "Analyze the uploaded machine photo for visible faults, damage, or safety issues."

        if has_image:
            raw_b64 = self.image_base64.strip()  # type: ignore[union-attr]
            if raw_b64.startswith("data:") and "," in raw_b64:
                header, raw_b64 = raw_b64.split(",", 1)
                if not self.image_mime_type and ";" in header:
                    self.image_mime_type = header[5:].split(";", 1)[0].strip().lower()
            mime = (self.image_mime_type or "image/jpeg").strip().lower()
            if mime not in ALLOWED_IMAGE_MIME_TYPES:
                raise ValueError("Unsupported image format. Please upload PNG, JPEG, or WebP.")
            try:
                decoded = base64.b64decode(raw_b64, validate=True)
            except Exception as exc:
                raise ValueError("Invalid base64 image payload.") from exc
            if len(decoded) > MAX_IMAGE_BYTES:
                raise ValueError("Image exceeds 8 MB limit. Please upload a smaller photo.")
            self.image_base64 = raw_b64
            self.image_mime_type = "image/jpeg" if mime == "image/jpg" else mime

        return self


class TraceEvent(BaseModel):
    """Structured tool call or response event recorded during agent execution."""

    agent: str
    event: Literal["tool_call", "tool_response"]
    tool: str
    payload: Any


class RepairResponse(BaseModel):
    """Full structured output from the 4-agent FieldFix AI pipeline."""

    machine_type: str
    symptoms: str
    diagnosis: str
    research: str
    parts: str
    service: str
    trace: list[TraceEvent]
    markdown_report: str
    model: str
    duration_seconds: float
    had_image: bool = False
    machine_profile: "MachineProfile | None" = None
    executed_phases: list[str] = Field(default_factory=lambda: ["diagnosis", "research", "parts", "service"])


class ShopSearchRequest(BaseModel):
    """Request payload for finding nearby local repair shops based on diagnosis."""

    problem_summary: str = Field(
        ...,
        min_length=2,
        max_length=500,
        description="Diagnosed fault, machine type, or problem keywords.",
    )
    city: str | None = Field(
        default=None,
        max_length=120,
        description="City, town, or area name (required if latitude/longitude are omitted).",
    )
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    radius_km: float = Field(default=12.0, ge=1.0, le=50.0)

    @model_validator(mode="after")
    def validate_location(self) -> "ShopSearchRequest":
        has_coords = self.latitude is not None and self.longitude is not None
        has_city = bool(self.city and self.city.strip())
        if not has_coords and not has_city:
            raise ValueError("Please enter a city/location or share your GPS coordinates.")
        if self.city:
            self.city = self.city.strip()
        self.problem_summary = self.problem_summary.strip()
        return self


class LocalShop(BaseModel):
    """A real local repair shop or service center retrieved from OpenStreetMap."""

    name: str
    category: str
    address: str
    phone: str | None = None
    website: str | None = None
    opening_hours: str | None = None
    distance_km: float | None = None
    latitude: float
    longitude: float
    maps_url: str


class ShopSearchResponse(BaseModel):
    """Response containing nearby repair shops and a Google Maps search link."""

    location_label: str
    latitude: float
    longitude: float
    specialty_query: str
    shops: list[LocalShop]
    google_maps_search_url: str
    source: str



VerificationStatus = Literal["verified", "user_provided", "extracted_unverified", "unknown"]
IdentificationStatus = Literal[
    "in_progress",
    "fully_identified",
    "partially_identified",
    "machine_identified_model_unknown",
    "identification_uncertain",
]
AnswerSource = Literal["text", "option", "photo", "dont_know", "edit"]
ImageKind = Literal["machine_photo", "nameplate", "serial_plate", "engine_label", "component"]


class MachineProfile(BaseModel):
    """Structured machine identity profile built through conversational identification."""

    category: str | None = None
    manufacturer: str | None = None
    model: str | None = None
    manufacturing_year: str | None = None
    power_source: str | None = None
    horsepower: str | None = None
    capacity: str | None = None
    machine_type: str | None = None
    technical_specs: dict[str, str] = Field(default_factory=dict)
    user_provided_details: dict[str, str] = Field(default_factory=dict)
    extracted_image_details: dict[str, str] = Field(default_factory=dict)
    unverified_fields: list[str] = Field(default_factory=list)
    field_verification: dict[str, VerificationStatus] = Field(default_factory=dict)
    identification_status: IdentificationStatus = "in_progress"
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    limitations: list[str] = Field(default_factory=list)
    notes: str | None = None


class IdentificationQuestion(BaseModel):
    """A single dynamic technician question for machine identification."""

    id: str
    field: str
    question: str
    why_it_matters: str | None = None
    options: list[str] = Field(default_factory=list)
    allow_custom_text: bool = True
    allow_photo: bool = True
    allow_dont_know: bool = True


class IdentificationQAItem(BaseModel):
    """Recorded question-and-answer turn in a machine identification session."""

    question_id: str
    field: str
    question: str
    answer: str
    source: AnswerSource = "text"


class MachineCategoryInfo(BaseModel):
    """Metadata for a supported machine category and its key identification fields."""

    id: str
    label: str
    required_fields: list[str]
    optional_fields: list[str]
    description: str


class IdentificationStepRequest(BaseModel):
    """Request payload to start or advance a machine identification session."""

    session_id: str | None = Field(default=None, max_length=120)
    initial_description: str = Field(default="", max_length=2000)
    category_hint: str | None = Field(default=None, max_length=120)
    answer: str | None = Field(default=None, max_length=1000)
    answered_field: str | None = Field(default=None, max_length=80)
    answered_question_id: str | None = Field(default=None, max_length=120)
    answered_question_text: str | None = Field(default=None, max_length=500)
    answer_source: AnswerSource = "text"
    profile_updates: dict[str, Any] | None = None
    confirm_fields: list[str] | None = None
    image_base64: str | None = None
    image_mime_type: str | None = None
    image_kind: ImageKind = "machine_photo"
    profile: MachineProfile | None = None
    history: list[IdentificationQAItem] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_image(self) -> "IdentificationStepRequest":
        if self.image_base64 and self.image_base64.strip():
            raw_b64 = self.image_base64.strip()
            if raw_b64.startswith("data:") and "," in raw_b64:
                header, raw_b64 = raw_b64.split(",", 1)
                if not self.image_mime_type and ";" in header:
                    self.image_mime_type = header[5:].split(";", 1)[0].strip().lower()
            mime = (self.image_mime_type or "image/jpeg").strip().lower()
            if mime not in ALLOWED_IMAGE_MIME_TYPES:
                raise ValueError("Unsupported image format. Please upload PNG, JPEG, or WebP.")
            try:
                decoded = base64.b64decode(raw_b64, validate=True)
            except Exception as exc:
                raise ValueError("Invalid base64 image payload.") from exc
            if len(decoded) > MAX_IMAGE_BYTES:
                raise ValueError("Image exceeds 8 MB limit. Please upload a smaller photo.")
            self.image_base64 = raw_b64
            self.image_mime_type = "image/jpeg" if mime == "image/jpg" else mime
        return self


class IdentificationProfilePatchRequest(BaseModel):
    """Direct user edit or confirmation of fields on the Machine Identity Card."""

    updates: dict[str, Any] = Field(default_factory=dict)
    confirm_fields: list[str] = Field(default_factory=list)


class IdentificationStepResponse(BaseModel):
    """Structured response for a machine identification step or session fetch."""

    session_id: str
    profile: MachineProfile
    history: list[IdentificationQAItem]
    questions: list[IdentificationQuestion]
    missing_required_fields: list[str]
    progress_percent: int = Field(ge=0, le=100)
    can_continue_to_diagnosis: bool
    completion_message: str
    extracted_summary: str | None = None
    used_ai: bool = False


RepairRequest.model_rebuild()
RepairResponse.model_rebuild()


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="technician", max_length=32)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=128)


class AuthUserInfo(BaseModel):
    name: str
    email: str
    role: str
    allowed_phases: list[str]


class AuthResponse(BaseModel):
    token: str
    user: AuthUserInfo


class PermissionsUpdateRequest(BaseModel):
    allowed_phases: list[Literal["diagnosis", "research", "parts", "service"]]
    role: str | None = None


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)


class ResetPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    reset_code: str = Field(..., min_length=4, max_length=12)
    new_password: str = Field(..., min_length=6, max_length=128)


class FeedbackRequest(BaseModel):
    name: str = Field(default="Field Operator", max_length=120)
    email: str = Field(default="", max_length=160)
    category: str = Field(default="general", max_length=40)
    rating: int = Field(default=5, ge=1, le=5)
    message: str = Field(..., min_length=3, max_length=2500)


class FeedbackResponse(BaseModel):
    id: str
    name: str
    email: str
    category: str
    rating: int
    message: str
    recipient: str
    email_dispatched: bool
    mailto_url: str
    created_at: int


class NotificationItem(BaseModel):
    id: str
    title: str
    message: str
    type: str
    read: bool
    created_at: int


class AssistantHelpRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000)
    current_view: str | None = Field(default=None, max_length=80)
    language: str = Field(default="en", max_length=16)


class AssistantHelpResponse(BaseModel):
    answer: str
    suggestions: list[str] = Field(default_factory=list)
