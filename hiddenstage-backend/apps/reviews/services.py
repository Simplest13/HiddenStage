"""Review eligibility, creation, replies and public aggregates.

Every rule the PRD attaches to reviews lives here so no view or serializer can
bypass it:

* only the customer who made the commitment may review it;
* the commitment must still be active and the customer must have confirmed event
  completion (Event.status == CLOSED);
* one review per commitment (also enforced by a unique column);
* a provider may answer a review once; the answer is part of the public record.
"""

from django.db import IntegrityError, transaction
from django.db.models import Avg, Count
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.commitments.models import CommitmentStatus
from apps.core.exceptions import BusinessRuleViolation, Conflict
from apps.events.models import EventStatus
from apps.reviews.models import Review, ReviewVisibility

MAX_TEXT = 1000


def _clean_rating(raw) -> int:
    try:
        value = int(raw)
    except (TypeError, ValueError):
        raise ValidationError({"rating": "Rating must be a whole number from 1 to 5."})
    if value < 1 or value > 5:
        raise ValidationError({"rating": "Rating must be between 1 and 5."})
    return value


def _clean_text(raw, field: str) -> str:
    text = (raw or "").strip()
    if len(text) > MAX_TEXT:
        raise ValidationError({field: f"Keep this under {MAX_TEXT} characters."})
    return text


def _locked_commitment(commitment_id):
    from apps.commitments.models import Commitment

    commitment = (
        Commitment.objects.select_for_update()
        .select_related("event")
        .filter(id=commitment_id)
        .first()
    )
    if commitment is None:
        raise PermissionDenied("This commitment is not available to your account.")
    return commitment


def _assert_reviewable(commitment, actor) -> None:
    if commitment.customer_id != actor.id:
        raise PermissionDenied("Only the customer who booked this commitment can review it.")
    if commitment.status != CommitmentStatus.ACTIVE:
        raise BusinessRuleViolation("A released commitment cannot be reviewed.")
    if commitment.event.delivery_confirmed_at is None:
        raise Conflict(
            "Reviews open after you confirm the event is complete. "
            "Mark the booking completed first."
        )


@transaction.atomic
def create_review(*, commitment_id, actor, rating, comment="") -> Review:
    commitment = _locked_commitment(commitment_id)
    _assert_reviewable(commitment, actor)
    value = _clean_rating(rating)
    body = _clean_text(comment, "comment")

    if Review.objects.filter(commitment=commitment).exists():
        raise Conflict("You have already reviewed this booking.")

    try:
        with transaction.atomic():
            review = Review.objects.create(
                commitment=commitment,
                event=commitment.event,
                author=actor,
                provider_id=commitment.provider_id,
                rating=value,
                comment=body,
            )
    except IntegrityError as exc:  # pragma: no cover - guarded by the row lock above
        raise Conflict("You have already reviewed this booking.") from exc
    return review


@transaction.atomic
def create_reviews_for_event(*, event, actor, rating, comment="") -> list[Review]:
    """Record the completion-screen rating for every active commitment on the event.

    The completion screen collects one rating; it applies to each specialist the
    customer actually booked. Commitments already reviewed are skipped, so calling
    this twice only adds what is missing instead of failing the whole event.
    """
    from apps.commitments.models import Commitment

    if event.customer_id != actor.id:
        raise PermissionDenied("This event is not available to your account.")
    if event.status != EventStatus.CLOSED or event.delivery_confirmed_at is None:
        raise Conflict("Confirm event completion before leaving a review.")

    value = _clean_rating(rating)
    body = _clean_text(comment, "comment")

    locked = list(
        Commitment.objects.select_for_update()
        .filter(event=event, status=CommitmentStatus.ACTIVE)
        .order_by("accepted_at")
    )
    if not locked:
        raise BusinessRuleViolation("There is no confirmed specialist to review for this event.")

    created: list[Review] = []
    for commitment in locked:
        if Review.objects.filter(commitment=commitment).exists():
            continue
        created.append(
            Review.objects.create(
                commitment=commitment,
                event=event,
                author=actor,
                provider_id=commitment.provider_id,
                rating=value,
                comment=body,
            )
        )
    if not created:
        raise Conflict("You have already reviewed the specialists booked for this event.")
    return created


@transaction.atomic
def reply_to_review(*, review_id, actor, reply) -> Review:
    review = (
        Review.objects.select_for_update()
        .filter(id=review_id)
        .first()
    )
    if review is None or review.provider_id != actor.id:
        raise PermissionDenied("This review is not available to your account.")
    text = _clean_text(reply, "reply")
    if not text:
        raise ValidationError({"reply": "Write a reply before submitting."})
    if review.provider_reply:
        raise Conflict("You have already replied to this review.")
    review.provider_reply = text
    review.provider_replied_at = timezone.now()
    review.save(update_fields=["provider_reply", "provider_replied_at", "updated_at"])
    return review


def provider_rating_summary(provider_user_ids) -> dict:
    """Average rating and count per provider, in one query, public reviews only."""
    ids = [provider_id for provider_id in provider_user_ids if provider_id]
    if not ids:
        return {}
    rows = (
        Review.objects.filter(provider_id__in=ids, visibility=ReviewVisibility.PUBLIC)
        .values("provider_id")
        .annotate(average=Avg("rating"), total=Count("id"))
    )
    return {
        row["provider_id"]: {
            "rating": round(float(row["average"]), 2),
            "review_count": row["total"],
        }
        for row in rows
    }


def rating_for_provider(provider_user_id) -> dict:
    return provider_rating_summary([provider_user_id]).get(
        provider_user_id, {"rating": None, "review_count": 0}
    )
