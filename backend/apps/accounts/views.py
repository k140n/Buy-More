from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AuditLog, Organization, RoleCode, User
from .permissions import IsAdminRole
from .serializers import AuditLogSerializer, OrganizationSerializer, RegisterSerializer, UserSerializer


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        user = request.user
        data = request.data

        if "phone" in data:
            new_phone = (data.get("phone") or "").strip() or None
            if new_phone and User.objects.filter(phone=new_phone).exclude(pk=user.pk).exists():
                return Response(
                    {"detail": "This phone number is already linked to another account."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.phone = new_phone

        for field in ("first_name", "last_name", "email", "k_rera_agent_no"):
            if field in data:
                setattr(user, field, (data.get(field) or "").strip())

        lang = data.get("preferred_language")
        if lang in ("en", "ml", "hi"):
            user.preferred_language = lang

        user.save()

        # Organization updates for primary Broker / Builder
        org_data = data.get("organization")
        if (
            isinstance(org_data, dict)
            and user.active_role in (RoleCode.AGENT_BROKER, RoleCode.BUILDER)
            and not user.is_subordinate_agent
        ):
            if user.organization:
                org = user.organization
                if "name" in org_data and (org_data.get("name") or "").strip():
                    org.name = org_data["name"].strip()
                for str_f in (
                    "k_rera_reg_no",
                    "gstin",
                    "logo_url",
                    "banner_url",
                    "tagline",
                    "bio",
                    "total_sqft_delivered",
                    "office_address",
                    "public_phone",
                    "public_email",
                    "website_url",
                ):
                    if str_f in org_data:
                        setattr(org, str_f, (org_data.get(str_f) or "").strip())
                for int_f in ("established_year", "completed_projects_count", "ongoing_projects_count"):
                    if int_f in org_data:
                        raw = org_data.get(int_f)
                        if int_f == "established_year":
                            org.established_year = int(raw) if raw not in (None, "") else None
                        else:
                            setattr(org, int_f, int(raw) if raw not in (None, "") else 0)
                for list_f in ("certifications", "operating_districts"):
                    if list_f in org_data and isinstance(org_data.get(list_f), list):
                        setattr(org, list_f, org_data[list_f])
                org.save()
            elif (org_data.get("name") or "").strip():
                org = Organization.objects.create(
                    name=org_data["name"].strip(),
                    org_type="BUILDER" if user.active_role == RoleCode.BUILDER else "BROKERAGE",
                    k_rera_reg_no=(org_data.get("k_rera_reg_no") or "").strip(),
                    gstin=(org_data.get("gstin") or "").strip(),
                    tagline=(org_data.get("tagline") or "").strip(),
                    bio=(org_data.get("bio") or "").strip(),
                )
                user.organization = org
                user.save(update_fields=["organization"])

        AuditLog.objects.create(
            actor=user,
            action="PROFILE_UPDATED",
            target_type="User",
            target_id=str(user.id),
            details={"fields": list(data.keys())},
        )
        return Response(UserSerializer(user).data)


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        current = request.data.get("current_password") or ""
        new_pw = request.data.get("new_password") or ""
        if not request.user.check_password(current):
            return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        if len(new_pw) < 6:
            return Response(
                {"detail": "New password must be at least 6 characters."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        request.user.set_password(new_pw)
        request.user.save(update_fields=["password"])
        AuditLog.objects.create(
            actor=request.user,
            action="PASSWORD_CHANGED",
            target_type="User",
            target_id=str(request.user.id),
        )
        return Response({"detail": "Password updated successfully."})


class SubordinateTeamView(APIView):
    """Lists subordinate agents inside a Broker's organization."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not request.user.organization_id:
            return Response([])
        members = User.objects.filter(organization_id=request.user.organization_id)
        return Response(UserSerializer(members, many=True).data)


class AuditLogListView(generics.ListAPIView):
    queryset = AuditLog.objects.select_related("actor").all()[:100]
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdminRole]


class PublicBuilderProfileView(APIView):
    """Public storefront for a Builder / Developer or Brokerage organization with its published listings."""

    permission_classes = [permissions.AllowAny]

    def get(self, request, pk):
        from apps.properties.models import BuilderProject, ListingStatus, Property
        from apps.properties.views import PropertySerializer, _serialize_builder_project

        org = generics.get_object_or_404(Organization, pk=pk)
        listings = (
            Property.objects.select_related("district", "locality", "owner", "organization")
            .prefetch_related("localized_contents", "images")
            .filter(organization=org, status=ListingStatus.PUBLISHED)
            .order_by("-is_featured", "-created_at")
        )
        projects = (
            BuilderProject.objects.select_related("district")
            .prefetch_related("buildings__floors__units")
            .filter(organization=org, is_approved=True)
        )
        return Response({
            "organization": OrganizationSerializer(org).data,
            "listings": PropertySerializer(listings, many=True, context={"request": request}).data,
            "projects": [_serialize_builder_project(p) for p in projects],
        })

