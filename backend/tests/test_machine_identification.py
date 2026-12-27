"""Comprehensive tests for the Dynamic Machine Identification System and 4-agent integration."""

from __future__ import annotations

import base64
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.services import agent_pipeline, machine_identifier

SAMPLE_PNG_B64 = base64.b64encode(
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
).decode("ascii")


class MachineIdentificationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_00_categories_endpoint_has_all_10_specializations(self) -> None:
        res = self.client.get("/api/identify/categories")
        self.assertEqual(res.status_code, 200)
        labels = {item["label"] for item in res.json()}
        expected = {
            "Water Pump",
            "Diesel Generator",
            "Tractor",
            "Power Tiller",
            "Air Compressor",
            "Industrial Motor",
            "Oil Engine",
            "Stone Cutting Machine",
            "Special-Purpose Machine",
            "Custom Machinery",
        }
        self.assertTrue(expected.issubset(labels))

    @patch("app.services.machine_identifier._generate_questions_with_ai", return_value=(None, False))
    def test_01_user_knows_exact_machine_model(self, _mock_ai) -> None:
        r1 = self.client.post("/api/identify/step", json={"category_hint": "Water Pump"}).json()
        sid = r1["session_id"]

        steps = [
            ("machine_type", "Centrifugal Surface Pump", "option"),
            ("power_source", "Three-Phase Electric (415V)", "option"),
            ("horsepower", "5 HP", "text"),
            ("manufacturer", "Kirloskar", "option"),
            ("model", "KDS-516", "text"),
        ]
        last = r1
        for field, ans, src in steps:
            last = self.client.post(
                "/api/identify/step",
                json={
                    "session_id": sid,
                    "answered_field": field,
                    "answer": ans,
                    "answer_source": src,
                },
            ).json()

        self.assertEqual(last["profile"]["identification_status"], "fully_identified")
        self.assertEqual(last["profile"]["manufacturer"], "Kirloskar")
        self.assertEqual(last["profile"]["model"], "KDS-516")
        self.assertTrue(last["can_continue_to_diagnosis"])
        self.assertEqual(last["progress_percent"], 100)

    @patch("app.services.machine_identifier._generate_questions_with_ai", return_value=(None, False))
    def test_02_user_knows_only_machine_category(self, _mock_ai) -> None:
        res = self.client.post("/api/identify/step", json={"category_hint": "Diesel Generator"})
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["profile"]["category"], "Diesel Generator")
        self.assertTrue(data["can_continue_to_diagnosis"])
        self.assertGreaterEqual(len(data["questions"]), 1)
        self.assertIn(data["questions"][0]["field"], {"capacity", "manufacturer", "model", "power_source"})

    @patch("app.services.machine_identifier._generate_questions_with_ai", return_value=(None, False))
    def test_03_user_does_not_know_brand(self, _mock_ai) -> None:
        r1 = self.client.post("/api/identify/step", json={"category_hint": "Tractor"}).json()
        r2 = self.client.post(
            "/api/identify/step",
            json={
                "session_id": r1["session_id"],
                "answered_field": "manufacturer",
                "answer": "I don't know",
                "answer_source": "dont_know",
            },
        ).json()
        self.assertEqual(r2["profile"]["field_verification"]["manufacturer"], "unknown")
        self.assertNotIn("manufacturer", [q["field"] for q in r2["questions"]])
        self.assertTrue(any("brand" in lim.lower() or "manufacturer" in lim.lower() for lim in r2["profile"]["limitations"]))

    @patch("app.services.machine_identifier._generate_questions_with_ai", return_value=(None, False))
    @patch("app.services.machine_identifier._extract_from_image_with_ai")
    def test_04_user_uploads_nameplate_photo(self, mock_vision, _mock_ai) -> None:
        mock_vision.return_value = (
            machine_identifier._AIImageExtraction(
                category="Industrial Motor",
                manufacturer="ABB",
                model="M2BAX 132SA",
                power_source="415V 3-Phase 50Hz",
                horsepower="7.5 HP",
                uncertain_fields=["model"],
                summary="ABB 7.5 HP 3-phase motor nameplate; model code partially scuffed.",
            ),
            True,
        )
        res = self.client.post(
            "/api/identify/step",
            json={
                "image_base64": SAMPLE_PNG_B64,
                "image_mime_type": "image/png",
                "image_kind": "nameplate",
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["profile"]["manufacturer"], "ABB")
        self.assertIn("model", data["profile"]["unverified_fields"])
        self.assertEqual(data["questions"][0]["field"], "confirm_extracted")

    @patch("app.services.machine_identifier._generate_questions_with_ai", return_value=(None, False))
    @patch("app.services.machine_identifier._extract_from_image_with_ai")
    def test_05_user_uploads_machine_photo(self, mock_vision, _mock_ai) -> None:
        mock_vision.return_value = (
            machine_identifier._AIImageExtraction(
                category="Air Compressor",
                machine_type="Reciprocating Piston (Belt Drive)",
                uncertain_fields=["machine_type"],
                summary="Belt-driven reciprocating air compressor visible; no model plate legible.",
            ),
            True,
        )
        res = self.client.post(
            "/api/identify/step",
            json={
                "image_base64": SAMPLE_PNG_B64,
                "image_mime_type": "image/png",
                "image_kind": "machine_photo",
            },
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["profile"]["category"], "Air Compressor")
        self.assertIsNone(data["profile"]["model"])

    @patch("app.services.machine_identifier._generate_questions_with_ai", return_value=(None, False))
    def test_06_incomplete_answers_allow_safe_continue(self, _mock_ai) -> None:
        r1 = self.client.post(
            "/api/identify/step",
            json={"initial_description": "5 HP diesel oil engine"},
        ).json()
        self.assertEqual(r1["profile"]["category"], "Oil Engine")
        self.assertEqual(r1["profile"]["horsepower"], "5 HP")
        self.assertEqual(r1["profile"]["identification_status"], "partially_identified")
        self.assertTrue(r1["can_continue_to_diagnosis"])

    @patch("app.services.machine_identifier._generate_questions_with_ai", return_value=(None, False))
    def test_07_user_changes_earlier_answer_via_patch(self, _mock_ai) -> None:
        r1 = self.client.post("/api/identify/step", json={"category_hint": "Power Tiller"}).json()
        sid = r1["session_id"]
        self.client.post(
            "/api/identify/step",
            json={"session_id": sid, "answered_field": "horsepower", "answer": "8 HP", "answer_source": "text"},
        )
        patched = self.client.patch(
            f"/api/identify/{sid}",
            json={"updates": {"horsepower": "13 HP", "manufacturer": "VST Shakti"}, "confirm_fields": ["horsepower"]},
        ).json()
        self.assertEqual(patched["profile"]["horsepower"], "13 HP")
        self.assertEqual(patched["profile"]["manufacturer"], "VST Shakti")
        self.assertEqual(patched["profile"]["field_verification"]["horsepower"], "verified")

    @patch("app.services.machine_identifier._generate_questions_with_ai", return_value=(None, False))
    def test_08_user_selects_dont_know_for_model(self, _mock_ai) -> None:
        r1 = self.client.post(
            "/api/identify/step",
            json={"initial_description": "Stone cutting machine 15 hp"},
        ).json()
        r2 = self.client.post(
            "/api/identify/step",
            json={
                "session_id": r1["session_id"],
                "answered_field": "model",
                "answer": "I don't know",
                "answer_source": "dont_know",
            },
        ).json()
        self.assertEqual(r2["profile"]["identification_status"], "machine_identified_model_unknown")
        self.assertTrue(r2["can_continue_to_diagnosis"])
        self.assertTrue(any("model" in lim.lower() for lim in r2["profile"]["limitations"]))

    @patch("app.services.agent_pipeline.run_specialist_agent")
    def test_09_machine_identity_passed_to_all_four_agents(self, mock_agent) -> None:
        mock_agent.return_value = ("Agent output OK", [])
        profile = {
            "category": "Water Pump",
            "manufacturer": "Kirloskar",
            "model": "KDS-516",
            "horsepower": "5 HP",
            "power_source": "Three-Phase Electric (415V)",
            "identification_status": "fully_identified",
            "field_verification": {"manufacturer": "verified", "model": "verified"},
            "technical_specs": {},
            "user_provided_details": {},
            "extracted_image_details": {},
            "unverified_fields": [],
            "limitations": [],
        }
        result = agent_pipeline.execute_four_agent_pipeline(
            machine_type="Kirloskar KDS-516 Water Pump",
            symptoms="Heavy vibration and low discharge pressure",
            api_key="test-key",
            model_name="gemini-3.5-flash-lite",
            machine_profile=profile,
        )
        self.assertEqual(mock_agent.call_count, 4)
        for call in mock_agent.call_args_list:
            self.assertIn("Kirloskar", call.kwargs["context_prompt"])
            self.assertIn("KDS-516", call.kwargs["context_prompt"])
        self.assertIn("Kirloskar", result["markdown_report"])

    @patch("app.services.agent_pipeline.run_specialist_agent")
    def test_10_existing_repair_workflow_backward_compatible(self, mock_agent) -> None:
        mock_agent.return_value = ("Legacy agent output", [])
        with patch("app.routers.repair.get_settings") as mock_settings:
            mock_settings.return_value.gemini_api_key = "test-key"
            mock_settings.return_value.gemini_model = "gemini-3.5-flash-lite"
            res = self.client.post(
                "/api/repair",
                json={"machine_type": "Water Pump", "symptoms": "Loud rattling noise and overheating"},
            )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["machine_type"], "Water Pump")
        self.assertEqual(data["diagnosis"], "Legacy agent output")


if __name__ == "__main__":
    unittest.main()
