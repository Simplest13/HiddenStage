from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import UserRole
from apps.events.models import Event, EventCategory, RequirementStatus, ServiceRequirement, EventStatus, Market
from apps.matching.services import manager_city_requests
from apps.profiles.models import (
    Business,
    BusinessOrganizationType,
    ManagerOperatingCity,
    ProviderKind,
    ProviderProfile,
    ProviderService,
    ServiceCategory,
    VerificationStatus,
)

User = get_user_model()


class ManagerCityDiscoveryTests(TestCase):
    def setUp(self):
        self.today = timezone.localdate()
        self.tomorrow = self.today + timedelta(days=1)
        self.next_week = self.today + timedelta(days=7)
        self.past_date = self.today - timedelta(days=5)

        # Categories
        self.cat_catering, _ = ServiceCategory.objects.get_or_create(
            code="planning", defaults={"name": "Planning", "sort_order": 1, "is_active": True}
        )
        self.cat_decor, _ = ServiceCategory.objects.get_or_create(
            code="videography", defaults={"name": "Videography", "sort_order": 2, "is_active": True}
        )
        market, _ = Market.objects.get_or_create(code="CORPORATE", defaults={"name": "Corporate"})
        self.event_category, _ = EventCategory.objects.get_or_create(
            market=market,
            code="CONFERENCE",
            defaults={"name": "Conference", "experience_key": "EXECUTIVE"},
        )

        # Customer
        self.customer = User.objects.create_user(
            email="customer@example.com",
            password="testpass123",
            role=UserRole.CUSTOMER,
            full_name="Aarav Organiser",
            phone="+919876543210",
        )

        # Manager A: Operates in Bengaluru, Mysuru, Hyderabad
        self.user_a = User.objects.create_user(
            email="manager_a@example.com",
            password="testpass123",
            role=UserRole.PROVIDER,
            full_name="Manager A",
        )
        self.profile_a = ProviderProfile.objects.create(
            user=self.user_a,
            display_name="Bangalore Events Hub",
            kind=ProviderKind.MANAGER,
            contact="+919111111111",
            completed_at=timezone.now(),
            verification_status=VerificationStatus.VERIFIED,
            business=Business.objects.create(
                name="Bangalore Events Hub",
                organization_type=BusinessOrganizationType.EVENT_AGENCY,
            ),
        )
        ProviderService.objects.create(provider=self.profile_a, category=self.cat_catering, is_active=True)
        ManagerOperatingCity.objects.create(provider=self.profile_a, city="Bengaluru", state="Karnataka", is_primary=True)
        ManagerOperatingCity.objects.create(provider=self.profile_a, city="Mysuru", state="Karnataka")
        ManagerOperatingCity.objects.create(provider=self.profile_a, city="Hyderabad", state="Telangana")

        # Manager B: Operates in Mumbai
        self.user_b = User.objects.create_user(
            email="manager_b@example.com",
            password="testpass123",
            role=UserRole.PROVIDER,
            full_name="Manager B",
        )
        self.profile_b = ProviderProfile.objects.create(
            user=self.user_b,
            display_name="Bombay Event Co",
            kind=ProviderKind.MANAGER,
            contact="+919222222222",
            completed_at=timezone.now(),
            verification_status=VerificationStatus.VERIFIED,
            business=Business.objects.create(
                name="Bombay Event Co",
                organization_type=BusinessOrganizationType.EVENT_AGENCY,
            ),
        )
        ProviderService.objects.create(provider=self.profile_b, category=self.cat_catering, is_active=True)
        ManagerOperatingCity.objects.create(provider=self.profile_b, city="Mumbai", state="Maharashtra", is_primary=True)

        # Event 1: Bengaluru, Active & Submitted
        self.event_blr = Event.objects.create(
            customer=self.customer,
            name="Bengaluru Tech Gala",
            event_type="Corporate",
            event_category=self.event_category,
            description="Annual corporate banquet",
            event_date=self.tomorrow,
            start_time="18:00",
            end_time="22:00",
            guest_count=150,
            pin_code="560001",
            locality="Vidhana Soudha",
            city="Bengaluru",
            state="Karnataka",
            venue_name="Grand Taj Hall",
            venue_address="12 Palace Road, Confidential",
            status=EventStatus.SUBMITTED,
            submitted_at=timezone.now(),
        )
        ServiceRequirement.objects.create(
            event=self.event_blr,
            category=self.cat_catering,
            title="Buffet Dinner for 150",
            budget_paise=15000000,  # ₹1,50,000
        )

        # Event 2: Mysuru, Active & Submitted
        self.event_mys = Event.objects.create(
            customer=self.customer,
            name="Mysuru Royal Wedding Reception",
            event_type="Wedding",
            event_category=self.event_category,
            description="Traditional wedding reception",
            event_date=self.next_week,
            start_time="10:00",
            end_time="16:00",
            guest_count=300,
            pin_code="570001",
            locality="Agrahara",
            city="Mysuru",
            state="Karnataka",
            venue_name="Mysore Palace Grounds",
            venue_address="Secret Palace Lane",
            status=EventStatus.SUBMITTED,
            submitted_at=timezone.now(),
        )
        ServiceRequirement.objects.create(
            event=self.event_mys,
            category=self.cat_decor,
            title="Stage Decoration",
            budget_paise=5000000,  # ₹50,000
        )

        # Event 3: Mumbai, Active & Submitted
        self.event_mum = Event.objects.create(
            customer=self.customer,
            name="Mumbai Film Premiere Afterparty",
            event_type="Party",
            event_category=self.event_category,
            description="VIP rooftop celebration",
            event_date=self.next_week,
            start_time="20:00",
            end_time="23:30",
            guest_count=80,
            pin_code="400001",
            locality="Fort",
            city="Mumbai",
            state="Maharashtra",
            venue_name="Bandra Sky Lounge",
            venue_address="Private Penthouse, Mumbai",
            status=EventStatus.SUBMITTED,
            submitted_at=timezone.now(),
        )
        ServiceRequirement.objects.create(
            event=self.event_mum,
            category=self.cat_catering,
            title="Cocktails & Canapes",
            budget_paise=20000000,
        )

        # Event 4: Bengaluru, Draft (must not be visible to anyone)
        self.event_draft = Event.objects.create(
            customer=self.customer,
            name="Bengaluru Draft Birthday",
            event_type="Birthday",
            event_category=self.event_category,
            event_date=self.tomorrow,
            start_time="12:00",
            end_time="15:00",
            guest_count=20,
            pin_code="560001",
            locality="Vidhana Soudha",
            city="Bengaluru",
            state="Karnataka",
            status=EventStatus.DRAFT,
        )

        # Event 5: Bengaluru, Past Date (must not be visible)
        self.event_past = Event.objects.create(
            customer=self.customer,
            name="Bengaluru Past Festival",
            event_type="Festival",
            event_category=self.event_category,
            event_date=self.past_date,
            start_time="10:00",
            end_time="18:00",
            guest_count=50,
            pin_code="560001",
            locality="Vidhana Soudha",
            city="Bengaluru",
            state="Karnataka",
            status=EventStatus.SUBMITTED,
            submitted_at=timezone.now() - timedelta(days=10),
        )

        # Event 6: Delhi, Active & Submitted (neither manager operates in Delhi)
        self.event_delhi = Event.objects.create(
            customer=self.customer,
            name="Delhi Art Exhibition",
            event_type="Exhibition",
            event_category=self.event_category,
            event_date=self.tomorrow,
            start_time="09:00",
            end_time="18:00",
            guest_count=100,
            pin_code="110001",
            locality="Connaught Place",
            city="Delhi",
            state="Delhi",
            status=EventStatus.SUBMITTED,
            submitted_at=timezone.now(),
        )

    def test_manager_a_discovers_bengaluru_and_mysuru_only(self):
        results = manager_city_requests(self.user_a)
        result_ids = [r["id"] for r in results]

        self.assertIn(self.event_blr.id, result_ids)
        self.assertIn(self.event_mys.id, result_ids)
        self.assertNotIn(self.event_mum.id, result_ids)
        self.assertNotIn(self.event_draft.id, result_ids)
        self.assertNotIn(self.event_past.id, result_ids)
        self.assertNotIn(self.event_delhi.id, result_ids)

    def test_manager_b_discovers_mumbai_only(self):
        results = manager_city_requests(self.user_b)
        result_ids = [r["id"] for r in results]

        self.assertIn(self.event_mum.id, result_ids)
        self.assertNotIn(self.event_blr.id, result_ids)
        self.assertNotIn(self.event_mys.id, result_ids)
        self.assertNotIn(self.event_draft.id, result_ids)
        self.assertNotIn(self.event_past.id, result_ids)
        self.assertNotIn(self.event_delhi.id, result_ids)

    def test_privacy_enforcement_masks_customer_confidential_data(self):
        results = manager_city_requests(self.user_a)
        event_blr_data = next(r for r in results if r["id"] == self.event_blr.id)

        # Public permitted fields are present
        self.assertEqual(event_blr_data["name"], "Bengaluru Tech Gala")
        self.assertEqual(event_blr_data["city"], "Bengaluru")
        self.assertEqual(event_blr_data["locality"], "Vidhana Soudha")
        self.assertEqual(event_blr_data["guest_count"], 150)
        self.assertEqual(len(event_blr_data["requirements"]), 1)

        # STRICT PRIVACY: Private customer data must NEVER be present in the opportunity payload
        self.assertNotIn("customer_name", event_blr_data)
        self.assertNotIn("customer_phone", event_blr_data)
        self.assertNotIn("customer_email", event_blr_data)
        self.assertNotIn("venue_name", event_blr_data)
        self.assertNotIn("venue_address", event_blr_data)

    def test_filtering_and_sorting(self):
        # Filter by city
        blr_results = manager_city_requests(self.user_a, {"city": "Bengaluru"})
        self.assertEqual(len(blr_results), 1)
        self.assertEqual(blr_results[0]["id"], self.event_blr.id)

        # Filter by event type
        wedding_results = manager_city_requests(self.user_a, {"event_type": "Wedding"})
        self.assertEqual(len(wedding_results), 1)
        self.assertEqual(wedding_results[0]["id"], self.event_mys.id)

        # Filter by service category
        catering_results = manager_city_requests(self.user_a, {"category": "planning"})
        self.assertEqual(len(catering_results), 1)
        self.assertEqual(catering_results[0]["id"], self.event_blr.id)

    def test_api_manager_city_requests_endpoint(self):
        client = APIClient()
        client.force_authenticate(user=self.user_a)

        resp = client.get("/api/v1/manager/city-requests/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        ids = [item["id"] for item in resp.data]
        self.assertIn(str(self.event_blr.id), ids)
        self.assertIn(str(self.event_mys.id), ids)
        self.assertNotIn(str(self.event_mum.id), ids)

        # Test filter via query params
        resp = client.get("/api/v1/manager/city-requests/?city=Bengaluru")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data), 1)
        self.assertEqual(resp.data[0]["id"], str(self.event_blr.id))
