"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Search, Sparkles } from "lucide-react";
import { LocationPickerMap } from "@/components/LocationPickerMap";
import { apiFetch } from "@/lib/api";

export interface DistrictItem {
  id: number;
  name_en: string;
}

export interface TalukItem {
  id: number;
  name_en: string;
  district: number;
}

export interface LocalityItem {
  id: number;
  name_en: string;
  pincode: string;
  lat: number | null;
  lng: number | null;
}

interface ReverseGeocodeResult {
  district_id: number | null;
  district_name: string;
  taluk_id: number | null;
  taluk_name: string;
  locality_name: string;
  pincode: string;
  formatted_address: string;
}

interface PincodeOffice {
  locality_name: string;
  pincode: string;
  district_id: number | null;
  district_name: string;
  taluk_id: number | null;
  taluk_name: string;
}

interface KeralaLocationSectionProps {
  districts: DistrictItem[];
  districtId: string;
  setDistrictId: (val: string) => void;
  talukId: string;
  setTalukId: (val: string) => void;
  localityId: string;
  setLocalityId: (val: string) => void;
  addressLine: string;
  setAddressLine: (val: string) => void;
  lat: string;
  setLat: (val: string) => void;
  lng: string;
  setLng: (val: string) => void;
}

export function KeralaLocationSection({
  districts,
  districtId,
  setDistrictId,
  talukId,
  setTalukId,
  localityId,
  setLocalityId,
  addressLine,
  setAddressLine,
  lat,
  setLat,
  lng,
  setLng,
}: KeralaLocationSectionProps) {
  const [taluks, setTaluks] = useState<TalukItem[]>([]);
  const [localities, setLocalities] = useState<LocalityItem[]>([]);
  const [localitySearch, setLocalitySearch] = useState("");
  const [pincodeQuery, setPincodeQuery] = useState("");
  const [pincodeMatches, setPincodeMatches] = useState<PincodeOffice[]>([]);
  const [lookingUpPin, setLookingUpPin] = useState(false);

  const [detected, setDetected] = useState<ReverseGeocodeResult | null>(null);
  const [detectingPin, setDetectingPin] = useState(false);
  const [resolvingLoc, setResolvingLoc] = useState(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  const [talukCenter, setTalukCenter] = useState<[number, number] | null>(null);

  useEffect(() => {
    if (!districtId) {
      setTaluks([]);
      setLocalities([]);
      return;
    }
    apiFetch<TalukItem[]>(`/locations/taluks/?district=${districtId}`)
      .then(setTaluks)
      .catch(() => setTaluks([]));
  }, [districtId]);

  useEffect(() => {
    if (!districtId) return;
    const params = new URLSearchParams({ district: districtId });
    if (talukId) params.set("taluk", talukId);
    if (localitySearch.trim()) params.set("q", localitySearch.trim());
    apiFetch<LocalityItem[]>(`/locations/localities/?${params.toString()}`)
      .then(setLocalities)
      .catch(() => setLocalities([]));
  }, [districtId, talukId, localitySearch]);

  async function resolveAndSelectLocality(
    targetDistrictId: number,
    targetTalukId: number | null,
    localityName: string,
    pincode: string,
    coords?: { lat: string; lng: string }
  ) {
    setResolvingLoc(true);
    try {
      const loc = await apiFetch<LocalityItem>("/locations/resolve-locality/", {
        method: "POST",
        body: JSON.stringify({
          district: targetDistrictId,
          taluk: targetTalukId,
          locality_name: localityName,
          pincode,
          lat: coords?.lat || lat || null,
          lng: coords?.lng || lng || null,
        }),
      });
      setLocalities((prev) => (prev.some((p) => p.id === loc.id) ? prev : [loc, ...prev]));
      setLocalityId(String(loc.id));
      setLocalitySearch("");
      setLocMsg(`Selected locality: ${loc.name_en}${loc.pincode ? ` (${loc.pincode})` : ""}`);
    } catch {
      // ignore quietly if unauthenticated or network error
    } finally {
      setResolvingLoc(false);
    }
  }

  async function handlePincodeLookup() {
    const clean = pincodeQuery.trim();
    if (!/^\d{6}$/.test(clean)) {
      setLocMsg("Please enter a valid 6-digit Kerala pincode.");
      return;
    }
    setLookingUpPin(true);
    setLocMsg(null);
    try {
      const res = await apiFetch<{ results: PincodeOffice[] }>(`/locations/pincode-lookup/?pincode=${clean}`);
      setPincodeMatches(res.results || []);
      if (!res.results?.length) {
        setLocMsg(`No Kerala post offices found for pincode ${clean}.`);
      }
    } catch {
      setLocMsg("Pincode lookup service unavailable right now.");
    } finally {
      setLookingUpPin(false);
    }
  }

  async function handlePickPincodeOffice(office: PincodeOffice) {
    if (office.district_id) {
      setDistrictId(String(office.district_id));
    }
    if (office.taluk_id) {
      setTalukId(String(office.taluk_id));
    }

    let coords: { lat: string; lng: string } | undefined;
    try {
      let geo = await apiFetch<{ lat: number | null; lng: number | null }>(
        `/locations/geocode/?q=${encodeURIComponent(`${office.locality_name}, ${office.district_name}`)}`
      );
      if (geo.lat == null || geo.lng == null) {
        geo = await apiFetch<{ lat: number | null; lng: number | null }>(
          `/locations/geocode/?q=${encodeURIComponent(`${office.taluk_name || office.pincode}, ${office.district_name}`)}`
        );
      }
      if (geo.lat != null && geo.lng != null) {
        const latStr = geo.lat.toFixed(6);
        const lngStr = geo.lng.toFixed(6);
        coords = { lat: latStr, lng: lngStr };
        setTalukCenter([geo.lat, geo.lng]);
        setLat(latStr);
        setLng(lngStr);
      }
    } catch {
      // fallback silently if geocode unavailable
    }

    if (office.district_id) {
      await resolveAndSelectLocality(office.district_id, office.taluk_id, office.locality_name, office.pincode, coords);
    }
    setPincodeMatches([]);
  }

  async function handleMapPinChange(newLat: string, newLng: string) {
    setLat(newLat);
    setLng(newLng);
    setDetectingPin(true);
    try {
      const info = await apiFetch<ReverseGeocodeResult>(
        `/locations/reverse-geocode/?lat=${encodeURIComponent(newLat)}&lng=${encodeURIComponent(newLng)}`
      );
      setDetected(info);
      // Auto-select District & Taluk if not yet chosen
      if (!districtId && info.district_id) {
        setDistrictId(String(info.district_id));
        if (info.taluk_id) setTalukId(String(info.taluk_id));
      }
    } catch {
      setDetected(null);
    } finally {
      setDetectingPin(false);
    }
  }

  async function applyDetectedLocation() {
    if (!detected) return;
    if (detected.district_id) setDistrictId(String(detected.district_id));
    if (detected.taluk_id) setTalukId(String(detected.taluk_id));
    if (detected.district_id && detected.locality_name) {
      await resolveAndSelectLocality(
        detected.district_id,
        detected.taluk_id,
        detected.locality_name,
        detected.pincode,
        { lat, lng }
      );
    }
    if (!addressLine && detected.formatted_address) {
      setAddressLine(detected.formatted_address.split(",").slice(0, 3).join(", "));
    }
    setDetected(null);
  }

  return (
    <div className="space-y-4">
      {/* Pincode Auto-Lookup Bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={pincodeQuery}
              onChange={(e) => setPincodeQuery(e.target.value)}
              maxLength={6}
              placeholder="Quick-fill by 6-digit Kerala Pincode (e.g. 689645)"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handlePincodeLookup}
            disabled={lookingUpPin}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-60"
          >
            {lookingUpPin && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Lookup Pincode
          </button>
        </div>

        {pincodeMatches.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {pincodeMatches.map((po, i) => (
              <button
                type="button"
                key={`${po.locality_name}-${i}`}
                onClick={() => handlePickPincodeOffice(po)}
                className="rounded-full border border-emerald-200 bg-white px-3 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-50"
              >
                {po.locality_name} • {po.taluk_name || po.district_name} ({po.pincode})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* District & Taluk */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">District *</label>
          <select
            value={districtId}
            onChange={(e) => {
              setDistrictId(e.target.value);
              setTalukId("");
              setLocalityId("");
              setLocalitySearch("");
              setTalukCenter(null);
              setLat("");
              setLng("");
              setDetected(null);
              setLocMsg(null);
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Select District</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name_en}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Taluk</label>
          <select
            value={talukId}
            onChange={(e) => {
              const nextTalukId = e.target.value;
              setTalukId(nextTalukId);
              setLocalityId("");
              setLat("");
              setLng("");
              setDetected(null);
              setLocMsg(null);
              const chosenTaluk = taluks.find((t) => String(t.id) === nextTalukId);
              const chosenDist = districts.find((d) => String(d.id) === districtId);
              if (chosenTaluk && chosenDist) {
                apiFetch<{ lat: number | null; lng: number | null }>(
                  `/locations/geocode/?q=${encodeURIComponent(`${chosenTaluk.name_en}, ${chosenDist.name_en}`)}`
                )
                  .then((res) => {
                    if (res.lat != null && res.lng != null) {
                      setTalukCenter([res.lat, res.lng]);
                    }
                  })
                  .catch(() => {});
              } else {
                setTalukCenter(null);
              }
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          >
            <option value="">Select Taluk</option>
            {taluks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name_en}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Locality / Town + Street Address */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Locality / Town (Search or add custom)
          </label>
          <div className="flex gap-2">
            <input
              value={localitySearch}
              onChange={(e) => setLocalitySearch(e.target.value)}
              placeholder="Search town or pincode"
              className="w-1/2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
            <select
              value={localityId}
              onChange={(e) => {
                const nextId = e.target.value;
                setLocalityId(nextId);
                const chosen = localities.find((l) => String(l.id) === nextId);
                if (chosen?.lat != null && chosen?.lng != null) {
                  setLat(chosen.lat.toFixed(6));
                  setLng(chosen.lng.toFixed(6));
                }
              }}
              className="w-1/2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="">{localities.length ? "Select Locality" : "No matching localities"}</option>
              {localities.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name_en} {l.pincode ? `(${l.pincode})` : ""}
                </option>
              ))}
            </select>
          </div>
          {districtId && localitySearch.trim() && localities.length === 0 && (
            <button
              type="button"
              disabled={resolvingLoc}
              onClick={() =>
                resolveAndSelectLocality(
                  Number(districtId),
                  talukId ? Number(talukId) : null,
                  localitySearch.trim(),
                  pincodeQuery.trim()
                )
              }
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              <Plus className="h-3 w-3" />
              Add &amp; use &ldquo;{localitySearch.trim()}&rdquo; as Locality
            </button>
          )}
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Street Address / Landmark</label>
          <input
            value={addressLine}
            onChange={(e) => setAddressLine(e.target.value)}
            placeholder="e.g. Near Infopark Phase II Gate"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>

      {locMsg && <p className="text-xs font-medium text-emerald-700">{locMsg}</p>}

      {/* Auto-detected from Map Pin Banner */}
      {(detectingPin || detected) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900">
          {detectingPin ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Detecting District, Taluk &amp; Locality from map pin...
            </span>
          ) : detected ? (
            <>
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                Detected:{" "}
                <strong>
                  {[detected.locality_name, detected.taluk_name, detected.district_name].filter(Boolean).join(", ")}
                  {detected.pincode ? ` (${detected.pincode})` : ""}
                </strong>
              </span>
              <button
                type="button"
                onClick={applyDetectedLocation}
                disabled={resolvingLoc}
                className="rounded-lg bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                {resolvingLoc ? "Applying..." : "Apply to Form"}
              </button>
            </>
          ) : null}
        </div>
      )}

      {/* Interactive Map Pin-Drop */}
      <div>
        <label className="mb-2 block text-xs font-semibold text-slate-600">Exact Property Pin on Map</label>
        <LocationPickerMap
          lat={lat}
          lng={lng}
          districtName={districts.find((d) => String(d.id) === districtId)?.name_en}
          focusCenter={talukCenter}
          onChange={handleMapPinChange}
        />
      </div>
    </div>
  );
}

