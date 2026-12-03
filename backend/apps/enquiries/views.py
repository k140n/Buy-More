from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import AuditLog
from apps.accounts.permissions import IsAdminRole
from apps.properties.models import Property
from apps.wallet.models import InsufficientWalletBalance
from .models import Enquiry, EnquiryUnlock, EnquiryUnlockRule, EnquiryUnlockService, SiteVisit


class EnquiryUnlockRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = EnquiryUnlockRule
        fields = ["id", "property_category", "transaction_type", "target_role", "fee_inr", "paid_plan_discount_pct", "priority", "is_active"]


class EnquirySerializer(serializers.ModelSerializer):
    property_title = serializers.SerializerMethodField()
    district_name = serializers.CharField(source="property.district.name_en", read_only=True)
    is_unlocked = serializers.SerializerMethodField()
    unlock_fee_inr = serializers.SerializerMethodField()
    buyer_display_name = serializers.SerializerMethodField()
    buyer_display_phone = serializers.SerializerMethodField()
    buyer_display_email = serializers.SerializerMethodField()

    class Meta:
        model = Enquiry
        fields = [
            "id",
            "property",
            "property_title",
            "district_name",
            "budget_inr",
            "message",
            "otp_verified",
            "status",
            "is_unlocked",
            "unlock_fee_inr",
            "buyer_display_name",
            "buyer_display_phone",
            "buyer_display_email",
            "assigned_to_agent",
            "created_at",
        ]

    def _check_unlocked(self, obj: Enquiry) -> bool:
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return False
        user = request.user
        if user.has_role("ADMIN") or obj.buyer_id == user.id:
            return True
        scope_key = EnquiryUnlockService.scope_key_for_user(user)
        return EnquiryUnlock.objects.filter(enquiry=obj, scope_key=scope_key).exists()

    def get_property_title(self, obj):
        loc = obj.property.localized_contents.filter(language="en").first()
        return loc.title if loc else f"Property #{obj.property_id}"

    def get_is_unlocked(self, obj):
        return self._check_unlocked(obj)

    def get_unlock_fee_inr(self, obj):
        request = self.context.get("request")
        if not request or not request.user.is_authenticated:
            return "150.00"
        return str(EnquiryUnlockService.quote_unlock_fee(request.user, obj))

    def get_buyer_display_name(self, obj):
        return obj.buyer_name if self._check_unlocked(obj) else Enquiry.mask_name(obj.buyer_name)

    def get_buyer_display_phone(self, obj):
        return obj.buyer_phone if self._check_unlocked(obj) else Enquiry.mask_phone(obj.buyer_phone)

    def get_buyer_display_email(self, obj):
        return obj.buyer_email if self._check_unlocked(obj) else "Locked — unlock to view"


class EnquiryListCreateView(generics.ListCreateAPIView):
    serializer_class = EnquirySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        qs = Enquiry.objects.select_related("property__district").prefetch_related("property__localized_contents")
        if self.request.query_params.get("box") == "sent":
            return qs.filter(buyer=user)
        if user.has_role("ADMIN"):
            return qs
        if user.active_role == "BUYER":
            return qs.filter(buyer=user)
        if user.organization_id:
            return qs.filter(lister_org_id=user.organization_id)
        return qs.filter(lister=user)

    def create(self, request, *args, **kwargs):
        prop = generics.get_object_or_404(Property, pk=request.data.get("property"))
        if prop.owner_id == request.user.id:
            return Response(
                {"detail": "You cannot submit an enquiry on your own listing."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        enq = Enquiry.objects.create(
            property=prop,
            buyer=request.user,
            lister=prop.owner,
            lister_org=prop.organization,
            buyer_name=request.data.get("buyer_name") or request.user.first_name or request.user.username,
            buyer_phone=request.data.get("buyer_phone") or request.user.phone or "+91 9847000000",
            buyer_email=request.data.get("buyer_email") or request.user.email,
            budget_inr=request.data.get("budget_inr") or prop.price_inr,
            message=request.data.get("message", "Interested in scheduling a site visit."),
            otp_verified=True,
        )
        return Response(EnquirySerializer(enq, context={"request": request}).data, status=status.HTTP_201_CREATED)


class EnquiryUnlockView(APIView):
    """Deducts Admin-configured fee from Wallet and permanently unlocks buyer contact."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        enq = generics.get_object_or_404(Enquiry, pk=pk)
        try:
            unlock, already_unlocked = EnquiryUnlockService.unlock_enquiry(request.user, enq)
        except InsufficientWalletBalance as exc:
            return Response({"detail": str(exc), "code": "INSUFFICIENT_WALLET"}, status=status.HTTP_402_PAYMENT_REQUIRED)

        if not already_unlocked:
            AuditLog.objects.create(
                actor=request.user,
                action="ENQUIRY_UNLOCKED",
                target_type="Enquiry",
                target_id=str(enq.id),
                details={"fee_paid_inr": str(unlock.fee_paid_inr), "scope_key": unlock.scope_key},
            )
        return Response({
            "already_unlocked": already_unlocked,
            "fee_paid_inr": str(unlock.fee_paid_inr),
            "enquiry": EnquirySerializer(enq, context={"request": request}).data,
        })


class AdminEnquiryRuleListCreateView(generics.ListCreateAPIView):
    queryset = EnquiryUnlockRule.objects.all()
    serializer_class = EnquiryUnlockRuleSerializer
    permission_classes = [IsAdminRole]
    pagination_class = None


class SiteVisitSerializer(serializers.ModelSerializer):
    property_title = serializers.SerializerMethodField()

    class Meta:
        model = SiteVisit
        fields = ["id", "enquiry", "property", "property_title", "scheduled_at", "status", "notes", "created_at"]

    def get_property_title(self, obj):
        loc = obj.property.localized_contents.filter(language="en").first()
        return loc.title if loc else f"Property #{obj.property_id}"


class SiteVisitListCreateView(generics.ListCreateAPIView):
    serializer_class = SiteVisitSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.has_role("ADMIN"):
            return SiteVisit.objects.all()
        if user.active_role == "BUYER":
            return SiteVisit.objects.filter(buyer=user)
        return SiteVisit.objects.filter(property__owner=user)

    def perform_create(self, serializer):
        serializer.save(buyer=self.request.user)

