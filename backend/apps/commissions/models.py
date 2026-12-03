from decimal import Decimal
from django.conf import settings
from django.db import models

from apps.properties.models import Property, PropertyCategory, TransactionType


class CommissionRule(models.Model):
    """Independent Admin-configurable commission rules for Platform vs Agent/Broker."""

    BENEFICIARY_TYPE = [
        ("PLATFORM", "Platform Revenue"),
        ("AGENT_BROKER", "Agent / Broker"),
    ]
    RATE_TYPE = [("PERCENTAGE", "Percentage"), ("FIXED", "Fixed Amount")]

    name = models.CharField(max_length=150)
    beneficiary_type = models.CharField(max_length=20, choices=BENEFICIARY_TYPE)
    rate_type = models.CharField(max_length=15, choices=RATE_TYPE, default="PERCENTAGE")
    rate_value = models.DecimalField(max_digits=8, decimal_places=2)
    property_category = models.CharField(max_length=20, choices=PropertyCategory.choices, blank=True)
    transaction_type = models.CharField(max_length=15, choices=TransactionType.choices, blank=True)
    payer_party = models.CharField(max_length=40, default="SELLER")
    tds_rate_pct = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("5.00"))
    is_active = models.BooleanField(default=True)


class CommissionEntry(models.Model):
    """Independent commission record calculated per transaction (Platform != Agent)."""

    STATUS_CHOICES = [
        ("PENDING_VERIFICATION", "Pending Admin Verification"),
        ("APPROVED", "Approved"),
        ("REJECTED", "Rejected"),
        ("ON_HOLD", "On Hold"),
        ("SETTLED", "Settled via Wallet"),
        ("RECEIVABLE", "Outstanding Receivable"),
    ]
    property = models.ForeignKey(Property, on_delete=models.PROTECT)
    beneficiary_type = models.CharField(max_length=20)
    beneficiary_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True
    )
    transaction_value_inr = models.DecimalField(max_digits=14, decimal_places=2)
    calculated_amount_inr = models.DecimalField(max_digits=14, decimal_places=2)
    tds_amount_inr = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    payer_party = models.CharField(max_length=40)
    status = models.CharField(max_length=25, choices=STATUS_CHOICES, default="PENDING_VERIFICATION")
    admin_override_reason = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

