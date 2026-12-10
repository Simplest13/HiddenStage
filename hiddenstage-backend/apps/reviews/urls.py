from django.urls import path

from apps.reviews import views

app_name = "reviews"

urlpatterns = [
    path(
        "events/<uuid:event_pk>/reviews/",
        views.EventReviewCreateView.as_view(),
        name="event-reviews",
    ),
    path(
        "commitments/<uuid:commitment_pk>/review/",
        views.CommitmentReviewCreateView.as_view(),
        name="commitment-review",
    ),
    path(
        "providers/<uuid:provider_id>/reviews/",
        views.ProviderReviewListView.as_view(),
        name="provider-reviews",
    ),
    path(
        "reviews/<uuid:pk>/reply/",
        views.ReviewReplyView.as_view(),
        name="review-reply",
    ),
]
