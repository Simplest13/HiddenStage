"""Customer reviews of accepted commitments (PRD section 17).

A review exists only for a commitment the customer actually booked and only after
the customer confirmed delivery completion, so an aggregate rating can never be
manufactured by browsing, quoting or accepting.
"""

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel, UUIDModel


class ReviewVisibility(models.TextChoices):
    PUBLIC = "PUBLIC", "Public"
    HIDDEN = "HIDDEN", "Hidden by moderation"


class Review(UUIDModel, TimeStampedModel):
    # One review per commitment: the database itself refuses a second opinion on
    # the same accepted scope, even under a lost race.
    commitment = models.OneToOneField(
        "commitments.Commitment", on_delete=models.CASCADE, related_name="review"
    )
    event = models.ForeignKey(
        "events.Event", on_delete=models.PROTECT, related_name="reviews"
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="reviews_written",
    )
    provider = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="reviews_received",
    )
    rating = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    comment = models.TextField(blank=True, max_length=1000)
    provider_reply = models.TextField(blank=True, max_length=1000)
    provider_replied_at = models.DateTimeField(null=True, blank=True)
    visibility = models.CharField(
        max_length=10, choices=ReviewVisibility.choices, default=ReviewVisibility.PUBLIC
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["provider", "visibility"], name="review_provider_vis_idx"),
            models.Index(fields=["event"], name="review_event_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(rating__gte=1) & models.Q(rating__lte=5),
                name="review_rating_range",
            ),
            models.CheckConstraint(
                condition=models.Q(visibility__in=["PUBLIC", "HIDDEN"]),
                name="review_visibility_valid",
            ),
            # A reply and its timestamp appear together or not at all.
            models.CheckConstraint(
                condition=(
                    models.Q(provider_reply="") & models.Q(provider_replied_at__isnull=True)
                )
                | (
                    ~models.Q(provider_reply="")
                    & models.Q(provider_replied_at__isnull=False)
                ),
                name="review_reply_consistency",
            ),
        ]

    def __str__(self):
        return f"Review {self.pk} ({self.rating}/5 for {self.provider_id})"
