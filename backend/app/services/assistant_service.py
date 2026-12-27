"""Contextual AI Help & Troubleshooting Assistant for the FieldFix AI application."""

from __future__ import annotations

from google.genai import types

from app.services.agent_pipeline import create_genai_client

APP_GUIDE_KNOWLEDGE = """
FieldFix AI (v1.0.0 BETA) is a 4-phase autonomous machinery repair assistant:
1. Phases & Permissions:
   - Diagnosis: Matches equipment & symptoms against verified catalog or AI fallback.
   - Research & Safety: Retrieves safety precautions, tools, and step-by-step repair instructions.
   - Spare Parts: Lists replacement components, quantities, stock status, and repair hours.
   - Service Plan: Generates an ordered execution plan and post-repair verification checklist.
   Users can select one or multiple phases before running, subject to their role permissions.
2. Guided Diagnostics: Helps identify unknown machines by category, nameplate photo, or Q&A.
3. Exports: Download repair reports as Markdown (.md), PDF (.pdf), or Excel (.xlsx) from the results bar.
4. Voice Input: Click the microphone button in the prompt bar or search bars to dictate hands-free.
5. Local Repair Shop Finder: Enter a city or click 'Use GPS' below any report to find nearby machinery repair shops.
6. Account & Security: Supports Sign In, Create Account, Forgot Password, and Password Reset.
7. Feedback & Notifications: Bell icon shows updates; Feedback sends suggestions to ratnadipchavan06@gmail.com.
""".strip()


def _fallback_help(question: str, current_view: str | None) -> dict[str, object]:
    q = question.lower()
    if any(k in q for k in ("pdf", "excel", "xlsx", "markdown", "export", "download")):
        return {
            "answer": (
                "After running a diagnosis, look at the top-right bar above the report tabs. "
                "You can export your report using **Download .MD**, **Export PDF**, or **Export Excel (.xlsx)**."
            ),
            "suggestions": [
                "How do I select specific phases?",
                "How do I find nearby repair shops?",
                "How does voice input work?",
            ],
        }
    if any(k in q for k in ("phase", "permission", "access", "diagnosis", "research", "parts", "service")):
        return {
            "answer": (
                "You can run a single phase or any combination of phases (Diagnosis, Research & Safety, "
                "Spare Parts, Service Plan) using the **Phase Access** pills above the prompt bar. "
                "Available phases depend on your account role permissions."
            ),
            "suggestions": [
                "How do I export to PDF or Excel?",
                "How do I use Guided Diagnostics?",
                "How do I reset my password?",
            ],
        }
    if any(k in q for k in ("shop", "local", "gps", "location", "near", "technician")):
        return {
            "answer": (
                "Scroll to **Nearby Local Repair Shops & Technicians** below any diagnosis report. "
                "Enter your city (or click **Use GPS**) and press **Find Shops** to see distance, phone numbers, and Google Maps directions."
            ),
            "suggestions": [
                "Can I use voice in the search bar?",
                "How do I export my report?",
                "How do I start a new diagnosis?",
            ],
        }
    if any(k in q for k in ("voice", "mic", "microphone", "speak")):
        return {
            "answer": (
                "Click the **Voice** microphone button in the main prompt bar or in the search bars. "
                "Choose your language (EN, HI, MR, ES) and speak clearly—your words appear live and stop automatically when you submit."
            ),
            "suggestions": [
                "How do I upload a machine photo?",
                "How do I select specific phases?",
                "How do I send feedback?",
            ],
        }
    if any(k in q for k in ("password", "login", "reset", "forgot", "account")):
        return {
            "answer": (
                "On the Sign In screen, click **Forgot Password?**, enter your email to receive a 6-digit reset code, "
                "and enter the code with your new password to regain access."
            ),
            "suggestions": [
                "How do phase permissions work?",
                "How do I start a diagnosis?",
                "Where do I send feedback?",
            ],
        }
    view_hint = f" (currently on `{current_view}`)" if current_view else ""
    return {
        "answer": (
            f"I'm your FieldFix AI Guide{view_hint}. Step by step: "
            "1) Select your allowed phases, 2) Enter your machine type & symptoms (or use Guided Diagnostics / Voice / Photo), "
            "3) Review results and export as Markdown, PDF, or Excel, and 4) Find nearby repair shops if needed."
        ),
        "suggestions": [
            "How do I select specific phases?",
            "How do I export to PDF or Excel?",
            "How do I find nearby repair shops?",
        ],
    }


LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi",
    "mr": "Marathi",
    "ta": "Tamil",
    "te": "Telugu",
}


def answer_app_help(
    question: str,
    current_view: str | None,
    api_key: str,
    model_name: str,
    language: str = "en",
) -> dict[str, object]:
    if not api_key:
        return _fallback_help(question, current_view)

    lang_name = LANGUAGE_NAMES.get(language, "English")
    try:
        with create_genai_client(api_key) as client:
            prompt = (
                f"Current view: {current_view or 'workspace'}\n"
                f"Preferred response language: {lang_name}\n"
                f"User question: {question}\n\n"
                f"Answer concisely in {lang_name} in 2-4 helpful sentences with clear step-by-step guidance based on the FieldFix AI guide."
            )
            res = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=(
                        "You are the FieldFix AI in-app Guide & Help Assistant. "
                        "Use only the provided application documentation to guide users step by step.\n\n"
                        + APP_GUIDE_KNOWLEDGE
                    ),
                    http_options=types.HttpOptions(timeout=15000),
                ),
            )
            text = (res.text or "").strip()
            if text:
                fallback = _fallback_help(question, current_view)
                return {"answer": text, "suggestions": fallback["suggestions"]}
    except Exception:
        pass
    return _fallback_help(question, current_view)
