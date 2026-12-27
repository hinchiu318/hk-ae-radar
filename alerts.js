/**
 * 全港急症室實時輪候雷達 — 輪候降時提醒模組（純前端、零帳號、零個人資料上傳）
 * - 用戶可選擇多間醫院及目標輪候門檻（≤ 1 / 1.5 / 2 / 2.5 小時）
 * - 每 5 分鐘自動刷新檢查時，一跌穿或到達門檻即發出瀏覽器／系統通知＋柔和提示音＋頁頂醒目橫額
 * - 若輪候時間之後再次回升超過門檻，會自動重置以便下次再提醒
 */

window.HKRadarAlerts = (function () {
  "use strict";

  const STORAGE_KEY = "hk_ae_radar_alerts";

  function loadAlerts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(
        (item) =>
          item &&
          typeof item.code === "string" &&
          typeof item.thresholdMin === "number" &&
          Number.isFinite(item.thresholdMin)
      );
    } catch (_e) {
      return [];
    }
  }

  function saveAlerts(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (_e) {
      // ignore storage errors
    }
  }

  function getAlerts() {
    return loadAlerts();
  }

  function getAlertFor(code) {
    return loadAlerts().find((a) => a.code === code) || null;
  }

  function upsertAlert(code, thresholdMin, sound = true) {
    const list = loadAlerts();
    const idx = list.findIndex((a) => a.code === code);
    const entry = {
      code,
      thresholdMin: Number(thresholdMin),
      sound: Boolean(sound),
      triggered: false,
      triggeredAt: null,
      createdAt: Date.now(),
    };
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...entry };
    } else {
      list.push(entry);
    }
    saveAlerts(list);
    return entry;
  }

  function removeAlert(code) {
    const list = loadAlerts().filter((a) => a.code !== code);
    saveAlerts(list);
    return list;
  }

  function clearAll() {
    saveAlerts([]);
    return [];
  }

  function getPermissionStatus() {
    if (typeof Notification === "undefined") return "unsupported";
    return Notification.permission;
  }

  function requestPermission() {
    if (typeof Notification === "undefined") {
      return Promise.resolve("unsupported");
    }
    if (Notification.permission === "granted" || Notification.permission === "denied") {
      return Promise.resolve(Notification.permission);
    }
    try {
      return Notification.requestPermission().catch(() => "denied");
    } catch (_e) {
      return Promise.resolve("unsupported");
    }
  }

  function playChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = [587.33, 880.0]; // D5 -> A5 gentle chime
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.001, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.11, now + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.46);
      });
      setTimeout(() => {
        try {
          ctx.close();
        } catch (_e) {
          // ignore
        }
      }, 900);
    } catch (_e) {
      // ignore audio autoplay restrictions
    }
  }

  function sendNotification({ title, body, tag = "hk-ae-alert", code = "" }) {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") {
      return Promise.resolve(false);
    }
    const options = {
      body,
      icon: "./assets/icon-192.png",
      badge: "./assets/favicon-32.png",
      tag,
      renotify: true,
      data: { code },
    };

    if ("serviceWorker" in navigator && navigator.serviceWorker.ready) {
      return navigator.serviceWorker.ready
        .then((reg) => {
          if (reg && typeof reg.showNotification === "function") {
            return reg.showNotification(title, options).then(() => true);
          }
          new Notification(title, options);
          return true;
        })
        .catch(() => {
          try {
            new Notification(title, options);
            return true;
          } catch (_e) {
            return false;
          }
        });
    }

    try {
      new Notification(title, options);
      return Promise.resolve(true);
    } catch (_e) {
      return Promise.resolve(false);
    }
  }

  function evaluate(hospitals, { lang = "zh", updateTime = "", onTriggered } = {}) {
    const list = loadAlerts();
    if (!list.length || !Array.isArray(hospitals) || !hospitals.length) return [];

    const byCode = new Map(hospitals.map((h) => [h.code, h]));
    const isEn = lang === "en";
    const newlyTriggered = [];
    let changed = false;

    for (const alert of list) {
      const hosp = byCode.get(alert.code);
      if (!hosp || typeof hosp.t45p50Minutes !== "number") continue;

      if (hosp.t45p50Minutes <= alert.thresholdMin) {
        if (!alert.triggered) {
          alert.triggered = true;
          alert.triggeredAt = Date.now();
          changed = true;
          newlyTriggered.push({ alert: { ...alert }, hospital: hosp });

          const hName = isEn ? hosp.nameEn || hosp.nameTc : hosp.nameTc;
          const waitText = isEn ? hosp.t45p50En || hosp.t45p50 : hosp.t45p50;
          const thrHrs = (alert.thresholdMin / 60).toFixed(alert.thresholdMin % 60 === 0 ? 0 : 1);
          const title = isEn
            ? `🔔 ${hName}: down to ${waitText}`
            : `🔔 ${hName} 輪候跌至 ${waitText}`;
          const body = isEn
            ? `Reached your ≤ ${thrHrs} hr alert${updateTime ? ` (HA: ${updateTime})` : ""}. Tap to open navigation.`
            : `已達到你設定嘅 ≤ ${thrHrs} 小時提醒${updateTime ? `（醫管局時間：${updateTime}）` : ""}，點擊查看或導航。`;

          sendNotification({
            title,
            body,
            tag: `hk-ae-${alert.code}`,
            code: alert.code,
          });
          if (alert.sound) {
            playChime();
          }
          if (typeof onTriggered === "function") {
            onTriggered(alert, hosp);
          }
        }
      } else if (alert.triggered) {
        // Re-arm automatically if wait rises above threshold again
        alert.triggered = false;
        alert.triggeredAt = null;
        changed = true;
      }
    }

    if (changed) {
      saveAlerts(list);
    }
    return newlyTriggered;
  }

  function testNotification(lang = "zh") {
    const isEn = lang === "en";
    playChime();
    return sendNotification({
      title: isEn
        ? "🔔 HK A&E Radar Test Alert"
        : "🔔 全港急症室雷達測試提醒",
      body: isEn
        ? "Notifications are working! Keep this tab or Home Screen app open to receive wait-drop alerts."
        : "通知功能正常！保持分頁或主畫面 App 開啟，跌穿目標時間就會即刻提醒你。",
      tag: "hk-ae-test",
    });
  }

  return {
    getAlerts,
    getAlertFor,
    upsertAlert,
    removeAlert,
    clearAll,
    getPermissionStatus,
    requestPermission,
    playChime,
    sendNotification,
    evaluate,
    testNotification,
  };
})();
