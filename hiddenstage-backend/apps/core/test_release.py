from django.test import SimpleTestCase
from unittest.mock import patch
from rest_framework.test import APIClient

from apps.core.release import (
    CORPORATE_MARKET,
    feature_enabled,
    public_provider_kind_enabled,
    public_release_config,
    validate_release_config,
)


class ReleasePolicyTests(SimpleTestCase):
    def test_policy_is_corporate_only_and_safe_by_default(self):
        config = public_release_config()
        self.assertEqual(config["default_market"], CORPORATE_MARKET)
        self.assertEqual(config["enabled_public_markets"], (CORPORATE_MARKET,))
        self.assertEqual(
            config["corporate_experiences"],
            ("EXECUTIVE", "BRAND_ACTIVATION", "GALA", "EXPO", "CONNECT", "INNOVATION"),
        )
        self.assertFalse(feature_enabled("automated_payments"))
        self.assertFalse(feature_enabled("customer_manager_connections"))
        self.assertFalse(feature_enabled("public_parent_vibe_switching"))

    def test_invalid_provider_kinds_are_not_public_marketplace_identities(self):
        self.assertTrue(public_provider_kind_enabled("MANAGER"))
        self.assertFalse(public_provider_kind_enabled("ASSOCIATED_SERVICE_PROVIDER"))
        self.assertFalse(public_provider_kind_enabled("WORKER"))
        self.assertFalse(public_provider_kind_enabled("TALENT"))

    def test_secure_connections_local_override_requires_local_runtime(self):
        with patch.dict("os.environ", {"HIDDENSTAGE_LOCAL_SECURE_CONNECTIONS": "1", "HIDDENSTAGE_LOCAL_RUNTIME": "0"}):
            self.assertFalse(feature_enabled("secure_customer_manager_connections"))
        with patch.dict("os.environ", {"HIDDENSTAGE_LOCAL_SECURE_CONNECTIONS": "1", "HIDDENSTAGE_LOCAL_RUNTIME": "1"}):
            self.assertTrue(feature_enabled("secure_customer_manager_connections"))

    def test_policy_validates(self):
        validate_release_config()

    def test_public_endpoint_exposes_typed_release_policy(self):
        response = APIClient().get("/api/v1/release-config/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["default_market"], CORPORATE_MARKET)
        self.assertNotIn("secret", response.data)
