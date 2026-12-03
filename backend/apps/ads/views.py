from datetime import timedelta
import uuid
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminRole
from apps.wallet.models import InsufficientWalletBalance, WalletService
from .models import AdCampaign, AdPackage


class AdPackageSerializer(serializers.ModelSerializer):
    class Meta:
        model = AdPackage
        fields = ["id", "name", "placement", "duration_days", "price_inr"]


class AdCampaignSerializer(serializers.ModelSerializer):
    placement = serializers.CharField(source="package.placement", read_only=True)

    class Meta:
        model = AdCampaign
        fields = [
            "id",
            "package",
            "placement",
            "title",
            "subtitle",
            "target_url",
            "district_slug",
            "status",
            "is_sponsored",
            "impressions",
            "clicks",
            "starts_at",
            "ends_at",
        ]


class ActivePublicAdsView(generics.ListAPIView):
    """Returns only Admin-Approved active ads with mandatory is_sponsored=True disclosure."""

    serializer_class = AdCampaignSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    def get_queryset(self):
        now = timezone.now()
        qs = AdCampaign.objects.select_related("package").filter(
            status="ACTIVE", starts_at__lte=now, ends_at__gte=now
        )
        placement = self.request.query_params.get("placement")
        return qs.filter(package__placement=placement) if placement else qs


class AdPackageListView(generics.ListAPIView):
    queryset = AdPackage.objects.filter(is_active=True)
    serializer_class = AdPackageSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None


class CreateAdCampaignView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        pkg = generics.get_object_or_404(AdPackage, pk=request.data.get("package_id"), is_active=True)
        try:
            WalletService.debit_topup_credits(
                user=request.user,
                amount=pkg.price_inr,
                source_type="AD_CAMPAIGN",
                source_id=f"ADPKG-{pkg.id}",
                idempotency_key=f"ad-{request.user.id}-{uuid.uuid4().hex[:8]}",
                notes=f"Ad Campaign: {request.data.get('title', pkg.name)}",
            )
        except InsufficientWalletBalance as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_402_PAYMENT_REQUIRED)

        now = timezone.now()
        camp = AdCampaign.objects.create(
            advertiser=request.user,
            package=pkg,
            title=request.data["title"],
            subtitle=request.data.get("subtitle", ""),
            target_url=request.data.get("target_url", ""),
            district_slug=request.data.get("district_slug", ""),
            status="PENDING_APPROVAL",
            starts_at=now,
            ends_at=now + timedelta(days=pkg.duration_days),
        )
        return Response(AdCampaignSerializer(camp).data, status=status.HTTP_201_CREATED)


class AdminApproveAdView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        camp = generics.get_object_or_404(AdCampaign, pk=pk)
        camp.status = request.data.get("status", "ACTIVE")
        camp.save(update_fields=["status"])
        return Response(AdCampaignSerializer(camp).data)

