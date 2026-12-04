export type Lang = "en" | "ml" | "hi";

export const DICT: Record<
  Lang,
  {
    brandTag: string;
    heroBadge: string;
    heroTitle: string;
    heroSub: string;
    searchPlaceholder: string;
    searchBtn: string;
    postProperty: string;
    signIn: string;
    portal: string;
    sponsoredLabel: string;
    categoriesTitle: string;
    featuredTitle: string;
    enquireVisit: string;
    categories: Record<string, { label: string; desc: string }>;
  }
> = {
  en: {
    brandTag: "KeraNivas • കേരള നിവാസ്",
    heroBadge: "100% Admin-Verified Listings • K-RERA Compliant",
    heroTitle: "Find Verified Homes, Land & Projects Across Kerala",
    heroSub: "Search across 14 Districts, Taluks & Local Bodies in English, മലയാളം & हिन्दी",
    searchPlaceholder: "Search Kochi, Kakkanad, Trivandrum, Thrissur...",
    searchBtn: "Search Properties",
    postProperty: "Post Property",
    signIn: "Sign In / Roles",
    portal: "Dashboard",
    sponsoredLabel: "SPONSORED AD",
    categoriesTitle: "Browse by Property Category",
    featuredTitle: "Admin-Approved Properties in Kerala",
    enquireVisit: "View & Enquire",
    categories: {
      RESIDENTIAL: { label: "Residential", desc: "Villas, Flats & Homes" },
      COMMERCIAL: { label: "Commercial", desc: "Offices & Retail" },
      LAND: { label: "Land & Plots", desc: "Plots & Estates" },
      PROJECTS: { label: "Projects", desc: "K-RERA Developments" },
      RENTAL: { label: "Rentals", desc: "Homes & Leases" },
    },
  },
  ml: {
    brandTag: "KeraNivas • കേരള നിവാസ്",
    heroBadge: "100% അഡ്മിൻ അംഗീകൃത പ്രോപ്പർട്ടികൾ • K-RERA",
    heroTitle: "കേരളത്തിലുടനീളം വിശ്വസനീയമായ വീടുകളും ഭൂമിയും കണ്ടെത്തൂ",
    heroSub: "14 ജില്ലകളിലും താലൂക്കുകളിലും ഇംഗ്ലീഷ്, മലയാളം, ഹിന്ദി ഭാഷകളിൽ തിരയുക",
    searchPlaceholder: "കൊച്ചി, കാക്കനാട്, തിരുവനന്തപുരം, തൃശ്ശൂർ...",
    searchBtn: "തിരയുക",
    postProperty: "പ്രോപ്പർട്ടി ചേർക്കുക",
    signIn: "ലോഗിൻ / റോളുകൾ",
    portal: "ഡാഷ്ബോർഡ്",
    sponsoredLabel: "പരസ്യം (SPONSORED)",
    categoriesTitle: "വിഭാഗങ്ങൾ അനുസരിച്ച് തിരയുക",
    featuredTitle: "അംഗീകൃത കേരള പ്രോപ്പർട്ടികൾ",
    enquireVisit: "വിവരങ്ങൾ കാണുക",
    categories: {
      RESIDENTIAL: { label: "റെസിഡൻഷ്യൽ", desc: "വില്ലകളും ഫ്ലാറ്റുകളും" },
      COMMERCIAL: { label: "വാണിജ്യം", desc: "ഓഫീസുകളും ഷോപ്പുകളും" },
      LAND: { label: "ഭൂമി / പ്ലോട്ടുകൾ", desc: "റെസിഡൻഷ്യൽ പ്ലോട്ടുകൾ" },
      PROJECTS: { label: "പ്രോജക്ടുകൾ", desc: "K-RERA ബിൽഡർ പ്രോജക്ടുകൾ" },
      RENTAL: { label: "വാടകയ്ക്ക്", desc: "വീടുകളും വാണിജ്യ ഇടങ്ങളും" },
    },
  },
  hi: {
    brandTag: "KeraNivas • കേരള നിവാസ്",
    heroBadge: "100% एडमिन-सत्यापित प्रॉपर्टी • K-RERA अनुपालित",
    heroTitle: "केरल के सभी 14 जिलों में सत्यापित घर, ज़मीन और प्रोजेक्ट्स खोजें",
    heroSub: "अंग्रेजी, मलयालम और हिंदी में जिला, तालुक और पंचायत के अनुसार खोजें",
    searchPlaceholder: "कोच्चि, कक्कनाड, तिरुवनंतपुरम, त्रिशूर खोजें...",
    searchBtn: "संपत्ति खोजें",
    postProperty: "प्रॉपर्टी पोस्ट करें",
    signIn: "साइन इन / रोल्स",
    portal: "डैशबोर्ड",
    sponsoredLabel: "प्रायोजित विज्ञापन",
    categoriesTitle: "प्रॉपर्टी श्रेणी के अनुसार देखें",
    featuredTitle: "केरल में स्वीकृत प्रॉपर्टी",
    enquireVisit: "देखें और पूछताछ करें",
    categories: {
      RESIDENTIAL: { label: "आवासीय", desc: "विला, फ्लैट और घर" },
      COMMERCIAL: { label: "वाणिज्यिक", desc: "ऑफिस और दुकानें" },
      LAND: { label: "ज़मीन / प्लॉट", desc: "क्लियर टाइटल प्लॉट" },
      PROJECTS: { label: "प्रोजेक्ट्स", desc: "K-RERA बिल्डर प्रोजेक्ट्स" },
      RENTAL: { label: "किराये के लिए", desc: "घर और कमर्शियल लीज़" },
    },
  },
};

export function formatINR(val: string | number): string {
  const num = typeof val === "string" ? parseFloat(val) : val;
  if (Number.isNaN(num)) return "₹0";
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return `₹${num.toLocaleString("en-IN")}`;
}

export function formatIndianInput(val: string): string {
  if (!val) return "";
  const num = Number(val);
  if (Number.isNaN(num)) return val;
  return Math.trunc(num).toLocaleString("en-IN");
}

