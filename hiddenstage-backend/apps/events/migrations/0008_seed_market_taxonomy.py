"""Seed stable markets/categories and classify only unambiguous legacy values."""

from django.db import migrations


MARKETS = {
    "CORPORATE": ("Corporate", "Corporate procurement and event production."),
    "SHAADI": ("Shaadi", "Reserved for a future release."),
    "CELEBRATION": ("Celebration", "Reserved for a future release."),
    "FESTIVAL": ("Festival", "Reserved for a future release."),
    "CULTURAL": ("Cultural", "Reserved for a future release."),
    "CAMPUS": ("Campus", "Reserved for a future release."),
}

CATEGORIES = (
    ("EXECUTIVE", "CONFERENCE", "Conference"),
    ("EXECUTIVE", "LEADERSHIP_SUMMIT", "Leadership Summit"),
    ("EXECUTIVE", "BOARD_MEETING", "Board Meeting"),
    ("EXECUTIVE", "SEMINAR", "Seminar"),
    ("EXECUTIVE", "CORPORATE_TRAINING", "Corporate Training"),
    ("BRAND_ACTIVATION", "PRODUCT_LAUNCH", "Product Launch"),
    ("BRAND_ACTIVATION", "BRAND_ACTIVATION", "Brand Activation"),
    ("BRAND_ACTIVATION", "PROMOTIONAL_CAMPAIGN", "Promotional Campaign"),
    ("BRAND_ACTIVATION", "ROADSHOW", "Roadshow"),
    ("BRAND_ACTIVATION", "EXPERIENTIAL_MARKETING", "Experiential Marketing"),
    ("GALA", "ANNUAL_DAY", "Annual Day"),
    ("GALA", "AWARDS_CEREMONY", "Awards Ceremony"),
    ("GALA", "CORPORATE_DINNER", "Corporate Dinner"),
    ("GALA", "RECOGNITION_EVENT", "Recognition Event"),
    ("GALA", "COMPANY_ANNIVERSARY", "Company Anniversary"),
    ("EXPO", "TRADE_SHOW", "Trade Show"),
    ("EXPO", "EXHIBITION", "Exhibition"),
    ("EXPO", "BUSINESS_EXPO", "Business Expo"),
    ("EXPO", "NETWORKING_EVENT", "Networking Event"),
    ("EXPO", "INDUSTRY_CONVENTION", "Industry Convention"),
    ("CONNECT", "TEAM_BUILDING", "Team Building"),
    ("CONNECT", "EMPLOYEE_ENGAGEMENT", "Employee Engagement"),
    ("CONNECT", "CORPORATE_RETREAT", "Corporate Retreat"),
    ("CONNECT", "COMPANY_OFFSITE", "Company Offsite"),
    ("CONNECT", "EMPLOYEE_FAMILY_DAY", "Employee Family Day"),
    ("INNOVATION", "TECHNOLOGY_SUMMIT", "Technology Summit"),
    ("INNOVATION", "CORPORATE_HACKATHON", "Corporate Hackathon"),
    ("INNOVATION", "INNOVATION_WORKSHOP", "Innovation Workshop"),
    ("INNOVATION", "DEVELOPER_CONFERENCE", "Developer Conference"),
    ("INNOVATION", "STARTUP_SHOWCASE", "Startup Showcase"),
)

# Exact, explicitly corporate legacy labels only. Ambiguous values such as
# "Festival", "Wedding", "Private dinner", and "Exhibition" remain unresolved.
LEGACY_MAP = {
    "conference": "CONFERENCE",
    "leadership summit": "LEADERSHIP_SUMMIT",
    "board meeting": "BOARD_MEETING",
    "corporate training": "CORPORATE_TRAINING",
    "product launch": "PRODUCT_LAUNCH",
    "brand activation": "BRAND_ACTIVATION",
    "promotional campaign": "PROMOTIONAL_CAMPAIGN",
    "roadshow": "ROADSHOW",
    "experiential marketing": "EXPERIENTIAL_MARKETING",
    "annual day": "ANNUAL_DAY",
    "awards ceremony": "AWARDS_CEREMONY",
    "corporate dinner": "CORPORATE_DINNER",
    "recognition event": "RECOGNITION_EVENT",
    "company anniversary": "COMPANY_ANNIVERSARY",
    "trade show": "TRADE_SHOW",
    "business expo": "BUSINESS_EXPO",
    "networking event": "NETWORKING_EVENT",
    "industry convention": "INDUSTRY_CONVENTION",
    "team building": "TEAM_BUILDING",
    "employee engagement": "EMPLOYEE_ENGAGEMENT",
    "corporate retreat": "CORPORATE_RETREAT",
    "company offsite": "COMPANY_OFFSITE",
    "employee family day": "EMPLOYEE_FAMILY_DAY",
    "technology summit": "TECHNOLOGY_SUMMIT",
    "corporate hackathon": "CORPORATE_HACKATHON",
    "innovation workshop": "INNOVATION_WORKSHOP",
    "developer conference": "DEVELOPER_CONFERENCE",
    "startup showcase": "STARTUP_SHOWCASE",
}


def seed_taxonomy(apps, schema_editor):
    Market = apps.get_model("events", "Market")
    EventCategory = apps.get_model("events", "EventCategory")
    Event = apps.get_model("events", "Event")

    markets = {}
    for order, (code, (name, description)) in enumerate(MARKETS.items()):
        markets[code], _ = Market.objects.get_or_create(
            code=code,
            defaults={"name": name, "description": description, "sort_order": order},
        )

    categories = {}
    for order, (experience, code, name) in enumerate(CATEGORIES):
        categories[code], _ = EventCategory.objects.get_or_create(
            market=markets["CORPORATE"],
            code=code,
            defaults={
                "name": name,
                "experience_key": experience,
                "display_order": order,
                "is_active": True,
            },
        )

    for event in Event.objects.filter(event_category__isnull=True).only("id", "event_type"):
        category_code = LEGACY_MAP.get((event.event_type or "").strip().lower())
        if category_code in categories:
            Event.objects.filter(pk=event.pk).update(event_category=categories[category_code])


def unseed_taxonomy(apps, schema_editor):
    # Preserve event history and leave seeded taxonomy rows in place on reverse.
    pass


class Migration(migrations.Migration):
    dependencies = [("events", "0007_eventcategory_market_event_event_category_and_more")]
    operations = [migrations.RunPython(seed_taxonomy, unseed_taxonomy)]
