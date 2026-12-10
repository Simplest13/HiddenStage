"""Manager ↔ Associated Service Provider relationship workflow.

Every scenario authenticates as the participant it is about: the recipient's own
session accepts or rejects, never the Manager's. The tests go through the HTTP API
so role gates, object ownership and status transitions are all exercised.
"""

from datetime import time

from django.test import TestCase

from apps.accounts.models import Notification
from apps.commitments.services import accept_quotation
from apps.core.testutils import (
    invite_and_accept,
    make_customer,
    make_event,
    make_provider,
    submitted_quotation,
)
from apps.network.models import (
    AssignmentStatus,
    AssociationStatus,
    NetworkAssociation,
    NetworkInvitation,
    NetworkInvitationStatus,
    WorkerAssignment,
)
from apps.profiles.models import (
    PortfolioItem,
    ProfileTeamMember,
    ProviderKind,
    ProviderProfile,
)


def api(user):
    from rest_framework.test import APIClient

    client = APIClient()
    client.force_authenticate(user)
    return client


def provider_of_kind(email, kind, categories=("photography",)):
    user = make_provider(email, categories=categories)
    ProviderProfile.objects.filter(user=user).update(kind=kind)
    return user


def association_invitation_url(pk, action):
    return f"/api/v1/network/invitations/{pk}/{action}/"


def assignment_url(pk, action=None):
    suffix = f"{action}/" if action else ""
    return f"/api/v1/assignments/{pk}/{suffix}"


class AssociationRequestWorkflowTests(TestCase):
    """The association request lifecycle from both authenticated accounts."""

    def setUp(self):
        self.manager = provider_of_kind("manager@example.com", ProviderKind.MANAGER)
        self.provider = provider_of_kind(
            "associated@example.com", ProviderKind.ASSOCIATED_SERVICE_PROVIDER
        )
        self.other_provider = provider_of_kind(
            "other-associated@example.com", ProviderKind.ASSOCIATED_SERVICE_PROVIDER
        )
        self.other_manager = provider_of_kind("manager-b@example.com", ProviderKind.MANAGER)

    def send_request(self, worker=None, message="We would like to collaborate."):
        response = api(self.manager).post(
            "/api/v1/network/invitations/",
            {"worker_id": str((worker or self.provider).id), "message": message},
            format="json",
        )
        return response

    def accepted_association(self):
        invitation = self.send_request().data
        api(self.provider).post(association_invitation_url(invitation["id"], "accept"))
        return NetworkAssociation.objects.get(manager=self.manager, worker=self.provider)

    # 1 + 2: the Manager sends, the intended provider receives.
    def test_manager_request_reaches_the_intended_associated_provider(self):
        response = self.send_request()

        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(str(response.data["worker"]), str(self.provider.id))
        invitation_id = response.data["id"]

        inbox = api(self.provider).get("/api/v1/network/invitations/")
        self.assertEqual(inbox.status_code, 200, inbox.content)
        row = next(item for item in inbox.data if item["id"] == invitation_id)
        self.assertEqual(row["status"], NetworkInvitationStatus.PENDING)
        self.assertEqual(str(row["manager"]), str(self.manager.id))
        self.assertEqual(row["direction"], "INCOMING")
        self.assertEqual(row["manager_profile"]["display_name"], "Test Studio")

        # The same request must not leak into another provider's inbox.
        other_inbox = api(self.other_provider).get("/api/v1/network/invitations/")
        self.assertEqual(
            [item["id"] for item in other_inbox.data if item["id"] == invitation_id], []
        )

        # The Manager sees the request they sent, marked as outgoing.
        sent = api(self.manager).get("/api/v1/network/invitations/")
        sent_row = next(item for item in sent.data if item["id"] == invitation_id)
        self.assertEqual(sent_row["direction"], "OUTGOING")
        self.assertEqual(str(sent_row["worker"]), str(self.provider.id))

    # 3 + 4: the provider accepts with their own session and the Manager sees it.
    def test_associated_provider_accepts_and_manager_sees_the_association(self):
        invitation_id = self.send_request().data["id"]

        response = api(self.provider).post(
            association_invitation_url(invitation_id, "accept")
        )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["status"], NetworkInvitationStatus.ACCEPTED)
        association = NetworkAssociation.objects.get(
            manager=self.manager, worker=self.provider
        )
        self.assertEqual(association.status, AssociationStatus.ACTIVE)

        manager_view = api(self.manager).get("/api/v1/network/associations/")
        self.assertEqual(manager_view.status_code, 200, manager_view.content)
        self.assertEqual(len(manager_view.data), 1)
        self.assertEqual(
            str(manager_view.data[0]["counterpart_user_id"]), str(self.provider.id)
        )
        self.assertEqual(manager_view.data[0]["status"], AssociationStatus.ACTIVE)

        provider_view = api(self.provider).get("/api/v1/network/associations/")
        self.assertEqual(len(provider_view.data), 1)
        self.assertEqual(
            str(provider_view.data[0]["counterpart_user_id"]), str(self.manager.id)
        )

    # 5: rejection keeps history and creates no association.
    def test_associated_provider_rejects_and_manager_sees_the_status(self):
        invitation_id = self.send_request().data["id"]

        response = api(self.provider).post(
            association_invitation_url(invitation_id, "decline")
        )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["status"], NetworkInvitationStatus.DECLINED)
        self.assertFalse(
            NetworkAssociation.objects.filter(worker=self.provider).exists()
        )
        manager_row = next(
            item
            for item in api(self.manager).get("/api/v1/network/invitations/").data
            if item["id"] == invitation_id
        )
        self.assertEqual(manager_row["status"], NetworkInvitationStatus.DECLINED)
        self.assertIsNotNone(manager_row["responded_at"])
        # The row itself is retained for audit.
        self.assertTrue(NetworkInvitation.objects.filter(id=invitation_id).exists())

    # 6: the Manager can withdraw a pending request; it cannot then be accepted.
    def test_manager_cancels_pending_request_and_provider_cannot_accept_it(self):
        invitation_id = self.send_request().data["id"]

        cancelled = api(self.manager).post(
            association_invitation_url(invitation_id, "cancel")
        )
        self.assertEqual(cancelled.status_code, 200, cancelled.content)
        self.assertEqual(cancelled.data["status"], NetworkInvitationStatus.CANCELLED)

        late_accept = api(self.provider).post(
            association_invitation_url(invitation_id, "accept")
        )
        self.assertEqual(late_accept.status_code, 409, late_accept.content)
        self.assertFalse(
            NetworkAssociation.objects.filter(worker=self.provider).exists()
        )

    # 7: only the intended recipient may answer.
    def test_another_provider_cannot_accept_the_request(self):
        invitation_id = self.send_request().data["id"]

        response = api(self.other_provider).post(
            association_invitation_url(invitation_id, "accept")
        )

        self.assertEqual(response.status_code, 403, response.content)
        invitation = NetworkInvitation.objects.get(id=invitation_id)
        self.assertEqual(invitation.status, NetworkInvitationStatus.PENDING)
        self.assertFalse(
            NetworkAssociation.objects.filter(worker=self.other_provider).exists()
        )

    def test_another_manager_cannot_cancel_the_request(self):
        invitation_id = self.send_request().data["id"]

        response = api(self.other_manager).post(
            association_invitation_url(invitation_id, "cancel")
        )

        self.assertEqual(response.status_code, 403, response.content)
        self.assertEqual(
            NetworkInvitation.objects.get(id=invitation_id).status,
            NetworkInvitationStatus.PENDING,
        )

    # 8: unrelated accounts cannot see or change private relationship details.
    def test_unrelated_accounts_cannot_access_the_association(self):
        association = self.accepted_association()

        self.assertEqual(api(self.other_manager).get("/api/v1/network/associations/").data, [])
        self.assertEqual(api(self.other_provider).get("/api/v1/network/associations/").data, [])

        response = api(self.other_manager).post(
            f"/api/v1/network/associations/{association.id}/end/", {}, format="json"
        )
        self.assertEqual(response.status_code, 403, response.content)
        response = api(self.other_provider).post(
            f"/api/v1/network/associations/{association.id}/end/", {}, format="json"
        )
        self.assertEqual(response.status_code, 403, response.content)
        association.refresh_from_db()
        self.assertEqual(association.status, AssociationStatus.ACTIVE)

    # 9: duplicates and repeat acceptance are refused.
    def test_duplicate_pending_requests_are_prevented(self):
        self.assertEqual(self.send_request().status_code, 201)
        duplicate = self.send_request()

        self.assertEqual(duplicate.status_code, 409, duplicate.content)
        self.assertEqual(
            NetworkInvitation.objects.filter(
                manager=self.manager,
                worker=self.provider,
                status=NetworkInvitationStatus.PENDING,
            ).count(),
            1,
        )

    def test_accepted_request_cannot_be_accepted_again(self):
        invitation_id = self.send_request().data["id"]
        self.assertEqual(
            api(self.provider)
            .post(association_invitation_url(invitation_id, "accept"))
            .status_code,
            200,
        )

        again = api(self.provider).post(
            association_invitation_url(invitation_id, "accept")
        )

        self.assertEqual(again.status_code, 409, again.content)
        self.assertEqual(
            NetworkAssociation.objects.filter(
                manager=self.manager,
                worker=self.provider,
                status=AssociationStatus.ACTIVE,
            ).count(),
            1,
        )

    # 10: revocation removes access but keeps the audit trail.
    def test_ended_association_loses_access_and_keeps_history(self):
        association = self.accepted_association()

        ended = api(self.provider).post(
            f"/api/v1/network/associations/{association.id}/end/",
            {"reason": "Workspace focus changed"},
            format="json",
        )
        self.assertEqual(ended.status_code, 200, ended.content)
        self.assertEqual(ended.data["status"], AssociationStatus.ENDED)
        self.assertEqual(ended.data["ended_reason"], "Workspace focus changed")

        self.assertEqual(api(self.manager).get("/api/v1/network/associations/").data, [])
        history = api(self.manager).get("/api/v1/network/associations/?history=1")
        self.assertEqual(len(history.data), 1)
        self.assertEqual(history.data[0]["status"], AssociationStatus.ENDED)

        # A revoked association cannot be used to start new work.
        customer = make_customer("revoked-customer@example.com")
        commitment = self.accepted_commitment(customer)
        denied = api(self.manager).post(
            "/api/v1/assignments/",
            {
                "worker_id": str(self.provider.id),
                "commitment_id": str(commitment.id),
                "role": "Second photographer",
                "task_description": "Cover the reception.",
                "start_time": "10:00:00",
                "end_time": "18:00:00",
            },
            format="json",
        )
        self.assertEqual(denied.status_code, 403, denied.content)

        # And it cannot be re-opened by accepting a new request silently.
        association.refresh_from_db()
        self.assertEqual(association.status, AssociationStatus.ENDED)
        self.assertIsNotNone(association.ended_at)
        self.assertEqual(association.ended_by_id, self.provider.id)

    # 11: notifications reach the right account and link to the right surface.
    def test_notifications_are_delivered_to_the_correct_recipients(self):
        invitation_id = self.send_request().data["id"]

        provider_titles = list(
            Notification.objects.filter(user=self.provider).values_list(
                "title", "action_url"
            )
        )
        self.assertTrue(provider_titles)
        self.assertIn("/app/provider/profile?tab=association", provider_titles[0][1])
        self.assertFalse(Notification.objects.filter(user=self.manager).exists())

        api(self.provider).post(association_invitation_url(invitation_id, "accept"))

        manager_titles = list(
            Notification.objects.filter(user=self.manager).values_list(
                "title", "action_url"
            )
        )
        self.assertTrue(manager_titles)
        self.assertIn("/app/provider/network", manager_titles[0][1])
        self.assertFalse(
            Notification.objects.filter(user=self.other_manager).exists()
        )

    def accepted_commitment(self, customer):
        event = make_event(customer, category="photography")
        invite_and_accept(event, self.manager)
        quotation = submitted_quotation(self.manager, event)
        revision = quotation.current_revision
        return accept_quotation(
            actor=customer,
            quotation_id=quotation.id,
            revision_id=revision.id,
            requirement_ids=[event.requirements.first().id],
        )


class AssociatedProviderWorkTests(TestCase):
    """Accepting an association must not accept work, and work stays separate."""

    def setUp(self):
        self.customer = make_customer("work-customer@example.com")
        self.manager = provider_of_kind("manager@example.com", ProviderKind.MANAGER)
        self.provider = provider_of_kind(
            "associated@example.com", ProviderKind.ASSOCIATED_SERVICE_PROVIDER
        )
        self.stranger = provider_of_kind(
            "stranger@example.com", ProviderKind.ASSOCIATED_SERVICE_PROVIDER
        )
        self.association = self.connect()
        self.commitment = self.accepted_commitment()

    def connect(self):
        invitation = api(self.manager).post(
            "/api/v1/network/invitations/",
            {"worker_id": str(self.provider.id)},
            format="json",
        )
        self.assertEqual(invitation.status_code, 201, invitation.content)
        accepted = api(self.provider).post(
            association_invitation_url(invitation.data["id"], "accept")
        )
        self.assertEqual(accepted.status_code, 200, accepted.content)
        return NetworkAssociation.objects.get(manager=self.manager, worker=self.provider)

    def accepted_commitment(self):
        event = make_event(self.customer, category="photography")
        invite_and_accept(event, self.manager)
        quotation = submitted_quotation(self.manager, event)
        revision = quotation.current_revision
        return accept_quotation(
            actor=self.customer,
            quotation_id=quotation.id,
            revision_id=revision.id,
            requirement_ids=[event.requirements.first().id],
        )

    def send_work_request(self, worker=None):
        return api(self.manager).post(
            "/api/v1/assignments/",
            {
                "worker_id": str((worker or self.provider).id),
                "commitment_id": str(self.commitment.id),
                "role": "Second photographer",
                "task_description": "Cover the reception and the toasts.",
                "start_time": "10:00:00",
                "end_time": "18:00:00",
                "reporting_time": "09:30:00",
                "location": "Indiranagar, Bengaluru",
                "compensation_paise": 500000,
            },
            format="json",
        )

    def test_association_acceptance_does_not_create_work(self):
        self.assertFalse(WorkerAssignment.objects.exists())

    def test_manager_can_send_work_request_and_provider_accepts(self):
        response = self.send_work_request()

        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.data["status"], AssignmentStatus.SENT)
        # The Manager sees Manager-side actions; only the recipient may answer.
        self.assertTrue(response.data["actions"]["cancel"])

        inbox = api(self.provider).get("/api/v1/assignments/")
        self.assertEqual(inbox.status_code, 200, inbox.content)
        self.assertEqual(len(inbox.data), 1)
        self.assertEqual(inbox.data[0]["actions"]["accept"], True)

        accepted = api(self.provider).post(assignment_url(response.data["id"], "accept"))
        self.assertEqual(accepted.status_code, 200, accepted.content)
        self.assertEqual(accepted.data["status"], AssignmentStatus.ACCEPTED)

        manager_view = api(self.manager).get("/api/v1/assignments/")
        self.assertEqual(manager_view.data[0]["status"], AssignmentStatus.ACCEPTED)

    def test_provider_can_decline_work_request_without_ending_the_association(self):
        assignment_id = self.send_work_request().data["id"]

        declined = api(self.provider).post(
            assignment_url(assignment_id, "decline"),
            {"reason": "Already booked that evening."},
            format="json",
        )

        self.assertEqual(declined.status_code, 200, declined.content)
        self.assertEqual(declined.data["status"], AssignmentStatus.DECLINED)
        self.association.refresh_from_db()
        self.assertEqual(self.association.status, AssociationStatus.ACTIVE)

    def test_work_request_requires_an_active_association(self):
        response = self.send_work_request(worker=self.stranger)
        self.assertEqual(response.status_code, 403, response.content)

    def test_availability_is_readable_for_an_associated_provider(self):
        response = api(self.manager).get(
            "/api/v1/assignments/availability/",
            {
                "worker_id": str(self.provider.id),
                "event_date": self.commitment.event.event_date.isoformat(),
                "start_time": "12:00:00",
                "end_time": "14:00:00",
            },
        )

        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(
            set(response.data),
            {"available", "conflict", "event_date", "start_time", "end_time"},
        )

    def test_work_request_notifies_the_provider_and_the_manager(self):
        assignment_id = self.send_work_request().data["id"]

        self.assertTrue(
            Notification.objects.filter(
                user=self.provider, action_url="/app/provider/assignments"
            ).exists()
        )
        api(self.provider).post(assignment_url(assignment_id, "accept"))
        self.assertTrue(
            Notification.objects.filter(
                user=self.manager, action_url="/app/provider/assignments"
            ).exists()
        )

    def test_association_does_not_grant_team_assistant_permissions(self):
        PortfolioItem.objects.create(
            owner=self.manager,
            provider=ProviderProfile.objects.get(user=self.manager),
            title="Manager private work",
            visibility="PUBLIC",
        )

        self.assertFalse(
            ProfileTeamMember.objects.filter(member=self.provider).exists()
        )
        self.assertFalse(
            ProfileTeamMember.objects.filter(owner=self.provider).exists()
        )
        portfolio = api(self.provider).get("/api/v1/me/portfolio/")
        self.assertEqual(portfolio.status_code, 200, portfolio.content)
        self.assertEqual(portfolio.data, [])

        # The Manager keeps their own portfolio, and can still delegate it to a
        # real team assistant as before.
        assistant = make_provider("assistant@example.com")
        created = api(self.manager).post(
            "/api/v1/profiles/team/",
            {
                "email": assistant.email,
                "permissions": ["MANAGE_PORTFOLIO"],
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.content)
        assistant_portfolio = api(assistant).get("/api/v1/me/portfolio/")
        self.assertEqual(len(assistant_portfolio.data), 1)

    def test_quotation_and_commitment_workflow_is_untouched(self):
        # The association added no commitment and did not change the Manager's
        # accepted commitment or its provider.
        self.assertEqual(self.commitment.status, "ACTIVE")
        self.assertEqual(self.commitment.provider_id, self.manager.id)
        self.assertEqual(
            self.provider.received_assignments.count(), 0
        )
        self.assertEqual(
            NetworkAssociation.objects.filter(
                status=AssociationStatus.ACTIVE
            ).count(),
            1,
        )
