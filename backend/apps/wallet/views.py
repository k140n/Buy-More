from decimal import Decimal
import uuid
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminRole
from .models import Wallet, WalletLedgerEntry, WalletService, WalletWithdrawal


class WalletLedgerSerializer(serializers.ModelSerializer):
    class Meta:
        model = WalletLedgerEntry
        fields = [
            "reference_no",
            "bucket",
            "entry_type",
            "amount",
            "gst_amount",
            "tds_amount",
            "balance_after",
            "source_type",
            "source_id",
            "notes",
            "created_at",
        ]


class WalletSummaryView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        wallet, _ = Wallet.objects.get_or_create(user=request.user)
        entries = wallet.ledger_entries.all()[:25]
        return Response({
            "topup_credits_balance": str(wallet.topup_credits_balance),
            "earned_commissions_balance": str(wallet.earned_commissions_balance),
            "reserved_hold_balance": str(wallet.reserved_hold_balance),
            "is_frozen": wallet.is_frozen,
            "low_balance_threshold": str(wallet.low_balance_threshold),
            "ledger_entries": WalletLedgerSerializer(entries, many=True).data,
        })


class WalletTopUpView(APIView):
    """Simulates gateway verification & credits Top-Up Service Credits idempotently."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        raw_amount = request.data.get("amount")
        try:
            amount = Decimal(str(raw_amount))
        except Exception:
            return Response({"detail": "Invalid amount."}, status=status.HTTP_400_BAD_REQUEST)
        if amount <= Decimal("0.00"):
            return Response({"detail": "Amount must be positive."}, status=status.HTTP_400_BAD_REQUEST)

        idem = request.data.get("idempotency_key") or f"topup-{request.user.id}-{uuid.uuid4().hex[:10]}"
        entry = WalletService.credit_topup(
            user=request.user,
            amount=amount,
            idempotency_key=idem,
            source_id=f"PAY-{uuid.uuid4().hex[:8].upper()}",
            notes=request.data.get("notes", "Razorpay wallet top-up"),
        )
        return Response(WalletLedgerSerializer(entry).data, status=status.HTTP_201_CREATED)


class WalletWithdrawRequestView(APIView):
    """Requests bank withdrawal strictly from Earned Commissions (never unused top-up credits)."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        wallet, _ = Wallet.objects.get_or_create(user=request.user)
        gross = Decimal(str(request.data.get("amount", "0")))
        if gross <= Decimal("0.00") or gross > wallet.earned_commissions_balance:
            return Response(
                {"detail": "Insufficient earned commission balance for withdrawal."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        tds = (gross * Decimal("0.05")).quantize(Decimal("0.01"))
        net = gross - tds
        wd = WalletWithdrawal.objects.create(
            wallet=wallet,
            gross_amount=gross,
            tds_amount=tds,
            net_payout_amount=net,
            bank_account_masked=request.data.get("bank_account_masked", "HDFC •••• 4812"),
            ifsc_code=request.data.get("ifsc_code", "HDFC0000412"),
        )
        return Response({
            "id": wd.id,
            "gross_amount": str(wd.gross_amount),
            "tds_amount": str(wd.tds_amount),
            "net_payout_amount": str(wd.net_payout_amount),
            "status": wd.status,
        }, status=status.HTTP_201_CREATED)


class AdminAllWalletsView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        wallets = Wallet.objects.select_related("user").all()[:50]
        return Response([
            {
                "user": w.user.username,
                "active_role": w.user.active_role,
                "topup_credits_balance": str(w.topup_credits_balance),
                "earned_commissions_balance": str(w.earned_commissions_balance),
                "reserved_hold_balance": str(w.reserved_hold_balance),
                "is_frozen": w.is_frozen,
            }
            for w in wallets
        ])

