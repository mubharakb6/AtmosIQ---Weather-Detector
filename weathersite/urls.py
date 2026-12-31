from django.urls import path

from weather import views

urlpatterns = [
    path("", views.home, name="home"),
    path("api/suggest/", views.suggest_cities, name="suggest_cities"),
    path("api/weather/", views.api_weather, name="api_weather"),
    path("clear-history/", views.clear_history, name="clear_history"),
]
