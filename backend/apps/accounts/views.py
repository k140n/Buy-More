from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AuditLog, User
from .permissions import IsAdminRole
from .serializers import AuditLogSerializer, RegisterSerializer, UserSerializer


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        lang = request.data.get("preferred_language")
        if lang in ("en", "ml", "hi"):
            request.user.preferred_language = lang
            request.user.save(update_fields=["preferred_language"])
        return Response(UserSerializer(request.user).data)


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

