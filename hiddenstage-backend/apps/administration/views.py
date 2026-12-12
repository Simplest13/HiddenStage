"""Protected administrative API endpoints under /api/v1/admin/."""

from django.core.cache import cache
from django.db import transaction
from django.db.models import Count, Prefetch, Q
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.administration.models import AdminAuditAction, AdminAuditLog
from apps.administration.serializers import (
    AdminBusinessSerializer,
    AdminCustomerSerializer,
    AdminBusinessUpdateSerializer,
    AdminCategorySerializer,
    AdminCategoryUpdateSerializer,
    AdminCommitmentSerializer,
    AdminEventSerializer,
    AdminProviderSerializer,
    AdminReasonSerializer,
    AdminTriageCaseSerializer,
    AdminTriageCaseWithNoteSerializer,
    AdminTriageNoteRequestSerializer,
    AdminUserSerializer,
    AdminUserUpdateSerializer,
    ProviderFeaturedActionSerializer,
    ProviderVerificationActionSerializer,
    UnifiedAuditEntrySerializer,
)
from apps.administration.services import (
    add_triage_note,
    create_category_as_admin,
    get_overview_metrics,
    list_unified_audit_entries,
    release_commitment_as_admin,
    set_provider_featured,
    set_provider_verification,
    triage_case_from_event,
    triage_case_from_provider,
    update_business_admin,
    update_category_as_admin,
    update_user_admin,
    withdraw_event_as_admin,
)
from apps.commitments.models import Commitment
from apps.core.release import public_release_config
from apps.core.permissions import (
    IsCommunicationReportReviewer,
    IsCommunicationReportViewer,
    IsStaffUser,
)
from apps.events.models import Event
from apps.network.models import CommunicationReport, CommunicationReportAudit
from apps.profiles.models import (
    Business,
    BusinessRepresentative,
    CustomerProfile,
    ProviderProfile,
    ServiceCategory,
)
from apps.quotations.models import Quotation, RevisionStatus


class AdminOverviewView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(responses={200: None}, operation_id="admin_overview")
    def get(self, request):
        cached = cache.get("admin:overview_data")
        if cached is not None:
            return Response(cached)
        metrics = get_overview_metrics()
        recent_audit = UnifiedAuditEntrySerializer(
            list_unified_audit_entries(source="all", limit=10), many=True
        ).data
        payload = {"metrics": metrics, "recent_audit": recent_audit}
        cache.set("admin:overview_data", payload, timeout=30)
        return Response(payload)


class AdminUserListView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(responses={200: AdminUserSerializer(many=True)}, operation_id="admin_users_list")
    def get(self, request):
        qs = User.objects.select_related("customer_profile", "provider_profile").order_by(
            "-date_joined"
        )
        role = (request.query_params.get("role") or "").strip().upper()
        if role:
            qs = qs.filter(role=role)
        is_active = (request.query_params.get("is_active") or "").strip().lower()
        if is_active in {"1", "true"}:
            qs = qs.filter(is_active=True)
        elif is_active in {"0", "false"}:
            qs = qs.filter(is_active=False)
        is_staff = (request.query_params.get("is_staff") or "").strip().lower()
        if is_staff in {"1", "true"}:
            qs = qs.filter(is_staff=True)
        elif is_staff in {"0", "false"}:
            qs = qs.filter(is_staff=False)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(email__icontains=q) | Q(full_name__icontains=q) | Q(phone__icontains=q)
            )
        return Response(AdminUserSerializer(qs[:200], many=True).data)


class AdminUserDetailView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        request=AdminUserUpdateSerializer,
        responses={200: AdminUserSerializer},
        operation_id="admin_user_update",
    )
    def patch(self, request, pk):
        payload = AdminUserUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        user = update_user_admin(
            actor=request.user,
            user_id=pk,
            is_active=data.get("is_active"),
            is_staff=data.get("is_staff"),
            mark_email_verified=data.get("mark_email_verified", False),
            note=data.get("note", ""),
        )
        user = User.objects.select_related("customer_profile", "provider_profile").get(pk=user.pk)
        return Response(AdminUserSerializer(user).data)


class AdminProviderListView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        responses={200: AdminProviderSerializer(many=True)},
        operation_id="admin_providers_list",
    )
    def get(self, request):
        qs = (
            ProviderProfile.objects.select_related("user", "business")
            .prefetch_related("services__category", "coverage")
            .order_by("-created_at")
        )
        ver = (request.query_params.get("verification_status") or "").strip().upper()
        if ver:
            qs = qs.filter(verification_status=ver)
        feat = (request.query_params.get("featured") or "").strip().lower()
        if feat in ("true", "1"):
            qs = qs.filter(is_featured=True)
        elif feat in ("false", "0"):
            qs = qs.filter(is_featured=False)
        kind = (request.query_params.get("kind") or "").strip().upper()
        if kind:
            qs = qs.filter(kind=kind)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(display_name__icontains=q)
                | Q(user__email__icontains=q)
                | Q(user__full_name__icontains=q)
                | Q(business__name__icontains=q)
            )
        return Response(AdminProviderSerializer(qs[:200], many=True).data)


class AdminProviderVerificationView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        request=ProviderVerificationActionSerializer,
        responses={200: AdminProviderSerializer},
        operation_id="admin_provider_verify",
    )
    def post(self, request, pk):
        payload = ProviderVerificationActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        profile = set_provider_verification(
            actor=request.user,
            provider_id=pk,
            verification_status=payload.validated_data["verification_status"],
            note=payload.validated_data.get("note", ""),
        )
        profile = (
            ProviderProfile.objects.select_related("user", "business")
            .prefetch_related("services__category", "coverage")
            .get(pk=profile.pk)
        )
        return Response(AdminProviderSerializer(profile).data)


class AdminProviderFeaturedView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        request=ProviderFeaturedActionSerializer,
        responses={200: AdminProviderSerializer},
        operation_id="admin_provider_set_featured",
    )
    def post(self, request, pk):
        payload = ProviderFeaturedActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        profile = set_provider_featured(
            actor=request.user,
            provider_id=pk,
            is_featured=payload.validated_data["is_featured"],
            note=payload.validated_data.get("note", ""),
        )
        profile = (
            ProviderProfile.objects.select_related("user", "business")
            .prefetch_related("services__category", "coverage")
            .get(pk=profile.pk)
        )
        return Response(AdminProviderSerializer(profile).data)


class AdminBusinessListView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        responses={200: AdminBusinessSerializer(many=True)},
        operation_id="admin_businesses_list",
    )
    def get(self, request):
        qs = Business.objects.prefetch_related("representatives__user").order_by("name")
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(city__icontains=q) | Q(state__icontains=q))
        return Response(AdminBusinessSerializer(qs[:200], many=True).data)


class AdminBusinessDetailView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        request=AdminBusinessUpdateSerializer,
        responses={200: AdminBusinessSerializer},
        operation_id="admin_business_update",
    )
    def patch(self, request, pk):
        payload = AdminBusinessUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        business = update_business_admin(
            actor=request.user,
            business_id=pk,
            is_active=data.get("is_active"),
            name=data.get("name"),
            city=data.get("city"),
            state=data.get("state"),
            note=data.get("note", ""),
        )
        business = Business.objects.prefetch_related("representatives__user").get(pk=business.pk)
        return Response(AdminBusinessSerializer(business).data)


class AdminEventListView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(responses={200: AdminEventSerializer(many=True)}, operation_id="admin_events_list")
    def get(self, request):
        qs = (
            Event.objects.select_related("customer")
            .annotate(requirement_count=Count("requirements"))
            .order_by("-created_at")
        )
        status_filter = (request.query_params.get("status") or "").strip().upper()
        if status_filter:
            qs = qs.filter(status=status_filter)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(name__icontains=q)
                | Q(city__icontains=q)
                | Q(customer__email__icontains=q)
                | Q(customer__full_name__icontains=q)
            )
        return Response(AdminEventSerializer(qs[:200], many=True).data)


class AdminEventWithdrawView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        request=AdminReasonSerializer,
        responses={200: AdminEventSerializer},
        operation_id="admin_event_withdraw",
    )
    def post(self, request, pk):
        payload = AdminReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        event = withdraw_event_as_admin(
            actor=request.user,
            event_id=pk,
            reason=payload.validated_data.get("reason", ""),
        )
        event = (
            Event.objects.select_related("customer")
            .annotate(requirement_count=Count("requirements"))
            .get(pk=event.pk)
        )
        return Response(AdminEventSerializer(event).data)


class AdminCommitmentListView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        responses={200: AdminCommitmentSerializer(many=True)},
        operation_id="admin_commitments_list",
    )
    def get(self, request):
        qs = (
            Commitment.objects.select_related("event", "customer", "provider")
            .prefetch_related("lines")
            .order_by("-accepted_at")
        )
        status_filter = (request.query_params.get("status") or "").strip().upper()
        if status_filter:
            qs = qs.filter(status=status_filter)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(event__name__icontains=q)
                | Q(customer__email__icontains=q)
                | Q(provider__email__icontains=q)
            )
        return Response(AdminCommitmentSerializer(qs[:200], many=True).data)


class AdminCommitmentReleaseView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        request=AdminReasonSerializer,
        responses={200: AdminCommitmentSerializer},
        operation_id="admin_commitment_release",
    )
    def post(self, request, pk):
        payload = AdminReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        commitment = release_commitment_as_admin(
            actor=request.user,
            commitment_id=pk,
            reason=payload.validated_data.get("reason", ""),
        )
        commitment = (
            Commitment.objects.select_related("event", "customer", "provider")
            .prefetch_related("lines")
            .get(pk=commitment.pk)
        )
        return Response(AdminCommitmentSerializer(commitment).data)


class AdminCategoryListCreateView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        responses={200: AdminCategorySerializer(many=True)},
        operation_id="admin_categories_list",
    )
    def get(self, request):
        qs = ServiceCategory.objects.all().order_by("sort_order", "name")
        return Response(AdminCategorySerializer(qs, many=True).data)

    @extend_schema(
        request=AdminCategorySerializer,
        responses={201: AdminCategorySerializer},
        operation_id="admin_category_create",
    )
    def post(self, request):
        serializer = AdminCategorySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = create_category_as_admin(
            actor=request.user, data=serializer.validated_data
        )
        return Response(AdminCategorySerializer(category).data, status=status.HTTP_201_CREATED)


class AdminCategoryDetailView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        request=AdminCategoryUpdateSerializer,
        responses={200: AdminCategorySerializer},
        operation_id="admin_category_update",
    )
    def patch(self, request, pk):
        serializer = AdminCategoryUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = update_category_as_admin(
            actor=request.user, category_id=pk, data=serializer.validated_data
        )
        return Response(AdminCategorySerializer(category).data)


class AdminTriageListView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        responses={200: AdminTriageCaseSerializer(many=True)},
        operation_id="admin_triage_list",
    )
    def get(self, request):
        """Combined support triage queue: open event requests and provider profiles
        awaiting verification review. This is the first triage surface; it reuses existing
        admin-actionable items rather than a separate case store."""
        event_ids = (
            Event.objects.filter(status__in=["SUBMITTED", "DRAFT", "CLOSED"])
            .order_by("-created_at")
            .values_list("id", flat=True)[:100]
        )
        provider_ids = (
            ProviderProfile.objects.filter(
                verification_status__in=["UNVERIFIED", "PENDING", "REJECTED"]
            )
            .order_by("-created_at")
            .values_list("id", flat=True)[:100]
        )

        cases: list[dict] = []
        for eid in event_ids:
            case = triage_case_from_event(event_id=eid)
            if case:
                cases.append(case)
        for pid in provider_ids:
            case = triage_case_from_provider(provider_id=pid)
            if case:
                cases.append(case)

        cases.sort(key=lambda c: c["created_at"], reverse=True)
        return Response(AdminTriageCaseSerializer(cases[:100], many=True).data)


class AdminCustomerListView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, request):
        representative_qs = BusinessRepresentative.objects.filter(is_active=True).select_related("user")
        qs = CustomerProfile.objects.select_related("user", "business").prefetch_related(
            Prefetch(
                "business__representatives",
                queryset=representative_qs,
                to_attr="active_representatives",
            )
        ).order_by("-created_at")
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(user__email__icontains=q)
                | Q(user__full_name__icontains=q)
                | Q(business__name__icontains=q)
                | Q(city__icontains=q)
                | Q(state__icontains=q)
            )
        is_active = (request.query_params.get("is_active") or "").strip().lower()
        if is_active in {"1", "true"}:
            qs = qs.filter(user__is_active=True)
        elif is_active in {"0", "false"}:
            qs = qs.filter(user__is_active=False)
        return Response(AdminCustomerSerializer(qs[:200], many=True).data)


class AdminCustomerDetailView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, request, pk):
        profile = (
            CustomerProfile.objects.select_related("user", "business")
            .prefetch_related(
                Prefetch(
                    "business__representatives",
                    queryset=BusinessRepresentative.objects.filter(is_active=True).select_related("user"),
                    to_attr="active_representatives",
                )
            )
            .filter(pk=pk)
            .first()
        )
        if profile is None:
            raise NotFound("Customer profile not found.")
        payload = AdminCustomerSerializer(profile).data
        payload["procurement"] = {
            "event_count": profile.user.events.count(),
            "submitted_event_count": profile.user.events.filter(status="SUBMITTED").count(),
            "commitment_count": profile.user.commitments.count(),
            "active_commitment_count": profile.user.commitments.filter(status="ACTIVE").count(),
        }
        return Response(payload)


class AdminQuotationListView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, request):
        qs = (
            Quotation.objects.filter(
                current_revision__status=RevisionStatus.SUBMITTED,
            )
            .select_related("event", "provider", "current_revision")
            .prefetch_related("revisions__items__requirement")
            .order_by("-updated_at")
        )
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(event__name__icontains=q)
                | Q(provider__email__icontains=q)
                | Q(provider__full_name__icontains=q)
            )
        rows = []
        for quotation in qs[:200]:
            revision = quotation.current_revision
            rows.append({
                "id": str(quotation.id),
                "event": str(quotation.event_id),
                "event_name": quotation.event.name,
                "provider": str(quotation.provider_id),
                "provider_name": quotation.provider.full_name,
                "status": quotation.status,
                "revision_id": str(revision.id),
                "revision_number": revision.revision_number,
                "revision_status": revision.status,
                "total_paise": revision.total_paise,
                "submitted_at": revision.submitted_at,
                "valid_until": revision.valid_until,
            })
        return Response(rows)


class AdminReleaseStatusView(APIView):
    permission_classes = [IsStaffUser]

    def get(self, request):
        return Response(public_release_config())


class AdminCommunicationReportListView(APIView):
    permission_classes = [IsCommunicationReportViewer]

    def get(self, request):
        qs = CommunicationReport.objects.select_related(
            "reporter", "reported_user", "conversation", "message"
        ).order_by("-created_at")
        status_filter = (request.query_params.get("status") or "").strip().upper()
        if status_filter:
            qs = qs.filter(status=status_filter)
        rows = []
        for report in qs[:200]:
            rows.append({
                "id": str(report.id),
                "category": report.category,
                "status": report.status,
                "description": report.description,
                "reporter_id": str(report.reporter_id),
                "reported_user_id": str(report.reported_user_id),
                "conversation_id": str(report.conversation_id) if report.conversation_id else None,
                "message_id": str(report.message_id) if report.message_id else None,
                "reviewer_id": str(report.reviewer_id) if report.reviewer_id else None,
                "review_outcome": report.review_outcome,
                "reviewed_at": report.reviewed_at,
                "created_at": report.created_at,
            })
        return Response(rows)


class AdminCommunicationReportReviewView(APIView):
    permission_classes = [IsCommunicationReportReviewer]

    @transaction.atomic
    def post(self, request, pk):
        report = CommunicationReport.objects.select_for_update().filter(pk=pk).first()
        if report is None:
            raise NotFound("Communication report not found.")
        status_value = str(request.data.get("status") or "").strip().upper()
        outcome = str(request.data.get("outcome") or "").strip()
        allowed = {
            "OPEN": {"IN_REVIEW", "DISMISSED"},
            "IN_REVIEW": {"RESOLVED", "DISMISSED"},
        }
        if status_value not in allowed.get(report.status, set()):
            raise ValidationError({"status": "This report status transition is not allowed."})
        if status_value in {"RESOLVED", "DISMISSED"} and not outcome:
            raise ValidationError({"outcome": "A review outcome is required."})

        previous = report.status
        report.status = status_value
        report.reviewer = request.user
        report.review_outcome = outcome
        report.reviewed_at = timezone.now() if status_value in {"RESOLVED", "DISMISSED"} else None
        report.save(update_fields=["status", "reviewer", "review_outcome", "reviewed_at", "updated_at"])
        CommunicationReportAudit.objects.create(
            report=report,
            actor=request.user,
            from_status=previous,
            to_status=status_value,
            action="STATUS_CHANGE",
            note=outcome[:2000],
        )
        return Response({
            "id": str(report.id),
            "status": report.status,
            "reviewer_id": str(request.user.id),
            "review_outcome": report.review_outcome,
            "reviewed_at": report.reviewed_at,
        })


class AdminTriageNoteView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        request=AdminTriageNoteRequestSerializer,
        responses={200: AdminTriageCaseWithNoteSerializer},
        operation_id="admin_triage_note",
    )
    def post(self, request, case_type, case_id):
        payload = AdminTriageNoteRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data

        if case_type not in {"event_request", "provider_verification"}:
            raise ValidationError({"case_type": "Unknown case type."})

        case = triage_case_from_case_type(case_type, case_id)
        if case is None:
            raise NotFound(f"{case_type} case not found.")

        add_triage_note(
            actor=request.user,
            case_type=case_type,
            case_id=case_id,
            triage_note=data["triage_note"],
            note=data.get("note", ""),
        )

        updated = triage_case_with_note(case_type, case_id)
        if updated is None:
            raise NotFound(f"{case_type} case not found.")
        return Response(AdminTriageCaseWithNoteSerializer(updated).data)


def triage_case_from_case_type(case_type: str, case_id: str) -> dict | None:
    if case_type == "event_request":
        return triage_case_from_event(event_id=case_id)
    if case_type == "provider_verification":
        return triage_case_from_provider(provider_id=case_id)
    return None


def triage_case_with_note(case_type: str, case_id: str) -> dict | None:
    case = triage_case_from_case_type(case_type, case_id)
    if case is None:
        return None
    triage_note = triage_note_for_case(case_type, case_id)
    return {**case, "triage_note": triage_note}


def triage_note_for_case(case_type: str, case_id: str) -> str:
    row = AdminAuditLog.objects.filter(
        action=AdminAuditAction.TRIAGE_NOTE_ADDED, target_type=case_type, target_id=case_id
    ).order_by("-created_at").first()
    if row is None:
        return ""
    return (row.metadata or {}).get("triage_note", "")


class AdminAuditListView(APIView):
    permission_classes = [IsStaffUser]

    @extend_schema(
        responses={200: UnifiedAuditEntrySerializer(many=True)},
        operation_id="admin_audit_list",
    )
    def get(self, request):
        source = (request.query_params.get("source") or "all").strip().lower()
        if source not in {"all", "admin", "commitments"}:
            source = "all"
        q = (request.query_params.get("q") or "").strip()
        try:
            limit = min(max(int(request.query_params.get("limit", 100)), 1), 250)
        except (TypeError, ValueError):
            limit = 100
        entries = list_unified_audit_entries(source=source, query=q, limit=limit)
        return Response(UnifiedAuditEntrySerializer(entries, many=True).data)

