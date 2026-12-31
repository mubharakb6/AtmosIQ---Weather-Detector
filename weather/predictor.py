from datetime import date, timedelta
import threading

import numpy as np
import pandas as pd
import requests
from sklearn.ensemble import RandomForestRegressor

DAILY = "temperature_2m_max,temperature_2m_min,precipitation_sum"
BASE_COLS = DAILY.split(",")
FEATURES = BASE_COLS + ["temp_range", "day_sin", "day_cos"]

_CACHE = {}
_CACHE_LOCK = threading.Lock()


def _add_features(df):
    dt = pd.to_datetime(df["time"])
    doy = dt.dt.dayofyear
    angle = 2.0 * np.pi * doy / 365.25
    df = df.copy()
    df["date"] = dt
    df["temp_range"] = df["temperature_2m_max"] - df["temperature_2m_min"]
    df["day_sin"] = np.sin(angle)
    df["day_cos"] = np.cos(angle)
    return df


def fetch(url, lat, lon, **extra):
    params = {
        "latitude": lat,
        "longitude": lon,
        "daily": DAILY,
        "timezone": "auto",
        **extra,
    }
    response = requests.get(url, params=params, timeout=30)
    response.raise_for_status()
    payload = response.json()
    if "daily" not in payload:
        raise ValueError("Missing daily weather data in Open-Meteo response.")
    df = pd.DataFrame(payload["daily"])
    return _add_features(df)


def predict_tomorrow(lat, lon):
    cache_key = (round(float(lat), 2), round(float(lon), 2), date.today().isoformat())
    with _CACHE_LOCK:
        cached = _CACHE.get(cache_key)
    if cached is not None:
        return cached

    end = date.today() - timedelta(days=7)
    data = fetch(
        "https://archive-api.open-meteo.com/v1/archive",
        lat,
        lon,
        start_date=end - timedelta(days=5 * 365),
        end_date=end,
    )
    data["target"] = data["temperature_2m_max"].shift(-1)
    next_gap = (data["date"].shift(-1) - data["date"]).dt.days
    data = data[next_gap == 1].dropna(subset=FEATURES + ["target"])

    if len(data) < 60:
        raise ValueError("Not enough historical weather data for prediction.")

    split = int(len(data) * 0.8)  # train on older days, test on newer
    train, test = data.iloc[:split], data.iloc[split:]
    model = RandomForestRegressor(
        n_estimators=100, min_samples_leaf=5, random_state=42, n_jobs=-1
    )
    model.fit(train[FEATURES], train["target"])
    rmse = float(
        np.sqrt(np.mean((test["target"] - model.predict(test[FEATURES])) ** 2))
    )
    baseline = float(
        np.sqrt(np.mean((test["target"] - test["temperature_2m_max"]) ** 2))
    )
    print(f"Baseline RMSE: {baseline:.2f}  Model RMSE: {rmse:.2f}")

    today = fetch(
        "https://api.open-meteo.com/v1/forecast", lat, lon, forecast_days=1
    )
    if today.empty or today[FEATURES].isna().any().any():
        raise ValueError("Incomplete current-day forecast data for prediction.")

    model.fit(data[FEATURES], data["target"])  # retrain on all data
    prediction = float(model.predict(today[FEATURES].iloc[[0]])[0])
    result = {
        "prediction": round(prediction, 1),
        "rmse": round(rmse, 2),
        "baseline": round(baseline, 2),
        "beats_baseline": rmse < baseline,
        "samples": int(len(data)),
    }
    with _CACHE_LOCK:
        if len(_CACHE) > 64:
            _CACHE.clear()
        _CACHE[cache_key] = result
    return result
