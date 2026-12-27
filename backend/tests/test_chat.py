import json
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app


class ChatTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.payload = dict(machine="Pump", report="Leak near pump",
                            history="FieldFix: Is the housing wet?", message="No")

    @patch("app.routers.repair.create_genai_client")
    def test_short_reply_with_context(self, create):
        generate = create.return_value.__enter__.return_value.models.generate_content
        reply = dict(answer="That helps.", question="Where was the drip?",
                     choices=["Hose", "Base", "Not sure"])
        generate.return_value.text = json.dumps(reply)
        response = self.client.post("/api/repair/chat", json=self.payload)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), reply)
        self.assertEqual(json.loads(generate.call_args.kwargs["contents"]), self.payload)

    @patch("app.routers.repair.create_genai_client")
    def test_invalid_choices(self, create):
        generate = create.return_value.__enter__.return_value.models.generate_content
        generate.return_value.text = '{"answer":"OK","question":"Where?","choices":[]}'
        response = self.client.post("/api/repair/chat", json=self.payload)
        self.assertEqual(response.status_code, 502)

    @patch("app.routers.repair.create_genai_client")
    def test_empty_message(self, create):
        response = self.client.post("/api/repair/chat", json={**self.payload, "message": ""})
        self.assertEqual(response.status_code, 422)
        create.assert_not_called()
