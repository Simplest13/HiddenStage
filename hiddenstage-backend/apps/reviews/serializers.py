"""Review serializers.

Public payloads expose a privacy-safe author label (first name plus surname
initial) and never the customer's contact details or the commitment's financials.
"""

from rest_framework import serializers

from apps.reviews.models import Review


def public_author_name(full_name: str) -> str:
    parts = [part for part in (full_name or "").split() if part]
    if not parts:
        return "Verified client"
    if len(parts) == 1:
        return parts[0]
    return f"{parts[0]} {parts[-1][0].upper()}."


class ReviewSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    event_name = serializers.CharField(source="event.name", read_only=True)
    event_date = serializers.DateField(source="event.event_date", read_only=True)
    provider_reply = serializers.CharField(read_only=True)

    class Meta:
        model = Review
        fields = [
            "id",
            "rating",
            "comment",
            "author_name",
            "event_name",
            "event_date",
            "provider_reply",
            "provider_replied_at",
            "created_at",
        ]

    def get_author_name(self, obj) -> str:
        return public_author_name(getattr(obj.author, "full_name", ""))


class ReviewCreateSerializer(serializers.Serializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(required=False, allow_blank=True, max_length=1000)


class ReviewReplySerializer(serializers.Serializer):
    reply = serializers.CharField(max_length=1000)


class ProviderReviewListSerializer(serializers.Serializer):
    rating = serializers.FloatField(allow_null=True)
    review_count = serializers.IntegerField()
    results = ReviewSerializer(many=True)
