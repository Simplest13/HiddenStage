"""Batch 12 password-change session contract regression."""

from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.testutils import PASSWORD, make_customer


class Batch12PasswordChangeSessionTests(TestCase):
    def test_password_change_invalidates_other_sessions_and_preserves_initiating_session(self):
        user = make_customer("batch12-password-change@example.com")
        first = APIClient()
        second = APIClient()
        login_payload = {"email": user.email, "password": PASSWORD}

        self.assertEqual(first.post("/api/v1/auth/login/", login_payload, format="json").status_code, 200)
        self.assertEqual(second.post("/api/v1/auth/login/", login_payload, format="json").status_code, 200)

        changed = first.post(
            "/api/v1/auth/password/change/",
            {"current_password": PASSWORD, "new_password": "Batch12-New-Password!2026"},
            format="json",
        )
        self.assertEqual(changed.status_code, 200, changed.content)
        self.assertEqual(first.get("/api/v1/auth/me/").status_code, 200)
        self.assertEqual(second.get("/api/v1/auth/me/").status_code, 204)

        old_password = APIClient().post(
            "/api/v1/auth/login/", login_payload, format="json"
        )
        self.assertEqual(old_password.status_code, 403)
        new_password = APIClient().post(
            "/api/v1/auth/login/",
            {"email": user.email, "password": "Batch12-New-Password!2026"},
            format="json",
        )
        self.assertEqual(new_password.status_code, 200, new_password.content)

    def test_unsuccessful_password_change_does_not_mutate_password_or_session(self):
        user = make_customer("batch12-password-failure@example.com")
        client = APIClient()
        self.assertEqual(
            client.post(
                "/api/v1/auth/login/",
                {"email": user.email, "password": PASSWORD},
                format="json",
            ).status_code,
            200,
        )
        failed = client.post(
            "/api/v1/auth/password/change/",
            {"current_password": "wrong-current", "new_password": "Batch12-New-Password!2026"},
            format="json",
        )
        self.assertEqual(failed.status_code, 400)
        self.assertEqual(client.get("/api/v1/auth/me/").status_code, 200)
        self.assertEqual(
            APIClient().post(
                "/api/v1/auth/login/",
                {"email": user.email, "password": PASSWORD},
                format="json",
            ).status_code,
            200,
        )
