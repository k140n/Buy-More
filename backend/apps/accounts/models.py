from django.contrib.auth.models import AbstractUser
from django.db import models


class RoleCode(models.TextChoices):
    ADMIN = "ADMIN", "Admin"
    AGENT_BROKER = "AGENT_BROKER", "Agent / Broker"
    BUILDER = "BUILDER", "Builder / Developer"
    OWNER = "OWNER", "Property Owner"
    BUYER = "BUYER", "Buyer / Tenant"


class LanguageCode(models.TextChoices):
    EN = "en", "English"
    ML = "ml", "Malayalam"
    HI = "hi", "Hindi"


class Organization(models.Model):
    """Represents a Brokerage firm or Builder company enabling team & subordinate agent hierarchy."""

    ORG_TYPE_CHOICES = [
        ("BROKERAGE", "Brokerage Firm"),
        ("BUILDER", "Builder / Developer Company"),
    ]
    name = models.CharField(max_length=200)
    org_type = models.CharField(max_length=20, choices=ORG_TYPE_CHOICES)
    k_rera_reg_no = models.CharField(max_length=100, blank=True)
    gstin = models.CharField(max_length=20, blank=True)
    pan = models.CharField(max_length=15, blank=True)
    logo_url = models.URLField(max_length=500, blank=True)
    banner_url = models.URLField(max_length=500, blank=True)
    tagline = models.CharField(max_length=220, blank=True)
    bio = models.TextField(blank=True)
    established_year = models.PositiveIntegerField(null=True, blank=True)
    completed_projects_count = models.PositiveIntegerField(default=0)
    ongoing_projects_count = models.PositiveIntegerField(default=0)
    total_sqft_delivered = models.CharField(max_length=80, blank=True)
    certifications = models.JSONField(default=list, blank=True)
    operating_districts = models.JSONField(default=list, blank=True)
    office_address = models.CharField(max_length=300, blank=True)
    public_phone = models.CharField(max_length=20, blank=True)
    public_email = models.EmailField(blank=True)
    website_url = models.URLField(max_length=300, blank=True)
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return f"{self.name} ({self.org_type})"


class User(AbstractUser):
    """Custom multi-role user supporting Kerala marketplace 5-role v1 architecture."""

    phone = models.CharField(max_length=20, unique=True, null=True, blank=True)
    preferred_language = models.CharField(
        max_length=5, choices=LanguageCode.choices, default=LanguageCode.EN
    )
    active_role = models.CharField(
        max_length=20, choices=RoleCode.choices, default=RoleCode.BUYER
    )
    organization = models.ForeignKey(
        Organization, on_delete=models.SET_NULL, null=True, blank=True, related_name="members"
    )
    is_subordinate_agent = models.BooleanField(default=False)
    k_rera_agent_no = models.CharField(max_length=100, blank=True)
    is_kyc_verified = models.BooleanField(default=False)
    mfa_enabled = models.BooleanField(default=False)

    def has_role(self, role_code: str) -> bool:
        return self.active_role == role_code or (self.is_superuser and role_code == RoleCode.ADMIN)

    def get_role_codes(self) -> list[str]:
        return [self.active_role]


class UserRole(models.Model):
    """Maps a single account to one or more authorized marketplace roles."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="user_roles")
    role = models.CharField(max_length=20, choices=RoleCode.choices)
    is_active = models.BooleanField(default=True)
    granted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "role")

    def __str__(self) -> str:
        return f"{self.user.username} -> {self.role}"


class AuditLog(models.Model):
    """Immutable audit log for security, property approvals, wallet & commission actions."""

    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=120)
    target_type = models.CharField(max_length=80)
    target_id = models.CharField(max_length=64)
    details = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

