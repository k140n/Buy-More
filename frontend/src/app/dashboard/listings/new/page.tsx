"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  FileText,
  MapPin,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { DistrictItem, KeralaLocationSection } from "@/components/KeralaLocationSection";
import { Navbar } from "@/components/Navbar";
import { apiFetch, apiUpload } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatINR, formatIndianInput, Lang } from "@/lib/i18n";

interface NearbyLandmark {
  name: string;
  distance_km: string;
  type: string;
}

const CATEGORIES = [
  { value: "RESIDENTIAL", label: "Residential" },
  { value: "COMMERCIAL", label: "Commercial" },
  { value: "LAND", label: "Land & Plots" },
  { value: "PROJECTS", label: "Builder Project" },
  { value: "RENTAL", label: "Rental" },
];

const TRANSACTION_TYPES = [
  { value: "SALE", label: "For Sale" },
  { value: "RENT", label: "For Rent / Lease" },
];

const DOC_TYPES = [
  { value: "ENCUMBRANCE_CERT", label: "Encumbrance Certificate (EC)" },
  { value: "K_RERA_CERT", label: "K-RERA Registration Certificate" },
  { value: "OWNERSHIP_DEED", label: "Ownership / Title Deed" },
  { value: "SURVEY_SKETCH", label: "Survey Sketch / Location Plan" },
  { value: "TAX_RECEIPT", label: "Land / Building Tax Receipt" },
  { value: "OTHER", label: "Other Supporting Document" },
];

const STANDARD_AMENITIES = [
  "24/7 Borewell & KWA Water",
  "100% Power Backup",
  "Covered Car Parking",
  "24x7 Security & CCTV",
  "Lift / Elevator",
  "Rainwater Harvesting",
  "Solar Water Heater",
  "Clubhouse & Gym",
  "Swimming Pool",
  "Children's Play Area",
  "EV Charging Point",
  "Gated Community",
  "Vastu Compliant",
  "Modular Kitchen",
];

function NewListingContent() {
  const router = useRouter();
  const { user, loading } = useAuth();

  const [districts, setDistricts] = useState<DistrictItem[]>([]);

  const [activeLang, setActiveLang] = useState<Lang>("en");
  const [titles, setTitles] = useState<Record<Lang, string>>({ en: "", ml: "", hi: "" });
  const [descriptions, setDescriptions] = useState<Record<Lang, string>>({ en: "", ml: "", hi: "" });

  // Location
  const [districtId, setDistrictId] = useState("");
  const [talukId, setTalukId] = useState("");
  const [localityId, setLocalityId] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");

  // Pricing & Category
  const [category, setCategory] = useState("RESIDENTIAL");
  const [transactionType, setTransactionType] = useState("SALE");
  const [priceInr, setPriceInr] = useState("");
  const [areaSqft, setAreaSqft] = useState("");
  const [plotCents, setPlotCents] = useState("");
  const [kRera, setKRera] = useState("");
  const [ownershipDeclared, setOwnershipDeclared] = useState(true);

  // Specifications
  const [bedrooms, setBedrooms] = useState("");
  const [bathrooms, setBathrooms] = useState("");
  const [furnishing, setFurnishing] = useState("");
  const [facing, setFacing] = useState("");
  const [possessionStatus, setPossessionStatus] = useState("");
  const [floorInfo, setFloorInfo] = useState("");
  const [parkingCount, setParkingCount] = useState("0");
  const [roadWidthFt, setRoadWidthFt] = useState("");
  const [propertyAge, setPropertyAge] = useState("");

  // Amenities & Landmarks
  const [amenities, setAmenities] = useState<string[]>([]);
  const [customAmenity, setCustomAmenity] = useState("");
  const [landmarks, setLandmarks] = useState<NearbyLandmark[]>([]);

  // Initial Photos & Verification Docs
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [pendingDocs, setPendingDocs] = useState<
    { doc_type: string; file: File | null; notes: string }[]
  >([{ doc_type: "ENCUMBRANCE_CERT", file: null, notes: "" }]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user) {
      apiFetch<DistrictItem[]>("/locations/districts/")
        .then(setDistricts)
        .catch(() => setDistricts([]));
    }
  }, [user, loading, router]);

  function toggleAmenity(item: string) {
    setAmenities((prev) => (prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]));
  }

  function addCustomAmenity() {
    const trimmed = customAmenity.trim();
    if (!trimmed) return;
    if (!amenities.includes(trimmed)) {
      setAmenities((prev) => [...prev, trimmed]);
    }
    setCustomAmenity("");
  }

  function addLandmarkRow() {
    setLandmarks((prev) => [...prev, { name: "", distance_km: "", type: "Landmark" }]);
  }

  function updateLandmark(idx: number, field: keyof NearbyLandmark, value: string) {
    setLandmarks((prev) => prev.map((lm, i) => (i === idx ? { ...lm, [field]: value } : lm)));
  }

  function removeLandmark(idx: number) {
    setLandmarks((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleCreate(submitForApproval: boolean) {
    setError(null);
    if (!districtId) {
      setError("Please select a Kerala District.");
      return;
    }
    if (!priceInr || Number(priceInr) <= 0) {
      setError("Please enter a valid Price in INR.");
      return;
    }
    if (!titles.en.trim()) {
      setError("Please enter an English listing title.");
      return;
    }
    if (!ownershipDeclared) {
      setError("Please confirm the ownership / marketing authorization declaration.");
      return;
    }

    setSubmitting(true);
    try {
      const localized_contents = (["en", "ml", "hi"] as Lang[])
        .filter((l) => titles[l].trim())
        .map((l) => ({
          language: l,
          title: titles[l].trim(),
          description: descriptions[l] || "",
        }));

      const cleanedLandmarks = landmarks
        .filter((l) => l.name.trim())
        .map((l) => ({
          name: l.name.trim(),
          distance_km: l.distance_km.trim() || "1.0",
          type: l.type.trim() || "Landmark",
        }));

      const created = await apiFetch<{ id: number }>("/properties/", {
        method: "POST",
        body: JSON.stringify({
          category,
          transaction_type: transactionType,
          district: Number(districtId),
          taluk: talukId ? Number(talukId) : null,
          locality: localityId ? Number(localityId) : null,
          address_line: addressLine,
          lat: lat ? Number(lat) : null,
          lng: lng ? Number(lng) : null,
          price_inr: priceInr,
          area_sqft: areaSqft ? Number(areaSqft) : null,
          plot_cents: plotCents || null,
          k_rera_number: kRera,
          ownership_declared: ownershipDeclared,
          bedrooms: bedrooms ? Number(bedrooms) : null,
          bathrooms: bathrooms ? Number(bathrooms) : null,
          furnishing,
          facing,
          possession_status: possessionStatus,
          floor_info: floorInfo,
          parking_count: parkingCount ? Number(parkingCount) : 0,
          road_width_ft: roadWidthFt ? Number(roadWidthFt) : null,
          property_age: propertyAge,
          amenities,
          nearby_landmarks: cleanedLandmarks,
          localized_contents,
          submit_for_approval: submitForApproval,
        }),
      });

      // Upload any selected gallery photos
      for (const file of photoFiles) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("caption", file.name.replace(/\.[^/.]+$/, ""));
        await apiUpload(`/properties/${created.id}/images/`, fd);
      }

      // Upload all selected verification documents
      for (const doc of pendingDocs) {
        if (!doc.file) continue;
        const fd = new FormData();
        fd.append("file", doc.file);
        fd.append("doc_type", doc.doc_type);
        fd.append("notes", doc.notes);
        await apiUpload(`/properties/${created.id}/documents/`, fd);
      }

      router.push(`/dashboard/listings/${created.id}/resubmit`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const isBuyerOnly = user && !["OWNER", "AGENT_BROKER", "BUILDER", "ADMIN"].includes(user.active_role);

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/dashboard?tab=listings"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
          {user && (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              Posting as {user.active_role}
            </span>
          )}
        </div>

        <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <h1 className="text-xl font-bold text-slate-900">Post New Property or Land</h1>
          <p className="mt-1 text-xs text-slate-700">
            Create a verified listing across Kerala&apos;s 14 districts. Submit for Admin verification or save as a Draft
            to finish later.
          </p>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
        )}

        {isBuyerOnly ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Buyer Account Cannot Post Listings</h2>
                <p className="mt-1 text-sm text-amber-900">
                  Each KeraNivas account has a single role. Sign in with an <strong>Owner</strong>,{" "}
                  <strong>Agent / Broker</strong>, or <strong>Builder</strong> account to post properties or land.
                </p>
                <Link
                  href="/login"
                  className="mt-4 inline-flex rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  Switch Account
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 1. Kerala Location & Map Pin-Drop */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
                <MapPin className="h-4 w-4 text-emerald-600" />
                1. Kerala Location &amp; Map Pin
              </h2>
              <KeralaLocationSection
                districts={districts}
                districtId={districtId}
                setDistrictId={setDistrictId}
                talukId={talukId}
                setTalukId={setTalukId}
                localityId={localityId}
                setLocalityId={setLocalityId}
                addressLine={addressLine}
                setAddressLine={setAddressLine}
                lat={lat}
                setLat={setLat}
                lng={lng}
                setLng={setLng}
              />
            </div>

            {/* 2. Pricing, Category & Specifications */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">2. Category, Pricing &amp; Specifications</h2>

              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Transaction Type *</label>
                  <select
                    value={transactionType}
                    onChange={(e) => setTransactionType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    {TRANSACTION_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Price (INR ₹) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatIndianInput(priceInr)}
                    onChange={(e) => setPriceInr(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="e.g. 1,50,00,000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  {priceInr && Number(priceInr) > 0 && (
                    <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                      = {formatINR(priceInr)}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Built-up Area (sq.ft)</label>
                  <input
                    type="number"
                    value={areaSqft}
                    onChange={(e) => setAreaSqft(e.target.value)}
                    placeholder="e.g. 1850"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Plot Area (Cents)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={plotCents}
                    onChange={(e) => setPlotCents(e.target.value)}
                    placeholder="e.g. 10.50"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">K-RERA Registration No.</label>
                  <input
                    value={kRera}
                    onChange={(e) => setKRera(e.target.value)}
                    placeholder="K-RERA/PRJ/..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <hr className="my-5 border-slate-100" />
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Bedrooms (BHK)</label>
                  <input
                    type="number"
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    placeholder="e.g. 3"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Bathrooms</label>
                  <input
                    type="number"
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                    placeholder="e.g. 3"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Furnishing</label>
                  <select
                    value={furnishing}
                    onChange={(e) => setFurnishing(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="">Select</option>
                    <option value="UNFURNISHED">Unfurnished</option>
                    <option value="SEMI_FURNISHED">Semi-Furnished</option>
                    <option value="FULLY_FURNISHED">Fully Furnished</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Facing</label>
                  <input
                    value={facing}
                    onChange={(e) => setFacing(e.target.value)}
                    placeholder="e.g. East Facing"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Possession Status</label>
                  <input
                    value={possessionStatus}
                    onChange={(e) => setPossessionStatus(e.target.value)}
                    placeholder="e.g. Ready to Move"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Floor Info</label>
                  <input
                    value={floorInfo}
                    onChange={(e) => setFloorInfo(e.target.value)}
                    placeholder="e.g. 4th of 8 Floors"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Car Parking Slots</label>
                  <input
                    type="number"
                    value={parkingCount}
                    onChange={(e) => setParkingCount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Road Width (ft)</label>
                  <input
                    type="number"
                    value={roadWidthFt}
                    onChange={(e) => setRoadWidthFt(e.target.value)}
                    placeholder="e.g. 20"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Property Age</label>
                  <input
                    value={propertyAge}
                    onChange={(e) => setPropertyAge(e.target.value)}
                    placeholder="e.g. New Construction"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* 3. Amenities */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">3. Amenities</h2>
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[...STANDARD_AMENITIES, ...amenities.filter((a) => !STANDARD_AMENITIES.includes(a))].map((item) => {
                  const checked = amenities.includes(item);
                  return (
                    <label
                      key={item}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                        checked
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAmenity(item)}
                        className="accent-emerald-600"
                      />
                      {item}
                    </label>
                  );
                })}
              </div>

              <div className="mt-4 flex gap-2">
                <input
                  value={customAmenity}
                  onChange={(e) => setCustomAmenity(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustomAmenity();
                    }
                  }}
                  placeholder="Add custom amenity (e.g. Canal Frontage)"
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={addCustomAmenity}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </div>

            {/* 4. Nearby Landmarks */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">4. Nearby Landmarks</h2>
                <button
                  type="button"
                  onClick={addLandmarkRow}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Landmark
                </button>
              </div>
              <div className="mt-4 space-y-2.5">
                {landmarks.length === 0 && (
                  <p className="text-xs text-slate-500">
                    Optional: Add nearby schools, hospitals, metro/rail stations, or IT parks.
                  </p>
                )}
                {landmarks.map((lm, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-6">
                    <input
                      value={lm.name}
                      onChange={(e) => updateLandmark(idx, "name", e.target.value)}
                      placeholder="Landmark Name"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-3"
                    />
                    <input
                      value={lm.distance_km}
                      onChange={(e) => updateLandmark(idx, "distance_km", e.target.value)}
                      placeholder="Distance (km)"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-1"
                    />
                    <input
                      value={lm.type}
                      onChange={(e) => updateLandmark(idx, "type", e.target.value)}
                      placeholder="Type"
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-1"
                    />
                    <button
                      type="button"
                      onClick={() => removeLandmark(idx)}
                      className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. Initial Photos & Verification Docs */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Camera className="h-4 w-4 text-emerald-600" />
                  5. Initial Photos &amp; Verification Documents (Optional)
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setPendingDocs((prev) => [...prev, { doc_type: "ENCUMBRANCE_CERT", file: null, notes: "" }])
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Document
                </button>
              </div>

              <div className="mt-4 space-y-5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Property Photos (Select one or more)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => setPhotoFiles(Array.from(e.target.files || []))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  {photoFiles.length > 0 && (
                    <p className="mt-1 text-[11px] text-emerald-700">{photoFiles.length} photo(s) selected</p>
                  )}
                </div>

                <div className="space-y-3">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <FileText className="h-3.5 w-3.5 text-emerald-600" />
                    Verification Documents (EC / K-RERA / Ownership Deed / Tax Receipt)
                  </label>
                  {pendingDocs.map((doc, idx) => (
                    <div key={idx} className="grid gap-2 sm:grid-cols-12">
                      <select
                        value={doc.doc_type}
                        onChange={(e) =>
                          setPendingDocs((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, doc_type: e.target.value } : d))
                          )
                        }
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-4"
                      >
                        {DOC_TYPES.map((d) => (
                          <option key={d.value} value={d.value}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        onChange={(e) =>
                          setPendingDocs((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, file: e.target.files?.[0] || null } : d))
                          )
                        }
                        className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs sm:col-span-4"
                      />
                      <input
                        value={doc.notes}
                        onChange={(e) =>
                          setPendingDocs((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, notes: e.target.value } : d))
                          )
                        }
                        placeholder="Note (e.g. 2026 EC)"
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs sm:col-span-3"
                      />
                      <button
                        type="button"
                        onClick={() => setPendingDocs((prev) => prev.filter((_, i) => i !== idx))}
                        disabled={pendingDocs.length === 1}
                        className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40 sm:col-span-1"
                        title="Remove document"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 6. Title, Description & Submit */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">6. Title, Description &amp; Submit</h2>
                <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      { code: "en", label: "English" },
                      { code: "ml", label: "മലയാളം" },
                      { code: "hi", label: "हिन्दी" },
                    ] as const
                  ).map((l) => (
                    <button
                      type="button"
                      key={l.code}
                      onClick={() => setActiveLang(l.code)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        activeLang === l.code ? "bg-white text-emerald-700 shadow-sm" : "text-slate-600"
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Listing Title ({activeLang.toUpperCase()}) {activeLang === "en" ? "*" : ""}
                  </label>
                  <input
                    value={titles[activeLang]}
                    onChange={(e) => setTitles((t) => ({ ...t, [activeLang]: e.target.value }))}
                    placeholder="e.g. 12 Cent Residential Villa Plot — Kakkanad"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Description ({activeLang.toUpperCase()})
                  </label>
                  <textarea
                    rows={4}
                    value={descriptions[activeLang]}
                    onChange={(e) => setDescriptions((d) => ({ ...d, [activeLang]: e.target.value }))}
                    placeholder="Describe road frontage, water availability, nearby schools/hospitals..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={ownershipDeclared}
                    onChange={(e) => setOwnershipDeclared(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  I declare that I hold legal ownership or valid owner authorization to market this property.
                </label>

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleCreate(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? "Submitting..." : "Submit for Admin Approval"}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleCreate(false)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    Save as Draft
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function NewListingPage() {
  return (
    <Suspense
      fallback={<div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading...</div>}
    >
      <NewListingContent />
    </Suspense>
  );
}

