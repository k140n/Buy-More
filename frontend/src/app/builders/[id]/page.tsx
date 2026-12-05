"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  ArrowLeft,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { PropertyItem } from "@/app/page";
import { BuilderProject } from "@/components/BuilderInventoryPanel";
import { Navbar } from "@/components/Navbar";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatINR } from "@/lib/i18n";

interface OrganizationProfile {
  id: number;
  name: string;
  org_type: string;
  k_rera_reg_no: string;
  gstin: string;
  logo_url: string;
  banner_url: string;
  tagline: string;
  bio: string;
  established_year: number | null;
  completed_projects_count: number;
  ongoing_projects_count: number;
  total_sqft_delivered: string;
  certifications: string[];
  operating_districts: string[];
  office_address: string;
  public_phone: string;
  public_email: string;
  website_url: string;
  is_verified: boolean;
}

interface BuilderStorefrontResponse {
  organization: OrganizationProfile;
  listings: PropertyItem[];
  projects: BuilderProject[];
}

function BuilderStorefrontContent() {
  const params = useParams<{ id: string }>();
  const { lang } = useAuth();
  const [data, setData] = useState<BuilderStorefrontResponse | null>(null);
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<BuilderStorefrontResponse>(`/builders/${params.id}/`)
      .then(setData)
      .catch((err) => setError((err as Error).message));
  }, [params.id]);

  const org = data?.organization;
  const listings = data?.listings || [];
  const projects = data?.projects || [];
  const filteredListings = catFilter === "ALL" ? listings : listings.filter((l) => l.category === catFilter);
  const yearsExp =
    org?.established_year && org.established_year > 1900
      ? Math.max(1, new Date().getFullYear() - org.established_year)
      : null;

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B5D47] hover:underline">
          <ArrowLeft className="w-4 h-4" />
          Back to Kerala Marketplace
        </Link>

        {error && (
          <div className="p-5 rounded-2xl bg-[#FEE2E2] border border-[#FCA5A5] text-sm text-[#B91C1C]">
            {error}
          </div>
        )}

        {!data && !error && (
          <div className="p-8 text-sm text-[#475569]">Loading developer profile...</div>
        )}

        {org && (
          <>
            {/* Hero Banner & Brand Identity */}
            <section className="bg-white rounded-3xl border border-[#E2E8F0] overflow-hidden shadow-xs">
              <div className="h-44 sm:h-56 bg-gradient-to-r from-[#074434] via-[#0B5D47] to-[#0F766E] relative">
                {org.banner_url && (
                  <img
                    src={org.banner_url}
                    alt={org.name}
                    className="w-full h-full object-cover opacity-45"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
                <div className="absolute bottom-5 left-6 right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white text-[#0B5D47] flex items-center justify-center font-display font-bold text-2xl shadow-md shrink-0 overflow-hidden border-2 border-white">
                      {org.logo_url ? (
                        <img src={org.logo_url} alt={org.name} className="w-full h-full object-cover" />
                      ) : (
                        org.name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        {org.is_verified && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[11px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            Verified {org.org_type === "BUILDER" ? "Developer" : "Agency"}
                          </span>
                        )}
                        {org.k_rera_reg_no && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/90 text-[#0B5D47] text-[11px] font-bold">
                            <ShieldCheck className="w-3 h-3" />
                            {org.k_rera_reg_no}
                          </span>
                        )}
                      </div>
                      <h1 className="font-display text-2xl sm:text-3xl font-bold">{org.name}</h1>
                      {org.tagline && <p className="text-xs sm:text-sm text-white/90 mt-0.5">{org.tagline}</p>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Credibility Stats Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] bg-white">
                <div className="p-4 sm:p-5">
                  <div className="text-[11px] font-semibold text-[#64748B] uppercase">Experience</div>
                  <div className="font-display text-xl font-bold text-[#0F172A] mt-0.5">
                    {yearsExp ? `${yearsExp}+ Years` : "Established"}
                  </div>
                  {org.established_year && (
                    <div className="text-[11px] text-[#64748B]">Since {org.established_year}</div>
                  )}
                </div>
                <div className="p-4 sm:p-5">
                  <div className="text-[11px] font-semibold text-[#64748B] uppercase">Completed Projects</div>
                  <div className="font-display text-xl font-bold text-[#0B5D47] mt-0.5">
                    {org.completed_projects_count || 0}
                  </div>
                  {org.total_sqft_delivered && (
                    <div className="text-[11px] text-[#64748B]">{org.total_sqft_delivered} delivered</div>
                  )}
                </div>
                <div className="p-4 sm:p-5">
                  <div className="text-[11px] font-semibold text-[#64748B] uppercase">Ongoing Projects</div>
                  <div className="font-display text-xl font-bold text-[#0F172A] mt-0.5">
                    {org.ongoing_projects_count || projects.length}
                  </div>
                  <div className="text-[11px] text-[#64748B]">K-RERA compliant</div>
                </div>
                <div className="p-4 sm:p-5">
                  <div className="text-[11px] font-semibold text-[#64748B] uppercase">Live Listings</div>
                  <div className="font-display text-xl font-bold text-[#0B5D47] mt-0.5">{listings.length}</div>
                  <div className="text-[11px] text-[#64748B]">Admin verified</div>
                </div>
              </div>
            </section>

            {/* About, Certifications & Contact */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-8 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#0F172A]">About {org.name}</h2>
                <p className="text-sm text-[#334155] leading-relaxed">
                  {org.bio ||
                    `${org.name} is a K-RERA registered real estate organization operating in Kerala.`}
                </p>

                {org.certifications && org.certifications.length > 0 && (
                  <div className="pt-2">
                    <div className="text-xs font-semibold text-[#64748B] mb-2">Certifications &amp; Memberships</div>
                    <div className="flex flex-wrap gap-2">
                      {org.certifications.map((c) => (
                        <span
                          key={c}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] text-[#0B5D47] text-xs font-semibold"
                        >
                          <Award className="w-3.5 h-3.5" />
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {org.operating_districts && org.operating_districts.length > 0 && (
                  <div className="pt-2">
                    <div className="text-xs font-semibold text-[#64748B] mb-2">Operating Across Kerala</div>
                    <div className="flex flex-wrap gap-2">
                      {org.operating_districts.map((d) => (
                        <span
                          key={d}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F1F5F9] text-[#334155] text-xs font-medium"
                        >
                          <MapPin className="w-3 h-3 text-[#0B5D47]" />
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-3.5">
                <h2 className="font-display font-bold text-base text-[#0F172A] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0B5D47]" />
                  Office &amp; Sales Contact
                </h2>
                {org.office_address && (
                  <div className="flex items-start gap-2.5 text-xs text-[#475569]">
                    <MapPin className="w-4 h-4 text-[#0B5D47] shrink-0 mt-0.5" />
                    <span>{org.office_address}</span>
                  </div>
                )}
                {org.public_phone && (
                  <div className="flex items-center gap-2.5 text-xs text-[#0F172A] font-semibold">
                    <Phone className="w-4 h-4 text-[#0B5D47] shrink-0" />
                    <a href={`tel:${org.public_phone}`} className="hover:underline">
                      {org.public_phone}
                    </a>
                  </div>
                )}
                {org.public_email && (
                  <div className="flex items-center gap-2.5 text-xs text-[#0F172A]">
                    <Mail className="w-4 h-4 text-[#0B5D47] shrink-0" />
                    <a href={`mailto:${org.public_email}`} className="hover:underline">
                      {org.public_email}
                    </a>
                  </div>
                )}
                {org.website_url && (
                  <div className="flex items-center gap-2.5 text-xs text-[#0B5D47] font-semibold">
                    <Globe className="w-4 h-4 shrink-0" />
                    <a
                      href={org.website_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      Official Website <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
                {org.gstin && (
                  <div className="pt-2 border-t border-[#E2E8F0] text-[11px] text-[#64748B]">
                    GSTIN: <span className="font-mono">{org.gstin}</span>
                  </div>
                )}
              </aside>
            </div>

            {/* Ongoing Builder Projects & Live Unit Summary */}
            {projects.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-display font-bold text-xl text-[#0F172A]">
                  Ongoing Projects &amp; Live Unit Availability ({projects.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {projects.map((p) => (
                    <div key={p.id} className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display font-bold text-base text-[#0F172A]">{p.name}</h3>
                          <p className="text-xs text-[#64748B]">
                            {p.locality_name}
                            {p.district_name ? `, ${p.district_name}` : ""}
                          </p>
                        </div>
                        {p.k_rera_project_id && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0B5D47] text-[11px] font-semibold">
                            {p.k_rera_project_id}
                          </span>
                        )}
                      </div>
                      {p.possession_date && (
                        <div className="inline-flex items-center gap-1.5 text-xs text-[#475569]">
                          <Calendar className="w-3.5 h-3.5 text-[#0B5D47]" />
                          Possession: <strong>{p.possession_date}</strong>
                        </div>
                      )}
                      {p.summary && (
                        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span className="px-2.5 py-1 rounded-full bg-[#F0FDF4] text-[#15803D]">
                            Available: {p.summary.AVAILABLE ?? 0}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-[#FFFBEB] text-[#B45309]">
                            On Hold: {p.summary.ON_HOLD ?? 0}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1D4ED8]">
                            Booked: {p.summary.BOOKED ?? 0}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#475569]">
                            Sold: {p.summary.SOLD ?? 0}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Published Listings by This Organization */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display font-bold text-xl text-[#0F172A]">
                  Verified Listings by {org.name} ({filteredListings.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {["ALL", "PROJECTS", "RESIDENTIAL", "COMMERCIAL", "LAND", "RENTAL"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCatFilter(cat)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        catFilter === cat
                          ? "bg-[#0B5D47] text-white"
                          : "bg-white border border-[#E2E8F0] text-[#475569] hover:border-[#0B5D47]"
                      }`}
                    >
                      {cat === "ALL" ? "All" : cat}
                    </button>
                  ))}
                </div>
              </div>

              {filteredListings.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center text-xs text-[#64748B]">
                  No published listings in this category.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredListings.map((item) => {
                    const loc =
                      item.localized_contents.find((c) => c.language === lang) || item.localized_contents[0];
                    const cover = item.images?.find((img) => img.is_primary) || item.images?.[0];
                    return (
                      <Link
                        key={item.id}
                        href={`/properties/${item.id}`}
                        className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden hover:border-[#0B5D47] hover:shadow-md transition"
                      >
                        <div className="h-48 bg-[#ECFDF5] relative overflow-hidden">
                          {cover && (
                            <img
                              src={cover.image_url}
                              alt={loc?.title || "Property"}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-white/95 text-[11px] font-bold text-[#0B5D47]">
                            {item.category}
                          </span>
                        </div>
                        <div className="p-4 space-y-1.5">
                          <div className="font-display text-lg font-bold text-[#0B5D47]">
                            {formatINR(item.price_inr)}
                          </div>
                          <h3 className="font-display font-semibold text-sm text-[#0F172A] line-clamp-1">
                            {loc?.title || `Property #${item.id}`}
                          </h3>
                          <p className="text-xs text-[#64748B]">
                            {item.locality_name ? `${item.locality_name}, ` : ""}
                            {item.district_name}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default function BuilderStorefrontPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[#475569]">Loading developer profile...</div>}>
      <BuilderStorefrontContent />
    </Suspense>
  );
}

