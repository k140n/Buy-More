"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, MapPin, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DICT, formatINR } from "@/lib/i18n";

interface District {
  id: number;
  name_en: string;
  name_ml: string;
  name_hi: string;
  slug: string;
}

interface LocalizedContent {
  language: string;
  title: string;
  description: string;
}

export interface PropertyItem {
  id: number;
  category: string;
  transaction_type: string;
  status: string;
  district: number;
  district_name: string;
  taluk_name?: string;
  local_body_name?: string;
  locality_name: string;
  pincode?: string;
  address_line?: string;
  lat?: number | null;
  lng?: number | null;
  price_inr: string;
  area_sqft: number | null;
  plot_cents: string | null;
  bedrooms: number | null;
  bathrooms?: number | null;
  furnishing?: string;
  facing?: string;
  possession_status?: string;
  floor_info?: string;
  parking_count?: number;
  road_width_ft?: number | null;
  property_age?: string;
  amenities?: string[];
  nearby_landmarks?: { name: string; distance: string }[];
  k_rera_number: string;
  ownership_declared?: boolean;
  organization?: number | null;
  is_featured: boolean;
  admin_feedback?: string;
  documents?: { id: number; doc_type: string; file_url: string }[];
  approval_history?: {
    id: number;
    from_status: string;
    to_status: string;
    reason: string;
    reviewed_by_name: string;
    created_at: string;
  }[];
  project_inventory?: {
    id: number;
    name: string;
    k_rera_project_id: string;
    possession_date?: string;
    summary: Record<string, number>;
    buildings: {
      id: number;
      name: string;
      floors: {
        id: number;
        floor_number: number;
        units: {
          id: number;
          unit_code: string;
          bhk_label: string;
          area_sqft: number;
          price_inr: string;
          status: string;
        }[];
      }[];
    }[];
  } | null;
  owner_name: string;
  organization_name: string;
  localized_contents: LocalizedContent[];
  images?: { id: number; image_url: string; caption: string; is_primary: boolean }[];
}

interface AdCampaign {
  id: number;
  placement: string;
  title: string;
  subtitle: string;
  is_sponsored: boolean;
}

export default function HomePage() {
  const { lang } = useAuth();
  const t = DICT[lang];

  const [districts, setDistricts] = useState<District[]>([]);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [ads, setAds] = useState<AdCampaign[]>([]);
  const [selectedDistrict, setSelectedDistrict] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [query, setQuery] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const fetchCatalog = async (cat = selectedCategory, dist = selectedDistrict, q = query) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (cat) params.set("category", cat);
      if (dist) params.set("district", dist);
      if (q.trim()) params.set("q", q.trim());
      const propRes = await apiFetch<{ results: PropertyItem[] }>(`/properties/?${params.toString()}`);
      setProperties(propRes.results || []);
    } catch {
      setProperties([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiFetch<District[]>("/locations/districts/").then(setDistricts).catch(() => { });
    apiFetch<AdCampaign[]>("/ads/active/?placement=HOMEPAGE_BANNER").then(setAds).catch(() => { });
    fetchCatalog("", "", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickLocalized = (item: PropertyItem) => {
    const exact = item.localized_contents.find((c) => c.language === lang);
    return exact || item.localized_contents.find((c) => c.language === "en") || item.localized_contents[0];
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        onCategorySelect={(cat) => {
          setSelectedCategory(cat);
          fetchCatalog(cat, selectedDistrict, query);
        }}
      />

      {/* Hero Section */}
      <section className="bg-[#074434] text-white py-12 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto space-y-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] text-[#0B5D47] text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            {t.heroBadge}
          </span>

          <div className="max-w-3xl space-y-2">
            <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight">{t.heroTitle}</h1>
            <p className="text-sm sm:text-base text-[#D1FAE5]">{t.heroSub}</p>
          </div>

          {/* Search Bar */}
          <div className="bg-white text-[#0F172A] rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => {
                  setSelectedCategory("");
                  fetchCatalog("", selectedDistrict, query);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${selectedCategory === "" ? "bg-[#ECFDF5] text-[#0B5D47]" : "bg-[#F1F5F9] text-[#475569]"
                  }`}
              >
                All Categories
              </button>
              {Object.entries(t.categories).map(([key, val]) => (
                <button
                  key={key}
                  onClick={() => {
                    setSelectedCategory(key);
                    fetchCatalog(key, selectedDistrict, query);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${selectedCategory === key ? "bg-[#ECFDF5] text-[#0B5D47]" : "bg-[#F1F5F9] text-[#475569]"
                    }`}
                >
                  {val.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4">
                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] text-sm"
                >
                  <option value="">All 14 Kerala Districts</option>
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {lang === "ml" && d.name_ml ? `${d.name_ml} (${d.name_en})` : lang === "hi" && d.name_hi ? `${d.name_hi} (${d.name_en})` : d.name_en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-6 relative">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-3" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-[10px] border border-[#E2E8F0] bg-[#F8FAFC] text-sm"
                />
              </div>
              <button
                onClick={() => fetchCatalog(selectedCategory, selectedDistrict, query)}
                className="md:col-span-2 bg-[#0B5D47] hover:bg-[#074434] text-white font-semibold text-sm rounded-[10px] px-4 py-2.5 cursor-pointer"
              >
                {t.searchBtn}
              </button>
            </div>
          </div>
        </div>
      </section>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-10 flex-1">
        {/* Sponsored Ad Banner (Explicitly Disclosed per Spec) */}
        {ads.length > 0 && (
          <section className="rounded-xl bg-[#FEF8EC] border border-[#C88A24] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11px] font-bold">
                  {t.sponsoredLabel}
                </span>
                <span className="text-xs text-[#64748B]">
                  Paid Project Promotion • Separate from Verified Organic Listings
                </span>
              </div>
              <h2 className="font-display font-semibold text-lg text-[#0F172A]">{ads[0].title}</h2>
              <p className="text-sm text-[#475569]">{ads[0].subtitle}</p>
            </div>
            <Link
              href="/properties/4"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[#C88A24] text-white text-sm font-semibold shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              Explore Project
            </Link>
          </section>
        )}

        {/* 5 Property Categories */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[#0F172A]">{t.categoriesTitle}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {Object.entries(t.categories).map(([key, val]) => (
              <button
                key={key}
                onClick={() => {
                  setSelectedCategory(key);
                  fetchCatalog(key, selectedDistrict, query);
                }}
                className={`text-left p-4 rounded-xl bg-white border transition shadow-xs cursor-pointer ${selectedCategory === key
                  ? "border-[#0B5D47] ring-2 ring-[#ECFDF5]"
                  : "border-[#E2E8F0] hover:border-[#0B5D47]"
                  }`}
              >
                <div className="font-display font-semibold text-[#0B5D47]">{val.label}</div>
                <div className="text-xs text-[#475569] mt-1">{val.desc}</div>
              </button>
            ))}
          </div>
        </section>

        {/* Admin-Approved Listings Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-[#0F172A]">{t.featuredTitle}</h2>
            <span className="text-xs font-medium text-[#64748B]">{properties.length} Approved Results</span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-72 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
              ))}
            </div>
          ) : properties.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-[#E2E8F0] text-center text-sm text-[#475569]">
              No published properties match your filter yet. Start the Django backend (`runserver`) or clear filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {properties.map((p) => {
                const loc = pickLocalized(p);
                const cover = p.images?.find((img) => img.is_primary) || p.images?.[0];
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative h-48 bg-gradient-to-br from-[#D9ECE5] to-[#ECFDF5] overflow-hidden">
                        {cover && (
                          <img
                            src={cover.image_url}
                            alt={loc?.title || "Kerala property"}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute top-3 left-3 flex items-center gap-2">
                          {p.k_rera_number && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5]/95 text-[#0B5D47] text-[11px] font-semibold shadow-xs">
                              K-RERA Verified
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DCFCE7]/95 text-[#15803D] text-[11px] font-semibold shadow-xs">
                            <CheckCircle2 className="w-3 h-3" />
                            Published
                          </span>
                        </div>
                      </div>
                      <div className="p-4 space-y-2">
                        <div className="font-display text-xl font-bold text-[#0B5D47]">{formatINR(p.price_inr)}</div>
                        <h3 className="font-display font-semibold text-base text-[#0F172A] line-clamp-1">
                          {loc?.title || `Property #${p.id}`}
                        </h3>
                        <div className="flex items-center gap-1 text-xs text-[#475569]">
                          <MapPin className="w-3.5 h-3.5 text-[#64748B]" />
                          <span>
                            {p.locality_name ? `${p.locality_name}, ` : ""}
                            {p.district_name}
                          </span>
                        </div>
                        <div className="text-[11px] font-medium text-[#64748B]">
                          {p.category} • {p.transaction_type}
                          {p.area_sqft ? ` • ${p.area_sqft} sq.ft` : ""}
                          {p.plot_cents ? ` • ${p.plot_cents} Cents` : ""}
                        </div>
                      </div>
                    </div>
                    <div className="px-4 pb-4">
                      <Link
                        href={`/properties/${p.id}`}
                        className="block w-full text-center py-2.5 rounded-[10px] bg-[#0B5D47] hover:bg-[#074434] text-white text-sm font-semibold"
                      >
                        {t.enquireVisit}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
