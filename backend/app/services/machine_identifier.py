"""
machine_identifier.py
AI-powered dynamic conversational machine identification service.
Supports specialized category templates, multimodal nameplate/photo extraction,
missing-information detection, intelligent completion decisions, and session persistence.
"""

from __future__ import annotations

import base64
import json
import re
import threading
import uuid
from pathlib import Path
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.schemas import (
    IdentificationProfilePatchRequest,
    IdentificationQAItem,
    IdentificationQuestion,
    IdentificationStatus,
    IdentificationStepRequest,
    IdentificationStepResponse,
    ImageKind,
    MachineCategoryInfo,
    MachineProfile,
)
from app.services.agent_pipeline import _generate_with_retry, create_genai_client

DATA_DIR = Path(__file__).resolve().parent.parent.parent / ".data"
SESSIONS_FILE = DATA_DIR / "identification_sessions.json"
_STORE_LOCK = threading.Lock()
_SESSION_STORE: dict[str, dict[str, Any]] = {}
_STORE_LOADED = False

CORE_PROFILE_FIELDS = {
    "category",
    "manufacturer",
    "model",
    "manufacturing_year",
    "power_source",
    "horsepower",
    "capacity",
    "machine_type",
}


class _CategoryTemplate(BaseModel):
    id: str
    label: str
    aliases: list[str]
    required_fields: list[str]
    optional_fields: list[str]
    description: str
    questions: dict[str, dict[str, Any]]


CATEGORY_TEMPLATES: tuple[_CategoryTemplate, ...] = (
    _CategoryTemplate(
        id="water_pump",
        label="Water Pump",
        aliases=["water pump", "pump", "centrifugal pump", "submersible pump", "monoblock", "borewell pump"],
        required_fields=["category", "machine_type", "power_source", "horsepower", "manufacturer", "model"],
        optional_fields=["capacity", "manufacturing_year"],
        description="Centrifugal, submersible, monoblock, or booster water pumps.",
        questions={
            "machine_type": {
                "question": "What type of water pump is it?",
                "why_it_matters": "Seal, impeller, and priming diagnostics differ by pump architecture.",
                "options": ["Centrifugal Surface Pump", "Submersible Pump", "Monoblock Pump", "Jet / Borewell Pump"],
            },
            "power_source": {
                "question": "How is the water pump powered?",
                "why_it_matters": "Determines electrical vs engine-driven fault paths.",
                "options": ["Single-Phase Electric (230V)", "Three-Phase Electric (415V)", "Diesel Engine", "Petrol Engine"],
            },
            "horsepower": {
                "question": "What is the motor/engine rating (HP or kW)?",
                "why_it_matters": "Needed to size capacitors, thermal relays, and mechanical seals.",
                "options": ["0.5 - 1 HP", "1.5 - 3 HP", "5 - 7.5 HP", "10+ HP"],
            },
            "capacity": {
                "question": "Do you know the flow rate or head rating (e.g., LPM, m³/h, or head in meters/feet)?",
                "why_it_matters": "Helps verify cavitation vs normal operating pressure.",
                "options": ["Low Head (<20m)", "Medium Head (20-50m)", "High Head (>50m)"],
            },
            "manufacturer": {
                "question": "Who is the manufacturer or brand of the pump?",
                "why_it_matters": "Brand helps match impeller geometry and shaft seal standards.",
                "options": ["Kirloskar", "Crompton", "KSB", "Grundfos", "Texmo", "CRI"],
            },
            "model": {
                "question": "What is the exact model number (usually on the nameplate)?",
                "why_it_matters": "Enables exact spare part and bearing/seal lookup.",
                "options": [],
            },
        },
    ),
    _CategoryTemplate(
        id="diesel_generator",
        label="Diesel Generator",
        aliases=["diesel generator", "generator", "genset", "dg set"],
        required_fields=["category", "capacity", "manufacturer", "model", "power_source"],
        optional_fields=["manufacturing_year", "horsepower", "machine_type"],
        description="Standby or prime-power diesel generator sets (DG sets).",
        questions={
            "capacity": {
                "question": "What is the generator output rating (kVA or kW)?",
                "why_it_matters": "Determines alternator frame, AVR, and injector/governor sizing.",
                "options": ["5 - 15 kVA", "20 - 62.5 kVA", "82.5 - 125 kVA", "160+ kVA"],
            },
            "machine_type": {
                "question": "Is it single-phase or three-phase, and open or acoustic canopy?",
                "why_it_matters": "Phase configuration affects AVR and winding checks.",
                "options": ["Single-Phase", "Three-Phase Acoustic Canopy", "Three-Phase Open Skid"],
            },
            "manufacturer": {
                "question": "What brand is the generator or engine (e.g., Cummins, Kirloskar, Mahindra, Caterpillar)?",
                "why_it_matters": "Engine and alternator brands dictate filter and AVR compatibility.",
                "options": ["Kirloskar", "Cummins", "Mahindra Powerol", "Caterpillar", "Ashok Leyland", "Honda"],
            },
            "model": {
                "question": "What is the genset or engine model number from the rating plate?",
                "why_it_matters": "Critical for fuel injector, filter, and AVR part matching.",
                "options": [],
            },
            "manufacturing_year": {
                "question": "Approximately what year was the generator manufactured?",
                "why_it_matters": "Helps distinguish mechanical governor vs electronic ECU models.",
                "options": ["2020 or newer", "2015 - 2019", "2010 - 2014", "Before 2010"],
            },
        },
    ),
    _CategoryTemplate(
        id="tractor",
        label="Tractor",
        aliases=["tractor", "farm tractor", "agricultural tractor"],
        required_fields=["category", "manufacturer", "model", "horsepower", "manufacturing_year"],
        optional_fields=["machine_type", "power_source"],
        description="Agricultural and utility tractors.",
        questions={
            "manufacturer": {
                "question": "What is the tractor brand/manufacturer?",
                "why_it_matters": "Hydraulic, PTO, and clutch assemblies are brand-specific.",
                "options": ["Mahindra", "John Deere", "Swaraj", "Sonalika", "Massey Ferguson", "Kubota", "New Holland"],
            },
            "model": {
                "question": "What is the tractor model name or number (e.g., 575 DI, 5050D)?",
                "why_it_matters": "Required to match hydraulic pump, filter, and clutch kit specs.",
                "options": [],
            },
            "horsepower": {
                "question": "What is the tractor's HP class?",
                "why_it_matters": "Indicates engine cylinder count and hydraulic flow capacity.",
                "options": ["20 - 35 HP", "36 - 50 HP", "51 - 65 HP", "65+ HP"],
            },
            "machine_type": {
                "question": "Is it 2WD or 4WD, and what transmission type does it have?",
                "why_it_matters": "Affects drivetrain and front-axle/differential troubleshooting.",
                "options": ["2WD Manual", "4WD Manual", "4WD Shuttle / Synchromesh"],
            },
            "manufacturing_year": {
                "question": "Approximately what year is the tractor?",
                "why_it_matters": "Determines emission tier and mechanical vs CRDI fuel system.",
                "options": ["2020 or newer", "2015 - 2019", "2010 - 2014", "Before 2010"],
            },
        },
    ),
    _CategoryTemplate(
        id="power_tiller",
        label="Power Tiller",
        aliases=["power tiller", "tiller", "rotavator", "walking tractor"],
        required_fields=["category", "manufacturer", "power_source", "horsepower", "model"],
        optional_fields=["machine_type", "manufacturing_year"],
        description="Two-wheel walking tractors and agricultural power tillers.",
        questions={
            "power_source": {
                "question": "What fuel/engine type does the power tiller use?",
                "why_it_matters": "Diesel tillers vs petrol mini-tillers have completely different fuel/ignition systems.",
                "options": ["Diesel Engine", "Petrol Engine"],
            },
            "horsepower": {
                "question": "What is the engine horsepower?",
                "why_it_matters": "Determines gearbox class and belt/clutch sizing.",
                "options": ["5 - 7 HP (Mini Tiller)", "8 - 12 HP", "13 - 16 HP"],
            },
            "manufacturer": {
                "question": "What is the power tiller brand?",
                "why_it_matters": "Spare tine, belt, and gearbox seals vary by manufacturer.",
                "options": ["VST Shakti", "KAMCO", "Greaves", "Kubota", "Kirloskar", "Honda"],
            },
            "model": {
                "question": "What is the model number (e.g., 130 DI, KMB 200)?",
                "why_it_matters": "Matches exact clutch plates, V-belts, and rotary tines.",
                "options": [],
            },
        },
    ),
    _CategoryTemplate(
        id="air_compressor",
        label="Air Compressor",
        aliases=["air compressor", "compressor", "screw compressor", "piston compressor"],
        required_fields=["category", "machine_type", "power_source", "horsepower", "capacity", "manufacturer"],
        optional_fields=["model", "manufacturing_year"],
        description="Reciprocating piston and rotary screw air compressors.",
        questions={
            "machine_type": {
                "question": "What type of air compressor is it?",
                "why_it_matters": "Piston compressors use reed valves/unloaders; screw compressors use air-ends and oil separators.",
                "options": ["Reciprocating Piston (Belt Drive)", "Reciprocating Direct Drive", "Rotary Screw", "Oil-Free Piston"],
            },
            "power_source": {
                "question": "How is the compressor driven?",
                "why_it_matters": "Identifies motor/starter vs engine governor checks.",
                "options": ["Single-Phase Electric", "Three-Phase Electric", "Diesel Engine", "Petrol Engine"],
            },
            "horsepower": {
                "question": "What is the motor/engine HP rating?",
                "why_it_matters": "Needed for belt sizing, pressure switch rating, and motor draw.",
                "options": ["1 - 3 HP", "5 - 10 HP", "15 - 30 HP", "40+ HP"],
            },
            "capacity": {
                "question": "What is the tank size or output capacity (Liters / CFM / Bar)?",
                "why_it_matters": "Helps evaluate tank fill time and pressure-drop symptoms.",
                "options": ["50 - 150L Tank", "200 - 500L Tank", "Industrial High-CFM"],
            },
            "manufacturer": {
                "question": "Who is the compressor manufacturer?",
                "why_it_matters": "Valve plates, unloader kits, and air-oil separators are brand-specific.",
                "options": ["ELGi", "Ingersoll Rand", "Atlas Copco", "Chicago Pneumatic", "Anest Iwata"],
            },
            "model": {
                "question": "What is the compressor model number on the tank or block nameplate?",
                "why_it_matters": "Ensures exact gasket, reed valve, and filter kit lookup.",
                "options": [],
            },
        },
    ),
    _CategoryTemplate(
        id="industrial_motor",
        label="Industrial Motor",
        aliases=["industrial motor", "induction motor", "electric motor", "motor", "ac motor", "dc motor"],
        required_fields=["category", "machine_type", "power_source", "horsepower", "manufacturer"],
        optional_fields=["model", "capacity", "manufacturing_year"],
        description="Three-phase, single-phase, induction, and industrial electric motors.",
        questions={
            "machine_type": {
                "question": "What type of electric motor is it?",
                "why_it_matters": "Induction, slip-ring, and DC/servo motors have different winding and brush checks.",
                "options": ["3-Phase Squirrel Cage Induction", "Single-Phase Capacitor Start/Run", "Slip-Ring / Wound Rotor", "DC / Servo Motor"],
            },
            "power_source": {
                "question": "What is the supply voltage and frequency?",
                "why_it_matters": "Needed to verify phase balance, VFD compatibility, and winding resistance.",
                "options": ["415V 3-Phase 50Hz", "230V Single-Phase 50Hz", "480V 3-Phase 60Hz"],
            },
            "horsepower": {
                "question": "What is the motor rating (HP or kW)?",
                "why_it_matters": "Determines frame size, bearing series (e.g., 6205/6308), and FLA current.",
                "options": ["0.5 - 2 HP", "3 - 7.5 HP", "10 - 25 HP", "30+ HP"],
            },
            "manufacturer": {
                "question": "What is the motor brand/manufacturer?",
                "why_it_matters": "Helps cross-reference frame number and bearing/fan-cover specs.",
                "options": ["ABB", "Siemens", "Crompton Greaves", "Bharat Bijlee", "Havells", "WEG"],
            },
            "model": {
                "question": "What is the frame size or model code from the motor nameplate?",
                "why_it_matters": "Frame size identifies exact shaft diameter and drive-end/non-drive-end bearings.",
                "options": [],
            },
        },
    ),
    _CategoryTemplate(
        id="oil_engine",
        label="Oil Engine",
        aliases=["oil engine", "diesel oil engine", "lister", "slow speed diesel"],
        required_fields=["category", "horsepower", "power_source", "manufacturer", "model"],
        optional_fields=["machine_type", "manufacturing_year"],
        description="Stationary single/multi-cylinder diesel or crude oil engines.",
        questions={
            "horsepower": {
                "question": "What is the engine horsepower rating?",
                "why_it_matters": "Determines piston/liner size and fuel pump plunger calibration.",
                "options": ["5 - 8 HP", "10 - 16 HP", "20 - 30 HP"],
            },
            "machine_type": {
                "question": "Is it air-cooled or water-cooled (hopper/radiator)?",
                "why_it_matters": "Cooling architecture changes overheating and head-gasket diagnostics.",
                "options": ["Water-Cooled (Radiator/Tank)", "Air-Cooled"],
            },
            "power_source": {
                "question": "What fuel does it run on?",
                "why_it_matters": "Identifies injector nozzle pressure and fuel line requirements.",
                "options": ["Diesel", "Crude / Heavy Oil"],
            },
            "manufacturer": {
                "question": "Who is the engine manufacturer?",
                "why_it_matters": "Gaskets, liners, and governor springs depend on the make.",
                "options": ["Kirloskar", "Lister / Petter", "Fieldmarshal", "Usha"],
            },
            "model": {
                "question": "What is the engine model code (e.g., AV1, TV1, 6/1)?",
                "why_it_matters": "Required for exact piston ring and fuel-pump part matching.",
                "options": [],
            },
        },
    ),
    _CategoryTemplate(
        id="stone_cutting_machine",
        label="Stone Cutting Machine",
        aliases=["stone cutting machine", "stone cutter", "marble cutter", "granite cutter", "bridge saw"],
        required_fields=["category", "machine_type", "power_source", "horsepower", "capacity"],
        optional_fields=["manufacturer", "model", "manufacturing_year"],
        description="Bridge saws, block cutters, slab polishers, and portable stone cutters.",
        questions={
            "machine_type": {
                "question": "What type of stone cutting machine is it?",
                "why_it_matters": "Bridge saws have PLC/rails/spindle bearings; hand cutters have commutator/armature wear.",
                "options": ["Bridge Saw / Gantry Cutter", "Block Cutter (Single/Multi-Blade)", "Portable Marble / Tile Cutter", "Wire Saw"],
            },
            "power_source": {
                "question": "What power supply does it use?",
                "why_it_matters": "Determines motor starter, VFD, and spindle phase diagnostics.",
                "options": ["Three-Phase Electric (415V)", "Single-Phase Electric (230V)", "Hydraulic Power Pack"],
            },
            "horsepower": {
                "question": "What is the main spindle/blade motor HP or kW?",
                "why_it_matters": "Used to diagnose overload tripping and blade stalling.",
                "options": ["1 - 3 HP (Portable)", "7.5 - 15 HP", "20 - 40 HP (Block Cutter)"],
            },
            "capacity": {
                "question": "What is the blade diameter or maximum cutting depth?",
                "why_it_matters": "Relates to spindle RPM, flange torque, and water-coolant flow.",
                "options": ["4 - 7 inch (100-180mm)", "14 - 24 inch (350-600mm)", "36+ inch (900mm+ Block)"],
            },
            "manufacturer": {
                "question": "Who is the machine manufacturer?",
                "why_it_matters": "Rail bearings, spindle seals, and PLC drives vary by builder.",
                "options": ["Brembana / CMS", "Breton", "Local / Custom Fabricated"],
            },
        },
    ),
    _CategoryTemplate(
        id="special_purpose_machine",
        label="Special-Purpose Machine",
        aliases=["special purpose machine", "spm", "cnc", "lathe", "milling", "hydraulic press", "conveyor"],
        required_fields=["category", "machine_type", "power_source", "capacity"],
        optional_fields=["manufacturer", "model", "horsepower", "manufacturing_year"],
        description="CNCs, hydraulic presses, packaging machines, conveyors, and custom SPMs.",
        questions={
            "machine_type": {
                "question": "What specific type of special-purpose machine is it?",
                "why_it_matters": "Clarifies whether actuation is hydraulic, pneumatic, servo, or mechanical.",
                "options": ["Hydraulic Press / Forming", "CNC / Machining Center", "Packaging / Filling Machine", "Conveyor / Material Handling"],
            },
            "power_source": {
                "question": "What are the primary power and actuation sources?",
                "why_it_matters": "Separates electrical/PLC faults from hydraulic/pneumatic faults.",
                "options": ["3-Phase Electric + Hydraulic", "3-Phase Electric + Pneumatic", "3-Phase Electric Servo/VFD", "Single-Phase Electric"],
            },
            "capacity": {
                "question": "What is its working capacity or rating (e.g., tonnage, SPM, kW, PLC brand)?",
                "why_it_matters": "Establishes safe operating limits and component scale.",
                "options": [],
            },
            "manufacturer": {
                "question": "Who built or integrated the machine (OEM name)?",
                "why_it_matters": "Helps identify standard vs proprietary controller/valve assemblies.",
                "options": [],
            },
            "model": {
                "question": "Do you have a machine model or serial number from the control cabinet?",
                "why_it_matters": "Useful for wiring diagrams and spare valve/sensor matching.",
                "options": [],
            },
        },
    ),
    _CategoryTemplate(
        id="custom_machinery",
        label="Custom Machinery",
        aliases=["custom", "custom machinery", "unknown", "other", "general machinery"],
        required_fields=["category", "machine_type", "power_source", "horsepower"],
        optional_fields=["manufacturer", "model", "capacity", "manufacturing_year"],
        description="Any custom-built, locally fabricated, or unlisted machinery.",
        questions={
            "machine_type": {
                "question": "Briefly describe what this machine does and its main moving assembly (e.g., belt-driven crusher, hydraulic splitter).",
                "why_it_matters": "Helps narrow down mechanical, electrical, or fluid-power subsystems.",
                "options": [],
            },
            "power_source": {
                "question": "What powers this machine?",
                "why_it_matters": "Determines electrical vs engine/hydraulic troubleshooting steps.",
                "options": ["Three-Phase Electric", "Single-Phase Electric", "Diesel / Petrol Engine", "Hydraulic / PTO"],
            },
            "horsepower": {
                "question": "What is the approximate motor or engine rating (HP / kW)?",
                "why_it_matters": "Indicates shaft, belt, and electrical load sizing.",
                "options": ["Under 3 HP", "3 - 10 HP", "10 - 30 HP", "30+ HP"],
            },
        },
    ),
)


class _AIQuestionItem(BaseModel):
    id: str
    field: str
    question: str
    why_it_matters: str | None = None
    options: list[str] = Field(default_factory=list)


class _AIQuestionBatch(BaseModel):
    questions: list[_AIQuestionItem] = Field(default_factory=list)


class _AIImageExtraction(BaseModel):
    category: str | None = None
    manufacturer: str | None = None
    model: str | None = None
    manufacturing_year: str | None = None
    power_source: str | None = None
    horsepower: str | None = None
    capacity: str | None = None
    machine_type: str | None = None
    technical_specs: dict[str, str] = Field(default_factory=dict)
    uncertain_fields: list[str] = Field(default_factory=list)
    summary: str = ""


def _ensure_store_loaded() -> None:
    global _STORE_LOADED
    if _STORE_LOADED:
        return
    with _STORE_LOCK:
        if _STORE_LOADED:
            return
        if SESSIONS_FILE.exists():
            try:
                raw = json.loads(SESSIONS_FILE.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    _SESSION_STORE.update(raw)
            except Exception:
                pass
        _STORE_LOADED = True


def _persist_store() -> None:
    try:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        SESSIONS_FILE.write_text(json.dumps(_SESSION_STORE, indent=2), encoding="utf-8")
    except Exception:
        pass


def list_machine_categories() -> list[MachineCategoryInfo]:
    """Returns metadata for all specialized machine categories."""
    return [
        MachineCategoryInfo(
            id=tpl.id,
            label=tpl.label,
            required_fields=list(tpl.required_fields),
            optional_fields=list(tpl.optional_fields),
            description=tpl.description,
        )
        for tpl in CATEGORY_TEMPLATES
    ]


def _match_category_template(text: str | None) -> _CategoryTemplate:
    normalized = (text or "").strip().lower()
    if normalized:
        for tpl in CATEGORY_TEMPLATES:
            if normalized == tpl.id or normalized == tpl.label.lower():
                return tpl
        for tpl in CATEGORY_TEMPLATES:
            for alias in tpl.aliases:
                if alias in normalized:
                    return tpl
    return CATEGORY_TEMPLATES[-1]  # Custom Machinery


def _extract_inline_details_from_text(text: str, profile: MachineProfile) -> None:
    """Extracts obvious structured values (HP, kVA, year, power source) from free-text input."""
    clean = (text or "").strip()
    if not clean:
        return

    lowered = clean.lower()
    if not profile.category:
        matched = _match_category_template(clean)
        if matched.id != "custom_machinery":
            profile.category = matched.label
            profile.field_verification["category"] = "user_provided"
            profile.user_provided_details["category"] = matched.label

    if not profile.horsepower:
        hp_match = re.search(r"\b(\d+(?:\.\d+)?)\s*(?:hp|bhp|kw)\b", lowered)
        if hp_match:
            val = hp_match.group(0).upper()
            profile.horsepower = val
            profile.field_verification["horsepower"] = "user_provided"
            profile.user_provided_details["horsepower"] = val

    if not profile.capacity:
        cap_match = re.search(r"\b(\d+(?:\.\d+)?)\s*(?:kva|lpm|cfm|bar|psi|ton|tons)\b", lowered)
        if cap_match:
            val = cap_match.group(0).upper()
            profile.capacity = val
            profile.field_verification["capacity"] = "user_provided"
            profile.user_provided_details["capacity"] = val

    if not profile.manufacturing_year:
        yr_match = re.search(r"\b(19[7-9]\d|20[0-2]\d)\b", clean)
        if yr_match:
            val = yr_match.group(1)
            profile.manufacturing_year = val
            profile.field_verification["manufacturing_year"] = "user_provided"
            profile.user_provided_details["manufacturing_year"] = val

    if not profile.power_source:
        if "diesel" in lowered:
            profile.power_source = "Diesel"
        elif "petrol" in lowered or "gasoline" in lowered:
            profile.power_source = "Petrol"
        elif "3-phase" in lowered or "three phase" in lowered or "415v" in lowered:
            profile.power_source = "Three-Phase Electric"
        elif "single-phase" in lowered or "single phase" in lowered or "230v" in lowered:
            profile.power_source = "Single-Phase Electric"
        if profile.power_source:
            profile.field_verification["power_source"] = "user_provided"
            profile.user_provided_details["power_source"] = profile.power_source


def _apply_field_value(
    profile: MachineProfile,
    field: str,
    value: Any,
    source: str,
) -> None:
    """Applies a user-provided or edited field value to MachineProfile."""
    text = str(value or "").strip()
    if field in {"dont_know", "confirm_extracted"}:
        return

    if source == "dont_know" or text.lower() in {"i don't know", "don't know", "unknown", "not sure"}:
        profile.field_verification[field] = "unknown"
        if field in profile.unverified_fields:
            profile.unverified_fields.remove(field)
        return

    if not text:
        return

    if field in CORE_PROFILE_FIELDS:
        setattr(profile, field, text)
        profile.user_provided_details[field] = text
        profile.field_verification[field] = "verified" if source == "edit" else "user_provided"
        if field in profile.unverified_fields:
            profile.unverified_fields.remove(field)
    elif field == "notes":
        profile.notes = text
    else:
        profile.technical_specs[field] = text
        profile.user_provided_details[field] = text
        profile.field_verification[field] = "verified" if source == "edit" else "user_provided"
        if field in profile.unverified_fields:
            profile.unverified_fields.remove(field)


def _apply_confirm_fields(profile: MachineProfile, fields: list[str] | None) -> None:
    if not fields:
        return
    for field in fields:
        if field in profile.unverified_fields:
            profile.unverified_fields.remove(field)
        if profile.field_verification.get(field) == "extracted_unverified":
            profile.field_verification[field] = "verified"


def _extract_from_image_with_ai(
    image_base64: str,
    image_mime_type: str,
    image_kind: ImageKind,
    api_key: str,
    model_name: str,
) -> tuple[_AIImageExtraction | None, bool]:
    """Extracts visible machine/nameplate details using Gemini Vision without inventing values."""
    if not api_key:
        return None, False

    try:
        client = create_genai_client(api_key)
        image_bytes = base64.b64decode(image_base64)
        prompt = (
            f"You are inspecting an uploaded {image_kind.replace('_', ' ')} for machine identification.\n"
            "Extract ONLY information that is clearly visible in the image.\n"
            "STRICT RULES:\n"
            "1. NEVER guess or invent model numbers, serial numbers, years, or ratings.\n"
            "2. If a field is partially legible or uncertain, include the field name in uncertain_fields.\n"
            "3. Return valid JSON matching the schema."
        )
        response = _generate_with_retry(
            client=client,
            model_name=model_name,
            contents=[
                types.Part.from_bytes(data=image_bytes, mime_type=image_mime_type),
                prompt,
            ],
            config=types.GenerateContentConfig(
                temperature=0.1,
                response_mime_type="application/json",
                response_schema=_AIImageExtraction,
            ),
        )
        parsed = _AIImageExtraction.model_validate_json((response.text or "{}").strip())
        return parsed, True
    except Exception:
        return None, False


def _merge_image_extraction(profile: MachineProfile, extracted: _AIImageExtraction) -> None:
    uncertain = {f.strip() for f in extracted.uncertain_fields if f.strip()}
    for field in CORE_PROFILE_FIELDS:
        val = getattr(extracted, field, None)
        if not val or not str(val).strip():
            continue
        clean_val = str(val).strip()
        profile.extracted_image_details[field] = clean_val
        # Do not overwrite already user-verified values unless currently empty
        if not getattr(profile, field, None):
            setattr(profile, field, clean_val)
            # Mark extracted image fields as unverified until confirmed (especially if uncertain)
            profile.field_verification[field] = "extracted_unverified"
            if field not in profile.unverified_fields:
                profile.unverified_fields.append(field)
        elif field in uncertain and field not in profile.unverified_fields:
            profile.unverified_fields.append(field)

    for spec_k, spec_v in (extracted.technical_specs or {}).items():
        if spec_v and str(spec_v).strip():
            clean_v = str(spec_v).strip()
            profile.extracted_image_details[spec_k] = clean_v
            if spec_k not in profile.technical_specs:
                profile.technical_specs[spec_k] = clean_v
                profile.field_verification[spec_k] = "extracted_unverified"
                if spec_k not in profile.unverified_fields:
                    profile.unverified_fields.append(spec_k)


def _answered_or_skipped_fields(profile: MachineProfile, history: list[IdentificationQAItem]) -> set[str]:
    done: set[str] = set()
    for field in CORE_PROFILE_FIELDS:
        if getattr(profile, field, None):
            done.add(field)
        elif profile.field_verification.get(field) == "unknown":
            done.add(field)
    for item in history:
        if item.field:
            done.add(item.field)
    return done


def _evaluate_identification(
    profile: MachineProfile,
    history: list[IdentificationQAItem],
) -> tuple[list[str], int, bool, str]:
    """
    Computes missing required fields, progress percent, intelligent completion decision,
    and updates profile.identification_status, confidence, and limitations.
    """
    tpl = _match_category_template(profile.category)
    required = list(tpl.required_fields)
    answered_or_skipped = _answered_or_skipped_fields(profile, history)

    missing_required: list[str] = []
    satisfied_count = 0
    for f in required:
        val = getattr(profile, f, None)
        if val:
            satisfied_count += 1
        elif profile.field_verification.get(f) == "unknown":
            # User explicitly said "I don't know" — don't keep asking
            satisfied_count += 1
        else:
            missing_required.append(f)

    progress_percent = int(round((satisfied_count / max(len(required), 1)) * 100))

    has_category = bool(profile.category)
    has_brand = bool(profile.manufacturer)
    has_model = bool(profile.model)
    model_unknown = profile.field_verification.get("model") == "unknown" or (
        has_category and not has_model and len(history) >= 2
    )
    has_core_spec = any(
        bool(getattr(profile, f, None)) for f in ("power_source", "horsepower", "capacity", "machine_type")
    )

    limitations: list[str] = []
    if profile.unverified_fields:
        limitations.append(
            f"Unverified image-extracted fields ({', '.join(profile.unverified_fields)}): please confirm before ordering parts."
        )
    if not has_brand:
        limitations.append("Manufacturer/brand is unknown; recommendations will cover standard OEM equivalents.")
    if not has_model:
        limitations.append(
            "Exact model number is unknown; diagnosis and parts will be category-level and require physical measurement before ordering."
        )

    if not has_category:
        status: IdentificationStatus = "in_progress"
        confidence = 0.2 if history else 0.0
        can_continue = False
        msg = "Select or describe your machine category to begin identification."
    elif profile.unverified_fields and not has_core_spec:
        status = "identification_uncertain"
        confidence = 0.45
        can_continue = True
        msg = "Some details were extracted from your photo and need confirmation. You can confirm them or continue with a general diagnosis."
    elif has_category and has_brand and has_model and not profile.unverified_fields and len(missing_required) == 0:
        status = "fully_identified"
        confidence = 0.94
        can_continue = True
        msg = f"Machine fully identified as {profile.manufacturer} {profile.model} ({profile.category}). Ready for targeted diagnosis."
    elif has_category and not has_model and model_unknown:
        status = "machine_identified_model_unknown"
        confidence = 0.68 if has_core_spec else 0.52
        can_continue = True
        msg = f"{profile.category} identified, though exact model is unknown. Safe general diagnosis is available with stated limitations."
    elif has_category and (has_core_spec or has_brand or has_model):
        status = "partially_identified"
        confidence = 0.72 if (has_brand or has_model) else 0.62
        can_continue = True
        msg = f"Partially identified ({profile.category}). You can answer 1-2 more questions for higher precision or continue to diagnosis now."
    else:
        status = "identification_uncertain"
        confidence = 0.4
        can_continue = True
        msg = f"Category set to {profile.category}. Answering a couple of quick questions will improve accuracy, or you can continue now."

    profile.identification_status = status
    profile.confidence = confidence
    profile.limitations = limitations
    return missing_required, min(max(progress_percent, 0), 100), can_continue, msg


def _fallback_questions(
    profile: MachineProfile,
    history: list[IdentificationQAItem],
    missing_required: list[str],
) -> list[IdentificationQuestion]:
    """Generates 1-2 specialized template questions for the current category."""
    asked = _answered_or_skipped_fields(profile, history)

    if not profile.category:
        return [
            IdentificationQuestion(
                id="q_category",
                field="category",
                question="What type or category of machine are we working on today?",
                why_it_matters="Each machine category has its own diagnostic tree and critical specs.",
                options=[tpl.label for tpl in CATEGORY_TEMPLATES[:8]],
            )
        ]

    questions: list[IdentificationQuestion] = []

    if profile.unverified_fields and "confirm_extracted" not in asked:
        preview = ", ".join(
            f"{f}: {getattr(profile, f, None) or profile.technical_specs.get(f, '')}"
            for f in profile.unverified_fields
        )
        questions.append(
            IdentificationQuestion(
                id="q_confirm_extracted",
                field="confirm_extracted",
                question=f"From your photo, I read ({preview}). Does that look accurate?",
                why_it_matters="Confirming nameplate details prevents ordering incompatible parts.",
                options=["Yes, details are correct", "Some details need editing"],
                allow_dont_know=False,
            )
        )

    tpl = _match_category_template(profile.category)
    candidate_fields = [f for f in (missing_required + tpl.optional_fields) if f not in asked and f != "category"]

    for field in candidate_fields:
        if len(questions) >= 2:
            break
        q_meta = tpl.questions.get(field)
        if q_meta:
            questions.append(
                IdentificationQuestion(
                    id=f"q_{tpl.id}_{field}",
                    field=field,
                    question=q_meta["question"],
                    why_it_matters=q_meta.get("why_it_matters"),
                    options=list(q_meta.get("options", [])),
                )
            )
        else:
            pretty = field.replace("_", " ")
            questions.append(
                IdentificationQuestion(
                    id=f"q_{tpl.id}_{field}",
                    field=field,
                    question=f"What is the {pretty} of your {profile.category}?",
                    why_it_matters=f"Helps narrow down specifications for your {profile.category}.",
                    options=[],
                )
            )

    return questions[:2]


def _generate_questions_with_ai(
    profile: MachineProfile,
    history: list[IdentificationQAItem],
    missing_required: list[str],
    api_key: str,
    model_name: str,
) -> tuple[list[IdentificationQuestion] | None, bool]:
    """Uses Gemini JSON mode to generate 1-2 dynamic technician follow-up questions."""
    if not api_key or not profile.category:
        return None, False

    asked = _answered_or_skipped_fields(profile, history)
    if not missing_required and not profile.unverified_fields:
        return [], True

    try:
        client = create_genai_client(api_key)
        prompt = (
            "You are an experienced mechanical/electrical field technician identifying a user's machine.\n"
            "Generate 1 or 2 concise, high-value follow-up questions to narrow down the machine identity.\n"
            "RULES:\n"
            "- NEVER ask about fields already present in profile or already in answered_or_skipped.\n"
            "- Prioritize missing_required fields relevant to this machine category.\n"
            "- Provide 3-5 realistic quick-select options when applicable (or [] for model numbers).\n"
            "- Keep each question short, practical, and technician-friendly.\n\n"
            f"Current Profile JSON: {profile.model_dump_json()}\n"
            f"Missing Required Fields: {json.dumps(missing_required)}\n"
            f"Already Answered or Skipped Fields: {json.dumps(sorted(asked))}\n"
            f"Recent Q&A History: {json.dumps([h.model_dump() for h in history[-6:]])}\n"
        )
        response = _generate_with_retry(
            client=client,
            model_name=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=0.2,
                response_mime_type="application/json",
                response_schema=_AIQuestionBatch,
            ),
        )
        batch = _AIQuestionBatch.model_validate_json((response.text or "{}").strip())
        valid: list[IdentificationQuestion] = []
        seen_fields: set[str] = set()
        for item in batch.questions:
            f = item.field.strip()
            if not f or f in asked or f in seen_fields:
                continue
            seen_fields.add(f)
            valid.append(
                IdentificationQuestion(
                    id=item.id.strip() or f"q_ai_{f}",
                    field=f,
                    question=item.question.strip(),
                    why_it_matters=item.why_it_matters,
                    options=item.options[:6],
                )
            )
            if len(valid) >= 2:
                break
        return valid, True
    except Exception:
        return None, False


def process_identification_step(
    req: IdentificationStepRequest,
    api_key: str,
    model_name: str,
) -> IdentificationStepResponse:
    """Starts or advances a dynamic machine identification session."""
    _ensure_store_loaded()
    session_id = (req.session_id or "").strip() or f"ident-{uuid.uuid4().hex[:12]}"

    with _STORE_LOCK:
        saved = _SESSION_STORE.get(session_id)
    if saved and req.profile is None:
        profile = MachineProfile.model_validate(saved["profile"])
        history = [IdentificationQAItem.model_validate(item) for item in saved.get("history", [])]
    else:
        profile = req.profile.model_copy(deep=True) if req.profile else MachineProfile()
        history = list(req.history)

    if req.category_hint and req.category_hint.strip() and not profile.category:
        matched = _match_category_template(req.category_hint)
        cat_label = matched.label if matched.id != "custom_machinery" else req.category_hint.strip()
        profile.category = cat_label
        profile.field_verification["category"] = "user_provided"
        profile.user_provided_details["category"] = cat_label

    if req.initial_description:
        _extract_inline_details_from_text(req.initial_description, profile)
        if not profile.category and req.initial_description.strip():
            # Treat custom description as custom machinery category if no preset matched
            profile.category = req.initial_description.strip()[:80]
            profile.field_verification["category"] = "user_provided"
            profile.user_provided_details["category"] = profile.category

    if req.profile_updates:
        for k, v in req.profile_updates.items():
            _apply_field_value(profile, str(k), v, "edit")

    if req.confirm_fields:
        _apply_confirm_fields(profile, req.confirm_fields)

    if req.answered_field and req.answer is not None:
        if req.answered_field == "confirm_extracted" and "yes" in req.answer.lower():
            _apply_confirm_fields(profile, list(profile.unverified_fields))
        else:
            _apply_field_value(profile, req.answered_field, req.answer, req.answer_source)
            _extract_inline_details_from_text(req.answer, profile)

        history.append(
            IdentificationQAItem(
                question_id=req.answered_question_id or f"q_{req.answered_field}",
                field=req.answered_field,
                question=req.answered_question_text or f"Provided {req.answered_field}",
                answer=req.answer.strip() or "I don't know",
                source=req.answer_source,
            )
        )

    extracted_summary: str | None = None
    used_ai = False
    if req.image_base64 and req.image_mime_type:
        extracted, vision_used_ai = _extract_from_image_with_ai(
            req.image_base64,
            req.image_mime_type,
            req.image_kind,
            api_key,
            model_name,
        )
        used_ai = used_ai or vision_used_ai
        if extracted:
            _merge_image_extraction(profile, extracted)
            extracted_summary = extracted.summary or "Extracted visible details from uploaded photo."
            history.append(
                IdentificationQAItem(
                    question_id=f"img_{len(history) + 1}",
                    field="image_upload",
                    question=f"Uploaded {req.image_kind.replace('_', ' ')}",
                    answer=extracted_summary,
                    source="photo",
                )
            )
        else:
            extracted_summary = (
                "Photo received. Automated nameplate extraction was unavailable; please confirm or enter details below."
            )

    missing_required, progress_percent, can_continue, completion_msg = _evaluate_identification(profile, history)

    ai_questions, q_used_ai = _generate_questions_with_ai(profile, history, missing_required, api_key, model_name)
    used_ai = used_ai or q_used_ai
    questions = ai_questions if ai_questions is not None else _fallback_questions(profile, history, missing_required)

    # Ensure unverified confirmation is always surfaced if AI omitted it
    if profile.unverified_fields and not any(q.field == "confirm_extracted" for q in questions):
        fallback_qs = _fallback_questions(profile, history, missing_required)
        confirm_qs = [q for q in fallback_qs if q.field == "confirm_extracted"]
        if confirm_qs:
            questions = (confirm_qs + questions)[:2]

    with _STORE_LOCK:
        _SESSION_STORE[session_id] = {
            "profile": profile.model_dump(),
            "history": [h.model_dump() for h in history],
        }
        _persist_store()

    return IdentificationStepResponse(
        session_id=session_id,
        profile=profile,
        history=history,
        questions=questions,
        missing_required_fields=missing_required,
        progress_percent=progress_percent,
        can_continue_to_diagnosis=can_continue,
        completion_message=completion_msg,
        extracted_summary=extracted_summary,
        used_ai=used_ai,
    )


def get_identification_session(session_id: str) -> IdentificationStepResponse | None:
    """Retrieves a persisted identification session by ID."""
    _ensure_store_loaded()
    with _STORE_LOCK:
        saved = _SESSION_STORE.get(session_id)
    if not saved:
        return None
    profile = MachineProfile.model_validate(saved["profile"])
    history = [IdentificationQAItem.model_validate(item) for item in saved.get("history", [])]
    missing_required, progress_percent, can_continue, completion_msg = _evaluate_identification(profile, history)
    questions = _fallback_questions(profile, history, missing_required)
    return IdentificationStepResponse(
        session_id=session_id,
        profile=profile,
        history=history,
        questions=questions,
        missing_required_fields=missing_required,
        progress_percent=progress_percent,
        can_continue_to_diagnosis=can_continue,
        completion_message=completion_msg,
        used_ai=False,
    )


def patch_identification_session(
    session_id: str,
    patch: IdentificationProfilePatchRequest,
    api_key: str,
    model_name: str,
) -> IdentificationStepResponse | None:
    """Applies direct user edits/confirmations to a persisted identification session."""
    _ensure_store_loaded()
    with _STORE_LOCK:
        if session_id not in _SESSION_STORE:
            return None
    return process_identification_step(
        IdentificationStepRequest(
            session_id=session_id,
            profile_updates=patch.updates,
            confirm_fields=patch.confirm_fields,
        ),
        api_key=api_key,
        model_name=model_name,
    )
