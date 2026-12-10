import uuid

from django.core.cache import cache
from django.db.models import Min, Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsCustomer, IsProvider
from apps.core.release import public_provider_kind_enabled
from apps.events.services import get_owned_event
from apps.matching.serializers import (
    DiscoveryQuerySerializer,
    OpportunityRequirementSerializer,
    ProviderDetailSerializer,
    ProviderMatchSerializer,
    ProviderOpportunitySerializer,
    PublicDirectoryProviderSerializer,
)
from apps.matching.services import (
    discover_providers,
    manager_city_requests,
    public_agency_queryset,
    provider_opportunities,
)
from apps.profiles.models import PortfolioItem, ProfileTeamMember, ProviderProfile, VerificationStatus
from apps.reviews.services import provider_rating_summary, rating_for_provider


class PublicDirectoryView(APIView):
    """Public exploration of verified, published event professionals."""

    permission_classes = [AllowAny]

    @extend_schema(responses={200: PublicDirectoryProviderSerializer(many=True)})
    def get(self, request):
        cache_key = f"pub_dir:{request.query_params.get('q', '')}:{request.query_params.get('category', '')}:{request.query_params.get('location', '')}:{request.query_params.get('featured', '')}"
        cached = cache.get(cache_key)
        if cached is not None:
            return Response(cached)

        queryset = (
            public_agency_queryset()
            .select_related("primary_category", "business")
            .prefetch_related("services__category", "coverage")
        )

        q = request.query_params.get("q", "").strip()
        if q:
            queryset = queryset.filter(
                Q(display_name__icontains=q)
                | Q(headline__icontains=q)
                | Q(description__icontains=q)
                | Q(specializations__icontains=q)
                | Q(talent_category__icontains=q)
            )

        category = request.query_params.get("category", "").strip().lower()
        if category:
            queryset = queryset.filter(
                services__is_active=True,
                services__category__code=category,
            )

        kind = request.query_params.get("kind", "").strip().upper()
        if kind and public_provider_kind_enabled(kind):
            queryset = queryset.filter(kind=kind)
        elif kind:
            return Response([])

        location = request.query_params.get("location", "").strip().lower()
        if location:
            queryset = queryset.filter(
                Q(coverage__city__icontains=location)
                | Q(coverage__locality__icontains=location)
                | Q(coverage__pin_code__startswith=location)
            )

        featured = request.query_params.get("featured", "").strip().lower()
        if featured in ("true", "1"):
            queryset = queryset.filter(is_featured=True)
        elif featured in ("false", "0"):
            queryset = queryset.filter(is_featured=False)

        queryset = queryset.order_by("-is_featured", "display_name")

        # One grouped query for every listed provider: real, published ratings only.
        ratings = provider_rating_summary(p.user_id for p in queryset)

        results = []
        for p in queryset:
            coverages = list(p.coverage.all())
            first_coverage = coverages[0] if coverages else None
            services = list(p.services.all())
            active_prices = [
                s.base_price_paise
                for s in services
                if s.is_active and s.base_price_paise is not None
            ]
            min_price = min(active_prices) if active_prices else None
            declared_cats = p.declared_categories()
            coverage_locations = []
            seen_locs = set()
            for c in coverages:
                loc = (c.locality or "").strip()
                city = (c.city or "").strip()
                pin = (c.pin_code or "").strip()
                label = loc if loc else city
                if label and label.lower() not in seen_locs:
                    seen_locs.add(label.lower())
                    coverage_locations.append(label)
                elif not label and pin and pin not in seen_locs:
                    seen_locs.add(pin)
                    coverage_locations.append(pin)

            results.append({
                "id": p.id,
                "display_name": p.display_name,
                "username": p.username,
                "headline": p.headline or "",
                "kind": p.kind,
                "description": p.description,
                "verification_status": p.verification_status,
                "categories": declared_cats,
                "primary_category": p.primary_category.code if p.primary_category else (declared_cats[0] if declared_cats else None),
                "logo": p.logo,
                "cover_image": p.cover_image,
                "city": first_coverage.city if first_coverage else "",
                "state": first_coverage.state if first_coverage else "",
                "locality": first_coverage.locality if first_coverage else "",
                "pin_code": "",
                "starting_price_paise": min_price,
                "coverage_count": len(coverages),
                "coverage_locations": coverage_locations,
                "coverage_areas": [
                    {
                        "locality": c.locality or "",
                        "city": c.city or "",
                        "state": c.state or "",
                        "pin_code": "",
                    }
                    for c in coverages
                ],
                "rating": ratings.get(p.user_id, {}).get("rating"),
                "review_count": ratings.get(p.user_id, {}).get("review_count", 0),
                "is_featured": bool(getattr(p, "is_featured", False)),
            })
        data = PublicDirectoryProviderSerializer(results, many=True).data
        cache.set(cache_key, data, timeout=60)
        return Response(data)


class ProviderDiscoveryView(APIView):
    """Customer-only discovery of eligible providers. No ranking is inferred."""

    permission_classes = [IsCustomer]

    @extend_schema(
        parameters=[DiscoveryQuerySerializer],
        responses={200: ProviderMatchSerializer(many=True)},
    )
    def get(self, request):
        params = DiscoveryQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        event = None
        event_id = request.query_params.get("event")
        if event_id:
            event = get_owned_event(actor=request.user, event_id=event_id)

        matches = discover_providers(
            category=params.validated_data.get("category", ""),
            pin_code=params.validated_data.get("pin_code", ""),
            city=params.validated_data.get("city", ""),
            state=params.validated_data.get("state", ""),
            requester=request.user,
            event=event,
        )
        payload = [
            {
                "id": item["provider"].id,
                "user_id": item["provider"].user_id,
                "display_name": item["provider"].display_name,
                "kind": item["provider"].kind,
                "description": item["provider"].description,
                "verification_status": item["provider"].verification_status,
                "categories": item["provider"].declared_categories(),
                "matching_coverage": item["locations"],
                "exact_pin_match": item["exact_pin"],
                "already_invited": item["already_invited"],
            }
            for item in matches
        ]
        return Response(ProviderMatchSerializer(payload, many=True).data)


class ProviderOpportunityListView(APIView):
    """Matched public requests a provider can quote without an invitation."""

    permission_classes = [IsProvider]

    @extend_schema(responses={200: ProviderOpportunitySerializer(many=True)})
    def get(self, request):
        payload = provider_opportunities(request.user)
        return Response(ProviderOpportunitySerializer(payload, many=True).data)


class ManagerCityRequestsView(APIView):
    """Event requests in an Event Manager's operating cities."""

    permission_classes = [IsProvider]

    @extend_schema(
        summary="Manager city-based request discovery",
        description="Returns published, active event requests matching the Event Manager's configured operating cities.",
        parameters=[
            OpenApiParameter(name="city", description="Filter by a specific operating city", required=False, type=str),
            OpenApiParameter(name="category", description="Filter by service category slug", required=False, type=str),
            OpenApiParameter(name="event_type", description="Filter by event type", required=False, type=str),
            OpenApiParameter(name="date_from", description="Earliest event date (YYYY-MM-DD)", required=False, type=str),
            OpenApiParameter(name="date_to", description="Latest event date (YYYY-MM-DD)", required=False, type=str),
            OpenApiParameter(name="budget_min", description="Minimum budget in paise", required=False, type=int),
            OpenApiParameter(name="budget_max", description="Maximum budget in paise", required=False, type=int),
            OpenApiParameter(name="search", description="Search in event name, type, locality, description", required=False, type=str),
            OpenApiParameter(name="sort", description="Sort order: 'newest', 'upcoming', 'budget_high', 'budget_low'", required=False, type=str),
        ],
        responses={200: ProviderOpportunitySerializer(many=True)},
    )
    def get(self, request):
        filters = {
            "city": request.query_params.get("city"),
            "category": request.query_params.get("category"),
            "event_type": request.query_params.get("event_type"),
            "date_from": request.query_params.get("date_from"),
            "date_to": request.query_params.get("date_to"),
            "budget_min": request.query_params.get("budget_min"),
            "budget_max": request.query_params.get("budget_max"),
            "search": request.query_params.get("search"),
            "sort": request.query_params.get("sort"),
        }
        payload = manager_city_requests(request.user, filters)
        return Response(ProviderOpportunitySerializer(payload, many=True).data)


class ProviderDetailView(APIView):
    """Full public or preview provider profile for customers and visitors."""

    permission_classes = [AllowAny]

    @extend_schema(responses={200: ProviderDetailSerializer})
    def get(self, request, pk):
        is_uuid = False
        try:
            uuid.UUID(str(pk))
            is_uuid = True
        except ValueError:
            pass

        clean_pk = str(pk).lstrip("@")
        cache_key = f"pub_provider:{clean_pk}"
        if not request.user.is_authenticated:
            cached = cache.get(cache_key)
            if cached is not None:
                return Response(cached)

        lookup = Q(id=pk) if is_uuid else (Q(username__iexact=clean_pk) | Q(user__username__iexact=clean_pk))
        provider = (
            ProviderProfile.objects.filter(lookup, user__is_active=True)
            .select_related("user", "primary_category", "business")
            .prefetch_related(
                "services__category",
                "coverage",
                "portfolio_items",
            )
            .first()
        )
        if provider is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        is_owner = (
            request.user.is_authenticated
            and (request.user == provider.user or request.user.is_staff)
        )
        if not is_owner and not public_agency_queryset().filter(pk=provider.pk).exists():
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        if not is_owner:
            if provider.completed_at is None:
                return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
            if provider.verification_status != VerificationStatus.VERIFIED:
                return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
            if provider.is_public is False:
                return Response({"detail": "This profile is not currently public."}, status=status.HTTP_404_NOT_FOUND)

        portfolio_items = [
            item for item in PortfolioItem.objects.filter(
                Q(provider=provider) | Q(owner=provider.user)
            ).distinct().order_by("position", "-created_at")
            if is_owner or item.visibility == "PUBLIC"
        ]

        team_members_data = []
        if provider.kind == "MANAGER":
            team_members_data = [
                tm.member.full_name or "Team Member"
                for tm in ProfileTeamMember.objects.filter(owner=provider.user, is_active=True).select_related("member")
            ]

        declared_cats = provider.declared_categories()
        rating_summary = rating_for_provider(provider.user_id)

        payload = {
            "id": provider.id,
            "display_name": provider.display_name,
            "username": provider.username,
            "headline": provider.headline,
            "kind": provider.kind,
            "description": provider.description,
            # Counterpart contact is never exposed through discovery, including
            # after quotation acceptance. Owners/staff retain authorized access.
            "contact": provider.contact if is_owner else "",
            "verification_status": provider.verification_status,
            "categories": declared_cats,
            "coverage": provider.coverage.all(),
            "primary_category": provider.primary_category.code if provider.primary_category else (declared_cats[0] if declared_cats else None),
            "primary_category_name": provider.primary_category.name if provider.primary_category else None,
            "talent_category": provider.talent_category,
            "specializations": [s.strip() for s in (provider.specializations or "").split(",") if s.strip()] if provider.specializations else [],
            "performance_styles": [s.strip() for s in (provider.performance_styles or "").split(",") if s.strip()] if provider.performance_styles else [],
            "experience_summary": provider.experience_summary,
            "languages": [s.strip() for s in (provider.languages or "").split(",") if s.strip()] if provider.languages else [],
            "website": provider.website if is_owner else None,
            "instagram": provider.instagram if is_owner else None,
            "youtube": provider.youtube if is_owner else None,
            "availability_note": provider.availability_note,
            "logo": provider.logo,
            "cover_image": provider.cover_image,
            "is_public": provider.is_public if provider.is_public is not None else True,
            "completed_at": provider.completed_at,
            "services": [s for s in provider.services.all() if s.is_active],
            "portfolio": portfolio_items,
            "portfolio_items": portfolio_items,
            "team_members": team_members_data,
            "rating": rating_summary["rating"],
            "review_count": rating_summary["review_count"],
        }
        data = ProviderDetailSerializer(payload).data
        if not is_owner:
            # Public agency profiles expose city-level coverage and approved
            # portfolio media only. No PINs, contact links, team identities or
            # private portfolio metadata cross the public boundary.
            data["coverage"] = [
                {"id": item["id"], "pin_code": "", "locality": "", "city": item["city"], "state": item["state"]}
                for item in data.get("coverage", [])
            ]
            data["website"] = None
            data["instagram"] = None
            data["youtube"] = None
            data["portfolio"] = [
                {
                    key: item.get(key)
                    for key in ("id", "title", "description", "category", "event_date", "media", "media_kind", "position")
                    if key in item
                }
                for item in data.get("portfolio", [])
            ]
            data["portfolio_items"] = data["portfolio"]
        if not is_owner and not request.user.is_authenticated:
            cache.set(cache_key, data, timeout=60)
        return Response(data)
