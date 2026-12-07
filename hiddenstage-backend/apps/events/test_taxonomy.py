from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.core.testutils import make_customer
from apps.events.models import EventCategory, Market


class TaxonomyApiTests(TestCase):
    def setUp(self):
        self.customer = make_customer("taxonomy@example.com")
        self.client = APIClient()
        self.client.force_authenticate(self.customer)

    def payload(self, **overrides):
        value = {
            "name": "Leadership summit",
            "event_type": "Leadership Summit",
            "event_category": "LEADERSHIP_SUMMIT",
            "event_date": (timezone.localdate() + timedelta(days=30)).isoformat(),
            "start_time": "09:00",
            "end_time": "17:00",
            "guest_count": 50,
            "pin_code": "560001",
            "locality": "MG Road",
            "city": "Bengaluru",
            "state": "Karnataka",
            "requirements": [{"category": "planning", "title": "Event agency"}],
        }
        value.update(overrides)
        return value

    def test_public_taxonomy_exposes_corporate_only(self):
        markets = self.client.get("/api/v1/catalog/markets/")
        categories = self.client.get("/api/v1/catalog/event-categories/")
        future = self.client.get("/api/v1/catalog/event-categories/?market=SHAADI")
        self.assertEqual(markets.status_code, 200)
        self.assertEqual([item["code"] for item in markets.data], ["CORPORATE"])
        self.assertEqual(categories.status_code, 200)
        self.assertEqual(len(categories.data), 30)
        self.assertEqual(future.data, [])

    def test_seed_records_are_stable_and_scoped(self):
        corporate = Market.objects.get(code="CORPORATE")
        self.assertEqual(EventCategory.objects.filter(market=corporate).count(), 30)
        self.assertEqual(
            EventCategory.objects.filter(market=corporate, code="LEADERSHIP_SUMMIT").values_list(
                "experience_key", flat=True
            ).get(),
            "EXECUTIVE",
        )
        self.assertEqual(EventCategory.objects.filter(market__code="SHAADI").count(), 0)

    def test_new_event_requires_enabled_normalized_category(self):
        valid = self.client.post("/api/v1/events/", self.payload(), format="json")
        missing = self.client.post("/api/v1/events/", self.payload(event_category=None), format="json")
        disabled = self.client.post("/api/v1/events/", self.payload(event_category="UNKNOWN"), format="json")
        self.assertEqual(valid.status_code, 201, valid.content)
        self.assertEqual(valid.data["event_category_code"], "LEADERSHIP_SUMMIT")
        self.assertIn("event_category", missing.data)
        self.assertIn("event_category", disabled.data)

    def test_unsupported_service_category_is_rejected_at_event_write(self):
        response = self.client.post(
            "/api/v1/events/",
            self.payload(requirements=[{"category": "food-and-drink", "title": "Catering"}]),
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("requirements", response.data)
