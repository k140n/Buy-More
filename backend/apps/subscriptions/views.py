from datetime import timedelta
from decimal import Decimal
import uuid
from django.db import transaction
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import RoleCode
from apps.wallet.models import InsufficientWalletBalance, WalletService
from .models import PERIOD_DAYS, ProrationRecord, SubscriptionPlan, UserSubscription


class SubscriptionPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubscriptionPlan
        fields = [
            "id",
            "name",
            "target_role",
            "billing_period",
            "price_inr",
            "max_listings",
            "max_projects",
            "max_team_members",
            "featured_slots",
            "crm_access",
            "analytics_access",
            "ads_access",
        ]


class SubscriptionPlanListView(generics.ListAPIView):
    """Returns active subscription plans scoped strictly to the user's active role."""

    serializer_class = SubscriptionPlanSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = SubscriptionPlan.objects.filter(is_active=True).order_by("price_inr")
        user = self.request.user
        role_param = self.request.query_params.get("role")

        if user.is_authenticated:
            if user.active_role == RoleCode.BUYER:
                return SubscriptionPlan.objects.none()
            if user.active_role in (RoleCode.OWNER, RoleCode.AGENT_BROKER, RoleCode.BUILDER):
                return qs.filter(target_role=user.active_role)
            # Admin can view all plans or filter via ?role=
            return qs.filter(target_role=role_param) if role_param else qs

        return qs.filter(target_role=role_param) if role_param else qs


class CurrentSubscriptionView(APIView):
    """Returns the authenticated user's currently active subscription, if any."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        sub = (
            UserSubscription.objects.filter(user=request.user, status="ACTIVE")
            .select_related("plan")
            .order_by("-started_at")
            .first()
        )
        if not sub:
            return Response({"active_subscription": None})
        return Response({
            "active_subscription": {
                "id": sub.id,
                "status": sub.status,
                "started_at": sub.started_at,
                "expires_at": sub.expires_at,
                "plan": SubscriptionPlanSerializer(sub.plan).data,
            }
        })


class SubscribeViaWalletView(APIView):
    """Upgrades or activates a subscription via Wallet with automatic proration credit."""

    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        plan = generics.get_object_or_404(SubscriptionPlan, pk=request.data.get("plan_id"), is_active=True)

        if request.user.active_role == RoleCode.BUYER:
            return Response(
                {"detail": "Buyer / Tenant accounts do not require paid subscription plans."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if request.user.active_role != RoleCode.ADMIN and not request.user.is_superuser:
            if plan.target_role != request.user.active_role:
                return Response(
                    {"detail": f"Plan is for {plan.target_role}, not your active role ({request.user.active_role})."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        current_sub = UserSubscription.objects.filter(user=request.user, status="ACTIVE").select_related("plan").first()
        credit = UserSubscription.compute_prorated_credit(current_sub) if current_sub else Decimal("0.00")
        net_charge = max(Decimal("0.00"), (plan.price_inr - credit).quantize(Decimal("0.01")))

        if net_charge > Decimal("0.00"):
            gst = (net_charge * Decimal("0.18")).quantize(Decimal("0.01"))
            idem = request.data.get("idempotency_key") or f"sub-{request.user.id}-{plan.id}-{uuid.uuid4().hex[:8]}"
            try:
                WalletService.debit_topup_credits(
                    user=request.user,
                    amount=net_charge + gst,
                    source_type="SUBSCRIPTION",
                    source_id=f"PLAN-{plan.id}",
                    idempotency_key=idem,
                    gst_amount=gst,
                    notes=f"{plan.name} ({plan.billing_period}) after ₹{credit} proration credit",
                )
            except InsufficientWalletBalance as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_402_PAYMENT_REQUIRED)

        if current_sub:
            ProrationRecord.objects.create(
                user=request.user,
                from_plan=current_sub.plan,
                to_plan=plan,
                credit_applied_inr=credit,
                net_charged_inr=net_charge,
            )
            current_sub.status = "EXPIRED"
            current_sub.save(update_fields=["status"])

        now = timezone.now()
        days = PERIOD_DAYS.get(plan.billing_period, 30)
        new_sub = UserSubscription.objects.create(
            user=request.user,
            plan=plan,
            status="ACTIVE",
            started_at=now,
            expires_at=now + timedelta(days=days),
        )
        return Response({
            "subscription_id": new_sub.id,
            "plan": SubscriptionPlanSerializer(plan).data,
            "proration_credit_applied_inr": str(credit),
            "net_charged_inr": str(net_charge),
            "expires_at": new_sub.expires_at,
        }, status=status.HTTP_201_CREATED)
