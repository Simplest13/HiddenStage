"""Consent-based customer–manager connection lifecycle."""

from datetime import timedelta
import uuid

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Notification, User
from apps.accounts.policy import verification_satisfied
from apps.core.exceptions import Conflict
from apps.core.release import feature_enabled
from apps.matching.services import public_agency_queryset
from apps.network.events import event_bus
from apps.network.privacy import validate_introductory_context
from apps.network.models import (
    CustomerConnection,
    CommunicationPair,
    CustomerConnectionInitiator,
    CustomerConnectionLegacySource,
    CustomerConnectionRestriction,
    CustomerConnectionRestrictionStatus,
    CustomerConnectionStatus,
    CustomerConnectionTransition,
    CustomerConnectionTransitionAction,
)
from apps.profiles.models import CustomerProfile, ProviderProfile

REQUEST_TTL_DAYS = 14
CUSTOMER_REQUEST_INBOX = "/app/network"
MANAGER_REQUEST_INBOX = "/app/provider/customer-network"


def _require_secure_feature() -> None:
    if not feature_enabled("secure_customer_manager_connections"):
        raise Conflict("Secure customer-manager connections are temporarily unavailable.")


def _require_customer(user) -> CustomerProfile:
    if not user or not user.is_authenticated or not user.is_customer:
        raise PermissionDenied("Only customer accounts can request agency connections.")
    if not user.is_active or not verification_satisfied(user):
        raise PermissionDenied("Your account is not eligible for customer connections.")
    profile = CustomerProfile.objects.select_related("business").filter(user=user).first()
    if profile is None or not profile.is_corporate_complete():
        raise PermissionDenied("Complete the corporate identity before requesting a connection.")
    return profile


def _eligible_manager(manager_id):
    manager = User.objects.filter(id=manager_id, is_active=True, role="PROVIDER").first()
    if manager is None:
        profile = ProviderProfile.objects.filter(pk=manager_id).select_related("user").first()
        manager = profile.user if profile and profile.user and profile.user.is_active else None
    if manager is None:
        raise ValidationError({"manager_id": "Eligible event agency not found."})
    if not public_agency_queryset().filter(user_id=manager.id).exists():
        raise ValidationError({"manager_id": "Eligible event agency not found."})
    return manager


def _assert_no_active_restriction(connection, *, actor, counterpart) -> None:
    if CustomerConnectionRestriction.objects.filter(
        pair_id=connection.pair_id,
        status=CustomerConnectionRestrictionStatus.ACTIVE,
        blocker__in=[actor, counterpart],
    ).exists():
        raise PermissionDenied("This connection is unavailable.")


def _transition(connection, *, actor, action, previous_status, new_status, metadata=None):
    return CustomerConnectionTransition.objects.create(
        connection=connection,
        connection_id_snapshot=connection.id,
        request_attempt_id=connection.request_attempt_id,
        actor=actor,
        previous_status=previous_status or "",
        new_status=new_status,
        action=action,
        metadata=metadata or {},
    )


def _notify_once(*, user, title, message, action_url, transition):
    Notification.objects.create(
        user=user,
        title=title,
        message=message,
        notification_type="CONNECTION",
        action_url=action_url,
    )


def _publish_after_commit(user_id, event_type, payload):
    transaction.on_commit(lambda: event_bus.publish_to_user(str(user_id), event_type, payload))


@transaction.atomic
def request_connection(*, customer, manager_id, notes=""):
    _require_secure_feature()
    _require_customer(customer)
    manager = _eligible_manager(manager_id)
    if customer.id == manager.id:
        raise ValidationError({"manager_id": "Cannot connect to yourself."})
    notes = validate_introductory_context(notes)

    try:
        pair, _ = CommunicationPair.objects.get_or_create(customer=customer, manager=manager)
        pair = CommunicationPair.objects.select_for_update().get(pk=pair.pk)
        connection = CustomerConnection.objects.select_for_update().filter(
            customer=customer, provider=manager
        ).first()
        if connection is None:
            connection = CustomerConnection.objects.create(
                customer=customer,
                provider=manager,
                pair=pair,
                notes=notes,
                status=CustomerConnectionStatus.PENDING,
                initiated_by=CustomerConnectionInitiator.CUSTOMER,
                legacy_source=CustomerConnectionLegacySource.EXPLICIT_REQUEST,
                request_expires_at=timezone.now() + timedelta(days=REQUEST_TTL_DAYS),
            )
            previous = ""
        else:
            if connection.pair_id != pair.id:
                connection.pair_id = pair.id
                connection.save(update_fields=["pair", "updated_at"])
            _assert_no_active_restriction(connection, actor=customer, counterpart=manager)
            if connection.status == CustomerConnectionStatus.PENDING:
                if connection.request_expires_at and connection.request_expires_at <= timezone.now():
                    expire_connection(connection=connection, actor=None)
                else:
                    return connection, False
            if connection.status == CustomerConnectionStatus.DECLINED:
                raise Conflict("A declined request requires explicit manager permission before reconnection.")
            if connection.status not in {
                CustomerConnectionStatus.WITHDRAWN,
                CustomerConnectionStatus.EXPIRED,
                CustomerConnectionStatus.DISCONNECTED,
                CustomerConnectionStatus.LEGACY_ACTIVE,
            }:
                raise Conflict("This connection cannot accept a new request attempt.")
            previous = connection.status
            connection.status = CustomerConnectionStatus.PENDING
            connection.initiated_by = CustomerConnectionInitiator.CUSTOMER
            connection.legacy_source = CustomerConnectionLegacySource.EXPLICIT_REQUEST
            connection.request_attempt_id = uuid.uuid4()
            connection.request_sequence += 1
            connection.request_created_at = timezone.now()
            connection.request_expires_at = timezone.now() + timedelta(days=REQUEST_TTL_DAYS)
            connection.decision_at = None
            connection.decision_actor = None
            connection.disconnected_at = None
            connection.disconnected_by = None
            connection.notes = notes
            connection.save()

        transition = _transition(
            connection,
            actor=customer,
            action=CustomerConnectionTransitionAction.REQUESTED,
            previous_status=previous,
            new_status=CustomerConnectionStatus.PENDING,
            metadata={"request_sequence": connection.request_sequence},
        )
        _notify_once(
            user=manager,
            title="New agency connection request",
            message=f"{customer.full_name} sent a connection request.",
            action_url=MANAGER_REQUEST_INBOX,
            transition=transition,
        )
        _publish_after_commit(manager.id, "connection_update", {"connection_id": str(connection.id), "status": connection.status})
        return connection, True
    except IntegrityError as exc:
        raise Conflict("A connection request already exists for this agency.") from exc


def _load_connection(connection_id):
    connection = CustomerConnection.objects.select_for_update().filter(id=connection_id).first()
    if connection is None:
        raise PermissionDenied("This connection is unavailable.")
    return connection


@transaction.atomic
def expire_connection(*, connection, actor):
    if connection.status != CustomerConnectionStatus.PENDING:
        return connection
    if connection.request_expires_at and connection.request_expires_at > timezone.now():
        return connection
    previous = connection.status
    connection.status = CustomerConnectionStatus.EXPIRED
    connection.decision_at = timezone.now()
    connection.decision_actor = actor
    connection.save(update_fields=["status", "decision_at", "decision_actor", "updated_at"])
    _transition(connection, actor=actor, action=CustomerConnectionTransitionAction.EXPIRED, previous_status=previous, new_status=connection.status)
    return connection


@transaction.atomic
def manager_decide(*, manager, connection_id, accept, expected_attempt_id=None):
    _require_secure_feature()
    if not expected_attempt_id:
        raise ValidationError({"request_attempt_id": "The current request attempt is required."})
    connection = _load_connection(connection_id)
    if str(connection.request_attempt_id) != str(expected_attempt_id):
        raise Conflict("This request attempt is no longer current.")
    if connection.provider_id != manager.id:
        raise PermissionDenied("This connection request is unavailable.")
    _eligible_manager(manager.id)
    _assert_no_active_restriction(connection, actor=manager, counterpart=connection.customer)
    if connection.status != CustomerConnectionStatus.PENDING:
        raise Conflict("This connection request is no longer pending.")
    if connection.request_expires_at and connection.request_expires_at <= timezone.now():
        expire_connection(connection=connection, actor=None)
        return connection
    previous = connection.status
    now = timezone.now()
    connection.status = CustomerConnectionStatus.ACCEPTED if accept else CustomerConnectionStatus.DECLINED
    connection.decision_at = now
    connection.decision_actor = manager
    connection.save(update_fields=["status", "decision_at", "decision_actor", "updated_at"])
    transition = _transition(
        connection,
        actor=manager,
        action=CustomerConnectionTransitionAction.ACCEPTED if accept else CustomerConnectionTransitionAction.DECLINED,
        previous_status=previous,
        new_status=connection.status,
    )
    _notify_once(
        user=connection.customer,
        title="Agency connection accepted" if accept else "Agency connection declined",
        message="Your agency connection request was accepted." if accept else "Your agency connection request was declined.",
        action_url=CUSTOMER_REQUEST_INBOX,
        transition=transition,
    )
    _publish_after_commit(connection.customer_id, "connection_update", {"connection_id": str(connection.id), "status": connection.status})
    return connection


@transaction.atomic
def customer_withdraw(*, customer, connection_id, expected_attempt_id=None):
    _require_secure_feature()
    if not expected_attempt_id:
        raise ValidationError({"request_attempt_id": "The current request attempt is required."})
    connection = _load_connection(connection_id)
    if str(connection.request_attempt_id) != str(expected_attempt_id):
        raise Conflict("This request attempt is no longer current.")
    if connection.customer_id != customer.id:
        raise PermissionDenied("This connection is unavailable.")
    if connection.status != CustomerConnectionStatus.PENDING:
        raise Conflict("Only a pending connection request can be withdrawn.")
    previous = connection.status
    connection.status = CustomerConnectionStatus.WITHDRAWN
    connection.decision_at = timezone.now()
    connection.decision_actor = customer
    connection.save(update_fields=["status", "decision_at", "decision_actor", "updated_at"])
    _transition(connection, actor=customer, action=CustomerConnectionTransitionAction.WITHDRAWN, previous_status=previous, new_status=connection.status)
    return connection


@transaction.atomic
def disconnect_connection(*, actor, connection_id):
    _require_secure_feature()
    connection = _load_connection(connection_id)
    if actor.id not in (connection.customer_id, connection.provider_id):
        raise PermissionDenied("This connection is unavailable.")
    if connection.status not in {CustomerConnectionStatus.ACCEPTED, CustomerConnectionStatus.LEGACY_ACTIVE}:
        raise Conflict("Only an active connection can be disconnected.")
    previous = connection.status
    connection.status = CustomerConnectionStatus.DISCONNECTED
    connection.disconnected_at = timezone.now()
    connection.disconnected_by = actor
    connection.save(update_fields=["status", "disconnected_at", "disconnected_by", "updated_at"])
    _transition(connection, actor=actor, action=CustomerConnectionTransitionAction.DISCONNECTED, previous_status=previous, new_status=connection.status)
    return connection


@transaction.atomic
def block_connection(*, actor, connection_id):
    _require_secure_feature()
    connection = _load_connection(connection_id)
    if actor.id not in (connection.customer_id, connection.provider_id):
        raise PermissionDenied("This connection is unavailable.")
    blocked_party = connection.provider if actor.id == connection.customer_id else connection.customer
    restriction, created = CustomerConnectionRestriction.objects.get_or_create(
        connection=connection,
        pair_id=connection.pair_id,
        blocker=actor,
        blocked_party=blocked_party,
        status=CustomerConnectionRestrictionStatus.ACTIVE,
    )
    if not created:
        raise Conflict("This restriction already exists.")
    if connection.status in {
        CustomerConnectionStatus.ACCEPTED,
        CustomerConnectionStatus.PENDING,
        CustomerConnectionStatus.LEGACY_ACTIVE,
    }:
        previous = connection.status
        connection.status = CustomerConnectionStatus.DISCONNECTED
        connection.disconnected_at = timezone.now()
        connection.disconnected_by = actor
        connection.save(update_fields=["status", "disconnected_at", "disconnected_by", "updated_at"])
        _transition(connection, actor=actor, action=CustomerConnectionTransitionAction.BLOCKED, previous_status=previous, new_status=connection.status)
    return restriction


@transaction.atomic
def block_communication_pair(*, actor, pair_id):
    """Block a pair even when event-only communication has no connection row."""
    _require_secure_feature()
    pair = CommunicationPair.objects.select_for_update().filter(pk=pair_id).first()
    if pair is None or actor.id not in (pair.customer_id, pair.manager_id):
        raise PermissionDenied("This communication pair is unavailable.")
    blocked_party = pair.manager if actor.id == pair.customer_id else pair.customer
    restriction, created = CustomerConnectionRestriction.objects.get_or_create(
        pair=pair, connection=None, blocker=actor, blocked_party=blocked_party,
        status=CustomerConnectionRestrictionStatus.ACTIVE,
    )
    if not created:
        raise Conflict("This restriction already exists.")
    return restriction


@transaction.atomic
def unblock_connection(*, actor, connection_id):
    _require_secure_feature()
    restriction = CustomerConnectionRestriction.objects.select_for_update().filter(
        connection_id=connection_id,
        blocker=actor,
        status=CustomerConnectionRestrictionStatus.ACTIVE,
    ).first()
    if restriction is None:
        raise PermissionDenied("This restriction is unavailable.")
    restriction.status = CustomerConnectionRestrictionStatus.REMOVED
    restriction.removed_at = timezone.now()
    restriction.removed_by = actor
    restriction.save(update_fields=["status", "removed_at", "removed_by", "updated_at"])
    connection = restriction.connection
    _transition(connection, actor=actor, action=CustomerConnectionTransitionAction.UNBLOCKED, previous_status=connection.status, new_status=connection.status)
    return connection


@transaction.atomic
def unblock_communication_pair(*, actor, pair_id):
    _require_secure_feature()
    restriction = CustomerConnectionRestriction.objects.select_for_update().filter(
        pair_id=pair_id, connection__isnull=True, blocker=actor,
        status=CustomerConnectionRestrictionStatus.ACTIVE,
    ).first()
    if restriction is None:
        raise PermissionDenied("This restriction is unavailable.")
    restriction.status = CustomerConnectionRestrictionStatus.REMOVED
    restriction.removed_at = timezone.now()
    restriction.removed_by = actor
    restriction.save(update_fields=["status", "removed_at", "removed_by", "updated_at"])
    return restriction
