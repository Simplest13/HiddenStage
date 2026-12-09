"""Provider discovery and eligibility.

D-012: match normalized PIN codes and localities with city/state context. A PIN
code prefix is never treated as evidence of wider coverage, so an exact PIN match
or an explicit city+state coverage row is required. Ranking is deterministic and
has no paid or inferred boost.
"""

from django.db.models import F, Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.core.validators import normalize_pin_code, normalize_text
from apps.core.release import (
    CORPORATE_CATEGORY_CODES,
    event_publicly_eligible,
    public_provider_kind_enabled,
    service_category_publicly_enabled,
)
from apps.events.models import Event, EventStatus, RequirementStatus
from apps.invitations.models import Invitation, InvitationStatus
from apps.profiles.models import (
    BusinessOrganizationType,
    RepresentativeRole,
    ProviderCoverage,
    ProviderKind,
    ProviderProfile,
    VerificationStatus,
)


def public_agency_queryset():
    """Return only real, published event agencies eligible for public discovery."""
    return (
        ProviderProfile.objects.filter(
            user__is_active=True,
            completed_at__isnull=False,
            verification_status=VerificationStatus.VERIFIED,
            kind=ProviderKind.MANAGER,
            business__is_active=True,
            business__name__gt="",
            services__is_active=True,
            services__category__is_active=True,
        )
        # Managers may publish approved operating cities without duplicating
        # each city into provider coverage; direct matching still requires an
        # explicit coverage row below.
        .filter(Q(coverage__isnull=False) | Q(operating_cities__isnull=False))
        .filter(
            Q(business__organization_type=BusinessOrganizationType.EVENT_AGENCY)
            | Q(
                business__organization_type=BusinessOrganizationType.UNCLASSIFIED,
                business__representatives__user_id=F("user_id"),
                business__representatives__role=RepresentativeRole.PRIMARY,
                business__representatives__is_active=True,
            )
        )
        .filter(Q(is_public=True) | Q(is_public__isnull=True))
        .distinct()
    )


def matching_coverage_q(*, pin_code: str = "", city: str = "", state: str = "", prefix: str = ""):
    """Exact PIN match, or the same city and state when both are supplied.

    ``prefix`` lets the same rules run against the ``ProviderCoverage`` table
    directly (no prefix) or through ``ProviderProfile.coverage`` (``coverage__``).
    """
    pin_code = normalize_pin_code(pin_code)
    city = normalize_text(city)
    state = normalize_text(state)
    if not any([pin_code, city]):
        raise ValidationError(
            {"location": "Provide a PIN code or a city to search for providers."}
        )
    query = Q(**{f"{prefix}pin_code": pin_code}) if pin_code else Q(pk__in=[])
    if city and state:
        query |= Q(**{f"{prefix}city__iexact": city, f"{prefix}state__iexact": state})
    elif city:
        # Without a state, a city name alone is ambiguous; require the state.
        raise ValidationError(
            {"state": "Provide the state along with the city so coverage is unambiguous."}
        )
    return query


def discover_providers(
    *,
    category: str = "",
    pin_code: str = "",
    city: str = "",
    state: str = "",
    locality: str = "",
    requester=None,
    event=None,
):
    """Return candidate providers with their matching coverage rows.

    A provider is eligible when they have an active service in the requested
    category, a completed profile, and explicit coverage covering the location.
    """
    if event is not None and not event_publicly_eligible(event):
        return []
    if category and not service_category_publicly_enabled(normalize_text(category).lower()):
        return []
    if not category and event is not None:
        categories = list(
            event.requirements.filter(status="OPEN")
            .exclude(category__code="other")
            .values_list("category__code", flat=True)
        )
        if not categories:
            return []
        category_list = categories
    else:
        category_list = [normalize_text(category).lower()] if category else []

    if event is not None:
        pin_code = pin_code or event.pin_code
        city = city or event.city
        state = state or event.state

    coverage_query = matching_coverage_q(pin_code=pin_code, city=city, state=state, prefix="coverage__")

    # Keep event matching on the same authoritative eligibility boundary as the
    # public agency directory.  The previous duplicate queryset checked
    # verification and coverage but omitted business publication, organization
    # identity, and the public visibility flag, allowing non-agency profiles to
    # appear in customer matching.
    providers = public_agency_queryset().filter(coverage_query)
    if category_list:
        providers = providers.filter(services__category__code__in=category_list).distinct()
    if requester is not None:
        providers = providers.exclude(user=requester)

    providers = providers.select_related("user").prefetch_related("services__category", "coverage")
    providers = providers.order_by("display_name")

    results = []
    for provider in providers:
        locations = [
            coverage
            for coverage in provider.coverage.all()
            if _coverage_matches(coverage, pin_code=pin_code, city=city, state=state)
        ]
        exact_pin = any(
            normalize_pin_code(location.pin_code) == normalize_pin_code(pin_code)
            for location in locations
        ) if pin_code else False
        results.append({"provider": provider, "locations": locations, "exact_pin": exact_pin})

    if event is not None:
        invited_ids = set(
            Invitation.objects.filter(
                event=event,
                status__in=[InvitationStatus.PENDING, InvitationStatus.ACCEPTED],
            ).values_list("provider_id", flat=True)
        )
        for item in results:
            item["already_invited"] = item["provider"].user_id in invited_ids
    else:
        for item in results:
            item["already_invited"] = False

    # Exact PIN coverage outranks a city-level match; ties break on display name.
    results.sort(key=lambda item: (not item["exact_pin"], item["provider"].display_name.lower()))
    return results


def _coverage_matches(coverage: ProviderCoverage, *, pin_code: str, city: str, state: str) -> bool:
    pin = normalize_pin_code(pin_code)
    if pin and normalize_pin_code(coverage.pin_code) == pin:
        return True
    return bool(
        city
        and coverage.city.lower() == normalize_text(city).lower()
        and (not state or coverage.state.lower() == normalize_text(state).lower())
    )


def provider_covers_location(provider: ProviderProfile, *, pin_code: str, city: str, state: str) -> bool:
    """Eligibility gate reused when an invitation is created."""
    if hasattr(provider, "_prefetched_objects_cache") and "coverage" in provider._prefetched_objects_cache:
        return any(
            _coverage_matches(c, pin_code=pin_code, city=city, state=state)
            for c in provider.coverage.all()
        )
    pin = normalize_pin_code(pin_code)
    return provider.coverage.filter(matching_coverage_q(pin_code=pin, city=city, state=state)).exists()


def get_completed_provider(user) -> ProviderProfile | None:
    """The profile a provider account acts through, once onboarding is complete."""
    return (
        ProviderProfile.objects.filter(
            user=user,
            completed_at__isnull=False,
            verification_status=VerificationStatus.VERIFIED,
        )
        .select_related("business")
        .prefetch_related("services__category", "coverage")
        .first()
    )
    if provider and provider.kind == ProviderKind.MANAGER and (
        not provider.business_id or not provider.business or not provider.business.name.strip()
    ):
        return None
    return provider


def provider_is_eligible_for_event(user, event) -> bool:
    """Can this provider independently quote this public request?

    Eligibility is category plus explicit location coverage. It is deliberately
    independent of an invitation so a worker can quote a matched public request;
    accepting an invitation is not a prerequisite for marketplace participation.
    """
    if event.status != EventStatus.SUBMITTED or not event_publicly_eligible(event):
        return False
    provider = get_completed_provider(user)
    if provider is None or not public_provider_kind_enabled(provider.kind):
        return False
    categories = set(provider.declared_categories()) - {"other"}
    if not categories:
        return False
    if not event.requirements.filter(
        status=RequirementStatus.OPEN, category__code__in=categories
    ).exclude(category__code="other").exists():
        return False
    return provider_covers_location(
        provider, pin_code=event.pin_code, city=event.city, state=event.state
    )


def provider_opportunities(user) -> list[dict]:
    """Open public requests matched to a provider's services and coverage.

    The payload intentionally omits the customer's identity, phone, venue name,
    venue address and PIN code. Those are disclosed only through the existing
    invitation/commitment flow.
    """
    provider = get_completed_provider(user)
    if provider is None or not public_provider_kind_enabled(provider.kind):
        return []
    categories = {
        code for code in set(provider.declared_categories()) - {"other"}
        if service_category_publicly_enabled(code)
    }
    if not categories:
        return []

    events = list(
        Event.objects.filter(
            status=EventStatus.SUBMITTED,
            event_date__gte=timezone.localdate(),
            event_category__market__code="CORPORATE",
            event_category__code__in=tuple(CORPORATE_CATEGORY_CODES),
            requirements__status=RequirementStatus.OPEN,
            requirements__category__code__in=categories,
        )
        .prefetch_related("requirements__category")
        .distinct()
        .order_by("event_date", "created_at")
    )
    events = [
        event
        for event in events
        if provider_covers_location(
            provider, pin_code=event.pin_code, city=event.city, state=event.state
        )
    ]
    if not events:
        return []

    from apps.quotations.models import Quotation

    invitations = {}
    for invitation in Invitation.objects.filter(
        provider=user, event__in=events
    ).order_by("created_at"):
        current = invitations.get(invitation.event_id)
        if current is None or invitation.status == InvitationStatus.ACCEPTED:
            invitations[invitation.event_id] = invitation
    quotations = {
        quotation.event_id: quotation
        for quotation in Quotation.objects.filter(provider=user, event__in=events).select_related(
            "current_revision"
        )
    }

    opportunities = []
    for event in events:
        invitation = invitations.get(event.id)
        quotation = quotations.get(event.id)
        requirements = [
            requirement
            for requirement in event.requirements.all()
            if requirement.status == RequirementStatus.OPEN
            and requirement.category.code in categories
        ]
        opportunities.append(
            {
                "id": event.id,
                "name": event.name,
                "event_type": event.event_type,
                "description": event.description or "",
                "event_date": event.event_date,
                "end_date": event.end_date,
                "start_time": event.start_time,
                "end_time": event.end_time,
                "guest_count": event.guest_count,
                "locality": event.locality,
                "city": event.city,
                "state": event.state,
                "pin_code": event.pin_code or "",
                "requirements": [
                    {
                        "id": requirement.id,
                        "title": requirement.title,
                        "category": requirement.category.code,
                        "category_name": requirement.category.name,
                        "custom_service_name": getattr(requirement, "custom_service_name", "") or "",
                        "description": requirement.description,
                        "instructions": requirement.instructions,
                        "budget_paise": requirement.budget_paise,
                        "status": requirement.status,
                    }
                    for requirement in requirements
                ],
                "invitation_status": invitation.status if invitation else None,
                "already_quoted": quotation is not None,
                "quotation_status": quotation.status if quotation else None,
                "latest_revision_status": (
                    quotation.current_revision.status
                    if quotation and quotation.current_revision
                    else None
                ),
            }
        )
    return opportunities


def manager_city_requests(user, filters: dict | None = None) -> list[dict]:
    """Published, active event requests within an Event Manager's operating cities.

    Visibility Rules:
    1. The requester is a completed Event Manager (ProviderProfile.kind == 'MANAGER').
    2. Event status is SUBMITTED (published).
    3. Event date is on or after today (active / not expired).
    4. Event city matches at least one of the manager's configured operating cities (case-insensitive).
    5. Event was not created by the manager.
    6. Excludes private customer data (phone, email, venue name, address).
    """
    filters = filters or {}
    provider = get_completed_provider(user)
    if provider is None or provider.kind != ProviderKind.MANAGER:
        return []
    if not public_agency_queryset().filter(pk=provider.pk).exists():
        return []

    operating_cities = provider.get_operating_city_names()
    if not operating_cities:
        return []

    city_q = Q()
    for city_name in operating_cities:
        if city_name and city_name.strip():
            city_q |= Q(city__iexact=city_name.strip())

    if not city_q:
        return []

    queryset = (
        Event.objects.filter(
            status=EventStatus.SUBMITTED,
            event_date__gte=timezone.localdate(),
            event_category__market__code="CORPORATE",
            event_category__code__in=tuple(CORPORATE_CATEGORY_CODES),
        )
        .filter(city_q)
        .exclude(customer=user)
    )

    filter_city = (filters.get("city") or "").strip()
    if filter_city:
        if any(c.strip().lower() == filter_city.lower() for c in operating_cities):
            queryset = queryset.filter(city__iexact=filter_city)
        else:
            return []

    filter_cat = (filters.get("category") or "").strip().lower()
    if filter_cat:
        queryset = queryset.filter(
            requirements__category__code=filter_cat,
            requirements__status=RequirementStatus.OPEN,
        )

    filter_event_type = (filters.get("event_type") or "").strip()
    if filter_event_type:
        queryset = queryset.filter(event_type__iexact=filter_event_type)

    filter_date_from = filters.get("date_from")
    if filter_date_from:
        queryset = queryset.filter(event_date__gte=filter_date_from)
    filter_date_to = filters.get("date_to")
    if filter_date_to:
        queryset = queryset.filter(event_date__lte=filter_date_to)

    filter_budget_min = filters.get("budget_min")
    if filter_budget_min is not None:
        try:
            min_paise = int(filter_budget_min)
            queryset = queryset.filter(requirements__budget_paise__gte=min_paise)
        except (ValueError, TypeError):
            pass
    filter_budget_max = filters.get("budget_max")
    if filter_budget_max is not None:
        try:
            max_paise = int(filter_budget_max)
            queryset = queryset.filter(requirements__budget_paise__lte=max_paise)
        except (ValueError, TypeError):
            pass

    search_term = (filters.get("search") or "").strip()
    if search_term:
        queryset = queryset.filter(
            Q(name__icontains=search_term)
            | Q(event_type__icontains=search_term)
            | Q(description__icontains=search_term)
            | Q(locality__icontains=search_term)
        )

    sort_by = (filters.get("sort") or "newest").strip().lower()
    if sort_by == "upcoming":
        queryset = queryset.order_by("event_date", "created_at")
    elif sort_by == "newest":
        queryset = queryset.order_by("-submitted_at", "-created_at")
    else:
        queryset = queryset.order_by("-submitted_at", "-created_at")

    events = list(queryset.prefetch_related("requirements__category").distinct())
    if not events:
        return []

    from apps.quotations.models import Quotation

    invitations = {}
    for invitation in Invitation.objects.filter(provider=user, event__in=events).order_by("created_at"):
        current = invitations.get(invitation.event_id)
        if current is None or invitation.status == InvitationStatus.ACCEPTED:
            invitations[invitation.event_id] = invitation

    quotations = {
        quotation.event_id: quotation
        for quotation in Quotation.objects.filter(provider=user, event__in=events).select_related("current_revision")
    }

    results = []
    for event in events:
        invitation = invitations.get(event.id)
        quotation = quotations.get(event.id)
        requirements = [
            req for req in event.requirements.all()
            if req.status == RequirementStatus.OPEN
        ]
        total_budget = sum((req.budget_paise or 0) for req in requirements)

        results.append(
            {
                "id": event.id,
                "name": event.name,
                "event_type": event.event_type,
                "description": event.description or "",
                "event_date": event.event_date,
                "end_date": event.end_date,
                "start_time": event.start_time,
                "end_time": event.end_time,
                "guest_count": event.guest_count,
                "locality": event.locality,
                "city": event.city,
                "state": event.state,
                "pin_code": event.pin_code or "",
                "submitted_at": event.submitted_at or event.created_at,
                "total_budget_paise": total_budget if total_budget > 0 else None,
                "requirements": [
                    {
                        "id": req.id,
                        "title": req.title,
                        "category": req.category.code,
                        "category_name": req.category.name,
                        "custom_service_name": getattr(req, "custom_service_name", "") or "",
                        "description": req.description,
                        "instructions": req.instructions,
                        "budget_paise": req.budget_paise,
                        "status": req.status,
                    }
                    for req in requirements
                ],
                "invitation_status": invitation.status if invitation else None,
                "already_quoted": quotation is not None,
                "quotation_status": quotation.status if quotation else None,
                "latest_revision_status": (
                    quotation.current_revision.status
                    if quotation and quotation.current_revision
                    else None
                ),
            }
        )

    if sort_by == "budget_high":
        results.sort(key=lambda x: x["total_budget_paise"] or 0, reverse=True)
    elif sort_by == "budget_low":
        results.sort(key=lambda x: x["total_budget_paise"] or 0)

    return results
