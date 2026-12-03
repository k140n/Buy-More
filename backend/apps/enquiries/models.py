from decimal import Decimal
from django.conf import settings
from django.db import models, transaction

from apps.accounts.models import Organization, RoleCode
from apps.properties.models import Property, PropertyCategory, TransactionType
from apps.wallet.models import WalletLedgerEntry, WalletService


class EnquiryUnlockRule(models.Model):
    """Admin-configurable pricing for Pay-Per-Enquiry wallet unlocks."""

    property_category = models.CharField(max_length=20, choices=PropertyCategory.choices, blank=True)
    transaction_type = models.CharField(max_length=15, choices=TransactionType.choices, blank=True)
    target_role = models.CharField(max_length=20, choices=RoleCode.choices, blank=True)
    fee_inr = models.DecimalField(max_digits=10, decimal_places=2)
    paid_plan_discount_pct = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("50.00"))
    priority = models.PositiveIntegerField(default=100)
    is_active = models.BooleanField(default=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["priority", "-updated_at"]


class Enquiry(models.Model):
    """Buyer/Tenant enquiry on a property; contact info stays masked until unlocked via wallet."""

    STATUS_CHOICES = [
        ("NEW", "New"),
        ("CONTACTED", "Contacted"),
        ("SITE_VISIT_SCHEDULED", "Site Visit Scheduled"),
        ("QUALIFIED", "Qualified"),
        ("CLOSED", "Closed"),
        ("SPAM_REFUNDED", "Spam Refunded"),
    ]
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="enquiries")
    buyer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="sent_enquiries"
    )
    lister = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="received_enquiries"
    )
    lister_org = models.ForeignKey(
        Organization, on_delete=models.SET_NULL, null=True, blank=True, related_name="received_enquiries"
    )
    buyer_name = models.CharField(max_length=120)
    buyer_phone = models.CharField(max_length=20)
    buyer_email = models.EmailField(blank=True)
    budget_inr = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    message = models.TextField()
    otp_verified = models.BooleanField(default=True)
    status = models.CharField(max_length=25, choices=STATUS_CHOICES, default="NEW")
    assigned_to_agent = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_enquiries"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @staticmethod
    def mask_name(name: str) -> str:
        if len(name) <= 3:
            return name[0] + "***"
        return name[:4] + "***"

    @staticmethod
    def mask_phone(phone: str) -> str:
        digits = phone.strip()
        if len(digits) <= 5:
            return "***"
        return f"{digits[:6]}*** **{digits[-3:]}"


class EnquiryUnlock(models.Model):
    """Records a permanent single-charge unlock of an enquiry for a user or organization."""

    enquiry = models.ForeignKey(Enquiry, on_delete=models.CASCADE, related_name="unlocks")
    unlocked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    scope_key = models.CharField(max_length=64)  # e.g. 'org:12' or 'user:45'
    fee_paid_inr = models.DecimalField(max_digits=10, decimal_places=2)
    used_free_credit = models.BooleanField(default=False)
    ledger_entry = models.ForeignKey(
        WalletLedgerEntry, on_delete=models.SET_NULL, null=True, blank=True
    )
    unlocked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("enquiry", "scope_key")


class SiteVisit(models.Model):
    VISIT_STATUS = [
        ("REQUESTED", "Requested"),
        ("CONFIRMED", "Confirmed"),
        ("COMPLETED", "Completed"),
        ("CANCELLED", "Cancelled"),
    ]
    enquiry = models.ForeignKey(Enquiry, on_delete=models.SET_NULL, null=True, blank=True, related_name="site_visits")
    property = models.ForeignKey(Property, on_delete=models.CASCADE, related_name="site_visits")
    buyer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="buyer_visits")
    assigned_agent = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="agent_visits"
    )
    scheduled_at = models.DateTimeField()
    status = models.CharField(max_length=15, choices=VISIT_STATUS, default="REQUESTED")
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class EnquiryUnlockService:
    """Resolves Admin enquiry pricing and atomically unlocks buyer contact details via Wallet."""

    DEFAULT_FEE = Decimal("150.00")

    @staticmethod
    def scope_key_for_user(user) -> str:
        return f"org:{user.organization_id}" if user.organization_id else f"user:{user.id}"

    @staticmethod
    def quote_unlock_fee(user, enquiry: Enquiry) -> Decimal:
        rules = EnquiryUnlockRule.objects.filter(is_active=True).order_by("priority")
        prop = enquiry.property
        matched_rule = None
        for r in rules:
            if r.property_category and r.property_category != prop.category:
                continue
            if r.transaction_type and r.transaction_type != prop.transaction_type:
                continue
            if r.target_role and r.target_role != user.active_role:
                continue
            matched_rule = r
            break

        base_fee = matched_rule.fee_inr if matched_rule else EnquiryUnlockService.DEFAULT_FEE
        # Apply active paid subscription discount if user has one
        active_sub = getattr(user, "subscriptions", None)
        if active_sub:
            sub = active_sub.filter(status="ACTIVE").select_related("plan").first()
            if sub and sub.plan.billing_period != "FREE" and matched_rule:
                discount = (base_fee * matched_rule.paid_plan_discount_pct) / Decimal("100.00")
                return max(Decimal("0.00"), (base_fee - discount).quantize(Decimal("0.01")))
        return base_fee

    @staticmethod
    @transaction.atomic
    def unlock_enquiry(user, enquiry: Enquiry) -> tuple[EnquiryUnlock, bool]:
        scope_key = EnquiryUnlockService.scope_key_for_user(user)
        existing = EnquiryUnlock.objects.filter(enquiry=enquiry, scope_key=scope_key).first()
        if existing:
            return existing, True

        fee = EnquiryUnlockService.quote_unlock_fee(user, enquiry)
        ledger_entry = None
        if fee > Decimal("0.00"):
            idem = f"enq-unlock:{enquiry.id}:{scope_key}"
            ledger_entry = WalletService.debit_topup_credits(
                user=user,
                amount=fee,
                source_type="ENQUIRY_UNLOCK",
                source_id=f"ENQ-{enquiry.id}",
                idempotency_key=idem,
                notes=f"Unlocked enquiry #{enquiry.id} for property #{enquiry.property_id}",
            )

        unlock = EnquiryUnlock.objects.create(
            enquiry=enquiry,
            unlocked_by=user,
            scope_key=scope_key,
            fee_paid_inr=fee,
            used_free_credit=(fee == Decimal("0.00")),
            ledger_entry=ledger_entry,
        )
        return unlock, False

