from rest_framework import serializers

from apps.profiles.models import ProviderProfile
from apps.quotations.models import (
    ItemKind,
    Quotation,
    QuotationItem,
    QuotationRevision,
    RevisionStatus,
)


class QuotationItemSerializer(serializers.ModelSerializer):
    requirement_title = serializers.CharField(source="requirement.title", read_only=True)

    class Meta:
        model = QuotationItem
        fields = [
            "id",
            "requirement",
            "requirement_title",
            "kind",
            "package_key",
            "title",
            "description",
            "amount_paise",
            "position",
        ]
        read_only_fields = fields


class QuotationRevisionSerializer(serializers.ModelSerializer):
    items = QuotationItemSerializer(many=True, read_only=True)
    is_acceptance_eligible = serializers.BooleanField(read_only=True)

    class Meta:
        model = QuotationRevision
        fields = [
            "id",
            "revision_number",
            "status",
            "notes",
            "valid_until",
            "total_paise",
            "submitted_at",
            "created_at",
            "is_acceptance_eligible",
            "items",
        ]
        read_only_fields = fields


class QuotationSerializer(serializers.ModelSerializer):
    revisions = serializers.SerializerMethodField()
    provider_display_name = serializers.SerializerMethodField()
    provider_profile_id = serializers.SerializerMethodField()
    event_name = serializers.CharField(source="event.name", read_only=True)
    event_date = serializers.DateField(source="event.event_date", read_only=True)
    event_detail = serializers.SerializerMethodField()

    class Meta:
        model = Quotation
        fields = [
            "id",
            "event",
            "event_name",
            "event_date",
            "event_detail",
            "provider",
            "provider_display_name",
            "provider_profile_id",
            "status",
            "current_revision",
            "created_at",
            "updated_at",
            "revisions",
        ]
        read_only_fields = fields

    def get_provider_display_name(self, obj) -> str:
        profile = getattr(obj.provider, "provider_profile", None)
        if profile and profile.display_name:
            return profile.display_name
        return obj.provider.full_name

    def get_provider_profile_id(self, obj) -> str | None:
        profile = getattr(obj.provider, "provider_profile", None)
        return str(profile.id) if profile else None

    def get_event_detail(self, obj) -> dict:
        event = obj.event
        return {
            "id": event.id,
            "name": event.name,
            "event_type": event.event_type,
            "description": event.description or "",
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

    def get_revisions(self, obj) -> list:
        revisions = obj.revisions.all()
        request = self.context.get("request")
        if (
            request is not None
            and getattr(request.user, "is_customer", False)
            and obj.event.customer_id == request.user.id
        ):
            revisions = revisions.exclude(status="DRAFT")
        return QuotationRevisionSerializer(revisions, many=True).data


class CustomerQuotationSerializer(QuotationSerializer):
    """Expose only submitted proposal revisions to the event owner."""

    revisions = serializers.SerializerMethodField()

    def get_revisions(self, obj):
        submitted = obj.revisions.filter(status=RevisionStatus.SUBMITTED).order_by(
            "-revision_number"
        )
        return QuotationRevisionSerializer(submitted, many=True).data


class QuotationItemInputSerializer(serializers.Serializer):
    requirement_id = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=ItemKind.choices, default=ItemKind.LINE)
    package_key = serializers.CharField(
        required=False, allow_blank=True, max_length=40, default=""
    )
    title = serializers.CharField(max_length=150)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    amount_paise = serializers.IntegerField(min_value=1)

    def validate(self, attrs):
        kind = attrs.get("kind") or ItemKind.LINE
        if kind == ItemKind.PACKAGE and not attrs.get("package_key"):
            raise serializers.ValidationError(
                {"package_key": "Package items require a package key."}
            )
        if kind == ItemKind.LINE and attrs.get("package_key"):
            raise serializers.ValidationError(
                {"package_key": "Service lines cannot carry a package key."}
            )
        return attrs


class RevisionWriteSerializer(serializers.Serializer):
    notes = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    valid_until = serializers.DateField(required=False, allow_null=True)
    items = QuotationItemInputSerializer(many=True, required=False)


class QuotationCreateSerializer(serializers.Serializer):
    event = serializers.UUIDField()


class AcceptanceSerializer(serializers.Serializer):
    """Selection is whole packages or individual service lines.

    A package is accepted all-or-nothing: every item sharing `package_key` is
    included, and a package cannot be partially accepted.
    """

    revision_id = serializers.UUIDField()
    package_keys = serializers.ListField(
        child=serializers.CharField(max_length=40), required=False, default=list
    )
    requirement_ids = serializers.ListField(
        child=serializers.UUIDField(), required=False, default=list
    )

    def validate(self, attrs):
        package_keys = attrs.get("package_keys") or []
        requirement_ids = attrs.get("requirement_ids") or []
        if not package_keys and not requirement_ids:
            raise serializers.ValidationError(
                "Select at least one package or service line to accept."
            )
        if len(package_keys) != len(set(package_keys)):
            raise serializers.ValidationError(
                {"package_keys": "Duplicate package keys."}
            )
        if len(requirement_ids) != len(set(requirement_ids)):
            raise serializers.ValidationError(
                {"requirement_ids": "Duplicate requirement ids."}
            )
        return attrs
