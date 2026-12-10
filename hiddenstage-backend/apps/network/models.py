"""Manager–Worker network, invitations and work assignments.

A Worker is an independent provider account. Associations are deliberately
non-exclusive: one Worker may hold active associations with several Managers, and
ending an association only ends that relationship. Assignment rows and invitation
history are retained.
"""

import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.commitments.models import Commitment
from apps.core.models import TimeStampedModel, UUIDModel, money_field, non_negative_check


class NetworkInvitationStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    ACCEPTED = "ACCEPTED", "Accepted"
    DECLINED = "DECLINED", "Declined"
    CANCELLED = "CANCELLED", "Cancelled"
    EXPIRED = "EXPIRED", "Expired"


class InvitationInitiator(models.TextChoices):
    MANAGER_INVITES = "MANAGER_INVITES", "Manager invites"
    PROFESSIONAL_REQUESTS = "PROFESSIONAL_REQUESTS", "Professional requests"


class AssociationStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Active"
    ENDED = "ENDED", "Ended"


class AssignmentStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    SENT = "SENT", "Sent"
    ACCEPTED = "ACCEPTED", "Accepted"
    DECLINED = "DECLINED", "Declined"
    IN_PROGRESS = "IN_PROGRESS", "In progress"
    COMPLETED = "COMPLETED", "Completed"
    CANCELLED = "CANCELLED", "Cancelled"
    REASSIGNED = "REASSIGNED", "Reassigned"


class NetworkInvitation(UUIDModel, TimeStampedModel):
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="sent_network_invitations",
    )
    worker = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="received_network_invitations",
    )
    message = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=NetworkInvitationStatus.choices,
        default=NetworkInvitationStatus.PENDING,
    )
    initiated_by = models.CharField(
        max_length=30,
        choices=InvitationInitiator.choices,
        default=InvitationInitiator.MANAGER_INVITES,
        null=True,
        blank=True,
    )
    expires_at = models.DateTimeField()
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["manager", "status"], name="netinv_manager_status_idx"),
            models.Index(fields=["worker", "status"], name="netinv_worker_status_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(manager=models.F("worker")),
                name="network_invitation_distinct_users",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    status__in=["PENDING", "ACCEPTED", "DECLINED", "CANCELLED", "EXPIRED"]
                ),
                name="network_invitation_status_valid",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(
                        initiated_by__in=["MANAGER_INVITES", "PROFESSIONAL_REQUESTS"]
                    )
                    | models.Q(initiated_by__isnull=True)
                ),
                name="network_invitation_direction_valid",
            ),
            models.UniqueConstraint(
                fields=["manager", "worker"],
                condition=models.Q(status="PENDING"),
                name="uniq_pending_network_invitation",
            ),
        ]

    @property
    def is_expired(self) -> bool:
        return (
            self.status == NetworkInvitationStatus.PENDING
            and self.expires_at <= timezone.now()
        )

    def __str__(self):
        return f"Network invitation {self.manager_id} → {self.worker_id}"


class NetworkAssociation(UUIDModel):
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="worker_associations",
    )
    worker = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="manager_associations",
    )
    status = models.CharField(
        max_length=20,
        choices=AssociationStatus.choices,
        default=AssociationStatus.ACTIVE,
    )
    associated_at = models.DateTimeField(default=timezone.now)
    ended_at = models.DateTimeField(null=True, blank=True)
    ended_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="ended_network_associations",
    )
    ended_reason = models.TextField(blank=True)

    class Meta:
        ordering = ["-associated_at"]
        indexes = [
            models.Index(fields=["manager", "status"], name="netassoc_manager_status_idx"),
            models.Index(fields=["worker", "status"], name="netassoc_worker_status_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(manager=models.F("worker")),
                name="network_association_distinct_users",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["ACTIVE", "ENDED"]),
                name="network_association_status_valid",
            ),
            models.UniqueConstraint(
                fields=["manager", "worker"],
                condition=models.Q(status="ACTIVE"),
                name="uniq_active_network_association",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status="ACTIVE", ended_at__isnull=True)
                    | models.Q(status="ENDED")
                ),
                name="network_association_end_consistency",
            ),
        ]

    def __str__(self):
        return f"{self.manager_id} ↔ {self.worker_id} ({self.status})"


class WorkerAssignment(UUIDModel, TimeStampedModel):
    """A Manager's work allocation to one Worker for an accepted commitment."""

    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="issued_assignments",
    )
    worker = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="received_assignments",
    )
    commitment = models.ForeignKey(
        Commitment,
        on_delete=models.PROTECT,
        related_name="worker_assignments",
    )
    replaces = models.OneToOneField(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="replacement",
    )
    role = models.CharField(max_length=120)
    task_description = models.TextField()
    instructions = models.TextField(blank=True)
    event_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    reporting_time = models.TimeField(null=True, blank=True)
    location = models.TextField(blank=True)
    compensation_paise = money_field(null=True, blank=True)
    response_deadline = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=AssignmentStatus.choices,
        default=AssignmentStatus.SENT,
    )
    responded_at = models.DateTimeField(null=True, blank=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    response_note = models.TextField(blank=True)
    cancellation_reason = models.TextField(blank=True)
    completion_notes = models.TextField(blank=True)

    class Meta:
        ordering = ["event_date", "start_time", "created_at"]
        indexes = [
            models.Index(
                fields=["worker", "event_date", "status"], name="assign_worker_date_status_idx"
            ),
            models.Index(fields=["manager", "status"], name="assign_manager_status_idx"),
            models.Index(fields=["commitment", "status"], name="assign_commitment_status_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(manager=models.F("worker")),
                name="assignment_distinct_users",
            ),
            models.CheckConstraint(
                condition=models.Q(end_time__gt=models.F("start_time")),
                name="assignment_end_after_start",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    status__in=[
                        "DRAFT",
                        "SENT",
                        "ACCEPTED",
                        "DECLINED",
                        "IN_PROGRESS",
                        "COMPLETED",
                        "CANCELLED",
                        "REASSIGNED",
                    ]
                ),
                name="assignment_status_valid",
            ),
            non_negative_check("compensation_paise", "assignment_compensation_non_negative"),
        ]

    def __str__(self):
        return f"{self.role} for {self.worker_id} on {self.event_date}"


class CustomerConnectionStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    ACCEPTED = "ACCEPTED", "Accepted"
    DECLINED = "DECLINED", "Declined"
    WITHDRAWN = "WITHDRAWN", "Withdrawn"
    EXPIRED = "EXPIRED", "Expired"
    DISCONNECTED = "DISCONNECTED", "Disconnected"
    # Compatibility-only state for rows created by the old immediate-active path.
    LEGACY_ACTIVE = "LEGACY_ACTIVE", "Legacy active"


class CustomerConnectionInitiator(models.TextChoices):
    CUSTOMER = "CUSTOMER", "Customer"
    MANAGER = "MANAGER", "Manager"


class CustomerConnectionLegacySource(models.TextChoices):
    EXPLICIT_REQUEST = "EXPLICIT_REQUEST", "Explicit request"
    LEGACY_IMMEDIATE_ACTIVE = "LEGACY_IMMEDIATE_ACTIVE", "Legacy immediate active"


class CustomerConnectionRestrictionStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Active"
    REMOVED = "REMOVED", "Removed"


class CustomerConnectionTransitionAction(models.TextChoices):
    REQUESTED = "REQUESTED", "Requested"
    ACCEPTED = "ACCEPTED", "Accepted"
    DECLINED = "DECLINED", "Declined"
    WITHDRAWN = "WITHDRAWN", "Withdrawn"
    EXPIRED = "EXPIRED", "Expired"
    DISCONNECTED = "DISCONNECTED", "Disconnected"
    BLOCKED = "BLOCKED", "Blocked"
    UNBLOCKED = "UNBLOCKED", "Unblocked"


class CommunicationPair(UUIDModel, TimeStampedModel):
    """Stable customer-manager synchronization boundary; never implies consent."""

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="communication_pairs_as_customer"
    )
    manager = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="communication_pairs_as_manager"
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["customer", "manager"], name="uniq_communication_pair"),
            models.CheckConstraint(condition=~models.Q(customer=models.F("manager")), name="communication_pair_distinct"),
        ]
        indexes = [
            models.Index(fields=["customer", "manager"], name="comm_pair_customer_manager_idx"),
        ]


class CustomerConnection(UUIDModel, TimeStampedModel):
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="customer_network"
    )
    pair = models.ForeignKey(
        CommunicationPair, on_delete=models.PROTECT, null=True, blank=True, related_name="connections"
    )
    provider = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="connected_customers"
    )
    notes = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=CustomerConnectionStatus.choices,
        default=CustomerConnectionStatus.LEGACY_ACTIVE,
    )
    initiated_by = models.CharField(
        max_length=20,
        choices=CustomerConnectionInitiator.choices,
        null=True,
        blank=True,
    )
    legacy_source = models.CharField(
        max_length=30,
        choices=CustomerConnectionLegacySource.choices,
        default=CustomerConnectionLegacySource.LEGACY_IMMEDIATE_ACTIVE,
    )
    request_attempt_id = models.UUIDField(default=uuid.uuid4, editable=False)
    request_sequence = models.PositiveIntegerField(default=1)
    request_created_at = models.DateTimeField(default=timezone.now)
    request_expires_at = models.DateTimeField(null=True, blank=True)
    decision_at = models.DateTimeField(null=True, blank=True)
    decision_actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="customer_connection_decisions",
    )
    disconnected_at = models.DateTimeField(null=True, blank=True)
    disconnected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="customer_connection_disconnections",
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["provider", "customer"], name="cust_conn_prov_cust_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "provider"], name="uniq_customer_provider_connection"
            ),
            models.CheckConstraint(
                condition=~models.Q(customer=models.F("provider")),
                name="cust_conn_distinct_accounts",
            ),
            models.CheckConstraint(
                condition=models.Q(
                    status__in=[
                        "PENDING", "ACCEPTED", "DECLINED", "WITHDRAWN", "EXPIRED",
                        "DISCONNECTED", "LEGACY_ACTIVE",
                    ]
                ),
                name="cust_conn_status_valid",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status__in=["ACCEPTED", "DECLINED", "EXPIRED"], decision_at__isnull=False)
                    | models.Q(status__in=["PENDING", "LEGACY_ACTIVE"], decision_at__isnull=True)
                    | models.Q(status__in=["WITHDRAWN", "DISCONNECTED"])
                ),
                name="cust_conn_decision_consistent",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status="DISCONNECTED", disconnected_at__isnull=False)
                    | ~models.Q(status="DISCONNECTED")
                ),
                name="cust_conn_disconnect_consistent",
            ),
            models.CheckConstraint(
                condition=models.Q(request_sequence__gte=1),
                name="cust_conn_request_sequence_positive",
            ),
        ]

    def __str__(self):
        return f"Connection: {self.customer_id} <-> {self.provider_id}"


class CustomerConnectionRestriction(UUIDModel, TimeStampedModel):
    connection = models.ForeignKey(CustomerConnection, on_delete=models.CASCADE, null=True, blank=True, related_name="restrictions")
    pair = models.ForeignKey(CommunicationPair, on_delete=models.PROTECT, null=True, blank=True, related_name="restrictions")
    blocker = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="customer_connection_blocks_created",
    )
    blocked_party = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="customer_connection_blocks_received",
    )
    status = models.CharField(
        max_length=10,
        choices=CustomerConnectionRestrictionStatus.choices,
        default=CustomerConnectionRestrictionStatus.ACTIVE,
    )
    removed_at = models.DateTimeField(null=True, blank=True)
    removed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="customer_connection_blocks_removed",
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["connection", "status"], name="cust_conn_restrict_idx"),
            models.Index(fields=["blocker", "status"], name="cust_conn_blocker_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(blocker=models.F("blocked_party")),
                name="cust_conn_block_distinct",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["ACTIVE", "REMOVED"]),
                name="cust_conn_restrict_status_valid",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status="REMOVED", removed_at__isnull=False)
                    | models.Q(status="ACTIVE", removed_at__isnull=True)
                ),
                name="cust_conn_restrict_removal_consistent",
            ),
            models.UniqueConstraint(
                fields=["connection", "blocker", "blocked_party"],
                condition=models.Q(status="ACTIVE"),
                name="cust_conn_active_direction_unique",
            ),
            models.UniqueConstraint(
                fields=["pair", "blocker", "blocked_party"],
                condition=models.Q(status="ACTIVE"),
                name="comm_pair_active_direction_unique",
            ),
        ]


class CustomerConnectionTransition(UUIDModel):
    connection = models.ForeignKey(
        CustomerConnection,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="transitions",
    )
    connection_id_snapshot = models.UUIDField()
    request_attempt_id = models.UUIDField(null=True, blank=True)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="customer_connection_transitions",
    )
    previous_status = models.CharField(max_length=20, blank=True)
    new_status = models.CharField(max_length=20)
    action = models.CharField(max_length=20, choices=CustomerConnectionTransitionAction.choices)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["connection_id_snapshot", "created_at"], name="cust_conn_trans_idx"),
            models.Index(fields=["request_attempt_id"], name="cust_conn_attempt_idx"),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("CustomerConnectionTransition is immutable.")
        super().save(*args, **kwargs)


class Conversation(UUIDModel, TimeStampedModel):
    class Scope(models.TextChoices):
        GENERAL = "GENERAL", "General"
        EVENT = "EVENT", "Event"

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="customer_conversations"
    )
    provider = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="provider_conversations"
    )
    event = models.ForeignKey(
        "events.Event", on_delete=models.SET_NULL, null=True, blank=True, related_name="conversations"
    )
    pair = models.ForeignKey(CommunicationPair, on_delete=models.PROTECT, null=True, blank=True, related_name="conversations")
    invitation = models.ForeignKey("invitations.Invitation", on_delete=models.PROTECT, null=True, blank=True, related_name="messaging_conversations")
    scope = models.CharField(max_length=10, choices=Scope.choices, default=Scope.GENERAL)
    is_canonical = models.BooleanField(default=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["customer", "provider"], name="conv_cust_prov_idx"),
            models.Index(fields=["provider", "customer"], name="conv_prov_cust_idx"),
            models.Index(fields=["scope", "is_canonical", "updated_at"], name="conv_scope_canonical_idx"),
        ]
        constraints = [
            models.CheckConstraint(condition=~models.Q(customer=models.F("provider")), name="conversation_distinct_participants"),
            models.UniqueConstraint(fields=["customer", "provider"], condition=models.Q(scope="GENERAL", is_canonical=True), name="uniq_canonical_general_conversation"),
            models.UniqueConstraint(fields=["event", "provider"], condition=models.Q(scope="EVENT", is_canonical=True), name="uniq_canonical_event_conversation"),
        ]

    def __str__(self):
        return f"Conversation: {self.customer_id} with {self.provider_id}"


class ChatMessage(UUIDModel, TimeStampedModel):
    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="messages"
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sent_chat_messages"
    )
    content = models.TextField()
    attachment = models.FileField(upload_to="chat_attachments/", null=True, blank=True)
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    authorization_context = models.CharField(max_length=24, default="LEGACY_UNKNOWN")
    request_attempt_id = models.UUIDField(null=True, blank=True)
    authorizing_invitation = models.ForeignKey("invitations.Invitation", on_delete=models.PROTECT, null=True, blank=True, related_name="authorized_chat_messages")
    idempotency_key = models.CharField(max_length=128, null=True, blank=True)
    payload_fingerprint = models.CharField(max_length=64, null=True, blank=True)
    ordinal = models.PositiveBigIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["conversation", "is_read", "sender"], name="msg_conv_read_sender_idx"),
            models.Index(fields=["conversation", "ordinal"], name="msg_conv_ordinal_idx"),
            models.Index(fields=["conversation", "request_attempt_id", "authorization_context"], name="msg_attempt_context_idx"),
        ]
        constraints = [
            models.UniqueConstraint(fields=["conversation", "ordinal"], condition=models.Q(ordinal__isnull=False), name="uniq_message_conversation_ordinal"),
            models.UniqueConstraint(fields=["conversation", "sender", "idempotency_key"], condition=models.Q(idempotency_key__isnull=False), name="uniq_message_idempotency_key"),
        ]

    def __str__(self):
        return f"Message {self.pk} in {self.conversation_id} from {self.sender_id}"


class ConversationReadState(UUIDModel, TimeStampedModel):
    conversation = models.ForeignKey(Conversation, on_delete=models.PROTECT, related_name="read_states")
    participant = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="conversation_read_states")
    last_read_message = models.ForeignKey(ChatMessage, on_delete=models.PROTECT, null=True, blank=True, related_name="read_state_cursors")
    last_read_ordinal = models.PositiveBigIntegerField(default=0)
    last_read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["conversation", "participant"], name="uniq_conversation_participant_read_state"),
        ]
        indexes = [models.Index(fields=["participant", "last_read_at"], name="read_state_participant_idx")]


class CommunicationReport(UUIDModel, TimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        IN_REVIEW = "IN_REVIEW", "In review"
        RESOLVED = "RESOLVED", "Resolved"
        DISMISSED = "DISMISSED", "Dismissed"

    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="communication_reports_filed")
    reported_user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="communication_reports_received")
    conversation = models.ForeignKey(Conversation, on_delete=models.PROTECT, null=True, blank=True, related_name="reports")
    message = models.ForeignKey(ChatMessage, on_delete=models.PROTECT, null=True, blank=True, related_name="reports")
    category = models.CharField(max_length=60)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="communication_reports_reviewed")
    review_outcome = models.TextField(blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=["status", "created_at"], name="comm_report_status_created_idx"),
            models.Index(fields=["reported_user", "created_at"], name="comm_report_target_idx"),
        ]


class CommunicationReportAudit(UUIDModel):
    report = models.ForeignKey(CommunicationReport, on_delete=models.PROTECT, related_name="audit_entries")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="communication_report_audits")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20)
    action = models.CharField(max_length=30, default="STATUS_CHANGE")
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [models.Index(fields=["report", "created_at"], name="comm_report_audit_idx")]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("CommunicationReportAudit is immutable.")
        super().save(*args, **kwargs)
