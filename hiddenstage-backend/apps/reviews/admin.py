"""Django admin surface for moderation of reviews.

Abusive or inaccurate reviews are hidden here rather than deleted, so the audit
history of what a customer submitted is preserved.
"""

from django.contrib import admin

from apps.reviews.models import Review


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("provider", "author", "rating", "visibility", "created_at")
    list_filter = ("visibility", "rating")
    search_fields = ("provider__email", "provider__full_name", "author__email", "comment")
    readonly_fields = ("commitment", "event", "author", "provider", "created_at", "updated_at")
    ordering = ("-created_at",)
