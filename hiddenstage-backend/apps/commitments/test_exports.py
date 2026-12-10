"""CSV export of a provider's own commitments (PRD section 20)."""

from django.test import TestCase
from rest_framework.test import APIClient

from apps.commitments.services import accept_quotation
from apps.commitments.tests import invite_and_accept, make_event, submitted_quotation
from apps.core.testutils import make_customer, make_provider

EXPORT = "/api/v1/provider/reports/commitments.csv"


class CommitmentExportTests(TestCase):
    def setUp(self):
        self.customer = make_customer("export-customer@example.com")
        self.provider = make_provider("export-provider@example.com")
        self.event = make_event(self.customer)
        invite_and_accept(self.event, self.provider)
        quotation = submitted_quotation(self.provider, self.event)
        revision = quotation.revisions.get()
        self.commitment = accept_quotation(
            actor=self.customer,
            quotation_id=quotation.id,
            revision_id=revision.id,
            package_keys=[],
            requirement_ids=[str(revision.items.first().requirement_id)],
        )
        self.client = APIClient()

    def test_provider_exports_own_commitment_row(self):
        self.client.force_authenticate(self.provider)
        response = self.client.get(EXPORT)

        self.assertEqual(response.status_code, 200)
        self.assertIn("text/csv", response["Content-Type"])
        body = response.content.decode()
        self.assertIn("Commitment,Event,Event date,Customer", body)
        self.assertIn(str(self.commitment.id), body)
        self.assertIn(self.event.name, body)
        # Amount is rendered from integer paise without floating point.
        self.assertIn(f"{self.commitment.total_paise // 100}.{self.commitment.total_paise % 100:02d}", body)

    def test_other_provider_cannot_see_the_commitment(self):
        rival = make_provider("rival-provider@example.com")
        self.client.force_authenticate(rival)
        response = self.client.get(EXPORT)

        self.assertEqual(response.status_code, 200)
        self.assertNotIn(str(self.commitment.id), response.content.decode())

    def test_customers_and_anonymous_users_are_refused(self):
        self.client.force_authenticate(self.customer)
        self.assertEqual(self.client.get(EXPORT).status_code, 403)

        self.client.force_authenticate(None)
        self.assertIn(self.client.get(EXPORT).status_code, (401, 403))
