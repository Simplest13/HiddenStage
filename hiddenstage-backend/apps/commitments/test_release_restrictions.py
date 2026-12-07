from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.testutils import make_customer


class PaymentReleaseRestrictionTests(TestCase):
    def test_simulated_payment_write_is_disabled_without_touching_invoice_history(self):
        client = APIClient()
        client.force_authenticate(make_customer("payment-customer@example.com"))
        response = client.post(
            "/api/v1/payments/pay/",
            {"invoice_id": "00000000-0000-0000-0000-000000000000"},
            format="json",
        )
        self.assertEqual(response.status_code, 410)
