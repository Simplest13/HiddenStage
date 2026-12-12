"""Quotation rules: invitation gate, totals, supersede and immutability."""

from datetime import timedelta

from django.db import DatabaseError, connection, transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import Notification
from apps.commitments.models import Commitment
from apps.core.testutils import (
    invite_and_accept,
    make_customer,
    make_event,
    make_provider,
    submitted_quotation,
)
from apps.events.models import ServiceRequirement
from apps.profiles.models import ProviderProfile, VerificationStatus
from apps.quotations.models import QuotationRevision, RevisionStatus
from apps.quotations.services import (
    create_draft_revision,
    create_quotation,
    update_draft_revision,
)

QUOTATIONS = "/api/v1/provider/quotations/"


class QuotationPermissionTests(TestCase):
    def setUp(self):
        self.customer = make_customer("buyer@example.com")
        self.provider = make_provider("shooter@example.com")
        ProviderProfile.objects.filter(user=self.provider).update(
            verification_status=VerificationStatus.VERIFIED
        )
        self.event = make_event(self.customer)
        self.client = APIClient()
        self.client.force_authenticate(self.provider)

    def test_matched_provider_can_quote_without_an_invitation(self):
        response = self.client.post(QUOTATIONS, {"event": str(self.event.id)}, format="json")
        self.assertEqual(response.status_code, 201, response.content)

    def test_unmatched_provider_cannot_quote_without_an_invitation(self):
        outsider = make_provider("chef@example.com", categories=("food-and-drink",))
        client = APIClient()
        client.force_authenticate(outsider)
        response = client.post(QUOTATIONS, {"event": str(self.event.id)}, format="json")
        self.assertEqual(response.status_code, 403, response.content)

    def test_customer_cannot_use_provider_quotation_endpoints(self):
        invite_and_accept(self.event, self.provider)
        client = APIClient()
        client.force_authenticate(self.customer)
        response = client.post(QUOTATIONS, {"event": str(self.event.id)}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_provider_cannot_quote_another_providers_quotation(self):
        invite_and_accept(self.event, self.provider)
        quotation = create_quotation(provider_user=self.provider, event=self.event)
        rival = make_provider("rival@example.com")
        client = APIClient()
        client.force_authenticate(rival)
        self.assertEqual(client.get(f"{QUOTATIONS}{quotation.id}/").status_code, 403)

    def test_foreign_customer_cannot_list_event_quotations(self):
        invite_and_accept(self.event, self.provider)
        submitted_quotation(self.provider, self.event)
        intruder = make_customer("nosy@example.com")
        client = APIClient()
        client.force_authenticate(intruder)
        response = client.get(f"/api/v1/events/{self.event.id}/quotations/")
        self.assertEqual(response.status_code, 403)


class QuotationLifecycleTests(TestCase):
    def setUp(self):
        self.customer = make_customer("buyer2@example.com")
        self.provider = make_provider("studio@example.com", categories=("photography", "videography"))
        self.event = make_event(self.customer)
        invite_and_accept(self.event, self.provider)
        self.client = APIClient()
        self.client.force_authenticate(self.provider)
        self.requirement = self.event.requirements.first()

    def _create_revision(self):
        quotation = self.client.post(
            QUOTATIONS, {"event": str(self.event.id)}, format="json"
        )
        self.assertEqual(quotation.status_code, 201, quotation.content)
        revision = self.client.post(
            f"{QUOTATIONS}{quotation.data['id']}/revisions/", {}, format="json"
        )
        self.assertEqual(revision.status_code, 201, revision.content)
        return quotation.data["id"], revision.data["id"]

    def _draft(self, quotation_id, revision_id, items, valid_until=None):
        return self.client.patch(
            f"{QUOTATIONS}{quotation_id}/revisions/{revision_id}/",
            {
                "valid_until": valid_until or str(timezone.localdate() + timedelta(days=5)),
                "notes": "Includes two photographers.",
                "items": items,
            },
            format="json",
        )

    def test_full_flow_computes_total_from_items(self):
        quotation_id, revision_id = self._create_revision()
        draft = self._draft(
            quotation_id,
            revision_id,
            [
                {"requirement_id": str(self.requirement.id), "title": "Coverage", "amount_paise": 1_200_000},
                {"requirement_id": str(self.requirement.id), "title": "Duplicate", "amount_paise": 1},
            ],
        )
        self.assertEqual(draft.status_code, 400, draft.content)
        self.assertIn("items", draft.content.decode())

        ok = self._draft(
            quotation_id,
            revision_id,
            [
                {
                    "requirement_id": self.requirement.id,
                    "title": "Coverage",
                    "amount_paise": 1_200_000,
                }
            ],
        )
        self.assertEqual(ok.status_code, 200, ok.content)

        submit = self.client.post(
            f"{QUOTATIONS}{quotation_id}/revisions/{revision_id}/submit/", {}, format="json"
        )
        self.assertEqual(submit.status_code, 200, submit.content)
        self.assertEqual(submit.data["status"], RevisionStatus.SUBMITTED)
        self.assertEqual(submit.data["total_paise"], 1_200_000)

    def test_draft_edit_prefill_and_total_persist_after_refresh(self):
        quotation_id, revision_id = self._create_revision()
        draft = self._draft(
            quotation_id,
            revision_id,
            [
                {
                    "requirement_id": self.requirement.id,
                    "kind": "LINE",
                    "title": "Coverage",
                    "description": "Six hours",
                    "amount_paise": 750_000,
                }
            ],
        )
        self.assertEqual(draft.status_code, 200, draft.content)
        self.assertEqual(draft.data["total_paise"], 750_000)

        refresh = self.client.get(
            f"{QUOTATIONS}{quotation_id}/revisions/{revision_id}/"
        )
        self.assertEqual(refresh.status_code, 200, refresh.content)
        self.assertEqual(refresh.data["total_paise"], 750_000)
        self.assertEqual(len(refresh.data["items"]), 1)
        self.assertEqual(refresh.data["items"][0]["title"], "Coverage")
        self.assertEqual(refresh.data["items"][0]["description"], "Six hours")
        self.assertEqual(refresh.data["items"][0]["amount_paise"], 750_000)

        edit = self._draft(
            quotation_id,
            revision_id,
            [
                {
                    "requirement_id": self.requirement.id,
                    "kind": "PACKAGE",
                    "package_key": "premium-wedding",
                    "title": "Premium Coverage",
                    "description": "Eight hours",
                    "amount_paise": 950_000,
                }
            ],
        )
        self.assertEqual(edit.status_code, 200, edit.content)
        self.assertEqual(edit.data["total_paise"], 950_000)

    def test_multiple_service_lines_are_summed_once(self):
        second_requirement = ServiceRequirement.objects.create(
            event=self.event,
            category=self.requirement.category,
            title="Additional photography",
            status="OPEN",
            position=1,
        )
        invite_and_accept(self.event, self.provider, requirement=second_requirement)
        quotation_id, revision_id = self._create_revision()
        draft = self._draft(
            quotation_id,
            revision_id,
            [
                {
                    "requirement_id": self.requirement.id,
                    "title": "Primary coverage",
                    "amount_paise": 600_000,
                },
                {
                    "requirement_id": str(second_requirement.id),
                    "title": "Album and edits",
                    "amount_paise": 400_000,
                },
            ],
        )
        self.assertEqual(draft.status_code, 200, draft.content)
        self.assertEqual(draft.data["total_paise"], 1_000_000)

        submit = self.client.post(
            f"{QUOTATIONS}{quotation_id}/revisions/{revision_id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submit.status_code, 200, submit.content)
        self.assertEqual(submit.data["total_paise"], 1_000_000)

    def test_package_items_require_a_package_key(self):
        quotation_id, revision_id = self._create_revision()
        response = self._draft(
            quotation_id,
            revision_id,
            [
                {
                    "requirement_id": str(self.requirement.id),
                    "kind": "PACKAGE",
                    "title": "Bundle",
                    "amount_paise": 900_000,
                }
            ],
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("package_key", response.content.decode())

    def test_submitted_revision_cannot_be_edited_through_the_api(self):
        quotation = submitted_quotation(self.provider, self.event)
        revision = quotation.revisions.get()
        response = self.client.patch(
            f"{QUOTATIONS}{quotation.id}/revisions/{revision.id}/",
            {"notes": "Changed after submission"},
            format="json",
        )
        self.assertEqual(response.status_code, 409, response.content)
        revision.refresh_from_db()
        self.assertEqual(revision.notes, "")

    def test_database_trigger_blocks_raw_updates(self):
        if connection.vendor != "postgresql":
            self.skipTest("Database immutability trigger is PostgreSQL-only")
        quotation = submitted_quotation(self.provider, self.event)
        revision = quotation.revisions.get()
        with self.assertRaises(DatabaseError):
            with transaction.atomic():
                QuotationRevision.objects.filter(pk=revision.id).update(notes="tampered")
        revision.refresh_from_db()
        self.assertEqual(revision.notes, "")
        self.assertEqual(revision.total_paise, 1_500_000)

    def test_second_revision_supersedes_the_first(self):
        quotation = submitted_quotation(self.provider, self.event)
        first = quotation.revisions.get()
        new_revision = self.client.post(
            f"{QUOTATIONS}{quotation.id}/revisions/", {}, format="json"
        )
        self.assertEqual(new_revision.status_code, 201, new_revision.content)
        draft = self._draft(
            quotation.id,
            new_revision.data["id"],
            [
                {
                    "requirement_id": str(self.requirement.id),
                    "title": "Coverage with album",
                    "amount_paise": 1_900_000,
                }
            ],
        )
        self.assertEqual(draft.status_code, 200, draft.content)
        submit = self.client.post(
            f"{QUOTATIONS}{quotation.id}/revisions/{new_revision.data['id']}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submit.status_code, 200, submit.content)

        first.refresh_from_db()
        self.assertEqual(first.status, RevisionStatus.SUPERSEDED)
        self.assertEqual(first.total_paise, 1_500_000)  # quoted history preserved
        quotation.refresh_from_db()
        self.assertEqual(str(quotation.current_revision_id), new_revision.data["id"])

    def test_customer_comparison_sees_all_quotations(self):
        submitted_quotation(self.provider, self.event)
        second = make_provider("second@example.com", categories=("photography",))
        invite_and_accept(self.event, second)
        submitted_quotation(second, self.event)

        client = APIClient()
        client.force_authenticate(self.customer)
        response = client.get(f"/api/v1/events/{self.event.id}/quotations/")
        self.assertEqual(response.status_code, 200, response.content)
        rows = response.data["results"] if isinstance(response.data, dict) else response.data
        self.assertEqual(len(rows), 2)

    def test_customer_quotations_overview_sees_all_quotations(self):
        submitted_quotation(self.provider, self.event)
        client = APIClient()
        client.force_authenticate(self.customer)
        response = client.get("/api/v1/customer/quotations/")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["event_name"], self.event.name)

    def test_customer_does_not_receive_draft_revisions(self):
        quotation = submitted_quotation(self.provider, self.event)
        revision = create_draft_revision(quotation_id=quotation.id, actor=self.provider)
        update_draft_revision(
            revision_id=revision.id,
            actor=self.provider,
            valid_until=timezone.localdate() + timedelta(days=7),
            notes="Customer-visible private draft",
            items=[
                {
                    "requirement_id": self.requirement.id,
                    "title": "Private draft line",
                    "amount_paise": 123_000,
                }
            ],
        )

        client = APIClient()
        client.force_authenticate(self.customer)
        response = client.get(f"/api/v1/events/{self.event.id}/quotations/")
        self.assertEqual(response.status_code, 200, response.content)
        rows = response.data["results"] if isinstance(response.data, dict) else response.data
        self.assertEqual(len(rows), 1)
        revision_rows = rows[0]["revisions"]
        self.assertTrue(revision_rows)
        self.assertEqual({item["status"] for item in revision_rows}, {RevisionStatus.SUBMITTED})
        self.assertNotIn("Private draft line", str(revision_rows))

        intruder = make_customer("other-batch09-customer@example.com")
        intruder_client = APIClient()
        intruder_client.force_authenticate(intruder)
        intruder_response = intruder_client.get(
            f"/api/v1/events/{self.event.id}/quotations/"
        )
        self.assertIn(intruder_response.status_code, (401, 403, 404))

    def test_successful_submission_persists_authorized_customer_notification_once_per_revision(self):
        quotation = submitted_quotation(self.provider, self.event)
        revision = quotation.revisions.get(status=RevisionStatus.SUBMITTED)

        notifications = Notification.objects.filter(
            user=self.customer,
            event=self.event,
            notification_type="QUOTATION",
        )
        self.assertEqual(notifications.count(), 1)
        notification = notifications.get()
        self.assertIn(str(quotation.id), notification.action_url)
        self.assertIn(str(revision.id), notification.action_url)
        self.assertNotIn("123456", notification.message)
        self.assertEqual(Commitment.objects.filter(event=self.event).count(), 0)

        repeat = self.client.post(
            f"{QUOTATIONS}{quotation.id}/revisions/{revision.id}/submit/",
            {},
            format="json",
        )
        self.assertIn(repeat.status_code, (400, 409))
        self.assertEqual(notifications.count(), 1)

        notification.delete()
        quotation = submitted_quotation(
            self.provider,
            self.event,
            lines=[
                {
                    "requirement_id": self.requirement.id,
                    "title": "New submitted revision",
                    "amount_paise": 1_600_000,
                }
            ],
        )
        self.assertEqual(
            Notification.objects.filter(
                user=self.customer,
                event=self.event,
                notification_type="QUOTATION",
            ).count(),
            1,
        )

    def test_failed_submission_creates_no_notification_or_commitment(self):
        quotation = create_quotation(provider_user=self.provider, event=self.event)
        revision = create_draft_revision(
            quotation_id=quotation.id,
            actor=self.provider,
        )

        response = self.client.post(
            f"{QUOTATIONS}{quotation.id}/revisions/{revision.id}/submit/",
            {},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            Notification.objects.filter(
                user=self.customer,
                event=self.event,
                notification_type="QUOTATION",
            ).count(),
            0,
        )
        self.assertEqual(Commitment.objects.filter(event=self.event).count(), 0)

@override_settings(EMAIL_VERIFICATION_REQUIRED=False)
class QuotationVerificationSwitchTests(TestCase):
    def _quote(self, provider, event):
        client = APIClient()
        client.force_authenticate(provider)
        return client.post(QUOTATIONS, {"event": str(event.id)}, format="json")

    def test_an_unverified_provider_may_quote_when_verification_is_disabled(self):
        customer = make_customer("quote-off@example.com")
        provider = make_provider("quote-off-provider@example.com", verified=False)
        ProviderProfile.objects.filter(user=provider).update(
            verification_status=VerificationStatus.VERIFIED
        )
        response = self._quote(provider, make_event(customer))
        self.assertEqual(response.status_code, 201, response.content)

    @override_settings(EMAIL_VERIFICATION_REQUIRED=True)
    def test_the_gate_still_applies_when_verification_is_required(self):
        customer = make_customer("quote-on@example.com")
        provider = make_provider("quote-on-provider@example.com", verified=False)
        response = self._quote(provider, make_event(customer))
        self.assertEqual(response.status_code, 400, response.content)

