"use client";

import { useEffect, useRef, useState } from "react";
import { Crosshair, Link2, MapPin } from "lucide-react";
import "leaflet/dist/leaflet.css";

const KERALA_DISTRICT_CENTERS: Record<string, [number, number]> = {
  Thiruvananthapuram: [8.5241, 76.9366],
  Kollam: [8.8932, 76.6141],
  Pathanamthitta: [9.2648, 76.787],
  Alappuzha: [9.4981, 76.3388],
  Kottayam: [9.5916, 76.5222],
  Idukki: [9.8495, 76.9708],
  Ernakulam: [9.9816, 76.2999],
  Thrissur: [10.5276, 76.2144],
  Palakkad: [10.7867, 76.6548],
  Malappuram: [11.051, 76.0711],
  Kozhikode: [11.2588, 75.7804],
  Wayanad: [11.6854, 76.132],
  Kannur: [11.8745, 75.3704],
  Kasaragod: [12.4996, 74.9869],
};

function parseGoogleMapsCoords(input: string): { lat: number; lng: number } | null {
  const text = input.trim();
  if (!text) return null;

  // Match @lat,lng or ?q=lat,lng or &ll=lat,lng or raw "lat, lng"
  const patterns = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /[?&](?:q|ll|query)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match) {
      const lat = parseFloat(match[1]);
      const lng = parseFloat(match[2]);
      if (!Number.isNaN(lat) && !Number.isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat, lng };
      }
    }
  }
  return null;
}

interface LocationPickerMapProps {
  lat: string;
  lng: string;
  districtName?: string;
  focusCenter?: [number, number] | null;
  onChange: (lat: string, lng: string) => void;
}

export function LocationPickerMap({ lat, lng, districtName, focusCenter, onChange }: LocationPickerMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markerRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletRef = useRef<any>(null);

  const [mapsLink, setMapsLink] = useState("");
  const [helperMsg, setHelperMsg] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  const parsedLat = lat ? parseFloat(lat) : NaN;
  const parsedLng = lng ? parseFloat(lng) : NaN;
  const hasPin = !Number.isNaN(parsedLat) && !Number.isNaN(parsedLng);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!mapContainerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !mapContainerRef.current) return;

      leafletRef.current = L;

      const fallbackCenter = (districtName && KERALA_DISTRICT_CENTERS[districtName]) || [10.8505, 76.2711];
      const initialCenter: [number, number] = hasPin ? [parsedLat, parsedLng] : fallbackCenter;
      const initialZoom = hasPin ? 15 : districtName ? 11 : 7;

      const map = L.map(mapContainerRef.current, {
        center: initialCenter,
        zoom: initialZoom,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const pinIcon = L.divIcon({
        className: "keranivas-map-pin",
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;"></div></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const createOrMoveMarker = (mLat: number, mLng: number) => {
        if (markerRef.current) {
          markerRef.current.setLatLng([mLat, mLng]);
        } else {
          const marker = L.marker([mLat, mLng], { draggable: true, icon: pinIcon }).addTo(map);
          marker.on("dragend", () => {
            const pos = marker.getLatLng();
            onChange(pos.lat.toFixed(6), pos.lng.toFixed(6));
          });
          markerRef.current = marker;
        }
      };

      if (hasPin) {
        createOrMoveMarker(parsedLat, parsedLng);
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      map.on("click", (e: any) => {
        const clickLat = e.latlng.lat;
        const clickLng = e.latlng.lng;
        createOrMoveMarker(clickLat, clickLng);
        onChange(clickLat.toFixed(6), clickLng.toFixed(6));
        setHelperMsg(null);
      });

      mapRef.current = map;
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync map & marker when lat/lng props change externally (e.g., GPS, Google Maps link, or locality selection)
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L) return;

    if (hasPin) {
      if (markerRef.current) {
        markerRef.current.setLatLng([parsedLat, parsedLng]);
      } else {
        const pinIcon = L.divIcon({
          className: "keranivas-map-pin",
          html: `<div style="width:28px;height:28px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#ffffff;"></div></div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        const marker = L.marker([parsedLat, parsedLng], { draggable: true, icon: pinIcon }).addTo(map);
        marker.on("dragend", () => {
          const pos = marker.getLatLng();
          onChange(pos.lat.toFixed(6), pos.lng.toFixed(6));
        });
        markerRef.current = marker;
      }
      map.setView([parsedLat, parsedLng], Math.max(map.getZoom(), 15), { animate: true });
    } else {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (focusCenter) {
        map.setView(focusCenter, 13, { animate: true });
      } else if (districtName && KERALA_DISTRICT_CENTERS[districtName]) {
        map.setView(KERALA_DISTRICT_CENTERS[districtName], 11, { animate: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lat, lng, districtName, focusCenter]);

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      setHelperMsg("Geolocation is not supported in this browser.");
      return;
    }
    setLocating(true);
    setHelperMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange(pos.coords.latitude.toFixed(6), pos.coords.longitude.toFixed(6));
        setHelperMsg("GPS location captured! Drag the pin if you want to fine-tune it.");
      },
      () => {
        setLocating(false);
        setHelperMsg("Could not read GPS location. Please allow location access or click on the map.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleExtractMapsLink() {
    const coords = parseGoogleMapsCoords(mapsLink);
    if (!coords) {
      setHelperMsg("Could not find coordinates in that link. Try a full Google Maps URL (with @lat,lng or ?q=lat,lng).");
      return;
    }
    onChange(coords.lat.toFixed(6), coords.lng.toFixed(6));
    setMapsLink("");
    setHelperMsg("Pin extracted from Google Maps link!");
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              hasPin ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            {hasPin
              ? `Pin set: ${parsedLat.toFixed(5)}, ${parsedLng.toFixed(5)}`
              : "Click anywhere on the map to drop property pin"}
          </span>
        </div>
        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {locating ? "Detecting GPS..." : "Use My Current Location"}
        </button>
      </div>

      {/* Paste Google Maps Link Helper */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Link2 className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={mapsLink}
            onChange={(e) => setMapsLink(e.target.value)}
            placeholder="Paste Google Maps link (e.g. https://maps.google.com/?q=11.248,75.8342)"
            className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs"
          />
        </div>
        <button
          type="button"
          onClick={handleExtractMapsLink}
          className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900"
        >
          Extract Pin
        </button>
      </div>

      {helperMsg && <p className="text-xs font-medium text-emerald-700">{helperMsg}</p>}

      <div
        ref={mapContainerRef}
        className="h-64 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 z-0"
      />
      <p className="text-[11px] text-slate-500">
        Tip: Click on the map or drag the green pin to mark the exact plot/building entrance.
      </p>
    </div>
  );
}

