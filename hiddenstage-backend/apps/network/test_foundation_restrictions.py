from django.test import TestCase
from unittest.mock import patch
from rest_framework.test import APIClient

from apps.core.testutils import make_customer, make_provider
from apps.network.models import Conversation, CustomerConnection


class FoundationRestrictionTests(TestCase):
    def setUp(self):
        self.customer = make_customer("privacy-customer@example.com")
        self.provider = make_provider("privacy-provider@example.com")
        CustomerConnection.objects.create(
            customer=self.customer,
            provider=self.provider,
            notes="historical connection",
        )
        self.conversation = Conversation.objects.create(
            customer=self.customer,
            provider=self.provider,
        )

    def test_historical_connection_read_omits_private_customer_channels(self):
        client = APIClient()
        client.force_authenticate(self.provider)
        response = client.get("/api/v1/network/connections/")
        self.assertEqual(response.status_code, 200)
        details = response.data[0]["customer_details"]
        self.assertEqual(details["full_name"], self.customer.full_name)
        for field in ("email", "phone", "pin_code", "locality", "city", "state", "bio"):
            self.assertNotIn(field, details)

    def test_new_connection_and_messaging_writes_are_disabled(self):
        client = APIClient()
        client.force_authenticate(self.customer)
        connect = client.post(
            "/api/v1/network/connections/connect/",
            {"provider_id": str(self.provider.id)},
            format="json",
        )
        conversation = client.post(
            "/api/v1/network/conversations/",
            {"provider_id": str(self.provider.id)},
            format="json",
        )
        message = client.post(
            f"/api/v1/network/conversations/{self.conversation.id}/messages/",
            {"content": "should remain disabled"},
            format="json",
        )
        self.assertEqual(connect.status_code, 410)
        self.assertEqual(conversation.status_code, 410)
        self.assertEqual(message.status_code, 410)

    def test_legacy_mutations_remain_disabled_when_secure_flag_is_enabled(self):
        client = APIClient()
        client.force_authenticate(self.customer)
        with patch("apps.network.views.feature_enabled", side_effect=lambda name: name == "secure_customer_manager_connections"):
            connect = client.post(
                "/api/v1/network/connections/connect/",
                {"provider_id": str(self.provider.id)},
                format="json",
            )
            delete = client.delete(f"/api/v1/network/connections/{self.provider.id}/")
        self.assertEqual(connect.status_code, 410)
        self.assertEqual(delete.status_code, 410)
        self.assertTrue(CustomerConnection.objects.filter(pk=CustomerConnection.objects.first().pk).exists())

    def test_existing_conversation_remains_readable(self):
        client = APIClient()
        client.force_authenticate(self.customer)
        response = client.get(f"/api/v1/network/conversations/{self.conversation.id}/")
        self.assertEqual(response.status_code, 200)
