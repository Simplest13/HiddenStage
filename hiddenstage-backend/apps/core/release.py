"""Backend-authoritative release policy for the procurement release.

This module is intentionally configuration-only.  It does not classify existing
records and it does not grant authorization based on client-provided flags.
"""

from copy import deepcopy
import os


CORPORATE_MARKET = "CORPORATE"
CORPORATE_EXPERIENCES = (
    "EXECUTIVE",
    "BRAND_ACTIVATION",
    "GALA",
    "EXPO",
    "CONNECT",
    "INNOVATION",
)

PUBLIC_MARKETS = (CORPORATE_MARKET,)
ALL_MARKETS = (
    CORPORATE_MARKET,
    "SHAADI",
    "CELEBRATION",
    "FESTIVAL",
    "CULTURAL",
    "CAMPUS",
)

CORPORATE_CATEGORY_CODES = (
    "CONFERENCE", "LEADERSHIP_SUMMIT", "BOARD_MEETING", "SEMINAR", "CORPORATE_TRAINING",
    "PRODUCT_LAUNCH", "BRAND_ACTIVATION", "PROMOTIONAL_CAMPAIGN", "ROADSHOW", "EXPERIENTIAL_MARKETING",
    "ANNUAL_DAY", "AWARDS_CEREMONY", "CORPORATE_DINNER", "RECOGNITION_EVENT", "COMPANY_ANNIVERSARY",
    "TRADE_SHOW", "EXHIBITION", "BUSINESS_EXPO", "NETWORKING_EVENT", "INDUSTRY_CONVENTION",
    "TEAM_BUILDING", "EMPLOYEE_ENGAGEMENT", "CORPORATE_RETREAT", "COMPANY_OFFSITE", "EMPLOYEE_FAMILY_DAY",
    "TECHNOLOGY_SUMMIT", "CORPORATE_HACKATHON", "INNOVATION_WORKSHOP", "DEVELOPER_CONFERENCE", "STARTUP_SHOWCASE",
)

# The existing service taxonomy has no first-class agency/AV labels. These are
# the only launch mappings considered sufficiently explicit for new public work.
PUBLIC_SERVICE_CATEGORY_CODES = (
    "planning",
    "music-and-performance",
    "dj-and-sound",
    "videography",
    "photography",
)

_PUBLIC_FEATURES = {
    "agency_discovery": True,
    "controlled_matching": True,
    # The current implementation is immediate-active and is therefore not safe
    # to expose until the connection-state batch is implemented.
    "customer_manager_connections": False,
    # Secure lifecycle is independently gated from the legacy immediate-active path.
    "secure_customer_manager_connections": False,
    "restricted_messaging": False,
    "itemized_quotations": True,
    "package_quotations": True,
    "full_event_awards": True,
    "service_line_awards": True,
    "commercial_confirmation": True,
    "associated_provider_networks": True,
    "automated_payments": False,
    "execution_management": False,
    "individual_provider_marketplace": False,
    "worker_marketplace": False,
    "talent_marketplace": False,
    "public_parent_vibe_switching": False,
}

_CONFIG = {
    "version": "2026-12-05.procurement.1",
    "default_market": CORPORATE_MARKET,
    "enabled_public_markets": (CORPORATE_MARKET,),
    "corporate_experiences": CORPORATE_EXPERIENCES,
    "enabled_public_event_categories": CORPORATE_CATEGORY_CODES,
    "public_service_category_codes": PUBLIC_SERVICE_CATEGORY_CODES,
    "public_features": _PUBLIC_FEATURES,
}


def validate_release_config() -> None:
    """Fail fast if a release policy edit violates its safe invariants."""
    if _CONFIG["default_market"] not in _CONFIG["enabled_public_markets"]:
        raise RuntimeError("The default market must be publicly enabled.")
    if tuple(_CONFIG["enabled_public_markets"]) != PUBLIC_MARKETS:
        raise RuntimeError("Only the corporate market may be publicly enabled.")
    if _CONFIG["public_features"]["automated_payments"]:
        raise RuntimeError("Automated payments must remain disabled in procurement release.")
    if _CONFIG["public_features"]["customer_manager_connections"]:
        raise RuntimeError("Immediate-active customer-manager connections are not safe to expose.")
    if _CONFIG["public_features"]["secure_customer_manager_connections"] and not _CONFIG["public_features"]["agency_discovery"]:
        raise RuntimeError("Secure customer-manager connections require agency discovery.")
    if _CONFIG["public_features"]["public_parent_vibe_switching"]:
        raise RuntimeError("The public parent vibe selector must remain disabled.")


def public_release_config() -> dict:
    """Return a copy containing only non-sensitive client configuration."""
    validate_release_config()
    config = deepcopy(_CONFIG)
    if os.environ.get("HIDDENSTAGE_LOCAL_RUNTIME") == "1" and os.environ.get("HIDDENSTAGE_LOCAL_SECURE_CONNECTIONS") == "1":
        config["public_features"]["secure_customer_manager_connections"] = True
    if os.environ.get("HIDDENSTAGE_LOCAL_RUNTIME") == "1" and os.environ.get("HIDDENSTAGE_LOCAL_MESSAGING_TEST") == "1":
        config["public_features"]["restricted_messaging"] = True
    return config


def feature_enabled(name: str) -> bool:
    validate_release_config()
    if name == "secure_customer_manager_connections" and os.environ.get("HIDDENSTAGE_LOCAL_RUNTIME") == "1" and os.environ.get("HIDDENSTAGE_LOCAL_SECURE_CONNECTIONS") == "1":
        return True
    if name == "restricted_messaging" and os.environ.get("HIDDENSTAGE_LOCAL_RUNTIME") == "1" and os.environ.get("HIDDENSTAGE_LOCAL_MESSAGING_TEST") == "1":
        return True
    return bool(_PUBLIC_FEATURES.get(name, False))


def public_provider_kind_enabled(kind: str) -> bool:
    """Only managers are independently discoverable in this release."""
    return kind == "MANAGER"


def market_publicly_enabled(code: str) -> bool:
    validate_release_config()
    return code.upper() in _CONFIG["enabled_public_markets"]


def event_category_publicly_enabled(market_code: str, category_code: str) -> bool:
    return (
        market_publicly_enabled(market_code)
        and market_code.upper() == CORPORATE_MARKET
        and category_code.upper() in _CONFIG["enabled_public_event_categories"]
    )


def service_category_publicly_enabled(code: str) -> bool:
    validate_release_config()
    return code in _CONFIG["public_service_category_codes"]


def event_publicly_eligible(event) -> bool:
    category = getattr(event, "event_category", None)
    return bool(
        category
        and event_category_publicly_enabled(category.market.code, category.code)
    )


def deferred_provider_kind(kind: str) -> bool:
    return kind in {"INDIVIDUAL_SERVICE_PROVIDER", "WORKER", "TALENT"}


def customer_commercial_eligibility_error(user) -> str | None:
    """Return the policy reason that blocks a new customer commercial write."""
    if not getattr(user, "email_verified", False):
        return "Verify the account email before creating or submitting commercial work."
    profile = getattr(user, "customer_profile", None)
    if profile is None or not profile.is_corporate_complete():
        return "Complete the corporate identity before creating or submitting commercial work."
    return None
