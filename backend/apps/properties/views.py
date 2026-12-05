from decimal import Decimal
from django.core.files.storage import default_storage
from django.contrib.gis.geos import Point
from django.contrib.gis.measure import D
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, permissions, serializers, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import AuditLog, Organization
from apps.accounts.permissions import IsAdminRole, IsListerRole
from .models import (
    BuilderProject,
    Building,
    Floor,
    ListingApprovalHistory,
    ListingStatus,
    LocalizedPropertyContent,
    ProjectUnit,
    Property,
    PropertyDocument,
    PropertyImage,
)


class LocalizedContentSerializer(serializers.ModelSerializer):
    class Meta:
        model = LocalizedPropertyContent
        fields = ["language", "title", "description", "is_original_user_text"]


class PropertyImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = PropertyImage
        fields = ["id", "image_url", "caption", "is_primary", "sort_order"]


class PropertyDocumentSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = PropertyDocument
        fields = ["id", "doc_type", "file_url", "notes", "created_at"]

    def get_file_url(self, obj):
        request = self.context.get("request")
        if obj.file and request:
            return request.build_absolute_uri(obj.file.url)
        return obj.file.url if obj.file else ""


class ListingApprovalHistorySerializer(serializers.ModelSerializer):
    reviewed_by_name = serializers.CharField(source="reviewed_by.username", read_only=True, default="System")

    class Meta:
        model = ListingApprovalHistory
        fields = ["id", "from_status", "to_status", "reason", "reviewed_by_name", "created_at"]


def _serialize_builder_project(p: BuilderProject) -> dict:
    counts = {"AVAILABLE": 0, "ON_HOLD": 0, "BOOKED": 0, "SOLD": 0}
    buildings_out = []
    for b in p.buildings.all():
        floors_out = []
        for f in b.floors.order_by("-floor_number"):
            units_out = []
            for u in f.units.all():
                if u.status in counts:
                    counts[u.status] += 1
                units_out.append({
                    "id": u.id,
                    "unit_code": u.unit_code,
                    "bhk_label": u.bhk_label,
                    "area_sqft": u.area_sqft,
                    "price_inr": str(u.price_inr),
                    "status": u.status,
                })
            floors_out.append({
                "id": f.id,
                "floor_number": f.floor_number,
                "units": units_out,
            })
        buildings_out.append({
            "id": b.id,
            "name": b.name,
            "floors": floors_out,
        })
    return {
        "id": p.id,
        "name": p.name,
        "k_rera_project_id": p.k_rera_project_id,
        "district": p.district_id,
        "district_name": p.district.name_en,
        "locality_name": p.locality_name,
        "possession_date": p.possession_date,
        "is_approved": p.is_approved,
        "summary": counts,
        "buildings": buildings_out,
    }


class PropertySerializer(serializers.ModelSerializer):
    localized_contents = LocalizedContentSerializer(many=True, read_only=True)
    images = PropertyImageSerializer(many=True, read_only=True)
    documents = PropertyDocumentSerializer(many=True, read_only=True)
    approval_history = ListingApprovalHistorySerializer(many=True, read_only=True)
    district_name = serializers.CharField(source="district.name_en", read_only=True)
    taluk_name = serializers.CharField(source="taluk.name_en", read_only=True, default="")
    local_body_name = serializers.CharField(source="local_body.name_en", read_only=True, default="")
    locality_name = serializers.CharField(source="locality.name_en", read_only=True, default="")
    pincode = serializers.CharField(source="locality.pincode", read_only=True, default="")
    owner_name = serializers.CharField(source="owner.first_name", read_only=True)
    organization_name = serializers.CharField(source="organization.name", read_only=True, default="")
    lat = serializers.SerializerMethodField()
    lng = serializers.SerializerMethodField()
    project_inventory = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            "id",
            "category",
            "transaction_type",
            "status",
            "district",
            "district_name",
            "taluk",
            "taluk_name",
            "local_body",
            "local_body_name",
            "locality",
            "locality_name",
            "pincode",
            "address_line",
            "lat",
            "lng",
            "price_inr",
            "area_sqft",
            "plot_cents",
            "bedrooms",
            "bathrooms",
            "furnishing",
            "facing",
            "possession_status",
            "floor_info",
            "parking_count",
            "road_width_ft",
            "property_age",
            "amenities",
            "nearby_landmarks",
            "k_rera_number",
            "ownership_declared",
            "is_featured",
            "admin_feedback",
            "approved_at",
            "owner_name",
            "organization",
            "organization_name",
            "localized_contents",
            "images",
            "documents",
            "approval_history",
            "project_inventory",
            "created_at",
        ]

    def get_lat(self, obj):
        return obj.coordinates.y if obj.coordinates else None

    def get_lng(self, obj):
        return obj.coordinates.x if obj.coordinates else None

    def get_project_inventory(self, obj):
        if obj.category != "PROJECTS":
            return None
        qs = BuilderProject.objects.select_related("district").prefetch_related("buildings__floors__units").filter(
            is_approved=True
        )
        proj = None
        if obj.k_rera_number:
            proj = qs.filter(k_rera_project_id=obj.k_rera_number).first()
        if not proj and obj.organization_id:
            proj = qs.filter(organization_id=obj.organization_id).first()
        return _serialize_builder_project(proj) if proj else None


class PublicPropertyListCreateView(generics.ListCreateAPIView):
    """Lists ONLY Admin-Approved Published properties publicly; allows Listers to draft/submit."""

    serializer_class = PropertySerializer

    def get_permissions(self):
        if self.request.method == "GET":
            return [permissions.AllowAny()]
        return [IsListerRole()]

    def get_queryset(self):
        qs = Property.objects.select_related("district", "locality", "owner", "organization").prefetch_related(
            "localized_contents", "images"
        )
        if self.request.query_params.get("mine") == "true" and self.request.user.is_authenticated:
            return qs.filter(owner=self.request.user)
        if self.request.query_params.get("admin_queue") == "true" and (
            self.request.user.is_authenticated and self.request.user.has_role("ADMIN")
        ):
            return qs.exclude(status=ListingStatus.DRAFT)

        # Public marketplace strictly shows Published listings only
        qs = qs.filter(status=ListingStatus.PUBLISHED)
        cat = self.request.query_params.get("category")
        district = self.request.query_params.get("district")
        q = self.request.query_params.get("q", "").strip()
        lat = self.request.query_params.get("lat")
        lng = self.request.query_params.get("lng")
        radius_km = self.request.query_params.get("radius_km", "15")

        if cat:
            qs = qs.filter(category=cat)
        if district:
            qs = qs.filter(district_id=district)
        if q:
            qs = qs.filter(
                Q(localized_contents__title__icontains=q)
                | Q(localized_contents__description__icontains=q)
                | Q(locality__name_en__icontains=q)
                | Q(locality__aliases__icontains=q)
                | Q(district__name_en__icontains=q)
            ).distinct()
        if lat and lng:
            pt = Point(float(lng), float(lat), srid=4326)
            qs = qs.filter(coordinates__distance_lte=(pt, D(km=float(radius_km))))
        return qs

    def create(self, request, *args, **kwargs):
        data = request.data
        if not data.get("district") or not data.get("price_inr"):
            return Response(
                {"detail": "District and price (INR) are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        contents = [
            item
            for item in data.get("localized_contents", [])
            if item.get("language") in ("en", "ml", "hi") and str(item.get("title", "")).strip()
        ]
        if not contents:
            return Response(
                {"detail": "At least one listing title is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        submit_for_approval = bool(data.get("submit_for_approval", True))
        initial_status = ListingStatus.PENDING_APPROVAL if submit_for_approval else ListingStatus.DRAFT
        coords = None
        if data.get("lat") and data.get("lng"):
            coords = Point(float(data["lng"]), float(data["lat"]), srid=4326)

        prop = Property.objects.create(
            owner=request.user,
            organization=request.user.organization,
            category=data.get("category", "RESIDENTIAL"),
            transaction_type=data.get("transaction_type", "SALE"),
            status=initial_status,
            district_id=int(data["district"]),
            taluk_id=int(data["taluk"]) if data.get("taluk") else None,
            local_body_id=int(data["local_body"]) if data.get("local_body") else None,
            locality_id=int(data["locality"]) if data.get("locality") else None,
            address_line=data.get("address_line", ""),
            coordinates=coords,
            price_inr=Decimal(str(data["price_inr"])),
            area_sqft=int(data["area_sqft"]) if data.get("area_sqft") else None,
            plot_cents=Decimal(str(data["plot_cents"])) if data.get("plot_cents") else None,
            bedrooms=int(data["bedrooms"]) if data.get("bedrooms") not in (None, "") else None,
            bathrooms=int(data["bathrooms"]) if data.get("bathrooms") not in (None, "") else None,
            furnishing=data.get("furnishing") or "",
            facing=data.get("facing") or "",
            possession_status=data.get("possession_status") or "",
            floor_info=data.get("floor_info") or "",
            parking_count=int(data["parking_count"]) if data.get("parking_count") not in (None, "") else 0,
            road_width_ft=int(data["road_width_ft"]) if data.get("road_width_ft") not in (None, "") else None,
            property_age=data.get("property_age") or "",
            amenities=data.get("amenities") if isinstance(data.get("amenities"), list) else [],
            nearby_landmarks=data.get("nearby_landmarks") if isinstance(data.get("nearby_landmarks"), list) else [],
            k_rera_number=data.get("k_rera_number", ""),
            ownership_declared=bool(data.get("ownership_declared", False)),
        )
        for lang_item in contents:
            LocalizedPropertyContent.objects.create(
                property=prop,
                language=lang_item["language"],
                title=lang_item["title"].strip(),
                description=lang_item.get("description", ""),
                is_original_user_text=True,
            )

        if submit_for_approval:
            ListingApprovalHistory.objects.create(
                property=prop,
                reviewed_by=request.user,
                from_status=ListingStatus.DRAFT,
                to_status=ListingStatus.PENDING_APPROVAL,
                reason="New listing submitted for Admin verification.",
            )
        AuditLog.objects.create(
            actor=request.user,
            action="PROPERTY_CREATED",
            target_type="Property",
            target_id=str(prop.id),
            details={"status": initial_status, "category": prop.category},
        )
        return Response(PropertySerializer(prop, context={"request": request}).data, status=status.HTTP_201_CREATED)


class PropertyDetailView(generics.RetrieveAPIView):
    queryset = Property.objects.select_related("district", "locality", "owner", "organization").prefetch_related(
        "localized_contents", "images", "documents", "approval_history__reviewed_by"
    )
    serializer_class = PropertySerializer
    permission_classes = [permissions.AllowAny]

    def get_object(self):
        obj = super().get_object()
        if obj.status != ListingStatus.PUBLISHED and not _can_edit_property(self.request.user, obj):
            from django.http import Http404
            raise Http404("Listing is not published.")
        return obj


def _can_edit_property(user, prop: Property) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.has_role("ADMIN") or prop.owner_id == user.id:
        return True
    return bool(prop.organization_id and user.organization_id == prop.organization_id)


class PropertyDocumentUploadView(APIView):
    """Allows the listing owner/organization to upload requested verification documents."""

    permission_classes = [IsListerRole]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        prop = generics.get_object_or_404(Property, pk=pk)
        if not _can_edit_property(request.user, prop):
            return Response({"detail": "Not authorized for this property."}, status=status.HTTP_403_FORBIDDEN)
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            return Response({"detail": "No file provided."}, status=status.HTTP_400_BAD_REQUEST)
        doc = PropertyDocument.objects.create(
            property=prop,
            uploaded_by=request.user,
            doc_type=request.data.get("doc_type", "OTHER"),
            file=uploaded_file,
            notes=request.data.get("notes", ""),
        )
        return Response(PropertyDocumentSerializer(doc, context={"request": request}).data, status=status.HTTP_201_CREATED)


class PropertyResubmitView(APIView):
    """Updates listing details and resubmits for mandatory Admin review."""

    permission_classes = [IsListerRole]

    def post(self, request, pk):
        prop = generics.get_object_or_404(Property, pk=pk)
        if not _can_edit_property(request.user, prop):
            return Response({"detail": "Not authorized for this property."}, status=status.HTTP_403_FORBIDDEN)

        allowed_from = {ListingStatus.DRAFT, ListingStatus.INFORMATION_REQUIRED, ListingStatus.REJECTED}
        if prop.status not in allowed_from:
            return Response(
                {"detail": f"Cannot resubmit a listing in status {prop.status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = request.data
        for field in ("price_inr", "area_sqft", "plot_cents", "bedrooms", "bathrooms", "address_line", "k_rera_number"):
            if field in data and data[field] not in (None, ""):
                setattr(prop, field, data[field])
        if "ownership_declared" in data:
            prop.ownership_declared = bool(data["ownership_declared"])

        old_status = prop.status
        prop.status = ListingStatus.PENDING_APPROVAL
        prop.save()

        for lang_item in data.get("localized_contents", []):
            lang_code = lang_item.get("language")
            if lang_code in ("en", "ml", "hi") and lang_item.get("title"):
                LocalizedPropertyContent.objects.update_or_create(
                    property=prop,
                    language=lang_code,
                    defaults={
                        "title": lang_item["title"],
                        "description": lang_item.get("description", ""),
                        "is_original_user_text": True,
                    },
                )

        reply_note = data.get("resubmit_note", "Updated listing details and documents for re-review.")
        ListingApprovalHistory.objects.create(
            property=prop,
            reviewed_by=request.user,
            from_status=old_status,
            to_status=ListingStatus.PENDING_APPROVAL,
            reason=f"Lister Resubmission: {reply_note}",
        )
        AuditLog.objects.create(
            actor=request.user,
            action="PROPERTY_RESUBMITTED",
            target_type="Property",
            target_id=str(prop.id),
            details={"from": old_status, "note": reply_note},
        )
        return Response(PropertySerializer(prop, context={"request": request}).data)


class PropertyEditView(APIView):
    """Full listing editor enforcing minor (live) vs material (re-approval) modification rules."""

    permission_classes = [IsListerRole]

    def patch(self, request, pk):
        prop = generics.get_object_or_404(Property, pk=pk)
        if not _can_edit_property(request.user, prop):
            return Response({"detail": "Not authorized for this property."}, status=status.HTTP_403_FORBIDDEN)

        data = request.data
        material_changed = []

        def check_material(field, new_val):
            old_val = getattr(prop, field)
            if isinstance(old_val, Decimal) and new_val not in (None, ""):
                if old_val != Decimal(str(new_val)):
                    material_changed.append(field)
                    setattr(prop, field, Decimal(str(new_val)))
            elif str(old_val or "") != str(new_val or ""):
                material_changed.append(field)
                setattr(prop, field, new_val)

        if "price_inr" in data and data["price_inr"] not in (None, ""):
            check_material("price_inr", data["price_inr"])
        for mf in ("category", "transaction_type", "k_rera_number"):
            if mf in data:
                check_material(mf, data[mf])
        for num_mf in ("area_sqft", "plot_cents"):
            if num_mf in data:
                val = int(data[num_mf]) if (num_mf == "area_sqft" and data[num_mf]) else (Decimal(str(data[num_mf])) if data[num_mf] else None)
                if getattr(prop, num_mf) != val:
                    material_changed.append(num_mf)
                    setattr(prop, num_mf, val)
        if "ownership_declared" in data:
            val = bool(data["ownership_declared"])
            if prop.ownership_declared != val:
                material_changed.append("ownership_declared")
                prop.ownership_declared = val
        for fk_field in ("district", "taluk", "locality"):
            if fk_field in data:
                new_id = int(data[fk_field]) if data[fk_field] else None
                if getattr(prop, f"{fk_field}_id") != new_id:
                    material_changed.append(fk_field)
                    setattr(prop, f"{fk_field}_id", new_id)
        if data.get("lat") and data.get("lng"):
            new_pt = Point(float(data["lng"]), float(data["lat"]), srid=4326)
            if not prop.coordinates or abs(prop.coordinates.x - new_pt.x) > 1e-5 or abs(prop.coordinates.y - new_pt.y) > 1e-5:
                material_changed.append("coordinates")
                prop.coordinates = new_pt

        # Minor fields (update live without triggering re-approval)
        for minor_f in ("furnishing", "facing", "possession_status", "floor_info", "property_age", "address_line"):
            if minor_f in data:
                setattr(prop, minor_f, data[minor_f] or "")
        for minor_int in ("bedrooms", "bathrooms", "parking_count", "road_width_ft"):
            if minor_int in data:
                raw = data[minor_int]
                setattr(prop, minor_int, int(raw) if raw not in (None, "") else (0 if minor_int == "parking_count" else None))
        if "amenities" in data and isinstance(data["amenities"], list):
            prop.amenities = data["amenities"]
        if "nearby_landmarks" in data and isinstance(data["nearby_landmarks"], list):
            prop.nearby_landmarks = data["nearby_landmarks"]

        for lang_item in data.get("localized_contents", []):
            lang_code = lang_item.get("language")
            if lang_code in ("en", "ml", "hi") and lang_item.get("title"):
                LocalizedPropertyContent.objects.update_or_create(
                    property=prop,
                    language=lang_code,
                    defaults={
                        "title": lang_item["title"],
                        "description": lang_item.get("description", ""),
                        "is_original_user_text": True,
                    },
                )

        old_status = prop.status
        requires_reapproval = False
        if prop.status == ListingStatus.PUBLISHED and material_changed:
            prop.status = ListingStatus.PENDING_APPROVAL
            requires_reapproval = True
        elif prop.status in {ListingStatus.DRAFT, ListingStatus.INFORMATION_REQUIRED, ListingStatus.REJECTED} and data.get("submit_for_approval", True):
            prop.status = ListingStatus.PENDING_APPROVAL
            requires_reapproval = True

        prop.save()

        if requires_reapproval or old_status != prop.status:
            note = data.get("resubmit_note") or (
                f"Material fields updated ({', '.join(material_changed)}); sent for Admin re-approval."
                if material_changed
                else "Listing submitted for Admin approval."
            )
            ListingApprovalHistory.objects.create(
                property=prop,
                reviewed_by=request.user,
                from_status=old_status,
                to_status=prop.status,
                reason=note,
            )
            AuditLog.objects.create(
                actor=request.user,
                action="PROPERTY_EDITED_REAPPROVAL",
                target_type="Property",
                target_id=str(prop.id),
                details={"material_changed": material_changed},
            )

        return Response({
            "requires_reapproval": requires_reapproval,
            "material_changed": material_changed,
            "property": PropertySerializer(prop, context={"request": request}).data,
        })


class PropertyImageUploadView(APIView):
    permission_classes = [IsListerRole]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, pk):
        prop = generics.get_object_or_404(Property, pk=pk)
        if not _can_edit_property(request.user, prop):
            return Response({"detail": "Not authorized."}, status=status.HTTP_403_FORBIDDEN)
        img_file = request.FILES.get("file")
        if not img_file:
            return Response({"detail": "No image file provided."}, status=status.HTTP_400_BAD_REQUEST)
        saved_path = default_storage.save(f"property_photos/{prop.id}/{img_file.name}", img_file)
        file_url = request.build_absolute_uri(default_storage.url(saved_path))
        img = PropertyImage.objects.create(
            property=prop,
            image_url=file_url,
            caption=request.data.get("caption", ""),
            is_primary=not prop.images.exists(),
            sort_order=prop.images.count(),
        )
        return Response(PropertyImageSerializer(img).data, status=status.HTTP_201_CREATED)


class PropertyImageDeleteView(APIView):
    permission_classes = [IsListerRole]

    def delete(self, request, pk, img_id):
        prop = generics.get_object_or_404(Property, pk=pk)
        if not _can_edit_property(request.user, prop):
            return Response({"detail": "Not authorized."}, status=status.HTTP_403_FORBIDDEN)
        img = generics.get_object_or_404(PropertyImage, pk=img_id, property=prop)
        img.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PropertyMarkClosedView(APIView):
    """Marks a published property as SOLD or RENTED, hiding it from public search."""

    permission_classes = [IsListerRole]

    def post(self, request, pk):
        prop = generics.get_object_or_404(Property, pk=pk)
        if not _can_edit_property(request.user, prop):
            return Response({"detail": "Not authorized."}, status=status.HTTP_403_FORBIDDEN)
        target_status = request.data.get("status", ListingStatus.SOLD)
        if target_status not in (ListingStatus.SOLD, ListingStatus.RENTED):
            return Response({"detail": "Status must be SOLD or RENTED."}, status=status.HTTP_400_BAD_REQUEST)
        old_status = prop.status
        prop.status = target_status
        prop.save(update_fields=["status", "updated_at"])
        ListingApprovalHistory.objects.create(
            property=prop,
            reviewed_by=request.user,
            from_status=old_status,
            to_status=target_status,
            reason=f"Marked {target_status} by lister.",
        )
        return Response(PropertySerializer(prop, context={"request": request}).data)


class AdminPropertyDecisionView(APIView):
    """Mandatory Admin approval / rejection / info-request workflow."""

    permission_classes = [IsAdminRole]

    def post(self, request, pk):
        prop = generics.get_object_or_404(Property, pk=pk)
        decision = request.data.get("decision")  # PUBLISHED, REJECTED, INFORMATION_REQUIRED, SUSPENDED
        reason = request.data.get("reason", "")
        allowed = {
            ListingStatus.PUBLISHED,
            ListingStatus.REJECTED,
            ListingStatus.INFORMATION_REQUIRED,
            ListingStatus.SUSPENDED,
            ListingStatus.UNDER_REVIEW,
        }
        if decision not in allowed:
            return Response({"detail": "Invalid approval decision."}, status=status.HTTP_400_BAD_REQUEST)

        old_status = prop.status
        prop.status = decision
        prop.admin_feedback = reason
        if decision == ListingStatus.PUBLISHED:
            prop.approved_at = timezone.now()
        prop.save()

        ListingApprovalHistory.objects.create(
            property=prop,
            reviewed_by=request.user,
            from_status=old_status,
            to_status=decision,
            reason=reason,
            checklist_verified=request.data.get("checklist", {}),
        )
        AuditLog.objects.create(
            actor=request.user,
            action=f"PROPERTY_{decision}",
            target_type="Property",
            target_id=str(prop.id),
            details={"from": old_status, "to": decision, "reason": reason},
        )
        return Response(PropertySerializer(prop).data)


def _can_manage_builder_project(user, project: BuilderProject) -> bool:
    if user.has_role("ADMIN"):
        return True
    return user.has_role("BUILDER") and user.organization_id == project.organization_id


class BuilderInventoryView(APIView):
    """Returns Builder Projects -> Buildings -> Floors -> Units inventory."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        projects = BuilderProject.objects.select_related("district").prefetch_related("buildings__floors__units").all()
        if not request.user.has_role("ADMIN"):
            if request.user.organization_id:
                projects = projects.filter(organization_id=request.user.organization_id)
            else:
                return Response([])
        return Response([_serialize_builder_project(p) for p in projects])


class BuilderProjectCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not (request.user.has_role("ADMIN") or request.user.has_role("BUILDER")):
            return Response({"detail": "Only Builders or Admin can create projects."}, status=status.HTTP_403_FORBIDDEN)
        data = request.data
        name = (data.get("name") or "").strip()
        district_id = data.get("district")
        locality_name = (data.get("locality_name") or "").strip()
        k_rera = (data.get("k_rera_project_id") or "").strip()
        if not name or not district_id or not locality_name:
            return Response({"detail": "name, district, and locality_name are required."}, status=status.HTTP_400_BAD_REQUEST)

        org = request.user.organization
        if not org:
            if request.user.has_role("ADMIN"):
                org = Organization.objects.filter(org_type="BUILDER").first()
            if not org:
                org = Organization.objects.create(
                    name=f"{request.user.first_name or request.user.username} Developers",
                    org_type="BUILDER",
                    k_rera_reg_no=k_rera,
                )
                if request.user.has_role("BUILDER"):
                    request.user.organization = org
                    request.user.save(update_fields=["organization"])

        proj = BuilderProject.objects.create(
            organization=org,
            name=name,
            k_rera_project_id=k_rera,
            district_id=int(district_id),
            locality_name=locality_name,
            possession_date=(data.get("possession_date") or "").strip(),
            is_approved=request.user.has_role("ADMIN"),
        )
        initial_tower = (data.get("initial_building") or "").strip()
        if initial_tower:
            Building.objects.create(project=proj, name=initial_tower)
        AuditLog.objects.create(
            actor=request.user,
            action="BUILDER_PROJECT_CREATED",
            target_type="BuilderProject",
            target_id=str(proj.id),
            details={"name": proj.name},
        )
        return Response({"id": proj.id, "name": proj.name}, status=status.HTTP_201_CREATED)


class BuilderBuildingCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, project_id):
        proj = generics.get_object_or_404(BuilderProject, pk=project_id)
        if not _can_manage_builder_project(request.user, proj):
            return Response({"detail": "Not authorized for this project."}, status=status.HTTP_403_FORBIDDEN)
        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"detail": "Building/Tower name is required."}, status=status.HTTP_400_BAD_REQUEST)
        b = Building.objects.create(project=proj, name=name)
        return Response({"id": b.id, "name": b.name}, status=status.HTTP_201_CREATED)


class BuilderFloorCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, building_id):
        b = generics.get_object_or_404(Building, pk=building_id)
        if not _can_manage_builder_project(request.user, b.project):
            return Response({"detail": "Not authorized for this building."}, status=status.HTTP_403_FORBIDDEN)
        try:
            floor_num = int(request.data.get("floor_number"))
        except (TypeError, ValueError):
            return Response({"detail": "Valid floor_number integer is required."}, status=status.HTTP_400_BAD_REQUEST)
        fl, _ = Floor.objects.get_or_create(building=b, floor_number=floor_num)
        return Response({"id": fl.id, "floor_number": fl.floor_number}, status=status.HTTP_201_CREATED)


class BuilderUnitCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, floor_id):
        fl = generics.get_object_or_404(Floor, pk=floor_id)
        if not _can_manage_builder_project(request.user, fl.building.project):
            return Response({"detail": "Not authorized for this floor."}, status=status.HTTP_403_FORBIDDEN)
        data = request.data
        unit_code = (data.get("unit_code") or "").strip()
        bhk_label = (data.get("bhk_label") or "").strip()
        if not unit_code or not bhk_label or not data.get("area_sqft") or not data.get("price_inr"):
            return Response(
                {"detail": "unit_code, bhk_label, area_sqft, and price_inr are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        unit_status = data.get("status", "AVAILABLE")
        if unit_status not in ("AVAILABLE", "ON_HOLD", "BOOKED", "SOLD"):
            unit_status = "AVAILABLE"
        u = ProjectUnit.objects.create(
            floor=fl,
            unit_code=unit_code,
            bhk_label=bhk_label,
            area_sqft=int(data["area_sqft"]),
            price_inr=Decimal(str(data["price_inr"])),
            status=unit_status,
        )
        return Response({"id": u.id, "unit_code": u.unit_code, "status": u.status}, status=status.HTTP_201_CREATED)


class BuilderUnitUpdateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, unit_id):
        u = generics.get_object_or_404(ProjectUnit, pk=unit_id)
        if not _can_manage_builder_project(request.user, u.floor.building.project):
            return Response({"detail": "Not authorized for this unit."}, status=status.HTTP_403_FORBIDDEN)
        data = request.data
        if data.get("unit_code"):
            u.unit_code = str(data["unit_code"]).strip()
        if data.get("bhk_label"):
            u.bhk_label = str(data["bhk_label"]).strip()
        if data.get("area_sqft") not in (None, ""):
            u.area_sqft = int(data["area_sqft"])
        new_status = data.get("status")
        if new_status in ("AVAILABLE", "ON_HOLD", "BOOKED", "SOLD"):
            u.status = new_status
        if data.get("price_inr") not in (None, ""):
            u.price_inr = Decimal(str(data["price_inr"]))
        u.save()
        AuditLog.objects.create(
            actor=request.user,
            action="BUILDER_UNIT_UPDATED",
            target_type="ProjectUnit",
            target_id=str(u.id),
            details={"unit_code": u.unit_code, "status": u.status, "price_inr": str(u.price_inr)},
        )
        return Response({
            "id": u.id,
            "unit_code": u.unit_code,
            "bhk_label": u.bhk_label,
            "area_sqft": u.area_sqft,
            "status": u.status,
            "price_inr": str(u.price_inr),
        })

    def delete(self, request, unit_id):
        u = generics.get_object_or_404(ProjectUnit, pk=unit_id)
        if not _can_manage_builder_project(request.user, u.floor.building.project):
            return Response({"detail": "Not authorized for this unit."}, status=status.HTTP_403_FORBIDDEN)
        code = u.unit_code
        u.delete()
        AuditLog.objects.create(
            actor=request.user,
            action="BUILDER_UNIT_DELETED",
            target_type="ProjectUnit",
            target_id=str(unit_id),
            details={"unit_code": code},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class BuilderProjectDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, project_id):
        proj = generics.get_object_or_404(BuilderProject, pk=project_id)
        if not _can_manage_builder_project(request.user, proj):
            return Response({"detail": "Not authorized for this project."}, status=status.HTTP_403_FORBIDDEN)
        data = request.data
        if (data.get("name") or "").strip():
            proj.name = data["name"].strip()
        if "k_rera_project_id" in data:
            proj.k_rera_project_id = (data.get("k_rera_project_id") or "").strip()
        if data.get("district"):
            proj.district_id = int(data["district"])
        if (data.get("locality_name") or "").strip():
            proj.locality_name = data["locality_name"].strip()
        if "possession_date" in data:
            proj.possession_date = (data.get("possession_date") or "").strip()
        proj.save()
        return Response(_serialize_builder_project(proj))

    def delete(self, request, project_id):
        proj = generics.get_object_or_404(BuilderProject, pk=project_id)
        if not _can_manage_builder_project(request.user, proj):
            return Response({"detail": "Not authorized for this project."}, status=status.HTTP_403_FORBIDDEN)
        proj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BuilderBuildingDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, building_id):
        b = generics.get_object_or_404(Building, pk=building_id)
        if not _can_manage_builder_project(request.user, b.project):
            return Response({"detail": "Not authorized for this building."}, status=status.HTTP_403_FORBIDDEN)
        name = (request.data.get("name") or "").strip()
        if not name:
            return Response({"detail": "Building name is required."}, status=status.HTTP_400_BAD_REQUEST)
        b.name = name
        b.save(update_fields=["name"])
        return Response({"id": b.id, "name": b.name})

    def delete(self, request, building_id):
        b = generics.get_object_or_404(Building, pk=building_id)
        if not _can_manage_builder_project(request.user, b.project):
            return Response({"detail": "Not authorized for this building."}, status=status.HTTP_403_FORBIDDEN)
        b.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BuilderFloorDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, floor_id):
        fl = generics.get_object_or_404(Floor, pk=floor_id)
        if not _can_manage_builder_project(request.user, fl.building.project):
            return Response({"detail": "Not authorized for this floor."}, status=status.HTTP_403_FORBIDDEN)
        fl.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

