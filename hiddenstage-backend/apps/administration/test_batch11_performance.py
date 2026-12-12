"""Batch 11 query-count guardrails for high-impact administration reads."""

from time import perf_counter

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.testutils import make_customer, make_event, make_provider, make_user
from apps.profiles.models import BusinessRepresentative, CustomerProfile


class Batch11AdministrationPerformanceTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = User.objects.create_superuser(
            email="batch11-performance-admin@example.com",
            password="Batch11-Performance-Password!2026",
            full_name="Batch 11 Performance Admin",
        )
        self.client.force_authenticate(self.admin)

    def test_overview_query_count_stays_bounded_for_synthetic_records(self):
        for index in range(12):
            make_customer(f"batch11-overview-{index}@example.com")

        with CaptureQueriesContext(connection) as queries:
            response = self.client.get("/api/v1/admin/overview/")

        self.assertEqual(response.status_code, 200, response.content)
        print(f"B11 overview query count: {len(queries)}")
        self.assertLessEqual(len(queries), 35)

    def test_customer_list_query_count_stays_bounded_and_response_remains_limited(self):
        for index in range(40):
            make_customer(f"batch11-list-{index}@example.com")

        with CaptureQueriesContext(connection) as queries:
            response = self.client.get("/api/v1/admin/customers/")

        self.assertEqual(response.status_code, 200, response.content)
        print(f"B11 customer-list query count: {len(queries)}")
        self.assertLessEqual(len(response.data), 200)
        self.assertLessEqual(len(queries), 12)

    def test_customer_representative_selection_preserves_active_owner_scope(self):
        customer = make_customer("batch11-representative@example.com")
        profile = CustomerProfile.objects.select_related("business").get(user=customer)
        representative = BusinessRepresentative.objects.get(
            business=profile.business,
            user=customer,
        )
        unrelated = make_user("batch11-unrelated-representative@example.com")
        BusinessRepresentative.objects.create(
            business=profile.business,
            user=unrelated,
            role="ADDITIONAL",
            designation="Unrelated representative",
            department="Other",
        )

        response = self.client.get("/api/v1/admin/customers/")
        row = next(item for item in response.data if item["email"] == customer.email)
        self.assertEqual(row["representative"]["designation"], representative.designation)
        self.assertNotIn("Unrelated representative", str(row))

        representative.is_active = False
        representative.save(update_fields=["is_active"])
        response = self.client.get("/api/v1/admin/customers/")
        row = next(item for item in response.data if item["email"] == customer.email)
        self.assertIsNone(row["representative"])


class Batch11EndpointPerformanceTests(TestCase):
    def setUp(self):
        self.customer = make_customer("batch11-endpoint-customer@example.com")
        self.provider = make_provider("batch11-endpoint-manager@example.com")
        for index in range(10):
            make_event(self.customer, submit=False, name=f"Batch 11 Event {index}")
        self.customer_client = APIClient()
        self.customer_client.force_authenticate(self.customer)
        self.provider_client = APIClient()
        self.provider_client.force_authenticate(self.provider)

    def test_customer_discovery_opportunity_invitation_quotation_and_commitment_reads_are_measured(self):
        requests = [
            ("customer_dashboard", self.customer_client, "/api/v1/events/"),
            ("provider_discovery", self.customer_client, "/api/v1/providers/?city=Bengaluru&state=Karnataka"),
            ("manager_opportunities", self.provider_client, "/api/v1/provider/opportunities/"),
            ("manager_invitations", self.provider_client, "/api/v1/provider/invitations/"),
            ("quotation_comparison", self.customer_client, "/api/v1/customer/quotations/"),
            ("commitment_list", self.customer_client, "/api/v1/commitments/?page_size=100"),
        ]
        measurements = {}
        for name, client, path in requests:
            start = perf_counter()
            with CaptureQueriesContext(connection) as queries:
                response = client.get(path)
            measurements[name] = (len(queries), len(response.content), perf_counter() - start)
            self.assertIn(response.status_code, (200, 204), f"{name}: {response.content}")
            self.assertLess(len(queries), 100)
        print(f"B11 endpoint measurements: {measurements}")
