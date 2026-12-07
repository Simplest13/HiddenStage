from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase

from apps.core.testutils import make_customer, make_event, make_provider, invite_and_accept


class SecureConnectionMigrationTests(TransactionTestCase):
    """Prove the 0007/0008 upgrade preserves historical relationship evidence."""

    reset_sequences = True

    def test_historical_connections_are_backfilled_without_fabricated_consent(self):
        customer = make_customer("migration-customer@example.com")
        manager = make_provider("migration-manager@example.com")
        event = make_event(customer, submit=False)
        invitation = invite_and_accept(event, manager)
        event_id = event.id
        invitation_id = invitation.id

        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        executor.migrate([("network", "0006_remove_networkinvitation_network_invitation_direction_valid_and_more")])
        old_apps = executor.loader.project_state(
            [("network", "0006_remove_networkinvitation_network_invitation_direction_valid_and_more")]
        ).apps
        OldConnection = old_apps.get_model("network", "CustomerConnection")
        OldConversation = old_apps.get_model("network", "Conversation")
        OldMessage = old_apps.get_model("network", "ChatMessage")

        historical = OldConnection.objects.create(
            customer_id=customer.id,
            provider_id=manager.id,
            notes="historical relationship",
        )
        conversation = OldConversation.objects.create(
            customer_id=customer.id,
            provider_id=manager.id,
            event_id=event.id,
        )
        OldMessage.objects.create(
            conversation_id=conversation.id,
            sender_id=customer.id,
            content="historical message",
        )
        historical_id = historical.id
        conversation_id = conversation.id

        try:
            executor = MigrationExecutor(connection)
            executor.migrate(latest)
            new_apps = executor.loader.project_state(latest).apps
            NewConnection = new_apps.get_model("network", "CustomerConnection")
            NewConversation = new_apps.get_model("network", "Conversation")
            NewMessage = new_apps.get_model("network", "ChatMessage")
            NewTransition = new_apps.get_model("network", "CustomerConnectionTransition")
            migrated = NewConnection.objects.get(pk=historical_id)

            self.assertEqual(migrated.status, "LEGACY_ACTIVE")
            self.assertEqual(migrated.legacy_source, "LEGACY_IMMEDIATE_ACTIVE")
            self.assertIsNone(migrated.initiated_by)
            self.assertIsNone(migrated.decision_actor_id)
            self.assertIsNone(migrated.decision_at)
            self.assertEqual(NewConversation.objects.filter(pk=conversation_id).count(), 1)
            self.assertEqual(NewMessage.objects.filter(conversation_id=conversation_id).count(), 1)
            self.assertEqual(NewTransition.objects.count(), 0)
            from apps.events.models import Event
            from apps.invitations.models import Invitation
            self.assertEqual(Event.objects.filter(pk=event_id).count(), 1)
            self.assertEqual(Invitation.objects.filter(pk=invitation_id).count(), 1)
        finally:
            MigrationExecutor(connection).migrate(latest)
