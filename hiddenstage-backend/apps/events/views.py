"""Customer event, requirement and attachment endpoints."""

import mimetypes
import os

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Prefetch, Q
from django.http import FileResponse
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.commitments.models import Commitment
from apps.core.exceptions import Conflict
from apps.core.permissions import IsCustomer, IsCustomerOrProvider
from apps.events.attachments import scan_attachment, validate_attachment_upload
from apps.events.models import Event, EventAttachment, EventStatus, ServiceRequirement
from apps.core.release import CORPORATE_CATEGORY_CODES, customer_commercial_eligibility_error
from apps.invitations.models import Invitation
from apps.quotations.models import Quotation, QuotationRevision
from apps.events.serializers import (
    CustomerBookingSerializer,
    EventAttachmentSerializer,
    EventListSerializer,
    EventSerializer,
    EventWriteSerializer,
    PublicEventFeedSerializer,
    ServiceRequirementSerializer,
)
from apps.events.services import (
    create_event_with_requirements,
    ensure_event_editable,
    get_owned_event,
    submit_event,
    withdraw_event,
)
from apps.profiles.models import ServiceCategory


class EventListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsCustomerOrProvider]
    pagination_class = None

    def get_queryset(self):
        if self.request.user.is_provider:
            queryset = (
                Event.objects.filter(
                    Q(quotations__provider=self.request.user)
                    | Q(commitments__provider=self.request.user)
                    | Q(invitations__provider=self.request.user)
                )
                .annotate(requirement_count=Count("requirements"))
                .distinct()
                .order_by("-event_date", "-created_at")
            )
        else:
            queryset = (
                Event.objects.filter(customer=self.request.user)
                .annotate(requirement_count=Count("requirements"))
                .order_by("-event_date", "-created_at")
            )
        status_param = self.request.query_params.get("status")
        if status_param:
            queryset = queryset.filter(status=status_param.upper())
        return queryset

    def get_serializer_class(self):
        return EventListSerializer if self.request.method == "GET" else EventWriteSerializer

    @extend_schema(request=EventWriteSerializer, responses={201: EventSerializer})
    def post(self, request):
        if not request.user.is_customer:
            return Response(
                {"detail": "Only customer accounts can create events."},
                status=status.HTTP_403_FORBIDDEN,
            )
        eligibility_error = customer_commercial_eligibility_error(request.user)
        if eligibility_error:
            return Response({"detail": eligibility_error, "code": "corporate_identity_required"}, status=status.HTTP_403_FORBIDDEN)
        serializer = EventWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        requirements = data.pop("requirements", [])
        submit = data.pop("status", EventStatus.DRAFT) == EventStatus.SUBMITTED
        event = create_event_with_requirements(
            customer=request.user, payload={**data, "submit": submit}, requirements=requirements
        )
        return Response(
            EventSerializer(Event.objects.get(pk=event.pk)).data,
            status=status.HTTP_201_CREATED,
        )


class EventDetailView(APIView):
    permission_classes = [IsCustomer]

    def get_event(self, request, pk) -> Event:
        return get_owned_event(actor=request.user, event_id=pk)

    @extend_schema(responses={200: EventSerializer})
    def get(self, request, pk):
        event = self.get_event(request, pk)
        return Response(EventSerializer(event).data)

    @extend_schema(request=EventWriteSerializer, responses={200: EventSerializer})
    def patch(self, request, pk):
        return self._update(request, pk)

    def _update(self, request, pk):
        event = self.get_event(request, pk)
        ensure_event_editable(event)
        serializer = EventWriteSerializer(instance=event, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        requirements = data.pop("requirements", None)
        wants_submit = data.pop("status", None) == EventStatus.SUBMITTED
        if wants_submit:
            eligibility_error = customer_commercial_eligibility_error(request.user)
            if eligibility_error:
                return Response({"detail": eligibility_error, "code": "corporate_identity_required"}, status=status.HTTP_403_FORBIDDEN)
        with transaction.atomic():
            for field, value in data.items():
                setattr(event, field, value)
            event.save()
            if requirements is not None:
                codes = [requirement["category"] for requirement in requirements]
                categories = {
                    category.code: category
                    for category in ServiceCategory.objects.filter(
                        code__in=codes, is_active=True
                    )
                }
                unknown = sorted(set(codes) - set(categories))
                if unknown:
                    raise ValidationError(
                        {"requirements": f"Unknown service categories: {', '.join(unknown)}."}
                    )
                event.requirements.all().delete()
                for position, requirement in enumerate(requirements):
                    line = dict(requirement)
                    category = categories[line.pop("category")]
                    custom_name = line.get("custom_service_name") or ""
                    custom_desc = line.get("custom_service_description") or ""
                    if category.code == "other" or custom_name:
                        line.setdefault("custom_review_status", "PENDING")
                        line["custom_service_name"] = custom_name
                        line["custom_service_description"] = custom_desc
                    else:
                        line.setdefault("custom_review_status", "NOT_REQUIRED")
                    ServiceRequirement.objects.create(
                        event=event, position=position, category=category, **line
                    )
            if wants_submit:
                event = submit_event(event)
        event.refresh_from_db()
        return Response(EventSerializer(event).data)

    @extend_schema(responses={204: OpenApiResponse(description="Draft deleted.")})
    def delete(self, request, pk):
        event = self.get_event(request, pk)
        if event.status != EventStatus.DRAFT:
            raise Conflict(
                "Only draft events can be deleted. Withdraw a submitted event instead."
            )
        event.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class EventSubmitView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(request=None, responses={200: EventSerializer})
    def post(self, request, pk):
        event = get_owned_event(actor=request.user, event_id=pk)
        eligibility_error = customer_commercial_eligibility_error(request.user)
        if eligibility_error:
            return Response({"detail": eligibility_error, "code": "corporate_identity_required"}, status=status.HTTP_403_FORBIDDEN)
        event = submit_event(event)
        return Response(EventSerializer(event).data)


class EventWithdrawView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(request=None, responses={200: EventSerializer})
    def post(self, request, pk):
        event = get_owned_event(actor=request.user, event_id=pk)
        event = withdraw_event(event)
        return Response(EventSerializer(event).data)


class RequirementListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsCustomer]
    serializer_class = ServiceRequirementSerializer
    pagination_class = None

    def get_owned_event(self):
        return get_owned_event(
            actor=self.request.user, event_id=self.kwargs["event_pk"]
        )

    def get_queryset(self):
        return ServiceRequirement.objects.filter(
            event__customer=self.request.user, event_id=self.kwargs["event_pk"]
        ).select_related("category")

    def perform_create(self, serializer):
        event = self.get_owned_event()
        ensure_event_editable(event)
        position = event.requirements.count()
        serializer.save(event=event, position=position)


class RequirementDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsCustomer]
    serializer_class = ServiceRequirementSerializer

    def get_queryset(self):
        return ServiceRequirement.objects.filter(
            event__customer=self.request.user, event_id=self.kwargs["event_pk"]
        ).select_related("category")

    def perform_update(self, serializer):
        self._ensure_editable()
        serializer.save()

    def perform_destroy(self, instance):
        self._ensure_editable()
        instance.delete()

    def _ensure_editable(self):
        event = get_owned_event(
            actor=self.request.user, event_id=self.kwargs["event_pk"]
        )
        ensure_event_editable(event)


class EventAttachmentListCreateView(generics.ListCreateAPIView):
    """Private upload. Widget stores files under MEDIA_ROOT, never a public path."""

    permission_classes = [IsAuthenticated]
    serializer_class = EventAttachmentSerializer
    pagination_class = None
    parser_classes = [MultiPartParser, FormParser]

    def get_event(self):
        return get_owned_event(actor=self.request.user, event_id=self.kwargs["event_pk"])

    def get_queryset(self):
        return EventAttachment.objects.filter(
            event__customer=self.request.user, event_id=self.kwargs["event_pk"]
        )

    def perform_create(self, serializer):
        event = self.get_event()
        ensure_event_editable(event)
        uploads = self.request.FILES.getlist("files")
        self.batch_upload = bool(uploads)
        if not uploads:
            single_upload = self.request.FILES.get("file")
            uploads = [single_upload] if single_upload else []
        if not uploads:
            raise ValidationError({"files": "Select at least one file to upload."})

        existing_count = event.attachments.count()
        max_count = settings.ATTACHMENT_MAX_PER_EVENT
        if existing_count + len(uploads) > max_count:
            raise ValidationError(
                {"files": f"An event can hold at most {max_count} attachments; {max_count - existing_count} slot(s) remain."}
            )

        content_types = [
            validate_attachment_upload(
                upload=upload,
                declared_type=upload.content_type,
                existing_count=existing_count + index,
            )
            for index, upload in enumerate(uploads)
        ]
        attachments = []
        with transaction.atomic():
            for upload, content_type in zip(uploads, content_types):
                attachment = EventAttachment.objects.create(
                    event=event,
                    uploaded_by=self.request.user,
                    file=upload,
                    original_name=upload.name[:255],
                    content_type=content_type,
                    size_bytes=upload.size,
                )
                attachment.scan_status = scan_attachment(attachment)
                attachment.save(update_fields=["scan_status"])
                attachments.append(attachment)
        self.created_attachments = attachments

    def create(self, request, *args, **kwargs):
        self.perform_create(None)
        if self.batch_upload:
            data = self.get_serializer(self.created_attachments, many=True).data
        else:
            data = self.get_serializer(self.created_attachments[0]).data
        return Response(data, status=status.HTTP_201_CREATED)


def _safe_filename(name: str) -> str:
    clean = os.path.basename(name).replace('"', '')
    return clean or "attachment"


class EventAttachmentDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: OpenApiResponse(description="File stream.")})
    def get(self, request, event_pk, pk):
        try:
            event = Event.objects.get(pk=event_pk)
        except Event.DoesNotExist:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        from apps.events.services import can_access_event_attachments

        if not can_access_event_attachments(actor=request.user, event=event):
            return Response(
                {"detail": "You do not have permission to access attachments for this event."},
                status=status.HTTP_403_FORBIDDEN,
            )

        attachment = EventAttachment.objects.filter(id=pk, event=event).first()
        if attachment is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        if not attachment.file:
            return Response({"detail": "File not found."}, status=status.HTTP_410_GONE)
        try:
            if not attachment.file.storage.exists(attachment.file.name):
                return Response(
                    {"detail": "Attachment file was not found on storage."},
                    status=status.HTTP_410_GONE,
                )
            file_handle = attachment.file.open("rb")
        except (FileNotFoundError, OSError, ValueError):
            return Response(
                {"detail": "Attachment file was not found on storage."},
                status=status.HTTP_410_GONE,
            )

        disposition = request.query_params.get("disposition", "attachment").lower()
        as_attachment = disposition != "inline"
        safe_name = _safe_filename(attachment.original_name)
        response = FileResponse(
            file_handle,
            as_attachment=as_attachment,
            filename=safe_name,
            content_type=attachment.content_type
            or mimetypes.guess_type(safe_name)[0]
            or "application/octet-stream",
        )
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class EventAttachmentDeleteView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(request=None, responses={204: OpenApiResponse(description="Deleted.")})
    def delete(self, request, event_pk, pk):
        event = get_owned_event(actor=request.user, event_id=event_pk)
        ensure_event_editable(event)
        attachment = EventAttachment.objects.filter(id=pk, event=event).first()
        if attachment is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        attachment.file.delete(save=False)
        attachment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


def _optimized_bookings_queryset(user):
    revised_subquery = QuotationRevision.objects.filter(
        quotation__event=OuterRef("pk"), revision_number__gt=1
    )
    quote_subquery = Quotation.objects.filter(event=OuterRef("pk"))
    inv_subquery = Invitation.objects.filter(event=OuterRef("pk"))
    commitments_qs = Commitment.objects.select_related(
        "provider", "provider__provider_profile", "quotation"
    )
    requirements_qs = ServiceRequirement.objects.select_related("category")

    return (
        Event.objects.filter(customer=user)
        .annotate(
            annotated_quotations_count=Count("quotations", distinct=True),
            annotated_has_quotation=Exists(quote_subquery),
            annotated_has_revised_quotation=Exists(revised_subquery),
            annotated_has_invitation=Exists(inv_subquery),
        )
        .prefetch_related(
            Prefetch("requirements", queryset=requirements_qs),
            Prefetch("commitments", queryset=commitments_qs),
            "invoices",
        )
        .order_by("-event_date", "-created_at")
    )


class CustomerBookingsListView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(operation_id="events_bookings_list")
    def get(self, request):
        status_param = request.query_params.get("status")
        queryset = _optimized_bookings_queryset(request.user)
        if status_param and status_param != "ALL":
            queryset = queryset.filter(status=status_param.upper())
        serializer = CustomerBookingSerializer(queryset, many=True)
        return Response(serializer.data)


class CustomerBookingDetailView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(operation_id="events_bookings_detail")
    def get(self, request, pk):
        event = _optimized_bookings_queryset(request.user).filter(pk=pk).first()
        if not event:
            return Response({"detail": "Booking not found."}, status=status.HTTP_404_NOT_FOUND)
        serializer = CustomerBookingSerializer(event)
        return Response(serializer.data)


class PublicEventFeedView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        queryset = (
            Event.objects.filter(
                status=EventStatus.SUBMITTED,
                event_category__market__code="CORPORATE",
                event_category__code__in=CORPORATE_CATEGORY_CODES,
            )
            .prefetch_related("requirements", "requirements__category")
            .order_by("-created_at")[:30]
        )
        serializer = PublicEventFeedSerializer(queryset, many=True)
        return Response(serializer.data)


class EventCompleteView(APIView):
    """Customer confirms delivery completion and records a rating for each specialist.

    A rating sent with the request becomes a real, publicly attributable review per
    active commitment. Without a rating the optional note is only delivered as a
    message, so the platform never implies a rating was published when it was not.
    """

    permission_classes = [IsCustomer]

    @extend_schema(request=None, responses={200: CustomerBookingSerializer})
    def post(self, request, pk):
        import logging
        from django.db import transaction
        from django.utils import timezone
        from apps.accounts.models import Notification
        from apps.commitments.models import CommitmentStatus
        from apps.network.models import ChatMessage, Conversation

        logger = logging.getLogger(__name__)

        feedback = (request.data.get("feedback") or "").strip()
        rating = request.data.get("rating")
        if rating not in (None, ""):
            try:
                rating = int(rating)
            except (TypeError, ValueError):
                return Response(
                    {"rating": "Rating must be a whole number from 1 to 5."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if rating < 1 or rating > 5:
                return Response(
                    {"rating": "Rating must be between 1 and 5."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        with transaction.atomic():
            event = Event.objects.select_for_update().filter(customer=request.user, pk=pk).first()
            if not event:
                return Response({"detail": "Event not found."}, status=status.HTTP_404_NOT_FOUND)

            commits = list(
                event.commitments.filter(status=CommitmentStatus.ACTIVE).select_related("provider")
            )
            if not commits:
                return Response(
                    {"detail": "Cannot mark an event as complete without active specialist commitments."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            event.status = EventStatus.CLOSED
            now = timezone.now()
            event.closed_at = event.closed_at or now
            event.delivery_confirmed_at = now
            event.save(
                update_fields=[
                    "status",
                    "closed_at",
                    "delivery_confirmed_at",
                    "updated_at",
                ]
            )

            if rating is not None:
                from apps.reviews.models import Review
                from apps.reviews.services import create_review

                for commitment in commits:
                    if Review.objects.filter(commitment=commitment).exists():
                        continue
                    create_review(
                        commitment_id=commitment.id,
                        actor=request.user,
                        rating=rating,
                        comment=feedback,
                    )

        for c in commits:
            try:
                Notification.objects.create(
                    user=c.provider,
                    event=event,
                    title="Event Completed",
                    message=f"{request.user.full_name} confirmed completion of {event.name}. Congratulations!",
                    notification_type="BOOKING",
                    action_url="/app/provider/commitments",
                )
            except Exception as e:
                logger.warning("Failed to create provider completion notification: %s", e)

            if feedback and rating is None:
                try:
                    conv, _ = Conversation.objects.get_or_create(
                        customer=request.user,
                        provider=c.provider,
                        defaults={"event": event},
                    )
                    ChatMessage.objects.create(
                        conversation=conv,
                        sender=request.user,
                        content=f"Event Completion Feedback for {event.name}:\n⭐ {feedback}",
                    )
                except Exception as e:
                    logger.warning("Failed to create chat feedback message: %s", e)

        try:
            Notification.objects.create(
                user=request.user,
                event=event,
                title="Event Completed",
                message=f"You marked {event.name} as successfully completed. Invoices and records are finalized.",
                notification_type="BOOKING",
                action_url="/app/bookings",
            )
        except Exception as e:
            logger.warning("Failed to create customer completion notification: %s", e)

        return Response(CustomerBookingSerializer(event).data)
