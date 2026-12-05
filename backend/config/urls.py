from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.db.models import Sum
from django.urls import path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.accounts.permissions import IsAdminRole
from apps.accounts.views import (
    AuditLogListView,
    ChangePasswordView,
    MeView,
    PublicBuilderProfileView,
    RegisterView,
    SubordinateTeamView,
)
from apps.ads.models import AdCampaign
from apps.ads.views import ActivePublicAdsView, AdPackageListView, AdminApproveAdView, CreateAdCampaignView
from apps.commissions.models import CommissionEntry
from apps.commissions.views import AdminApproveCommissionView, CommissionEntryListView, CommissionRuleListView
from apps.enquiries.views import (
    AdminEnquiryRuleListCreateView,
    EnquiryListCreateView,
    EnquiryUnlockView,
    SiteVisitListCreateView,
)
from apps.locations.views import (
    DistrictListView,
    ForwardGeocodeView,
    LocalitySearchView,
    PincodeLookupView,
    ResolveLocalityView,
    ReverseGeocodeView,
    TalukListView,
)
from apps.properties.models import ListingStatus, Property
from apps.properties.views import (
    AdminPropertyDecisionView,
    BuilderBuildingCreateView,
    BuilderBuildingDetailView,
    BuilderFloorCreateView,
    BuilderFloorDetailView,
    BuilderInventoryView,
    BuilderProjectCreateView,
    BuilderProjectDetailView,
    BuilderUnitCreateView,
    BuilderUnitUpdateView,
    PropertyDetailView,
    PropertyDocumentUploadView,
    PropertyEditView,
    PropertyImageDeleteView,
    PropertyImageUploadView,
    PropertyMarkClosedView,
    PropertyResubmitView,
    PublicPropertyListCreateView,
)
from apps.subscriptions.views import CurrentSubscriptionView, SubscribeViaWalletView, SubscriptionPlanListView
from apps.wallet.models import WalletLedgerEntry
from apps.wallet.views import AdminAllWalletsView, WalletSummaryView, WalletTopUpView, WalletWithdrawRequestView


class HealthView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"status": "ok", "service": "keranivas-api-v1", "roles_v1": 5})


class AdminFinanceOverviewView(APIView):
    """Returns Platform Revenue strictly separated from Agent/Broker Pass-Through Payables."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        sub_total = (
            WalletLedgerEntry.objects.filter(source_type="SUBSCRIPTION", entry_type="DEBIT").aggregate(s=Sum("amount"))["s"]
            or 0
        )
        enq_total = (
            WalletLedgerEntry.objects.filter(source_type="ENQUIRY_UNLOCK", entry_type="DEBIT").aggregate(s=Sum("amount"))["s"]
            or 0
        )
        ad_total = (
            WalletLedgerEntry.objects.filter(source_type="AD_CAMPAIGN", entry_type="DEBIT").aggregate(s=Sum("amount"))["s"]
            or 0
        )
        plat_comm = (
            CommissionEntry.objects.filter(beneficiary_type="PLATFORM", status__in=["APPROVED", "SETTLED"]).aggregate(
                s=Sum("calculated_amount_inr")
            )["s"]
            or 0
        )
        agent_payable = (
            CommissionEntry.objects.filter(
                beneficiary_type="AGENT_BROKER", status__in=["PENDING_VERIFICATION", "APPROVED"]
            ).aggregate(s=Sum("calculated_amount_inr"))["s"]
            or 0
        )
        pending_props = Property.objects.filter(
            status__in=[ListingStatus.PENDING_APPROVAL, ListingStatus.UNDER_REVIEW, ListingStatus.INFORMATION_REQUIRED]
        ).count()
        pending_ads = AdCampaign.objects.filter(status="PENDING_APPROVAL").count()

        return Response({
            "platform_revenue": {
                "subscriptions_inr": str(sub_total),
                "enquiry_unlocks_inr": str(enq_total),
                "advertising_inr": str(ad_total),
                "platform_commissions_inr": str(plat_comm),
            },
            "pass_through_liabilities": {
                "agent_broker_payable_inr": str(agent_payable),
            },
            "queues": {
                "pending_property_approvals": pending_props,
                "pending_ad_approvals": pending_ads,
            },
        })


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", HealthView.as_view(), name="health"),
    # OpenAPI / Swagger
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    # Auth & Multi-Role Accounts
    path("api/v1/auth/register/", RegisterView.as_view(), name="register"),
    path("api/v1/auth/token/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/v1/auth/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/v1/auth/me/", MeView.as_view(), name="me"),
    path("api/v1/auth/change-password/", ChangePasswordView.as_view(), name="change_password"),
    path("api/v1/team/", SubordinateTeamView.as_view(), name="subordinate_team"),
    path("api/v1/builders/<int:pk>/", PublicBuilderProfileView.as_view(), name="public_builder_profile"),
    path("api/v1/admin/audit-logs/", AuditLogListView.as_view(), name="audit_logs"),
    # Kerala Location Hierarchy & Auto-Lookup APIs
    path("api/v1/locations/districts/", DistrictListView.as_view(), name="districts"),
    path("api/v1/locations/taluks/", TalukListView.as_view(), name="taluks"),
    path("api/v1/locations/localities/", LocalitySearchView.as_view(), name="localities"),
    path("api/v1/locations/reverse-geocode/", ReverseGeocodeView.as_view(), name="reverse_geocode"),
    path("api/v1/locations/geocode/", ForwardGeocodeView.as_view(), name="forward_geocode"),
    path("api/v1/locations/pincode-lookup/", PincodeLookupView.as_view(), name="pincode_lookup"),
    path("api/v1/locations/resolve-locality/", ResolveLocalityView.as_view(), name="resolve_locality"),
    # Properties & Builder Inventory
    path("api/v1/properties/", PublicPropertyListCreateView.as_view(), name="properties"),
    path("api/v1/properties/<int:pk>/", PropertyDetailView.as_view(), name="property_detail"),
    path("api/v1/properties/<int:pk>/edit/", PropertyEditView.as_view(), name="property_edit"),
    path("api/v1/properties/<int:pk>/images/", PropertyImageUploadView.as_view(), name="property_images"),
    path("api/v1/properties/<int:pk>/images/<int:img_id>/", PropertyImageDeleteView.as_view(), name="property_image_delete"),
    path("api/v1/properties/<int:pk>/mark-closed/", PropertyMarkClosedView.as_view(), name="property_mark_closed"),
    path("api/v1/properties/<int:pk>/documents/", PropertyDocumentUploadView.as_view(), name="property_documents"),
    path("api/v1/properties/<int:pk>/resubmit/", PropertyResubmitView.as_view(), name="property_resubmit"),
    path("api/v1/admin/properties/<int:pk>/decision/", AdminPropertyDecisionView.as_view(), name="property_decision"),
    path("api/v1/builder/inventory/", BuilderInventoryView.as_view(), name="builder_inventory"),
    path("api/v1/builder/projects/", BuilderProjectCreateView.as_view(), name="builder_project_create"),
    path("api/v1/builder/projects/<int:project_id>/", BuilderProjectDetailView.as_view(), name="builder_project_detail"),
    path("api/v1/builder/projects/<int:project_id>/buildings/", BuilderBuildingCreateView.as_view(), name="builder_building_create"),
    path("api/v1/builder/buildings/<int:building_id>/", BuilderBuildingDetailView.as_view(), name="builder_building_detail"),
    path("api/v1/builder/buildings/<int:building_id>/floors/", BuilderFloorCreateView.as_view(), name="builder_floor_create"),
    path("api/v1/builder/floors/<int:floor_id>/", BuilderFloorDetailView.as_view(), name="builder_floor_detail"),
    path("api/v1/builder/floors/<int:floor_id>/units/", BuilderUnitCreateView.as_view(), name="builder_unit_create"),
    path("api/v1/builder/units/<int:unit_id>/", BuilderUnitUpdateView.as_view(), name="builder_unit_update"),
    # Enquiries (Masked Preview + Pay-Per-Enquiry Wallet Unlock) & Site Visits
    path("api/v1/enquiries/", EnquiryListCreateView.as_view(), name="enquiries"),
    path("api/v1/enquiries/<int:pk>/unlock/", EnquiryUnlockView.as_view(), name="enquiry_unlock"),
    path("api/v1/admin/enquiry-rules/", AdminEnquiryRuleListCreateView.as_view(), name="enquiry_rules"),
    path("api/v1/site-visits/", SiteVisitListCreateView.as_view(), name="site_visits"),
    # Centralized Wallet & Double-Entry Ledger
    path("api/v1/wallet/", WalletSummaryView.as_view(), name="wallet_summary"),
    path("api/v1/wallet/topup/", WalletTopUpView.as_view(), name="wallet_topup"),
    path("api/v1/wallet/withdraw/", WalletWithdrawRequestView.as_view(), name="wallet_withdraw"),
    path("api/v1/admin/wallets/", AdminAllWalletsView.as_view(), name="admin_wallets"),
    path("api/v1/admin/finance-overview/", AdminFinanceOverviewView.as_view(), name="admin_finance_overview"),
    # Subscriptions, Commissions & Ads
    path("api/v1/subscriptions/plans/", SubscriptionPlanListView.as_view(), name="subscription_plans"),
    path("api/v1/subscriptions/current/", CurrentSubscriptionView.as_view(), name="current_subscription"),
    path("api/v1/subscriptions/subscribe/", SubscribeViaWalletView.as_view(), name="subscribe"),
    path("api/v1/commissions/rules/", CommissionRuleListView.as_view(), name="commission_rules"),
    path("api/v1/commissions/entries/", CommissionEntryListView.as_view(), name="commission_entries"),
    path("api/v1/admin/commissions/<int:pk>/approve/", AdminApproveCommissionView.as_view(), name="commission_approve"),
    path("api/v1/ads/active/", ActivePublicAdsView.as_view(), name="active_ads"),
    path("api/v1/ads/packages/", AdPackageListView.as_view(), name="ad_packages"),
    path("api/v1/ads/campaigns/", CreateAdCampaignView.as_view(), name="create_ad_campaign"),
    path("api/v1/admin/ads/<int:pk>/decision/", AdminApproveAdView.as_view(), name="approve_ad"),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

