from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.testutils import make_customer, make_event, make_provider
from apps.matching.services import discover_providers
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


class EventMatchingEligibilityTests(TestCase):
    def test_customer_matching_uses_published_agency_eligibility(self):
        customer = make_customer("matching-customer@example.com")
        event = make_event(customer)
        eligible = make_provider("matching-eligible@example.com")
        private = make_provider("matching-private@example.com")
        ProviderProfile.objects.filter(user__in=[eligible, private]).update(
            verification_status=VerificationStatus.VERIFIED
        )
        private_profile = ProviderProfile.objects.get(user=private)
        private_profile.is_public = False
        private_profile.save(update_fields=["is_public"])

        unclassified = make_provider("matching-unclassified@example.com")
        unclassified_profile = ProviderProfile.objects.get(user=unclassified)
        unclassified_profile.verification_status = VerificationStatus.VERIFIED
        unclassified_profile.save(update_fields=["verification_status"])
        unclassified_profile.business.organization_type = BusinessOrganizationType.UNCLASSIFIED
        unclassified_profile.business.save(update_fields=["organization_type"])

        matches = discover_providers(event=event, requester=customer)
        matched_ids = {item["provider"].user_id for item in matches}

        self.assertIn(eligible.id, matched_ids)
        self.assertNotIn(private.id, matched_ids)
        self.assertNotIn(unclassified.id, matched_ids)

    def test_event_matching_payload_has_no_customer_contact_or_venue_address(self):
        customer = make_customer("matching-privacy-customer@example.com")
        event = make_event(
            customer,
            venue_name="Confidential Boardroom",
            venue_address="Private address not for discovery",
        )
        provider = make_provider("matching-privacy-provider@example.com")
        ProviderProfile.objects.filter(user=provider).update(
            verification_status=VerificationStatus.VERIFIED
        )

        client = APIClient()
        client.force_authenticate(customer)
        response = client.get(f"/api/v1/providers/?event={event.id}")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["user_id"] for row in response.data], [str(provider.id)])
        row = response.data[0]
        self.assertNotIn("contact", row)
        self.assertNotIn("venue_name", row)
        self.assertNotIn("venue_address", row)
