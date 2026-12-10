from django.contrib import admin

from apps.network.models import CommunicationReport, CommunicationReportAudit, NetworkAssociation, NetworkInvitation, WorkerAssignment


@admin.register(CommunicationReport)
class CommunicationReportAdmin(admin.ModelAdmin):
    list_display = ("id", "category", "status", "reporter", "reported_user", "created_at")
    list_filter = ("status", "category")
    search_fields = ("reporter__email", "reported_user__email", "category")
    readonly_fields = ("id", "created_at", "updated_at")

    def has_view_permission(self, request, obj=None):
        return bool(request.user.is_superuser or request.user.has_perm("network.view_communicationreport"))

    def has_change_permission(self, request, obj=None):
        return bool(request.user.is_superuser or request.user.has_perm("network.change_communicationreport"))

    def has_delete_permission(self, request, obj=None):
        return False

    def change_view(self, request, object_id, form_url="", extra_context=None):
        report = self.get_queryset(request).filter(pk=object_id).first()
        if report:
            CommunicationReportAudit.objects.create(
                report=report, actor=request.user, from_status=report.status,
                to_status=report.status, action="EVIDENCE_VIEWED",
                note="Protected report evidence viewed by authorized reviewer",
            )
        return super().change_view(request, object_id, form_url, extra_context)

    def save_model(self, request, obj, form, change):
        previous = CommunicationReport.objects.filter(pk=obj.pk).first() if change else None
        super().save_model(request, obj, form, change)
        if previous and previous.status != obj.status:
            CommunicationReportAudit.objects.create(
                report=obj, actor=request.user, from_status=previous.status,
                to_status=obj.status, action="STATUS_CHANGE", note=obj.review_outcome[:2000],
            )


@admin.register(CommunicationReportAudit)
class CommunicationReportAuditAdmin(admin.ModelAdmin):
    list_display = ("id", "report", "actor", "from_status", "to_status", "created_at")
    readonly_fields = ("id", "created_at", "report", "actor", "from_status", "to_status", "action", "note")

    def has_view_permission(self, request, obj=None):
        return bool(request.user.is_superuser or request.user.has_perm("network.view_communicationreport"))

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(NetworkInvitation)
class NetworkInvitationAdmin(admin.ModelAdmin):
    list_display = ("id", "manager", "worker", "status", "expires_at", "created_at")
    list_filter = ("status",)
    search_fields = ("manager__email", "worker__email")
    readonly_fields = ("id", "created_at", "updated_at", "responded_at")


@admin.register(NetworkAssociation)
class NetworkAssociationAdmin(admin.ModelAdmin):
    list_display = ("id", "manager", "worker", "status", "associated_at", "ended_at")
    list_filter = ("status",)
    search_fields = ("manager__email", "worker__email")
    readonly_fields = ("id", "associated_at", "ended_at")


@admin.register(WorkerAssignment)
class WorkerAssignmentAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "role",
        "manager",
        "worker",
        "status",
        "event_date",
        "compensation_paise",
        "created_at",
    )
    list_filter = ("status", "event_date")
    search_fields = ("role", "manager__email", "worker__email", "location")
    readonly_fields = (
        "id",
        "created_at",
        "updated_at",
        "responded_at",
        "started_at",
        "completed_at",
        "cancelled_at",
    )

