"""Batch 11 authentication and session-lifecycle regressions."""

from datetime import timedelta

from django.contrib.sessions.models import Session
from django.contrib.sessions.backends.cached_db import SessionStore as DjangoCachedDBSessionStore
from django.core.cache import cache
from django.db import OperationalError
from django.db import connection
from unittest.mock import patch
from django.test.utils import CaptureQueriesContext
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import PasswordResetToken
from apps.accounts.models import User
from apps.core.session_backend import SessionStore
from apps.core.testutils import PASSWORD, make_customer, make_provider


LOGIN = "/api/v1/auth/login/"
LOGOUT = "/api/v1/auth/logout/"
ME = "/api/v1/auth/me/"
CSRF = "/api/v1/auth/csrf/"
RESET = "/api/v1/auth/password/reset/confirm/"


class Batch11AuthenticationSecurityTests(TestCase):
    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)

    def login(self, email):
        response = self.client.post(
            LOGIN,
            {"email": email, "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        return response

    def test_customer_and_manager_authentication_are_valid_server_sessions(self):
        customer = make_customer("batch11-customer@example.com")
        manager = make_provider("batch11-manager@example.com")

        self.login(customer.email)
        self.assertEqual(self.client.get(ME).data["email"], customer.email)

        self.client = APIClient(enforce_csrf_checks=True)
        self.login(manager.email)
        self.assertEqual(self.client.get(ME).data["email"], manager.email)

    def test_administrator_authentication_is_valid_server_session(self):
        administrator = User.objects.create_superuser(
            email="batch11-administrator@example.com",
            password=PASSWORD,
            full_name="Batch 11 Administrator",
        )

        self.login(administrator.email)

        self.assertEqual(self.client.get(ME).data["email"], administrator.email)
        self.assertEqual(
            self.client.get("/api/v1/admin/overview/").status_code,
            200,
        )

    def test_inactive_account_cannot_authenticate_or_retain_session_access(self):
        user = make_customer("batch11-inactive@example.com")
        user.is_active = False
        user.save(update_fields=["is_active"])

        response = self.client.post(
            LOGIN,
            {"email": user.email, "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.client.get(ME).status_code, 204)

    def test_logout_invalidates_protected_api_access(self):
        user = make_customer("batch11-logout@example.com")
        self.login(user.email)
        csrf = self.client.get(CSRF).data["csrfToken"]
        self.assertEqual(
            self.client.post(LOGOUT, HTTP_X_CSRFTOKEN=csrf).status_code,
            204,
        )
        self.assertIn(self.client.get("/api/v1/events/").status_code, (401, 403))

    def test_expired_server_session_returns_anonymous_state(self):
        user = make_customer("batch11-expired@example.com")
        self.login(user.email)
        session_key = self.client.cookies["hs_sessionid"].value
        Session.objects.filter(session_key=session_key).update(
            expire_date=timezone.now() - timedelta(seconds=1)
        )
        self.assertEqual(self.client.get(ME).status_code, 204)

    def test_password_reset_token_is_single_use_and_invalidates_existing_session(self):
        user = make_customer("batch11-reset@example.com")
        self.login(user.email)
        raw_token, _ = PasswordResetToken.issue(user, ttl_hours=24)

        response = self.client.post(
            RESET,
            {"token": raw_token, "new_password": "Batch11-New-Password!2026"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(self.client.get(ME).status_code, 204)
        self.assertEqual(
            self.client.post(
                RESET,
                {"token": raw_token, "new_password": "Another-New-Password!2026"},
                format="json",
            ).status_code,
            400,
        )

    def test_expired_password_reset_token_is_rejected(self):
        user = make_customer("batch11-expired-reset@example.com")
        raw_token, _ = PasswordResetToken.issue(user, ttl_hours=-1)
        response = self.client.post(
            RESET,
            {"token": raw_token, "new_password": "Batch11-New-Password!2026"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_database_deleted_session_with_cached_entry_is_rejected(self):
        user = make_customer("batch11-deleted-session@example.com")
        self.login(user.email)
        session_key = self.client.cookies["hs_sessionid"].value
        Session.objects.filter(session_key=session_key).delete()
        self.assertEqual(self.client.get(ME).status_code, 204)

    def test_cache_outage_falls_back_to_authoritative_database(self):
        user = make_customer("batch11-cache-outage@example.com")
        self.login(user.email)
        session_key = self.client.cookies["hs_sessionid"].value
        session_store = SessionStore(session_key)
        with patch.object(session_store._cache, "get", side_effect=RuntimeError("synthetic cache outage")):
            self.assertIn("_auth_user_id", session_store.load())
        from apps.accounts.backends import EmailBackend
        with patch.object(cache, "get", side_effect=RuntimeError("synthetic cache outage")):
            self.assertEqual(EmailBackend().get_user(user.pk).pk, user.pk)

    def test_database_failure_does_not_permit_cached_authentication(self):
        user = make_customer("batch11-database-failure@example.com")
        self.login(user.email)
        with patch("django.contrib.sessions.models.Session.objects.filter", side_effect=OperationalError("synthetic database outage")):
            with self.assertRaises(OperationalError):
                self.client.get(ME)

    def test_session_save_update_and_key_cycle_preserve_django_behavior(self):
        user = make_customer("batch11-session-cycle@example.com")
        self.login(user.email)
        session = self.client.session
        old_key = session.session_key
        session["batch11"] = "present"
        session.save()
        self.assertEqual(session.session_key, old_key)
        self.assertEqual(self.client.get(ME).status_code, 200)
        session.cycle_key()
        self.assertNotEqual(session.session_key, old_key)
        self.assertTrue(Session.objects.filter(session_key=session.session_key).exists())

    def test_anonymous_public_session_probe_remains_functional(self):
        self.assertEqual(self.client.get(ME).status_code, 204)

    def test_custom_session_expiry_check_query_overhead_is_measured(self):
        user = make_customer("batch11-session-overhead@example.com")
        self.login(user.email)
        session_key = self.client.cookies["hs_sessionid"].value
        self.client.get(ME)  # Populate the configured session cache.

        with CaptureQueriesContext(connection) as custom_queries:
            self.assertIn("_auth_user_id", SessionStore(session_key).load())
        with CaptureQueriesContext(connection) as django_queries:
            self.assertIn("_auth_user_id", DjangoCachedDBSessionStore(session_key).load())

        print(
            f"SESSION11 query overhead: custom={len(custom_queries)}, "
            f"django_cached_db={len(django_queries)}"
        )
        self.assertGreaterEqual(len(custom_queries), len(django_queries))
        self.assertLessEqual(len(custom_queries), 2)
