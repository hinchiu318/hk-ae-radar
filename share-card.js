/**
 * 全港急症室實時輪候雷達 — 1080×1080 靚圖卡產生器（純 HTML5 Canvas，零外部依賴）
 * - 支援手機原生 Share Sheet（一鍵傳送至 WhatsApp / IG / Signal）
 * - 桌面自動下載高品質 PNG（hk-ae-radar.png）
 */

window.HKRadarShareCard = (function () {
  "use strict";

  const SIZE = 1080;
  const FONT = '"PingFang HK", "Microsoft JhengHei", "Noto Sans TC", "Segoe UI", sans-serif';

  const STATUS_COLORS = {
    green: { main: "#10b981", text: "#a7f3d0", bg: "rgba(16, 185, 129, 0.16)", border: "rgba(52, 211, 153, 0.55)" },
    yellow: { main: "#eab308", text: "#fef08a", bg: "rgba(234, 179, 8, 0.16)", border: "rgba(250, 204, 21, 0.55)" },
    orange: { main: "#f97316", text: "#fed7aa", bg: "rgba(249, 115, 22, 0.16)", border: "rgba(251, 146, 60, 0.55)" },
    red: { main: "#ef4444", text: "#fecaca", bg: "rgba(239, 68, 68, 0.16)", border: "rgba(248, 113, 113, 0.55)" },
    unknown: { main: "#64748b", text: "#cbd5e1", bg: "rgba(100, 116, 139, 0.18)", border: "rgba(148, 163, 184, 0.45)" },
  };

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function wrapLines(ctx, text, maxWidth, maxLines = 2) {
    if (!text) return [];
    const chars = Array.from(text);
    const lines = [];
    let current = "";
    for (const ch of chars) {
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
        if (lines.length === maxLines - 1) break;
      } else {
        current = next;
      }
    }
    const usedLen = lines.join("").length + current.length;
    if (usedLen < chars.length) {
      let tail = current + chars.slice(usedLen).join("");
      while (ctx.measureText(tail + "…").width > maxWidth && tail.length > 1) {
        tail = tail.slice(0, -1);
      }
      lines.push(tail + "…");
    } else if (current) {
      lines.push(current);
    }
    return lines;
  }

  function drawPill(ctx, x, y, label, { bg, border, color, font, dotColor, padX = 20, h = 46 }) {
    ctx.save();
    ctx.font = font;
    const tw = ctx.measureText(label).width;
    const dotSpace = dotColor ? 22 : 0;
    const w = tw + padX * 2 + dotSpace;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = bg;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (dotColor) {
      ctx.beginPath();
      ctx.arc(x + padX + 7, y + h / 2, 7, 0, Math.PI * 2);
      ctx.fillStyle = dotColor;
      ctx.fill();
    }
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + padX + dotSpace, y + h / 2 + 1);
    ctx.restore();
    return w;
  }

  async function renderCanvas(payload, lang = "zh") {
    const isEn = lang === "en";
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d");

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    bgGrad.addColorStop(0, "#0b1324");
    bgGrad.addColorStop(0.55, "#0e1a33");
    bgGrad.addColorStop(1, "#0f2242");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, SIZE, SIZE);

    // Top accent bar
    const barGrad = ctx.createLinearGradient(0, 0, SIZE, 0);
    barGrad.addColorStop(0, "#0ea5e9");
    barGrad.addColorStop(0.55, "#38bdf8");
    barGrad.addColorStop(1, "#10b981");
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, 0, SIZE, 10);

    // Subtle radar arcs top-right
    ctx.save();
    const rcx = 980;
    const rcy = 140;
    for (const [r, alpha] of [
      [140, 0.14],
      [250, 0.1],
      [370, 0.06],
      [500, 0.035],
    ]) {
      ctx.beginPath();
      ctx.arc(rcx, rcy, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(rcx, rcy, 10, rcx, rcy, 280);
    glow.addColorStop(0, "rgba(14, 165, 233, 0.2)");
    glow.addColorStop(1, "rgba(14, 165, 233, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.restore();

    // App Icon
    const icon = await loadImage("./assets/icon-192.png?v=2");
    if (icon) {
      ctx.save();
      roundRect(ctx, 64, 58, 96, 96, 24);
      ctx.clip();
      ctx.drawImage(icon, 64, 58, 96, 96);
      ctx.restore();
      ctx.save();
      roundRect(ctx, 64, 58, 96, 96, 24);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Header title
    ctx.fillStyle = "#f8fafc";
    ctx.font = `800 38px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText(isEn ? "HK A&E Waiting Time Radar" : "全港急症室實時輪候雷達", 182, 62);

    ctx.fillStyle = "#7dd3fc";
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(
      isEn ? "Hospital Authority Official Open Data" : "醫管局官方 Open Data（每 15 分鐘更新）",
      182,
      114
    );

    // Context pill + HA timestamp pill
    const ctxText =
      payload.mode === "rec"
        ? isEn
          ? `📍 From: ${payload.locationName}`
          : `📍 出發位置：${payload.locationName}`
        : isEn
        ? "🏥 All 18 Public Hospital A&Es"
        : "🏥 全港 18 間公立醫院急症室概況";

    const ctxW = drawPill(ctx, 64, 196, ctxText, {
      bg: "rgba(14, 165, 233, 0.16)",
      border: "rgba(56, 189, 248, 0.45)",
      color: "#bae6fd",
      font: `700 23px ${FONT}`,
      padX: 22,
      h: 48,
    });

    if (payload.updateTime) {
      const tsLabel = isEn ? payload.updateTime : `數據時間：${payload.updateTime}`;
      if (64 + ctxW + 16 + 320 < SIZE - 64) {
        drawPill(ctx, 64 + ctxW + 16, 196, tsLabel, {
          bg: "rgba(148, 163, 184, 0.12)",
          border: "rgba(148, 163, 184, 0.3)",
          color: "#cbd5e1",
          font: `600 20px ${FONT}`,
          padX: 18,
          h: 48,
        });
      } else {
        ctx.fillStyle = "#94a3b8";
        ctx.font = `600 20px ${FONT}`;
        ctx.textBaseline = "top";
        ctx.fillText(tsLabel, 68, 256);
      }
    }

    // Two visual cards (uniform height with non-overlapping vertical flow)
    const drawOptionCard = (y, card) => {
      const x = 64;
      const w = SIZE - 128;
      const h = 288;
      const st = STATUS_COLORS[card.statusKey] || STATUS_COLORS.unknown;

      ctx.save();
      roundRect(ctx, x, y, w, h, 28);
      if (card.highlight) {
        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, "rgba(14, 165, 233, 0.2)");
        g.addColorStop(1, "rgba(15, 23, 42, 0.92)");
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = "rgba(30, 41, 59, 0.72)";
      }
      ctx.fill();
      ctx.strokeStyle = card.highlight ? "rgba(56, 189, 248, 0.75)" : "rgba(148, 163, 184, 0.28)";
      ctx.lineWidth = card.highlight ? 3 : 2;
      ctx.stroke();
      ctx.restore();

      // Badge top-left
      drawPill(ctx, x + 34, y + 26, card.badge, {
        bg: card.highlight ? "rgba(14, 165, 233, 0.26)" : "rgba(148, 163, 184, 0.16)",
        border: card.highlight ? "rgba(56, 189, 248, 0.7)" : "rgba(148, 163, 184, 0.35)",
        color: card.highlight ? "#e0f2fe" : "#e2e8f0",
        font: `800 22px ${FONT}`,
        padX: 18,
        h: 44,
      });

      // Wait status pill top-right
      ctx.save();
      ctx.font = `800 24px ${FONT}`;
      const waitW = ctx.measureText(card.waitText).width + 66;
      ctx.restore();
      drawPill(ctx, x + w - 34 - waitW, y + 26, card.waitText, {
        bg: st.bg,
        border: st.border,
        color: st.text,
        dotColor: st.main,
        font: `800 24px ${FONT}`,
        padX: 20,
        h: 46,
      });

      // Title (hospital name or list) with explicit flow offset
      ctx.fillStyle = "#f8fafc";
      ctx.textBaseline = "top";
      let afterTitleY = y + 150;
      if (card.titleSize === "large") {
        ctx.font = `800 44px ${FONT}`;
        const lines = wrapLines(ctx, card.title, w - 68, 1);
        ctx.fillText(lines[0] || "", x + 34, y + 92);
        afterTitleY = y + 152;
      } else {
        ctx.font = `700 30px ${FONT}`;
        const lines = wrapLines(ctx, card.title, w - 68, 2);
        lines.forEach((ln, idx) => ctx.fillText(ln, x + 34, y + 92 + idx * 38));
        afterTitleY = y + 92 + lines.length * 38 + 10;
      }

      // Meta line (always sits well above noteLine pill at y + 220)
      if (card.subLine) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = `600 23px ${FONT}`;
        const subY = Math.min(afterTitleY, y + 182);
        ctx.fillText(card.subLine, x + 34, subY);
      }

      // Highlight savings / comparison pill
      if (card.noteLine) {
        drawPill(ctx, x + 34, y + h - 68, card.noteLine, {
          bg: card.noteStyle === "green" ? "rgba(16, 185, 129, 0.18)" : "rgba(148, 163, 184, 0.14)",
          border: card.noteStyle === "green" ? "rgba(52, 211, 153, 0.5)" : "rgba(148, 163, 184, 0.3)",
          color: card.noteStyle === "green" ? "#a7f3d0" : "#e2e8f0",
          font: `700 21px ${FONT}`,
          padX: 20,
          h: 44,
        });
      }

      return h;
    };

    const h1 = drawOptionCard(290, payload.card1);
    const y2 = 290 + h1 + 24;
    const h2 = payload.card2 ? drawOptionCard(y2, payload.card2) : 0;

    // Distribution bar in citywide mode
    if (payload.mode === "citywide" && payload.counts) {
      const barY = Math.min(912, y2 + h2 + 24);
      const barW = SIZE - 128;
      const barH = 20;
      const total = Math.max(
        1,
        (payload.counts.green || 0) +
          (payload.counts.yellow || 0) +
          (payload.counts.orange || 0) +
          (payload.counts.red || 0)
      );
      ctx.save();
      roundRect(ctx, 64, barY, barW, barH, 10);
      ctx.clip();
      let cx = 64;
      for (const key of ["green", "yellow", "orange", "red"]) {
        const cnt = payload.counts[key] || 0;
        if (!cnt) continue;
        const segW = (cnt / total) * barW;
        ctx.fillStyle = STATUS_COLORS[key].main;
        ctx.fillRect(cx, barY, segW + 1, barH);
        cx += segW;
      }
      ctx.restore();
    }

    // Footer
    ctx.fillStyle = "rgba(6, 10, 20, 0.85)";
    ctx.fillRect(0, 956, SIZE, 124);
    ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
    ctx.fillRect(0, 956, SIZE, 2);

    ctx.fillStyle = "#38bdf8";
    ctx.font = `800 26px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText("hinchiu318.github.io/hk-ae-radar", 64, 984);

    ctx.fillStyle = "#94a3b8";
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText(
      isEn
        ? "Ad-free · For non-urgent reference only · Call 999 for emergencies"
        : "零廣告 · 僅供非緊急參考 · 危殆／嚴重急症請立即致電 999",
      64,
      1024
    );

    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas toBlob failed"));
      }, "image/png");
    });
  }

  async function shareOrDownload(payload, { lang = "zh", shareText = "" } = {}) {
    const canvas = await renderCanvas(payload, lang);
    const blob = await canvasToBlob(canvas);
    const file = new File([blob], "hk-ae-radar.png", { type: "image/png" });

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] }) &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          files: [file],
          title: lang === "en" ? "HK A&E Waiting Time Radar" : "全港急症室實時輪候雷達",
          text: shareText,
        });
        return "shared";
      } catch (err) {
        if (err && err.name === "AbortError") return "cancelled";
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hk-ae-radar.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "downloaded";
  }

  return {
    renderCanvas,
    shareOrDownload,
  };
})();
