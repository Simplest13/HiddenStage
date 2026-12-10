from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.testutils import make_provider
from apps.profiles.models import (
    BusinessOrganizationType,
    BusinessRepresentative,
    ProviderProfile,
    RepresentativeRole,
    VerificationStatus,
)


class Batch04AgencyDiscoveryTests(TestCase):
    def setUp(self):
        cache.clear()
        self.eligible = make_provider("eligible-agency@example.com")
        self.ineligible = make_provider("unclassified-provider@example.com")
        eligible = ProviderProfile.objects.get(user=self.eligible)
        eligible.verification_status = VerificationStatus.VERIFIED
        eligible.save(update_fields=["verification_status"])
        unclassified = ProviderProfile.objects.get(user=self.ineligible)
        unclassified.business.organization_type = BusinessOrganizationType.UNCLASSIFIED
        unclassified.business.save(update_fields=["organization_type"])
        self.historical = make_provider("historical-agency@example.com")
        historical = ProviderProfile.objects.get(user=self.historical)
        historical.verification_status = VerificationStatus.VERIFIED
        historical.save(update_fields=["verification_status"])
        historical.business.organization_type = BusinessOrganizationType.UNCLASSIFIED
        historical.business.save(update_fields=["organization_type"])
        BusinessRepresentative.objects.create(
            business=historical.business,
            user=self.historical,
            role=RepresentativeRole.PRIMARY,
            is_active=True,
            scopes=["profile.manage", "services.manage"],
        )

    def test_directory_contains_only_published_event_agencies(self):
        response = APIClient().get("/api/v1/directory/providers/")
        self.assertEqual(response.status_code, 200)
        ids = {str(item["id"]) for item in response.data}
        self.assertIn(str(ProviderProfile.objects.get(user=self.eligible).id), ids)
        self.assertIn(str(ProviderProfile.objects.get(user=self.historical).id), ids)
        self.assertNotIn(str(ProviderProfile.objects.get(user=self.ineligible).id), ids)

    def test_unclassified_manager_without_authoritative_identity_is_excluded(self):
        response = APIClient().get("/api/v1/directory/providers/")
        ids = {str(item["id"]) for item in response.data}
        self.assertNotIn(str(ProviderProfile.objects.get(user=self.ineligible).id), ids)

    def test_private_or_ineligible_detail_is_not_public(self):
        profile = ProviderProfile.objects.get(user=self.eligible)
        profile.is_public = False
        profile.save(update_fields=["is_public"])
        response = APIClient().get(f"/api/v1/providers/{profile.id}/")
        self.assertEqual(response.status_code, 404)

    def test_directory_and_detail_do_not_expose_pin_or_contact_links(self):
        profile = ProviderProfile.objects.get(user=self.eligible)
        profile.website = "https://private.example.com"
        profile.instagram = "private-handle"
        profile.contact = "+919999999999"
        profile.save(update_fields=["website", "instagram", "contact"])

        directory = APIClient().get("/api/v1/directory/providers/")
        item = next(row for row in directory.data if str(row["id"]) == str(profile.id))
        self.assertEqual(item["pin_code"], "")

        detail = APIClient().get(f"/api/v1/providers/{profile.id}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data["contact"], "")
        self.assertIsNone(detail.data["website"])
        self.assertIsNone(detail.data["instagram"])
