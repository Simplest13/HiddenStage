"""Server-side role permissions.

These are coarse role gates. Every object-level read or write is additionally
scoped by queryset and ownership checks in the views and services; a role check
alone is never sufficient authorization.
"""

from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.profiles.models import ProviderKind, ProviderProfile


class IsCustomer(BasePermission):
    message = "This action is only available to customer accounts."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_customer)


class IsProvider(BasePermission):
    message = "This action is only available to provider accounts."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_provider)


class IsManager(BasePermission):
    message = "This action is only available to Manager accounts."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_provider
            and ProviderProfile.objects.filter(
                user=user, kind=ProviderKind.MANAGER
            ).exists()
        )


class IsStaffUser(BasePermission):
    message = "This action requires an administrator account."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.is_superuser:
            return True
        if not user.is_staff:
            return False
        if request.method in SAFE_METHODS:
            return bool(
                user.has_perm("administration.view_adminauditlog")
                or user.has_perm("administration.change_adminauditlog")
            )
        return user.has_perm("administration.change_adminauditlog")


class IsCommunicationReportViewer(BasePermission):
    message = "View communication report permission is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and (
                user.is_superuser
                or (
                    user.is_staff
                    and user.has_perm("network.view_communicationreport")
                )
            )
        )


class IsCommunicationReportReviewer(BasePermission):
    message = "Change communication report permission is required."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and (
                user.is_superuser
                or (
                    user.is_staff
                    and user.has_perm("network.change_communicationreport")
                )
            )
        )


class IsCustomerOrProvider(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(
            user and user.is_authenticated and (user.is_customer or user.is_provider)
        )


class ReadOnly(BasePermission):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS
