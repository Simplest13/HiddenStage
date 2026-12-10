from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone
from django.test import TestCase
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Notification
from apps.core.testutils import make_customer, make_provider
from apps.core.exceptions import Conflict
from apps.network.connection_services import (
    block_connection,
    customer_withdraw,
    manager_decide,
    request_connection,
    unblock_connection,
)
from apps.network.models import (
    Conversation,
    CustomerConnection,
    CustomerConnectionStatus,
    CustomerConnectionTransition,
    CustomerConnectionRestriction,
)
from apps.profiles.models import ProviderProfile, VerificationStatus


class CustomerConnectionLifecycleTests(TestCase):
    def setUp(self):
        self.customer = make_customer("lifecycle-customer@example.com")
        self.manager = make_provider("lifecycle-manager@example.com")
        ProviderProfile.objects.filter(user=self.manager).update(
            verification_status=VerificationStatus.VERIFIED
        )
        self.other_customer = make_customer("lifecycle-other@example.com")

    def enabled(self):
        return patch("apps.network.connection_services.feature_enabled", return_value=True)

    def test_request_is_pending_and_does_not_create_conversation(self):
        with self.enabled():
            connection, created = request_connection(
                customer=self.customer, manager_id=self.manager.id, notes="Please introduce your agency."
            )
        self.assertTrue(created)
        self.assertEqual(connection.status, CustomerConnectionStatus.PENDING)
        self.assertEqual(connection.request_sequence, 1)
        self.assertIsNotNone(connection.request_expires_at)
        self.assertFalse(Conversation.objects.exists())
        self.assertEqual(Notification.objects.filter(user=self.manager).count(), 1)
        self.assertEqual(CustomerConnectionTransition.objects.count(), 1)

    def test_duplicate_pending_request_is_idempotent(self):
        with self.enabled():
            first, created = request_connection(customer=self.customer, manager_id=self.manager.id)
            second, duplicate = request_connection(customer=self.customer, manager_id=self.manager.id)
        self.assertTrue(created)
        self.assertFalse(duplicate)
        self.assertEqual(first.id, second.id)
        self.assertEqual(Notification.objects.filter(user=self.manager).count(), 1)
        self.assertEqual(CustomerConnectionTransition.objects.count(), 1)

    def test_duplicate_pending_request_does_not_replace_note_or_expiry(self):
        with self.enabled():
            first, _ = request_connection(customer=self.customer, manager_id=self.manager.id, notes="original")
            original_expiry = first.request_expires_at
            second, created = request_connection(customer=self.customer, manager_id=self.manager.id, notes="replacement")
        self.assertFalse(created)
        self.assertEqual(second.notes, "original")
        self.assertEqual(second.request_expires_at, original_expiry)

    def test_missing_attempt_identifier_is_rejected(self):
        with self.enabled():
            connection, _ = request_connection(customer=self.customer, manager_id=self.manager.id)
            with self.assertRaises(ValidationError):
                manager_decide(manager=self.manager, connection_id=connection.id, accept=True)

    def test_introductory_context_blocks_obvious_contact_sharing_but_allows_event_details(self):
        with self.enabled():
            with self.assertRaises(ValidationError):
                request_connection(customer=self.customer, manager_id=self.manager.id, notes="Email me at client@example.com")
            with self.assertRaises(ValidationError):
                request_connection(customer=self.customer, manager_id=self.manager.id, notes="WhatsApp me at +91 98123 45678")
            connection, created = request_connection(
                customer=self.customer,
                manager_id=self.manager.id,
                notes="Plan a 4-hour corporate dinner for 50 guests on 2026-12-06; budget ₹50,000.",
            )
        self.assertTrue(created)
        self.assertEqual(connection.notes[:4], "Plan")

    def test_manager_acceptance_is_explicit_and_stale_attempt_is_rejected(self):
        with self.enabled():
            connection, _ = request_connection(customer=self.customer, manager_id=self.manager.id)
            old_attempt = connection.request_attempt_id
            customer_withdraw(customer=self.customer, connection_id=connection.id, expected_attempt_id=old_attempt)
            refreshed, _ = request_connection(customer=self.customer, manager_id=self.manager.id)
            with self.assertRaises(Conflict):
                manager_decide(manager=self.manager, connection_id=refreshed.id, accept=True, expected_attempt_id=old_attempt)
            accepted = manager_decide(
                manager=self.manager,
                connection_id=refreshed.id,
                accept=True,
                expected_attempt_id=refreshed.request_attempt_id,
            )
        self.assertEqual(accepted.status, CustomerConnectionStatus.ACCEPTED)
        self.assertEqual(accepted.request_sequence, 2)
        self.assertEqual(CustomerConnectionTransition.objects.count(), 4)

    def test_expired_request_cannot_be_accepted(self):
        with self.enabled():
            connection, _ = request_connection(customer=self.customer, manager_id=self.manager.id)
            CustomerConnection.objects.filter(pk=connection.pk).update(
                request_expires_at=timezone.now() - timedelta(seconds=1)
            )
            expired = manager_decide(
                manager=self.manager,
                connection_id=connection.id,
                accept=True,
                expected_attempt_id=connection.request_attempt_id,
            )
        connection.refresh_from_db()
        self.assertEqual(connection.status, CustomerConnectionStatus.EXPIRED)

    def test_block_disconnects_and_two_directional_restrictions_are_independent(self):
        with self.enabled():
            connection, _ = request_connection(customer=self.customer, manager_id=self.manager.id)
            manager_decide(manager=self.manager, connection_id=connection.id, accept=True, expected_attempt_id=connection.request_attempt_id)
            block_connection(actor=self.customer, connection_id=connection.id)
            with self.assertRaises(PermissionDenied):
                request_connection(customer=self.customer, manager_id=self.manager.id)
            block_connection(actor=self.manager, connection_id=connection.id)
            self.assertEqual(CustomerConnectionRestriction.objects.filter(connection=connection, status="ACTIVE").count(), 2)
            unblock_connection(actor=self.customer, connection_id=connection.id)
            self.assertEqual(CustomerConnectionRestriction.objects.filter(connection=connection, status="ACTIVE").count(), 1)
        connection.refresh_from_db()
        self.assertEqual(connection.status, CustomerConnectionStatus.DISCONNECTED)

    def test_cross_account_cannot_manage_connection(self):
        with self.enabled():
            connection, _ = request_connection(customer=self.customer, manager_id=self.manager.id)
            with self.assertRaises(PermissionDenied):
                manager_decide(
                    manager=self.other_customer,
                    connection_id=connection.id,
                    accept=True,
                    expected_attempt_id=connection.request_attempt_id,
                )
