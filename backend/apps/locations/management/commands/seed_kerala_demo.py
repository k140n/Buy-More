from datetime import timedelta
from decimal import Decimal
from django.contrib.gis.geos import Point
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import Organization, RoleCode, User, UserRole
from apps.ads.models import AdCampaign, AdPackage, AdPlacement
from apps.commissions.models import CommissionEntry, CommissionRule
from apps.enquiries.models import Enquiry, EnquiryUnlockRule, SiteVisit
from apps.locations.models import District, LocalBody, Locality, Taluk
from apps.properties.models import (
    BuilderProject,
    Building,
    Floor,
    ListingStatus,
    LocalizedPropertyContent,
    ProjectUnit,
    Property,
    PropertyCategory,
    PropertyImage,
    TransactionType,
)
from apps.subscriptions.models import BillingPeriod, SubscriptionPlan, UserSubscription
from apps.wallet.models import WalletService


class Command(BaseCommand):
    help = "Seeds Kerala 14 districts, 5-role demo users, rich properties with images, and enquiry rules."

    def handle(self, *args, **options):
        # 1. Seed all 14 Kerala Districts
        districts_data = [
            ("Thiruvananthapuram", "തിരുവനന്തപുരം", "तिरुवनंतपुरम", "thiruvananthapuram", 76.9366, 8.5241),
            ("Kollam", "കൊല്ലം", "कोल्लम", "kollam", 76.6141, 8.8932),
            ("Pathanamthitta", "പത്തനംതിട്ട", "पत्तनमतिट्टा", "pathanamthitta", 76.7870, 9.2648),
            ("Alappuzha", "ആലപ്പുഴ", "अलाप्पुझा", "alappuzha", 76.3388, 9.4981),
            ("Kottayam", "കോട്ടയം", "कोट्टयम", "kottayam", 76.5222, 9.5916),
            ("Idukki", "ഇടുക്കി", "इडुक्की", "idukki", 76.9710, 9.8496),
            ("Ernakulam", "എറണാകുളം", "एर्नाकुलम", "ernakulam", 76.2673, 9.9312),
            ("Thrissur", "തൃശ്ശൂർ", "त्रिशूर", "thrissur", 76.2144, 10.5276),
            ("Palakkad", "പാലക്കാട്", "पलक्कड़", "palakkad", 76.6548, 10.7867),
            ("Malappuram", "മലപ്പുറം", "मलप्पुरम", "malappuram", 76.0740, 11.0510),
            ("Kozhikode", "കോഴിക്കോട്", "कोझिकोड", "kozhikode", 75.7804, 11.2588),
            ("Wayanad", "വയനാട്", "वायनाड", "wayanad", 76.1320, 11.6854),
            ("Kannur", "കണ്ണൂർ", "कन्नूर", "kannur", 75.3704, 11.8745),
            ("Kasaragod", "കാസർഗോഡ്", "कासरगोड", "kasaragod", 74.9869, 12.4996),
        ]
        dist_map = {}
        for en, ml, hi, slug, lng, lat in districts_data:
            d, _ = District.objects.get_or_create(
                slug=slug,
                defaults={"name_en": en, "name_ml": ml, "name_hi": hi, "center": Point(lng, lat, srid=4326)},
            )
            dist_map[slug] = d

        # All 78 Official Kerala Taluks across 14 Districts
        taluks_by_district = {
            "thiruvananthapuram": ["Thiruvananthapuram", "Chirayinkeezhu", "Nedumangad", "Neyyattinkara", "Kattakada", "Varkala"],
            "kollam": ["Kollam", "Karunagappally", "Kunnathur", "Kottarakkara", "Punalur", "Pathanapuram"],
            "pathanamthitta": ["Adoor", "Konni", "Kozhencherry", "Mallappally", "Ranni", "Thiruvalla"],
            "alappuzha": ["Ambalappuzha", "Chengannur", "Cherthala", "Karthikappally", "Kuttanad", "Mavelikkara"],
            "kottayam": ["Changanassery", "Kanjirappally", "Kottayam", "Meenachil", "Vaikom"],
            "idukki": ["Devikulam", "Idukki", "Peerumade", "Thodupuzha", "Udumbanchola"],
            "ernakulam": ["Aluva", "Kanayannur", "Kochi", "Kothamangalam", "Kunnathunad", "Muvattupuzha", "Paravur"],
            "thrissur": ["Chalakudy", "Chavakkad", "Kodungallur", "Kunnamkulam", "Mukundapuram", "Thalappilly", "Thrissur"],
            "palakkad": ["Alathur", "Chittur", "Mannarkkad", "Ottapalam", "Palakkad", "Pattambi", "Attappady"],
            "malappuram": ["Ernad", "Kondotty", "Nilambur", "Perinthalmanna", "Ponnani", "Tirur", "Tirurangadi"],
            "kozhikode": ["Koyilandy", "Kozhikode", "Thamarassery", "Vatakara"],
            "wayanad": ["Mananthavady", "Sulthan Bathery", "Vythiri"],
            "kannur": ["Iritty", "Kannur", "Payyanur", "Taliparamba", "Thalassery"],
            "kasaragod": ["Hosdurg", "Kasaragod", "Manjeshwaram", "Vellarikundu"],
        }
        for d_slug, t_names in taluks_by_district.items():
            for t_name in t_names:
                Taluk.objects.get_or_create(district=dist_map[d_slug], name_en=t_name)

        # Multi-district Taluks -> LocalBodies -> Localities
        def ensure_locality(d_slug, t_en, lb_en, lb_type, loc_en, loc_ml, loc_hi, aliases, pin, lng, lat):
            t, _ = Taluk.objects.get_or_create(district=dist_map[d_slug], name_en=t_en)
            lb, _ = LocalBody.objects.get_or_create(taluk=t, name_en=lb_en, defaults={"body_type": lb_type})
            loc, _ = Locality.objects.get_or_create(
                local_body=lb,
                name_en=loc_en,
                defaults={
                    "name_ml": loc_ml,
                    "name_hi": loc_hi,
                    "aliases": aliases,
                    "pincode": pin,
                    "coordinates": Point(lng, lat, srid=4326),
                },
            )
            return loc

        kakkanad = ensure_locality("ernakulam", "Kanayannur", "Thrikkakara Municipality", "MUNICIPALITY", "Kakkanad", "കാക്കനാട്", "कक्कनाड", "Kochi, Cochin, Infopark, കൊച്ചി", "682030", 76.3419, 10.0159)
        edappally = ensure_locality("ernakulam", "Kanayannur", "Kochi Corporation", "CORPORATION", "Edappally", "ഇടപ്പള്ളി", "एडप्पल्ली", "Kochi, Cochin, Lulu Mall", "682024", 76.3084, 10.0261)
        marine_drive = ensure_locality("ernakulam", "Kanayannur", "Kochi Corporation", "CORPORATION", "Marine Drive", "മറൈൻ ഡ്രൈവ്", "मरीन ड्राइव", "Ernakulam, Kochi", "682031", 76.2711, 9.9816)
        kowdiar = ensure_locality("thiruvananthapuram", "Thiruvananthapuram", "Thiruvananthapuram Corporation", "CORPORATION", "Kowdiar", "കവടിയാർ", "कवडियार", "Trivandrum, TVM", "695003", 76.9600, 8.5263)
        cyberpark = ensure_locality("kozhikode", "Kozhikode", "Kozhikode Corporation", "CORPORATION", "Cyberpark Road", "സൈബർപാർക്ക്", "साइबरपार्क", "Calicut, Kozhikode", "673016", 75.8342, 11.2480)
        poonkunnam = ensure_locality("thrissur", "Thrissur", "Thrissur Corporation", "CORPORATION", "Poonkunnam", "പൂങ്കുന്നം", "पूनकुन्नम", "Trichur, Thrissur", "680002", 76.2008, 10.5349)
        kalpetta = ensure_locality("wayanad", "Vythiri", "Kalpetta Municipality", "MUNICIPALITY", "Kalpetta", "കൽപ്പറ്റ", "कलपेट्टा", "Wayanad, Vythiri", "673121", 76.0825, 11.6085)
        kumarakom = ensure_locality("kottayam", "Kottayam", "Kumarakom Grama Panchayat", "GRAMA_PANCHAYAT", "Kumarakom", "കുമരകം", "कुमारकम", "Kottayam, Backwaters", "686563", 76.4300, 9.6175)
        munnar = ensure_locality("idukki", "Devikulam", "Munnar Grama Panchayat", "GRAMA_PANCHAYAT", "Munnar", "മൂന്നാർ", "मुन्नार", "Idukki, Devikulam", "685612", 77.0595, 10.0889)
        palakkad_town = ensure_locality("palakkad", "Palakkad", "Palakkad Municipality", "MUNICIPALITY", "Kalpathy", "കൽപ്പാത്തി", "कलपात्ती", "Palakkad, Palghat", "678003", 76.6413, 10.7867)
        thalassery = ensure_locality("kannur", "Thalassery", "Thalassery Municipality", "MUNICIPALITY", "Thalassery", "തലശ്ശേരി", "थलस्सेरी", "Kannur, Tellicherry", "670101", 75.4900, 11.7491)
        payyambalam = ensure_locality("kannur", "Kannur", "Kannur Corporation", "CORPORATION", "Payyambalam", "പയ്യാമ്പലം", "पय्याम्बलम", "Kannur Beach", "670001", 75.3574, 11.8745)
        kazhakootam = ensure_locality("thiruvananthapuram", "Thiruvananthapuram", "Thiruvananthapuram Corporation", "CORPORATION", "Kazhakootam", "കഴക്കൂട്ടം", "कझकूट्टम", "Technopark, Trivandrum", "695582", 76.8732, 8.5678)
        vyttila = ensure_locality("ernakulam", "Kanayannur", "Kochi Corporation", "CORPORATION", "Vyttila", "വൈറ്റില", "व्यत्तिला", "Kochi, Ernakulam, Hub", "682019", 76.3186, 9.9679)
        chinnakada = ensure_locality("kollam", "Kollam", "Kollam Corporation", "CORPORATION", "Chinnakada", "ചിന്നക്കട", "चिन्नकडा", "Kollam, Quilon", "691001", 76.5912, 8.8879)
        ensure_locality("pathanamthitta", "Thiruvalla", "Thiruvalla Municipality", "MUNICIPALITY", "Thiruvalla", "തിരുവല്ല", "तिरुवल्ला", "Pathanamthitta", "689101", 76.5750, 9.3834)
        ensure_locality("pathanamthitta", "Kozhencherry", "Pathanamthitta Municipality", "MUNICIPALITY", "Pathanamthitta Town", "പത്തനംതിട്ട", "पत्तनमतिट्टा", "Kozhencherry", "689645", 76.7870, 9.2648)
        ensure_locality("alappuzha", "Ambalappuzha", "Alappuzha Municipality", "MUNICIPALITY", "Alappuzha Town", "ആലപ്പുഴ", "अलाप्पुझा", "Alleppey", "688001", 76.3388, 9.4981)
        ensure_locality("malappuram", "Ernad", "Manjeri Municipality", "MUNICIPALITY", "Manjeri", "മഞ്ചേരി", "मंजेरी", "Malappuram", "676121", 76.1200, 11.1203)
        ensure_locality("kasaragod", "Kasaragod", "Kasaragod Municipality", "MUNICIPALITY", "Kasaragod Town", "കാസർഗോഡ്", "कासरगोड", "Kasaragod", "671121", 74.9869, 12.4996)

        # 2. Organizations & 5-Role Demo Users (password: demo1234)
        broker_org, _ = Organization.objects.update_or_create(
            name="Malabar Realty Partners",
            defaults={
                "org_type": "BROKERAGE",
                "k_rera_reg_no": "K-RERA/AG/0091",
                "tagline": "Trusted Property Advisors Across Malabar & Central Kerala",
                "bio": "K-RERA registered real estate advisory specializing in residential villas, commercial IT spaces, and verified land parcels across Kozhikode, Kochi, and Wayanad.",
                "established_year": 2014,
                "completed_projects_count": 32,
                "operating_districts": ["Kozhikode", "Ernakulam", "Wayanad", "Kannur"],
                "office_address": "Cyberpark Road, Kozhikode, Kerala - 673016",
                "public_phone": "+91 90000 00002",
                "public_email": "sales@malabarrealty.in",
                "is_verified": True,
            },
        )
        builder_org, _ = Organization.objects.update_or_create(
            name="Skyline Kochi Developers",
            defaults={
                "org_type": "BUILDER",
                "k_rera_reg_no": "K-RERA/BLD/0042",
                "banner_url": "/images/properties/skyline-project.jpg",
                "tagline": "Crafting Waterfront Sky Villas & Sustainable Urban Homes Across Kerala",
                "bio": "Founded in 2004, Skyline Kochi Developers has delivered 18 landmark residential and commercial developments across Ernakulam, Thiruvananthapuram, and Thrissur with 100% K-RERA compliance.",
                "established_year": 2004,
                "completed_projects_count": 18,
                "ongoing_projects_count": 4,
                "total_sqft_delivered": "2.4M sq.ft",
                "certifications": ["CREDAI Kerala Member", "IGBC Green Certified", "ISO 9001:2015"],
                "operating_districts": ["Ernakulam", "Thiruvananthapuram", "Thrissur", "Kottayam"],
                "office_address": "Marine Drive Tower, Shanmugham Road, Ernakulam, Kochi - 682031",
                "public_phone": "+91 484 235 0042",
                "public_email": "projects@skylinekochi.in",
                "website_url": "https://skylinekochi.example.in",
                "is_verified": True,
            },
        )

        def ensure_user(username, first_name, role, phone, org=None, is_sub=False, is_super=False, topup=Decimal("0")):
            u, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "first_name": first_name,
                    "email": f"{username}@keranivas.in",
                    "phone": phone,
                    "active_role": role,
                    "organization": org,
                    "is_subordinate_agent": is_sub,
                    "is_superuser": is_super,
                    "is_staff": is_super,
                    "is_kyc_verified": True,
                },
            )
            if created:
                u.set_password("demo1234")
                u.save()
                UserRole.objects.get_or_create(user=u, role=role)
                if topup > 0:
                    WalletService.credit_topup(u, topup, f"seed-topup-{username}", "SEED", "Initial demo wallet credits")
            return u

        admin_u = ensure_user("admin", "Platform Admin", RoleCode.ADMIN, "+919000000001", is_super=True)
        broker_u = ensure_user("broker", "Malabar Broker", RoleCode.AGENT_BROKER, "+919000000002", org=broker_org, topup=Decimal("10000.00"))
        ensure_user("subagent", "Arjun Menon", RoleCode.AGENT_BROKER, "+919000000006", org=broker_org, is_sub=True)
        builder_u = ensure_user("builder", "Skyline Builders", RoleCode.BUILDER, "+919000000003", org=builder_org, topup=Decimal("25000.00"))
        owner_u = ensure_user("owner", "Ramesh Nair", RoleCode.OWNER, "+919000000004", topup=Decimal("4200.00"))
        buyer_u = ensure_user("buyer", "Sreejith Kumar", RoleCode.BUYER, "+919847111210")
        UserRole.objects.filter(user=owner_u, role=RoleCode.BUYER).delete()

        # 3. Subscription Plans (4 Billing Periods per Lister Role)
        plan_specs = [
            ("Owner Free", RoleCode.OWNER, BillingPeriod.FREE, Decimal("0"), 1, 0, 1, 0, False, False, False),
            ("Owner Monthly", RoleCode.OWNER, BillingPeriod.MONTHLY, Decimal("799"), 3, 0, 1, 1, True, False, True),
            ("Owner Quarterly", RoleCode.OWNER, BillingPeriod.QUARTERLY, Decimal("1999"), 5, 0, 1, 2, True, False, True),
            ("Owner Annual", RoleCode.OWNER, BillingPeriod.ANNUAL, Decimal("6999"), 10, 0, 1, 4, True, True, True),
            ("Broker Free", RoleCode.AGENT_BROKER, BillingPeriod.FREE, Decimal("0"), 2, 0, 1, 0, False, False, False),
            ("Broker Monthly", RoleCode.AGENT_BROKER, BillingPeriod.MONTHLY, Decimal("1499"), 10, 0, 3, 2, True, True, True),
            ("Broker Quarterly", RoleCode.AGENT_BROKER, BillingPeriod.QUARTERLY, Decimal("3999"), 25, 0, 5, 4, True, True, True),
            ("Broker Annual", RoleCode.AGENT_BROKER, BillingPeriod.ANNUAL, Decimal("12999"), 50, 0, 10, 8, True, True, True),
            ("Builder Free", RoleCode.BUILDER, BillingPeriod.FREE, Decimal("0"), 2, 1, 2, 0, False, False, False),
            ("Builder Monthly", RoleCode.BUILDER, BillingPeriod.MONTHLY, Decimal("3499"), 25, 3, 5, 4, True, True, True),
            ("Builder Quarterly", RoleCode.BUILDER, BillingPeriod.QUARTERLY, Decimal("8999"), 50, 5, 10, 8, True, True, True),
            ("Builder Annual", RoleCode.BUILDER, BillingPeriod.ANNUAL, Decimal("29999"), 100, 10, 20, 15, True, True, True),
        ]
        plans = {}
        for nm, role, per, price, ml, mp, mt, fs, crm, ana, ads in plan_specs:
            p, _ = SubscriptionPlan.objects.get_or_create(
                name=nm,
                target_role=role,
                billing_period=per,
                defaults={
                    "price_inr": price,
                    "max_listings": ml,
                    "max_projects": mp,
                    "max_team_members": mt,
                    "featured_slots": fs,
                    "crm_access": crm,
                    "analytics_access": ana,
                    "ads_access": ads,
                },
            )
            plans[nm] = p

        for u_obj, p_name in [(broker_u, "Broker Monthly"), (owner_u, "Owner Free"), (builder_u, "Builder Annual")]:
            if not UserSubscription.objects.filter(user=u_obj, status="ACTIVE").exists():
                UserSubscription.objects.create(
                    user=u_obj, plan=plans[p_name], status="ACTIVE", expires_at=timezone.now() + timedelta(days=24)
                )

        # 4. Enquiry Unlock Rules
        EnquiryUnlockRule.objects.get_or_create(property_category=PropertyCategory.PROJECTS, priority=10, defaults={"fee_inr": Decimal("300.00"), "paid_plan_discount_pct": Decimal("50.00")})
        EnquiryUnlockRule.objects.get_or_create(property_category=PropertyCategory.COMMERCIAL, priority=20, defaults={"fee_inr": Decimal("250.00"), "paid_plan_discount_pct": Decimal("50.00")})
        EnquiryUnlockRule.objects.get_or_create(property_category=PropertyCategory.RENTAL, priority=30, defaults={"fee_inr": Decimal("50.00"), "paid_plan_discount_pct": Decimal("50.00")})
        EnquiryUnlockRule.objects.get_or_create(property_category=PropertyCategory.RESIDENTIAL, priority=40, defaults={"fee_inr": Decimal("150.00"), "paid_plan_discount_pct": Decimal("33.33")})

        # 5. Rich Catalog of Properties across All 5 Categories & Multiple Districts
        catalog_specs = [
            {
                "en_title": "3 BHK Waterfront Villa — Kakkanad",
                "en_desc": "Spacious 3 BHK independent villa on 6.5 cents near Infopark Kakkanad with covered parking, solar backup, and clear Panchayat title.",
                "ml_title": "3 BHK വാട്ടർഫ്രണ്ട് വില്ല — കാക്കനാട്",
                "ml_desc": "ഇൻഫോപാർക്ക് കാക്കനാടിന് സമീപം 6.5 സെന്റിൽ 3 BHK സ്വതന്ത്ര വില്ല. കാർ പാർക്കിംഗ്, വ്യക്തമായ ഉടമസ്ഥാവകാശ രേഖകൾ.",
                "hi_title": "3 BHK वाटरफ्रंट विला — कक्कनाड",
                "hi_desc": "इन्फोपार्क कक्कनाड के पास 6.5 सेंट में 3 BHK स्वतंत्र विला, कार पार्किंग और स्पष्ट दस्तावेज़ों के साथ।",
                "owner": broker_u, "org": broker_org, "cat": PropertyCategory.RESIDENTIAL, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "ernakulam", "loc": kakkanad, "price": Decimal("14500000"),
                "sqft": 2150, "cents": Decimal("6.50"), "beds": 3, "rera": "K-RERA/PRJ/ERN/042/2026", "feat": True,
                "imgs": [
                    ("/images/properties/villa-kochi.jpg", "Front Elevation & Backwater Lawn", True),
                    ("/images/properties/rental-flat.jpg", "Sunlit Living & Dining Area", False),
                ],
            },
            {
                "en_title": "Skyline Backwater Crest — Marine Drive",
                "en_desc": "K-RERA verified luxury 3 & 4 BHK sky villas overlooking Kochi backwaters with infinity pool and clubhouse.",
                "ml_title": "സ്കൈലൈൻ ബാക്ക്‌വാട്ടർ ക്രസ്റ്റ് — മറൈൻ ഡ്രൈവ്",
                "ml_desc": "കൊച്ചി കായലിന് അഭിമുഖമായി K-RERA അംഗീകൃത ആഡംബര സ്കൈ വില്ലകൾ.",
                "hi_title": "स्काईलाइन बैकवाटर क्रेस्ट — मरीन ड्राइव",
                "hi_desc": "कोच्चि बैकवाटर के सामने K-RERA सत्यापित लक्ज़री स्काई विला।",
                "owner": builder_u, "org": builder_org, "cat": PropertyCategory.PROJECTS, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "ernakulam", "loc": marine_drive, "price": Decimal("18500000"),
                "sqft": 2400, "cents": None, "beds": 3, "rera": "K-RERA/PRJ/ERN/042/2026", "feat": True,
                "imgs": [
                    ("/images/properties/skyline-project.jpg", "Marine Drive Twin Towers", True),
                    ("/images/properties/rental-flat.jpg", "Show Flat Living Room", False),
                ],
            },
            {
                "en_title": "3 BHK Nalukettu Courtyard Home — Thrissur",
                "en_desc": "Heritage-inspired modern courtyard home in Poonkunnam with teakwood pillars, landscaped garden, and 5 mins from Swaraj Round.",
                "ml_title": "3 BHK നാലുകെട്ട് കോർട്ട്‌യാർഡ് ഹോം — പൂങ്കുന്നം",
                "ml_desc": "തൃശ്ശൂർ പൂങ്കുന്നം ജംഗ്ഷന് സമീപം തേക്കിൻ തൂണുകളും മനോഹരമായ പൂന്തോട്ടവുമുള്ള ആധുനിക നാലുകെട്ട് വീട്.",
                "hi_title": "3 BHK नालुकेट्टु कोर्टयार्ड होम — त्रिशूर",
                "hi_desc": "पूनकुन्नम में सागौन के स्तंभों और हरे-भरे बगीचे वाला आधुनिक हेरिटेज घर।",
                "owner": owner_u, "org": None, "cat": PropertyCategory.RESIDENTIAL, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "thrissur", "loc": poonkunnam, "price": Decimal("9200000"),
                "sqft": 1850, "cents": Decimal("7.00"), "beds": 3, "rera": "", "feat": False,
                "imgs": [("/images/properties/courtyard-home.jpg", "Courtyard & Teak Veranda", True)],
            },
            {
                "en_title": "Cyberpark IT Commercial Floor — Kozhikode",
                "en_desc": "Grade-A commercial office space on Cyberpark Road, Kozhikode with 100% power backup, lift access, and 12 car parking slots.",
                "ml_title": "സൈബർപാർക്ക് കൊമേഴ്‌സ്യൽ ഫ്ലോർ — കോഴിക്കോട്",
                "ml_desc": "കോഴിക്കോട് സൈബർപാർക്ക് റോഡിൽ പൂർണ്ണ പവർ ബാക്കപ്പോടുകൂടിയ ഗ്രേഡ്-എ ഓഫീസ് സ്പേസ്.",
                "hi_title": "साइबरपार्क कमर्शियल ऑफिस फ्लोर — कोझिकोड",
                "hi_desc": "कोझिकोड में 100% पावर बैकअप और पार्किंग के साथ ग्रेड-ए ऑफिस स्पेस।",
                "owner": broker_u, "org": broker_org, "cat": PropertyCategory.COMMERCIAL, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "kozhikode", "loc": cyberpark, "price": Decimal("21000000"),
                "sqft": 3400, "cents": None, "beds": None, "rera": "", "feat": True,
                "imgs": [("/images/properties/commercial-it.jpg", "Glass Facade Commercial Tower", True)],
            },
            {
                "en_title": "18 Cent Scenic Villa Plot — Kalpetta, Wayanad",
                "en_desc": "Clear-title residential/homestay plot in Kalpetta surrounded by greenery with tarred municipal road frontage.",
                "ml_title": "18 സെന്റ് വില്ല പ്ലോട്ട് — കൽപ്പറ്റ, വയനാട്",
                "ml_desc": "കൽപ്പറ്റയിൽ ടാർ റോഡ് ഫ്രണ്ടേജോടുകൂടിയ 18 സെന്റ് ക്ലിയർ ടൈറ്റിൽ പ്ലോട്ട്.",
                "hi_title": "18 सेंट सुंदर विला प्लॉट — कलपेट्टा, वायनाड",
                "hi_desc": "कलपेट्टा में पक्की सड़क फ्रंटेज के साथ क्लियर टाइटल रेजिडेंशियल प्लॉट।",
                "owner": broker_u, "org": broker_org, "cat": PropertyCategory.LAND, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "wayanad", "loc": kalpetta, "price": Decimal("5400000"),
                "sqft": None, "cents": Decimal("18.00"), "beds": None, "rera": "", "feat": False,
                "imgs": [("/images/properties/land-plot.jpg", "Paved Road & Coconut Grove Plot", True)],
            },
            {
                "en_title": "Furnished 3 BHK Metro Flat — Edappally",
                "en_desc": "Ready-to-move furnished 3 BHK apartment walkable to Edappally Metro and Lulu Mall. Ideal for families & corporate executives.",
                "ml_title": "ഫർണിഷ്ഡ് 3 BHK മെട്രോ ഫ്ലാറ്റ് — ഇടപ്പള്ളി",
                "ml_desc": "ഇടപ്പള്ളി മെട്രോയ്ക്കും ലുലു മാളിനും സമീപം ഫർണിഷ് ചെയ്ത 3 BHK അപ്പാർട്ട്മെന്റ് വാടകയ്ക്ക്.",
                "hi_title": "फर्निश्ड 3 BHK मेट्रो फ्लैट — एडप्पल्ली",
                "hi_desc": "एडप्पल्ली मेट्रो और लुलु मॉल के पास किराये के लिए सुसज्जित 3 BHK फ्लैट।",
                "owner": owner_u, "org": None, "cat": PropertyCategory.RENTAL, "txn": TransactionType.RENT,
                "status": ListingStatus.PUBLISHED, "district": "ernakulam", "loc": edappally, "price": Decimal("38000"),
                "sqft": 1540, "cents": None, "beds": 3, "rera": "", "feat": False,
                "imgs": [("/images/properties/rental-flat.jpg", "Furnished Living Room & Balcony", True)],
            },
            {
                "en_title": "4 BHK Ambassador Residence — Kowdiar, TVM",
                "en_desc": "Prime Kowdiar residential bungalow near Golf Club, Thiruvananthapuram. Awaiting Admin approval.",
                "ml_title": "4 BHK റെസിഡൻസ് — കവടിയാർ, തിരുവനന്തപുരം",
                "ml_desc": "തിരുവനന്തപുരം കവടിയാർ ഗോൾഫ് ക്ലബ്ബിന് സമീപം 4 BHK ബംഗ്ലാവ്.",
                "hi_title": "4 BHK रेजिडेंस — कवडियार, तिरुवनंतपुरम",
                "hi_desc": "तिरुवनंतपुरम में गोल्फ क्लब के पास 4 BHK बंगला।",
                "owner": broker_u, "org": broker_org, "cat": PropertyCategory.RESIDENTIAL, "txn": TransactionType.SALE,
                "status": ListingStatus.PENDING_APPROVAL, "district": "thiruvananthapuram", "loc": kowdiar, "price": Decimal("24500000"),
                "sqft": 3200, "cents": Decimal("10.00"), "beds": 4, "rera": "", "feat": False,
                "imgs": [("/images/properties/villa-kochi.jpg", "Exterior Elevation", True)],
            },
            {
                "en_title": "14 Cent Highway Plot — Alappuzha",
                "en_desc": "Corner highway plot awaiting Encumbrance Certificate upload.",
                "ml_title": "", "ml_desc": "", "hi_title": "", "hi_desc": "",
                "owner": owner_u, "org": None, "cat": PropertyCategory.LAND, "txn": TransactionType.SALE,
                "status": ListingStatus.INFORMATION_REQUIRED, "district": "alappuzha", "loc": None, "price": Decimal("6400000"),
                "sqft": None, "cents": Decimal("14.00"), "beds": None, "rera": "", "feat": False,
                "imgs": [("/images/properties/land-plot.jpg", "Plot View", True)],
            },
            {
                "en_title": "25 Cent Backwater Frontage Plot — Kumarakom, Kottayam",
                "en_desc": "Scenic 25-cent dry land with direct Vembanad backwater canal frontage, tarred panchayat road access, ideal for boutique resort or luxury villa.",
                "ml_title": "25 സെന്റ് കായൽത്തീര പ്ലോട്ട് — കുമരകം, കോട്ടയം",
                "ml_desc": "വേമ്പനാട്ട് കായൽത്തീരത്തോട് ചേർന്ന 25 സെന്റ് കരഭൂമി. ടാർ റോഡ് സൗകര്യം, വില്ലയ്ക്കോ റിസോർട്ടിനോ അനുയോജ്യം.",
                "hi_title": "25 सेंट बैकवाटर फ्रंटेज प्लॉट — कुमारकम, कोट्टयम",
                "hi_desc": "वेम्बनाड बैकवाटर नहर के सामने 25 सेंट प्लॉट, पक्की सड़क और विला/रिसॉर्ट के लिए उपयुक्त।",
                "owner": broker_u, "org": broker_org, "cat": PropertyCategory.LAND, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "kottayam", "loc": kumarakom, "price": Decimal("8500000"),
                "sqft": None, "cents": Decimal("25.00"), "beds": None, "rera": "", "feat": True,
                "imgs": [
                    ("/images/properties/land-plot.jpg", "Backwater Approach & Coconut Palms", True),
                    ("/images/properties/courtyard-home.jpg", "Neighborhood Setting", False),
                ],
            },
            {
                "en_title": "1.25 Acre Hill-View Estate Land — Munnar, Idukki",
                "en_desc": "125 cents (1.25 acres) of clear-title hill-station estate land with cardamom & shade trees, panoramic valley view, and 18 ft estate road.",
                "ml_title": "1.25 ഏക്കർ ഹിൽ-വ്യൂ എസ്റ്റേറ്റ് ഭൂമി — മൂന്നാർ, ഇടുക്കി",
                "ml_desc": "മൂന്നാറിൽ മനോഹരമായ താഴ്‌വര കാഴ്ചയും റോഡ് സൗകര്യവുമുള്ള 1.25 ഏക്കർ ക്ലിയർ ടൈറ്റിൽ എസ്റ്റേറ്റ് ഭൂമി.",
                "hi_title": "1.25 एकड़ हिल-व्यू एस्टेट भूमि — मुन्नार, इडुक्की",
                "hi_desc": "मुन्नार में सुंदर घाटी के दृश्य और पक्की सड़क के साथ 1.25 एकड़ क्लियर टाइटल भूमि।",
                "owner": broker_u, "org": broker_org, "cat": PropertyCategory.LAND, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "idukki", "loc": munnar, "price": Decimal("16000000"),
                "sqft": None, "cents": Decimal("125.00"), "beds": None, "rera": "", "feat": True,
                "imgs": [("/images/properties/land-plot.jpg", "Green Estate Frontage", True)],
            },
            {
                "en_title": "10 Cent Residential / Commercial Plot — Kalpathy, Palakkad",
                "en_desc": "Level rectangular 10-cent house/commercial plot with compound wall, open well water, and 300m from Palakkad-Coimbatore highway.",
                "ml_title": "10 സെന്റ് റെസിഡൻഷ്യൽ പ്ലോട്ട് — കൽപ്പാത്തി, പാലക്കാട്",
                "ml_desc": "പാലക്കാട് കൽപ്പാത്തിയിൽ ചുറ്റുമതിലും കിണർ സൗകര്യവുമുള്ള 10 സെന്റ് ചതുര പ്ലോട്ട്.",
                "hi_title": "10 सेंट रेजिडेंशियल प्लॉट — कलपात्ती, पलक्कड़",
                "hi_desc": "पलक्कड़ हाईवे से 300 मीटर की दूरी पर बाउंड्री वॉल और पानी के साथ 10 सेंट समतल प्लॉट।",
                "owner": owner_u, "org": None, "cat": PropertyCategory.LAND, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "palakkad", "loc": palakkad_town, "price": Decimal("4200000"),
                "sqft": None, "cents": Decimal("10.00"), "beds": None, "rera": "", "feat": False,
                "imgs": [("/images/properties/land-plot.jpg", "Level Corner Plot", True)],
            },
            {
                "en_title": "15 Cent Coastal Coconut Grove Plot — Thalassery, Kannur",
                "en_desc": "Peaceful 15-cent residential land with mature coconut palms, municipal water connection, and 20 ft tarred road frontage.",
                "ml_title": "15 സെന്റ് റെസിഡൻഷ്യൽ പ്ലോട്ട് — തലശ്ശേരി, കണ്ണൂർ",
                "ml_desc": "തലശ്ശേരിയിൽ തെങ്ങുകളും 20 അടി ടാർ റോഡ് ഫ്രണ്ടേജുമുള്ള 15 സെന്റ് ശാന്തമായ ഭൂമി.",
                "hi_title": "15 सेंट कोस्टल प्लॉट — थलस्सेरी, कन्नूर",
                "hi_desc": "थलस्सेरी में नारियल के पेड़ों और 20 फीट पक्की सड़क के साथ 15 सेंट आवासीय भूमि।",
                "owner": owner_u, "org": None, "cat": PropertyCategory.LAND, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "kannur", "loc": thalassery, "price": Decimal("4800000"),
                "sqft": None, "cents": Decimal("15.00"), "beds": None, "rera": "", "feat": False,
                "imgs": [("/images/properties/land-plot.jpg", "Coconut Grove Plot", True)],
            },
            {
                "en_title": "3 BHK Technopark Luxury Apartment — Kazhakootam, TVM",
                "en_desc": "K-RERA approved 3 BHK apartment 5 mins from Technopark Phase III & Lulu Mall Thiruvananthapuram with rooftop pool and gym.",
                "ml_title": "3 BHK ടെക്നോപാർക്ക് ലക്ഷ്വറി അപ്പാർട്ട്മെന്റ് — കഴക്കൂട്ടം, തിരുവനന്തപുരം",
                "ml_desc": "ടെക്നോപാർക്ക് ഫേസ് III-ന് സമീപം K-RERA അംഗീകൃത 3 BHK ഫ്ലാറ്റ്.",
                "hi_title": "3 BHK टेक्नोकपार्क लक्ज़री अपार्टमेंट — कझकूट्टम, तिरुवनंतपुरम",
                "hi_desc": "टेक्नोपार्क फेज़ III के पास K-RERA स्वीकृत 3 BHK अपार्टमेंट, पूल और जिम के साथ।",
                "owner": builder_u, "org": builder_org, "cat": PropertyCategory.RESIDENTIAL, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "thiruvananthapuram", "loc": kazhakootam, "price": Decimal("8800000"),
                "sqft": 1680, "cents": None, "beds": 3, "rera": "K-RERA/PRJ/TVM/118/2026", "feat": True,
                "imgs": [
                    ("/images/properties/skyline-project.jpg", "Apartment Tower Exterior", True),
                    ("/images/properties/rental-flat.jpg", "Living Room Interior", False),
                ],
            },
            {
                "en_title": "4 BHK Contemporary Coastal Villa — Payyambalam, Kannur",
                "en_desc": "Designer 4 BHK independent villa 600m from Payyambalam Beach on 8.5 cents with landscaped courtyard and home office.",
                "ml_title": "4 BHK കോസ്റ്റൽ വില്ല — പയ്യാമ്പലം, കണ്ണൂർ",
                "ml_desc": "പയ്യാമ്പലം ബീച്ചിന് സമീപം 8.5 സെന്റിൽ നിർമ്മിച്ച ആധുനിക 4 BHK വില്ല.",
                "hi_title": "4 BHK कोस्टल विला — पय्याम्बलम, कन्नूर",
                "hi_desc": "पय्याम्बलम बीच से 600 मीटर दूर 8.5 सेंट में डिज़ाइनर 4 BHK स्वतंत्र विला।",
                "owner": broker_u, "org": broker_org, "cat": PropertyCategory.RESIDENTIAL, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "kannur", "loc": payyambalam, "price": Decimal("13500000"),
                "sqft": 2650, "cents": Decimal("8.50"), "beds": 4, "rera": "", "feat": False,
                "imgs": [
                    ("/images/properties/villa-kochi.jpg", "Villa Front Elevation", True),
                    ("/images/properties/courtyard-home.jpg", "Courtyard Veranda", False),
                ],
            },
            {
                "en_title": "2 BHK Furnished Family Flat — Vyttila, Kochi",
                "en_desc": "Well-ventilated 2 BHK furnished apartment near Vyttila Mobility Hub & Metro Station, available for immediate family/corporate rent.",
                "ml_title": "2 BHK ഫർണിഷ്ഡ് ഫാമിലി ഫ്ലാറ്റ് — വൈറ്റില, കൊച്ചി",
                "ml_desc": "വൈറ്റില മൊബിലിറ്റി ഹബ്ബിനും മെട്രോ സ്റ്റേഷനും സമീപം 2 BHK ഫർണിഷ്ഡ് ഫ്ലാറ്റ് വാടകയ്ക്ക്.",
                "hi_title": "2 BHK फर्निश्ड फैमिली फ्लैट — व्यत्तिला, कोच्चि",
                "hi_desc": "व्यत्तिला मोबिलिटी हब और मेट्रो के पास किराये के लिए 2 BHK सुसज्जित फ्लैट।",
                "owner": owner_u, "org": None, "cat": PropertyCategory.RENTAL, "txn": TransactionType.RENT,
                "status": ListingStatus.PUBLISHED, "district": "ernakulam", "loc": vyttila, "price": Decimal("26000"),
                "sqft": 1180, "cents": None, "beds": 2, "rera": "", "feat": False,
                "imgs": [("/images/properties/rental-flat.jpg", "Furnished Living & Dining", True)],
            },
            {
                "en_title": "Main Road Retail & Showroom Space — Chinnakada, Kollam",
                "en_desc": "Prime ground + first floor commercial showroom space in Chinnakada junction, Kollam with glass frontage and 6 car parking bays.",
                "ml_title": "മെയിൻ റോഡ് ഷോറൂം സ്പേസ് — ചിന്നക്കട, കൊല്ലം",
                "ml_desc": "കൊല്ലം ചിന്നക്കട ജംഗ്ഷനിൽ ഗ്ലാസ് ഫ്രണ്ടേജും പാർക്കിംഗുമുള്ള കൊമേഴ്‌സ്യൽ ഷോറൂം.",
                "hi_title": "मेन रोड रिटेल शोरूम स्पेस — चिन्नकडा, कोल्लम",
                "hi_desc": "कोल्लम के चिन्नकडा जंक्शन में ग्लास फ्रंटेज और पार्किंग के साथ कमर्शियल शोरूम।",
                "owner": broker_u, "org": broker_org, "cat": PropertyCategory.COMMERCIAL, "txn": TransactionType.SALE,
                "status": ListingStatus.PUBLISHED, "district": "kollam", "loc": chinnakada, "price": Decimal("14500000"),
                "sqft": 2200, "cents": None, "beds": None, "rera": "", "feat": False,
                "imgs": [("/images/properties/commercial-it.jpg", "Commercial Glass Frontage", True)],
            },
        ]

        created_props = {}
        extra_meta = {
            "3 BHK Waterfront Villa — Kakkanad": {
                "furnishing": "Semi-Furnished", "facing": "East", "possession_status": "Ready to Move",
                "floor_info": "2 Floors (Independent)", "parking_count": 2, "road_width_ft": 24,
                "property_age": "1 Year Old",
                "amenities": ["Solar Power Backup", "Well + Corporation Water", "Covered Car Parking", "Rainwater Harvesting", "CCTV Security", "Modular Kitchen"],
                "nearby_landmarks": [{"name": "Infopark Phase II", "distance": "1.2 km"}, {"name": "Kakkanad Water Metro", "distance": "2.4 km"}, {"name": "Rajagiri Hospital", "distance": "4.8 km"}, {"name": "Cochin Int'l Airport", "distance": "22 km"}],
            },
            "Skyline Backwater Crest — Marine Drive": {
                "furnishing": "Unfurnished", "facing": "West (Backwater View)", "possession_status": "Dec 2027",
                "floor_info": "12th–14th of 18 Floors", "parking_count": 2, "road_width_ft": 40,
                "property_age": "Under Construction",
                "amenities": ["Infinity Swimming Pool", "Clubhouse & Gym", "100% Power Backup", "24x7 Security & CCTV", "EV Charging Bay", "High-Speed Lifts"],
                "nearby_landmarks": [{"name": "Marine Drive Walkway", "distance": "0.3 km"}, {"name": "MG Road Metro", "distance": "1.5 km"}, {"name": "Lourdes Hospital", "distance": "2.8 km"}, {"name": "Ernakulam Jn Railway", "distance": "3.1 km"}],
            },
            "3 BHK Nalukettu Courtyard Home — Thrissur": {
                "furnishing": "Semi-Furnished", "facing": "East", "possession_status": "Ready to Move",
                "floor_info": "Ground + Courtyard", "parking_count": 2, "road_width_ft": 18,
                "property_age": "3 Years Old",
                "amenities": ["Open Well Water", "Teakwood Courtyard", "Rainwater Harvesting", "Covered Parking", "Inverter Backup"],
                "nearby_landmarks": [{"name": "Swaraj Round Thrissur", "distance": "2.1 km"}, {"name": "Thrissur Railway Station", "distance": "2.6 km"}, {"name": "Amala Institute Medical", "distance": "5.5 km"}],
            },
            "Cyberpark IT Commercial Floor — Kozhikode": {
                "furnishing": "Warm Shell / IT Ready", "facing": "North", "possession_status": "Ready to Move",
                "floor_info": "3rd of 5 Floors", "parking_count": 12, "road_width_ft": 60,
                "property_age": "New Construction",
                "amenities": ["100% DG Power Backup", "Central AC Provision", "Passenger & Service Lifts", "24x7 Security", "Fire NOC Compliant", "12 Reserved Car Bays"],
                "nearby_landmarks": [{"name": "UL Cyberpark Gate", "distance": "0.4 km"}, {"name": "NH-66 Bypass", "distance": "0.9 km"}, {"name": "Aster MIMS Hospital", "distance": "4.2 km"}, {"name": "Calicut Int'l Airport", "distance": "24 km"}],
            },
            "18 Cent Scenic Villa Plot — Kalpetta, Wayanad": {
                "furnishing": "N/A (Land)", "facing": "North-East", "possession_status": "Immediate",
                "floor_info": "Level Plot", "parking_count": 0, "road_width_ft": 20,
                "property_age": "Clear Freehold Title",
                "amenities": ["Tarred Municipal Road", "3-Phase Electricity Line", "Natural Water Source", "Compound Boundary Wall"],
                "nearby_landmarks": [{"name": "Kalpetta Town Bus Stand", "distance": "2.2 km"}, {"name": "NH-766 Highway", "distance": "1.1 km"}, {"name": "Leo Hospital Kalpetta", "distance": "2.5 km"}],
            },
            "Furnished 3 BHK Metro Flat — Edappally": {
                "furnishing": "Fully Furnished", "facing": "North", "possession_status": "Immediate",
                "floor_info": "6th of 12 Floors", "parking_count": 1, "road_width_ft": 30,
                "property_age": "4 Years Old",
                "amenities": ["24x7 Power Backup", "Lift Access", "Covered Parking", "Gymnasium", "CCTV Security", "AC in All Bedrooms"],
                "nearby_landmarks": [{"name": "Edappally Metro Station", "distance": "0.5 km"}, {"name": "Lulu Mall Kochi", "distance": "0.7 km"}, {"name": "Amrita Hospital", "distance": "3.4 km"}],
            },
            "25 Cent Backwater Frontage Plot — Kumarakom, Kottayam": {
                "furnishing": "N/A (Land)", "facing": "West (Backwater)", "possession_status": "Immediate",
                "floor_info": "Dry Land + Canal Frontage", "parking_count": 0, "road_width_ft": 20,
                "property_age": "Clear Freehold Title",
                "amenities": ["Backwater Canal Frontage", "Tarred Panchayat Road", "3-Phase Electricity", "Coconut Palms"],
                "nearby_landmarks": [{"name": "Kumarakom Bird Sanctuary", "distance": "2.8 km"}, {"name": "Kottayam Railway Station", "distance": "14 km"}],
            },
            "1.25 Acre Hill-View Estate Land — Munnar, Idukki": {
                "furnishing": "N/A (Estate Land)", "facing": "South-East", "possession_status": "Immediate",
                "floor_info": "1.25 Acres (125 Cents)", "parking_count": 0, "road_width_ft": 18,
                "property_age": "Patta Clear Title",
                "amenities": ["Valley View", "Natural Spring Water", "18 ft Estate Road", "Cardamom Shade Canopy"],
                "nearby_landmarks": [{"name": "Munnar Town", "distance": "4.5 km"}, {"name": "Tea Museum", "distance": "5.2 km"}],
            },
            "10 Cent Residential / Commercial Plot — Kalpathy, Palakkad": {
                "furnishing": "N/A (Land)", "facing": "North", "possession_status": "Immediate",
                "floor_info": "Rectangular Level Plot", "parking_count": 0, "road_width_ft": 22,
                "property_age": "Clear Freehold Title",
                "amenities": ["Compound Boundary Wall", "Open Well", "Highway Proximity", "3-Phase Power"],
                "nearby_landmarks": [{"name": "NH-544 Highway", "distance": "0.3 km"}, {"name": "Palakkad Junction", "distance": "4.0 km"}],
            },
            "15 Cent Coastal Coconut Grove Plot — Thalassery, Kannur": {
                "furnishing": "N/A (Land)", "facing": "East", "possession_status": "Immediate",
                "floor_info": "Level Plot", "parking_count": 0, "road_width_ft": 20,
                "property_age": "Clear Freehold Title",
                "amenities": ["Tarred Municipal Road", "Municipal Water Line", "Coconut Grove", "Residential Neighborhood"],
                "nearby_landmarks": [{"name": "Thalassery Town", "distance": "2.0 km"}, {"name": "Thalassery Railway Station", "distance": "2.4 km"}],
            },
            "3 BHK Technopark Luxury Apartment — Kazhakootam, TVM": {
                "furnishing": "Semi-Furnished", "facing": "North-East", "possession_status": "Ready to Move",
                "floor_info": "8th of 14 Floors", "parking_count": 1, "road_width_ft": 35,
                "property_age": "New Construction",
                "amenities": ["Rooftop Swimming Pool", "Gymnasium", "100% Power Backup", "24x7 Security & CCTV", "Covered Parking", "Children's Play Area"],
                "nearby_landmarks": [{"name": "Technopark Phase III", "distance": "1.5 km"}, {"name": "Lulu Mall Trivandrum", "distance": "4.8 km"}, {"name": "TVM Int'l Airport", "distance": "11 km"}],
            },
            "4 BHK Contemporary Coastal Villa — Payyambalam, Kannur": {
                "furnishing": "Semi-Furnished", "facing": "West", "possession_status": "Ready to Move",
                "floor_info": "2 Floors (Independent)", "parking_count": 2, "road_width_ft": 22,
                "property_age": "2 Years Old",
                "amenities": ["Modular Kitchen", "Open Well + KWA Water", "Solar Water Heater", "Covered Car Parking", "Landscaped Courtyard"],
                "nearby_landmarks": [{"name": "Payyambalam Beach", "distance": "0.6 km"}, {"name": "Kannur Railway Station", "distance": "2.8 km"}],
            },
            "2 BHK Furnished Family Flat — Vyttila, Kochi": {
                "furnishing": "Fully Furnished", "facing": "East", "possession_status": "Immediate",
                "floor_info": "4th of 9 Floors", "parking_count": 1, "road_width_ft": 30,
                "property_age": "5 Years Old",
                "amenities": ["24x7 Power Backup", "Lift Access", "Covered Parking", "CCTV Security", "Modular Kitchen"],
                "nearby_landmarks": [{"name": "Vyttila Metro & Mobility Hub", "distance": "0.6 km"}, {"name": "Welcare Hospital", "distance": "1.1 km"}],
            },
            "Main Road Retail & Showroom Space — Chinnakada, Kollam": {
                "furnishing": "Warm Shell", "facing": "East (Main Road)", "possession_status": "Ready to Move",
                "floor_info": "Ground + 1st Floor", "parking_count": 6, "road_width_ft": 50,
                "property_age": "3 Years Old",
                "amenities": ["Main Road Frontage", "6 Customer Parking Bays", "DG Power Backup", "3-Phase Commercial Power"],
                "nearby_landmarks": [{"name": "Chinnakada Clock Tower", "distance": "0.2 km"}, {"name": "Kollam Railway Station", "distance": "0.8 km"}],
            },
        }
        for spec in catalog_specs:
            existing_loc = LocalizedPropertyContent.objects.filter(language="en", title=spec["en_title"]).first()
            meta = extra_meta.get(spec["en_title"], {})
            if existing_loc:
                prop = existing_loc.property
                if meta and not prop.amenities:
                    for mk, mv in meta.items():
                        setattr(prop, mk, mv)
                    prop.save()
            else:
                prop = Property.objects.create(
                    owner=spec["owner"],
                    organization=spec["org"],
                    category=spec["cat"],
                    transaction_type=spec["txn"],
                    status=spec["status"],
                    district=dist_map[spec["district"]],
                    taluk=spec["loc"].local_body.taluk if spec["loc"] else None,
                    local_body=spec["loc"].local_body if spec["loc"] else None,
                    locality=spec["loc"],
                    coordinates=spec["loc"].coordinates if spec["loc"] else dist_map[spec["district"]].center,
                    price_inr=spec["price"],
                    area_sqft=spec["sqft"],
                    plot_cents=spec["cents"],
                    bedrooms=spec["beds"],
                    bathrooms=spec["beds"] if spec["beds"] else None,
                    k_rera_number=spec["rera"],
                    ownership_declared=True,
                    is_featured=spec["feat"],
                    approved_at=timezone.now() if spec["status"] == ListingStatus.PUBLISHED else None,
                    admin_feedback="Please upload latest Encumbrance Certificate (EC)." if spec["status"] == ListingStatus.INFORMATION_REQUIRED else "",
                    **meta,
                )
                LocalizedPropertyContent.objects.create(property=prop, language="en", title=spec["en_title"], description=spec["en_desc"])
                if spec["ml_title"]:
                    LocalizedPropertyContent.objects.create(property=prop, language="ml", title=spec["ml_title"], description=spec["ml_desc"])
                if spec["hi_title"]:
                    LocalizedPropertyContent.objects.create(property=prop, language="hi", title=spec["hi_title"], description=spec["hi_desc"])
            created_props[spec["en_title"]] = prop

            if not prop.images.exists():
                for idx, (url, cap, prim) in enumerate(spec["imgs"]):
                    PropertyImage.objects.create(property=prop, image_url=url, caption=cap, is_primary=prim, sort_order=idx)

        # Ensure Builder Project & Units
        if not BuilderProject.objects.exists():
            proj = BuilderProject.objects.create(
                organization=builder_org,
                name="Skyline Backwater Crest",
                k_rera_project_id="K-RERA/PRJ/ERN/042/2026",
                district=dist_map["ernakulam"],
                locality_name="Marine Drive, Ernakulam",
                possession_date="Dec 2027",
                is_approved=True,
            )
            tower = Building.objects.create(project=proj, name="Tower A")
            f14 = Floor.objects.create(building=tower, floor_number=14)
            f13 = Floor.objects.create(building=tower, floor_number=13)
            ProjectUnit.objects.create(floor=f14, unit_code="14A", bhk_label="3 BHK Sky Villa", area_sqft=2400, price_inr=Decimal("19500000"), status="AVAILABLE")
            ProjectUnit.objects.create(floor=f14, unit_code="14B", bhk_label="3 BHK Sky Villa", area_sqft=2450, price_inr=Decimal("19800000"), status="ON_HOLD")
            ProjectUnit.objects.create(floor=f13, unit_code="13A", bhk_label="3 BHK Sky Villa", area_sqft=2400, price_inr=Decimal("19000000"), status="SOLD")
            ProjectUnit.objects.create(floor=f13, unit_code="13B", bhk_label="3 BHK Sky Villa", area_sqft=2400, price_inr=Decimal("19200000"), status="BOOKED")

        # Ensure sample Enquiries & Site Visits
        p_villa = created_props["3 BHK Waterfront Villa — Kakkanad"]
        p_sky = created_props["Skyline Backwater Crest — Marine Drive"]
        p_court = created_props["3 BHK Nalukettu Courtyard Home — Thrissur"]
        if not Enquiry.objects.exists():
            e1 = Enquiry.objects.create(
                property=p_villa, buyer=buyer_u, lister=broker_u, lister_org=broker_org,
                buyer_name="Sreejith Kumar", buyer_phone="+91 9847111210", buyer_email="sreejith@example.in",
                budget_inr=Decimal("15000000"), message="Looking to visit this Sunday morning with family.", otp_verified=True,
            )
            Enquiry.objects.create(
                property=p_court, buyer=buyer_u, lister=owner_u,
                buyer_name="Anjali Menon", buyer_phone="+91 9947222801", buyer_email="anjali.m@example.in",
                budget_inr=Decimal("9000000"), message="Interested in direct owner purchase this weekend.", otp_verified=True,
            )
            Enquiry.objects.create(
                property=p_sky, buyer=buyer_u, lister=builder_u, lister_org=builder_org,
                buyer_name="Rahul Varma", buyer_phone="+91 9745000412", buyer_email="rahul.dubai@example.com",
                budget_inr=Decimal("19000000"), message="NRI buyer — please share K-RERA floor plan and bank tie-ups.", otp_verified=True,
            )
            SiteVisit.objects.create(
                enquiry=e1, property=p_villa, buyer=buyer_u,
                scheduled_at=timezone.now() + timedelta(days=1), status="CONFIRMED",
                notes="Buyer visiting with family at 10:30 AM",
            )

        if not CommissionRule.objects.exists():
            CommissionRule.objects.create(name="Standard Platform 1%", beneficiary_type="PLATFORM", rate_value=Decimal("1.00"))
            CommissionRule.objects.create(name="Standard Agent 2%", beneficiary_type="AGENT_BROKER", rate_value=Decimal("2.00"))
            CommissionEntry.objects.create(property=p_villa, beneficiary_type="PLATFORM", transaction_value_inr=Decimal("5000000"), calculated_amount_inr=Decimal("50000"), payer_party="SELLER", status="APPROVED")
            CommissionEntry.objects.create(property=p_villa, beneficiary_type="AGENT_BROKER", beneficiary_user=broker_u, transaction_value_inr=Decimal("5000000"), calculated_amount_inr=Decimal("100000"), tds_amount_inr=Decimal("5000"), payer_party="SELLER", status="PENDING_VERIFICATION")

        if not AdCampaign.objects.exists():
            pkg, _ = AdPackage.objects.get_or_create(name="Homepage Banner 30d", placement=AdPlacement.HOMEPAGE_BANNER, defaults={"duration_days": 30, "price_inr": Decimal("4999.00")})
            AdCampaign.objects.create(
                advertiser=builder_u, package=pkg,
                title="Skyline Backwater Crest — Marine Drive, Kochi",
                subtitle="3 & 4 BHK Sky Villas from ₹1.85 Cr • K-RERA/PRJ/ERN/042/2026",
                district_slug="ernakulam", status="ACTIVE",
                starts_at=timezone.now() - timedelta(days=1), ends_at=timezone.now() + timedelta(days=29),
            )

        self.stdout.write(self.style.SUCCESS("Seeded rich Kerala properties, photos, districts, and 5-role demo data."))
