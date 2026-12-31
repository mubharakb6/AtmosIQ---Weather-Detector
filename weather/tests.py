from unittest.mock import MagicMock, patch

import requests
from django.test import TestCase
from django.urls import reverse

from .models import Search


def _mock_response(payload, status_code=200):
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = payload
    resp.raise_for_status.return_value = None
    return resp


class WeatherDashboardTests(TestCase):
    def test_home_renders_glass_dashboard(self):
        response = self.client.get(reverse("home"))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "AtmosIQ")
        self.assertContains(response, 'id="city-input"')
        self.assertContains(response, 'id="suggestions-list"')
        self.assertContains(response, 'id="sky-stage"')

    def test_suggest_short_query_returns_empty(self):
        response = self.client.get(reverse("suggest_cities"), {"q": "a"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"results": []})

    @patch("weather.views.requests.get")
    def test_suggest_returns_formatted_results(self, mock_get):
        mock_get.return_value = _mock_response(
            {
                "results": [
                    {
                        "id": 2643743,
                        "name": "London",
                        "admin1": "England",
                        "country": "United Kingdom",
                        "country_code": "GB",
                        "latitude": 51.5085,
                        "longitude": -0.1257,
                        "timezone": "Europe/London",
                    }
                ]
            }
        )
        response = self.client.get(reverse("suggest_cities"), {"q": "Lond"})
        self.assertEqual(response.status_code, 200)
        results = response.json()["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["label"], "London, England, United Kingdom")
        self.assertEqual(results[0]["country_code"], "GB")

    @patch("weather.views.predict_tomorrow")
    @patch("weather.views.requests.get")
    def test_unlisted_city_stops_before_weather_and_ml(self, mock_get, mock_predict):
        mock_get.return_value = _mock_response({"results": []})
        response = self.client.get(reverse("api_weather"), {"city": "ZzzNoSuchCity"})
        self.assertEqual(response.status_code, 404)
        self.assertIn("not listed", response.json()["error"])
        mock_predict.assert_not_called()
        self.assertEqual(Search.objects.count(), 0)

    @patch("weather.views.predict_tomorrow")
    @patch("weather.views.requests.get")
    def test_api_weather_returns_full_payload_and_saves_history(
        self, mock_get, mock_predict
    ):
        mock_get.return_value = _mock_response(
            {
                "timezone_abbreviation": "GMT",
                "current": {
                    "time": "2026-12-31T10:30",
                    "temperature_2m": 32.4,
                    "apparent_temperature": 34.1,
                    "relative_humidity_2m": 42,
                    "pressure_msl": 1015,
                    "cloud_cover": 10,
                    "precipitation": 0.0,
                    "weather_code": 0,
                    "wind_speed_10m": 12.5,
                    "wind_direction_10m": 180,
                    "wind_gusts_10m": 18.0,
                    "is_day": 1,
                },
                "hourly": {
                    "time": [f"2026-12-31T{h:02d}:00" for h in range(24)],
                    "temperature_2m": [28.0 + (h % 5) for h in range(24)],
                    "wind_speed_10m": [8.0 + (h % 6) for h in range(24)],
                },
                "daily": {
                    "time": [f"2026-12-31" if i == 0 else f"2027-01-0{i}" for i in range(7)],
                    "weather_code": [0, 1, 2, 3, 61, 0, 2],
                    "temperature_2m_max": [33, 32, 31, 29, 27, 30, 32],
                    "temperature_2m_min": [22, 21, 21, 20, 19, 20, 21],
                    "sunrise": ["2026-12-31T06:30"] * 7,
                    "sunset": ["2026-12-31T18:10"] * 7,
                    "uv_index_max": [8.2] * 7,
                    "precipitation_sum": [0.0, 0.0, 0.2, 1.0, 5.4, 0.0, 0.0],
                    "precipitation_probability_max": [0, 5, 20, 35, 70, 10, 15],
                },
            }
        )
        mock_predict.return_value = {
            "prediction": 31.8,
            "rmse": 1.42,
            "baseline": 1.78,
            "beats_baseline": True,
            "samples": 1810,
        }

        response = self.client.get(
            reverse("api_weather"),
            {
                "lat": 25.2048,
                "lon": 55.2708,
                "label": "Dubai, Dubai, United Arab Emirates",
                "name": "Dubai",
            },
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["mood"]["key"], "hot")
        self.assertEqual(data["ai"]["prediction"], 31.8)
        self.assertEqual(len(data["forecast"]), 7)
        self.assertGreater(len(data["wind_series"]), 0)
        self.assertEqual(Search.objects.count(), 1)

    @patch("weather.views.requests.get")
    def test_suggest_handles_network_failure(self, mock_get):
        mock_get.side_effect = requests.ConnectionError("offline")
        response = self.client.get(reverse("suggest_cities"), {"q": "Tokyo"})
        self.assertEqual(response.status_code, 503)
        self.assertIn("error", response.json())

    def test_clear_history_endpoint(self):
        Search.objects.create(city="Paris, France", temperature=14.0)
        response = self.client.post(
            reverse("clear_history"), HTTP_X_REQUESTED_WITH="fetch"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"ok": True, "history": []})
        self.assertEqual(Search.objects.count(), 0)
