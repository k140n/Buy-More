from decimal import Decimal
import uuid
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models, transaction


class WalletBucket(models.TextChoices):
    TOPUP_CREDITS = "TOPUP_CREDITS", "Top-Up Service Credits"
    EARNED_COMMISSIONS = "EARNED_COMMISSIONS", "Earned Commissions (Withdrawable)"
    RESERVED_HOLD = "RESERVED_HOLD", "Reserved / Blocked Hold"


class Wallet(models.Model):
    """Centralized user wallet tracking service credits separately from withdrawable earnings."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="wallet"
    )
    topup_credits_balance = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    earned_commissions_balance = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    reserved_hold_balance = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0.00"))
    is_frozen = models.BooleanField(default=False)
    low_balance_threshold = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("500.00"))
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Wallet({self.user.username}) Credits=₹{self.topup_credits_balance} Earned=₹{self.earned_commissions_balance}"


class WalletLedgerEntry(models.Model):
    """Immutable double-entry ledger recording every debit and credit linked to a source event."""

    ENTRY_TYPES = [("CREDIT", "Credit"), ("DEBIT", "Debit")]
    SOURCE_TYPES = [
        ("TOPUP", "Gateway Top-Up"),
        ("SUBSCRIPTION", "Subscription Payment"),
        ("ENQUIRY_UNLOCK", "Pay-Per-Enquiry Unlock"),
        ("COMMISSION", "Commission Settlement"),
        ("AD_CAMPAIGN", "Advertising Campaign"),
        ("WITHDRAWAL", "Bank Withdrawal"),
        ("REFUND", "Approved Refund"),
        ("ADMIN_ADJUSTMENT", "Admin Adjustment"),
    ]

    reference_no = models.CharField(max_length=40, unique=True, editable=False)
    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="ledger_entries")
    bucket = models.CharField(max_length=25, choices=WalletBucket.choices)
    entry_type = models.CharField(max_length=10, choices=ENTRY_TYPES)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    gst_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    tds_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    balance_after = models.DecimalField(max_digits=14, decimal_places=2)
    source_type = models.CharField(max_length=25, choices=SOURCE_TYPES)
    source_id = models.CharField(max_length=80)
    idempotency_key = models.CharField(max_length=120, unique=True, null=True, blank=True)
    notes = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        if self.pk:
            raise ValidationError("WalletLedgerEntry records are immutable.")
        if not self.reference_no:
            self.reference_no = f"TXN-{uuid.uuid4().hex[:10].upper()}"
        super().save(*args, **kwargs)


class WalletTopUp(models.Model):
    STATUS_CHOICES = [("PENDING", "Pending"), ("SUCCESS", "Success"), ("FAILED", "Failed")]
    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="topups")
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    gateway = models.CharField(max_length=30, default="RAZORPAY")
    gateway_order_id = models.CharField(max_length=100, blank=True)
    gateway_payment_id = models.CharField(max_length=100, blank=True)
    idempotency_key = models.CharField(max_length=120, unique=True)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default="PENDING")
    created_at = models.DateTimeField(auto_now_add=True)


class WalletWithdrawal(models.Model):
    STATUS_CHOICES = [("PENDING", "Pending Admin Approval"), ("APPROVED", "Approved & Paid"), ("REJECTED", "Rejected")]
    wallet = models.ForeignKey(Wallet, on_delete=models.PROTECT, related_name="withdrawals")
    gross_amount = models.DecimalField(max_digits=12, decimal_places=2)
    tds_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    net_payout_amount = models.DecimalField(max_digits=12, decimal_places=2)
    bank_account_masked = models.CharField(max_length=40)
    ifsc_code = models.CharField(max_length=20)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default="PENDING")
    created_at = models.DateTimeField(auto_now_add=True)


class InsufficientWalletBalance(Exception):
    """Raised when a wallet lacks enough credits for a debit."""


class WalletService:
    """Atomic, row-locked wallet ledger mutations preventing double-spends and duplicates."""

    @staticmethod
    @transaction.atomic
    def get_or_create_locked_wallet(user) -> Wallet:
        Wallet.objects.get_or_create(user=user)
        return Wallet.objects.select_for_update().get(user=user)

    @staticmethod
    @transaction.atomic
    def credit_topup(user, amount: Decimal, idempotency_key: str, source_id: str, notes: str = "") -> WalletLedgerEntry:
        existing = WalletLedgerEntry.objects.filter(idempotency_key=idempotency_key).first()
        if existing:
            return existing
        wallet = WalletService.get_or_create_locked_wallet(user)
        if wallet.is_frozen:
            raise ValidationError("Wallet is currently frozen by Admin.")
        wallet.topup_credits_balance += Decimal(amount)
        wallet.save(update_fields=["topup_credits_balance", "updated_at"])
        return WalletLedgerEntry.objects.create(
            wallet=wallet,
            bucket=WalletBucket.TOPUP_CREDITS,
            entry_type="CREDIT",
            amount=amount,
            balance_after=wallet.topup_credits_balance,
            source_type="TOPUP",
            source_id=source_id,
            idempotency_key=idempotency_key,
            notes=notes or "Wallet top-up credited",
        )

    @staticmethod
    @transaction.atomic
    def debit_topup_credits(
        user,
        amount: Decimal,
        source_type: str,
        source_id: str,
        idempotency_key: str,
        gst_amount: Decimal = Decimal("0.00"),
        notes: str = "",
    ) -> WalletLedgerEntry:
        existing = WalletLedgerEntry.objects.filter(idempotency_key=idempotency_key).first()
        if existing:
            return existing
        wallet = WalletService.get_or_create_locked_wallet(user)
        if wallet.is_frozen:
            raise ValidationError("Wallet is frozen.")
        total_debit = Decimal(amount)
        if wallet.topup_credits_balance < total_debit:
            raise InsufficientWalletBalance(
                f"Insufficient wallet balance: available ₹{wallet.topup_credits_balance}, required ₹{total_debit}."
            )
        wallet.topup_credits_balance -= total_debit
        wallet.save(update_fields=["topup_credits_balance", "updated_at"])
        return WalletLedgerEntry.objects.create(
            wallet=wallet,
            bucket=WalletBucket.TOPUP_CREDITS,
            entry_type="DEBIT",
            amount=total_debit,
            gst_amount=gst_amount,
            balance_after=wallet.topup_credits_balance,
            source_type=source_type,
            source_id=source_id,
            idempotency_key=idempotency_key,
            notes=notes,
        )

    @staticmethod
    @transaction.atomic
    def credit_earned_commission(
        user,
        gross_amount: Decimal,
        tds_amount: Decimal,
        source_id: str,
        idempotency_key: str,
        notes: str = "",
    ) -> WalletLedgerEntry:
        existing = WalletLedgerEntry.objects.filter(idempotency_key=idempotency_key).first()
        if existing:
            return existing
        wallet = WalletService.get_or_create_locked_wallet(user)
        net = Decimal(gross_amount) - Decimal(tds_amount)
        wallet.earned_commissions_balance += net
        wallet.save(update_fields=["earned_commissions_balance", "updated_at"])
        return WalletLedgerEntry.objects.create(
            wallet=wallet,
            bucket=WalletBucket.EARNED_COMMISSIONS,
            entry_type="CREDIT",
            amount=net,
            tds_amount=tds_amount,
            balance_after=wallet.earned_commissions_balance,
            source_type="COMMISSION",
            source_id=source_id,
            idempotency_key=idempotency_key,
            notes=notes,
        )

