from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import UserRole
from apps.profiles.models import (
    ManagerOperatingCity,
    ProviderCoverage,
    ProviderKind,
    ProviderProfile,
    ProviderService,
    ServiceCategory,
)

User = get_user_model()


class ManagerOperatingCityModelTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="manager@example.com",
            password="testpassword123",
            role=UserRole.PROVIDER,
            full_name="Manager Sharma",
        )
        self.profile = ProviderProfile.objects.create(
            user=self.user,
            display_name="Sharma Event Agency",
            kind=ProviderKind.MANAGER,
            contact="+919876543210",
        )
        self.category, _ = ServiceCategory.objects.get_or_create(
            code="planning", defaults={"name": "Planning", "sort_order": 1, "is_active": True}
        )
        self.service = ProviderService.objects.create(
            provider=self.profile, category=self.category, is_active=True
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_first_city_automatically_becomes_primary(self):
        city1 = ManagerOperatingCity.objects.create(
            provider=self.profile,
            city="Bengaluru",
            state="Karnataka",
        )
        self.assertTrue(city1.is_primary)

        # Adding a second city without is_primary does not make it primary
        city2 = ManagerOperatingCity.objects.create(
            provider=self.profile,
            city="Mysuru",
            state="Karnataka",
        )
        city1.refresh_from_db()
        self.assertTrue(city1.is_primary)
        self.assertFalse(city2.is_primary)

    def test_setting_new_primary_clears_previous_primary(self):
        city1 = ManagerOperatingCity.objects.create(
            provider=self.profile,
            city="Bengaluru",
            state="Karnataka",
            is_primary=True,
        )
        city2 = ManagerOperatingCity.objects.create(
            provider=self.profile,
            city="Hyderabad",
            state="Telangana",
            is_primary=True,
        )
        city1.refresh_from_db()
        city2.refresh_from_db()
        self.assertFalse(city1.is_primary)
        self.assertTrue(city2.is_primary)

    def test_unique_constraint_prevents_duplicate_city(self):
        ManagerOperatingCity.objects.create(
            provider=self.profile,
            city="Bengaluru",
            state="Karnataka",
        )
        with self.assertRaises(IntegrityError):
            ManagerOperatingCity.objects.create(
                provider=self.profile,
                city="Bengaluru",
                state="Karnataka",
            )

    def test_fallback_to_provider_coverage(self):
        # When no explicit operating cities exist, get_operating_cities falls back to coverage
        ProviderCoverage.objects.create(
            provider=self.profile,
            pin_code="560001",
            locality="Vidhana Soudha",
            city="Bengaluru",
            state="Karnataka",
        )
        ProviderCoverage.objects.create(
            provider=self.profile,
            pin_code="570001",
            locality="Agrahara",
            city="Mysuru",
            state="Karnataka",
        )
        fallback_cities = self.profile.get_operating_cities()
        self.assertEqual(len(fallback_cities), 2)
        city_names = [c["city"] for c in fallback_cities]
        self.assertIn("Bengaluru", city_names)
        self.assertIn("Mysuru", city_names)
        self.assertTrue(fallback_cities[0]["is_primary"])

        # When explicit operating cities are added, fallback is no longer used
        ManagerOperatingCity.objects.create(
            provider=self.profile,
            city="Mumbai",
            state="Maharashtra",
            is_primary=True,
        )
        explicit_cities = self.profile.get_operating_cities()
        self.assertEqual(len(explicit_cities), 1)
        self.assertEqual(explicit_cities[0]["city"], "Mumbai")

    def test_api_list_create_delete_primary(self):
        # 1. Create operating city via API
        resp = self.client.post(
            "/api/v1/me/provider-operating-cities/",
            {"city": "Bengaluru", "state": "Karnataka"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertTrue(resp.data["is_primary"])
        city1_id = resp.data["id"]

        # 2. Add second city
        resp = self.client.post(
            "/api/v1/me/provider-operating-cities/",
            {"city": "Mysuru", "state": "Karnataka"},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        city2_id = resp.data["id"]

        # 3. List operating cities
        resp = self.client.get("/api/v1/me/provider-operating-cities/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 2)

        # 4. Set city2 as primary
        resp = self.client.post(
            f"/api/v1/me/provider-operating-cities/{city2_id}/primary/"
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(resp.data["is_primary"])

        # Verify city1 is now not primary
        resp = self.client.get("/api/v1/me/provider-operating-cities/")
        c1 = next(c for c in resp.data if c["id"] == city1_id)
        c2 = next(c for c in resp.data if c["id"] == city2_id)
        self.assertFalse(c1["is_primary"])
        self.assertTrue(c2["is_primary"])

        # 5. Delete primary city promotes remaining city to primary
        resp = self.client.delete(
            f"/api/v1/me/provider-operating-cities/{city2_id}/"
        )
        self.assertEqual(resp.status_code, status.HTTP_204_NO_CONTENT)
        resp = self.client.get("/api/v1/me/provider-operating-cities/")
        self.assertEqual(len(resp.data), 1)
        self.assertTrue(resp.data[0]["is_primary"])
        self.assertEqual(resp.data[0]["id"], city1_id)
