from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.core.locations import (
    get_all_states,
    get_cities_for_state,
    is_valid_state_city,
    lookup_pincode,
)


class LocationIntelligenceTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_get_all_states_returns_36_states_and_uts(self):
        states = get_all_states()
        self.assertEqual(len(states), 36)
        self.assertIn("Karnataka", states)
        self.assertIn("Maharashtra", states)
        self.assertIn("Delhi", states)
        self.assertIn("Tamil Nadu", states)
        self.assertEqual(states, sorted(states))

    def test_get_cities_for_state(self):
        karnataka_cities = get_cities_for_state("Karnataka")
        self.assertTrue(len(karnataka_cities) > 10)
        self.assertIn("Bengaluru", karnataka_cities)
        self.assertIn("Mysuru", karnataka_cities)
        self.assertIn("Mangaluru", karnataka_cities)

        # Case-insensitive
        maharashtra_cities = get_cities_for_state("maharashtra")
        self.assertIn("Mumbai", maharashtra_cities)
        self.assertIn("Pune", maharashtra_cities)

        # Unknown state
        self.assertEqual(get_cities_for_state("UnknownState"), [])

    def test_is_valid_state_city(self):
        self.assertTrue(is_valid_state_city("Karnataka", "Bengaluru"))
        self.assertTrue(is_valid_state_city("Maharashtra", "Pune"))
        self.assertTrue(is_valid_state_city("Karnataka", "Other"))
        self.assertFalse(is_valid_state_city("Karnataka", "InvalidCityNameXYZ"))

    def test_lookup_pincode_embedded_bengaluru(self):
        res = lookup_pincode("560001")
        self.assertTrue(res["found"])
        self.assertEqual(res["pincode"], "560001")
        self.assertEqual(res["state"], "Karnataka")
        self.assertEqual(res["city"], "Bengaluru")
        self.assertIn("Bangalore G.P.O.", res["localities"])
        self.assertIn("Vidhana Soudha", res["localities"])

    def test_lookup_pincode_embedded_mumbai(self):
        res = lookup_pincode("400001")
        self.assertTrue(res["found"])
        self.assertEqual(res["pincode"], "400001")
        self.assertEqual(res["state"], "Maharashtra")
        self.assertEqual(res["city"], "Mumbai")
        self.assertIn("Fort", res["localities"])

    def test_lookup_pincode_invalid_format(self):
        # Shorter than 6 digits
        res = lookup_pincode("5600")
        self.assertFalse(res["found"])
        self.assertIn("valid six-digit", res["error"])

        # Non-numeric
        res = lookup_pincode("56000A")
        self.assertFalse(res["found"])

        # Starts with zero
        res = lookup_pincode("012345")
        self.assertFalse(res["found"])

    def test_api_endpoints(self):
        # 1. States endpoint
        resp = self.client.get("/api/v1/locations/states/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data["states"]), 36)

        # 2. Cities endpoint
        resp = self.client.get("/api/v1/locations/cities/?state=Karnataka")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("Bengaluru", resp.data["cities"])

        # 3. Cities without state param returns 400
        resp = self.client.get("/api/v1/locations/cities/")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. PIN lookup endpoint
        resp = self.client.get("/api/v1/locations/pincode/560001/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(resp.data["found"])
        self.assertEqual(resp.data["city"], "Bengaluru")
