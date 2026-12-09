"""Batch 06 direct-invitation eligibility and procurement notification checks."""

from django.test import TestCase
from unittest.mock import patch
from rest_framework.test import APIClient

from apps.accounts.models import Notification
from apps.core.testutils import make_customer, make_event, make_provider
from apps.invitations.models import Invitation
from apps.profiles.models import ProviderProfile, VerificationStatus


class Batch06InvitationTests(TestCase):
    def setUp(self):
        self.customer = make_customer("batch06-invitation-customer@example.com")
        self.provider = make_provider("batch06-invitation-provider@example.com")
        ProviderProfile.objects.filter(user=self.provider).update(
            verification_status=VerificationStatus.VERIFIED
        )
        self.event = make_event(self.customer)
        self.client = APIClient()
        self.client.force_authenticate(self.customer)
        self.url = f"/api/v1/events/{self.event.id}/invitations/"

    def test_direct_invitation_persists_recipient_notification(self):
        response = self.client.post(
            self.url,
            {"provider_id": str(self.provider.id)},
            format="json",
        )

        self.assertEqual(response.status_code, 201, response.content)
        invitation = Invitation.objects.get(id=response.data["id"])
        notification = Notification.objects.get(user=self.provider, event=self.event)
        self.assertEqual(notification.notification_type, "INVITATION")
        self.assertIn(self.event.name, notification.message)
        self.assertEqual(notification.action_url, f"/app/provider/invitations/{invitation.id}")

    def test_direct_invitation_rejects_verified_private_agency_without_notification(self):
        private_profile = ProviderProfile.objects.get(user=self.provider)
        private_profile.is_public = False
        private_profile.save(update_fields=["is_public"])

        response = self.client.post(
            self.url,
            {"provider_id": str(self.provider.id)},
            format="json",
        )

        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(Invitation.objects.exists())
        self.assertFalse(Notification.objects.exists())

    def test_direct_invitation_rejects_public_unverified_agency_without_notification(self):
        profile = ProviderProfile.objects.get(user=self.provider)
        profile.verification_status = VerificationStatus.PENDING
        profile.save(update_fields=["verification_status"])

        response = self.client.post(self.url, {"provider_id": str(self.provider.id)}, format="json")

        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(Invitation.objects.exists())
        self.assertFalse(Notification.objects.exists())

    def test_duplicate_pending_direct_invitation_returns_conflict(self):
        first = self.client.post(
            self.url,
            {"provider_id": str(self.provider.id)},
            format="json",
        )
        second = self.client.post(
            self.url,
            {"provider_id": str(self.provider.id)},
            format="json",
        )

        self.assertEqual(first.status_code, 201, first.content)
        self.assertEqual(second.status_code, 409, second.content)
        self.assertEqual(Invitation.objects.filter(event=self.event).count(), 1)
        self.assertEqual(
            Notification.objects.filter(user=self.provider, event=self.event).count(), 1
        )

    def test_intended_provider_can_retrieve_invitation_notification(self):
        response = self.client.post(
            self.url,
            {"provider_id": str(self.provider.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)

        provider_client = APIClient()
        provider_client.force_authenticate(self.provider)
        notifications = provider_client.get("/api/v1/auth/notifications/")

        self.assertEqual(notifications.status_code, 200, notifications.content)
        self.assertEqual(notifications.data["unread_count"], 1)
        self.assertEqual(len(notifications.data["results"]), 1)
        self.assertEqual(str(notifications.data["results"][0]["event"]), str(self.event.id))
        self.assertEqual(notifications.data["results"][0]["notification_type"], "INVITATION")

    def test_unrelated_provider_cannot_retrieve_another_users_notification(self):
        self.client.post(
            self.url,
            {"provider_id": str(self.provider.id)},
            format="json",
        )
        unrelated = make_provider("batch06-unrelated-provider@example.com")

        unrelated_client = APIClient()
        unrelated_client.force_authenticate(unrelated)
        notifications = unrelated_client.get("/api/v1/auth/notifications/")

        self.assertEqual(notifications.status_code, 200, notifications.content)
        self.assertEqual(notifications.data["unread_count"], 0)
        self.assertEqual(notifications.data["results"], [])

    def test_rejected_invitation_does_not_create_a_notification(self):
        profile = ProviderProfile.objects.get(user=self.provider)
        profile.is_public = False
        profile.save(update_fields=["is_public"])

        response = self.client.post(
            self.url,
            {"provider_id": str(self.provider.id)},
            format="json",
        )

        self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(Notification.objects.count(), 0)

    def test_invitation_and_notification_are_transactionally_atomic(self):
        with patch("apps.invitations.services.Notification.objects.create", side_effect=RuntimeError("synthetic notification failure")):
            with self.assertRaises(RuntimeError):
                self.client.post(self.url, {"provider_id": str(self.provider.id)}, format="json")

        self.assertFalse(Invitation.objects.exists())
        self.assertFalse(Notification.objects.exists())
