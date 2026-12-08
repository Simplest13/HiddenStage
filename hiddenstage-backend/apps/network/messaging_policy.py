"""Backend-authoritative messaging authorization and persistence services."""

import hashlib
import json
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.accounts.models import Notification, User
from apps.core.release import feature_enabled
from apps.invitations.models import Invitation, InvitationStatus
from apps.network.models import (
    ChatMessage, CommunicationPair, Conversation, ConversationReadState,
    CommunicationReport, CommunicationReportAudit,
    CustomerConnection, CustomerConnectionRestriction, CustomerConnectionRestrictionStatus,
)
from apps.network.privacy import contains_contact_information, validate_introductory_context
from apps.network.events import event_bus
from apps.network.technical_limits import technical_limiter

MAX_MESSAGE_LENGTH = 2000
PENDING_FOLLOW_UP_LIMIT = 3


def _pair(customer, manager):
    try:
        pair, _ = CommunicationPair.objects.get_or_create(customer=customer, manager=manager)
    except IntegrityError:
        pair = CommunicationPair.objects.get(customer=customer, manager=manager)
    return CommunicationPair.objects.select_for_update().get(pk=pair.pk)


def _connection(pair):
    return CustomerConnection.objects.select_for_update().filter(pair=pair).first()


def _blocked(pair, actor, counterpart):
    return CustomerConnectionRestriction.objects.filter(
        pair=pair, status=CustomerConnectionRestrictionStatus.ACTIVE,
        blocker_id__in=[actor.id, counterpart.id],
    ).exists()


def capabilities(*, conversation, actor):
    if actor.id not in (conversation.customer_id, conversation.provider_id):
        return {"can_read": False, "can_send": False, "can_report": False}
    counterpart = conversation.provider if actor.id == conversation.customer_id else conversation.customer
    pair = conversation.pair or CommunicationPair.objects.filter(
        customer_id=conversation.customer_id, manager_id=conversation.provider_id
    ).first()
    if pair is None:
        return {"can_read": True, "can_send": False, "can_report": True, "can_block": False, "can_unblock": False, "conversation_scope": conversation.scope, "communication_state": "READ_ONLY_LEGACY"}
    blocked = CustomerConnectionRestriction.objects.filter(
        pair=pair, status=CustomerConnectionRestrictionStatus.ACTIVE,
        blocker_id__in=[actor.id, counterpart.id],
    ).exists()
    own_restriction = CustomerConnectionRestriction.objects.filter(
        pair=pair, blocker=actor, status=CustomerConnectionRestrictionStatus.ACTIVE,
    ).exists()
    pair_actions = {"can_block": not own_restriction, "can_unblock": own_restriction, "pair_action_id": str(pair.id)}
    if conversation.scope == Conversation.Scope.EVENT:
        allowed = Invitation.objects.filter(
            event_id=conversation.event_id, provider_id=conversation.provider_id,
            created_by_id=conversation.customer_id, status=InvitationStatus.ACCEPTED,
            expires_at__gt=timezone.now(), event__status="SUBMITTED",
        ).exists()
        send = bool(allowed and not blocked)
        return {"can_read": True, "can_send": send, "can_report": True, **pair_actions, "conversation_scope": "EVENT", "communication_state": "ACCEPTED_EVENT" if send else "READ_ONLY_EVENT"}
    connection = CustomerConnection.objects.filter(
        customer_id=conversation.customer_id, provider_id=conversation.provider_id,
    ).first()
    if blocked:
        state, send = "READ_ONLY_BLOCKED", False
    elif connection and connection.status == "ACCEPTED":
        state, send = "ACCEPTED_GENERAL", True
    elif connection and connection.status == "PENDING" and connection.request_expires_at and connection.request_expires_at > timezone.now() and actor.id == connection.customer_id:
        used = ChatMessage.objects.filter(conversation=conversation, sender_id=actor.id, request_attempt_id=connection.request_attempt_id, authorization_context="PENDING_GENERAL").count()
        state, send = "PENDING_GENERAL", used < PENDING_FOLLOW_UP_LIMIT
        return {"can_read": True, "can_send": send, "can_report": True, **pair_actions, "conversation_scope": "GENERAL", "communication_state": state, "remaining_pre_acceptance_messages": max(0, PENDING_FOLLOW_UP_LIMIT - used), "current_request_attempt_id": str(connection.request_attempt_id)}
    else:
        state, send = "READ_ONLY_" + (connection.status if connection else "UNAUTHORIZED"), False
    return {"can_read": True, "can_send": send, "can_report": True, **pair_actions, "conversation_scope": conversation.scope, "communication_state": state, "remaining_pre_acceptance_messages": 0, "current_request_attempt_id": str(connection.request_attempt_id) if connection else None}


def resolve_conversation(*, actor, manager_id, customer_id=None, event_id=None):
    if not feature_enabled("restricted_messaging"):
        raise PermissionDenied("Messaging is temporarily unavailable.")
    technical_limiter.check("conversation", str(actor.id))
    if actor.is_customer:
        customer = actor
        provider = User.objects.filter(pk=manager_id, is_active=True, role="PROVIDER").first()
    else:
        provider = actor
        customer = User.objects.filter(pk=customer_id or manager_id, is_active=True, role="CUSTOMER").first()
    if customer is None or provider is None or not customer.is_customer or not provider.is_provider:
        raise PermissionDenied("This conversation is unavailable.")
    with transaction.atomic():
        pair = _pair(customer, provider)
        if event_id:
            invitation = Invitation.objects.filter(
                event_id=event_id, provider=provider, created_by=customer,
                status=InvitationStatus.ACCEPTED, expires_at__gt=timezone.now(), event__status="SUBMITTED",
            ).first()
            if invitation is None:
                raise PermissionDenied("This event conversation is unavailable.")
            try:
                conversation, _ = Conversation.objects.get_or_create(
                    customer=customer, provider=provider, event_id=event_id,
                    scope=Conversation.Scope.EVENT, is_canonical=True,
                    defaults={"pair": pair, "invitation": invitation},
                )
            except IntegrityError:
                conversation = Conversation.objects.get(
                    customer=customer, provider=provider, event_id=event_id,
                    scope=Conversation.Scope.EVENT, is_canonical=True,
                )
        else:
            connection = _connection(pair)
            if connection is None or connection.status not in {"PENDING", "ACCEPTED"}:
                raise PermissionDenied("A current connection request is required.")
            try:
                conversation, _ = Conversation.objects.get_or_create(
                    customer=customer, provider=provider, event=None,
                    scope=Conversation.Scope.GENERAL, is_canonical=True,
                    defaults={"pair": pair},
                )
            except IntegrityError:
                conversation = Conversation.objects.get(
                    customer=customer, provider=provider, event=None,
                    scope=Conversation.Scope.GENERAL, is_canonical=True,
                )
            if connection.notes and not ChatMessage.objects.filter(
                conversation=conversation, request_attempt_id=connection.request_attempt_id,
                authorization_context="INTRODUCTORY_CONTEXT",
            ).exists():
                validate_introductory_context(connection.notes)
                next_ordinal = (ChatMessage.objects.filter(conversation=conversation).order_by("-ordinal").values_list("ordinal", flat=True).first() or 0) + 1
                ChatMessage.objects.create(
                    conversation=conversation, sender=connection.customer,
                    content=connection.notes, authorization_context="INTRODUCTORY_CONTEXT",
                    request_attempt_id=connection.request_attempt_id,
                    idempotency_key=f"intro:{connection.request_attempt_id}",
                    payload_fingerprint=hashlib.sha256(connection.notes.encode()).hexdigest(), ordinal=next_ordinal,
                )
        return conversation


@transaction.atomic
def send_message(*, actor, conversation_id, content, idempotency_key, request_attempt_id=None, attachment=None):
    if not feature_enabled("restricted_messaging"):
        raise PermissionDenied("Messaging is temporarily unavailable.")
    if attachment:
        raise ValidationError({"attachment": "Attachments are not supported for messaging."})
    content = (content or "").strip()
    if not content:
        raise ValidationError({"content": "Message content is required."})
    if len(content) > MAX_MESSAGE_LENGTH:
        raise ValidationError({"content": f"Messages must be {MAX_MESSAGE_LENGTH} Unicode characters or fewer."})
    if contains_contact_information(content):
        raise ValidationError({"content": "Please remove direct contact details or external contact links."})
    if not idempotency_key or len(idempotency_key) > 128:
        raise ValidationError({"idempotency_key": "A bounded idempotency key is required."})
    conversation = Conversation.objects.select_for_update().select_related("customer", "provider").filter(pk=conversation_id, is_canonical=True).first()
    if conversation is None:
        raise PermissionDenied("This conversation is unavailable.")
    if actor.id not in (conversation.customer_id, conversation.provider_id):
        raise PermissionDenied("This conversation is unavailable.")
    existing = ChatMessage.objects.filter(conversation=conversation, sender=actor, idempotency_key=idempotency_key).first()
    fingerprint = hashlib.sha256(json.dumps({"content": content}, sort_keys=True).encode()).hexdigest()
    if existing:
        if existing.payload_fingerprint != fingerprint:
            raise ValidationError({"idempotency_key": "This idempotency key was already used for different content."})
        return existing, False
    technical_limiter.check("message", str(actor.id))
    policy = capabilities(conversation=conversation, actor=actor)
    if not policy.get("can_send"):
        if policy.get("communication_state") == "PENDING_GENERAL" and policy.get("remaining_pre_acceptance_messages") == 0:
            raise ValidationError({"content": "The pending message allowance is exhausted."})
        raise PermissionDenied(policy.get("read_only_reason") or "This conversation is read-only.")
    connection = CustomerConnection.objects.select_for_update().filter(
        customer_id=conversation.customer_id, provider_id=conversation.provider_id,
    ).first()
    context = "ACCEPTED_EVENT" if conversation.scope == Conversation.Scope.EVENT else "ACCEPTED_GENERAL"
    attempt_id = None
    invitation = None
    if conversation.scope == Conversation.Scope.GENERAL:
        if connection is None:
            raise PermissionDenied("A current connection is required.")
        attempt_id = connection.request_attempt_id
        if connection.status == "PENDING":
            context = "PENDING_GENERAL"
            if actor.id != connection.customer_id:
                raise PermissionDenied("The manager must accept before replying.")
            if request_attempt_id and str(request_attempt_id) != str(attempt_id):
                raise ValidationError({"request_attempt_id": "This request attempt is no longer current."})
            if not request_attempt_id:
                raise ValidationError({"request_attempt_id": "The current request attempt is required."})
            used = ChatMessage.objects.filter(conversation=conversation, sender=actor, request_attempt_id=attempt_id, authorization_context="PENDING_GENERAL").count()
            if used >= PENDING_FOLLOW_UP_LIMIT:
                raise ValidationError({"content": "The pending message allowance is exhausted."})
    else:
        invitation = Invitation.objects.filter(event_id=conversation.event_id, provider_id=conversation.provider_id, created_by_id=conversation.customer_id, status=InvitationStatus.ACCEPTED, expires_at__gt=timezone.now(), event__status="SUBMITTED").order_by("-responded_at").first()
        if not invitation:
            raise PermissionDenied("The event authorization is no longer active.")
    ordinal = (ChatMessage.objects.filter(conversation=conversation).order_by("-ordinal").values_list("ordinal", flat=True).first() or 0) + 1
    recipient = conversation.provider if actor.id == conversation.customer_id else conversation.customer
    message = ChatMessage.objects.create(
        conversation=conversation, sender=actor, content=content,
        authorization_context=context, request_attempt_id=attempt_id,
        authorizing_invitation=invitation, idempotency_key=idempotency_key,
        payload_fingerprint=fingerprint, ordinal=ordinal,
    )
    conversation.save(update_fields=["updated_at"])
    Notification.objects.get_or_create(
        user=recipient,
        source_message=message,
        defaults={"title": "New message", "message": "You have a new HiddenStage message.", "notification_type": "MESSAGE", "action_url": "/app/network"},
    )
    transaction.on_commit(lambda: event_bus.publish_to_user(str(recipient.id), "message.created", {"conversation_id": str(conversation.id), "message_id": str(message.id)}))
    return message, True


@transaction.atomic
def mark_read(*, actor, conversation_id, ordinal):
    conversation = Conversation.objects.select_for_update().filter(pk=conversation_id, is_canonical=True).first()
    if conversation is None or actor.id not in (conversation.customer_id, conversation.provider_id):
        raise PermissionDenied("This conversation is unavailable.")
    message = ChatMessage.objects.filter(conversation=conversation, ordinal=ordinal).first()
    if message is None:
        raise ValidationError({"ordinal": "The message does not belong to this conversation."})
    state, _ = ConversationReadState.objects.select_for_update().get_or_create(conversation=conversation, participant=actor)
    if ordinal > state.last_read_ordinal:
        state.last_read_ordinal = ordinal
        state.last_read_message = message
        state.last_read_at = timezone.now()
        state.save(update_fields=["last_read_ordinal", "last_read_message", "last_read_at", "updated_at"])
    return state


@transaction.atomic
def create_report(*, actor, conversation_id, message_id=None, reported_user_id=None, category="OTHER", description=""):
    technical_limiter.check("report", str(actor.id))
    conversation = Conversation.objects.filter(pk=conversation_id, is_canonical=True).first()
    if conversation is None or actor.id not in (conversation.customer_id, conversation.provider_id):
        raise PermissionDenied("This conversation is unavailable.")
    target = conversation.provider if actor.id == conversation.customer_id else conversation.customer
    if reported_user_id and str(reported_user_id) != str(target.id):
        raise ValidationError({"reported_user_id": "The report target is not part of this conversation."})
    message = None
    if message_id:
        message = ChatMessage.objects.filter(pk=message_id, conversation=conversation).first()
        if message is None:
            raise PermissionDenied("This message is unavailable.")
        if message.sender_id == actor.id or message.sender_id != target.id:
            raise ValidationError({"message_id": "The message must be authored by the reported counterpart."})
    if category not in {"HARASSMENT", "CONTACT_SHARING", "SPAM", "OTHER"}:
        raise ValidationError({"category": "Unsupported report category."})
    description = (description or "").strip()
    if len(description) > 2000:
        raise ValidationError({"description": "Report descriptions must be 2,000 characters or fewer."})
    duplicate = CommunicationReport.objects.filter(
        reporter=actor, conversation=conversation, message=message,
        reported_user=target, status__in=[CommunicationReport.Status.OPEN, CommunicationReport.Status.IN_REVIEW],
    ).first()
    if duplicate:
        return duplicate
    report = CommunicationReport.objects.create(
        reporter=actor, reported_user=target, conversation=conversation,
        message=message, category=category, description=description,
    )
    CommunicationReportAudit.objects.create(report=report, actor=actor, to_status=report.status, action="SUBMITTED", note="Report submitted")
    return report

