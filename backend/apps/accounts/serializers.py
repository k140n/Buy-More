from rest_framework import serializers
from .models import AuditLog, Organization, RoleCode, User, UserRole


class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "org_type",
            "k_rera_reg_no",
            "gstin",
            "logo_url",
            "banner_url",
            "tagline",
            "bio",
            "established_year",
            "completed_projects_count",
            "ongoing_projects_count",
            "total_sqft_delivered",
            "certifications",
            "operating_districts",
            "office_address",
            "public_phone",
            "public_email",
            "website_url",
            "is_verified",
        ]


class UserSerializer(serializers.ModelSerializer):
    organization = OrganizationSerializer(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "phone",
            "preferred_language",
            "active_role",
            "organization",
            "is_subordinate_agent",
            "k_rera_agent_no",
            "is_kyc_verified",
            "mfa_enabled",
        ]


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    role = serializers.ChoiceField(choices=RoleCode.choices, default=RoleCode.BUYER)

    class Meta:
        model = User
        fields = ["username", "email", "password", "first_name", "phone", "preferred_language", "role"]

    def create(self, validated_data):
        role = validated_data.pop("role", RoleCode.BUYER)
        if role == RoleCode.ADMIN:
            role = RoleCode.BUYER  # Self-registration cannot mint Admin role
        password = validated_data.pop("password")
        user = User(**validated_data, active_role=role)
        user.set_password(password)
        user.save()
        UserRole.objects.get_or_create(user=user, role=role)
        return user


class AuditLogSerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True)

    class Meta:
        model = AuditLog
        fields = ["id", "actor_username", "action", "target_type", "target_id", "details", "created_at"]

