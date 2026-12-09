from rest_framework import serializers

from apps.invitations.models import Invitation
from apps.network.privacy import redact_contact_information
from apps.profiles.models import ProviderProfile


class InvitationCreateSerializer(serializers.Serializer):
    provider_id = serializers.UUIDField()
    requirement_id = serializers.UUIDField(required=False, allow_null=True)
    message = serializers.CharField(required=False, allow_blank=True, max_length=2000, default="")


class InvitationSerializer(serializers.ModelSerializer):
    provider_display_name = serializers.SerializerMethodField()
    requirement_title = serializers.CharField(source="requirement.title", read_only=True)
    event_name = serializers.CharField(source="event.name", read_only=True)

    class Meta:
        model = Invitation
        fields = [
            "id",
            "event",
            "event_name",
            "provider",
            "provider_display_name",
            "requirement",
            "requirement_title",
            "message",
            "status",
            "expires_at",
            "responded_at",
            "created_at",
        ]
        read_only_fields = fields

    def get_provider_display_name(self, obj) -> str:
        profile = ProviderProfile.objects.filter(user_id=obj.provider_id).only("display_name").first()
        return profile.display_name if profile else obj.provider.full_name


class ProviderInvitationSerializer(InvitationSerializer):
    """Provider inbox: includes the event summary needed to decide."""

    event_detail = serializers.SerializerMethodField()

    class Meta(InvitationSerializer.Meta):
        fields = InvitationSerializer.Meta.fields + ["event_detail"]
        read_only_fields = fields

    def get_event_detail(self, obj) -> dict:
        event = obj.event
        return {
            "id": event.id,
            "name": event.name,
            "event_type": event.event_type,
            "description": redact_contact_information(event.description or ""),
            "event_date": event.event_date,
            "end_date": event.end_date,
            "start_time": event.start_time,
            "end_time": event.end_time,
            "guest_count": event.guest_count,
            "city": event.city,
            "locality": event.locality,
            "state": event.state,
            "pin_code": event.pin_code or "",
            "status": event.status,
            "requirements": [
                {
                    "id": requirement.id,
                    "title": requirement.title,
                    "category": requirement.category.code if requirement.category else "",
                    "category_name": requirement.category.name if requirement.category else "",
                    "custom_service_name": getattr(requirement, "custom_service_name", "") or "",
                    "description": requirement.description or "",
                    "instructions": requirement.instructions or "",
                    "budget_paise": requirement.budget_paise,
                    "status": requirement.status,
                }
                for requirement in event.requirements.all()
            ],
        }


class ManagerInvitationSerializer(InvitationSerializer):
    """Invitation-scoped manager view with a minimal historical representation."""

    event_detail = serializers.SerializerMethodField()
    historical = serializers.SerializerMethodField()

    class Meta(InvitationSerializer.Meta):
        fields = InvitationSerializer.Meta.fields + ["event_detail", "historical"]
        read_only_fields = fields

    def get_historical(self, obj) -> bool:
        return bool(self.context.get("historical"))

    def get_event_detail(self, obj) -> dict:
        if self.context.get("historical"):
            return {
                "id": obj.event_id,
                "name": obj.event.name,
                "status": obj.event.status,
            }

        event = obj.event
        requirements = event.requirements.all()
        if obj.requirement_id:
            requirements = [requirement for requirement in requirements if requirement.id == obj.requirement_id]
        return {
            "id": event.id,
            "name": event.name,
            "event_type": event.event_type,
            "description": redact_contact_information(event.description or ""),
            "event_date": event.event_date,
            "end_date": event.end_date,
            "start_time": event.start_time,
            "end_time": event.end_time,
            "guest_count": event.guest_count,
            "city": event.city,
            "locality": event.locality,
            "state": event.state,
            "status": event.status,
            "requirements": [
                {
                    "id": requirement.id,
                    "title": requirement.title,
                    "category": requirement.category.code if requirement.category else "",
                    "category_name": requirement.category.name if requirement.category else "",
                    "custom_service_name": getattr(requirement, "custom_service_name", "") or "",
                    "description": redact_contact_information(requirement.description or ""),
                    "instructions": redact_contact_information(requirement.instructions or ""),
                    "budget_paise": requirement.budget_paise,
                    "status": requirement.status,
                }
                for requirement in requirements
            ],
        }
