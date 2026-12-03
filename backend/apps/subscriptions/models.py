from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone
from datetime import timedelta

from apps.accounts.models import RoleCode


class BillingPeriod(models.TextChoices):
    FREE = "FREE", "Free"
    MONTHLY = "MONTHLY", "Monthly"
    QUARTERLY = "QUARTERLY", "Quarterly"
    ANNUAL = "ANNUAL", "Annual"


PERIOD_DAYS = {
    BillingPeriod.FREE: 36500,
    BillingPeriod.MONTHLY: 30,
    BillingPeriod.QUARTERLY: 90,
    BillingPeriod.ANNUAL: 365,
}


class SubscriptionPlan(models.Model):
    name = models.CharField(max_length=120)
    target_role = models.CharField(max_length=20, choices=RoleCode.choices)
    billing_period = models.CharField(max_length=15, choices=BillingPeriod.choices)
    price_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    max_listings = models.PositiveIntegerField(default=1)
    max_projects = models.PositiveIntegerField(default=0)
    max_team_members = models.PositiveIntegerField(default=1)
    featured_slots = models.PositiveIntegerField(default=0)
    crm_access = models.BooleanField(default=False)
    analytics_access = models.BooleanField(default=False)
    ads_access = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = ("target_role", "billing_period", "name")


class UserSubscription(models.Model):
    STATUS_CHOICES = [
        ("ACTIVE", "Active"),
        ("GRACE_PERIOD", "Grace Period"),
        ("EXPIRED", "Expired"),
        ("CANCELLED", "Cancelled"),
    ]
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="subscriptions"
    )
    plan = models.ForeignKey(SubscriptionPlan, on_delete=models.PROTECT)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="ACTIVE")
    started_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField()
    grace_ends_at = models.DateTimeField(null=True, blank=True)
    auto_renew = models.BooleanField(default=True)

    @staticmethod
    def compute_prorated_credit(current_sub: "UserSubscription") -> Decimal:
        """Calculates unused subscription value in INR for mid-cycle upgrades."""
        if not current_sub or current_sub.plan.price_inr <= 0:
            return Decimal("0.00")
        now = timezone.now()
        if current_sub.expires_at <= now:
            return Decimal("0.00")
        total_seconds = (current_sub.expires_at - current_sub.started_at).total_seconds()
        remaining_seconds = (current_sub.expires_at - now).total_seconds()
        if total_seconds <= 0:
            return Decimal("0.00")
        ratio = Decimal(str(remaining_seconds / total_seconds))
        return (current_sub.plan.price_inr * ratio).quantize(Decimal("0.01"))


class ProrationRecord(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    from_plan = models.ForeignKey(SubscriptionPlan, on_delete=models.PROTECT, related_name="+")
    to_plan = models.ForeignKey(SubscriptionPlan, on_delete=models.PROTECT, related_name="+")
    credit_applied_inr = models.DecimalField(max_digits=12, decimal_places=2)
    net_charged_inr = models.DecimalField(max_digits=12, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

