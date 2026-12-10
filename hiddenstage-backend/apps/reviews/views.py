"""Review API endpoints."""

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsCustomer, IsProvider
from apps.events.models import Event
from apps.profiles.models import ProviderProfile
from apps.reviews.models import Review, ReviewVisibility
from apps.reviews.serializers import (
    ProviderReviewListSerializer,
    ReviewCreateSerializer,
    ReviewReplySerializer,
    ReviewSerializer,
)
from apps.reviews.services import (
    create_review,
    create_reviews_for_event,
    reply_to_review,
)


class EventReviewCreateView(APIView):
    """Record the customer's completion rating for every active commitment on an event."""

    permission_classes = [IsCustomer]

    @extend_schema(request=ReviewCreateSerializer, responses={201: ReviewSerializer(many=True)})
    def post(self, request, event_pk):
        event = Event.objects.filter(id=event_pk, customer=request.user).first()
        if event is None:
            return Response(
                {"detail": "Event not found."}, status=status.HTTP_404_NOT_FOUND
            )
        payload = ReviewCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        reviews = create_reviews_for_event(
            event=event,
            actor=request.user,
            rating=payload.validated_data["rating"],
            comment=payload.validated_data.get("comment", ""),
        )
        return Response(
            ReviewSerializer(reviews, many=True).data, status=status.HTTP_201_CREATED
        )


class CommitmentReviewCreateView(APIView):
    """Review one accepted commitment (used when the customer reviews later)."""

    permission_classes = [IsCustomer]

    @extend_schema(request=ReviewCreateSerializer, responses={201: ReviewSerializer})
    def post(self, request, commitment_pk):
        payload = ReviewCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        review = create_review(
            commitment_id=commitment_pk,
            actor=request.user,
            rating=payload.validated_data["rating"],
            comment=payload.validated_data.get("comment", ""),
        )
        return Response(ReviewSerializer(review).data, status=status.HTTP_201_CREATED)


class ProviderReviewListView(APIView):
    """Public, eligibility-gated review list for a provider profile."""

    permission_classes = [AllowAny]

    @extend_schema(responses={200: ProviderReviewListSerializer})
    def get(self, request, provider_id):
        provider = (
            ProviderProfile.objects.filter(id=provider_id, user__is_active=True)
            .select_related("user")
            .first()
        )
        if provider is None:
            return Response(
                {"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND
            )
        is_owner = request.user.is_authenticated and (
            request.user.id == provider.user_id or request.user.is_staff
        )
        if not is_owner and (provider.completed_at is None or provider.is_public is False):
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        visible = Review.objects.filter(
            provider_id=provider.user_id, visibility=ReviewVisibility.PUBLIC
        ).select_related("author", "event")
        reviews = list(visible[:20])
        summary = _summary_for(provider.user_id)
        payload = {
            "rating": summary["rating"],
            "review_count": summary["review_count"],
            "results": reviews,
        }
        return Response(ProviderReviewListSerializer(payload).data)


class ReviewReplyView(APIView):
    """A provider answers a review once; the answer becomes part of the record."""

    permission_classes = [IsProvider]

    @extend_schema(request=ReviewReplySerializer, responses={200: ReviewSerializer})
    def post(self, request, pk):
        payload = ReviewReplySerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        review = reply_to_review(
            review_id=pk, actor=request.user, reply=payload.validated_data["reply"]
        )
        return Response(ReviewSerializer(review).data)


def _summary_for(provider_user_id: int) -> dict:
    from apps.reviews.services import rating_for_provider

    return rating_for_provider(provider_user_id)
