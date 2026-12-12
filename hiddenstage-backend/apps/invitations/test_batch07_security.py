"""Batch 07 conditional-freeze authorization and privacy evidence."""

from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.test import APIClient

from apps.commitments.models import Commitment
from apps.core.testutils import make_customer, make_event, make_provider
from apps.events.models import EventStatus, ServiceRequirement
from apps.invitations.models import Invitation, InvitationStatus
from apps.matching.services import provider_is_eligible_for_event
from apps.profiles.models import ProviderKind, ProviderProfile, ServiceCategory, VerificationStatus
from apps.core.exceptions import BusinessRuleViolation
from apps.quotations.models import Quotation
from apps.quotations.services import create_draft_revision, create_quotation, update_draft_revision


class Batch07AuthorizationSecurityTests(TestCase):
    def setUp(self):
        self.customer = make_customer("batch07-security-customer@example.com")
        self.manager = make_provider("batch07-security-manager@example.com")
        self.other_manager = make_provider("batch07-security-other@example.com")
        ProviderProfile.objects.filter(user__in=[self.manager, self.other_manager]).update(
            kind=ProviderKind.MANAGER, verification_status=VerificationStatus.VERIFIED
        )
        self.event = make_event(
            self.customer,
            description="PRIVATE_EVENT_DESCRIPTION customer@example.com +919812345678",
            venue_name="PRIVATE_VENUE",
            venue_address="PRIVATE_ADDRESS",
        )
        self.requirement = self.event.requirements.first()
        self.requirement.description = "PRIVATE_REQUIREMENT customer@example.com"
        self.requirement.instructions = "PRIVATE_INSTRUCTIONS +919812345678"
        self.requirement.save(update_fields=["description", "instructions"])

    def test_manager_cannot_mutate_customer_event_requirements_or_invitations(self):
        event_before = self.event.name
        requirement_before = self.requirement.title
        invitation_count = Invitation.objects.count()
        client = APIClient()
        client.force_authenticate(self.manager)

        event_response = client.patch(
            f"/api/v1/events/{self.event.id}/",
            {"name": "UNAUTHORIZED_EVENT_MUTATION"},
            format="json",
        )
        requirement_response = client.patch(
            f"/api/v1/events/{self.event.id}/requirements/{self.requirement.id}/",
            {"title": "UNAUTHORIZED_REQUIREMENT_MUTATION"},
            format="json",
        )
        invitation_response = client.post(
            f"/api/v1/events/{self.event.id}/invitations/",
            {"provider": str(self.other_manager.id)},
            format="json",
        )

        self.assertIn(event_response.status_code, (401, 403))
        self.assertIn(requirement_response.status_code, (401, 403))
        self.assertIn(invitation_response.status_code, (401, 403))
        self.event.refresh_from_db()
        self.requirement.refresh_from_db()
        self.assertEqual(self.event.name, event_before)
        self.assertEqual(self.requirement.title, requirement_before)
        self.assertEqual(Invitation.objects.count(), invitation_count)

    def test_manager_cannot_accept_another_managers_invitation_or_create_commitment(self):
        invitation = Invitation.objects.create(
            event=self.event,
            provider=self.other_manager,
            created_by=self.customer,
            expires_at=timezone.now() + timedelta(days=2),
        )
        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.post(f"/api/v1/provider/invitations/{invitation.id}/accept/")
        self.assertIn(response.status_code, (401, 403, 404))
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, InvitationStatus.PENDING)

        commitment_response = client.post(
            "/api/v1/quotations/00000000-0000-0000-0000-000000000000/acceptance/",
            {"line_items": []},
            format="json",
        )
        self.assertIn(commitment_response.status_code, (401, 403, 404))
        self.assertEqual(Commitment.objects.count(), 0)

    def test_manager_workspace_recursively_redacts_private_customer_and_requirement_data(self):
        Invitation.objects.create(
            event=self.event,
            provider=self.manager,
            created_by=self.customer,
            expires_at=timezone.now() + timedelta(days=2),
        )
        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.get(f"/api/v1/manager/events/{self.event.id}/workspace/")
        body = str(response.data)
        self.assertEqual(response.status_code, 200)
        for secret in (
            "customer@example.com",
            "+919812345678",
            "PRIVATE_EVENT_DESCRIPTION",
            "PRIVATE_REQUIREMENT",
            "PRIVATE_INSTRUCTIONS",
            "PRIVATE_VENUE",
            "PRIVATE_ADDRESS",
        ):
            self.assertNotIn(secret, body)

    def test_quotation_boundaries_require_active_eligibility_and_scope_revision_items(self):
        ineligible = make_provider(
            "batch07-security-ineligible@example.com", categories=("food-and-drink",)
        )
        pending = Invitation.objects.create(
            event=self.event,
            provider=ineligible,
            created_by=self.customer,
            expires_at=timezone.now() + timedelta(days=2),
        )
        self.assertFalse(provider_is_eligible_for_event(ineligible, self.event))
        with self.assertRaises(PermissionDenied):
            create_quotation(provider_user=ineligible, event=self.event)
        self.assertFalse(Quotation.objects.filter(provider=ineligible).exists())

        pending.status = InvitationStatus.DECLINED
        pending.responded_at = timezone.now()
        pending.save(update_fields=["status", "responded_at"])
        with self.assertRaises(PermissionDenied):
            create_quotation(provider_user=ineligible, event=self.event)

        accepted_provider = make_provider(
            "batch07-security-accepted@example.com", categories=("photography",)
        )
        accepted = Invitation.objects.create(
            event=self.event,
            provider=accepted_provider,
            requirement=self.requirement,
            status=InvitationStatus.ACCEPTED,
            responded_at=timezone.now(),
            expires_at=timezone.now() + timedelta(days=2),
            created_by=self.customer,
        )
        quotation = create_quotation(provider_user=accepted_provider, event=self.event)
        revision = create_draft_revision(quotation_id=quotation.id, actor=accepted_provider)
        unrelated = ServiceCategory.objects.get(code="food-and-drink")
        other_requirement = ServiceRequirement.objects.create(
            event=self.event, category=unrelated, title="Unrelated catering", position=1
        )
        with self.assertRaises(ValidationError):
            update_draft_revision(
                revision_id=revision.id,
                actor=accepted_provider,
                items=[
                    {
                        "requirement_id": other_requirement.id,
                        "title": "Unrelated line",
                        "amount_paise": 100,
                    }
                ],
            )
        self.assertEqual(Quotation.objects.filter(provider=accepted_provider).count(), 1)
        accepted.refresh_from_db()
        self.assertEqual(accepted.status, InvitationStatus.ACCEPTED)

    def test_quotation_creation_rejects_withdrawn_and_draft_events(self):
        provider = make_provider("batch07-security-event-state@example.com")
        draft = make_event(self.customer, submit=False)
        with self.assertRaises(BusinessRuleViolation):
            create_quotation(provider_user=provider, event=draft)
        self.event.status = EventStatus.WITHDRAWN
        self.event.withdrawn_at = timezone.now()
        self.event.save(update_fields=["status", "withdrawn_at"])
        with self.assertRaises(BusinessRuleViolation):
            create_quotation(provider_user=provider, event=self.event)
        self.assertFalse(Quotation.objects.filter(provider=provider).exists())

    def test_service_specific_invitation_does_not_authorize_sibling_or_other_requirements(self):
        event = make_event(self.customer, category="dj-and-sound")
        requirement_a = event.requirements.first()
        requirement_a.title = "AV requirement A"
        requirement_a.save(update_fields=["title"])
        requirement_b = ServiceRequirement.objects.create(
            event=event,
            category=requirement_a.category,
            title="AV requirement B",
            position=1,
        )
        photography = ServiceCategory.objects.get(code="photography")
        requirement_c = ServiceRequirement.objects.create(
            event=event, category=photography, title="Photography requirement C", position=2
        )
        provider = make_provider(
            "batch07-security-scoped@example.com",
            categories=("dj-and-sound", "photography"),
        )
        ProviderProfile.objects.filter(user=provider).update(
            kind=ProviderKind.MANAGER,
            verification_status=VerificationStatus.VERIFIED,
        )
        self.assertTrue(
            provider_is_eligible_for_event(provider, event),
            "the precedence scenario must begin with independent direct discovery",
        )
        quotation = create_quotation(provider_user=provider, event=event)
        Invitation.objects.create(
            event=event,
            provider=provider,
            requirement=requirement_a,
            status=InvitationStatus.ACCEPTED,
            responded_at=timezone.now(),
            expires_at=timezone.now() + timedelta(days=2),
            created_by=self.customer,
        )
        revision = create_draft_revision(quotation_id=quotation.id, actor=provider)

        update_draft_revision(
            revision_id=revision.id,
            actor=provider,
            items=[{"requirement_id": requirement_a.id, "title": "AV A", "amount_paise": 100}],
        )
        for unauthorized_requirement in (requirement_b, requirement_c):
            with self.assertRaises(ValidationError):
                update_draft_revision(
                    revision_id=revision.id,
                    actor=provider,
                    items=[
                        {
                            "requirement_id": unauthorized_requirement.id,
                            "title": "Unauthorized line",
                            "amount_paise": 100,
                        }
                    ],
                )
        self.assertEqual(list(revision.items.values_list("requirement_id", flat=True)), [requirement_a.id])

    def test_direct_discovery_cannot_bypass_accepted_scoped_invitation_precedence(self):
        event = make_event(self.customer, category="dj-and-sound")
        requirement_a = event.requirements.first()
        requirement_a.title = "AV requirement A"
        requirement_a.save(update_fields=["title"])
        requirement_b = ServiceRequirement.objects.create(
            event=event,
            category=requirement_a.category,
            title="AV requirement B",
            position=1,
        )
        photography = ServiceCategory.objects.get(code="photography")
        requirement_c = ServiceRequirement.objects.create(
            event=event,
            category=photography,
            title="Photography requirement C",
            position=2,
        )
        provider = make_provider(
            "batch08-direct-discovery-precedence@example.com",
            categories=("dj-and-sound", "photography"),
        )
        ProviderProfile.objects.filter(user=provider).update(
            is_public=True,
            kind=ProviderKind.MANAGER,
            verification_status=VerificationStatus.VERIFIED,
        )

        self.assertTrue(provider_is_eligible_for_event(provider, event))

        direct_quotation = create_quotation(provider_user=provider, event=event)
        direct_revision = create_draft_revision(
            quotation_id=direct_quotation.id,
            actor=provider,
        )
        update_draft_revision(
            revision_id=direct_revision.id,
            actor=provider,
            items=[
                {
                    "requirement_id": requirement_b.id,
                    "title": "Direct-discovery line B",
                    "amount_paise": 250,
                }
            ],
        )
        self.assertEqual(
            list(direct_revision.items.values_list("requirement_id", flat=True)),
            [requirement_b.id],
        )

        Invitation.objects.create(
            event=event,
            provider=provider,
            requirement=requirement_a,
            status=InvitationStatus.ACCEPTED,
            responded_at=timezone.now(),
            expires_at=timezone.now() + timedelta(days=2),
            created_by=self.customer,
        )

        update_draft_revision(
            revision_id=direct_revision.id,
            actor=provider,
            items=[
                {
                    "requirement_id": requirement_a.id,
                    "title": "Invited line A",
                    "amount_paise": 100,
                }
            ],
        )
        self.assertEqual(
            list(direct_revision.items.values_list("requirement_id", flat=True)),
            [requirement_a.id],
        )

        for unauthorized_requirement in (requirement_b, requirement_c):
            with self.assertRaises(ValidationError):
                update_draft_revision(
                    revision_id=direct_revision.id,
                    actor=provider,
                    items=[
                        {
                            "requirement_id": unauthorized_requirement.id,
                            "title": "Unauthorized precedence line",
                            "amount_paise": 500,
                        }
                    ],
                )
            direct_revision.refresh_from_db()
            self.assertEqual(
                list(direct_revision.items.values_list("requirement_id", flat=True)),
                [requirement_a.id],
            )

        self.assertEqual(
            Quotation.objects.filter(provider=provider, event=event).count(),
            1,
        )
