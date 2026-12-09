from datetime import timedelta
from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.test import APIClient

from apps.accounts.models import Notification
from apps.core.testutils import invite_and_accept, make_customer, make_event, make_provider
from apps.invitations.models import Invitation, InvitationStatus
from apps.network.messaging_policy import capabilities, resolve_conversation, send_message
from apps.network.models import (
    ChatMessage,
    CommunicationPair,
    Conversation,
    ConversationReadState,
    CustomerConnection,
    CustomerConnectionStatus,
    CustomerConnectionRestriction,
    CustomerConnectionRestrictionStatus, CommunicationReport,
)
from apps.network.messaging_policy import create_report


class SecureMessagingPolicyTests(TestCase):
    def setUp(self):
        self.customer = make_customer("batch05b1-customer@example.com")
        self.manager = make_provider("batch05b1-manager@example.com")
        self.pair = CommunicationPair.objects.create(customer=self.customer, manager=self.manager)
        self.connection = CustomerConnection.objects.create(
            customer=self.customer, provider=self.manager, pair=self.pair,
            status=CustomerConnectionStatus.PENDING, notes="Please confirm the stage dimensions.",
            request_expires_at=timezone.now() + timedelta(days=5),
        )

    def messaging(self):
        return patch.dict(
            "os.environ",
            {
                "HIDDENSTAGE_LOCAL_RUNTIME": "1",
                "HIDDENSTAGE_LOCAL_MESSAGING_TEST": "1",
                "HIDDENSTAGE_LOCAL_SECURE_CONNECTIONS": "1",
            },
        )

    def test_intro_is_materialized_once_and_excluded_from_three_followups(self):
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            self.assertEqual(conversation.messages.filter(authorization_context="INTRODUCTORY_CONTEXT").count(), 1)
            for index in range(3):
                send_message(
                    actor=self.customer, conversation_id=conversation.id,
                    content=f"Follow-up {index}", idempotency_key=f"follow-{index}",
                    request_attempt_id=str(self.connection.request_attempt_id),
                )
            with self.assertRaises(ValidationError):
                send_message(
                    actor=self.customer, conversation_id=conversation.id,
                    content="Fourth follow-up", idempotency_key="follow-4",
                    request_attempt_id=str(self.connection.request_attempt_id),
                )

    def test_idempotent_retry_does_not_duplicate_message_or_notification(self):
        self.connection.status = CustomerConnectionStatus.ACCEPTED
        self.connection.decision_at = timezone.now()
        self.connection.save(update_fields=["status", "decision_at"])
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            first, created = send_message(actor=self.customer, conversation_id=conversation.id, content="Approved scope", idempotency_key="same-key")
            second, duplicate = send_message(actor=self.customer, conversation_id=conversation.id, content="Approved scope", idempotency_key="same-key")
            self.assertTrue(created)
            self.assertFalse(duplicate)
            self.assertEqual(first.id, second.id)
            self.assertEqual(ChatMessage.objects.filter(conversation=conversation, idempotency_key="same-key").count(), 1)
            self.assertEqual(Notification.objects.filter(user=self.manager, source_message=first).count(), 1)
            with self.assertRaises(ValidationError):
                send_message(actor=self.customer, conversation_id=conversation.id, content="Changed payload", idempotency_key="same-key")

    def test_stale_pending_attempt_is_rejected(self):
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            with self.assertRaises(ValidationError):
                send_message(actor=self.customer, conversation_id=conversation.id, content="Stale", idempotency_key="stale", request_attempt_id="00000000-0000-0000-0000-000000000001")

    def test_contact_content_is_rejected_and_history_is_redacted(self):
        self.connection.status = CustomerConnectionStatus.ACCEPTED
        self.connection.decision_at = timezone.now()
        self.connection.save(update_fields=["status", "decision_at"])
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            with self.assertRaises(ValidationError):
                send_message(actor=self.customer, conversation_id=conversation.id, content="Call +91 98123 45678", idempotency_key="phone")
        with self.messaging():
            legacy = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
        ChatMessage.objects.create(conversation=legacy, sender=self.manager, content="Email me at manager@example.com")
        client = APIClient()
        client.force_authenticate(self.customer)
        response = client.get(f"/api/v1/network/conversations/{legacy.id}/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("[Contact information hidden]", [item["content"] for item in response.data["messages"]])

    def test_read_cursor_is_participant_specific_and_monotonic(self):
        self.connection.status = CustomerConnectionStatus.ACCEPTED
        self.connection.decision_at = timezone.now()
        self.connection.save(update_fields=["status", "decision_at"])
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            message, _ = send_message(actor=self.customer, conversation_id=conversation.id, content="Read this", idempotency_key="read")
        client = APIClient()
        client.force_authenticate(self.manager)
        response = client.post(f"/api/v1/network/conversations/{conversation.id}/read/", {"ordinal": message.ordinal}, format="json")
        self.assertEqual(response.status_code, 200)
        state = ConversationReadState.objects.get(conversation=conversation, participant=self.manager)
        self.assertEqual(state.last_read_ordinal, message.ordinal)

    def test_conversation_pair_actions_are_authorized_and_directional(self):
        self.connection.status = CustomerConnectionStatus.ACCEPTED
        self.connection.decision_at = timezone.now()
        self.connection.save(update_fields=["status", "decision_at"])
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            client = APIClient()
            client.force_authenticate(self.customer)
            detail = client.get(f"/api/v1/network/conversations/{conversation.id}/")
            self.assertTrue(detail.data["conversation"]["capabilities"]["can_block"])
            blocked = client.post(f"/api/v1/network/conversations/{conversation.id}/block/", {}, format="json")
            self.assertEqual(blocked.status_code, 200)
            self.assertFalse(capabilities(conversation=conversation, actor=self.customer)["can_block"])
            self.assertTrue(capabilities(conversation=conversation, actor=self.customer)["can_unblock"])
            self.assertEqual(CustomerConnectionRestriction.objects.filter(pair=self.pair, blocker=self.customer, status=CustomerConnectionRestrictionStatus.ACTIVE).count(), 1)
            unblocked = client.post(f"/api/v1/network/conversations/{conversation.id}/unblock/", {}, format="json")
            self.assertEqual(unblocked.status_code, 200)

    def test_accepted_event_invitation_authorizes_event_only_messaging_without_general_consent(self):
        event = make_event(self.customer)
        invitation = invite_and_accept(event, self.manager)
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id, event_id=event.id)
            policy = capabilities(conversation=conversation, actor=self.customer)
            message, created = send_message(
                actor=self.customer, conversation_id=conversation.id, content="Event details only",
                idempotency_key="event-message-1",
            )
        self.assertTrue(created)
        self.assertEqual(policy["conversation_scope"], "EVENT")
        self.assertTrue(policy["can_send"])
        self.assertEqual(message.authorization_context, "ACCEPTED_EVENT")
        self.assertEqual(message.authorizing_invitation_id, invitation.id)
        self.assertEqual(self.connection.status, CustomerConnectionStatus.PENDING)

    def test_event_resolution_rejects_wrong_event_and_expired_authorization(self):
        event = make_event(self.customer)
        invite_and_accept(event, self.manager)
        wrong_event = make_event(self.customer)
        with self.messaging():
            with self.assertRaises(PermissionDenied):
                resolve_conversation(actor=self.customer, manager_id=self.manager.id, event_id=wrong_event.id)
        Invitation.objects.filter(event=event, provider=self.manager).update(expires_at=timezone.now() - timedelta(minutes=1))
        with self.messaging():
            with self.assertRaises(PermissionDenied):
                resolve_conversation(actor=self.customer, manager_id=self.manager.id, event_id=event.id)

    def test_reporting_validates_counterpart_target_and_deduplicates_open_reports(self):
        self.connection.status = CustomerConnectionStatus.ACCEPTED
        self.connection.decision_at = timezone.now()
        self.connection.save(update_fields=["status", "decision_at"])
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            message, _ = send_message(actor=self.customer, conversation_id=conversation.id, content="Reportable", idempotency_key="reportable")
        counterpart_message = ChatMessage.objects.create(
            conversation=conversation, sender=self.manager, content="Counterpart content", ordinal=message.ordinal + 1,
        )
        first = create_report(actor=self.customer, conversation_id=conversation.id, message_id=counterpart_message.id, category="SPAM", description="Synthetic report")
        duplicate = create_report(actor=self.customer, conversation_id=conversation.id, message_id=counterpart_message.id, category="SPAM", description="Synthetic report")
        self.assertEqual(first.id, duplicate.id)
        self.assertEqual(CommunicationReport.objects.filter(conversation=conversation).count(), 1)
        with self.assertRaises(ValidationError):
            create_report(actor=self.customer, conversation_id=conversation.id, message_id=message.id, category="SPAM")
        with self.assertRaises(ValidationError):
            create_report(actor=self.customer, conversation_id=conversation.id, reported_user_id=self.customer.id, category="SPAM")
        with self.assertRaises(ValidationError):
            create_report(actor=self.customer, conversation_id=conversation.id, category="UNSUPPORTED")

    def test_message_validation_enforces_unicode_boundary_and_attachment_withholding(self):
        self.connection.status = CustomerConnectionStatus.ACCEPTED
        self.connection.decision_at = timezone.now()
        self.connection.save(update_fields=["status", "decision_at"])
        with self.messaging():
            conversation = resolve_conversation(actor=self.customer, manager_id=self.manager.id)
            accepted, created = send_message(actor=self.customer, conversation_id=conversation.id, content="😀" * 2000, idempotency_key="unicode-2000")
            self.assertTrue(created)
            self.assertEqual(len(accepted.content), 2000)
            with self.assertRaises(ValidationError):
                send_message(actor=self.customer, conversation_id=conversation.id, content="😀" * 2001, idempotency_key="unicode-2001")
            with self.assertRaises(ValidationError):
                send_message(actor=self.customer, conversation_id=conversation.id, content="Attachment", idempotency_key="attachment", attachment="synthetic-file")

