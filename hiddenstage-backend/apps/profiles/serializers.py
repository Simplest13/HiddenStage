from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.uploadedfile import UploadedFile
from django.core.validators import URLValidator
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from apps.core.validators import normalize_pin_code, normalize_text, validate_pin_code
from apps.profiles.models import (
    Business,
    BusinessOrganizationType,
    BusinessRepresentative,
    CompanySize,
    CustomerProfile,
    ManagerOperatingCity,
    PortfolioItem,
    PortfolioMediaKind,
    PortfolioVisibility,
    ProfileTeamMember,
    ProviderCoverage,
    ProviderProfile,
    ProviderService,
    ServiceCategory,
    VerificationStatus,
)


class TextListCompatibilityField(serializers.CharField):
    """Accept legacy comma-list payloads for profile values stored as text."""

    def to_internal_value(self, data):
        if isinstance(data, (list, tuple)) and all(isinstance(item, str) for item in data):
            data = ", ".join(normalize_text(item) for item in data if normalize_text(item))
        return super().to_internal_value(data)


class ServiceCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceCategory
        fields = ["id", "code", "name", "description", "sort_order", "is_custom"]
        read_only_fields = fields


class CustomCategoryCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80, trim_whitespace=True)
    description = serializers.CharField(
        max_length=500, required=False, allow_blank=True, default="", trim_whitespace=True
    )

    def validate_name(self, value):
        normalized = normalize_text(value).strip()
        if not normalized:
            raise serializers.ValidationError("Enter a category name.")
        if len(normalized) < 2:
            raise serializers.ValidationError("Category name must be at least 2 characters.")
        return normalized


class CustomerProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    phone = serializers.CharField(source="user.phone", read_only=True)
    organization = serializers.DictField(required=False, allow_null=True, write_only=True)
    authorized_representative = serializers.SerializerMethodField(read_only=True)
    completion_state = serializers.SerializerMethodField(read_only=True)
    missing_required_fields = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = CustomerProfile
        fields = [
            "id",
            "full_name",
            "email",
            "phone",
            "pin_code",
            "locality",
            "city",
            "state",
            "avatar",
            "bio",
            "organization",
            "authorized_representative",
            "completion_state",
            "missing_required_fields",
            "completed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id", "authorized_representative", "completion_state", "missing_required_fields",
            "completed_at", "created_at", "updated_at",
        ]

    ORGANIZATION_FIELDS = (
        "name", "description", "industry", "company_size", "website",
        "pin_code", "locality", "city", "state",
    )

    def _organization_payload(self, value):
        if value is None:
            return None
        if not isinstance(value, dict):
            raise serializers.ValidationError({"organization": "Enter organization details."})
        unknown = set(value) - set(self.ORGANIZATION_FIELDS)
        if unknown:
            raise serializers.ValidationError({"organization": "Organization contains unsupported fields."})
        cleaned = dict(value)
        for field in ("name", "description", "industry", "locality", "city", "state"):
            if field in cleaned:
                cleaned[field] = normalize_text(cleaned[field])
        if "company_size" in cleaned and cleaned["company_size"] not in {choice.value for choice in CompanySize}:
            raise serializers.ValidationError({"organization": {"company_size": "Choose a supported company size."}})
        if "website" in cleaned and cleaned["website"]:
            try:
                URLValidator()(cleaned["website"])
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"organization": {"website": exc.messages}}) from exc
        if "pin_code" in cleaned and cleaned["pin_code"]:
            try:
                validate_pin_code(cleaned["pin_code"])
            except DjangoValidationError as exc:
                raise serializers.ValidationError({"organization": {"pin_code": exc.messages}}) from exc
            cleaned["pin_code"] = normalize_pin_code(cleaned["pin_code"])
        return cleaned

    def validate_organization(self, value):
        return self._organization_payload(value)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["organization"] = (
            BusinessSerializer(instance.business).data if instance.business_id else None
        )
        return data

    def validate(self, attrs):
        attrs = super().validate(attrs)
        organization = attrs.get("organization")
        representative = self.initial_data.get("representative")
        if representative is not None:
            if not isinstance(representative, dict):
                raise serializers.ValidationError({"representative": "Enter representative details."})
            attrs["_representative"] = {
                "designation": normalize_text(representative.get("designation", "")),
                "department": normalize_text(representative.get("department", "")),
            }
        if not self.partial and (organization is not None or getattr(self.instance, "business_id", None)):
            user = getattr(self.context.get("request"), "user", None)
            if user and (not user.full_name.strip() or not user.email.strip() or not user.phone.strip()):
                raise serializers.ValidationError({"account": "Full name, account email, and mobile number are required."})
            organization = organization or {}
            required = {"name": organization.get("name"), "industry": organization.get("industry")}
            missing = [key for key, value in required.items() if not value]
            rep = attrs.get("_representative") or {}
            missing.extend(key for key in ("designation", "department") if not rep.get(key))
            if not all(attrs.get(field) for field in ("pin_code", "locality", "city", "state")):
                missing.append("operating_location")
            if missing:
                raise serializers.ValidationError({"organization": {"required": sorted(set(missing))}})
        return attrs

    def _representative_data(self, profile):
        if not profile.business_id:
            return None
        rep = profile.business.representatives.filter(user_id=profile.user_id, is_active=True).first()
        if not rep:
            return None
        return {
            "id": str(rep.id),
            "full_name": profile.user.full_name,
            "email": profile.user.email,
            "phone": profile.user.phone,
            "designation": rep.designation,
            "department": rep.department,
            "role": rep.role,
        }

    def get_authorized_representative(self, obj):
        return self._representative_data(obj)

    def get_completion_state(self, obj):
        return {
            "location_complete": obj.is_complete(),
            "corporate_complete": obj.is_corporate_complete(),
            "account_email_verified": obj.user.email_verified,
            "commercially_eligible": False,
        }

    def get_missing_required_fields(self, obj):
        missing = []
        if not obj.user.full_name.strip(): missing.append("full_name")
        if not obj.user.email.strip(): missing.append("email")
        if not obj.user.phone.strip(): missing.append("phone")
        if not obj.business_id: return missing + ["organization", "industry", "designation", "department"]
        if not obj.business.name.strip(): missing.append("organization")
        if not obj.business.industry.strip(): missing.append("industry")
        rep = obj.business.representatives.filter(user_id=obj.user_id, is_active=True).first()
        if not rep or not rep.designation.strip(): missing.append("designation")
        if not rep or not rep.department.strip(): missing.append("department")
        if not all([obj.pin_code, obj.locality, obj.city, obj.state]): missing.append("operating_location")
        return missing

    def create(self, validated_data):
        representative = validated_data.pop("_representative", {})
        organization = validated_data.pop("organization", None)
        user = validated_data.pop("user")
        profile = CustomerProfile.objects.create(user=user, **validated_data)
        self._save_organization(profile, organization, representative)
        return profile

    def update(self, instance, validated_data):
        representative = validated_data.pop("_representative", None)
        organization = validated_data.pop("organization", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        if organization is not None or representative is not None:
            self._save_organization(instance, organization, representative or {})
        return instance

    def _save_organization(self, profile, organization, representative):
        if organization is None:
            if representative and not profile.business_id:
                raise serializers.ValidationError({"organization": "Create the corporate organization before adding a representative."})
            if profile.business_id and representative:
                rep = profile.business.representatives.filter(user_id=profile.user_id).first()
                if rep:
                    rep.designation = representative.get("designation", rep.designation)
                    rep.department = representative.get("department", rep.department)
                    rep.save(update_fields=["designation", "department"])
            return
        if profile.business_id and profile.business.organization_type != BusinessOrganizationType.CUSTOMER_ORGANIZATION:
            raise serializers.ValidationError({"organization": "This customer cannot convert an agency business into a customer organization."})
        if profile.business_id:
            business = Business.objects.select_for_update().get(pk=profile.business_id)
            for field, value in organization.items():
                setattr(business, field, value)
            business.save()
        else:
            business = Business.objects.create(
                **organization,
                organization_type=BusinessOrganizationType.CUSTOMER_ORGANIZATION,
            )
            profile.business = business
            profile.save(update_fields=["business", "updated_at"])
        rep = BusinessRepresentative.objects.select_for_update().filter(
            business=business, user=profile.user
        ).first()
        other_primary = BusinessRepresentative.objects.filter(
            business=business, role="PRIMARY", is_active=True
        ).exclude(user=profile.user).exists()
        if other_primary:
            raise serializers.ValidationError({"representative": "This organization already has an active authorized representative."})
        if rep is None:
            rep = BusinessRepresentative.objects.create(
                business=business,
                user=profile.user,
                role="PRIMARY",
                scopes=[],
                designation=representative.get("designation", ""),
                department=representative.get("department", ""),
            )
        else:
            rep.role = "PRIMARY"
            rep.is_active = True
            rep.designation = representative.get("designation", rep.designation)
            rep.department = representative.get("department", rep.department)
            rep.save(update_fields=["role", "is_active", "designation", "department"])

    def validate_pin_code(self, value):
        try:
            validate_pin_code(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from exc
        return normalize_pin_code(value)

    def validate_locality(self, value):
        return normalize_text(value)

    def validate_city(self, value):
        return normalize_text(value)

    def validate_state(self, value):
        return normalize_text(value)


class BusinessSerializer(serializers.ModelSerializer):
    class Meta:
        model = Business
        fields = [
            "id", "name", "description", "city", "state", "organization_type",
            "industry", "company_size", "website", "logo", "pin_code", "locality",
        ]
        read_only_fields = ["id", "organization_type"]

    def validate_name(self, value):
        value = normalize_text(value)
        if len(value) < 2:
            raise serializers.ValidationError("Enter a business name.")
        return value

    def validate_description(self, value):
        return normalize_text(value)

    def validate_city(self, value):
        return normalize_text(value)

    def validate_state(self, value):
        return normalize_text(value)

    def validate_industry(self, value):
        return normalize_text(value)

    def validate_company_size(self, value):
        if value and value not in {choice.value for choice in CompanySize}:
            raise serializers.ValidationError("Choose a supported company size.")
        return value

    def validate_pin_code(self, value):
        if value:
            try:
                validate_pin_code(value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(list(exc.messages)) from exc
        return normalize_pin_code(value)

    def validate_website(self, value):
        if value:
            try:
                URLValidator()(value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError("Enter a valid public website URL.") from exc
        return value


class ProviderCoverageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProviderCoverage
        fields = ["id", "pin_code", "locality", "city", "state"]
        read_only_fields = ["id"]

    def validate_pin_code(self, value):
        try:
            validate_pin_code(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from exc
        return normalize_pin_code(value)

    def validate_locality(self, value):
        return normalize_text(value)

    def validate_city(self, value):
        return normalize_text(value)

    def validate_state(self, value):
        return normalize_text(value)


class ManagerOperatingCitySerializer(serializers.ModelSerializer):
    class Meta:
        model = ManagerOperatingCity
        fields = ["id", "city", "state", "is_primary", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_city(self, value):
        val = normalize_text(value)
        if len(val) < 2:
            raise serializers.ValidationError("Enter a valid city name.")
        return val

    def validate_state(self, value):
        val = normalize_text(value)
        if len(val) < 2:
            raise serializers.ValidationError("Enter a valid state name.")
        return val


class ProviderServiceSerializer(serializers.ModelSerializer):
    category = serializers.SlugRelatedField(
        slug_field="code", queryset=ServiceCategory.objects.filter(is_active=True)
    )
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = ProviderService
        fields = [
            "id",
            "category",
            "category_name",
            "title",
            "description",
            "base_price_paise",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class ProviderProfileSerializer(serializers.ModelSerializer):
    specializations = TextListCompatibilityField(required=False, allow_blank=True, allow_null=True)
    performance_styles = TextListCompatibilityField(required=False, allow_blank=True, allow_null=True)
    languages = TextListCompatibilityField(required=False, allow_blank=True, allow_null=True)
    categories = serializers.ListField(
        child=serializers.SlugField(), write_only=True, required=False, allow_empty=True
    )
    primary_category = serializers.SlugRelatedField(
        slug_field="code",
        queryset=ServiceCategory.objects.all(),
        required=False,
        allow_null=True,
    )
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    coverage = ProviderCoverageSerializer(many=True, required=False)
    services = ProviderServiceSerializer(many=True, read_only=True)
    verification_status = serializers.CharField(read_only=True)
    verification_note = serializers.CharField(read_only=True)
    verification_submitted_at = serializers.DateTimeField(read_only=True)
    onboarding_completed_at = serializers.DateTimeField(read_only=True)
    business = BusinessSerializer(required=False, allow_null=True)

    class Meta:
        model = ProviderProfile
        fields = [
            "id",
            "business",
            "display_name",
            "username",
            "headline",
            "kind",
            "kind_label",
            "primary_category",
            "talent_category",
            "specializations",
            "performance_styles",
            "experience_summary",
            "languages",
            "website",
            "instagram",
            "youtube",
            "availability_note",
            "logo",
            "cover_image",
            "is_public",
            "is_featured",
            "onboarding_step",
            "onboarding_completed_at",
            "role_data",
            "description",
            "contact",
            "categories",
            "coverage",
            "services",
            "verification_status",
            "verification_note",
            "verification_submitted_at",
            "completed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "is_featured", "completed_at", "created_at", "updated_at"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data["categories"] = instance.declared_categories()
        if not data.get("username") and instance.user and instance.user.username:
            data["username"] = instance.user.username
        return data

    def validate_categories(self, value):
        codes = [normalize_text(code).lower() for code in value]
        if len(codes) != len(set(codes)):
            raise serializers.ValidationError("Duplicate service categories are not allowed.")
        known = set(
            ServiceCategory.objects.filter(code__in=codes, is_active=True).values_list(
                "code", flat=True
            )
        )
        unknown = sorted(set(codes) - known)
        if unknown:
            raise serializers.ValidationError(
                f"Unknown service categories: {', '.join(unknown)}."
            )
        return codes

    def validate_website(self, value):
        if value:
            try:
                URLValidator()(value)
            except DjangoValidationError:
                raise serializers.ValidationError("Enter a valid public website URL.")
        return value

    def validate_instagram(self, value):
        if value:
            try:
                URLValidator()(value)
            except DjangoValidationError:
                raise serializers.ValidationError("Enter a valid Instagram URL.")
        return value

    def validate_youtube(self, value):
        if value:
            try:
                URLValidator()(value)
            except DjangoValidationError:
                raise serializers.ValidationError("Enter a valid YouTube URL.")
        return value

    def validate(self, attrs):
        instance = self.instance
        categories = attrs.get("categories")
        kind = attrs.get("kind") or (instance.kind if instance else None)
        role_data = attrs.get("role_data")
        if role_data is not None:
            if not isinstance(role_data, dict):
                raise serializers.ValidationError({"role_data": "Role-specific data must be an object."})
            onboarding_step = attrs.get("onboarding_step")
            if onboarding_step is not None and onboarding_step > 4:
                raise serializers.ValidationError({"onboarding_step": "Onboarding step must be between 0 and 4."})
            for field_name in ("website", "instagram", "youtube", "portfolio_url", "spotify", "facebook", "linkedin"):
                value = role_data.get(field_name)
                if value:
                    try:
                        URLValidator()(value)
                    except DjangoValidationError:
                        raise serializers.ValidationError(
                            {field_name: "Enter a valid public profile URL."}
                        )
            social_links = role_data.get("social_links")
            if isinstance(social_links, list):
                for link in social_links:
                    if not isinstance(link, dict) or not link.get("url"):
                        continue
                    try:
                        URLValidator()(str(link["url"]))
                    except DjangoValidationError:
                        raise serializers.ValidationError(
                            {"social_links": "Every social profile link must be a valid public URL."}
                        )
        if kind == "INDIVIDUAL_SERVICE_PROVIDER":
            check_categories = (
                categories
                if categories is not None
                else (instance.declared_categories() if instance else [])
            )
            if check_categories and len(check_categories) > 1:
                raise serializers.ValidationError(
                    {"categories": "An Individual Service Provider can select only one primary service category."}
                )
        if instance is not None:
            desired = (
                set(categories)
                if categories is not None
                else set(instance.declared_categories())
            )
            if not desired and "categories" in attrs:
                raise serializers.ValidationError(
                    {"categories": "Select at least one service category."}
                )
        return attrs

    def _sync_categories(self, profile, codes):
        categories = {c.code: c for c in ServiceCategory.objects.filter(code__in=codes)}
        existing = {s.category.code: s for s in profile.services.select_related("category")}
        with transaction.atomic():
            for code in codes:
                if code in existing:
                    service = existing[code]
                    if not service.is_active:
                        service.is_active = True
                        service.save(update_fields=["is_active"])
                else:
                    ProviderService.objects.create(
                        provider=profile, category=categories[code]
                    )
            for code, service in existing.items():
                if code not in codes and service.is_active:
                    service.is_active = False
                    service.save(update_fields=["is_active"])
            if codes and codes[0] in categories:
                profile.primary_category = categories[codes[0]]
                profile.save(update_fields=["primary_category"])

    def _sync_coverage(self, profile, coverage_rows):
        seen = set()
        for row in coverage_rows:
            key = (row["pin_code"], row["locality"], row["city"], row["state"])
            if key in seen:
                raise serializers.ValidationError(
                    {"coverage": "Duplicate coverage locations are not allowed."}
                )
            seen.add(key)
        profile.coverage.all().delete()
        ProviderCoverage.objects.bulk_create(
            [ProviderCoverage(provider=profile, **row) for row in coverage_rows]
        )

    def create(self, validated_data):
        codes = validated_data.pop("categories", [])
        coverage_rows = validated_data.pop("coverage", [])
        business_data = validated_data.pop("business", None)
        profile = ProviderProfile.objects.create(**validated_data)
        if business_data and profile.kind == "MANAGER":
            business_data["organization_type"] = BusinessOrganizationType.EVENT_AGENCY
            profile.business = Business.objects.create(**business_data)
            profile.save(update_fields=["business"])
        if codes:
            self._sync_categories(profile, codes)
        if coverage_rows:
            self._sync_coverage(profile, coverage_rows)
        profile.refresh_completion()
        if profile.onboarding_step >= 4 and profile.logo and profile.is_complete() and profile.onboarding_completed_at is None:
            profile.onboarding_completed_at = timezone.now()
            profile.save(update_fields=["onboarding_completed_at"])
        return profile

    def update(self, instance, validated_data):
        codes = validated_data.pop("categories", None)
        coverage_rows = validated_data.pop("coverage", None)
        business_data = validated_data.pop("business", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        business_changed = False
        if business_data is not None:
            if instance.kind != "MANAGER":
                raise serializers.ValidationError({"business": "Only Manager profiles can have a business identity."})
            if instance.business_id:
                before = {
                    field: getattr(instance.business, field)
                    for field in ("name", "description", "city", "state")
                }
                business_serializer = BusinessSerializer(instance.business, data=business_data, partial=True)
                business_serializer.is_valid(raise_exception=True)
                saved_business = business_serializer.save()
                if saved_business.organization_type == BusinessOrganizationType.UNCLASSIFIED:
                    saved_business.organization_type = BusinessOrganizationType.EVENT_AGENCY
                    saved_business.save(update_fields=["organization_type"])
                business_changed = any(
                    getattr(saved_business, field) != before[field]
                    for field in before
                )
            else:
                business_serializer = BusinessSerializer(data=business_data)
                business_serializer.is_valid(raise_exception=True)
                instance.business = business_serializer.save(
                    organization_type=BusinessOrganizationType.EVENT_AGENCY
                )
                instance.save(update_fields=["business"])
                business_changed = True
        if business_changed and instance.verification_status == VerificationStatus.VERIFIED:
            instance.verification_status = VerificationStatus.PENDING
            instance.verification_note = ""
            instance.verification_submitted_at = None
            instance.save(update_fields=[
                "verification_status",
                "verification_note",
                "verification_submitted_at",
            ])
        if codes is not None:
            if not codes:
                raise serializers.ValidationError(
                    {"categories": "Select at least one service category."}
                )
            self._sync_categories(instance, codes)
        if coverage_rows is not None:
            self._sync_coverage(instance, coverage_rows)
        instance.refresh_completion()
        if instance.onboarding_step >= 4 and instance.logo and instance.is_complete() and instance.onboarding_completed_at is None:
            instance.onboarding_completed_at = timezone.now()
            instance.save(update_fields=["onboarding_completed_at"])
        return instance


class ProviderPublicSerializer(serializers.ModelSerializer):
    """Limited provider card used in discovery results."""

    categories = serializers.SerializerMethodField()
    matching_locations = serializers.SerializerMethodField()

    class Meta:
        model = ProviderProfile
        fields = [
            "id",
            "display_name",
            "kind",
            "description",
            "verification_status",
            "categories",
            "matching_locations",
        ]

    def get_categories(self, obj):
        return obj.declared_categories()

    def get_matching_locations(self, obj):
        locations = self.context.get("matching_locations")
        if locations is None:
            return []
        return ProviderCoverageSerializer(locations, many=True).data


class PortfolioMediaField(serializers.CharField):
    """Accept a multipart upload before the view stores its URL in ``media``."""

    def to_internal_value(self, data):
        if isinstance(data, UploadedFile):
            return data
        return super().to_internal_value(data)


class PortfolioItemSerializer(serializers.ModelSerializer):
    media = PortfolioMediaField(required=False, allow_blank=True)

    class Meta:
        model = PortfolioItem
        fields = [
            "id",
            "owner",
            "provider",
            "title",
            "description",
            "category",
            "event_date",
            "media",
            "external_url",
            "media_kind",
            "visibility",
            "position",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "owner", "provider", "created_at", "updated_at"]


class ProfileTeamMemberSerializer(serializers.ModelSerializer):
    member_email = serializers.EmailField(source="member.email", read_only=True)
    member_name = serializers.CharField(source="member.full_name", read_only=True)
    email = serializers.EmailField(write_only=True, required=False)

    class Meta:
        model = ProfileTeamMember
        fields = [
            "id",
            "owner",
            "member",
            "member_email",
            "member_name",
            "email",
            "permissions",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "owner",
            "member",
            "member_email",
            "member_name",
            "created_at",
            "updated_at",
        ]

    def validate_permissions(self, value):
        valid = {
            "MANAGE_BUSINESS_PROFILE",
            "MANAGE_PORTFOLIO",
            "MANAGE_SERVICES",
            "MANAGE_TEAM",
            "VIEW_EVENTS",
            "MANAGE_EVENTS",
        }
        unknown = set(value or []) - valid
        if unknown:
            raise serializers.ValidationError(
                f"Unknown permission(s): {', '.join(sorted(unknown))}."
            )
        return value


class ManagerSearchSerializer(serializers.ModelSerializer):
    business_name = serializers.CharField(
        source="business.name", default="", read_only=True
    )
    categories = serializers.SerializerMethodField()
    username = serializers.SerializerMethodField()
    manager_id = serializers.SerializerMethodField()

    class Meta:
        model = ProviderProfile
        fields = [
            "id",
            "user_id",
            "display_name",
            "username",
            "manager_id",
            "business_name",
            "headline",
            "description",
            "logo",
            "cover_image",
            "verification_status",
            "categories",
        ]

    def get_categories(self, obj):
        return obj.declared_categories()

    def get_username(self, obj) -> str:
        return obj.username or getattr(obj.user, "username", "") or ""

    def get_manager_id(self, obj) -> str:
        uname = obj.username or getattr(obj.user, "username", "")
        if uname:
            return f"@{uname.lstrip('@')}"
        return str(obj.user_id)



__all__ = [
    "CustomerProfileSerializer",
    "ManagerOperatingCitySerializer",
    "ProviderCoverageSerializer",
    "ProviderProfileSerializer",
    "ProviderPublicSerializer",
    "ProviderServiceSerializer",
    "ServiceCategorySerializer",
    "VerificationStatus",
]
