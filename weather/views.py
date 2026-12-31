from datetime import datetime
import requests
from django.http import JsonResponse
from django.shortcuts import redirect, render
from django.views.decorators.http import require_GET, require_POST

from .models import Search
from .predictor import predict_tomorrow

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"

WMO_CODES = {
    0: ("Clear sky", "sun"),
    1: ("Mostly clear", "sun"),
    2: ("Partly cloudy", "partly"),
    3: ("Overcast", "cloud"),
    45: ("Foggy", "fog"),
    48: ("Rime fog", "fog"),
    51: ("Light drizzle", "rain"),
    53: ("Drizzle", "rain"),
    55: ("Dense drizzle", "rain"),
    56: ("Freezing drizzle", "snow"),
    57: ("Heavy freeze drizzle", "snow"),
    61: ("Light rain", "rain"),
    63: ("Moderate rain", "rain"),
    65: ("Heavy rain", "rain"),
    66: ("Freezing rain", "snow"),
    67: ("Heavy freeze rain", "snow"),
    71: ("Light snow", "snow"),
    73: ("Snowfall", "snow"),
    75: ("Heavy snow", "snow"),
    77: ("Snow grains", "snow"),
    80: ("Rain showers", "rain"),
    81: ("Moderate showers", "rain"),
    82: ("Violent showers", "rain"),
    85: ("Snow showers", "snow"),
    86: ("Heavy snow showers", "snow"),
    95: ("Thunderstorm", "storm"),
    96: ("Thunderstorm & hail", "storm"),
    99: ("Severe thunderstorm", "storm"),
}

COMPASS_POINTS = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
]


def _weather_meta(code):
    return WMO_CODES.get(int(code) if code is not None else 0, ("Variable sky", "partly"))


def _compass_dir(degrees):
    if degrees is None:
        return "—"
    return COMPASS_POINTS[round((degrees % 360) / 22.5) % 16]


def _format_place_label(name, admin1=None, country=None):
    return ", ".join(filter(None, [name, admin1, country]))


def _temp_mood(temp_c):
    if temp_c >= 30:
        return {"key": "hot", "label": "Bright & Hot"}
    if temp_c >= 22:
        return {"key": "warm", "label": "Sunny & Warm"}
    if temp_c >= 14:
        return {"key": "mild", "label": "Mild & Partly Clouded"}
    if temp_c >= 6:
        return {"key": "cool", "label": "Cool & Cloud-Covered"}
    return {"key": "cold", "label": "Cold & Overcast"}


def _recent_history(limit=6):
    seen = set()
    items = []
    for row in Search.objects.order_by("-searched_at")[:30]:
        key = row.city.strip().lower()
        if key in seen:
            continue
        seen.add(key)
        short_name = row.city.split(",")[0].strip()
        items.append(
            {
                "id": row.id,
                "city": row.city,
                "short": short_name,
                "temperature": round(row.temperature, 1),
                "searched_at": row.searched_at.isoformat(),
            }
        )
        if len(items) >= limit:
            break
    return items


def _fetch_suggestions(query, count=6):
    response = requests.get(
        GEOCODING_URL,
        params={"name": query, "count": count, "language": "en", "format": "json"},
        timeout=8,
    )
    response.raise_for_status()
    payload = response.json()
    raw = payload.get("results") or []
    results = []
    seen = set()
    for p in raw:
        name = (p.get("name") or "").strip()
        admin1 = (p.get("admin1") or "").strip()
        country = (p.get("country") or "").strip()
        if not name:
            continue
        label = _format_place_label(name, admin1, country)
        dedupe = (label.lower(), round(float(p.get("latitude", 0)), 2))
        if dedupe in seen:
            continue
        seen.add(dedupe)
        results.append(
            {
                "id": p.get("id"),
                "name": name,
                "admin1": admin1,
                "country": country,
                "country_code": (p.get("country_code") or "").upper(),
                "label": label,
                "lat": p["latitude"],
                "lon": p["longitude"],
                "timezone": p.get("timezone") or "auto",
            }
        )
    return results


def _fetch_weather_payload(lat, lon, label, name_hint=None):
    response = requests.get(
        FORECAST_URL,
        params={
            "latitude": lat,
            "longitude": lon,
            "current": (
                "temperature_2m,relative_humidity_2m,apparent_temperature,"
                "precipitation,weather_code,cloud_cover,pressure_msl,"
                "wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day"
            ),
            "hourly": "temperature_2m,wind_speed_10m,precipitation_probability,weather_code",
            "daily": (
                "weather_code,temperature_2m_max,temperature_2m_min,"
                "sunrise,sunset,uv_index_max,precipitation_sum,"
                "precipitation_probability_max"
            ),
            "timezone": "auto",
            "forecast_days": 7,
        },
        timeout=12,
    )
    response.raise_for_status()
    data = response.json()
    current = data.get("current") or {}
    hourly = data.get("hourly") or {}
    daily = data.get("daily") or {}

    temp = round(float(current.get("temperature_2m", 0)), 1)
    condition, icon = _weather_meta(current.get("weather_code", 0))

    # Local time & solar cycle progress
    curr_time_str = current.get("time", "")
    local_time = "—"
    local_date = "—"
    curr_dt = None
    if curr_time_str:
        try:
            curr_dt = datetime.fromisoformat(curr_time_str)
            local_time = curr_dt.strftime("%I:%M %p").lstrip("0")
            local_date = curr_dt.strftime("%A, %d %B %Y")
        except ValueError:
            pass

    sunrises = daily.get("sunrise") or []
    sunsets = daily.get("sunset") or []
    sunrise_label, sunset_label = "—", "—"
    solar_progress = 0.5
    is_daylight = bool(current.get("is_day", 1))
    if sunrises and sunsets and curr_dt:
        try:
            sr_dt = datetime.fromisoformat(sunrises[0])
            ss_dt = datetime.fromisoformat(sunsets[0])
            sunrise_label = sr_dt.strftime("%I:%M %p").lstrip("0")
            sunset_label = ss_dt.strftime("%I:%M %p").lstrip("0")
            total = (ss_dt - sr_dt).total_seconds()
            elapsed = (curr_dt - sr_dt).total_seconds()
            if total > 0:
                solar_progress = max(0.0, min(1.0, elapsed / total))
            is_daylight = sr_dt <= curr_dt <= ss_dt
        except ValueError:
            pass

    # Hourly wind status (next 18 hours from current hour)
    h_times = hourly.get("time") or []
    h_winds = hourly.get("wind_speed_10m") or []
    h_temps = hourly.get("temperature_2m") or []
    start_idx = 0
    if curr_time_str and h_times:
        hour_prefix = curr_time_str[:13]
        for i, ts in enumerate(h_times):
            if ts[:13] >= hour_prefix:
                start_idx = i
                break

    wind_series = []
    peak_wind = 0.0
    peak_hour = "—"
    for i in range(start_idx, min(start_idx + 18, len(h_times))):
        speed = float(h_winds[i] or 0) if i < len(h_winds) else 0.0
        htemp = float(h_temps[i] or temp) if i < len(h_temps) else temp
        try:
            dt = datetime.fromisoformat(h_times[i])
            hlbl = dt.strftime("%I %p").lstrip("0")
        except ValueError:
            hlbl = h_times[i][11:16]
        if speed >= peak_wind:
            peak_wind = speed
            peak_hour = hlbl
        wind_series.append(
            {
                "hour": hlbl,
                "speed": round(speed, 1),
                "temp": round(htemp, 1),
            }
        )

    # 7-day forecast
    d_times = daily.get("time") or []
    d_codes = daily.get("weather_code") or []
    d_max = daily.get("temperature_2m_max") or []
    d_min = daily.get("temperature_2m_min") or []
    d_rain_prob = daily.get("precipitation_probability_max") or []
    d_precip = daily.get("precipitation_sum") or []
    d_uv = daily.get("uv_index_max") or []

    forecast = []
    for i, day_str in enumerate(d_times[:7]):
        try:
            dt = datetime.fromisoformat(day_str)
            day_short = "Today" if i == 0 else dt.strftime("%a")
            date_label = dt.strftime("%b %d")
        except ValueError:
            day_short, date_label = day_str, ""
        d_cond, d_icon = _weather_meta(d_codes[i] if i < len(d_codes) else 0)
        forecast.append(
            {
                "day": day_short,
                "date": date_label,
                "is_today": i == 0,
                "condition": d_cond,
                "icon": d_icon,
                "temp_min": round(float(d_min[i] or 0), 0) if i < len(d_min) else 0,
                "temp_max": round(float(d_max[i] or 0), 0) if i < len(d_max) else 0,
                "rain_prob": int(d_rain_prob[i] or 0) if i < len(d_rain_prob) else 0,
                "precip": round(float(d_precip[i] or 0), 1) if i < len(d_precip) else 0.0,
            }
        )

    # AI tomorrow max temperature prediction
    prediction = None
    prediction_error = None
    try:
        prediction = predict_tomorrow(lat, lon)
    except (requests.RequestException, ValueError, KeyError) as exc:
        prediction_error = f"AI forecast unavailable ({exc})"

    # Save search history
    Search.objects.create(city=label[:100], temperature=temp)

    short_city = (name_hint or label.split(",")[0]).strip()
    return {
        "city": label,
        "short_city": short_city,
        "lat": round(float(lat), 4),
        "lon": round(float(lon), 4),
        "timezone": data.get("timezone_abbreviation") or "",
        "local_time": local_time,
        "local_date": local_date,
        "temperature": temp,
        "feels_like": round(float(current.get("apparent_temperature", temp)), 1),
        "humidity": int(current.get("relative_humidity_2m", 0)),
        "pressure": round(float(current.get("pressure_msl", 0))),
        "cloud_cover": int(current.get("cloud_cover", 0)),
        "precipitation": round(float(current.get("precipitation", 0)), 1),
        "wind": round(float(current.get("wind_speed_10m", 0)), 1),
        "wind_gusts": round(float(current.get("wind_gusts_10m", 0)), 1),
        "wind_dir": _compass_dir(current.get("wind_direction_10m")),
        "uv_index": round(float(d_uv[0] or 0), 1) if d_uv else 0.0,
        "today_min": forecast[0]["temp_min"] if forecast else temp,
        "today_max": forecast[0]["temp_max"] if forecast else temp,
        "today_precip": forecast[0]["precip"] if forecast else 0.0,
        "condition": condition,
        "icon": icon,
        "mood": _temp_mood(temp),
        "solar": {
            "sunrise": sunrise_label,
            "sunset": sunset_label,
            "progress": round(solar_progress, 3),
            "is_daylight": is_daylight,
        },
        "wind_series": wind_series,
        "peak_wind": round(peak_wind, 1),
        "peak_hour": peak_hour,
        "forecast": forecast,
        "ai": prediction,
        "ai_error": prediction_error,
        "history": _recent_history(),
    }


@require_GET
def suggest_cities(request):
    query = request.GET.get("q", "").strip()
    if len(query) < 2:
        return JsonResponse({"results": []})
    try:
        results = _fetch_suggestions(query, count=6)
        return JsonResponse({"results": results})
    except (requests.RequestException, ValueError):
        return JsonResponse(
            {
                "results": [],
                "error": "Could not reach city search service. Check internet connection.",
            },
            status=503,
        )


@require_GET
def api_weather(request):
    lat_raw = request.GET.get("lat")
    lon_raw = request.GET.get("lon")
    label = request.GET.get("label", "").strip()
    city = request.GET.get("city", "").strip()
    name_hint = request.GET.get("name", "").strip() or None

    try:
        if lat_raw is not None and lon_raw is not None:
            lat = float(lat_raw)
            lon = float(lon_raw)
            if not label:
                label = name_hint or f"{lat:.2f}, {lon:.2f}"
        elif city:
            matches = _fetch_suggestions(city, count=5)
            if not matches:
                return JsonResponse(
                    {"error": f'"{city}" is not listed. Please choose a valid city.'},
                    status=404,
                )
            chosen = matches[0]
            lat, lon = chosen["lat"], chosen["lon"]
            label = chosen["label"]
            name_hint = chosen["name"]
        else:
            return JsonResponse(
                {"error": "Please enter and select a city from the suggestions."},
                status=400,
            )

        payload = _fetch_weather_payload(lat, lon, label, name_hint=name_hint)
        return JsonResponse(payload)
    except ValueError:
        return JsonResponse({"error": "Invalid city coordinates."}, status=400)
    except requests.RequestException:
        return JsonResponse(
            {"error": "Unable to fetch weather data right now. Please try again."},
            status=503,
        )


@require_POST
def clear_history(request):
    Search.objects.all().delete()
    if request.headers.get("X-Requested-With") == "fetch":
        return JsonResponse({"ok": True, "history": []})
    return redirect("home")


def home(request):
    history = _recent_history()
    return render(
        request,
        "weather/home.html",
        {"history": history},
    )
