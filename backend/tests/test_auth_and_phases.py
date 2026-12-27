import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app


class AuthAndPhasesTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_register_login_forgot_and_reset_password_flow(self):
        email = "tdd_operator@fieldfix.ai"
        # Register
        res = self.client.post(
            "/api/auth/register",
            json={
                "name": "TDD Operator",
                "email": email,
                "password": "initialPassword1",
                "role": "technician",
            },
        )
        if res.status_code == 409:
            # Clean up or use unique email
            email = f"tdd_{id(self)}@fieldfix.ai"
            res = self.client.post(
                "/api/auth/register",
                json={
                    "name": "TDD Operator",
                    "email": email,
                    "password": "initialPassword1",
                    "role": "technician",
                },
            )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("token", data)
        self.assertEqual(data["user"]["email"], email)
        self.assertEqual(
            data["user"]["allowed_phases"],
            ["diagnosis", "research", "parts", "service"],
        )

        # Login with wrong password -> 401
        bad_login = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "wrongPassword"},
        )
        self.assertEqual(bad_login.status_code, 401)

        # Forgot password -> returns reset_code in dev mode
        forgot = self.client.post("/api/auth/forgot-password", json={"email": email})
        self.assertEqual(forgot.status_code, 200)
        forgot_body = forgot.json()
        self.assertIn("reset_code", forgot_body)
        code = forgot_body["reset_code"]
        self.assertEqual(len(code), 6)

        # Reset password with wrong code -> 400
        bad_reset = self.client.post(
            "/api/auth/reset-password",
            json={"email": email, "reset_code": "000000", "new_password": "newPassword2"},
        )
        self.assertEqual(bad_reset.status_code, 400)

        # Reset password with valid code -> 200
        ok_reset = self.client.post(
            "/api/auth/reset-password",
            json={"email": email, "reset_code": code, "new_password": "newPassword2"},
        )
        self.assertEqual(ok_reset.status_code, 200)

        # Old password rejected, new password accepted
        old_login = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "initialPassword1"},
        )
        self.assertEqual(old_login.status_code, 401)

        new_login = self.client.post(
            "/api/auth/login",
            json={"email": email, "password": "newPassword2"},
        )
        self.assertEqual(new_login.status_code, 200)

    def test_phase_permission_enforcement_and_independent_execution(self):
        email = f"viewer_{id(self)}@fieldfix.ai"
        reg = self.client.post(
            "/api/auth/register",
            json={
                "name": "Viewer User",
                "email": email,
                "password": "viewerPass123",
                "role": "viewer",
            },
        )
        self.assertEqual(reg.status_code, 200)
        token = reg.json()["token"]
        self.assertEqual(reg.json()["user"]["allowed_phases"], ["diagnosis"])

        # Attempting to run 'parts' with viewer token -> 403
        denied = self.client.post(
            "/api/repair",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "machine_type": "Water Pump",
                "symptoms": "Heavy vibration and rattling",
                "selected_phases": ["diagnosis", "parts"],
            },
        )
        self.assertEqual(denied.status_code, 403)

        # Running only permitted phase 'diagnosis' -> 200 and only stage 1 runs
        with patch("app.services.agent_pipeline._create_genai_client") as mock_client, patch(
            "app.services.agent_pipeline._run_stage_1",
            return_value=("### Diagnosis\nCavitation detected.", []),
        ) as mock_s1, patch("app.services.agent_pipeline._run_stage_2") as mock_s2:
            mock_client.return_value = object()
            allowed = self.client.post(
                "/api/repair",
                headers={"Authorization": f"Bearer {token}"},
                json={
                    "machine_type": "Water Pump",
                    "symptoms": "Heavy vibration and rattling",
                    "selected_phases": ["diagnosis"],
                },
            )
        self.assertEqual(allowed.status_code, 200)
        body = allowed.json()
        self.assertEqual(body["executed_phases"], ["diagnosis"])
        self.assertIn("Cavitation detected", body["diagnosis"])
        mock_s1.assert_called_once()
        mock_s2.assert_not_called()


if __name__ == "__main__":
    unittest.main()
