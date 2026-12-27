"""
agent_pipeline.py
4-agent sequential orchestrator for FieldFix AI:
Diagnosis Agent -> Research Agent -> Parts Agent -> Service Agent.
Supports optional multimodal machine photo inspection and transient 503/429 retries.
"""

from __future__ import annotations

import base64
import json
import time
from collections.abc import AsyncIterator, Callable
from typing import Any

from google import genai
from google.genai import types
from google.genai.errors import APIError

from app.schemas import AgentStageInfo, ScenarioPreset
from app.tools import (
    build_service_plan,
    find_spare_parts,
    get_repair_manual,
    lookup_faults,
)

SCENARIO_PRESETS: tuple[ScenarioPreset, ...] = (
    ScenarioPreset(
        id="water-pump-cavitation",
        label="Water Pump Cavitation",
        machine_type="Water Pump",
        symptoms="Heavy vibration, rattling noise, overheating, and low water pressure on discharge.",
    ),
    ScenarioPreset(
        id="generator-black-smoke",
        label="Generator Black Smoke",
        machine_type="Diesel Generator",
        symptoms="Hard to start in the morning and emits thick black smoke when load increases.",
    ),
    ScenarioPreset(
        id="motor-bearing-drag",
        label="Motor Bearing Drag",
        machine_type="Induction Motor",
        symptoms="Grinding noise near the drive-end bearing and hot motor housing during operation.",
    ),
    ScenarioPreset(
        id="air-compressor-cycling",
        label="Air Compressor Cycling",
        machine_type="Air Compressor",
        symptoms="Frequent pressure switch cycling, slow tank fill, and air hiss near unloader line.",
    ),
    ScenarioPreset(
        id="farm-tractor-hydraulic",
        label="Custom: Farm Tractor",
        machine_type="Farm Tractor",
        symptoms="Hydraulic lift responds slowly and jerks when raising an implement under load.",
    ),
)

AGENT_STAGES: tuple[AgentStageInfo, ...] = (
    AgentStageInfo(
        step=1,
        id="diagnosis",
        name="1. Diagnosis Agent",
        subtitle="Fault & root cause",
        tool="lookup_faults",
    ),
    AgentStageInfo(
        step=2,
        id="research",
        name="2. Research Agent",
        subtitle="Safety & repair steps",
        tool="get_repair_manual",
    ),
    AgentStageInfo(
        step=3,
        id="parts",
        name="3. Parts Agent",
        subtitle="Components & stock",
        tool="find_spare_parts",
    ),
    AgentStageInfo(
        step=4,
        id="service",
        name="4. Service Agent",
        subtitle="Plan & checklist",
        tool="build_service_plan",
    ),
)


class ConfigurationError(RuntimeError):
    """Raised when required runtime configuration such as GEMINI_API_KEY is missing."""


class PipelineExecutionError(RuntimeError):
    """Raised when the Gemini 4-agent pipeline fails during execution."""


def _make_json_safe(value: Any) -> Any:
    """Recursively converts tool payloads into JSON-serializable Python structures."""
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, dict):
        return {str(k): _make_json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_make_json_safe(item) for item in value]
    return str(value)


def _generate_with_retry(
    client: genai.Client,
    model_name: str,
    contents: Any,
    config: types.GenerateContentConfig,
    max_attempts: int = 3,
) -> Any:
    """Calls Gemini generate_content with short exponential backoff on transient 503/429 errors."""
    last_exc: Exception | None = None
    for attempt in range(max_attempts):
        try:
            return client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
        except APIError as exc:
            last_exc = exc
            status_code = getattr(exc, "code", None)
            if status_code in {429, 500, 502, 503, 504} and attempt < max_attempts - 1:
                time.sleep(1.5 * (2**attempt))
                continue
            raise
    if last_exc is not None:
        raise last_exc
    raise RuntimeError("Unexpected retry state")


def run_specialist_agent(
    client: genai.Client,
    model_name: str,
    agent_name: str,
    system_instruction: str,
    context_prompt: str,
    tool_fn: Callable[..., dict[str, Any]],
    image_bytes: bytes | None = None,
    image_mime_type: str | None = None,
) -> tuple[str, list[dict[str, Any]]]:
    """
    Runs one specialist Gemini agent bound to a single tool function and extracts
    both the final response text and structured tool call / response events.
    """
    contents: Any = context_prompt
    if image_bytes and image_mime_type:
        contents = [
            types.Part.from_bytes(data=image_bytes, mime_type=image_mime_type),
            context_prompt,
        ]

    response = _generate_with_retry(
        client=client,
        model_name=model_name,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            tools=[tool_fn],
            temperature=0.2,
        ),
    )

    events: list[dict[str, Any]] = []
    history = response.automatic_function_calling_history or []
    for turn in history:
        content = getattr(turn, "parts", None) or []
        for part in content:
            fn_call = getattr(part, "function_call", None)
            fn_resp = getattr(part, "function_response", None)
            if fn_call is not None:
                events.append(
                    {
                        "agent": agent_name,
                        "event": "tool_call",
                        "tool": fn_call.name,
                        "payload": _make_json_safe(dict(fn_call.args or {})),
                    }
                )
            elif fn_resp is not None:
                events.append(
                    {
                        "agent": agent_name,
                        "event": "tool_response",
                        "tool": fn_resp.name,
                        "payload": _make_json_safe(fn_resp.response),
                    }
                )

    output_text = (response.text or "").strip()
    return output_text, events


def format_machine_profile_context(machine_profile: dict[str, Any] | None) -> str:
    """Formats a structured MachineProfile dict into a concise prompt context block for all agents."""
    if not machine_profile:
        return ""

    lines = ["=== VERIFIED MACHINE IDENTITY PROFILE ==="]
    fields = [
        ("Category", "category"),
        ("Machine Type", "machine_type"),
        ("Manufacturer", "manufacturer"),
        ("Model", "model"),
        ("Manufacturing Year", "manufacturing_year"),
        ("Power Source", "power_source"),
        ("Horsepower", "horsepower"),
        ("Capacity", "capacity"),
        ("Identification Status", "identification_status"),
    ]
    verification = machine_profile.get("field_verification") or {}
    for label, key in fields:
        val = machine_profile.get(key)
        if val:
            v_status = verification.get(key)
            tag = f" [{v_status}]" if v_status else ""
            lines.append(f"- {label}: {val}{tag}")

    specs = machine_profile.get("technical_specs") or {}
    if specs:
        spec_str = ", ".join(f"{k}={v}" for k, v in specs.items())
        lines.append(f"- Technical Specs: {spec_str}")

    unverified = machine_profile.get("unverified_fields") or []
    if unverified:
        lines.append(f"- Unverified Fields (require confirmation): {', '.join(unverified)}")

    limitations = machine_profile.get("limitations") or []
    if limitations:
        lines.append(f"- Identification Limitations: {' | '.join(limitations)}")

    lines.append("==========================================")
    return "\n".join(lines)


def build_markdown_report(result: dict[str, Any]) -> str:
    """Formats the 4-agent output into a clean downloadable Markdown report."""
    profile = result.get("machine_profile")
    profile_section = ""
    if isinstance(profile, dict):
        details = [
            f"  - **{k.replace('_', ' ').title()}:** {profile[k]}"
            for k in ("category", "manufacturer", "model", "manufacturing_year", "power_source", "horsepower", "capacity", "identification_status")
            if profile.get(k)
        ]
        if details:
            profile_section = "- **Machine Identity Profile:**\n" + "\n".join(details) + "\n"

    return (
        f"# FieldFix AI — Repair & Service Report\n\n"
        f"- **Machine Type:** {result['machine_type']}\n"
        f"{profile_section}"
        f"- **Reported Symptoms:** {result['symptoms']}\n"
        f"- **Photo Attached:** {'Yes' if result.get('had_image') else 'No'}\n\n"
        f"## 1. Diagnosis Agent\n{result['diagnosis']}\n\n"
        f"## 2. Research Agent (Safety & Repair Steps)\n{result['research']}\n\n"
        f"## 3. Parts Agent (Spare Parts & Time)\n{result['parts']}\n\n"
        f"## 4. Service Agent (Final Service Plan)\n{result['service']}\n"
    )


def create_genai_client(api_key: str) -> genai.Client:
    if not api_key:
        raise ConfigurationError(
            "Missing GEMINI_API_KEY. Set GEMINI_API_KEY in backend/.env or environment variables."
        )
    client_args: dict[str, Any] = {"trust_env": False}
    try:
        import ssl
        import certifi

        client_args["verify"] = ssl.create_default_context(cafile=certifi.where())
    except Exception:
        pass
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(client_args=client_args),
    )


def _create_genai_client(api_key: str) -> genai.Client:
    return create_genai_client(api_key)


def _decode_image(image_base64: str | None, image_mime_type: str | None) -> tuple[bytes | None, str | None]:
    if not image_base64:
        return None, None
    return base64.b64decode(image_base64), image_mime_type or "image/jpeg"


def _run_stage_1(
    client: genai.Client,
    model_name: str,
    machine_type: str,
    symptoms: str,
    image_bytes: bytes | None = None,
    image_mime_type: str | None = None,
    profile_context: str = "",
) -> tuple[str, list[dict[str, Any]]]:
    photo_instruction = (
        " A machine/equipment photo is attached. Inspect the photo carefully first—identify the equipment "
        "if visible, note any visible wear, leaks, burn marks, loose/broken parts, corrosion, or warning "
        "indicators, and include a brief 'Visual Inspection' section before/with your diagnosis."
        if image_bytes
        else ""
    )
    ctx_block = f"\n\n{profile_context}" if profile_context else ""
    return run_specialist_agent(
        client=client,
        model_name=model_name,
        agent_name="Diagnosis Agent",
        system_instruction=(
            "You are the Diagnosis Agent in FieldFix AI. Always call lookup_faults first."
            + photo_instruction
            + " Use any provided Machine Identity Profile specifications alongside symptoms (and clearly note any "
            "identification limitations if model is unknown). If match_found is true, clearly present fault_code, "
            "fault_name, severity, root causes, and state Source: Verified Local Catalog. If match_found is false, "
            "diagnose the likely fault using general mechanical/electrical engineering knowledge, assign a clear "
            "fault_code, estimate severity (Low/Medium/High), and state Source: AI Engineering Fallback."
        ),
        context_prompt=f"Machine Type: {machine_type}\nObserved Symptoms: {symptoms}{ctx_block}",
        tool_fn=lookup_faults,
        image_bytes=image_bytes,
        image_mime_type=image_mime_type,
    )


def _run_stage_2(
    client: genai.Client,
    model_name: str,
    machine_type: str,
    diag_out: str,
    profile_context: str = "",
) -> tuple[str, list[dict[str, Any]]]:
    ctx_block = f"\n\n{profile_context}" if profile_context else ""
    return run_specialist_agent(
        client=client,
        model_name=model_name,
        agent_name="Research Agent",
        system_instruction=(
            "You are the Research Agent in FieldFix AI. Always call get_repair_manual using the fault_code "
            "from the diagnosis. Tailor technical safety precautions, tools, and repair steps to the identified "
            "machine, brand, model, and power source when provided. If found_in_catalog is true, present safety "
            "precautions, required tools, and numbered repair steps clearly. If found_in_catalog is false, provide "
            "safe engineering precautions, inspection tools, and numbered repair steps for the diagnosed problem."
        ),
        context_prompt=f"Machine: {machine_type}{ctx_block}\n\nDiagnosis Handoff:\n{diag_out}",
        tool_fn=get_repair_manual,
    )


def _run_stage_3(
    client: genai.Client,
    model_name: str,
    machine_type: str,
    diag_out: str,
    res_out: str,
    profile_context: str = "",
) -> tuple[str, list[dict[str, Any]]]:
    ctx_block = f"\n\n{profile_context}" if profile_context else ""
    return run_specialist_agent(
        client=client,
        model_name=model_name,
        agent_name="Parts Agent",
        system_instruction=(
            "You are the Parts Agent in FieldFix AI. Always call find_spare_parts using the fault_code. "
            "Use verified manufacturer/model specs when available, and NEVER claim exact part compatibility without "
            "supporting model evidence—if model is unknown or unverified, explicitly state that physical measurement "
            "or nameplate verification is required before ordering. If found_in_catalog is true, list each spare "
            "part, ID, quantity, stock status, and estimated_hours. If found_in_catalog is false, list key "
            "parts/components to inspect or carry, mark stock status as 'Verify with local parts desk', and suggest "
            "a practical estimated_hours number."
        ),
        context_prompt=f"Machine: {machine_type}{ctx_block}\n\nDiagnosis:\n{diag_out}\n\nResearch:\n{res_out}",
        tool_fn=find_spare_parts,
    )


def _run_stage_4(
    client: genai.Client,
    model_name: str,
    machine_type: str,
    symptoms: str,
    diag_out: str,
    res_out: str,
    parts_out: str,
    profile_context: str = "",
) -> tuple[str, list[dict[str, Any]]]:
    ctx_block = f"\n\n{profile_context}" if profile_context else ""
    return run_specialist_agent(
        client=client,
        model_name=model_name,
        agent_name="Service Agent",
        system_instruction=(
            "You are the Service Agent in FieldFix AI. Always call build_service_plan using fault_code, "
            "fault_name, severity, and estimated_hours. Then deliver a crisp, well-organized Field Service Plan "
            "covering priority level, estimated duration, execution phases, post-repair checks, workshop type "
            "recommendation based on machine category, and a short 'Preventive Maintenance' section tailored to "
            "the confirmed machine specifications."
        ),
        context_prompt=(
            f"Machine: {machine_type}\nSymptoms: {symptoms}{ctx_block}\n\n"
            f"Diagnosis:\n{diag_out}\n\nResearch:\n{res_out}\n\nParts:\n{parts_out}"
        ),
        tool_fn=build_service_plan,
    )


def execute_four_agent_pipeline(
    machine_type: str,
    symptoms: str,
    api_key: str,
    model_name: str,
    image_base64: str | None = None,
    image_mime_type: str | None = None,
    machine_profile: dict[str, Any] | None = None,
    selected_phases: list[str] | None = None,
    language: str = "en",
) -> dict[str, Any]:
    """Orchestrates selected phases from Diagnosis -> Research -> Parts -> Service."""
    started = time.perf_counter()
    client = _create_genai_client(api_key)
    image_bytes, mime_type = _decode_image(image_base64, image_mime_type)
    profile_context = format_machine_profile_context(machine_profile)
    lang_map = {"en": "English", "hi": "Hindi", "mr": "Marathi", "ta": "Tamil", "te": "Telugu"}
    if language in lang_map and language != "en":
        profile_context = f"{profile_context}\n\nIMPORTANT: Write the final response in {lang_map[language]}."
    trace_log: list[dict[str, Any]] = []
    phases = [p for p in ("diagnosis", "research", "parts", "service") if not selected_phases or p in selected_phases]
    if not phases:
        phases = ["diagnosis", "research", "parts", "service"]
    phase_set = set(phases)

    diag_out = "_Diagnosis phase not selected for this run._"
    res_out = "_Research & Safety phase not selected for this run._"
    parts_out = "_Spare Parts phase not selected for this run._"
    svc_out = "_Service Plan phase not selected for this run._"

    try:
        if "diagnosis" in phase_set:
            diag_out, diag_events = _run_stage_1(
                client, model_name, machine_type, symptoms, image_bytes, mime_type, profile_context
            )
            trace_log.extend(diag_events)

        diag_context = diag_out if "diagnosis" in phase_set else f"Reported symptoms for {machine_type}: {symptoms}"

        if "research" in phase_set:
            res_out, res_events = _run_stage_2(client, model_name, machine_type, diag_context, profile_context)
            trace_log.extend(res_events)

        res_context = res_out if "research" in phase_set else f"Symptoms: {symptoms}"

        if "parts" in phase_set:
            parts_out, parts_events = _run_stage_3(
                client, model_name, machine_type, diag_context, res_context, profile_context
            )
            trace_log.extend(parts_events)

        parts_context = parts_out if "parts" in phase_set else "Standard inspection tools & consumables."

        if "service" in phase_set:
            svc_out, svc_events = _run_stage_4(
                client, model_name, machine_type, symptoms, diag_context, res_context, parts_context, profile_context
            )
            trace_log.extend(svc_events)
    except ConfigurationError:
        raise
    except Exception as exc:
        raise PipelineExecutionError(f"4-agent pipeline failed: {exc}") from exc

    duration_seconds = round(time.perf_counter() - started, 2)
    result: dict[str, Any] = {
        "machine_type": machine_type,
        "symptoms": symptoms,
        "diagnosis": diag_out,
        "research": res_out,
        "parts": parts_out,
        "service": svc_out,
        "trace": trace_log,
        "model": model_name,
        "duration_seconds": duration_seconds,
        "had_image": bool(image_bytes),
        "machine_profile": machine_profile,
        "executed_phases": phases,
    }
    result["markdown_report"] = build_markdown_report(result)
    return result


def _sse_event(event_type: str, data: dict[str, Any]) -> str:
    return f"event: {event_type}\ndata: {json.dumps(data)}\n\n"


async def stream_four_agent_pipeline(
    machine_type: str,
    symptoms: str,
    api_key: str,
    model_name: str,
    image_base64: str | None = None,
    image_mime_type: str | None = None,
    machine_profile: dict[str, Any] | None = None,
    selected_phases: list[str] | None = None,
    language: str = "en",
) -> AsyncIterator[str]:
    """
    Streams Server-Sent Events (SSE) as each selected specialist agent runs.
    Runs blocking Gemini SDK calls in a worker thread via asyncio.to_thread.
    """
    import asyncio

    started = time.perf_counter()
    try:
        client = _create_genai_client(api_key)
        image_bytes, mime_type = _decode_image(image_base64, image_mime_type)
    except ConfigurationError as exc:
        yield _sse_event("error", {"message": str(exc), "code": "MISSING_API_KEY"})
        return

    profile_context = format_machine_profile_context(machine_profile)
    lang_map = {"en": "English", "hi": "Hindi", "mr": "Marathi", "ta": "Tamil", "te": "Telugu"}
    if language in lang_map and language != "en":
        profile_context = f"{profile_context}\n\nIMPORTANT: Write the final response in {lang_map[language]}."
    trace_log: list[dict[str, Any]] = []
    phases = [p for p in ("diagnosis", "research", "parts", "service") if not selected_phases or p in selected_phases]
    if not phases:
        phases = ["diagnosis", "research", "parts", "service"]
    phase_set = set(phases)

    diag_out = "_Diagnosis phase not selected for this run._"
    res_out = "_Research & Safety phase not selected for this run._"
    parts_out = "_Spare Parts phase not selected for this run._"
    svc_out = "_Service Plan phase not selected for this run._"

    try:
        if "diagnosis" in phase_set:
            yield _sse_event(
                "progress",
                {
                    "step": 1,
                    "stage_id": "diagnosis",
                    "progress": 12,
                    "message": (
                        "Diagnosis Agent: inspecting uploaded photo & matching faults..."
                        if image_bytes
                        else "Diagnosis Agent: matching symptoms & root causes via lookup_faults..."
                    ),
                },
            )
            diag_out, diag_events = await asyncio.to_thread(
                _run_stage_1, client, model_name, machine_type, symptoms, image_bytes, mime_type, profile_context
            )
            trace_log.extend(diag_events)

        diag_context = diag_out if "diagnosis" in phase_set else f"Reported symptoms for {machine_type}: {symptoms}"

        if "research" in phase_set:
            yield _sse_event(
                "progress",
                {
                    "step": 2,
                    "stage_id": "research",
                    "progress": 38,
                    "message": "Research Agent: retrieving safety notes & repair steps via get_repair_manual...",
                },
            )
            res_out, res_events = await asyncio.to_thread(
                _run_stage_2, client, model_name, machine_type, diag_context, profile_context
            )
            trace_log.extend(res_events)

        res_context = res_out if "research" in phase_set else f"Symptoms: {symptoms}"

        if "parts" in phase_set:
            yield _sse_event(
                "progress",
                {
                    "step": 3,
                    "stage_id": "parts",
                    "progress": 64,
                    "message": "Parts Agent: checking spare parts & estimated hours via find_spare_parts...",
                },
            )
            parts_out, parts_events = await asyncio.to_thread(
                _run_stage_3, client, model_name, machine_type, diag_context, res_context, profile_context
            )
            trace_log.extend(parts_events)

        parts_context = parts_out if "parts" in phase_set else "Standard inspection tools & consumables."

        if "service" in phase_set:
            yield _sse_event(
                "progress",
                {
                    "step": 4,
                    "stage_id": "service",
                    "progress": 88,
                    "message": "Service Agent: building final field service plan via build_service_plan...",
                },
            )
            svc_out, svc_events = await asyncio.to_thread(
                _run_stage_4, client, model_name, machine_type, symptoms, diag_context, res_context, parts_context, profile_context
            )
            trace_log.extend(svc_events)

        duration_seconds = round(time.perf_counter() - started, 2)
        result: dict[str, Any] = {
            "machine_type": machine_type,
            "symptoms": symptoms,
            "diagnosis": diag_out,
            "research": res_out,
            "parts": parts_out,
            "service": svc_out,
            "trace": trace_log,
            "model": model_name,
            "duration_seconds": duration_seconds,
            "had_image": bool(image_bytes),
            "machine_profile": machine_profile,
            "executed_phases": phases,
        }
        result["markdown_report"] = build_markdown_report(result)

        yield _sse_event(
            "progress",
            {
                "step": 4,
                "stage_id": "complete",
                "progress": 100,
                "message": "Selected Repair Phases Complete!",
            },
        )
        yield _sse_event("result", result)
    except Exception as exc:
        yield _sse_event("error", {"message": f"4-agent pipeline failed: {exc}", "code": "PIPELINE_ERROR"})
