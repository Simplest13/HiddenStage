from django.urls import path

from apps.administration import views

app_name = "administration"

urlpatterns = [
    path("overview/", views.AdminOverviewView.as_view(), name="overview"),
    path("users/", views.AdminUserListView.as_view(), name="users"),
    path("users/<uuid:pk>/", views.AdminUserDetailView.as_view(), name="user-detail"),
    path("providers/", views.AdminProviderListView.as_view(), name="providers"),
    path(
        "providers/<uuid:pk>/verification/",
        views.AdminProviderVerificationView.as_view(),
        name="provider-verification",
    ),
    path(
        "providers/<uuid:pk>/featured/",
        views.AdminProviderFeaturedView.as_view(),
        name="provider-featured",
    ),
    path("businesses/", views.AdminBusinessListView.as_view(), name="businesses"),
    path("businesses/<uuid:pk>/", views.AdminBusinessDetailView.as_view(), name="business-detail"),
    path("events/", views.AdminEventListView.as_view(), name="events"),
    path(
        "events/<uuid:pk>/withdraw/",
        views.AdminEventWithdrawView.as_view(),
        name="event-withdraw",
    ),
    path("commitments/", views.AdminCommitmentListView.as_view(), name="commitments"),
    path("customers/", views.AdminCustomerListView.as_view(), name="customers"),
    path("customers/<uuid:pk>/", views.AdminCustomerDetailView.as_view(), name="customer-detail"),
    path("quotations/", views.AdminQuotationListView.as_view(), name="quotations"),
    path("release-status/", views.AdminReleaseStatusView.as_view(), name="release-status"),
    path("reports/", views.AdminCommunicationReportListView.as_view(), name="communication-reports"),
    path(
        "reports/<uuid:pk>/review/",
        views.AdminCommunicationReportReviewView.as_view(),
        name="communication-report-review",
    ),
    path(
        "commitments/<uuid:pk>/release/",
        views.AdminCommitmentReleaseView.as_view(),
        name="commitment-release",
    ),
    path("categories/", views.AdminCategoryListCreateView.as_view(), name="categories"),
    path("categories/<uuid:pk>/", views.AdminCategoryDetailView.as_view(), name="category-detail"),
    path("audit/", views.AdminAuditListView.as_view(), name="audit"),
    path("triage/", views.AdminTriageListView.as_view(), name="triage"),
    path(
        "triage/<str:case_type>/<uuid:case_id>/note/",
        views.AdminTriageNoteView.as_view(),
        name="triage-note",
    ),
]

