from django.urls import path

from apps.core.views import IndianStatesListView, PincodeLookupView, StateCitiesListView

app_name = "locations"

urlpatterns = [
    path("pincode/<str:pincode>/", PincodeLookupView.as_view(), name="pincode-lookup"),
    path("states/", IndianStatesListView.as_view(), name="states-list"),
    path("cities/", StateCitiesListView.as_view(), name="cities-list"),
]
