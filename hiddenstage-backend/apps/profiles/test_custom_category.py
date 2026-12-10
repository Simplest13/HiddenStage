from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.testutils import make_user
from apps.profiles.models import ServiceCategory

CUSTOM_CATEGORY_URL = "/api/v1/catalog/categories/custom/"
CATEGORIES_URL = "/api/v1/catalog/categories/"


class CustomCategoryCreateViewTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.user = make_user("provider_cat@test.com", role="PROVIDER")
        self.client.force_authenticate(user=self.user)

    def tearDown(self):
        cache.clear()

    def test_create_custom_category_success(self):
        response = self.client.post(
            CUSTOM_CATEGORY_URL,
            {"name": "Drone Cinematography", "description": "Aerial video and photo coverage"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["name"], "Drone Cinematography")
        self.assertEqual(response.data["code"], "drone-cinematography")
        self.assertEqual(response.data["description"], "Aerial video and photo coverage")
        self.assertTrue(response.data["is_custom"])

        cat = ServiceCategory.objects.get(code="drone-cinematography")
        self.assertEqual(cat.created_by, self.user)
        self.assertTrue(cat.is_active)

    def test_create_existing_active_category_returns_200(self):
        ServiceCategory.objects.create(
            code="traditional-music",
            name="Traditional Music",
            is_active=True,
            is_custom=True,
        )
        response = self.client.post(
            CUSTOM_CATEGORY_URL,
            {"name": "Traditional Music"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["code"], "traditional-music")

    def test_create_existing_inactive_category_reactivates_and_returns_200(self):
        ServiceCategory.objects.create(
            code="pyrotechnics",
            name="Pyrotechnics",
            is_active=False,
            is_custom=True,
        )
        response = self.client.post(
            CUSTOM_CATEGORY_URL,
            {"name": "Pyrotechnics"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["code"], "pyrotechnics")

        cat = ServiceCategory.objects.get(code="pyrotechnics")
        self.assertTrue(cat.is_active)

    def test_validation_errors(self):
        # Empty name
        res1 = self.client.post(CUSTOM_CATEGORY_URL, {"name": ""}, format="json")
        self.assertEqual(res1.status_code, 400)

        # Name too short (< 2 characters)
        res2 = self.client.post(CUSTOM_CATEGORY_URL, {"name": "A"}, format="json")
        self.assertEqual(res2.status_code, 400)

    def test_unauthenticated_request_rejected(self):
        unauth_client = APIClient()
        response = unauth_client.post(
            CUSTOM_CATEGORY_URL,
            {"name": "Magic Show"},
            format="json",
        )
        self.assertIn(response.status_code, [401, 403])

    def test_category_listed_in_public_categories_endpoint(self):
        self.client.post(
            CUSTOM_CATEGORY_URL,
            {"name": "Fireworks and Lasers"},
            format="json",
        )
        res = self.client.get(CATEGORIES_URL)
        self.assertEqual(res.status_code, 200)
        codes = [c["code"] for c in res.data]
        self.assertIn("fireworks-and-lasers", codes)
