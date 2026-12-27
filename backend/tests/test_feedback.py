import unittest

from fastapi.testclient import TestClient

from app.main import app


class FeedbackAndAssistantTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_submit_feedback_and_list_notifications(self):
        res = self.client.post(
            "/api/feedback",
            json={
                "name": "Field Tester",
                "email": "tester@fieldfix.ai",
                "category": "feature",
                "rating": 5,
                "message": "Love the independent phase selection and voice input!",
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["recipient"], "ratnadipchavan06@gmail.com")
        self.assertIn("id", body)

        notif_res = self.client.get("/api/notifications")
        self.assertEqual(notif_res.status_code, 200)
        items = notif_res.json()
        self.assertTrue(len(items) >= 1)

        first_id = items[0]["id"]
        mark_res = self.client.post(f"/api/notifications/{first_id}/read")
        self.assertEqual(mark_res.status_code, 200)
        self.assertTrue(mark_res.json()["read"])

    def test_assistant_help_endpoint(self):
        res = self.client.post(
            "/api/assistant/help",
            json={
                "question": "How do I export my report to PDF or Excel?",
                "current_view": "results",
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertIn("answer", body)
        self.assertTrue(len(body["answer"]) > 10)
        self.assertIn("suggestions", body)


if __name__ == "__main__":
    unittest.main()
