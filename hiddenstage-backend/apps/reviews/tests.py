"""Review eligibility, publication and reply rules (PRD section 17)."""

from django.test import TestCase
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from apps.commitments.services import accept_quotation
from apps.commitments.tests import invite_and_accept, make_event, submitted_quotation
from apps.core.testutils import make_customer, make_provider
from apps.events.models import EventStatus
from apps.reviews.models import Review, ReviewVisibility
from apps.reviews.services import create_review

EVENTS = "/api/v1/events/"


class ReviewFlowTests(TestCase):
    def setUp(self):
        self.customer = make_customer("reviewer@example.com")
        self.provider = make_provider("reviewed-provider@example.com")
        self.event = make_event(self.customer)
        invite_and_accept(self.event, self.provider)
        quotation = submitted_quotation(self.provider, self.event)
        revision = quotation.revisions.get()
        self.commitment = accept_quotation(
            actor=self.customer,
            quotation_id=quotation.id,
            revision_id=revision.id,
            package_keys=[],
            requirement_ids=[str(revision.items.first().requirement_id)],
        )
        self.client = APIClient()
        self.client.force_authenticate(self.customer)

    def complete_event(self, **payload):
        return self.client.post(
            f"{EVENTS}{self.event.id}/complete/", payload, format="json"
        )

    def test_review_is_refused_before_the_event_is_completed(self):
        response = self.client.post(
            f"{EVENTS}{self.event.id}/reviews/", {"rating": 5}, format="json"
        )
        self.assertEqual(response.status_code, 409, response.content)
        self.assertFalse(Review.objects.exists())

    def test_completion_with_rating_creates_a_published_review(self):
        response = self.complete_event(rating=5, feedback="Flawless setup and crew.")
        self.assertEqual(response.status_code, 200, response.content)

        review = Review.objects.get(commitment=self.commitment)
        self.assertEqual(review.rating, 5)
        self.assertEqual(review.comment, "Flawless setup and crew.")
        self.assertEqual(review.visibility, ReviewVisibility.PUBLIC)
        self.assertEqual(review.provider_id, self.provider.id)

    def test_invalid_rating_is_rejected_without_confirming_delivery(self):
        response = self.complete_event(rating=9)
        self.assertEqual(response.status_code, 400, response.content)
        self.event.refresh_from_db()
        # Accepting the last requirement closes the event; delivery confirmation is
        # the separate, customer-controlled signal that reviews depend on.
        self.assertIsNone(self.event.delivery_confirmed_at)
        self.assertFalse(Review.objects.exists())

    def test_completion_without_rating_records_no_review(self):
        response = self.complete_event(feedback="Thanks!")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertFalse(Review.objects.exists())

    def test_customer_can_review_after_completion_but_only_once(self):
        self.complete_event()

        first = self.client.post(
            f"{EVENTS}{self.event.id}/reviews/",
            {"rating": 4, "comment": "Good value."},
            format="json",
        )
        self.assertEqual(first.status_code, 201, first.content)

        second = self.client.post(
            f"{EVENTS}{self.event.id}/reviews/", {"rating": 2}, format="json"
        )
        self.assertEqual(second.status_code, 409, second.content)
        self.assertEqual(Review.objects.count(), 1)

    def test_a_different_customer_cannot_review_the_commitment(self):
        self.complete_event()
        intruder = make_customer("intruder@example.com")

        with self.assertRaises(PermissionDenied):
            create_review(
                commitment_id=self.commitment.id, actor=intruder, rating=1
            )
        self.assertFalse(Review.objects.exists())

    def test_provider_can_reply_once_and_nobody_else_can(self):
        self.complete_event(rating=5)
        review = Review.objects.get(commitment=self.commitment)

        other_provider = make_provider("other-provider@example.com")
        self.client.force_authenticate(other_provider)
        denied = self.client.post(
            f"/api/v1/reviews/{review.id}/reply/", {"reply": "Thanks"}, format="json"
        )
        self.assertEqual(denied.status_code, 403, denied.content)

        self.client.force_authenticate(self.provider)
        first = self.client.post(
            f"/api/v1/reviews/{review.id}/reply/",
            {"reply": "Thank you for having us."},
            format="json",
        )
        self.assertEqual(first.status_code, 200, first.content)
        self.assertEqual(first.data["provider_reply"], "Thank you for having us.")

        second = self.client.post(
            f"/api/v1/reviews/{review.id}/reply/", {"reply": "Again"}, format="json"
        )
        self.assertEqual(second.status_code, 409, second.content)

    def test_public_aggregate_reports_only_visible_reviews(self):
        self.complete_event(rating=4, feedback="Great crew.")
        profile = self.provider.provider_profile

        response = self.client.get(f"/api/v1/providers/{profile.id}/reviews/")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.data["review_count"], 1)
        self.assertEqual(response.data["rating"], 4.0)
        # Public payloads never carry the customer's full name or contact details.
        self.assertEqual(response.data["results"][0]["author_name"], "Test C.")
        self.assertNotIn(self.customer.email, str(response.data))

        Review.objects.update(visibility=ReviewVisibility.HIDDEN)
        hidden = self.client.get(f"/api/v1/providers/{profile.id}/reviews/")
        self.assertEqual(hidden.data["review_count"], 0)
        self.assertIsNone(hidden.data["rating"])
        self.assertEqual(hidden.data["results"], [])
