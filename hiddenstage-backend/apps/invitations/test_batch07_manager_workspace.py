"""Batch 07 manager workspace authorization and scope checks."""

from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.core.testutils import make_customer, make_event, make_provider
from apps.events.models import EventStatus
from apps.events.models import ServiceRequirement
from apps.invitations.models import Invitation, InvitationStatus
from apps.profiles.models import ProviderKind, ProviderProfile, VerificationStatus


class Batch07ManagerWorkspaceTests(TestCase):
    def setUp(self):
        self.customer = make_customer("batch07-workspace-customer@example.com")
        self.manager = make_provider("batch07-workspace-manager@example.com")
        self.other_manager = make_provider("batch07-workspace-other@example.com")
        ProviderProfile.objects.filter(user__in=[self.manager, self.other_manager]).update(
            kind=ProviderKind.MANAGER, verification_status=VerificationStatus.VERIFIED
        )
        self.event = make_event(self.customer)
        self.invitation = Invitation.objects.create(
            event=self.event,
            provider=self.manager,
            created_by=self.customer,
            expires_at="2027-01-01T00:00:00Z",
        )

    def test_manager_receives_only_invitation_scoped_event_details(self):
        client = APIClient()
        client.force_authenticate(self.manager)

        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(str(response.data[0]["event_detail"]["id"]), str(self.event.id))
        self.assertIn("requirements", response.data[0]["event_detail"])
        self.assertNotIn("customer", response.data[0]["event_detail"])
        self.assertNotIn("venue_address", response.data[0]["event_detail"])
        self.assertNotIn("pin_code", response.data[0]["event_detail"])
        self.assertEqual(
            [item["id"] for item in response.data[0]["event_detail"]["requirements"]],
            [self.event.requirements.first().id],
        )

    def test_unrelated_manager_cannot_retrieve_another_managers_workspace(self):
        client = APIClient()
        client.force_authenticate(self.other_manager)

        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data, [])

    def test_customer_and_associated_provider_are_denied_manager_workspace(self):
        customer_client = APIClient()
        customer_client.force_authenticate(self.customer)
        customer_response = customer_client.get(
            f"/api/v1/manager/events/{self.event.id}/workspace/"
        )
        self.assertEqual(customer_response.status_code, 403)

        associated = make_provider("batch07-workspace-associated@example.com")
        ProviderProfile.objects.filter(user=associated).update(
            kind=ProviderKind.ASSOCIATED_SERVICE_PROVIDER
        )
        provider_client = APIClient()
        provider_client.force_authenticate(associated)
        provider_response = provider_client.get(
            f"/api/v1/manager/events/{self.event.id}/workspace/"
        )
        self.assertEqual(provider_response.status_code, 403)

    def test_workspace_preserves_invitation_scope_and_status(self):
        self.invitation.status = "ACCEPTED"
        self.invitation.save(update_fields=["status"])
        client = APIClient()
        client.force_authenticate(self.manager)

        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]["status"], "ACCEPTED")
        self.assertEqual(response.data[0]["requirement"], None)

    def test_declined_invitation_is_minimal_historical_record(self):
        self.invitation.status = InvitationStatus.DECLINED
        self.invitation.responded_at = timezone.now()
        self.invitation.save(update_fields=["status", "responded_at"])

        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)
        self.assertTrue(response.data[0]["historical"])
        self.assertEqual(response.data[0]["event_detail"], {
            "id": self.event.id,
            "name": self.event.name,
            "status": self.event.status,
        })

    def test_ineligible_manager_keeps_only_historical_record(self):
        ProviderProfile.objects.filter(user=self.manager).update(
            verification_status=VerificationStatus.REJECTED
        )
        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data[0]["historical"])
        self.assertNotIn("requirements", response.data[0]["event_detail"])

    def test_expired_pending_invitation_is_historical_only(self):
        self.invitation.expires_at = timezone.now() - timedelta(days=1)
        self.invitation.save(update_fields=["expires_at"])

        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data[0]["historical"])
        self.assertEqual(response.data[0]["status"], InvitationStatus.EXPIRED)

    def test_closed_event_does_not_keep_active_workspace(self):
        self.invitation.status = InvitationStatus.ACCEPTED
        self.invitation.save(update_fields=["status"])
        self.event.status = EventStatus.CLOSED
        self.event.save(update_fields=["status"])

        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data[0]["historical"])
        self.assertNotIn("requirements", response.data[0]["event_detail"])

    def test_manager_inbox_uses_the_same_scoped_privacy_contract(self):
        self.event.description = "Call customer at +91 98123 45678 or client@example.com"
        self.event.save(update_fields=["description"])

        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.get("/api/v1/provider/invitations/")

        self.assertEqual(response.status_code, 200, response.content)
        row = response.data[0]
        self.assertEqual(row["id"], str(self.invitation.id))
        self.assertNotIn("pin_code", row["event_detail"])
        self.assertNotIn("customer", row["event_detail"])
        self.assertNotIn("venue_address", row["event_detail"])
        self.assertNotIn("+91 98123 45678", row["event_detail"]["description"])
        self.assertNotIn("client@example.com", row["event_detail"]["description"])

    def test_multiple_invitation_scopes_are_returned_as_distinct_records(self):
        first_requirement = self.event.requirements.first()
        second_requirement = ServiceRequirement.objects.create(
            event=self.event,
            category=first_requirement.category,
            title="Second independently scoped service",
            position=1,
        )
        self.invitation.requirement = first_requirement
        self.invitation.status = InvitationStatus.ACCEPTED
        self.invitation.save(update_fields=["requirement", "status"])
        second = Invitation.objects.create(
            event=self.event,
            provider=self.manager,
            requirement=second_requirement,
            created_by=self.customer,
            expires_at="2027-01-01T00:00:00Z",
        )

        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")

        self.assertEqual(response.status_code, 200, response.content)
        rows = {row["id"]: row for row in response.data}
        self.assertEqual(set(rows), {str(self.invitation.id), str(second.id)})
        self.assertEqual(
            [str(item["id"]) for item in rows[str(self.invitation.id)]["event_detail"]["requirements"]],
            [str(first_requirement.id)],
        )
        self.assertEqual(
            [str(item["id"]) for item in rows[str(second.id)]["event_detail"]["requirements"]],
            [str(second_requirement.id)],
        )
