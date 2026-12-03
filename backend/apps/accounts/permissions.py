from rest_framework import permissions


class HasRole(permissions.BasePermission):
    """Checks that the authenticated user holds one of the allowed active roles."""

    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_superuser:
            return True
        if not self.allowed_roles:
            return True
        return user.active_role in self.allowed_roles


class IsAdminRole(HasRole):
    allowed_roles = ("ADMIN",)


class IsListerRole(HasRole):
    allowed_roles = ("ADMIN", "AGENT_BROKER", "BUILDER", "OWNER")

