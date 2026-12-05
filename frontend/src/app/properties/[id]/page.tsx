"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarCheck,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Heart,
  Layers,
  MapPin,
  Maximize2,
  MessageSquare,
  Navigation,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PropertyFinancialTools } from "@/components/PropertyFinancialTools";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatINR, Lang } from "@/lib/i18n";
import { PropertyItem } from "@/app/page";

function PropertyDetailContent() {
  const params = useParams<{ id: string }>();
  const { user, lang } = useAuth();
  const [prop, setProp] = useState<PropertyItem | null>(null);
  const [similar, setSimilar] = useState<PropertyItem[]>([]);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [descLang, setDescLang] = useState<Lang>(lang);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [message, setMessage] = useState("I would like to schedule a site visit this weekend.");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDescLang(lang);
  }, [lang]);

  useEffect(() => {
    apiFetch<PropertyItem>(`/properties/${params.id}/`)
      .then((data) => {
        setProp(data);
        apiFetch<{ results: PropertyItem[] }>(`/properties/?district=${data.district}`)
          .then((simRes) => {
            setSimilar((simRes.results || []).filter((x) => x.id !== data.id).slice(0, 3));
          })
          .catch(() => {});
      })
      .catch(() => setErrorMsg("Property not found or not yet published."));
  }, [params.id]);

  const sendEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setErrorMsg(null);
    if (!user) {
      setErrorMsg("Please sign in first (you can use the demo Buyer account on /login) to send an OTP-verified enquiry.");
      return;
    }
    try {
      await apiFetch("/enquiries/", {
        method: "POST",
        body: JSON.stringify({
          property: prop?.id,
          buyer_name: buyerName || user.first_name || user.username,
          buyer_phone: buyerPhone || user.phone || "+91 9847111210",
          message,
        }),
      });
      setStatusMsg(
        "Enquiry sent! Your contact details are stored securely and masked for the lister until they unlock them via their wallet."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to send enquiry.");
    }
  };

  if (!prop) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="max-w-5xl mx-auto p-8 text-sm text-[#475569]">{errorMsg || "Loading property..."}</div>
      </div>
    );
  }

  const activeContent =
    prop.localized_contents.find((c) => c.language === descLang) ||
    prop.localized_contents.find((c) => c.language === "en") ||
    prop.localized_contents[0];

  const priceNum = parseFloat(prop.price_inr) || 0;
  const perSqft = prop.area_sqft ? Math.round(priceNum / prop.area_sqft) : null;
  const perCent = prop.plot_cents && parseFloat(prop.plot_cents) > 0 ? priceNum / parseFloat(prop.plot_cents) : null;

  const shareText = encodeURIComponent(
    `Check out this verified property on KeraNivas: ${activeContent?.title} (${formatINR(prop.price_inr)}) in ${prop.district_name}`
  );

  const specRows = [
    { label: "Category & Type", value: `${prop.category} • ${prop.transaction_type}` },
    { label: "Built-up Area", value: prop.area_sqft ? `${prop.area_sqft.toLocaleString("en-IN")} sq.ft` : "—" },
    { label: "Land Area", value: prop.plot_cents ? `${prop.plot_cents} Cents` : "—" },
    { label: "Configuration", value: prop.bedrooms ? `${prop.bedrooms} BHK • ${prop.bathrooms || prop.bedrooms} Bath` : "Commercial / Plot" },
    { label: "Furnishing", value: prop.furnishing || "Semi-Furnished" },
    { label: "Facing", value: prop.facing || "East" },
    { label: "Floor Info", value: prop.floor_info || "—" },
    { label: "Possession", value: prop.possession_status || "Ready to Move" },
    { label: "Parking", value: prop.parking_count ? `${prop.parking_count} Covered/Reserved` : "Street / Open" },
    { label: "Road Frontage", value: prop.road_width_ft ? `${prop.road_width_ft} ft Wide Road` : "Paved Access" },
    { label: "Property Age", value: prop.property_age || "New" },
    { label: "Local Governance", value: [prop.local_body_name, prop.taluk_name, prop.pincode].filter(Boolean).join(" • ") || prop.district_name },
  ];

  const hasCoords = typeof prop.lat === "number" && typeof prop.lng === "number";
  const osmBbox = hasCoords
    ? `${(prop.lng! - 0.012).toFixed(5)},${(prop.lat! - 0.008).toFixed(5)},${(prop.lng! + 0.012).toFixed(5)},${(prop.lat! + 0.008).toFixed(5)}`
    : "";

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0B5D47] hover:underline">
            <ArrowLeft className="w-4 h-4" /> Back to Kerala Listings
          </Link>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSaved(!saved)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold cursor-pointer ${
                saved ? "bg-[#FEE2E2] border-[#B91C1C] text-[#B91C1C]" : "bg-white border-[#E2E8F0] text-[#475569]"
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${saved ? "fill-[#B91C1C]" : ""}`} />
              {saved ? "Saved" : "Save"}
            </button>
            <a
              href={`https://wa.me/?text=${shareText}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0B5D47] hover:border-[#0B5D47]"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share on WhatsApp
            </a>
          </div>
        </div>

        <div className="space-y-6">
          <div className="space-y-6">
            {prop.status !== "PUBLISHED" && (
              <div className="p-3.5 rounded-xl bg-[#FEF8EC] border border-[#C88A24] text-[#B45309] text-xs font-semibold">
                Preview Mode — Status: {prop.status.replace(/_/g, " ")}. This listing is only visible to you and Admin until published.
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {prop.status === "PUBLISHED" ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#DCFCE7] text-[#15803D] text-xs font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Admin Approved &amp; Published
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-semibold">
                  {prop.status.replace(/_/g, " ")}
                </span>
              )}
              <span className="px-3 py-1 rounded-full bg-[#F1F5F9] text-[#475569] text-xs font-semibold">
                Freehold Ownership Verified
              </span>
            </div>

            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
                {activeContent?.title || `Property #${prop.id}`}
              </h1>
              <div className="flex items-center gap-1.5 text-sm text-[#475569] mt-1.5">
                <MapPin className="w-4 h-4 text-[#0B5D47]" />
                <span>
                  Kerala &gt; {prop.district_name}
                  {prop.taluk_name ? ` > ${prop.taluk_name}` : ""}
                  {prop.locality_name ? ` > ${prop.locality_name}` : ""}
                  {prop.pincode ? ` (${prop.pincode})` : ""}
                </span>
              </div>
            </div>

            {/* Key Highlight Pills */}
            <div className="flex flex-wrap gap-2">
              {prop.furnishing && prop.furnishing !== "N/A (Land)" && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0F172A]">
                  <Sparkles className="w-3.5 h-3.5 text-[#C88A24]" /> {prop.furnishing}
                </span>
              )}
              {prop.facing && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0F172A]">
                  <Compass className="w-3.5 h-3.5 text-[#0B5D47]" /> {prop.facing} Facing
                </span>
              )}
              {prop.possession_status && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0F172A]">
                  <Layers className="w-3.5 h-3.5 text-[#0B5D47]" /> {prop.possession_status}
                </span>
              )}
              {prop.parking_count ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0F172A]">
                  <Car className="w-3.5 h-3.5 text-[#0B5D47]" /> {prop.parking_count} Parking
                </span>
              ) : null}
            </div>

            {/* Interactive Photo Gallery */}
            <div className="space-y-3">
              <div className="h-80 sm:h-[440px] rounded-2xl bg-gradient-to-br from-[#D9ECE5] to-[#ECFDF5] border border-[#E2E8F0] overflow-hidden relative">
                {prop.images && prop.images.length > 0 ? (
                  <>
                    <img
                      src={prop.images[activeImageIdx]?.image_url || prop.images[0].image_url}
                      alt={activeContent?.title || "Property photo"}
                      onClick={() => setLightboxOpen(true)}
                      className="w-full h-full object-cover cursor-zoom-in"
                    />
                    {prop.k_rera_number && (
                      <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/70 backdrop-blur-xs text-white text-xs font-semibold shadow-sm">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
                        K-RERA: {prop.k_rera_number}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      title="View Fullscreen"
                      className="absolute top-3 right-3 p-2 rounded-full bg-black/55 hover:bg-black/75 text-white transition cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                    {prop.images.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const total = prop.images?.length || 1;
                            setActiveImageIdx((idx) => (idx - 1 + total) % total);
                          }}
                          aria-label="Previous photo"
                          className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/55 hover:bg-black/80 text-white shadow-md transition cursor-pointer"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const total = prop.images?.length || 1;
                            setActiveImageIdx((idx) => (idx + 1) % total);
                          }}
                          aria-label="Next photo"
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/55 hover:bg-black/80 text-white shadow-md transition cursor-pointer"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/50 backdrop-blur-xs">
                          {prop.images.map((img, idx) => (
                            <button
                              type="button"
                              key={img.id}
                              onClick={() => setActiveImageIdx(idx)}
                              aria-label={`View photo ${idx + 1}`}
                              className={`h-2 rounded-full transition-all cursor-pointer ${
                                activeImageIdx === idx ? "w-5 bg-white" : "w-2 bg-white/60 hover:bg-white/90"
                              }`}
                            />
                          ))}
                        </div>
                      </>
                    )}
                    {prop.images[activeImageIdx]?.caption && (
                      <div className="absolute bottom-3 left-3 px-3 py-1 rounded-full bg-black/60 text-white text-xs">
                        {prop.images[activeImageIdx].caption}
                      </div>
                    )}
                    <div className="absolute bottom-3 right-3 px-3 py-1 rounded-full bg-black/60 text-white text-xs font-semibold">
                      {activeImageIdx + 1} / {prop.images.length} Photos
                    </div>
                  </>
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#074434] font-display font-semibold">
                    Verified Property Gallery &amp; Floor Plan Preview
                  </div>
                )}
              </div>
              {prop.images && prop.images.length > 1 && (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {prop.images.map((img, idx) => (
                    <button
                      key={img.id}
                      onClick={() => setActiveImageIdx(idx)}
                      className={`w-24 h-16 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                        activeImageIdx === idx ? "border-[#0B5D47]" : "border-[#E2E8F0] opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img src={img.image_url} alt={img.caption || "Thumbnail"} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Full-Width Price & Send Enquiry Card (Directly Below Photo) */}
            <section id="enquiry-box" className="bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <div className="font-display text-3xl font-bold text-[#0B5D47]">
                    {formatINR(prop.price_inr)}
                    {prop.transaction_type === "RENT" ? <span className="text-sm font-medium text-[#475569]"> / mo</span> : null}
                  </div>
                  <div className="text-xs font-semibold text-[#475569] mt-1">
                    {perSqft ? `₹${perSqft.toLocaleString("en-IN")} / sq.ft` : ""}
                    {perSqft && perCent ? " • " : ""}
                    {perCent ? `${formatINR(perCent)} / Cent` : ""}
                    {(perSqft || perCent) ? " • " : ""}
                    {prop.category} • {prop.transaction_type}
                    {prop.area_sqft ? ` • ${prop.area_sqft} sq.ft` : ""}
                    {prop.plot_cents ? ` • ${prop.plot_cents} Cents` : ""}
                  </div>
                </div>

                <div className="px-4 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs space-y-0.5 sm:text-right">
                  <div className="font-semibold text-[#0F172A]">
                    Listed by:{" "}
                    {prop.organization ? (
                      <Link
                        href={`/builders/${prop.organization}`}
                        className="text-[#0B5D47] hover:underline inline-flex items-center gap-1"
                      >
                        {prop.organization_name || prop.owner_name}
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    ) : (
                      prop.organization_name || prop.owner_name
                    )}
                  </div>
                  <div className="text-[#475569]">Ownership declaration &amp; verification completed</div>
                </div>
              </div>

              {prop.status === "PUBLISHED" ? (
                <form onSubmit={sendEnquiry} className="space-y-3">
                  <h3 className="font-display font-semibold text-sm flex items-center gap-1.5">
                    <CalendarCheck className="w-4 h-4 text-[#0B5D47]" />
                    Send Enquiry / Book Site Visit
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
                    <input
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      placeholder={user?.first_name || "Your Full Name"}
                      className="md:col-span-3 px-3 py-2.5 rounded-[10px] border border-[#E2E8F0] text-sm"
                    />
                    <input
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      placeholder={user?.phone || "+91 98470 00000"}
                      className="md:col-span-3 px-3 py-2.5 rounded-[10px] border border-[#E2E8F0] text-sm"
                    />
                    <input
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="I would like to schedule a site visit this weekend."
                      className="md:col-span-4 px-3 py-2.5 rounded-[10px] border border-[#E2E8F0] text-sm"
                    />
                    <button
                      type="submit"
                      className="md:col-span-2 py-2.5 px-4 rounded-[10px] bg-[#0B5D47] hover:bg-[#074434] text-white text-sm font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-4 h-4 shrink-0" />
                      <span>Submit</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#475569]">
                  Public enquiries are disabled while this listing is in <strong>{prop.status}</strong> status.
                </div>
              )}

              {statusMsg && (
                <div className="p-3 rounded-lg bg-[#DCFCE7] text-[#15803D] text-xs font-medium">{statusMsg}</div>
              )}
              {errorMsg && (
                <div className="p-3 rounded-lg bg-[#FEE2E2] text-[#B91C1C] text-xs font-medium">{errorMsg}</div>
              )}
            </section>

            {/* Overview & Kerala Specifications Matrix */}
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <h2 className="font-display font-semibold text-lg">Property Specifications &amp; Legal Overview</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {specRows.map((row) => (
                  <div key={row.label} className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[11px] font-medium text-[#64748B]">{row.label}</div>
                    <div className="text-xs sm:text-sm font-semibold text-[#0F172A] mt-0.5">{row.value}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Live Builder Project Unit Availability Matrix */}
            {prop.project_inventory && prop.project_inventory.buildings.length > 0 && (
              <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-semibold text-lg text-[#0F172A]">
                      Live Tower &amp; Unit Availability
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {prop.project_inventory.name} • {prop.project_inventory.k_rera_project_id}
                      {prop.project_inventory.possession_date
                        ? ` • Possession: ${prop.project_inventory.possession_date}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                    <span className="px-2.5 py-1 rounded-full bg-[#F0FDF4] text-[#15803D]">
                      Available: {prop.project_inventory.summary?.AVAILABLE ?? 0}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#FFFBEB] text-[#B45309]">
                      On Hold: {prop.project_inventory.summary?.ON_HOLD ?? 0}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1D4ED8]">
                      Booked: {prop.project_inventory.summary?.BOOKED ?? 0}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#475569]">
                      Sold: {prop.project_inventory.summary?.SOLD ?? 0}
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  {prop.project_inventory.buildings.map((b) => (
                    <div key={b.id} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 space-y-3">
                      <div className="text-sm font-bold text-[#0B5D47]">{b.name}</div>
                      {b.floors.map((fl) => (
                        <div key={fl.id} className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E2E8F0]/70">
                          <span className="w-20 text-xs font-semibold text-[#475569] shrink-0">
                            Floor {fl.floor_number}
                          </span>
                          {fl.units.map((u) => {
                            const isAvail = u.status === "AVAILABLE";
                            const style =
                              u.status === "AVAILABLE"
                                ? "border-[#86EFAC] bg-[#F0FDF4] text-[#15803D] hover:border-[#0B5D47] cursor-pointer"
                                : u.status === "ON_HOLD"
                                  ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                                  : u.status === "BOOKED"
                                    ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                                    : "border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B] opacity-75";
                            return (
                              <button
                                key={u.id}
                                type="button"
                                disabled={!isAvail}
                                onClick={() => {
                                  setMessage(
                                    `I am interested in Unit ${u.unit_code} (${b.name}, Floor ${fl.floor_number}, ${u.bhk_label}, ${u.area_sqft} sq.ft, ${formatINR(u.price_inr)}). Please share floor plan & availability.`
                                  );
                                  document.getElementById("enquiry-box")?.scrollIntoView({ behavior: "smooth" });
                                }}
                                title={isAvail ? "Click to enquire about this unit" : `Unit ${u.unit_code} is ${u.status}`}
                                className={`px-3 py-2 rounded-xl border text-xs text-left transition ${style}`}
                              >
                                <div className="font-bold">
                                  {u.unit_code} • {formatINR(u.price_inr)}
                                </div>
                                <div className="text-[11px] opacity-90">
                                  {u.bhk_label} • {u.area_sqft} sq.ft • {u.status}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Tip: Click any <strong>AVAILABLE</strong> unit to pre-fill an enquiry for that specific flat.
                </p>
              </section>
            )}

            {/* Multilingual Descriptions (Preserving User Original Text) */}
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display font-semibold text-lg">
                  Property Description (Original Text Preserved)
                </h2>
                <div className="inline-flex gap-1 bg-[#F1F5F9] p-1 rounded-full">
                  {(["en", "ml", "hi"] as Lang[]).map((l) => (
                    <button
                      key={l}
                      onClick={() => setDescLang(l)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        descLang === l ? "bg-white text-[#0B5D47]" : "text-[#475569]"
                      }`}
                    >
                      {l === "en" ? "English" : l === "ml" ? "മലയാളം" : "हिन्दी"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-sm leading-relaxed text-[#334155]">
                {activeContent?.description || "No localized description submitted in this language yet."}
              </p>
            </section>

            {/* Amenities & Kerala Utilities */}
            {prop.amenities && prop.amenities.length > 0 && (
              <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
                <h2 className="font-display font-semibold text-lg">Amenities &amp; Utilities</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {prop.amenities.map((am) => (
                    <div key={am} className="flex items-center gap-2 p-3 rounded-xl bg-[#ECFDF5]/60 border border-[#0B5D47]/15 text-xs font-semibold text-[#074434]">
                      <CheckCircle2 className="w-4 h-4 text-[#0B5D47] shrink-0" />
                      <span>{am}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Location Map & Nearby Landmarks */}
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display font-semibold text-lg flex items-center gap-2">
                  <Navigation className="w-5 h-5 text-[#0B5D47]" />
                  Location &amp; Nearby Landmarks
                </h2>
                {hasCoords && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${prop.lat},${prop.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5D47] hover:underline"
                  >
                    Open in Google Maps <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {hasCoords && (
                <div className="rounded-xl overflow-hidden border border-[#E2E8F0] h-64 bg-[#F1F5F9]">
                  <iframe
                    title="Property Location Map"
                    className="w-full h-full border-0"
                    src={`https://www.openstreetmap.org/export/embed.html?bbox=${osmBbox}&layer=mapnik&marker=${prop.lat},${prop.lng}`}
                  />
                </div>
              )}

              {prop.nearby_landmarks && prop.nearby_landmarks.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {prop.nearby_landmarks.map((lm) => (
                    <div key={lm.name} className="flex items-center justify-between p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                      <span className="font-semibold text-[#0F172A]">{lm.name}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0B5D47] font-bold">
                        {lm.distance}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Interactive EMI & Kerala Stamp Duty Estimator */}
            {prop.transaction_type === "SALE" && priceNum > 0 && (
              <PropertyFinancialTools priceInr={priceNum} />
            )}
          </div>
        </div>

        {/* Similar Properties in the same District */}
        {similar.length > 0 && (
          <section className="space-y-4 pt-4 border-t border-[#E2E8F0]">
            <h2 className="font-display text-xl font-bold text-[#0F172A]">
              Similar Verified Properties in {prop.district_name}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {similar.map((item) => {
                const loc = item.localized_contents.find((c) => c.language === descLang) || item.localized_contents[0];
                const cover = item.images?.find((img) => img.is_primary) || item.images?.[0];
                return (
                  <Link
                    key={item.id}
                    href={`/properties/${item.id}`}
                    className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden hover:border-[#0B5D47] transition"
                  >
                    <div className="h-40 bg-[#ECFDF5] overflow-hidden">
                      {cover && <img src={cover.image_url} alt={loc?.title || "Property"} className="w-full h-full object-cover" />}
                    </div>
                    <div className="p-4 space-y-1">
                      <div className="font-display font-bold text-[#0B5D47]">{formatINR(item.price_inr)}</div>
                      <div className="font-display font-semibold text-sm text-[#0F172A] line-clamp-1">
                        {loc?.title || `Property #${item.id}`}
                      </div>
                      <div className="text-xs text-[#475569]">
                        {item.locality_name ? `${item.locality_name}, ` : ""}{item.district_name}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {lightboxOpen && prop.images && prop.images.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          {prop.images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const total = prop.images?.length || 1;
                  setActiveImageIdx((idx) => (idx - 1 + total) % total);
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/15 hover:bg-white/30 text-white cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const total = prop.images?.length || 1;
                  setActiveImageIdx((idx) => (idx + 1) % total);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/15 hover:bg-white/30 text-white cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}
          <div className="max-w-5xl max-h-[85vh] flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={prop.images[activeImageIdx]?.image_url || prop.images[0].image_url}
              alt={activeContent?.title || "Property photo"}
              className="max-h-[78vh] w-auto rounded-xl object-contain"
            />
            <div className="text-xs text-white/80">
              {prop.images[activeImageIdx]?.caption ? `${prop.images[activeImageIdx].caption} • ` : ""}
              {activeImageIdx + 1} / {prop.images.length}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PropertyDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[#475569]">Loading property...</div>}>
      <PropertyDetailContent />
    </Suspense>
  );
}
