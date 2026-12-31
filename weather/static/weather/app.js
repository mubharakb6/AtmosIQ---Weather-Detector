(() => {
  "use strict";

  const root = document.documentElement;

  const els = {
    greeting: document.getElementById("greeting-text"),
    dateLine: document.getElementById("date-line"),
    liveClock: document.getElementById("live-clock"),
    clockTz: document.getElementById("clock-tz"),

    searchForm: document.getElementById("city-search-form"),
    searchBar: document.getElementById("search-bar"),
    cityInput: document.getElementById("city-input"),
    clearInputBtn: document.getElementById("clear-input-btn"),
    searchBtn: document.getElementById("search-btn"),
    searchFeedback: document.getElementById("search-feedback"),
    suggestionsList: document.getElementById("suggestions-list"),

    heroCard: document.getElementById("hero-card"),
    heroCity: document.getElementById("hero-city"),
    heroTime: document.getElementById("hero-time"),
    moodBadge: document.getElementById("mood-badge"),
    heroTemp: document.getElementById("hero-temp"),
    heroCondition: document.getElementById("hero-condition"),
    heroHl: document.getElementById("hero-hl"),
    heroCloud: document.getElementById("hero-cloud"),
    previewBar: document.getElementById("sky-preview-bar"),

    solarStatus: document.getElementById("solar-status"),
    solarPath: document.getElementById("solar-progress-path"),
    solarDot: document.getElementById("solar-dot-group"),
    sunriseTime: document.getElementById("sunrise-time"),
    sunsetTime: document.getElementById("sunset-time"),

    windBars: document.getElementById("wind-bars"),
    windDirChip: document.getElementById("wind-dir-chip"),
    windSpeed: document.getElementById("wind-speed"),
    windGusts: document.getElementById("wind-gusts"),
    windPeak: document.getElementById("wind-peak"),

    mFeels: document.getElementById("m-feels"),
    mHumidity: document.getElementById("m-humidity"),
    mPressure: document.getElementById("m-pressure"),
    mUv: document.getElementById("m-uv"),
    mUvNote: document.getElementById("m-uv-note"),
    mClouds: document.getElementById("m-clouds"),
    mPrecip: document.getElementById("m-precip"),

    aiPill: document.getElementById("ai-pill"),
    aiPrediction: document.getElementById("ai-prediction"),
    aiDesc: document.getElementById("ai-desc"),
    aiRmse: document.getElementById("ai-rmse"),
    aiBaseline: document.getElementById("ai-baseline"),
    aiSamples: document.getElementById("ai-samples"),
    aiError: document.getElementById("ai-error"),

    cityTabs: document.getElementById("city-tabs"),
    clearHistoryBtn: document.getElementById("clear-history-btn"),
    railClearBtn: document.getElementById("rail-clear-btn"),
    forecastGrid: document.getElementById("forecast-grid"),

    mapCoords: document.getElementById("map-coords"),
    mapEmpty: document.getElementById("map-empty-overlay"),
    mapZoomIn: document.getElementById("map-zoom-in"),
    mapZoomOut: document.getElementById("map-zoom-out"),
    mapRecenter: document.getElementById("map-recenter"),

    toast: document.getElementById("toast"),
  };

  const state = {
    suggestions: [],
    lastSuggestedQuery: "",
    activeIndex: -1,
    selectedPlace: null,
    debounceTimer: null,
    suggestController: null,
    weatherController: null,
    isLoadingWeather: false,
    activeCityLabel: "",
    history: JSON.parse(document.getElementById("initial-history")?.textContent || "[]"),
    map: null,
    mapMarker: null,
    lastCoords: null,
    toastTimer: null,
  };

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function escHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getCsrfToken() {
    const input = els.searchForm?.querySelector("input[name='csrfmiddlewaretoken']");
    if (input?.value) return input.value;
    const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("is-hidden");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.classList.add("is-hidden");
    }, 2800);
  }

  /* ---------- Weather SVG Icons ---------- */
  function weatherIconSvg(icon) {
    switch (icon) {
      case "sun":
        return `<svg viewBox="0 0 40 40" fill="none">
          <circle cx="20" cy="20" r="8" fill="#fde047"/>
          <g stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round">
            <path d="M20 4v4M20 32v4M4 20h4M32 20h4M8.7 8.7l2.8 2.8M28.5 28.5l2.8 2.8M31.3 8.7l-2.8 2.8M11.5 28.5l-2.8 2.8"/>
          </g>
        </svg>`;
      case "partly":
        return `<svg viewBox="0 0 40 40" fill="none">
          <circle cx="15" cy="14" r="6" fill="#fde047"/>
          <path d="M12 29h17a5.5 5.5 0 0 0 .5-11 7 7 0 0 0-13.2-2A5.5 5.5 0 0 0 12 29Z" fill="#e2e8f0"/>
        </svg>`;
      case "cloud":
      case "fog":
        return `<svg viewBox="0 0 40 40" fill="none">
          <path d="M10 28h20a5.5 5.5 0 0 0 .7-10.9A7.5 7.5 0 0 0 16.5 14 5.5 5.5 0 0 0 10 28Z" fill="#cbd5e1"/>
        </svg>`;
      case "rain":
        return `<svg viewBox="0 0 40 40" fill="none">
          <path d="M10 24h20a5 5 0 0 0 .6-10A7 7 0 0 0 17 11.4 5.2 5.2 0 0 0 10 24Z" fill="#cbd5e1"/>
          <g stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round">
            <path d="M14 28l-2 5M21 28l-2 6M28 28l-2 5"/>
          </g>
        </svg>`;
      case "storm":
        return `<svg viewBox="0 0 40 40" fill="none">
          <path d="M10 23h20a5 5 0 0 0 .6-10A7 7 0 0 0 17 10.6 5.2 5.2 0 0 0 10 23Z" fill="#94a3b8"/>
          <path d="M21 22l-4 7h4l-2 6 6-8h-4l2-5Z" fill="#fde047"/>
        </svg>`;
      case "snow":
        return `<svg viewBox="0 0 40 40" fill="none">
          <path d="M10 23h20a5 5 0 0 0 .6-10A7 7 0 0 0 17 10.6 5.2 5.2 0 0 0 10 23Z" fill="#dbeafe"/>
          <g fill="#bae6fd">
            <circle cx="14" cy="29" r="2"/><circle cx="20" cy="32" r="2"/><circle cx="26" cy="29" r="2"/>
          </g>
        </svg>`;
      default:
        return weatherIconSvg("partly");
    }
  }

  /* ---------- Twinkling Starfield ---------- */
  function initStarfield() {
    const canvas = document.getElementById("starfield");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let stars = [];

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const count = Math.min(130, Math.floor((canvas.width * canvas.height) / 11500));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.45 + 0.35,
        a: Math.random() * 0.6 + 0.18,
        speed: Math.random() * 0.012 + 0.004,
        phase: Math.random() * Math.PI * 2,
      }));
    }

    function draw(t) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(t * s.speed * 0.08 + s.phase);
        ctx.fillStyle = `rgba(241, 245, 249, ${(s.a * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(draw);
    }

    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(draw);
  }

  /* ---------- Live Clock & Greeting ---------- */
  function updateClock() {
    const now = new Date();
    const h = now.getHours();
    const greet = h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening";
    els.greeting.textContent = greet;
    els.dateLine.textContent = now.toLocaleDateString(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    els.liveClock.textContent = now.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  /* ---------- Temperature-Driven Sun & Cloud Physics ---------- */
  function applySkyTheme(tempC) {
    // 0°C -> cold (0.0), 36°C -> very hot (1.0)
    const warmth = clamp((tempC - 2) / 32, 0, 1);
    const cloudCover = clamp(1 - warmth * 1.15, 0, 1);

    const sunBrightness = 0.52 + warmth * 0.82;   // dim cool sun -> blazing hot sun
    const sunScale = 0.82 + warmth * 0.32;
    const sunGlow = 0.12 + warmth * 0.9;
    const sunHue = 48 - warmth * 16;              // cool yellow -> warm golden-orange
    const cloudOpacity = clamp(cloudCover * 1.18, 0.03, 0.97);

    root.style.setProperty("--sun-brightness", sunBrightness.toFixed(2));
    root.style.setProperty("--sun-scale", sunScale.toFixed(2));
    root.style.setProperty("--sun-glow", sunGlow.toFixed(2));
    root.style.setProperty("--sun-hue", sunHue.toFixed(0));
    root.style.setProperty("--cloud-cover", cloudCover.toFixed(2));
    root.style.setProperty("--cloud-opacity", cloudOpacity.toFixed(2));

    let badgeText = "Sunny & Warm";
    let badgeClass = "is-warm";

    if (tempC >= 30) {
      root.style.setProperty("--ambient-1", "rgba(251, 146, 60, 0.34)");
      root.style.setProperty("--ambient-2", "rgba(250, 204, 21, 0.24)");
      root.style.setProperty("--ambient-3", "rgba(244, 63, 94, 0.16)");
      root.style.setProperty("--accent", "#fb923c");
      badgeText = "Bright & Hot";
      badgeClass = "is-hot";
    } else if (tempC >= 22) {
      root.style.setProperty("--ambient-1", "rgba(250, 204, 21, 0.25)");
      root.style.setProperty("--ambient-2", "rgba(56, 189, 248, 0.19)");
      root.style.setProperty("--ambient-3", "rgba(251, 146, 60, 0.13)");
      root.style.setProperty("--accent", "#fde047");
      badgeText = "Sunny & Warm";
      badgeClass = "is-warm";
    } else if (tempC >= 14) {
      root.style.setProperty("--ambient-1", "rgba(96, 165, 250, 0.22)");
      root.style.setProperty("--ambient-2", "rgba(250, 204, 21, 0.14)");
      root.style.setProperty("--ambient-3", "rgba(129, 140, 248, 0.18)");
      root.style.setProperty("--accent", "#93c5fd");
      badgeText = "Mild & Partly Clouded";
      badgeClass = "is-cool";
    } else if (tempC >= 6) {
      root.style.setProperty("--ambient-1", "rgba(56, 189, 248, 0.24)");
      root.style.setProperty("--ambient-2", "rgba(99, 102, 241, 0.22)");
      root.style.setProperty("--ambient-3", "rgba(71, 85, 105, 0.28)");
      root.style.setProperty("--accent", "#7dd3fc");
      badgeText = "Cool & Cloud-Covered";
      badgeClass = "is-cool";
    } else {
      root.style.setProperty("--ambient-1", "rgba(147, 197, 253, 0.28)");
      root.style.setProperty("--ambient-2", "rgba(129, 140, 248, 0.24)");
      root.style.setProperty("--ambient-3", "rgba(56, 189, 248, 0.20)");
      root.style.setProperty("--accent", "#bae6fd");
      badgeText = "Cold & Overcast";
      badgeClass = "is-cold";
    }

    els.moodBadge.textContent = badgeText;
    els.moodBadge.className = `mood-badge ${badgeClass}`;
  }

  /* ---------- Search Feedback Helpers ---------- */
  function setBarError(message, shake = false) {
    els.searchBar.classList.add("is-invalid");
    if (shake) {
      els.searchBar.style.animation = "none";
      void els.searchBar.offsetWidth;
      els.searchBar.style.animation = "";
    }
    els.searchFeedback.className = "search-feedback is-error";
    els.searchFeedback.innerHTML = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0">
        <circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>
      </svg>
      <span>${escHtml(message)}</span>`;
  }

  function setBarLoading(message) {
    els.searchBar.classList.remove("is-invalid");
    els.searchFeedback.className = "search-feedback is-info";
    els.searchFeedback.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${escHtml(message)}</span>`;
  }

  function clearBarFeedback() {
    els.searchBar.classList.remove("is-invalid");
    els.searchFeedback.className = "search-feedback is-hidden";
    els.searchFeedback.innerHTML = "";
  }

  function hideSuggestions() {
    els.suggestionsList.classList.add("is-hidden");
    els.cityInput.setAttribute("aria-expanded", "false");
    state.activeIndex = -1;
  }

  function renderSuggestions(results, query) {
    state.suggestions = results;
    state.lastSuggestedQuery = query.toLowerCase();
    state.activeIndex = -1;

    if (!results.length) {
      els.suggestionsList.innerHTML = `
        <li class="suggestion-empty">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>
          </svg>
          <span>No listed city matches “${escHtml(query)}”</span>
        </li>`;
      els.suggestionsList.classList.remove("is-hidden");
      els.cityInput.setAttribute("aria-expanded", "true");
      setBarError(`"${query}" is not listed. Please type a valid city name.`);
      return;
    }

    clearBarFeedback();
    els.suggestionsList.innerHTML = results
      .map((item, idx) => {
        const sub = [item.admin1, item.country].filter(Boolean).join(", ");
        return `
          <li class="suggestion-item" role="option" data-index="${idx}">
            <div class="suggestion-main">
              <span class="suggestion-city">${escHtml(item.name)}</span>
              <span class="suggestion-meta">${escHtml(sub || "City")}</span>
            </div>
            ${item.country_code ? `<span class="suggestion-cc">${escHtml(item.country_code)}</span>` : ""}
          </li>`;
      })
      .join("");

    els.suggestionsList.classList.remove("is-hidden");
    els.cityInput.setAttribute("aria-expanded", "true");
  }

  function updateActiveSuggestion() {
    const items = els.suggestionsList.querySelectorAll(".suggestion-item");
    items.forEach((el, i) => {
      el.classList.toggle("active", i === state.activeIndex);
      if (i === state.activeIndex) {
        el.scrollIntoView({ block: "nearest" });
      }
    });
  }

  async function fetchSuggestions(query) {
    if (state.suggestController) state.suggestController.abort();
    const controller = new AbortController();
    state.suggestController = controller;

    try {
      const res = await fetch(`/api/suggest/?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        state.suggestions = [];
        state.lastSuggestedQuery = query.toLowerCase();
        hideSuggestions();
        setBarError(data.error || "Unable to load city suggestions.");
        return [];
      }
      renderSuggestions(data.results || [], query);
      return data.results || [];
    } catch (err) {
      if (err.name === "AbortError") return null;
      state.suggestions = [];
      hideSuggestions();
      setBarError("Network error while looking up cities.");
      return [];
    }
  }

  function chooseSuggestion(place) {
    if (!place) return;
    state.selectedPlace = place;
    els.cityInput.value = place.label;
    els.clearInputBtn.classList.remove("is-hidden");
    hideSuggestions();
    clearBarFeedback();
    loadWeather(place);
  }

  /* ---------- Search Input Events ---------- */
  els.cityInput.addEventListener("input", () => {
    const q = els.cityInput.value.trim();
    state.selectedPlace = null;
    els.clearInputBtn.classList.toggle("is-hidden", q.length === 0);

    clearTimeout(state.debounceTimer);
    if (q.length < 2) {
      state.suggestions = [];
      state.lastSuggestedQuery = "";
      hideSuggestions();
      clearBarFeedback();
      return;
    }

    state.debounceTimer = setTimeout(() => {
      fetchSuggestions(q);
    }, 220);
  });

  els.cityInput.addEventListener("keydown", (e) => {
    const isOpen = !els.suggestionsList.classList.contains("is-hidden");
    if (e.key === "ArrowDown" && isOpen && state.suggestions.length) {
      e.preventDefault();
      state.activeIndex = (state.activeIndex + 1) % state.suggestions.length;
      updateActiveSuggestion();
    } else if (e.key === "ArrowUp" && isOpen && state.suggestions.length) {
      e.preventDefault();
      state.activeIndex = (state.activeIndex - 1 + state.suggestions.length) % state.suggestions.length;
      updateActiveSuggestion();
    } else if (e.key === "Escape") {
      hideSuggestions();
    } else if (e.key === "Enter" && isOpen && state.activeIndex >= 0) {
      e.preventDefault();
      chooseSuggestion(state.suggestions[state.activeIndex]);
    }
  });

  els.suggestionsList.addEventListener("mousedown", (e) => {
    const item = e.target.closest(".suggestion-item");
    if (!item) return;
    e.preventDefault();
    const idx = Number(item.dataset.index);
    chooseSuggestion(state.suggestions[idx]);
  });

  els.clearInputBtn.addEventListener("click", () => {
    els.cityInput.value = "";
    els.clearInputBtn.classList.add("is-hidden");
    state.selectedPlace = null;
    state.suggestions = [];
    state.lastSuggestedQuery = "";
    hideSuggestions();
    clearBarFeedback();
    els.cityInput.focus();
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#search-section")) {
      hideSuggestions();
    }
  });

  /* STRICT SUBMIT: never proceed if city isn't listed in suggestions! */
  els.searchForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = els.cityInput.value.trim();

    if (!q) {
      hideSuggestions();
      setBarError("Please type a city name first.", true);
      els.cityInput.focus();
      return;
    }

    if (state.selectedPlace && state.selectedPlace.label.toLowerCase() === q.toLowerCase()) {
      loadWeather(state.selectedPlace);
      return;
    }

    // Ensure fresh suggestion list for the exact query typed
    let list = state.suggestions;
    if (state.lastSuggestedQuery !== q.toLowerCase()) {
      clearTimeout(state.debounceTimer);
      const fetched = await fetchSuggestions(q);
      if (fetched === null) return;
      list = fetched;
    }

    // If no city matches at all -> STOP here on the search bar
    if (!list || list.length === 0) {
      setBarError(`"${q}" is not listed. Please enter a valid city.`, true);
      return;
    }

    // Check for an exact match (city name or full label)
    const lowerQ = q.toLowerCase();
    const exact = list.find(
      (item) => item.label.toLowerCase() === lowerQ || item.name.toLowerCase() === lowerQ
    );
    if (exact) {
      chooseSuggestion(exact);
      return;
    }

    // Multiple partial suggestions -> ask user to pick from the list (do NOT proceed blindly)
    if (list.length === 1) {
      chooseSuggestion(list[0]);
      return;
    }

    els.suggestionsList.classList.remove("is-hidden");
    els.cityInput.setAttribute("aria-expanded", "true");
    setBarError("Choose a listed city from the suggestions below.", true);
  });

  /* ---------- Weather Map (Leaflet + Dark Matter Tiles) ---------- */
  function ensureMap(lat, lon) {
    if (typeof window.L === "undefined") return false;
    if (!state.map) {
      state.map = L.map("weather-map", {
        center: [lat, lon],
        zoom: 10,
        zoomControl: false,
      });
      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
        attribution: "&copy; OpenStreetMap &copy; CARTO",
        maxZoom: 18,
      }).addTo(state.map);
    }
    return true;
  }

  function updateMap(data) {
    state.lastCoords = [data.lat, data.lon];
    els.mapCoords.textContent = `${data.lat.toFixed(2)}°, ${data.lon.toFixed(2)}°`;
    els.mapEmpty.classList.add("is-hidden");

    if (!ensureMap(data.lat, data.lon)) return;
    state.map.setView([data.lat, data.lon], 10, { animate: true });

    const pinIcon = L.divIcon({
      className: "custom-weather-pin",
      html: `<div class="map-pin-card">
               <div style="width:28px;height:28px;">${weatherIconSvg(data.icon)}</div>
               <div class="map-pin-city">${escHtml(data.short_city)}</div>
               <div class="map-pin-temp">${Math.round(data.temperature)}°C</div>
             </div>`,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    if (state.mapMarker) {
      state.mapMarker.setLatLng([data.lat, data.lon]).setIcon(pinIcon);
    } else {
      state.mapMarker = L.marker([data.lat, data.lon], { icon: pinIcon }).addTo(state.map);
    }
    setTimeout(() => state.map?.invalidateSize(), 120);
  }

  els.mapZoomIn.addEventListener("click", () => state.map?.zoomIn());
  els.mapZoomOut.addEventListener("click", () => state.map?.zoomOut());
  els.mapRecenter.addEventListener("click", () => {
    if (state.map && state.lastCoords) {
      state.map.setView(state.lastCoords, 10, { animate: true });
    }
  });

  /* ---------- Solar Cycle Arc ---------- */
  function updateSolarArc(solar) {
    const p = clamp(Number(solar?.progress ?? 0.5), 0, 1);
    const angle = Math.PI * (1 - p); // PI (left/sunrise) -> 0 (right/sunset)
    const cx = 140;
    const cy = 126;
    const r = 108;
    const x = cx + r * Math.cos(angle);
    const y = cy - r * Math.sin(angle);

    els.solarDot.setAttribute("transform", `translate(${x.toFixed(1)}, ${y.toFixed(1)})`);
    els.solarPath.setAttribute(
      "d",
      `M 32 126 A 108 108 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`
    );
    els.sunriseTime.textContent = solar?.sunrise || "—";
    els.sunsetTime.textContent = solar?.sunset || "—";
    els.solarStatus.textContent = solar?.is_daylight ? "Daylight" : "Nighttime";
  }

  /* ---------- Wind Status Equalizer Bars ---------- */
  function renderWindBars(series, peakSpeed) {
    if (!series || !series.length) {
      els.windBars.innerHTML = Array.from({ length: 18 }, (_, i) => {
        const h = 22 + Math.sin(i * 0.42) * 28 + 18;
        return `<div class="wind-bar-col"><div class="wind-bar" style="height:${h}%;opacity:0.25;"></div></div>`;
      }).join("");
      return;
    }

    const maxSpeed = Math.max(peakSpeed || 0, ...series.map((d) => d.speed), 8);
    els.windBars.innerHTML = series
      .map((d) => {
        const pct = clamp(Math.round((d.speed / maxSpeed) * 92) + 8, 10, 100);
        const isPeak = d.speed === peakSpeed && d.speed > 0;
        return `<div class="wind-bar-col">
          <div class="wind-bar-tip">${escHtml(d.hour)} · ${d.speed} km/h</div>
          <div class="wind-bar ${isPeak ? "is-peak" : ""}" style="height:${pct}%;"></div>
        </div>`;
      })
      .join("");
  }

  /* ---------- UV helper ---------- */
  function uvCategory(uv) {
    if (uv >= 8) return "Very high UV";
    if (uv >= 6) return "High UV";
    if (uv >= 3) return "Moderate UV";
    return "Low UV";
  }

  /* ---------- City History Tabs ---------- */
  function renderCityTabs(history) {
    state.history = history || [];
    if (!state.history.length) {
      els.cityTabs.innerHTML = `<span class="tabs-empty">No recent searches yet</span>`;
      return;
    }
    els.cityTabs.innerHTML = state.history
      .map((item) => {
        const active = item.city.toLowerCase() === state.activeCityLabel.toLowerCase();
        return `<button type="button" class="city-tab ${active ? "active" : ""}" data-city="${escHtml(item.city)}">
          ${escHtml(item.short)} <span style="opacity:.65;font-weight:400;">${Math.round(item.temperature)}°</span>
        </button>`;
      })
      .join("");
  }

  els.cityTabs.addEventListener("click", (e) => {
    const tab = e.target.closest(".city-tab");
    if (!tab) return;
    const city = tab.dataset.city;
    if (!city) return;
    els.cityInput.value = city;
    els.clearInputBtn.classList.remove("is-hidden");
    loadWeatherByCityName(city);
  });

  /* ---------- Clear History ---------- */
  async function handleClearHistory() {
    try {
      const res = await fetch("/clear-history/", {
        method: "POST",
        headers: {
          "X-CSRFToken": getCsrfToken(),
          "X-Requested-With": "fetch",
        },
      });
      if (!res.ok) throw new Error("Failed");
      renderCityTabs([]);
      showToast("Search history cleared");
    } catch {
      showToast("Could not clear history right now");
    }
  }

  els.clearHistoryBtn.addEventListener("click", handleClearHistory);
  els.railClearBtn.addEventListener("click", handleClearHistory);

  /* ---------- Render Complete Weather Dashboard ---------- */
  function renderDashboard(data) {
    state.activeCityLabel = data.city;
    els.previewBar.classList.add("is-hidden");

    applySkyTheme(data.temperature);

    els.heroCity.textContent = data.city;
    els.heroTime.textContent = `${data.local_date} · ${data.local_time}`;
    els.heroTemp.textContent = Math.round(data.temperature);
    els.heroCondition.textContent = data.condition;
    els.heroHl.textContent = `H: ${Math.round(data.today_max)}° · L: ${Math.round(data.today_min)}°`;
    els.heroCloud.textContent = `Clouds: ${data.cloud_cover}%`;
    els.clockTz.textContent = `${data.short_city} (${data.local_time} ${data.timezone || ""})`.trim();

    updateSolarArc(data.solar);
    renderWindBars(data.wind_series, data.peak_wind);

    els.windDirChip.textContent = `Dir: ${data.wind_dir}`;
    els.windSpeed.textContent = data.wind;
    els.windGusts.textContent = `${data.wind_gusts} km/h`;
    els.windPeak.textContent = `${data.peak_wind} (${data.peak_hour})`;

    els.mFeels.textContent = `${data.feels_like}°C`;
    els.mHumidity.textContent = `${data.humidity}%`;
    els.mPressure.textContent = `${data.pressure}`;
    els.mUv.textContent = `${data.uv_index}`;
    els.mUvNote.textContent = uvCategory(data.uv_index);
    els.mClouds.textContent = `${data.cloud_cover}%`;
    els.mPrecip.textContent = `${data.today_precip} mm`;

    // AI Prediction card
    if (data.ai) {
      els.aiPrediction.textContent = `${data.ai.prediction}°C`;
      els.aiDesc.textContent = `Predicted max temperature tomorrow for ${data.short_city}`;
      els.aiRmse.textContent = `${data.ai.rmse} °C`;
      els.aiBaseline.textContent = `${data.ai.baseline} °C`;
      els.aiSamples.textContent = data.ai.samples.toLocaleString();
      if (data.ai.beats_baseline) {
        els.aiPill.textContent = "Beats baseline";
        els.aiPill.className = "ai-pill beats";
      } else {
        els.aiPill.textContent = "Close to baseline";
        els.aiPill.className = "ai-pill close";
      }
      els.aiError.classList.add("is-hidden");
    } else {
      els.aiPrediction.textContent = "--°C";
      els.aiDesc.textContent = "Prediction could not be computed";
      els.aiRmse.textContent = "—";
      els.aiBaseline.textContent = "—";
      els.aiSamples.textContent = "—";
      els.aiPill.textContent = "Unavailable";
      els.aiPill.className = "ai-pill";
      els.aiError.textContent = data.ai_error || "AI service temporarily unavailable.";
      els.aiError.classList.remove("is-hidden");
    }

    // 7-day forecast grid
    els.forecastGrid.innerHTML = (data.forecast || [])
      .map(
        (d) => `<div class="forecast-day ${d.is_today ? "is-today" : ""}">
          <span class="f-day">${escHtml(d.day)}</span>
          <span class="f-date">${escHtml(d.date)}</span>
          <span class="f-icon">${weatherIconSvg(d.icon)}</span>
          <span class="f-cond">${escHtml(d.condition)}</span>
          <span class="f-temps">${Math.round(d.temp_max)}° <span>${Math.round(d.temp_min)}°</span></span>
          <span class="f-rain">${d.rain_prob}% rain</span>
        </div>`
      )
      .join("");

    renderCityTabs(data.history || state.history);
    updateMap(data);
  }

  async function requestWeather(params) {
    if (state.weatherController) state.weatherController.abort();
    const controller = new AbortController();
    state.weatherController = controller;

    state.isLoadingWeather = true;
    els.searchBtn.disabled = true;
    els.heroCard.classList.add("is-loading-card");
    setBarLoading("Fetching live weather & training AI model…");

    try {
      const url = `/api/weather/?${new URLSearchParams(params).toString()}`;
      const res = await fetch(url, { signal: controller.signal });
      const data = await res.json();
      if (!res.ok) {
        setBarError(data.error || "Unable to fetch weather for that city.", true);
        return;
      }
      clearBarFeedback();
      renderDashboard(data);
      showToast(`Loaded ${data.short_city} · ${Math.round(data.temperature)}°C`);
    } catch (err) {
      if (err.name === "AbortError") return;
      setBarError("Connection error while loading weather. Please try again.");
    } finally {
      state.isLoadingWeather = false;
      els.searchBtn.disabled = false;
      els.heroCard.classList.remove("is-loading-card");
    }
  }

  function loadWeather(place) {
    requestWeather({
      lat: place.lat,
      lon: place.lon,
      label: place.label,
      name: place.name,
    });
  }

  function loadWeatherByCityName(city) {
    requestWeather({ city });
  }

  /* ---------- Sky Preview Toggle (shown before first search) ---------- */
  document.querySelectorAll("[data-preview-temp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-preview-temp]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const t = Number(btn.dataset.previewTemp);
      applySkyTheme(t);
    });
  });

  /* ---------- Side Rail Smooth Navigation ---------- */
  document.querySelectorAll(".rail-btn[data-target]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".rail-btn[data-target]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.dataset.target;
      if (target === "search") {
        els.cityInput.focus();
        document.getElementById("search-section")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  /* ---------- Init ---------- */
  initStarfield();
  updateClock();
  setInterval(updateClock, 1000);
  renderWindBars([], 0);
  renderCityTabs(state.history);
  applySkyTheme(21);
})();
