from decimal import Decimal
import uuid
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminRole
from apps.wallet.models import WalletService
from .models import CommissionEntry, CommissionRule


class CommissionEntrySerializer(serializers.ModelSerializer):
    property_id = serializers.IntegerField(source="property.id", read_only=True)
    beneficiary_username = serializers.CharField(source="beneficiary_user.username", read_only=True, default="")

    class Meta:
        model = CommissionEntry
        fields = [
            "id",
            "property_id",
            "beneficiary_type",
            "beneficiary_username",
            "transaction_value_inr",
            "calculated_amount_inr",
            "tds_amount_inr",
            "payer_party",
            "status",
            "created_at",
        ]


class CommissionRuleListView(generics.ListAPIView):
    queryset = CommissionRule.objects.filter(is_active=True)
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def list(self, request, *args, **kwargs):
        return Response(list(self.get_queryset().values()))


class CommissionEntryListView(generics.ListAPIView):
    serializer_class = CommissionEntrySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if self.request.user.has_role("ADMIN"):
            return CommissionEntry.objects.select_related("beneficiary_user", "property").all()
        return CommissionEntry.objects.filter(beneficiary_user=self.request.user)


class AdminApproveCommissionView(APIView):
    """Approves an Agent/Broker commission and credits their Earned Commissions wallet bucket."""

    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        entry = generics.get_object_or_404(CommissionEntry, pk=pk)
        if entry.status == "SETTLED":
            return Response(CommissionEntrySerializer(entry).data)
        entry.status = "SETTLED"
        entry.save(update_fields=["status"])
        if entry.beneficiary_type == "AGENT_BROKER" and entry.beneficiary_user:
            WalletService.credit_earned_commission(
                user=entry.beneficiary_user,
                gross_amount=entry.calculated_amount_inr,
                tds_amount=entry.tds_amount_inr,
                source_id=f"COM-{entry.id}",
                idempotency_key=f"com-settle:{entry.id}",
                notes=f"Approved Agent Commission on Property #{entry.property_id}",
            )
        return Response(CommissionEntrySerializer(entry).data)

