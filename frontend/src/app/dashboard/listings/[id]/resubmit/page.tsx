"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileText,
  Info,
  MapPin,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { DistrictItem, KeralaLocationSection } from "@/components/KeralaLocationSection";
import { Navbar } from "@/components/Navbar";
import { apiFetch, apiUpload } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatINR, formatIndianInput, Lang } from "@/lib/i18n";

interface PropertyImage {
  id: number;
  image_url: string;
  caption: string;
  is_primary: boolean;
  sort_order: number;
}

interface PropertyDoc {
  id: number;
  doc_type: string;
  file_url: string;
  notes: string;
  created_at: string;
}

interface ApprovalEvent {
  id: number;
  from_status: string;
  to_status: string;
  reason: string;
  reviewed_by_name: string;
  created_at: string;
}

interface NearbyLandmark {
  name: string;
  distance_km: string;
  type: string;
}

interface DetailedProperty {
  id: number;
  category: string;
  transaction_type: string;
  status: string;
  district: number;
  district_name: string;
  taluk: number | null;
  taluk_name: string;
  locality: number | null;
  locality_name: string;
  address_line: string;
  lat: number | null;
  lng: number | null;
  price_inr: string;
  area_sqft: number | null;
  plot_cents: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  furnishing: string;
  facing: string;
  possession_status: string;
  floor_info: string;
  parking_count: number;
  road_width_ft: number | null;
  property_age: string;
  amenities: string[];
  nearby_landmarks: NearbyLandmark[];
  k_rera_number: string;
  ownership_declared: boolean;
  admin_feedback: string;
  localized_contents: { language: Lang; title: string; description: string }[];
  images: PropertyImage[];
  documents: PropertyDoc[];
  approval_history: ApprovalEvent[];
}

const DOC_TYPES = [
  { value: "ENCUMBRANCE_CERT", label: "Encumbrance Certificate (EC)" },
  { value: "K_RERA_CERT", label: "K-RERA Registration Certificate" },
  { value: "OWNERSHIP_DEED", label: "Ownership / Title Deed" },
  { value: "SURVEY_SKETCH", label: "Survey Sketch / Location Plan" },
  { value: "TAX_RECEIPT", label: "Land / Building Tax Receipt" },
  { value: "OTHER", label: "Other Supporting Document" },
];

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

function ListingEditorContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading } = useAuth();

  const [prop, setProp] = useState<DetailedProperty | null>(null);
  const [districts, setDistricts] = useState<DistrictItem[]>([]);

  const [activeLang, setActiveLang] = useState<Lang>("en");
  const [titles, setTitles] = useState<Record<Lang, string>>({ en: "", ml: "", hi: "" });
  const [descriptions, setDescriptions] = useState<Record<Lang, string>>({ en: "", ml: "", hi: "" });

  // Material fields
  const [category, setCategory] = useState("RESIDENTIAL");
  const [transactionType, setTransactionType] = useState("SALE");
  const [priceInr, setPriceInr] = useState("");
  const [areaSqft, setAreaSqft] = useState("");
  const [plotCents, setPlotCents] = useState("");
  const [kRera, setKRera] = useState("");
  const [ownershipDeclared, setOwnershipDeclared] = useState(true);
  const [districtId, setDistrictId] = useState<string>("");
  const [talukId, setTalukId] = useState<string>("");
  const [localityId, setLocalityId] = useState<string>("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");

  // Minor fields
  const [addressLine, setAddressLine] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [bathrooms, setBathrooms] = useState("");
  const [furnishing, setFurnishing] = useState("");
  const [facing, setFacing] = useState("");
  const [possessionStatus, setPossessionStatus] = useState("");
  const [floorInfo, setFloorInfo] = useState("");
  const [parkingCount, setParkingCount] = useState("0");
  const [roadWidthFt, setRoadWidthFt] = useState("");
  const [propertyAge, setPropertyAge] = useState("");
  const [amenities, setAmenities] = useState<string[]>([]);
  const [customAmenity, setCustomAmenity] = useState("");
  const [landmarks, setLandmarks] = useState<NearbyLandmark[]>([]);
  const [resubmitNote, setResubmitNote] = useState("");

  // Photo upload
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoCaption, setPhotoCaption] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Document upload
  const [docType, setDocType] = useState("ENCUMBRANCE_CERT");
  const [docNotes, setDocNotes] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadProperty() {
    try {
      const [p, dists] = await Promise.all([
        apiFetch<DetailedProperty>(`/properties/${params.id}/`),
        apiFetch<DistrictItem[]>(`/locations/districts/`),
      ]);
      setProp(p);
      setDistricts(dists);

      setCategory(p.category || "RESIDENTIAL");
      setTransactionType(p.transaction_type || "SALE");
      setPriceInr(p.price_inr || "");
      setAreaSqft(p.area_sqft ? String(p.area_sqft) : "");
      setPlotCents(p.plot_cents || "");
      setKRera(p.k_rera_number || "");
      setOwnershipDeclared(p.ownership_declared);
      setDistrictId(p.district ? String(p.district) : "");
      setTalukId(p.taluk ? String(p.taluk) : "");
      setLocalityId(p.locality ? String(p.locality) : "");
      setLat(p.lat != null ? String(p.lat) : "");
      setLng(p.lng != null ? String(p.lng) : "");

      setAddressLine(p.address_line || "");
      setBedrooms(p.bedrooms != null ? String(p.bedrooms) : "");
      setBathrooms(p.bathrooms != null ? String(p.bathrooms) : "");
      setFurnishing(p.furnishing || "");
      setFacing(p.facing || "");
      setPossessionStatus(p.possession_status || "");
      setFloorInfo(p.floor_info || "");
      setParkingCount(p.parking_count != null ? String(p.parking_count) : "0");
      setRoadWidthFt(p.road_width_ft != null ? String(p.road_width_ft) : "");
      setPropertyAge(p.property_age || "");
      setAmenities(Array.isArray(p.amenities) ? p.amenities : []);
      setLandmarks(Array.isArray(p.nearby_landmarks) ? p.nearby_landmarks : []);

      const nextTitles: Record<Lang, string> = { en: "", ml: "", hi: "" };
      const nextDescs: Record<Lang, string> = { en: "", ml: "", hi: "" };
      p.localized_contents.forEach((c) => {
        nextTitles[c.language] = c.title;
        nextDescs[c.language] = c.description;
      });
      setTitles(nextTitles);
      setDescriptions(nextDescs);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
      return;
    }
    if (user && params.id) {
      loadProperty();
    }
  }, [user, loading, params.id]);

  async function handlePhotoUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!photoFile) {
      setError("Please select a photo to upload.");
      return;
    }
    setUploadingPhoto(true);
    setError(null);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("file", photoFile);
      fd.append("caption", photoCaption);
      await apiUpload(`/properties/${params.id}/images/`, fd);
      setPhotoFile(null);
      setPhotoCaption("");
      setMessage(
        prop?.status === "PUBLISHED"
          ? "Gallery photo uploaded and published live."
          : "Gallery photo uploaded."
      );
      await loadProperty();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handlePhotoDelete(imgId: number) {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/properties/${params.id}/images/${imgId}/`, { method: "DELETE" });
      setMessage("Photo removed from gallery.");
      await loadProperty();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleDocUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!docFile) {
      setError("Please choose a PDF or image file to upload.");
      return;
    }
    setUploadingDoc(true);
    setError(null);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append("file", docFile);
      fd.append("doc_type", docType);
      fd.append("notes", docNotes);
      await apiUpload(`/properties/${params.id}/documents/`, fd);
      setDocFile(null);
      setDocNotes("");
      setMessage("Verification document uploaded.");
      await loadProperty();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploadingDoc(false);
    }
  }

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

  async function handleSaveListing(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const localized_contents = (["en", "ml", "hi"] as Lang[])
        .filter((l) => titles[l].trim())
        .map((l) => ({ language: l, title: titles[l], description: descriptions[l] || "" }));

      const cleanedLandmarks = landmarks
        .filter((l) => l.name.trim())
        .map((l) => ({
          name: l.name.trim(),
          distance_km: l.distance_km.trim() || "1.0",
          type: l.type.trim() || "Landmark",
        }));

      const res = await apiFetch<{
        requires_reapproval: boolean;
        material_changed: string[];
        property: DetailedProperty;
      }>(`/properties/${params.id}/edit/`, {
        method: "PATCH",
        body: JSON.stringify({
          category,
          transaction_type: transactionType,
          price_inr: priceInr,
          area_sqft: areaSqft ? Number(areaSqft) : null,
          plot_cents: plotCents || null,
          k_rera_number: kRera,
          ownership_declared: ownershipDeclared,
          district: districtId ? Number(districtId) : null,
          taluk: talukId ? Number(talukId) : null,
          locality: localityId ? Number(localityId) : null,
          lat: lat ? Number(lat) : null,
          lng: lng ? Number(lng) : null,
          address_line: addressLine,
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
          resubmit_note: resubmitNote,
          submit_for_approval: true,
        }),
      });

      if (res.requires_reapproval) {
        setMessage(
          `Changes saved (${res.material_changed.length ? `material fields: ${res.material_changed.join(", ")}` : "resubmission"}). Listing sent for Admin approval.`
        );
      } else if (res.property.status === "PUBLISHED") {
        setMessage("Minor edits saved and updated live on the marketplace without re-approval.");
      } else {
        setMessage(
          `Changes saved. Your listing status is ${res.property.status.replace(/_/g, " ")} and is not live on the marketplace until Admin approves it.`
        );
      }
      await loadProperty();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
          <div className="flex items-center gap-3">
            {prop && (
              <Link
                href={`/properties/${prop.id}`}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                View Public Page
              </Link>
            )}
            {prop && (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                Status: {prop.status}
              </span>
            )}
          </div>
        </div>

        {message && (
          <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {message}
          </div>
        )}
        {error && (
          <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {prop && (
          <div className="space-y-6">
            {/* Status / Modification Rules Banner */}
            {prop.status === "INFORMATION_REQUIRED" || prop.status === "REJECTED" ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div>
                    <h1 className="text-lg font-bold text-slate-900">
                      {prop.status === "REJECTED"
                        ? `Listing Rejected — Property #${prop.id}`
                        : `Admin Requested More Information — Property #${prop.id}`}
                    </h1>
                    <p className="mt-1 text-sm text-amber-900">
                      {prop.admin_feedback ||
                        "Please review your listing details, upload any missing verification documents, and resubmit for approval."}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
                <div className="flex items-start gap-3">
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                  <div>
                    <h1 className="text-lg font-bold text-slate-900">
                      Full Listing Editor — Property #{prop.id}
                    </h1>
                    <p className="mt-1 text-xs text-slate-700">
                      <strong>Minor Edits (Live Immediately):</strong> Gallery Photos, Specifications (BHK, Bathrooms,
                      Furnishing, Facing, Possession, Floor, Age, Parking, Road Width), Amenities, Nearby Landmarks,
                      Address &amp; Descriptions.
                    </p>
                    <p className="mt-0.5 text-xs text-slate-700">
                      <strong>Material Edits (Admin Re-Approval Required):</strong> Price, Built-up Area, Plot Cents,
                      Category, Transaction Type, District/Taluk/Locality/Coordinates, K-RERA Number &amp; Ownership
                      Declaration.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 1. Gallery Photos */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Camera className="h-4 w-4 text-emerald-600" />
                  1. Gallery Photos ({prop.images.length})
                </h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Minor Edit • Live Immediately
                </span>
              </div>

              {prop.images.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {prop.images.map((img) => (
                    <div
                      key={img.id}
                      className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                    >
                      <img
                        src={img.image_url}
                        alt={img.caption || "Property photo"}
                        className="h-28 w-full object-cover"
                      />
                      {img.is_primary && (
                        <span className="absolute left-2 top-2 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Primary
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handlePhotoDelete(img.id)}
                        className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 text-rose-600 shadow hover:bg-rose-50"
                        title="Delete photo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      {img.caption && (
                        <p className="truncate px-2 py-1 text-[11px] text-slate-600">{img.caption}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handlePhotoUpload} className="mt-4 grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Upload New Photo (JPG / PNG / WebP)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Caption</label>
                  <input
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="e.g. Living Room"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={uploadingPhoto}
                    className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {uploadingPhoto ? "Uploading..." : "Add Photo"}
                  </button>
                </div>
              </form>
            </div>

            {/* 2. Verification Documents */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Upload className="h-4 w-4 text-emerald-600" />
                2. Verification Documents ({prop.documents.length})
              </h2>
              <form onSubmit={handleDocUpload} className="mt-4 grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Document Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    {DOC_TYPES.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">File (PDF / JPG / PNG)</label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Notes</label>
                  <input
                    value={docNotes}
                    onChange={(e) => setDocNotes(e.target.value)}
                    placeholder="e.g. 2026 EC"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={uploadingDoc}
                    className="w-full rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
                  >
                    {uploadingDoc ? "Uploading..." : "Upload Doc"}
                  </button>
                </div>
              </form>

              {prop.documents.length > 0 && (
                <div className="mt-4 space-y-2">
                  {prop.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-700">
                        <FileText className="h-3.5 w-3.5 text-emerald-600" />
                        {doc.doc_type} {doc.notes ? `• ${doc.notes}` : ""}
                      </span>
                      <a
                        href={doc.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        View File
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Full Listing Form (Sections 3 - 7) */}
            <form onSubmit={handleSaveListing} className="space-y-6">
              {/* 3. Kerala Location Hierarchy */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <MapPin className="h-4 w-4 text-emerald-600" />
                    3. Kerala Location &amp; Coordinates
                  </h2>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    Location Change Triggers Re-Approval
                  </span>
                </div>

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

              {/* 4. Pricing, Category & Specifications */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  4. Pricing, Category &amp; Specifications
                </h2>

                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Category (Material)</label>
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
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Transaction Type (Material)
                    </label>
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
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Price (INR ₹) (Material)
                    </label>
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
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Built-up Area (sq.ft) (Material)
                    </label>
                    <input
                      type="number"
                      value={areaSqft}
                      onChange={(e) => setAreaSqft(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Plot Area (Cents) (Material)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={plotCents}
                      onChange={(e) => setPlotCents(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      K-RERA Registration No. (Material)
                    </label>
                    <input
                      value={kRera}
                      onChange={(e) => setKRera(e.target.value)}
                      placeholder="K-RERA/PRJ/..."
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <hr className="my-5 border-slate-100" />
                <p className="mb-3 text-xs font-semibold text-emerald-700">
                  Specifications (Minor Edits — Go Live Immediately)
                </p>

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
                      placeholder="e.g. 24"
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

              {/* 5. Amenities */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">5. Amenities</h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Minor Edit • Live Immediately
                  </span>
                </div>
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
                    placeholder="Add custom amenity (e.g. Rooftop Helipad)"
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

              {/* 6. Nearby Landmarks */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">6. Nearby Landmarks</h2>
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
                      No nearby landmarks added yet. Click &ldquo;Add Landmark&rdquo; to add schools, hospitals,
                      metro/rail stations, or IT parks.
                    </p>
                  )}
                  {landmarks.map((lm, idx) => (
                    <div key={idx} className="grid gap-2 sm:grid-cols-6">
                      <input
                        value={lm.name}
                        onChange={(e) => updateLandmark(idx, "name", e.target.value)}
                        placeholder="Landmark Name (e.g. Cyberpark)"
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
                        placeholder="Type (IT Park, Hospital...)"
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

              {/* 7. Multilingual Content & Save */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    7. Title, Description &amp; Compliance
                  </h2>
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
                      Listing Title ({activeLang.toUpperCase()})
                    </label>
                    <input
                      value={titles[activeLang]}
                      onChange={(e) => setTitles((t) => ({ ...t, [activeLang]: e.target.value }))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      required={activeLang === "en"}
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

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Note to Admin Reviewer (if triggering re-approval)
                    </label>
                    <input
                      value={resubmitNote}
                      onChange={(e) => setResubmitNote(e.target.value)}
                      placeholder="e.g. Updated price and uploaded 2026 Encumbrance Certificate"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {saving ? "Saving..." : "Save Listing Changes"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

export default function ListingEditorPage() {
  return (
    <Suspense
      fallback={<div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading...</div>}
    >
      <ListingEditorContent />
    </Suspense>
  );
}
