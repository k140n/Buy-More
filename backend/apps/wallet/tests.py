from decimal import Decimal
from django.contrib.gis.geos import Point
from django.core.files.uploadedfile import SimpleUploadedFile
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import Organization, RoleCode, User, UserRole
from apps.enquiries.models import Enquiry, EnquiryUnlockRule
from apps.locations.models import District
from apps.properties.models import ListingStatus, LocalizedPropertyContent, Property, PropertyCategory
from apps.subscriptions.models import BillingPeriod, SubscriptionPlan
from apps.wallet.models import Wallet, WalletService


class MarketplaceCoreFlowTests(APITestCase):
    def setUp(self):
        self.district = District.objects.create(
            name_en="Ernakulam", name_ml="എറണാകുളം", slug="ernakulam", center=Point(76.2673, 9.9312, srid=4326)
        )
        self.org = Organization.objects.create(name="Kochi Brokers", org_type="BROKERAGE", is_verified=True)
        self.admin = User.objects.create_user("admin1", "a@k.in", "pass1234", active_role=RoleCode.ADMIN, is_superuser=True)
        UserRole.objects.create(user=self.admin, role=RoleCode.ADMIN)

        self.broker = User.objects.create_user(
            "broker1", "b@k.in", "pass1234", active_role=RoleCode.AGENT_BROKER, organization=self.org
        )
        UserRole.objects.create(user=self.broker, role=RoleCode.AGENT_BROKER)

        self.sub_agent = User.objects.create_user(
            "sub1", "s@k.in", "pass1234", active_role=RoleCode.AGENT_BROKER, organization=self.org, is_subordinate_agent=True
        )
        UserRole.objects.create(user=self.sub_agent, role=RoleCode.AGENT_BROKER)

        self.buyer = User.objects.create_user("buyer1", "u@k.in", "pass1234", active_role=RoleCode.BUYER)
        UserRole.objects.create(user=self.buyer, role=RoleCode.BUYER)

        self.prop = Property.objects.create(
            owner=self.broker,
            organization=self.org,
            category=PropertyCategory.RESIDENTIAL,
            status=ListingStatus.PENDING_APPROVAL,
            district=self.district,
            price_inr=Decimal("10000000.00"),
            ownership_declared=True,
        )
        LocalizedPropertyContent.objects.create(
            property=self.prop, language="en", title="Kakkanad Villa", description="Verified test listing"
        )
        EnquiryUnlockRule.objects.create(
            property_category=PropertyCategory.RESIDENTIAL, fee_inr=Decimal("150.00"), priority=10
        )

    def test_mandatory_admin_approval_and_public_visibility(self):
        # Pending property is NOT visible publicly in list or detail
        res = self.client.get(reverse("properties"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["count"], 0)
        detail_anon = self.client.get(reverse("property_detail", kwargs={"pk": self.prop.id}))
        self.assertEqual(detail_anon.status_code, status.HTTP_404_NOT_FOUND)

        # Admin can preview unpublished property
        self.client.force_authenticate(user=self.admin)
        detail_admin = self.client.get(reverse("property_detail", kwargs={"pk": self.prop.id}))
        self.assertEqual(detail_admin.status_code, status.HTTP_200_OK)

        # Admin approves property
        dec = self.client.post(
            reverse("property_decision", kwargs={"pk": self.prop.id}),
            {"decision": ListingStatus.PUBLISHED, "reason": "Docs verified"},
            format="json",
        )
        self.assertEqual(dec.status_code, status.HTTP_200_OK)

        # Now publicly visible
        self.client.force_authenticate(user=None)
        res2 = self.client.get(reverse("properties"))
        self.assertEqual(res2.data["count"], 1)

    def test_wallet_topup_idempotency_and_enquiry_unlock(self):
        # Credit wallet idempotently twice with same key -> balance must be ₹500, not ₹1000
        WalletService.credit_topup(self.broker, Decimal("500.00"), "idem-topup-1", "PAY-1")
        WalletService.credit_topup(self.broker, Decimal("500.00"), "idem-topup-1", "PAY-1")
        wallet = Wallet.objects.get(user=self.broker)
        self.assertEqual(wallet.topup_credits_balance, Decimal("500.00"))

        enq = Enquiry.objects.create(
            property=self.prop,
            buyer=self.buyer,
            lister=self.broker,
            lister_org=self.org,
            buyer_name="Sreejith Kumar",
            buyer_phone="+919847111210",
            buyer_email="sreejith@example.in",
            message="Interested",
        )

        # 1. Masked preview before unlock
        self.client.force_authenticate(user=self.broker)
        list_res = self.client.get(reverse("enquiries"))
        item = list_res.data["results"][0]
        self.assertFalse(item["is_unlocked"])
        self.assertNotIn("9847111210", item["buyer_display_phone"])
        self.assertEqual(item["unlock_fee_inr"], "150.00")

        # 2. Unlock deducts ₹150 once
        unlock_res = self.client.post(reverse("enquiry_unlock", kwargs={"pk": enq.id}))
        self.assertEqual(unlock_res.status_code, status.HTTP_200_OK)
        self.assertFalse(unlock_res.data["already_unlocked"])
        self.assertTrue(unlock_res.data["enquiry"]["is_unlocked"])
        self.assertEqual(unlock_res.data["enquiry"]["buyer_display_phone"], "+919847111210")

        wallet.refresh_from_db()
        self.assertEqual(wallet.topup_credits_balance, Decimal("350.00"))

        # 3. Subordinate agent in same org sees it unlocked and pays ₹0 if unlocked again
        self.client.force_authenticate(user=self.sub_agent)
        sub_res = self.client.post(reverse("enquiry_unlock", kwargs={"pk": enq.id}))
        self.assertEqual(sub_res.status_code, status.HTTP_200_OK)
        self.assertTrue(sub_res.data["already_unlocked"])
        wallet.refresh_from_db()
        self.assertEqual(wallet.topup_credits_balance, Decimal("350.00"))

    def test_role_filtered_subscription_plans_and_guard(self):
        owner = User.objects.create_user("owner1", "o@k.in", "pass1234", active_role=RoleCode.OWNER)
        UserRole.objects.create(user=owner, role=RoleCode.OWNER)

        owner_plan = SubscriptionPlan.objects.create(
            name="Owner Free", target_role=RoleCode.OWNER, billing_period=BillingPeriod.FREE, price_inr=Decimal("0")
        )
        broker_plan = SubscriptionPlan.objects.create(
            name="Broker Monthly", target_role=RoleCode.AGENT_BROKER, billing_period=BillingPeriod.MONTHLY, price_inr=Decimal("1499")
        )

        # Buyer sees 0 plans and gets 403 if trying to subscribe
        self.client.force_authenticate(user=self.buyer)
        buyer_plans = self.client.get(reverse("subscription_plans"))
        self.assertEqual(len(buyer_plans.data), 0)
        buyer_sub = self.client.post(reverse("subscribe"), {"plan_id": owner_plan.id}, format="json")
        self.assertEqual(buyer_sub.status_code, status.HTTP_403_FORBIDDEN)

        # Owner sees only OWNER plans and gets 403 if trying to buy AGENT_BROKER plan
        self.client.force_authenticate(user=owner)
        owner_plans = self.client.get(reverse("subscription_plans"))
        self.assertEqual([p["target_role"] for p in owner_plans.data], [RoleCode.OWNER])
        cross_sub = self.client.post(reverse("subscribe"), {"plan_id": broker_plan.id}, format="json")
        self.assertEqual(cross_sub.status_code, status.HTTP_403_FORBIDDEN)

        # Admin sees all plans
        self.client.force_authenticate(user=self.admin)
        admin_plans = self.client.get(reverse("subscription_plans"))
        self.assertEqual(len(admin_plans.data), 2)

    def test_property_info_required_resubmit_and_reapproval(self):
        # 1. Admin requests more info with custom reason
        self.client.force_authenticate(user=self.admin)
        req_info = self.client.post(
            reverse("property_decision", kwargs={"pk": self.prop.id}),
            {"decision": ListingStatus.INFORMATION_REQUIRED, "reason": "Upload latest EC & K-RERA cert"},
            format="json",
        )
        self.assertEqual(req_info.status_code, status.HTTP_200_OK)
        self.assertEqual(req_info.data["status"], ListingStatus.INFORMATION_REQUIRED)

        # 2. Lister uploads verification doc and resubmits
        self.client.force_authenticate(user=self.broker)
        doc_file = SimpleUploadedFile("ec_certificate.pdf", b"%PDF-1.4 demo", content_type="application/pdf")
        up = self.client.post(
            reverse("property_documents", kwargs={"pk": self.prop.id}),
            {"doc_type": "ENCUMBRANCE_CERT", "file": doc_file, "notes": "Latest 2026 EC"},
            format="multipart",
        )
        self.assertEqual(up.status_code, status.HTTP_201_CREATED)

        resub = self.client.post(
            reverse("property_resubmit", kwargs={"pk": self.prop.id}),
            {
                "k_rera_number": "K-RERA/PRJ/ERN/999/2026",
                "resubmit_note": "Uploaded EC and added K-RERA number",
            },
            format="json",
        )
        self.assertEqual(resub.status_code, status.HTTP_200_OK)
        self.assertEqual(resub.data["status"], ListingStatus.PENDING_APPROVAL)
        self.assertEqual(len(resub.data["documents"]), 1)
        self.assertGreaterEqual(len(resub.data["approval_history"]), 2)

        # 3. Admin approves -> becomes PUBLISHED
        self.client.force_authenticate(user=self.admin)
        pub = self.client.post(
            reverse("property_decision", kwargs={"pk": self.prop.id}),
            {"decision": ListingStatus.PUBLISHED, "reason": "Verified EC and K-RERA"},
            format="json",
        )
        self.assertEqual(pub.status_code, status.HTTP_200_OK)
        self.assertEqual(pub.data["status"], ListingStatus.PUBLISHED)

    def test_listing_minor_vs_material_edit_and_mark_sold(self):
        # Publish property first
        self.prop.status = ListingStatus.PUBLISHED
        self.prop.save()
        self.client.force_authenticate(user=self.broker)

        # Minor edit (amenities + furnishing) keeps listing PUBLISHED
        minor_res = self.client.patch(
            reverse("property_edit", kwargs={"pk": self.prop.id}),
            {"furnishing": "Fully Furnished", "amenities": ["Solar Power Backup", "CCTV"]},
            format="json",
        )
        self.assertEqual(minor_res.status_code, status.HTTP_200_OK)
        self.assertFalse(minor_res.data["requires_reapproval"])
        self.assertEqual(minor_res.data["property"]["status"], ListingStatus.PUBLISHED)

        # Material edit (price_inr) triggers PENDING_APPROVAL
        mat_res = self.client.patch(
            reverse("property_edit", kwargs={"pk": self.prop.id}),
            {"price_inr": "12500000.00"},
            format="json",
        )
        self.assertEqual(mat_res.status_code, status.HTTP_200_OK)
        self.assertTrue(mat_res.data["requires_reapproval"])
        self.assertIn("price_inr", mat_res.data["material_changed"])
        self.assertEqual(mat_res.data["property"]["status"], ListingStatus.PENDING_APPROVAL)

        # Mark SOLD removes from public search
        self.prop.status = ListingStatus.PUBLISHED
        self.prop.save()
        sold_res = self.client.post(
            reverse("property_mark_closed", kwargs={"pk": self.prop.id}),
            {"status": ListingStatus.SOLD},
            format="json",
        )
        self.assertEqual(sold_res.status_code, status.HTTP_200_OK)
        self.assertEqual(sold_res.data["status"], ListingStatus.SOLD)
        pub_list = self.client.get(reverse("properties"))
        self.assertEqual(pub_list.data["count"], 0)

