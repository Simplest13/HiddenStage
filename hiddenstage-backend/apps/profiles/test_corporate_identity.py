"""Corporate customer organization ownership and onboarding contract tests."""

from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.testutils import make_customer, make_user
from apps.profiles.models import (
    Business,
    BusinessOrganizationType,
    BusinessRepresentative,
    CustomerProfile,
)


PROFILE = "/api/v1/me/customer-profile/"


def corporate_payload(**overrides):
    payload = {
        "pin_code": "560001",
        "locality": "MG Road",
        "city": "Bengaluru",
        "state": "Karnataka",
        "organization": {
            "name": "Acme Technologies",
            "description": "Corporate events team",
            "industry": "Technology and IT",
            "company_size": "51-200",
            "website": "https://acme.example.com",
            "pin_code": "560001",
            "locality": "MG Road",
            "city": "Bengaluru",
            "state": "Karnataka",
        },
        "representative": {
            "designation": "People Operations Lead",
            "department": "Human Resources",
        },
    }
    payload.update(overrides)
    return payload


class CorporateIdentityApiTests(TestCase):
    def setUp(self):
        self.user = make_user("corporate@example.com", role="CUSTOMER")
        self.user.phone = "9812345678"
        self.user.save(update_fields=["phone"])
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_creates_organization_and_primary_representative_atomically(self):
        response = self.client.put(PROFILE, corporate_payload(), format="json")
        self.assertEqual(response.status_code, 200, response.content)
        profile = CustomerProfile.objects.select_related("business").get(user=self.user)
        self.assertEqual(profile.business.organization_type, BusinessOrganizationType.CUSTOMER_ORGANIZATION)
        representative = BusinessRepresentative.objects.get(business=profile.business, user=self.user)
        self.assertEqual(representative.role, "PRIMARY")
        self.assertEqual(representative.designation, "People Operations Lead")
        self.assertTrue(response.data["completion_state"]["corporate_complete"])
        self.assertEqual(response.data["authorized_representative"]["email"], self.user.email)

    def test_repeated_onboarding_updates_one_owned_organization(self):
        self.assertEqual(self.client.put(PROFILE, corporate_payload(), format="json").status_code, 200)
        first = CustomerProfile.objects.get(user=self.user).business_id
        changed = corporate_payload()
        changed["organization"]["name"] = "Acme Group"
        self.assertEqual(self.client.put(PROFILE, changed, format="json").status_code, 200)
        profile = CustomerProfile.objects.get(user=self.user)
        self.assertEqual(profile.business_id, first)
        self.assertEqual(Business.objects.count(), 1)
        self.assertEqual(BusinessRepresentative.objects.count(), 1)
        self.assertEqual(profile.business.name, "Acme Group")

    def test_client_cannot_attach_existing_organization(self):
        other = make_customer("other-corporate@example.com")
        business = Business.objects.create(
            name="Other Organization",
            industry="Manufacturing",
            organization_type=BusinessOrganizationType.CUSTOMER_ORGANIZATION,
        )
        BusinessRepresentative.objects.create(
            business=business,
            user=other,
            role="PRIMARY",
            designation="Director",
            department="Operations",
        )
        payload = corporate_payload()
        payload["organization"]["id"] = str(business.id)
        response = self.client.put(PROFILE, payload, format="json")
        self.assertEqual(response.status_code, 400, response.content)
        self.assertFalse(CustomerProfile.objects.filter(user=self.user, business=business).exists())

    def test_partial_save_and_resume_reports_missing_fields(self):
        response = self.client.patch(
            PROFILE,
            {"organization": {"name": "Acme Technologies"}},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertFalse(response.data["completion_state"]["corporate_complete"])
        self.assertIn("industry", response.data["missing_required_fields"])
        self.assertIn("designation", response.data["missing_required_fields"])

    def test_location_only_historical_profile_remains_readable(self):
        CustomerProfile.objects.create(
            user=self.user,
            pin_code="560001",
            locality="MG Road",
            city="Bengaluru",
            state="Karnataka",
        )
        response = self.client.get(PROFILE)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.data["completion_state"]["location_complete"])
        self.assertFalse(response.data["completion_state"]["corporate_complete"])
        self.assertIsNone(response.data["organization"])

    def test_account_contact_fields_are_read_only(self):
        response = self.client.put(
            PROFILE,
            corporate_payload(full_name="Imposter", email="imposter@example.com", phone="9999999999"),
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.user.refresh_from_db()
        self.assertEqual(self.user.full_name, "Test Customer")
        self.assertEqual(self.user.email, "corporate@example.com")
