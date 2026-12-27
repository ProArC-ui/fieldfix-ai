"""
machinery_tools.py
Machinery knowledge catalog, diagnostic matching logic, and specialist tool functions
for the FieldFix AI 4-agent pipeline (Diagnosis -> Research -> Parts -> Service).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class FaultRecord:
    """Represents a structured machinery fault entry in the local knowledge base."""

    fault_code: str
    machine_type: str
    aliases: tuple[str, ...]
    fault_name: str
    severity: str
    confidence_base: str
    keywords: tuple[str, ...]
    root_causes: tuple[str, ...]
    safety_notes: tuple[str, ...]
    repair_steps: tuple[str, ...]
    parts: tuple[dict[str, Any], ...]
    tools_required: tuple[str, ...]
    estimated_hours: float


MACHINERY_CATALOG: tuple[FaultRecord, ...] = (
    FaultRecord(
        fault_code="PUMP_CAV_01",
        machine_type="Water Pump",
        aliases=("centrifugal pump", "booster pump", "transfer pump", "irrigation pump", "water pump"),
        fault_name="Cavitation & Suction Air Leak",
        severity="Medium",
        confidence_base="High",
        keywords=(
            "vibration",
            "noise",
            "rattling",
            "low pressure",
            "overheating",
            "suction",
            "cavitation",
            "flow drop",
            "chattering",
        ),
        root_causes=(
            "Air entering through loose suction fittings, worn shaft packing, or a cracked intake hose.",
            "Restricted suction strainer or partially closed intake valve starving the impeller eye.",
            "Vapor bubble collapse inside the impeller chamber causing pitting and vibration.",
        ),
        safety_notes=(
            "Switch off main electrical power and apply lockout/tagout before touching rotating or wet parts.",
            "Allow hot pump casing to cool and relieve discharge pressure slowly before loosening fittings.",
            "Keep hands and loose clothing clear of exposed couplings or belt guards.",
        ),
        repair_steps=(
            "Inspect suction line, foot valve, and inlet connections for air leaks or debris blockage.",
            "Tighten flange bolts evenly in a cross pattern and replace worn gaskets or seals.",
            "Clean the suction strainer and verify intake submergence depth.",
            "Prime the pump housing completely, restore power, and check pressure stability and vibration.",
        ),
        parts=(
            {"part_id": "PRT-101", "name": "Foot Valve Assembly", "qty": 1, "in_stock": True, "unit": "assembly"},
            {"part_id": "PRT-102", "name": "Suction Flange Gasket Kit", "qty": 1, "in_stock": True, "unit": "kit"},
            {"part_id": "PRT-103", "name": "Pump Shaft Seal / Packing Set", "qty": 1, "in_stock": True, "unit": "set"},
        ),
        tools_required=("Socket wrench set", "Pressure gauge", "Flashlight", "Lockout/tagout kit"),
        estimated_hours=1.5,
    ),
    FaultRecord(
        fault_code="GEN_FUEL_02",
        machine_type="Diesel Generator",
        aliases=("genset", "diesel gen", "backup generator", "generator", "diesel engine"),
        fault_name="Air Restriction & Incomplete Combustion",
        severity="High",
        confidence_base="High",
        keywords=(
            "black smoke",
            "won't start",
            "wont start",
            "smoke",
            "stalling",
            "sputtering",
            "hard start",
            "soot",
            "lug",
        ),
        root_causes=(
            "Clogged air intake filter restricting combustion airflow under mechanical or electrical load.",
            "Dirty fuel filter or trapped air in the fuel delivery line causing uneven atomization.",
            "Overloading the generator beyond rated continuous output capacity.",
        ),
        safety_notes=(
            "Shut down the generator completely and operate only in a well-ventilated space away from exhaust.",
            "Disconnect the negative starter battery terminal before servicing fuel or intake lines.",
            "Avoid open flames or sparks near fuel filters and diesel lines; wipe spills immediately.",
        ),
        repair_steps=(
            "Remove the air filter element and inspect for heavy dust, soot, or oil saturation.",
            "Replace clogged air and fuel filter elements and inspect fuel hoses for cracks or air leaks.",
            "Bleed air from the fuel system per engine procedure and check load demand.",
            "Start the generator, allow warm-up, and verify exhaust clears under normal load.",
        ),
        parts=(
            {"part_id": "PRT-201", "name": "Heavy-Duty Air Filter Element", "qty": 1, "in_stock": True, "unit": "piece"},
            {"part_id": "PRT-202", "name": "Diesel Fuel Filter Cartridge", "qty": 1, "in_stock": True, "unit": "piece"},
        ),
        tools_required=("Filter strap wrench", "Catch pan", "Lint-free rags", "Multimeter"),
        estimated_hours=2.0,
    ),
    FaultRecord(
        fault_code="MOT_BRG_03",
        machine_type="Induction Motor",
        aliases=("electric motor", "ac motor", "3-phase motor", "three phase motor", "motor", "induction motor"),
        fault_name="Worn Shaft Bearing & Mechanical Drag",
        severity="High",
        confidence_base="High",
        keywords=(
            "grinding",
            "bearing",
            "hot housing",
            "hum",
            "wont spin",
            "won't spin",
            "jammed",
            "overheat",
            "screech",
        ),
        root_causes=(
            "Bearing raceway wear, lubricant breakdown, or contamination causing friction and heat.",
            "Shaft misalignment or excessive belt tension placing radial load on end-bell bearings.",
            "Rotor drag or binding in the bearing housing.",
        ),
        safety_notes=(
            "Open the supply breaker, verify zero voltage with a rated tester, and lock out power.",
            "Allow hot motor housing and bearings to cool before disassembly.",
            "Use proper bearing pullers and press tools—avoid hammering directly on bearing races.",
        ),
        repair_steps=(
            "Disconnect mechanical load/belts and rotate the motor shaft by hand to detect drag or play.",
            "Remove end shields, pull worn bearing(s), and inspect bearing seats and shaft journals.",
            "Install replacement bearing(s) with fresh approved grease and reassemble end shields.",
            "Check shaft alignment, run a brief no-load check, and monitor bearing temperature.",
        ),
        parts=(
            {"part_id": "PRT-301", "name": "Deep Groove Ball Bearing (6205-2Z)", "qty": 2, "in_stock": True, "unit": "piece"},
            {"part_id": "PRT-302", "name": "High-Temperature Bearing Grease", "qty": 1, "in_stock": True, "unit": "tube"},
        ),
        tools_required=("Bearing puller set", "Feeler/alignment gauge", "Infrared thermometer", "Hex & socket set"),
        estimated_hours=2.5,
    ),
    FaultRecord(
        fault_code="COMP_UNL_04",
        machine_type="Air Compressor",
        aliases=("compressor", "air comp", "pneumatic compressor", "reciprocating compressor", "air compressor"),
        fault_name="Pressure Switch / Unloader Valve Malfunction",
        severity="Medium",
        confidence_base="High",
        keywords=(
            "pressure",
            "overpressure",
            "unloader",
            "cycling",
            "air leak",
            "safety valve",
            "slow fill",
            "hissing",
        ),
        root_causes=(
            "Sticking unloader valve or worn check valve allowing back-leakage or hard restarts.",
            "Drifted cut-in / cut-out pressure switch settings or loose sensing line connections.",
            "Moisture buildup or minor line leaks reducing tank pressure build rate.",
        ),
        safety_notes=(
            "Bleed all compressed air from the receiver tank to 0 PSI and isolate power before service.",
            "Wear impact-rated eye protection and hearing protection around pressurized lines.",
            "Never tamper with or plug the ASME pressure safety relief valve.",
        ),
        repair_steps=(
            "Drain condensate from the receiver tank and confirm pressure gauge reads zero before opening lines.",
            "Inspect pressure switch contacts, unloader tube, and check valve using soapy leak solution.",
            "Replace faulty switch or check/unloader valve assembly and tighten fittings.",
            "Repressurize gradually while verifying cut-out point and safety relief readiness.",
        ),
        parts=(
            {"part_id": "PRT-401", "name": "Pressure Switch Control Unit", "qty": 1, "in_stock": True, "unit": "unit"},
            {"part_id": "PRT-402", "name": "Brass Check & Unloader Valve Kit", "qty": 1, "in_stock": True, "unit": "kit"},
        ),
        tools_required=("Adjustable wrench", "Thread sealant tape", "Leak-test spray", "Safety glasses"),
        estimated_hours=1.5,
    ),
    FaultRecord(
        fault_code="BLWR_IMB_05",
        machine_type="Industrial Blower",
        aliases=("blower", "exhaust fan", "centrifugal fan", "ventilation fan", "industrial blower"),
        fault_name="Impeller Debris Fouling & Rotor Imbalance",
        severity="Medium",
        confidence_base="Medium",
        keywords=(
            "wobble",
            "airflow",
            "dust",
            "impeller",
            "belt slip",
            "vibration",
            "rattling",
            "fan",
        ),
        root_causes=(
            "Uneven buildup of dust, scale, or process residue on impeller blades shifting center of mass.",
            "Slipping or worn drive belts or loose base/frame anchor bolts.",
        ),
        safety_notes=(
            "Lock out electrical power and physically block impeller blades from windmilling during service.",
            "Wear particulate respiratory protection and eye protection when cleaning dust buildup.",
        ),
        repair_steps=(
            "Open access panel and inspect impeller blades for buildup, dents, or loose fasteners.",
            "Clean blades evenly without bending vanes; check belt tension, sheave alignment, and mounts.",
            "Secure guards, run a short test cycle, and check airflow and vibration smoothness.",
        ),
        parts=(
            {"part_id": "PRT-501", "name": "Matched Drive Belt Set", "qty": 1, "in_stock": True, "unit": "set"},
            {"part_id": "PRT-502", "name": "Anti-Vibration Mounting Pads", "qty": 4, "in_stock": True, "unit": "pad"},
        ),
        tools_required=("Belt tension gauge", "Straightedge", "Soft brush / vacuum", "Socket set"),
        estimated_hours=2.0,
    ),
)


def _find_record_by_code(fault_code: str) -> FaultRecord | None:
    """Looks up a FaultRecord by exact or normalized fault_code."""
    code_clean = (fault_code or "").strip().upper()
    for record in MACHINERY_CATALOG:
        if record.fault_code.upper() == code_clean:
            return record
    return None


def lookup_faults(machine_type: str, symptoms: str) -> dict[str, Any]:
    """
    Diagnosis Agent tool:
    Matches machine_type and symptoms against MACHINERY_CATALOG.
    Returns match_found=True for verified catalog entries, or match_found=False so the agent
    can perform general engineering diagnosis on any unfamiliar machine or symptom set.
    """
    m_clean = (machine_type or "").strip().lower()
    s_clean = (symptoms or "").strip().lower()

    ranked: list[tuple[int, int, int, FaultRecord]] = []
    for record in MACHINERY_CATALOG:
        alias_hit = any(alias in m_clean or m_clean in alias for alias in record.aliases if m_clean)
        type_score = 2 if alias_hit else 0
        kw_hits = sum(1 for kw in record.keywords if kw in s_clean)
        combined = type_score + kw_hits
        ranked.append((combined, type_score, kw_hits, record))

    ranked.sort(key=lambda entry: (entry[0], entry[2], entry[1]), reverse=True)
    best_combined, best_type_score, best_kw_hits, best = ranked[0]

    if best_combined < 2 or (best_type_score == 0 and best_kw_hits == 0):
        return {
            "match_found": False,
            "source": "AI Engineering Fallback",
            "machine_type": (machine_type or "Unspecified Equipment").strip(),
            "symptoms_received": (symptoms or "").strip(),
            "suggested_fault_code": "CUSTOM_DIAG_01",
            "instructions": (
                "No direct record in local MACHINERY_CATALOG. Analyze the stated machine and symptoms "
                "using sound mechanical/electrical engineering principles, propose the most likely root fault, "
                "assign a clear fault_code, set severity (Low/Medium/High), and mark source as 'AI Engineering Fallback'."
            ),
        }

    return {
        "match_found": True,
        "source": "Verified Local Catalog",
        "machine_type": best.machine_type,
        "fault_code": best.fault_code,
        "fault_name": best.fault_name,
        "severity": best.severity,
        "confidence": best.confidence_base,
        "matched_keyword_count": best_kw_hits,
        "likely_root_causes": list(best.root_causes),
    }


def get_repair_manual(fault_code: str) -> dict[str, Any]:
    """
    Research Agent tool:
    Retrieves safety precautions, required tools, and step-by-step repair instructions
    for a known fault_code, or signals fallback mode for custom/unlisted faults.
    """
    record = _find_record_by_code(fault_code)
    if not record:
        return {
            "found_in_catalog": False,
            "source": "AI Engineering Fallback",
            "fault_code": (fault_code or "CUSTOM_DIAG_01").strip(),
            "instructions": (
                "Fault code not in local catalog. Provide practical safety precautions, "
                "common inspection tools, and numbered troubleshooting/repair steps for the diagnosed fault."
            ),
        }

    return {
        "found_in_catalog": True,
        "source": "Verified Local Catalog",
        "fault_code": record.fault_code,
        "fault_name": record.fault_name,
        "safety_notes": list(record.safety_notes),
        "tools_required": list(record.tools_required),
        "repair_steps": list(record.repair_steps),
    }


def find_spare_parts(fault_code: str) -> dict[str, Any]:
    """
    Parts Agent tool:
    Retrieves spare part IDs, names, quantities, stock availability, and estimated repair hours
    for a known fault_code, or signals fallback mode for custom/unlisted faults.
    """
    record = _find_record_by_code(fault_code)
    if not record:
        return {
            "found_in_catalog": False,
            "source": "AI Engineering Fallback",
            "fault_code": (fault_code or "CUSTOM_DIAG_01").strip(),
            "instructions": (
                "Fault code not in local catalog. List key components/consumables to inspect or carry, "
                "set stock availability to 'Verify with local parts desk', and provide a realistic estimated_hours number."
            ),
        }

    return {
        "found_in_catalog": True,
        "source": "Verified Local Catalog",
        "fault_code": record.fault_code,
        "parts": [dict(part) for part in record.parts],
        "estimated_hours": record.estimated_hours,
    }


def build_service_plan(
    fault_code: str,
    fault_name: str,
    severity: str,
    estimated_hours: float,
) -> dict[str, Any]:
    """
    Service Agent tool:
    Builds a structured execution plan, priority classification, and post-repair verification checklist.
    """
    clean_hours = max(0.5, min(24.0, float(estimated_hours or 1.5)))
    clean_severity = (severity or "Medium").strip().title()
    if clean_severity not in {"Low", "Medium", "High"}:
        clean_severity = "Medium"

    priority_map = {
        "High": "P1 — Immediate Shutdown & Lockout",
        "Medium": "P2 — Prompt Corrective Action",
        "Low": "P3 — Planned Inspection",
    }

    return {
        "fault_code": (fault_code or "CUSTOM_DIAG_01").strip(),
        "fault_name": (fault_name or "General Mechanical/Electrical Fault").strip(),
        "severity": clean_severity,
        "priority": priority_map[clean_severity],
        "estimated_hours": clean_hours,
        "execution_phases": [
            "Phase 1: Safety isolation, LOTO verification, and PPE check",
            "Phase 2: Component staging and fault isolation",
            "Phase 3: Repair / replacement and mechanical/electrical alignment",
            "Phase 4: Functional test run, symptom check, and handover log",
        ],
    }
