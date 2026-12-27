/**
 * 全港急症室實時地圖雷達模組（基於 Leaflet + 香港地政總署官方中英文底圖）
 */

window.HKRadarMap = (function () {
  "use strict";

  const SHORT_NAMES_ZH = {
    PYN: "東區",
    QMH: "瑪麗",
    RH: "律敦治",
    CMC: "明愛",
    KWH: "廣華",
    QEH: "伊利沙伯",
    UCH: "聯合",
    AHN: "那打素",
    NDH: "北區",
    NLT: "北大嶼山",
    POH: "博愛",
    PWH: "威爾斯",
    PMH: "瑪嘉烈",
    SJH: "長洲",
    TSH: "天水圍",
    TKO: "將軍澳",
    TMH: "屯門",
    YCH: "仁濟",
  };

  const SHORT_NAMES_EN = {
    PYN: "PYNEH",
    QMH: "QMH",
    RH: "Ruttonjee",
    CMC: "Caritas",
    KWH: "Kwong Wah",
    QEH: "QEH",
    UCH: "UCH",
    AHN: "AHNH",
    NDH: "NDH",
    NLT: "N. Lantau",
    POH: "Pok Oi",
    PWH: "PWH",
    PMH: "PMH",
    SJH: "St John",
    TSH: "TSWH",
    TKO: "TKOH",
    TMH: "Tuen Mun",
    YCH: "Yan Chai",
  };

  const LABEL_URLS = {
    zh: "https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/label/hk/tc/WGS84/{z}/{x}/{y}.png",
    en: "https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/label/hk/en/WGS84/{z}/{x}/{y}.png",
  };

  const URBAN_OFFSETS = {
    KWH: "offset-kwh",
    QEH: "offset-qeh",
    CMC: "offset-cmc",
    PMH: "offset-pmh",
    RH: "offset-rh",
    QMH: "offset-qmh",
    PYN: "offset-pyn",
  };

  const HK_FULL_BOUNDS = [
    [22.20, 113.93],
    [22.505, 114.28],
  ];

  let map = null;
  let labelLayer = null;
  let currentLang = "zh";
  let hospitalLayer = null;
  let routeLayer = null;
  let userLayer = null;
  let markersByCode = new Map();
  let lastRenderCtx = null;
  let tileErrorCount = 0;

  function formatCompactWait(h) {
    if (h.t45p50Minutes == null) return "--";
    const text = h.t45p50 || "";
    const hours = h.t45p50Minutes / 60;
    const rounded = Math.round(hours * 2) / 2;
    if (text.includes("超過") || (h.t45p50En || "").toLowerCase().includes("over")) {
      return `>${Math.floor(hours)}h`;
    }
    if (text.includes("少於") || (h.t45p50En || "").toLowerCase().includes("less")) {
      return `<${Math.max(0.5, rounded)}h`;
    }
    return `${rounded}h`;
  }

  function init(containerId, { lang = "zh", onCardJump, onTileWarning } = {}) {
    const container = document.getElementById(containerId);
    if (!container || typeof L === "undefined") {
      return false;
    }

    currentLang = lang === "en" ? "en" : "zh";

    map = L.map(container, {
      center: [22.345, 114.135],
      zoom: 11.5,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      minZoom: 10,
      maxZoom: 18,
      maxBounds: [
        [22.06, 113.72],
        [22.64, 114.55],
      ],
      maxBoundsViscosity: 0.85,
      zoomControl: true,
    });

    const baseLayer = L.tileLayer(
      "https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png",
      {
        minZoom: 10,
        maxZoom: 18,
        attribution:
          '地圖由 <a href="https://www.landsd.gov.hk" target="_blank" rel="noopener noreferrer">香港地政總署</a> 提供 · Map from Lands Department',
      }
    );

    labelLayer = L.tileLayer(LABEL_URLS[currentLang], {
      minZoom: 10,
      maxZoom: 18,
      pane: "overlayPane",
    });

    baseLayer.on("tileerror", () => {
      tileErrorCount += 1;
      if (tileErrorCount >= 4 && typeof onTileWarning === "function") {
        onTileWarning();
      }
    });

    baseLayer.addTo(map);
    labelLayer.addTo(map);

    routeLayer = L.layerGroup().addTo(map);
    hospitalLayer = L.layerGroup().addTo(map);
    userLayer = L.layerGroup().addTo(map);

    const syncZoomClass = () => {
      if (!map) return;
      container.classList.toggle("is-zoom-compact", map.getZoom() < 12.5);
    };
    map.on("zoomend", syncZoomClass);
    syncZoomClass();

    if (typeof onCardJump === "function") {
      container.addEventListener("click", (e) => {
        const jumpBtn = e.target.closest("[data-jump-card]");
        if (jumpBtn) {
          onCardJump(jumpBtn.getAttribute("data-jump-card"));
        }
      });
    }

    return true;
  }

  function setLanguage(lang) {
    const nextLang = lang === "en" ? "en" : "zh";
    if (nextLang === currentLang) return;
    currentLang = nextLang;
    if (labelLayer) {
      labelLayer.setUrl(LABEL_URLS[currentLang]);
    }
  }

  function buildPopupHtml(h, ctx) {
    const { lang, escapeHtml, formatDuration, mapsNavUrl, nearestCode, fastestCode } = ctx;
    const isEn = lang === "en";
    const isNearest = h.code === nearestCode;
    const isFastest = h.code === fastestCode;

    let tagPills = "";
    if (isFastest) {
      tagPills += `<span class="map-pop-tag is-fastest">${
        isEn ? "⚡ Fastest Overall" : "⚡ 整體最快"
      }</span>`;
    }
    if (isNearest) {
      tagPills += `<span class="map-pop-tag is-nearest">${
        isEn ? "📍 Nearest" : "📍 距離最近"
      }</span>`;
    }

    const primaryName = isEn ? h.nameEn : h.nameTc;
    const secondaryName = isEn ? h.nameTc : h.nameEn;
    const districtLabel = isEn ? h.districtEn || h.districtTc : h.districtTc;
    const addressLabel = isEn ? h.addressEn || h.addressTc : h.addressTc;
    const waitP50 = isEn ? h.t45p50En || h.t45p50 : h.t45p50;
    const waitP95 = isEn ? h.t45p95En || h.t45p95 : h.t45p95;
    const waitT3 = isEn ? h.t3p50En || h.t3p50 : h.t3p50;

    const travelBlock = h.travel
      ? `
        <div class="map-pop-travel">
          <span>${isEn ? "Dist." : "直線約"} <strong>${
            isEn ? "~" : ""
          }${h.travel.distanceKm.toFixed(1)} km</strong></span>
          <span>${isEn ? "Travel" : "車程約"} <strong>${escapeHtml(
            formatDuration(h.travel.travelMinutes, lang)
          )}</strong></span>
          <span>${isEn ? "Total" : "共約"} <strong>${escapeHtml(
            h.totalMinutes != null ? formatDuration(h.totalMinutes, lang) : "--"
          )}</strong></span>
        </div>
      `
      : "";

    const telHref = h.tel.replace(/\s+/g, "");

    return `
      <div class="map-popup">
        ${tagPills ? `<div class="map-pop-tags">${tagPills}</div>` : ""}
        <div class="map-pop-head">
          <div>
            <h4>${escapeHtml(primaryName)}</h4>
            <p class="map-pop-en">${escapeHtml(secondaryName)} · ${escapeHtml(districtLabel)}</p>
          </div>
          <span class="status-pill status-${h.status.key}">${escapeHtml(h.status.shortLabel)}</span>
        </div>

        <div class="map-pop-wait">
          <div>
            <small>${isEn ? "T4/T5 Median" : "次緊急 / 非緊急中位數"}</small>
            <strong class="text-${h.status.key}">${escapeHtml(waitP50 || "--")}</strong>
          </div>
          <div>
            <small>${isEn ? "95% Seen" : "大部份 (95%)"}</small>
            <strong>${isEn ? "≤ " : ""}${escapeHtml(waitP95 || "--")}${isEn ? "" : " 內"}</strong>
          </div>
          <div>
            <small>${isEn ? "Urgent (T3)" : "緊急 (第 III 類)"}</small>
            <strong>${escapeHtml(waitT3 || "--")}</strong>
          </div>
        </div>

        ${travelBlock}

        <p class="map-pop-addr">📍 ${escapeHtml(addressLabel)}</p>

        <div class="map-pop-actions">
          <a href="${mapsNavUrl(h)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" data-nav-hosp="${escapeHtml(h.code)}" data-nav-src="map">🗺️ ${
            isEn ? "Navigate" : "導航"
          }</a>
          <a href="tel:${escapeHtml(telHref)}" class="btn btn-secondary btn-sm">📞 ${escapeHtml(
            h.tel
          )}</a>
          <button type="button" class="btn btn-ghost btn-sm" data-jump-card="${escapeHtml(h.code)}">${
            isEn ? "Card ↓" : "查看卡片 ↓"
          }</button>
        </div>
      </div>
    `;
  }

  function render(ctx) {
    if (!map) return;
    lastRenderCtx = ctx;

    const { lang = "zh", hospitals, userLocation, nearestCode, fastestCode, escapeHtml } = ctx;
    const isEn = lang === "en";
    setLanguage(lang);

    routeLayer.clearLayers();
    hospitalLayer.clearLayers();
    userLayer.clearLayers();
    markersByCode.clear();

    const byCode = new Map(hospitals.map((h) => [h.code, h]));

    if (userLocation && userLocation.lat != null && userLocation.lng != null) {
      const userLatLng = [userLocation.lat, userLocation.lng];

      const nearestHosp = nearestCode ? byCode.get(nearestCode) : null;
      const fastestHosp = fastestCode ? byCode.get(fastestCode) : null;

      if (nearestHosp && nearestHosp.lat != null && nearestCode !== fastestCode) {
        L.polyline([userLatLng, [nearestHosp.lat, nearestHosp.lng]], {
          color: "#64748b",
          weight: 2.5,
          opacity: 0.8,
          dashArray: "6 6",
        }).addTo(routeLayer);
      }

      if (fastestHosp && fastestHosp.lat != null) {
        L.polyline([userLatLng, [fastestHosp.lat, fastestHosp.lng]], {
          color: "#0284c7",
          weight: 3.5,
          opacity: 0.9,
          dashArray: "8 5",
        }).addTo(routeLayer);
      }

      const locLabel = isEn
        ? userLocation.nameEn || userLocation.name || "My Location"
        : userLocation.name || "我喺度";

      const userIcon = L.divIcon({
        className: "user-pin-wrapper",
        html: `
          <div class="user-pin" title="${escapeHtml(locLabel)}">
            <span class="user-pin-pulse"></span>
            <span class="user-pin-core">${isEn ? "Me" : "我"}</span>
          </div>
        `,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });

      L.marker(userLatLng, { icon: userIcon, zIndexOffset: 1500 })
        .bindPopup(
          `<div class="map-popup"><h4>📍 ${escapeHtml(locLabel)}</h4><p class="map-pop-addr">${
            isEn
              ? "Blue dashed line shows the fastest overall (travel + wait) hospital."
              : "藍色虛線代表「計埋車程整體最快」醫院方向"
          }</p></div>`
        )
        .addTo(userLayer);
    }

    const shortMap = isEn ? SHORT_NAMES_EN : SHORT_NAMES_ZH;

    hospitals.forEach((h) => {
      if (h.lat == null || h.lng == null) return;

      const shortName = shortMap[h.code] || (isEn ? h.code : h.nameTc.replace("醫院", ""));
      const compactWait = formatCompactWait(h);
      const isNearest = h.code === nearestCode;
      const isFastest = h.code === fastestCode;
      const hasResus =
        h.manageT1case === "是" ||
        h.manageT1case === "不適用" ||
        h.manageT2case === "是" ||
        h.manageT2case === "不適用";

      const extraClasses = [
        `status-${h.status.key}`,
        URBAN_OFFSETS[h.code] || "",
        isFastest ? "is-fastest" : "",
        isNearest ? "is-nearest" : "",
        hasResus ? "has-resus" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const roleTag = isFastest
        ? `<span class="pin-role">⚡</span>`
        : isNearest
        ? `<span class="pin-role">📍</span>`
        : "";

      const icon = L.divIcon({
        className: "hosp-pin-wrapper",
        html: `
          <div class="hosp-pin ${extraClasses}" title="${escapeHtml(shortName)} · ${escapeHtml(compactWait)}">
            <span class="pin-dot"></span>
            ${roleTag}
            <span class="pin-name">${escapeHtml(shortName)}</span>
            <span class="pin-time">${escapeHtml(compactWait)}</span>
          </div>
        `,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const zOffset = isFastest ? 1200 : isNearest ? 1100 : 500;
      const marker = L.marker([h.lat, h.lng], {
        icon,
        zIndexOffset: zOffset,
        riseOnHover: true,
      });

      const isNarrow = window.innerWidth <= 520;
      marker.bindPopup(buildPopupHtml(h, ctx), {
        maxWidth: isNarrow ? 255 : 315,
        minWidth: isNarrow ? 210 : 255,
        autoPan: true,
        keepInView: true,
        autoPanPaddingTopLeft: L.point(12, 16),
        autoPanPaddingBottomRight: L.point(12, 24),
      });

      marker.addTo(hospitalLayer);
      markersByCode.set(h.code, marker);
    });
  }

  function fitAllHK() {
    if (!map) return;
    map.fitBounds(HK_FULL_BOUNDS, { padding: [18, 18], maxZoom: 12.5 });
  }

  function fitVisible(hospitals, userLocation) {
    if (!map) return;
    const points = hospitals
      .filter((h) => h.lat != null && h.lng != null)
      .map((h) => [h.lat, h.lng]);
    if (userLocation && userLocation.lat != null) {
      points.push([userLocation.lat, userLocation.lng]);
    }
    if (points.length === 0) {
      fitAllHK();
      return;
    }
    if (points.length === 1) {
      map.setView(points[0], 14, { animate: true });
      return;
    }
    map.fitBounds(points, { padding: [36, 36], maxZoom: 13 });
  }

  function fitNearUser() {
    if (!map || !lastRenderCtx) return;
    const { hospitals, userLocation, nearestCode, fastestCode } = lastRenderCtx;
    if (!userLocation) {
      fitVisible(hospitals, null);
      return;
    }
    const points = [[userLocation.lat, userLocation.lng]];
    hospitals.forEach((h) => {
      if ((h.code === nearestCode || h.code === fastestCode) && h.lat != null) {
        points.push([h.lat, h.lng]);
      }
    });
    if (points.length === 1) {
      map.setView(points[0], 13, { animate: true });
      return;
    }
    map.fitBounds(points, { padding: [48, 48], maxZoom: 14 });
  }

  function focusHospital(code) {
    if (!map) return;
    const marker = markersByCode.get(code);
    if (!marker) return;
    const latLng = marker.getLatLng();
    map.setView(latLng, 14, { animate: true });
    setTimeout(() => {
      marker.openPopup();
    }, 220);
  }

  function invalidateSize() {
    if (!map) return;
    setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 80);
  }

  return {
    init,
    setLanguage,
    render,
    fitAllHK,
    fitVisible,
    fitNearUser,
    focusHospital,
    invalidateSize,
  };
})();
