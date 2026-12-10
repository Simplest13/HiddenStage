"""Root URL configuration. The versioned API lives entirely under /api/v1/."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import HttpResponseNotFound
from django.urls import include, path, re_path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.views import AvatarMediaView
from apps.core.views import ReleaseConfigView


class RootHealthView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({
            "status": "ok",
            "service": "hiddenstage-api",
            "version": "v1",
            "health": "/api/v1/health/",
            "docs": "/api/v1/docs/",
        })

    def head(self, request):
        return Response(status=status.HTTP_200_OK)


def blocked_chat_attachment_media(request, path_fragment=""):
    """Historical chat files never become directly retrievable from dev media serving."""
    return HttpResponseNotFound()


urlpatterns = [
    path("", RootHealthView.as_view(), name="root-health"),
    path("admin/", admin.site.urls),
    path("api/v1/health/", include("apps.core.urls")),
    path("api/v1/release-config/", ReleaseConfigView.as_view(), name="release-config"),
    path("api/v1/locations/", include("apps.core.location_urls")),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/", include("apps.profiles.urls")),
    path("api/v1/", include("apps.events.urls")),
    path("api/v1/", include("apps.matching.urls")),
    path("api/v1/", include("apps.invitations.urls")),
    path("api/v1/", include("apps.quotations.urls")),
    path("api/v1/", include("apps.commitments.urls")),
    path("api/v1/", include("apps.network.urls")),
    path("api/v1/", include("apps.reviews.urls")),
    path("api/v1/admin/", include("apps.administration.urls")),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/v1/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path(
        "api/v1/redoc/",
        SpectacularRedocView.as_view(url_name="schema"),
        name="redoc",
    ),
    path(
        "private-media/avatars/<str:filename>",
        AvatarMediaView.as_view(),
        name="private-media-avatar",
    ),
    re_path(r"^private-media/chat_attachments(?:/.*)?$", blocked_chat_attachment_media, name="blocked-chat-attachment-media"),
]

if settings.DEBUG:
    # Development convenience only. Attachments are still authorized by views;
    # this route is never enabled with DEBUG off.
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
