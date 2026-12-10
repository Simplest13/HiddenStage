from django.db import connection
from drf_spectacular.utils import extend_schema, OpenApiParameter
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.locations import get_all_states, get_cities_for_state, lookup_pincode
from apps.core.release import public_release_config


class HealthView(APIView):
    """Liveness plus a real database round trip."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={200: None}, auth=[], description="Service and database health.")
    def get(self, request):
        database_ok = True
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except Exception:  # pragma: no cover - reported as unhealthy rather than raised
            database_ok = False
        status_code = 200 if database_ok else 503
        return Response(
            {
                "status": "ok" if database_ok else "degraded",
                "database": "ok" if database_ok else "unavailable",
            },
            status=status_code,
        )


class ReleaseConfigView(APIView):
    """Public, non-sensitive client release configuration."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(responses={200: None}, auth=[])
    def get(self, request):
        return Response(public_release_config())


class PincodeLookupView(APIView):
    """Auto-fill location intelligence lookup by Indian PIN code."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        summary="PIN code location lookup",
        description="Lookup state, city, district, and matching localities for a six-digit Indian PIN code.",
        responses={200: None},
    )
    def get(self, request, pincode: str):
        result = lookup_pincode(pincode)
        status_code = status.HTTP_200_OK if result.get("found") else status.HTTP_404_NOT_FOUND
        # If it was a service timeout/unreachable error, return 200 with is_service_error so client degrades gracefully
        if result.get("is_service_error"):
            status_code = status.HTTP_200_OK
        return Response(result, status=status_code)


class IndianStatesListView(APIView):
    """List of all 28 Indian States & 8 Union Territories."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        summary="List Indian states",
        description="Returns an alphabetically sorted list of Indian states and union territories.",
        responses={200: None},
    )
    def get(self, request):
        return Response({"states": get_all_states()})


class StateCitiesListView(APIView):
    """Dependent city list for a selected Indian state."""

    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        summary="List cities in an Indian state",
        description="Returns an alphabetically sorted list of recognized cities and districts in the specified state.",
        parameters=[
            OpenApiParameter(name="state", description="Name of the state", required=True, type=str)
        ],
        responses={200: None},
    )
    def get(self, request):
        state_param = request.query_params.get("state", "").strip()
        if not state_param:
            return Response(
                {"error": "Query parameter 'state' is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        cities = get_cities_for_state(state_param)
        return Response({
            "state": state_param,
            "cities": cities,
            "count": len(cities),
        })
