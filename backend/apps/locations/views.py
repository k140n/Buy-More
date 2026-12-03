import json
import urllib.parse
import urllib.request

from django.contrib.gis.geos import Point
from django.db.models import Q
from rest_framework import generics, permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import District, LocalBody, Locality, Taluk


class DistrictSerializer(serializers.ModelSerializer):
    class Meta:
        model = District
        fields = ["id", "name_en", "name_ml", "name_hi", "slug"]


class TalukSerializer(serializers.ModelSerializer):
    class Meta:
        model = Taluk
        fields = ["id", "district", "name_en", "name_ml", "name_hi"]


class LocalBodySerializer(serializers.ModelSerializer):
    class Meta:
        model = LocalBody
        fields = ["id", "taluk", "name_en", "name_ml", "body_type"]


class LocalitySerializer(serializers.ModelSerializer):
    lat = serializers.SerializerMethodField()
    lng = serializers.SerializerMethodField()
    district_name = serializers.CharField(source="local_body.taluk.district.name_en", read_only=True)
    district_id = serializers.IntegerField(source="local_body.taluk.district_id", read_only=True)
    taluk_id = serializers.IntegerField(source="local_body.taluk_id", read_only=True)

    class Meta:
        model = Locality
        fields = [
            "id",
            "local_body",
            "taluk_id",
            "district_id",
            "name_en",
            "name_ml",
            "name_hi",
            "aliases",
            "pincode",
            "lat",
            "lng",
            "district_name",
        ]

    def get_lat(self, obj):
        return obj.coordinates.y if obj.coordinates else None

    def get_lng(self, obj):
        return obj.coordinates.x if obj.coordinates else None


class DistrictListView(generics.ListAPIView):
    queryset = District.objects.all()
    serializer_class = DistrictSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None


class TalukListView(generics.ListAPIView):
    serializer_class = TalukSerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = Taluk.objects.all()
        district_id = self.request.query_params.get("district")
        return qs.filter(district_id=district_id) if district_id else qs


class LocalitySearchView(generics.ListAPIView):
    serializer_class = LocalitySerializer
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    def get_queryset(self):
        qs = Locality.objects.select_related("local_body__taluk__district").all()
        q = self.request.query_params.get("q", "").strip()
        district_id = self.request.query_params.get("district")
        taluk_id = self.request.query_params.get("taluk")
        if district_id:
            qs = qs.filter(local_body__taluk__district_id=district_id)
        if taluk_id:
            qs = qs.filter(local_body__taluk_id=taluk_id)
        if q:
            qs = qs.filter(
                Q(name_en__icontains=q)
                | Q(name_ml__icontains=q)
                | Q(name_hi__icontains=q)
                | Q(aliases__icontains=q)
                | Q(pincode__icontains=q)
            )
        return qs[:30]


DISTRICT_ALIASES = {
    "trivandrum": "Thiruvananthapuram",
    "cochin": "Ernakulam",
    "kochi": "Ernakulam",
    "calicut": "Kozhikode",
    "trichur": "Thrissur",
    "alleppey": "Alappuzha",
    "quilon": "Kollam",
    "cannanore": "Kannur",
    "palghat": "Palakkad",
}


def _match_district(raw_name: str):
    if not raw_name:
        return None
    cleaned = raw_name.replace("District", "").strip()
    mapped = DISTRICT_ALIASES.get(cleaned.lower(), cleaned)
    return District.objects.filter(name_en__iexact=mapped).first() or District.objects.filter(
        name_en__icontains=mapped
    ).first()


def _match_taluk(district, candidates: list[str]):
    if not district:
        return None
    for cand in candidates:
        c = (cand or "").replace("Taluk", "").replace("taluk", "").strip()
        if not c:
            continue
        t = Taluk.objects.filter(district=district, name_en__iexact=c).first()
        if t:
            return t
    return None


class ReverseGeocodeView(APIView):
    """Reverse-geocodes lat/lng via OpenStreetMap Nominatim and matches Kerala District & Taluk."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        lat = request.query_params.get("lat")
        lng = request.query_params.get("lng")
        if not lat or not lng:
            return Response({"detail": "lat and lng are required."}, status=status.HTTP_400_BAD_REQUEST)

        url = (
            "https://nominatim.openstreetmap.org/reverse?"
            + urllib.parse.urlencode({"lat": lat, "lon": lng, "format": "jsonv2", "addressdetails": 1})
        )
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "KeraNivasRealEstate/1.0"})
            with urllib.request.urlopen(req, timeout=6) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            return Response({"detail": f"Reverse geocode unavailable: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)

        addr = data.get("address", {})
        dist_raw = addr.get("state_district") or addr.get("county") or ""
        district = _match_district(dist_raw)
        taluk = _match_taluk(
            district,
            [addr.get("county", ""), addr.get("subdistrict", ""), addr.get("town", ""), addr.get("city", "")],
        )
        locality_name = (
            addr.get("suburb")
            or addr.get("village")
            or addr.get("town")
            or addr.get("neighbourhood")
            or addr.get("city_district")
            or addr.get("city")
            or ""
        )
        pincode = (addr.get("postcode") or "").strip()

        return Response(
            {
                "district_id": district.id if district else None,
                "district_name": district.name_en if district else dist_raw,
                "taluk_id": taluk.id if taluk else None,
                "taluk_name": taluk.name_en if taluk else "",
                "locality_name": locality_name,
                "pincode": pincode,
                "formatted_address": data.get("display_name", ""),
            }
        )


class ForwardGeocodeView(APIView):
    """Forward-geocodes a Kerala Taluk/Locality query via OpenStreetMap Nominatim."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        if not q:
            return Response({"detail": "q is required."}, status=status.HTTP_400_BAD_REQUEST)

        url = (
            "https://nominatim.openstreetmap.org/search?"
            + urllib.parse.urlencode({"q": f"{q}, Kerala, India", "format": "jsonv2", "limit": 1})
        )
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "KeraNivasRealEstate/1.0"})
            with urllib.request.urlopen(req, timeout=6) as resp:
                items = json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            return Response({"detail": f"Geocode unavailable: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)

        if not items:
            return Response({"lat": None, "lng": None})
        return Response({"lat": float(items[0]["lat"]), "lng": float(items[0]["lon"])})


class PincodeLookupView(APIView):
    """Looks up Kerala post offices, Taluk/Block, and District via India Post Pincode API."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        pincode = (request.query_params.get("pincode") or "").strip()
        if not pincode.isdigit() or len(pincode) != 6:
            return Response({"detail": "Enter a valid 6-digit pincode."}, status=status.HTTP_400_BAD_REQUEST)

        url = f"https://api.postalpincode.in/pincode/{pincode}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "KeraNivasRealEstate/1.0"})
            with urllib.request.urlopen(req, timeout=6) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
        except Exception as exc:
            return Response({"detail": f"Pincode lookup unavailable: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)

        if not payload or payload[0].get("Status") != "Success":
            return Response({"results": []})

        offices = payload[0].get("PostOffice") or []
        results = []
        for po in offices:
            if po.get("State") != "Kerala":
                continue
            district = _match_district(po.get("District", ""))
            taluk = _match_taluk(district, [po.get("Block", ""), po.get("Division", ""), po.get("Name", "")])
            results.append(
                {
                    "locality_name": po.get("Name", ""),
                    "pincode": po.get("Pincode", pincode),
                    "district_id": district.id if district else None,
                    "district_name": district.name_en if district else po.get("District", ""),
                    "taluk_id": taluk.id if taluk else None,
                    "taluk_name": taluk.name_en if taluk else po.get("Block", ""),
                }
            )
        return Response({"results": results})


class ResolveLocalityView(APIView):
    """Finds or creates a Locality under a District/Taluk from auto-detected or custom input."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        district_id = request.data.get("district")
        taluk_id = request.data.get("taluk")
        name_en = (request.data.get("locality_name") or "").strip()
        pincode = (request.data.get("pincode") or "").strip()
        lat = request.data.get("lat")
        lng = request.data.get("lng")

        if not district_id or not name_en:
            return Response(
                {"detail": "district and locality_name are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        district = generics.get_object_or_404(District, pk=int(district_id))
        taluk = (
            Taluk.objects.filter(pk=int(taluk_id), district=district).first()
            if taluk_id
            else Taluk.objects.filter(district=district).first()
        )
        if not taluk:
            taluk, _ = Taluk.objects.get_or_create(district=district, name_en=district.name_en)

        existing = Locality.objects.filter(local_body__taluk__district=district, name_en__iexact=name_en).first()
        if existing:
            return Response(LocalitySerializer(existing).data)

        lb, _ = LocalBody.objects.get_or_create(
            taluk=taluk,
            name_en=f"{taluk.name_en} Area",
            defaults={"body_type": "GRAMA_PANCHAYAT"},
        )
        coords = Point(float(lng), float(lat), srid=4326) if (lat and lng) else district.center
        loc = Locality.objects.create(
            local_body=lb,
            name_en=name_en,
            pincode=pincode[:10],
            coordinates=coords,
        )
        return Response(LocalitySerializer(loc).data, status=status.HTTP_201_CREATED)

