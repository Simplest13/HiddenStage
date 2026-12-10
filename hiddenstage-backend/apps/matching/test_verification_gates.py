"""Provider verification is required at every public eligibility boundary."""

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.testutils import make_customer, make_event, make_provider
from apps.profiles.models import ProviderKind, ProviderProfile, VerificationStatus


class VerificationEligibilityTests(TestCase):
    def test_unverified_manager_is_hidden_from_public_directory_and_detail(self):
        provider = make_provider("unverified-manager@example.com")
        profile = ProviderProfile.objects.get(user=provider)
        profile.kind = ProviderKind.MANAGER
        profile.verification_status = VerificationStatus.PENDING
        profile.save(update_fields=["kind", "verification_status"])
        cache.clear()

        directory = APIClient().get("/api/v1/directory/providers/")
        self.assertEqual(directory.status_code, 200)
        self.assertNotIn(str(profile.id), {str(item["id"]) for item in directory.data})

        detail = APIClient().get(f"/api/v1/providers/{profile.id}/")
        self.assertEqual(detail.status_code, 404)

    def test_unverified_manager_has_no_city_opportunities(self):
        customer = make_customer("eligibility-customer@example.com")
        provider = make_provider("pending-manager@example.com")
        profile = ProviderProfile.objects.get(user=provider)
        profile.kind = ProviderKind.MANAGER
        profile.verification_status = VerificationStatus.PENDING
        profile.save(update_fields=["kind", "verification_status"])
        make_event(customer)

        client = APIClient()
        client.force_authenticate(provider)
        response = client.get("/api/v1/manager/city-requests/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, [])
