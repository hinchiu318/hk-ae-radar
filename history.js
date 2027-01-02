/**
 * 全港急症室實時輪候雷達 — 歷史走勢與基準線模組
 * 直接讀取 GitHub `data` 分支公開 JSON（recent-7d.json / baseline.json）
 * - 累積 1–27 日：顯示各院迷你走勢（Sparkline）、方向提示及互動 7 日曲線圖
 * - 累積滿 28 日（baseline.readyForComparison === true）：自動無縫解鎖
 *   「比平時靜／忙」標籤、全港對比總結條、基準虛線及 24 小時熱力圖
 */

window.HKRadarHistory = (function () {
  "use strict";

  const DEFAULT_BASE_URL =
    "https://raw.githubusercontent.com/hinchiu318/hk-ae-radar/data/data";
  const CACHE_TTL_MS = 5 * 60 * 1000;

  // 2026 & 2027 香港公眾假期（用於對照 baseline.json 嘅 weekday / weekend 桶）
  const HK_PUBLIC_HOLIDAYS = new Set([
    "2026-01-01",
    "2026-02-17", "2026-02-18", "2026-02-19",
    "2026-04-03", "2026-04-04", "2026-04-06", "2026-04-07",
    "2026-05-01", "2026-05-25",
    "2026-06-19",
    "2026-07-01",
    "2026-09-26",
    "2026-10-01", "2026-10-19",
    "2026-12-25", "2026-12-26",
    "2027-01-01",
    "2027-02-06", "2027-02-08", "2027-02-09",
    "2027-03-26", "2027-03-27", "2027-03-29",
    "2027-04-05",
    "2027-05-01", "2027-05-13",
    "2027-06-09",
    "2027-07-01",
    "2027-09-16",
    "2027-10-01", "2027-10-08",
    "2027-12-25", "2027-12-27",
  ]);

  const state = {
    loaded: false,
    loading: false,
    error: "",
    fetchedAt: 0,
    snapshots: [],
    baseline: null,
    daysCollected: 0,
    snapshotCount: 0,
    readyForComparison: false,
    updatedAtHkt: "",
  };

  let inflightPromise = null;

  function getBaseUrl() {
    const cfg = window.HKRadarSiteConfig || {};
    return (cfg.historyBaseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  }

  function isDemoBaseline() {
    try {
      return new URLSearchParams(window.location.search).get("demo_baseline") === "1";
    } catch (_e) {
      return false;
    }
  }

  function getHktNowInfo() {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Hong_Kong",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        weekday: "short",
        hour12: false,
      }).formatToParts(new Date());
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      const dateStr = `${map.year}-${map.month}-${map.day}`;
      const hour = parseInt(map.hour, 10) % 24;
      const isWeekend = map.weekday === "Sat" || map.weekday === "Sun";
      return {
        dateStr,
        hour: Number.isFinite(hour) ? hour : 0,
        isOffday: isWeekend || HK_PUBLIC_HOLIDAYS.has(dateStr),
      };
    } catch (_e) {
      const now = new Date();
      return {
        dateStr: now.toISOString().slice(0, 10),
        hour: now.getHours(),
        isOffday: now.getDay() === 0 || now.getDay() === 6,
      };
    }
  }

  function isBaselineReady() {
    if (!state.baseline || !state.baseline.hospitals) return false;
    return Boolean(state.readyForComparison || isDemoBaseline());
  }

  function formatHoursNum(minutes) {
    if (minutes == null || !Number.isFinite(minutes)) return "--";
    const hrs = Math.round((minutes / 60) * 2) / 2;
    return Number.isInteger(hrs) ? String(hrs) : hrs.toFixed(1);
  }

  function load(force = false) {
    if (!force && state.loaded && Date.now() - state.fetchedAt < CACHE_TTL_MS) {
      return Promise.resolve(state);
    }
    if (inflightPromise) return inflightPromise;

    state.loading = true;
    const base = getBaseUrl();
    const bust = `?_=${Math.floor(Date.now() / 60000)}`;

    inflightPromise = Promise.all([
      fetch(`${base}/recent-7d.json${bust}`, { cache: "no-store" }).then((r) => {
        if (!r.ok) throw new Error(`recent-7d HTTP ${r.status}`);
        return r.json();
      }),
      fetch(`${base}/baseline.json${bust}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([recentDoc, baseDoc]) => {
        state.snapshots = Array.isArray(recentDoc?.snapshots) ? recentDoc.snapshots : [];
        state.baseline = baseDoc && baseDoc.hospitals ? baseDoc : null;
        state.daysCollected = Number(baseDoc?.daysCollected || 0);
        state.snapshotCount = Number(recentDoc?.count || state.snapshots.length || 0);
        state.readyForComparison = Boolean(baseDoc?.readyForComparison);
        state.updatedAtHkt = recentDoc?.updatedAtHkt || baseDoc?.updatedAtHkt || "";
        state.loaded = true;
        state.error = "";
        state.fetchedAt = Date.now();
        return state;
      })
      .catch((err) => {
        state.error = err?.message || "history fetch failed";
        return state;
      })
      .finally(() => {
        state.loading = false;
        inflightPromise = null;
      });

    return inflightPromise;
  }

  function lookupBaselineEntry(code, hour, isOffday) {
    if (!state.baseline || !state.baseline.hospitals) return null;
    const hBase = state.baseline.hospitals[code];
    if (!hBase) return null;
    const primaryType = isOffday ? "weekend" : "weekday";
    const key = String(hour);
    let entry = hBase[primaryType]?.[key] || null;
    if (!entry && isDemoBaseline()) {
      const altType = isOffday ? "weekday" : "weekend";
      entry = hBase[altType]?.[key] || null;
    }
    return entry && typeof entry.med === "number" ? entry : null;
  }

  function getHospitalTrend(code, currentWaitMinutes) {
    if (!state.loaded || state.snapshots.length === 0) return null;

    const points = [];
    for (const snap of state.snapshots) {
      const row = snap?.h?.[code];
      if (!row || typeof row.p50 !== "number") continue;
      points.push({
        hour: snap.hour || "",
        ts: snap.ts || "",
        p50Min: row.p50,
        p50Hrs: row.p50 / 60,
        isOffday: Boolean(snap.isOffday),
      });
    }

    if (points.length === 0) return null;

    const mins = points.map((p) => p.p50Min);
    const minMin = Math.min(...mins);
    const maxMin = Math.max(...mins);
    const latestMin = mins[mins.length - 1];

    // Direction: compare current live wait (or latest snapshot) vs average of preceding up to 3 snapshots
    let direction = "flat";
    if (points.length >= 2) {
      const refVal = typeof currentWaitMinutes === "number" ? currentWaitMinutes : latestMin;
      const sliceEnd = typeof currentWaitMinutes === "number" ? points.length : points.length - 1;
      const prevSlice = points.slice(Math.max(0, sliceEnd - 3), sliceEnd);
      if (prevSlice.length > 0) {
        const prevAvg = prevSlice.reduce((sum, p) => sum + p.p50Min, 0) / prevSlice.length;
        const delta = refVal - prevAvg;
        if (delta >= 30) direction = "up";
        else if (delta <= -30) direction = "down";
      }
    }

    // Stage 2 baseline comparison (unlocked at 28+ days or ?demo_baseline=1)
    let comparison = null;
    let usualMin = null;
    let diffMin = null;
    let sampleCount = 0;

    if (isBaselineReady()) {
      const nowInfo = getHktNowInfo();
      const entry = lookupBaselineEntry(code, nowInfo.hour, nowInfo.isOffday);
      const refVal = typeof currentWaitMinutes === "number" ? currentWaitMinutes : latestMin;
      if (entry && typeof refVal === "number") {
        usualMin = entry.med;
        sampleCount = entry.n || 0;
        diffMin = refVal - usualMin;
        if (diffMin <= -30) comparison = "quieter";
        else if (diffMin >= 30) comparison = "busier";
        else comparison = "normal";
      }
    }

    return {
      code,
      points,
      minMin,
      maxMin,
      latestMin,
      direction,
      comparison,
      usualMin,
      diffMin,
      sampleCount,
      baselineReady: isBaselineReady(),
    };
  }

  function getCitywideSummary(hospitals) {
    if (!state.loaded) return null;
    const nowInfo = getHktNowInfo();
    const ready = isBaselineReady();

    if (!ready) {
      return {
        ready: false,
        daysCollected: state.daysCollected,
        snapshotCount: state.snapshotCount,
        targetDays: 28,
        updatedAtHkt: state.updatedAtHkt,
      };
    }

    const diffs = [];
    for (const h of hospitals || []) {
      const wait = typeof h.t45p50Minutes === "number" ? h.t45p50Minutes : null;
      if (wait == null) continue;
      const entry = lookupBaselineEntry(h.code, nowInfo.hour, nowInfo.isOffday);
      if (entry) {
        diffs.push(wait - entry.med);
      }
    }

    if (diffs.length === 0) {
      return {
        ready: false,
        daysCollected: state.daysCollected,
        snapshotCount: state.snapshotCount,
        targetDays: 28,
        updatedAtHkt: state.updatedAtHkt,
      };
    }

    const avgDiffMin = diffs.reduce((a, b) => a + b, 0) / diffs.length;
    return {
      ready: true,
      avgDiffMin,
      comparedCount: diffs.length,
      daysCollected: state.daysCollected,
      snapshotCount: state.snapshotCount,
      dayType: nowInfo.isOffday ? "weekend" : "weekday",
      hktHour: nowInfo.hour,
      isDemo: isDemoBaseline() && !state.readyForComparison,
      updatedAtHkt: state.updatedAtHkt,
    };
  }

  function buildSparklineSvg(points, statusKey) {
    if (!Array.isArray(points) || points.length < 2) return "";
    const slice = points.slice(-24);
    const w = 120;
    const h = 28;
    const padX = 3;
    const padY = 4;
    const vals = slice.map((p) => p.p50Min);
    const minV = Math.min(...vals, 30);
    const maxV = Math.max(...vals, minV + 60);
    const span = Math.max(30, maxV - minV);

    const coords = slice.map((p, idx) => {
      const x = padX + (idx / (slice.length - 1)) * (w - padX * 2);
      const y = h - padY - ((p.p50Min - minV) / span) * (h - padY * 2);
      return [x, y];
    });

    const line = coords
      .map((c, i) => `${i === 0 ? "M" : "L"}${c[0].toFixed(1)},${c[1].toFixed(1)}`)
      .join(" ");
    const area = `${line} L${coords[coords.length - 1][0].toFixed(1)},${h - padY} L${coords[0][0].toFixed(1)},${h - padY} Z`;
    const last = coords[coords.length - 1];
    const safeStatus = ["green", "yellow", "orange", "red"].includes(statusKey)
      ? statusKey
      : "green";

    return `<svg viewBox="0 0 ${w} ${h}" class="spark-svg spark-${safeStatus}" aria-hidden="true">
      <path class="spark-area" d="${area}"></path>
      <path class="spark-line" d="${line}"></path>
      <circle class="spark-dot" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.8"></circle>
    </svg>`;
  }

  function parseHourShort(hourKey) {
    // "2026-12-23T08" -> "12/23 08:00"
    if (!hourKey || hourKey.length < 13) return hourKey || "";
    const mm = hourKey.slice(5, 7);
    const dd = hourKey.slice(8, 10);
    const hh = hourKey.slice(11, 13);
    return `${mm}/${dd} ${hh}:00`;
  }

  function parseHourNum(hourKey) {
    if (!hourKey || hourKey.length < 13) return 0;
    const n = parseInt(hourKey.slice(11, 13), 10);
    return Number.isFinite(n) ? n : 0;
  }

  function heatClass(minVal) {
    if (minVal == null) return "hm-empty";
    if (minVal <= 60) return "hm-green";
    if (minVal <= 120) return "hm-yellow";
    if (minVal <= 180) return "hm-orange";
    return "hm-red";
  }

  function getLatestWeather() {
    const fromBase = state.baseline?.weatherSummary?.latestWx;
    if (fromBase && typeof fromBase === "object") return fromBase;
    for (let i = state.snapshots.length - 1; i >= 0; i--) {
      const wx = state.snapshots[i]?.wx;
      if (wx && typeof wx === "object") return wx;
    }
    return null;
  }

  function renderWeatherCompareHtml(hospital, trend, ctx) {
    const { lang = "zh", escapeHtml, formatDuration } = ctx;
    const isEn = lang === "en";
    const wc = state.baseline?.weatherComparison || null;
    const wxSum = state.baseline?.weatherSummary || null;
    const latestWx = getLatestWeather();

    const coldThresh = Number.isFinite(wc?.coldThresholdC) ? wc.coldThresholdC : 15;
    const hotThresh = Number.isFinite(wc?.hotThresholdC) ? wc.hotThresholdC : 28;
    const minHrs = Number.isFinite(wc?.minHoursPerBand) ? wc.minHoursPerBand : 12;

    const coldHrs = Number(wc?.citywide?.cold?.hours ?? wxSum?.coldHours ?? 0);
    const warmHrs = Number(
      wc?.citywide?.warm?.hours ??
        wxSum?.warmHours ??
        Math.max(0, (wxSum?.tempSnapshots || 0) - coldHrs)
    );

    let nowBadge = "";
    if (latestWx && typeof latestWx.temp === "number") {
      const warns = Array.isArray(latestWx.warns) ? latestWx.warns : [];
      let warnTxt = "";
      if (warns.includes("WCOLD")) {
        warnTxt = isEn ? " · ❄️ Cold Warning" : " · ❄️ 寒冷警告";
      } else if (warns.includes("WHOT")) {
        warnTxt = isEn ? " · 🔥 Very Hot Warning" : " · 🔥 酷熱警告";
      }
      nowBadge = `<span class="hist-wx-now">🌡️ ${escapeHtml(
        `${isEn ? "HKO Now" : "現時天文台"} ${latestWx.temp}°C`
      )}${escapeHtml(warnTxt)}</span>`;
    }

    const hWx = wc?.hospitals?.[hospital.code] || null;
    const realReady = Boolean(
      wc?.ready && hWx?.cold?.med != null && hWx?.warm?.med != null
    );

    const buildBarRow = (label, minutes, maxBarMin, barCls, extraNote) => {
      const pct = Math.max(12, Math.min(100, Math.round((minutes / maxBarMin) * 100)));
      return `
        <div class="hist-wx-row">
          <span class="hist-wx-row-label">${escapeHtml(label)}</span>
          <div class="hist-wx-bar-track">
            <div class="hist-wx-bar-fill ${barCls}" style="width: ${pct}%"></div>
          </div>
          <span class="hist-wx-row-val"><strong>${escapeHtml(
            formatDuration(minutes, lang)
          )}</strong>${extraNote ? ` <small>${escapeHtml(extraNote)}</small>` : ""}</span>
        </div>
      `;
    };

    let bodyHtml = "";
    if (realReady) {
      const coldMed = hWx.cold.med;
      const warmMed = hWx.warm.med;
      const showHot = Boolean(hWx.hot && hWx.hot.n >= minHrs && hWx.hot.med != null);
      const maxBarMin = Math.max(coldMed, warmMed, showHot ? hWx.hot.med : 0, 120);
      const diff = coldMed - warmMed;
      const absH = formatHoursNum(Math.abs(diff));

      let takeaway = isEn
        ? "Cold and warm weather wait times are roughly similar here."
        : "呢間醫院凍天同暖天輪候時間大致相若。";
      if (diff >= 20) {
        takeaway = isEn
          ? `On cold days, this A&E typically takes ~${absH} hr longer than warm days.`
          : `呢間醫院凍天一般比暖天多等約 ${absH} 小時。`;
      } else if (diff <= -20) {
        takeaway = isEn
          ? `On cold days, this A&E typically moves ~${absH} hr faster than warm days.`
          : `呢間醫院凍天一般比暖天快約 ${absH} 小時。`;
      }

      const cityCold = wc?.citywide?.cold?.med;
      const cityWarm = wc?.citywide?.warm?.med;
      const cityLine =
        cityCold != null && cityWarm != null
          ? `<div class="hist-wx-city-note">${escapeHtml(
              isEn
                ? `All 18 hospitals: Cold ~${formatDuration(cityCold, lang)} vs Warm ~${formatDuration(cityWarm, lang)}`
                : `全港 18 間整體：凍天一般約 ${formatDuration(cityCold, lang)} vs 暖天一般約 ${formatDuration(cityWarm, lang)}`
            )}</div>`
          : "";

      bodyHtml = `
        <div class="hist-wx-bars">
          ${buildBarRow(
            isEn ? `🥶 Cold (≤ ${coldThresh}°C)` : `🥶 凍天（≤ ${coldThresh}°C）`,
            coldMed,
            maxBarMin,
            "is-cold",
            isEn ? `(${hWx.cold.n} hrs)` : `（${hWx.cold.n} 小時）`
          )}
          ${buildBarRow(
            isEn ? `☀️ Warm (≥ ${coldThresh + 1}°C)` : `☀️ 暖天（≥ ${coldThresh + 1}°C）`,
            warmMed,
            maxBarMin,
            "is-warm",
            isEn ? `(${hWx.warm.n} hrs)` : `（${hWx.warm.n} 小時）`
          )}
          ${
            showHot
              ? buildBarRow(
                  isEn ? `🔥 Hot (≥ ${hotThresh}°C)` : `🔥 炎熱（≥ ${hotThresh}°C）`,
                  hWx.hot.med,
                  maxBarMin,
                  "is-hot",
                  isEn ? `(${hWx.hot.n} hrs)` : `（${hWx.hot.n} 小時）`
                )
              : ""
          }
        </div>
        <div class="hist-wx-takeaway">${escapeHtml(takeaway)}</div>
        ${cityLine}
      `;
    } else {
      const progressHtml = `
        <div class="hist-wx-progress">
          <span class="hist-wx-prog-chip is-cold">${escapeHtml(
            isEn
              ? `🥶 Cold (≤ ${coldThresh}°C): ${coldHrs} / ${minHrs} hrs`
              : `🥶 凍天（≤ ${coldThresh}°C）：已紀錄 ${coldHrs} / ${minHrs} 小時`
          )}</span>
          <span class="hist-wx-prog-chip is-warm">${escapeHtml(
            isEn
              ? `☀️ Warm (≥ ${coldThresh + 1}°C): ${warmHrs} / ${minHrs} hrs`
              : `☀️ 暖天（≥ ${coldThresh + 1}°C）：已紀錄 ${warmHrs} / ${minHrs} 小時`
          )}</span>
        </div>
      `;

      if (isDemoBaseline()) {
        const warmBase = Math.max(30, trend.usualMin ?? trend.latestMin ?? 60);
        const coldSample = warmBase + 30;
        const maxBarMin = Math.max(coldSample, warmBase, 120);
        bodyHtml = `
          ${progressHtml}
          <div class="hist-wx-demo-box">
            <span class="hist-wx-demo-badge">${escapeHtml(
              isEn ? "Layout Preview (Sample Data)" : "版面預覽示意（模擬數據）"
            )}</span>
            <div class="hist-wx-bars">
              ${buildBarRow(
                isEn ? `🥶 Cold (≤ ${coldThresh}°C)` : `🥶 凍天（≤ ${coldThresh}°C）`,
                coldSample,
                maxBarMin,
                "is-cold",
                ""
              )}
              ${buildBarRow(
                isEn ? `☀️ Warm (≥ ${coldThresh + 1}°C)` : `☀️ 暖天（≥ ${coldThresh + 1}°C）`,
                warmBase,
                maxBarMin,
                "is-warm",
                ""
              )}
            </div>
            <p class="hist-wx-note">${escapeHtml(
              isEn
                ? `Temperature sync just started today — bars above show layout only. Real comparison unlocks automatically once both cold and warm days reach ${minHrs} hourly records.`
                : `今日剛開始同步天文台氣溫，以上為版面示意；冷暖天氣各儲夠 ${minHrs} 小時後會自動顯示真實對比。`
            )}</p>
          </div>
        `;
      } else {
        bodyHtml = `
          ${progressHtml}
          <p class="hist-wx-note">${escapeHtml(
            isEn
              ? `Syncing HKO temperature hourly. Real cold vs warm comparison unlocks automatically once each reaches ${minHrs} hourly records.`
              : `已開始每小時同步天文台氣溫，冷暖天氣各累積滿 ${minHrs} 小時後會自動解鎖真實對比。`
          )}</p>
        `;
      }
    }

    return `
      <div class="hist-wx-card">
        <div class="hist-wx-head">
          <strong class="hist-wx-title">${escapeHtml(
            isEn ? "🌡️ Cold vs Warm Weather Comparison" : "🌡️ 凍天 vs 暖天輪候對比"
          )}</strong>
          ${nowBadge}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderTrendModalBody(hospital, containerEl, ctx) {
    const { lang = "zh", currentWaitMinutes = null, escapeHtml, formatDuration } = ctx;
    const isEn = lang === "en";
    const trend = getHospitalTrend(hospital.code, currentWaitMinutes);

    if (!trend || trend.points.length < 2) {
      containerEl.innerHTML = `<div class="hist-empty">${escapeHtml(
        isEn
          ? "Not enough hourly snapshots yet for this hospital. Please check back later."
          : "呢間醫院暫時未夠歷史快照畫曲線，請稍後再睇。"
      )}</div>`;
      return;
    }

    const pts = trend.points;
    const baselineReady = trend.baselineReady;
    const demoNote = isDemoBaseline() && !state.readyForComparison;

    const nowVal =
      typeof currentWaitMinutes === "number"
        ? formatDuration(currentWaitMinutes, lang)
        : formatDuration(trend.latestMin, lang);
    const minVal = formatDuration(trend.minMin, lang);
    const maxVal = formatDuration(trend.maxMin, lang);
    const baseCellLabel = baselineReady
      ? trend.usualMin != null
        ? formatDuration(trend.usualMin, lang)
        : "--"
      : `${state.daysCollected} / 28 ${isEn ? "days" : "日"}`;

    const kpiHtml = `
      <div class="hist-kpi-grid">
        <div class="hist-kpi">
          <span>${isEn ? "Current Wait" : "目前輪候"}</span>
          <strong>${escapeHtml(nowVal)}</strong>
        </div>
        <div class="hist-kpi is-min">
          <span>${isEn ? "Recorded Low" : "已紀錄最低"}</span>
          <strong>${escapeHtml(minVal)}</strong>
        </div>
        <div class="hist-kpi is-max">
          <span>${isEn ? "Recorded High" : "已紀錄最高"}</span>
          <strong>${escapeHtml(maxVal)}</strong>
        </div>
        <div class="hist-kpi">
          <span>${
            baselineReady
              ? isEn
                ? "Usual This Hour"
                : "平時呢個鐘"
              : isEn
              ? "Comparison Progress"
              : "對比功能進度"
          }</span>
          <strong>${escapeHtml(baseCellLabel)}</strong>
        </div>
      </div>
    `;

    // Build SVG chart
    const W = 760;
    const H = 250;
    const padL = 44;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxMinData = Math.max(...pts.map((p) => p.p50Min), 180);
    const maxHrs = Math.max(4, Math.ceil((maxMinData + 30) / 60));
    const maxY = maxHrs * 60;

    const xOf = (idx) => padL + (idx / Math.max(1, pts.length - 1)) * plotW;
    const yOf = (mins) => padT + plotH - (Math.min(maxY, Math.max(0, mins)) / maxY) * plotH;

    const bands = [
      { from: 0, to: 60, cls: "band-green" },
      { from: 60, to: 120, cls: "band-yellow" },
      { from: 120, to: 180, cls: "band-orange" },
      { from: 180, to: maxY, cls: "band-red" },
    ]
      .filter((b) => b.from < maxY)
      .map((b) => {
        const yTop = yOf(Math.min(b.to, maxY));
        const yBot = yOf(b.from);
        return `<rect x="${padL}" y="${yTop.toFixed(1)}" width="${plotW}" height="${Math.max(
          0,
          yBot - yTop
        ).toFixed(1)}" class="${b.cls}"></rect>`;
      })
      .join("");

    const yTicks = [];
    for (let hr = 0; hr <= maxHrs; hr += 1) {
      const y = yOf(hr * 60);
      yTicks.push(
        `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(
          1
        )}" class="hist-grid-line"></line>` +
          `<text x="${padL - 8}" y="${(y + 4).toFixed(
            1
          )}" text-anchor="end" class="hist-axis-text">${hr}h</text>`
      );
    }

    const labelStep = Math.max(1, Math.ceil(pts.length / 6));
    const labelIndices = [];
    for (let i = 0; i < pts.length; i += labelStep) {
      labelIndices.push(i);
    }
    const lastIdx = pts.length - 1;
    if (lastIdx > 0 && labelIndices[labelIndices.length - 1] !== lastIdx) {
      if (lastIdx - labelIndices[labelIndices.length - 1] < Math.max(2, labelStep * 0.65)) {
        labelIndices[labelIndices.length - 1] = lastIdx;
      } else {
        labelIndices.push(lastIdx);
      }
    }
    const xLabels = labelIndices.map((idx) => {
      const anchor = idx === 0 ? "start" : idx === lastIdx ? "end" : "middle";
      return `<text x="${xOf(idx).toFixed(1)}" y="${H - 10}" text-anchor="${anchor}" class="hist-axis-text">${escapeHtml(
        parseHourShort(pts[idx].hour)
      )}</text>`;
    });

    const linePath = pts
      .map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p.p50Min).toFixed(1)}`)
      .join(" ");
    const areaPath = `${linePath} L${xOf(pts.length - 1).toFixed(1)},${yOf(0).toFixed(
      1
    )} L${xOf(0).toFixed(1)},${yOf(0).toFixed(1)} Z`;

    const pointDots =
      pts.length <= 48
        ? pts
            .map(
              (p, i) =>
                `<circle cx="${xOf(i).toFixed(1)}" cy="${yOf(p.p50Min).toFixed(
                  1
                )}" r="3" class="hist-point-dot"></circle>`
            )
            .join("")
        : "";

    let baseLineSvg = "";
    const basePoints = [];
    if (baselineReady) {
      let seg = [];
      for (let i = 0; i < pts.length; i++) {
        const entry = lookupBaselineEntry(
          hospital.code,
          parseHourNum(pts[i].hour),
          pts[i].isOffday
        );
        const val = entry ? entry.med : null;
        basePoints.push(val);
        if (val != null) {
          seg.push(`${seg.length === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(val).toFixed(1)}`);
        } else if (seg.length > 0) {
          baseLineSvg += `<path d="${seg.join(" ")}" class="hist-baseline-line"></path>`;
          seg = [];
        }
      }
      if (seg.length > 0) {
        baseLineSvg += `<path d="${seg.join(" ")}" class="hist-baseline-line"></path>`;
      }
    }

    const activeIdx = pts.length - 1;
    const ax = xOf(activeIdx).toFixed(1);
    const ay = yOf(pts[activeIdx].p50Min).toFixed(1);

    // Optional 24-hour heatmap (unlocked when baseline ready or ?demo_baseline=1)
    let heatmapHtml = "";
    if (baselineReady) {
      const hBase = state.baseline.hospitals[hospital.code] || {};
      const wk = hBase.weekday || {};
      const we = hBase.weekend || {};
      const hasWe = Object.keys(we).length > 0;

      const hourHeads = Array.from({ length: 24 }, (_, hr) =>
        `<span>${hr % 3 === 0 ? String(hr).padStart(2, "0") : ""}</span>`
      ).join("");

      const buildRow = (label, mapObj) => {
        const cells = Array.from({ length: 24 }, (_, hr) => {
          const entry = mapObj[String(hr)];
          const med = entry && typeof entry.med === "number" ? entry.med : null;
          const n = entry?.n || 0;
          const titleText =
            med != null
              ? isEn
                ? `${label} ${String(hr).padStart(2, "0")}:00 · Usually ~${formatDuration(med, lang)} (${n} records)`
                : `${label} ${String(hr).padStart(2, "0")}:00 · 一般約 ${formatDuration(med, lang)}（${n} 次紀錄）`
              : `${label} ${String(hr).padStart(2, "0")}:00 · --`;
          return `<span class="hist-hm-cell ${heatClass(med)}" title="${escapeHtml(
            titleText
          )}" data-hm-info="${escapeHtml(titleText)}"></span>`;
        }).join("");
        return `
          <div class="hist-hm-row">
            <span class="hist-hm-label">${escapeHtml(label)}</span>
            <div class="hist-hm-cells">${cells}</div>
          </div>
        `;
      };

      heatmapHtml = `
        <div class="hist-heatmap-wrap">
          <div class="hist-hm-head">
            <strong>${isEn ? "24-Hour Usual Pattern" : "24 小時平時忙靜規律"}</strong>
            <span id="histHmInfo" class="hist-hm-info">${
              isEn ? "Tap/hover any cell" : "點選／移過格仔查看詳情"
            }</span>
          </div>
          <div class="hist-hm-scroll">
            <div class="hist-hm-hours">
              <span></span>
              <div class="hist-hm-cells">${hourHeads}</div>
            </div>
            ${buildRow(isEn ? "Weekday" : "平日", wk)}
            ${hasWe ? buildRow(isEn ? "Weekend" : "週末/假", we) : ""}
          </div>
        </div>
      `;
    }

    const weatherCompareHtml = renderWeatherCompareHtml(hospital, trend, ctx);

    containerEl.innerHTML = `
      ${
        demoNote
          ? `<div class="tip-setup-hint">${escapeHtml(
              isEn
                ? `Preview mode (?demo_baseline=1): showing preliminary ${state.daysCollected}-day reference early. Unlocks automatically at 28 days.`
                : `預覽模式（?demo_baseline=1）：提早顯示目前 ${state.daysCollected} 日參考數據；正式版會於儲滿 28 日後自動解鎖。`
            )}</div>`
          : ""
      }
      ${kpiHtml}
      <div class="hist-hover-bar" id="histHoverReadout"></div>
      <div class="hist-chart-wrap">
        <svg id="histChartSvg" viewBox="0 0 ${W} ${H}" class="hist-chart-svg">
          ${bands}
          ${yTicks.join("")}
          ${xLabels.join("")}
          <path d="${areaPath}" class="hist-area-fill"></path>
          ${baseLineSvg}
          <path d="${linePath}" class="hist-main-line"></path>
          ${pointDots}
          <line id="histCrosshair" x1="${ax}" y1="${padT}" x2="${ax}" y2="${padT + plotH}" class="hist-crosshair"></line>
          <circle id="histActiveDot" cx="${ax}" cy="${ay}" r="5.5" class="hist-active-dot"></circle>
          <rect id="histHitArea" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent"></rect>
        </svg>
      </div>
      <div class="hist-legend">
        <span><i class="hist-leg-line"></i>${isEn ? "Recorded wait (hourly)" : "真實每小時紀錄"}</span>
        ${
          baselineReady
            ? `<span><i class="hist-leg-dash"></i>${
                isEn ? "Usual wait at this hour" : "平時呢個鐘大約"
              }</span>`
            : `<span>${
                isEn
                  ? `Showing ${pts.length} hourly snapshots · Unlocks 'vs usual' at 28 days`
                  : `顯示過去 ${pts.length} 小時真實紀錄 · 滿 28 日自動解鎖「比平時忙／靜」對比`
              }</span>`
        }
      </div>
      ${heatmapHtml}
      ${weatherCompareHtml}
    `;

    const readout = containerEl.querySelector("#histHoverReadout");
    const svg = containerEl.querySelector("#histChartSvg");
    const hit = containerEl.querySelector("#histHitArea");
    const crosshair = containerEl.querySelector("#histCrosshair");
    const activeDot = containerEl.querySelector("#histActiveDot");

    function updateReadout(idx) {
      const p = pts[idx];
      const timeStr = parseHourShort(p.hour);
      const waitStr = formatDuration(p.p50Min, lang);
      let extra = "";
      if (baselineReady && typeof basePoints[idx] === "number") {
        const bVal = basePoints[idx];
        const diff = p.p50Min - bVal;
        const diffText =
          diff <= -30
            ? isEn
              ? `${formatHoursNum(Math.abs(diff))}h quieter`
              : `比平時靜 ${formatHoursNum(Math.abs(diff))} 小時`
            : diff >= 30
            ? isEn
              ? `${formatHoursNum(diff)}h busier`
              : `比平時忙 ${formatHoursNum(diff)} 小時`
            : isEn
            ? "close to usual"
            : "與平時相若";
        extra = ` · ${isEn ? "Usual ~" : "平時大約 "}${escapeHtml(
          formatDuration(bVal, lang)
        )} (${escapeHtml(diffText)})`;
      }
      readout.innerHTML = `<strong>${escapeHtml(timeStr)}</strong> · ${
        isEn ? "Wait" : "當時輪候"
      }: <strong class="hist-readout-val">${escapeHtml(waitStr)}</strong>${extra}`;
    }

    function handleMove(clientX) {
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
      const clamped = Math.max(padL, Math.min(padL + plotW, relX));
      const idx = Math.round(((clamped - padL) / plotW) * Math.max(1, pts.length - 1));
      const nx = xOf(idx).toFixed(1);
      const ny = yOf(pts[idx].p50Min).toFixed(1);
      crosshair.setAttribute("x1", nx);
      crosshair.setAttribute("x2", nx);
      activeDot.setAttribute("cx", nx);
      activeDot.setAttribute("cy", ny);
      updateReadout(idx);
    }

    updateReadout(activeIdx);

    if (hit) {
      hit.addEventListener("mousemove", (e) => handleMove(e.clientX));
      hit.addEventListener(
        "touchstart",
        (e) => {
          if (e.touches && e.touches[0]) handleMove(e.touches[0].clientX);
        },
        { passive: true }
      );
      hit.addEventListener(
        "touchmove",
        (e) => {
          if (e.touches && e.touches[0]) handleMove(e.touches[0].clientX);
        },
        { passive: true }
      );
    }

    const hmInfoEl = containerEl.querySelector("#histHmInfo");
    if (hmInfoEl) {
      containerEl.querySelectorAll("[data-hm-info]").forEach((cell) => {
        const show = () => {
          hmInfoEl.textContent = cell.getAttribute("data-hm-info") || "";
        };
        cell.addEventListener("mouseenter", show);
        cell.addEventListener("click", show);
      });
    }
  }

  return {
    load,
    getState: () => state,
    isBaselineReady,
    getLatestWeather,
    getHospitalTrend,
    getCitywideSummary,
    buildSparklineSvg,
    formatHoursNum,
    renderTrendModalBody,
  };
})();
