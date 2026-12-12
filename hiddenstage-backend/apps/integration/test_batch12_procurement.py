"""Batch 12 persisted API integration and populated procurement baselines."""

from datetime import date, timedelta
import re
from time import perf_counter

from django.core import mail
from django.db import connection
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.commitments.models import Commitment
from apps.core.release import feature_enabled
from apps.core.testutils import PASSWORD, make_provider
from apps.invitations.models import Invitation, InvitationStatus
from apps.profiles.models import ProviderKind, ProviderProfile, VerificationStatus


PROFILE = "/api/v1/me/customer-profile/"
EVENTS = "/api/v1/events/"


def corporate_profile_payload(name: str) -> dict:
    return {
        "pin_code": "560001",
        "locality": "MG Road",
        "city": "Bengaluru",
        "state": "Karnataka",
        "organization": {
            "name": name,
            "description": "Synthetic corporate procurement organization",
            "industry": "Technology and IT",
            "company_size": "51-200",
            "website": f"https://{name.lower().replace(' ', '-')}.example.com",
            "pin_code": "560001",
            "locality": "MG Road",
            "city": "Bengaluru",
            "state": "Karnataka",
        },
        "representative": {
            "designation": "Procurement Lead",
            "department": "Operations",
        },
    }


@override_settings(
    EMAIL_VERIFICATION_REQUIRED=True,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    FRONTEND_BASE_URL="http://localhost:5200",
)
class Batch12ProcurementIntegrationTests(TestCase):
    """The primary customer-to-commitment journey through persisted API state."""

    def setUp(self):
        cache.clear()
        registration = APIClient().post(
            "/api/v1/auth/register/",
            {
                "email": "batch12-customer@example.com",
                "username": "batch12_customer",
                "password": PASSWORD,
                "full_name": "Batch 12 Corporate Buyer",
                "phone": "9812345678",
                "role": "CUSTOMER",
                "accept_terms": True,
            },
            format="json",
        )
        self.assertEqual(registration.status_code, 201, registration.content)
        self.assertEqual(len(mail.outbox), 1)
        token = re.search(r"token=([^\s&]+)", mail.outbox[0].body).group(1)
        verification = APIClient().post(
            "/api/v1/auth/email/verify/", {"token": token}, format="json"
        )
        self.assertEqual(verification.status_code, 200, verification.content)
        self.customer = User.objects.get(email="batch12-customer@example.com")
        self.manager = make_provider("batch12-manager@example.com", categories=("photography",))
        self.agency = make_provider("batch12-agency@example.com", categories=("photography",))
        ProviderProfile.objects.filter(user__in=[self.manager, self.agency]).update(
            kind=ProviderKind.MANAGER,
            verification_status=VerificationStatus.VERIFIED,
        )
        self.customer_client = APIClient()
        self.customer_client.force_authenticate(self.customer)
        self.manager_client = APIClient()
        self.manager_client.force_authenticate(self.manager)
        self.agency_client = APIClient()
        self.agency_client.force_authenticate(self.agency)

    def complete_corporate_profile(self):
        response = self.customer_client.put(
            PROFILE,
            corporate_profile_payload("Batch 12 Corporate Organization"),
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.data["completion_state"]["corporate_complete"])

    def create_and_submit_event(self):
        response = self.customer_client.post(
            EVENTS,
            {
                "name": "Batch 12 Executive Summit",
                "event_type": "Conference",
                "event_category": "CONFERENCE",
                "description": "Synthetic procurement integration event.",
                "event_date": str(date.today() + timedelta(days=30)),
                "start_time": "09:00",
                "end_time": "17:00",
                "guest_count": 120,
                "pin_code": "560001",
                "locality": "MG Road",
                "city": "Bengaluru",
                "state": "Karnataka",
                "status": "DRAFT",
                "requirements": [
                    {"category": "photography", "title": "Conference photography"},
                    {"category": "photography", "title": "Same-day editing"},
                ],
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        event_id = response.data["id"]
        submit = self.customer_client.post(f"{EVENTS}{event_id}/submit/")
        self.assertEqual(submit.status_code, 200, submit.content)
        self.assertEqual(submit.data["status"], "SUBMITTED")
        return event_id, submit.data

    def invite(self, event_id, provider, requirement_id):
        payload = {"provider_id": str(provider.id)}
        if requirement_id is not None:
            payload["requirement_id"] = str(requirement_id)
        response = self.customer_client.post(
            f"{EVENTS}{event_id}/invitations/",
            payload,
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.data

    def create_and_submit_quotation(self, client, event_id, requirement_ids):
        quotation = client.post(
            "/api/v1/provider/quotations/",
            {"event": str(event_id)},
            format="json",
        )
        self.assertEqual(quotation.status_code, 201, quotation.content)
        quotation_id = quotation.data["id"]
        revision = client.post(
            f"/api/v1/provider/quotations/{quotation_id}/revisions/",
            {},
            format="json",
        )
        self.assertEqual(revision.status_code, 201, revision.content)
        revision_id = revision.data["id"]
        draft = client.patch(
            f"/api/v1/provider/quotations/{quotation_id}/revisions/{revision_id}/",
            {
                "valid_until": str(date.today() + timedelta(days=14)),
                "notes": "Synthetic itemized procurement quotation",
                "items": [
                    {
                        "requirement_id": str(requirement_ids[0]),
                        "title": "Conference photography",
                        "amount_paise": 1_000_000,
                    },
                    {
                        "requirement_id": str(requirement_ids[1]),
                        "kind": "PACKAGE",
                        "package_key": "same-day-package",
                        "title": "Same-day editing package",
                        "amount_paise": 500_000,
                    },
                ],
            },
            format="json",
        )
        self.assertEqual(draft.status_code, 200, draft.content)
        submitted = client.post(
            f"/api/v1/provider/quotations/{quotation_id}/revisions/{revision_id}/submit/"
        )
        self.assertEqual(submitted.status_code, 200, submitted.content)
        return quotation_id, revision_id

    def test_complete_corporate_to_commitment_journey_via_persisted_api_records(self):
        self.complete_corporate_profile()
        event_id, event_data = self.create_and_submit_event()
        requirement_ids = [item["id"] for item in event_data["requirements"]]

        discovery = self.customer_client.get(
            f"/api/v1/providers/?event={event_id}&city=Bengaluru&state=Karnataka"
        )
        self.assertEqual(discovery.status_code, 200, discovery.content)
        discovered_ids = {str(row["user_id"]) for row in discovery.data}
        self.assertIn(str(self.manager.id), discovered_ids)
        self.assertIn(str(self.agency.id), discovered_ids)

        independent = self.customer_client.get(
            "/api/v1/providers/?city=Bengaluru&state=Karnataka&category=photography"
        )
        self.assertEqual(independent.status_code, 200, independent.content)
        self.assertGreaterEqual(len(independent.data), 2)

        invitation = self.invite(event_id, self.manager, None)
        pending = self.invite(event_id, self.agency, requirement_ids[1])
        self.assertEqual(pending["status"], InvitationStatus.PENDING)

        accepted = self.manager_client.post(
            f"/api/v1/provider/invitations/{invitation['id']}/accept/"
        )
        self.assertEqual(accepted.status_code, 200, accepted.content)
        self.assertEqual(accepted.data["status"], InvitationStatus.ACCEPTED)

        inbox = self.manager_client.get("/api/v1/provider/invitations/")
        self.assertEqual(inbox.status_code, 200, inbox.content)
        self.assertIn(str(invitation["id"]), {str(row["id"]) for row in inbox.data})

        workspace = self.manager_client.get(f"/api/v1/manager/events/{event_id}/workspace/")
        self.assertEqual(workspace.status_code, 200, workspace.content)
        self.assertEqual(str(workspace.data[0]["event_detail"]["id"]), str(event_id))

        quotation_id, revision_id = self.create_and_submit_quotation(
            self.manager_client, event_id, requirement_ids
        )
        comparison = self.customer_client.get(f"{EVENTS}{event_id}/quotations/")
        self.assertEqual(comparison.status_code, 200, comparison.content)
        self.assertIn(str(quotation_id), {str(row["id"]) for row in comparison.data})

        acceptance = self.customer_client.post(
            f"/api/v1/quotations/{quotation_id}/acceptance/",
            {
                "revision_id": str(revision_id),
                "package_keys": ["same-day-package"],
                "requirement_ids": [str(requirement_ids[0])],
            },
            format="json",
        )
        self.assertEqual(acceptance.status_code, 201, acceptance.content)
        commitment_id = acceptance.data["id"]
        self.assertTrue(Commitment.objects.filter(id=commitment_id, event_id=event_id).exists())

        detail = self.customer_client.get(f"/api/v1/commitments/{commitment_id}/")
        self.assertEqual(detail.status_code, 200, detail.content)
        self.assertEqual(str(detail.data["event"]), str(event_id))
        self.assertEqual(len(detail.data["lines"]), 2)

        administrator = User.objects.create_superuser(
            email="batch12-admin@example.com",
            password=PASSWORD,
            full_name="Batch 12 Administrator",
        )
        admin_client = APIClient()
        admin_client.force_authenticate(administrator)
        overview = admin_client.get("/api/v1/admin/overview/")
        self.assertEqual(overview.status_code, 200, overview.content)
        self.assertGreaterEqual(overview.data["metrics"]["commitments"]["total"], 1)

        persisted = Commitment.objects.get(id=commitment_id)
        self.assertEqual(persisted.total_paise, 1_500_000)
        self.assertEqual(persisted.lines.count(), 2)
        self.assertEqual(Invitation.objects.filter(event_id=event_id).count(), 2)

    def test_independently_discovered_agency_can_progress_to_commitment(self):
        self.complete_corporate_profile()
        event_id, event_data = self.create_and_submit_event()
        requirement_ids = [item["id"] for item in event_data["requirements"]]

        discovery = self.customer_client.get(
            "/api/v1/providers/?city=Bengaluru&state=Karnataka&category=photography"
        )
        self.assertEqual(discovery.status_code, 200, discovery.content)
        self.assertIn(str(self.agency.id), {str(row["user_id"]) for row in discovery.data})

        invitation = self.invite(event_id, self.agency, None)
        accepted = self.agency_client.post(
            f"/api/v1/provider/invitations/{invitation['id']}/accept/"
        )
        self.assertEqual(accepted.status_code, 200, accepted.content)
        quotation_id, revision_id = self.create_and_submit_quotation(
            self.agency_client, event_id, requirement_ids
        )
        comparison = self.customer_client.get(f"{EVENTS}{event_id}/quotations/")
        self.assertEqual(comparison.status_code, 200, comparison.content)
        self.assertIn(str(quotation_id), {str(row["id"]) for row in comparison.data})

        accepted_commitment = self.customer_client.post(
            f"/api/v1/quotations/{quotation_id}/acceptance/",
            {
                "revision_id": str(revision_id),
                "package_keys": ["same-day-package"],
                "requirement_ids": [str(requirement_ids[0])],
            },
            format="json",
        )
        self.assertEqual(accepted_commitment.status_code, 201, accepted_commitment.content)
        self.assertTrue(Commitment.objects.filter(id=accepted_commitment.data["id"]).exists())
        self.assertFalse(feature_enabled("restricted_messaging"))
        self.assertFalse(feature_enabled("secure_customer_manager_connections"))


class Batch12PopulatedCommercialPerformanceTests(TestCase):
    """Performance evidence must use populated responses and persisted identifiers."""

    def setUp(self):
        cache.clear()
        from apps.core.testutils import make_customer, make_event, submitted_quotation

        self.customer = make_customer("batch12-populated-customer@example.com")
        self.other_customer = make_customer("batch12-second-customer@example.com")
        self.provider = make_provider("batch12-populated-provider@example.com")
        self.other_provider = make_provider("batch12-second-provider@example.com")
        self.customer_client = APIClient()
        self.customer_client.force_authenticate(self.customer)
        self.provider_client = APIClient()
        self.provider_client.force_authenticate(self.provider)
        self.events = [make_event(self.customer, submit=True, name=f"Batch 12 Event {index}") for index in range(3)]
        self.opportunity_event = make_event(
            self.customer,
            submit=True,
            name="Batch 12 Unquoted Opportunity",
        )
        for event in self.events:
            Invitation.objects.create(
                event=event,
                provider=self.provider,
                status=InvitationStatus.ACCEPTED,
                expires_at="2027-01-01T00:00:00Z",
                responded_at="2026-12-01T00:00:00Z",
                created_by=self.customer,
            )
            quotation = submitted_quotation(self.provider, event)
            if event == self.events[1]:
                from apps.quotations.services import (
                    create_draft_revision,
                    submit_revision,
                    update_draft_revision,
                )

                second_revision = create_draft_revision(
                    quotation_id=quotation.id,
                    actor=self.provider,
                )
                update_draft_revision(
                    revision_id=second_revision.id,
                    actor=self.provider,
                    valid_until=date(2027, 1, 31),
                    items=[
                        {
                            "requirement_id": event.requirements.first().id,
                            "title": "Revised conference coverage",
                            "amount_paise": 1_600_000,
                        }
                    ],
                )
                submit_revision(revision_id=second_revision.id, actor=self.provider)
                self.assertEqual(quotation.revisions.count(), 2)
            if event == self.events[0]:
                revision = quotation.revisions.get()
                acceptance = self.customer_client.post(
                    f"/api/v1/quotations/{quotation.id}/acceptance/",
                    {
                        "revision_id": str(revision.id),
                        "requirement_ids": [str(event.requirements.first().id)],
                    },
                    format="json",
                )
                self.assertEqual(acceptance.status_code, 201, acceptance.content)
                self.commitment = Commitment.objects.get(id=acceptance.data["id"])
    def measured(self, name, client, path, expected_ids):
        started = perf_counter()
        with CaptureQueriesContext(connection) as queries:
            response = client.get(path)
        duration = perf_counter() - started
        self.assertEqual(response.status_code, 200, f"{name}: {response.content}")
        self.assertTrue(response.data, f"{name} returned an empty response")
        body = response.data.get("results", response.data) if isinstance(response.data, dict) else response.data
        encoded = str(body)
        for expected_id in expected_ids:
            self.assertIn(str(expected_id), encoded, f"{name} omitted persisted id {expected_id}")
        print(
            f"B12 populated {name}: records={len(body)} queries={len(queries)} "
            f"bytes={len(response.content)} duration_ms={duration * 1000:.2f}"
        )
        self.assertLess(len(queries), 150)

    def test_populated_commercial_reads_return_expected_persisted_records(self):
        self.measured("manager_opportunities", self.provider_client, "/api/v1/provider/opportunities/", [self.opportunity_event.id])
        self.measured("invitation_inbox", self.provider_client, "/api/v1/provider/invitations/", [self.events[0].id])
        self.measured("quotation_comparison", self.customer_client, "/api/v1/customer/quotations/", [self.events[0].id])
        self.measured("commitment_list", self.customer_client, "/api/v1/commitments/", [self.commitment.id])
        self.measured("commitment_detail", self.customer_client, f"/api/v1/commitments/{self.commitment.id}/", [self.commitment.id])
        admin = User.objects.create_superuser(
            email="batch12-populated-admin@example.com",
            password=PASSWORD,
            full_name="Batch 12 Populated Admin",
        )
        admin_client = APIClient()
        admin_client.force_authenticate(admin)
        self.measured("administration_overview", admin_client, "/api/v1/admin/overview/", [])
        overview = admin_client.get("/api/v1/admin/overview/")
        self.assertEqual(overview.status_code, 200, overview.content)
        self.assertGreaterEqual(overview.data["metrics"]["corporate_customers"]["accounts"], 2)
