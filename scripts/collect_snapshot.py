#!/usr/bin/env python3
"""
Phase 2 Hourly Snapshot Collector for HK A&E Waiting Time Radar.

Fetches Hospital Authority official Open Data (`aedwtdata2-tc.json`) and maintains
a 3-tier history store under `--data-dir` (intended for an isolated `data` branch):

1. archive/YYYY-MM.json  — Monthly archive (deduplicated per HKT hour, retained indefinitely)
2. recent-7d.json        — Rolling 7 days (168 hours) for lightweight frontend trend charts
3. baseline.json         — Rolling 90-day (configurable) hourly baselines split by
                           weekday vs weekend/HK public holiday, unlocking "Now vs Usual"
                           once >= 28 distinct HKT dates are collected.

Pure Python 3 stdlib — zero external dependencies.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

HA_AED_TC_URL = "https://www.ha.org.hk/opendata/aed/aedwtdata2-tc.json"
HKO_RHRREAD_URL = "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=en"
HKO_WARNSUM_URL = "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=warnsum&lang=en"
HKT = timezone(timedelta(hours=8))
REQUEST_TIMEOUT_SECONDS = 15
HKO_TIMEOUT_SECONDS = 8
MAX_RETRIES = 2
DEFAULT_HALF_LIFE_DAYS = 21.0
COLD_TEMP_THRESHOLD_C = 15
HOT_TEMP_THRESHOLD_C = 28
MIN_WEATHER_HOURS_PER_BAND = 12

# 18 public hospitals TC name -> 3-letter code
CODE_BY_TC: dict[str, str] = {
    "東區尤德夫人那打素醫院": "PYN",
    "瑪麗醫院": "QMH",
    "律敦治醫院": "RH",
    "明愛醫院": "CMC",
    "廣華醫院": "KWH",
    "伊利沙伯醫院": "QEH",
    "基督教聯合醫院": "UCH",
    "雅麗氏何妙齡那打素醫院": "AHN",
    "北區醫院": "NDH",
    "北大嶼山醫院": "NLT",
    "博愛醫院": "POH",
    "威爾斯親王醫院": "PWH",
    "瑪嘉烈醫院": "PMH",
    "長洲醫院": "SJH",
    "天水圍醫院": "TSH",
    "將軍澳醫院": "TKO",
    "屯門醫院": "TMH",
    "仁濟醫院": "YCH",
}

ALL_CODES = list(CODE_BY_TC.values())

# Hong Kong General Holidays (YYYY-MM-DD) for 2026 & 2027 (HKSAR Gov gazetted dates)
HK_PUBLIC_HOLIDAYS: set[str] = {
    # 2026
    "2026-01-01",
    "2026-02-17", "2026-02-18", "2026-02-19",
    "2026-04-03", "2026-04-04", "2026-04-06", "2026-04-07",
    "2026-05-01", "2026-05-25",
    "2026-06-19",
    "2026-07-01",
    "2026-09-26",
    "2026-10-01", "2026-10-19",
    "2026-12-25", "2026-12-26",
    # 2027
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
}


def parse_duration_minutes(text: str | None) -> int | None:
    if not text:
        return None
    cleaned = text.strip()
    if any(tok in cleaned for tok in ("不適用", "N/A", "搶救", "resuscitation")):
        return None
    m = re.search(r"(\d+(?:\.\d+)?)", cleaned)
    if not m:
        return None
    value = float(m.group(1))
    is_hours = "小時" in cleaned or "hour" in cleaned.lower()
    minutes = value * 60.0 if is_hours else value
    if "超過" in cleaned or "over" in cleaned.lower() or "exceed" in cleaned.lower():
        minutes += 15.0
    elif "少於" in cleaned or "less" in cleaned.lower():
        minutes = max(1.0, minutes - 1.0)
    return int(round(minutes))


def parse_manage_flag(text: str | None) -> int:
    """0 = no active case, 1 = managing case ('是'), 2 = multiple/resuscitation ('不適用')."""
    if not text:
        return 0
    cleaned = text.strip()
    if "不適用" in cleaned or "搶救" in cleaned:
        return 2
    if cleaned == "是" or cleaned.lower() == "yes":
        return 1
    return 0


def is_weekend_or_holiday(dt_hkt: datetime) -> bool:
    date_str = dt_hkt.strftime("%Y-%m-%d")
    return dt_hkt.weekday() >= 5 or date_str in HK_PUBLIC_HOLIDAYS


def fetch_ha_json() -> dict[str, Any]:
    last_err: Exception | None = None
    for attempt in range(MAX_RETRIES + 1):
        try:
            req = urllib.request.Request(
                HA_AED_TC_URL,
                headers={
                    "User-Agent": "HK-AE-Waiting-Time-Radar-Collector/1.0 (+https://hinchiu318.github.io/hk-ae-radar/)",
                    "Accept": "application/json",
                },
            )
            with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT_SECONDS) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as exc:
            last_err = exc
            if attempt < MAX_RETRIES:
                time.sleep(2.0 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch HA API after {MAX_RETRIES + 1} attempts: {last_err}")


def _fetch_optional_json(url: str, timeout: int = HKO_TIMEOUT_SECONDS) -> dict[str, Any] | None:
    try:
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "HK-AE-Waiting-Time-Radar-Collector/1.0 (+https://hinchiu318.github.io/hk-ae-radar/)",
                "Accept": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data if isinstance(data, dict) else None
    except Exception:
        return None


def fetch_hko_weather() -> dict[str, Any] | None:
    """Best-effort fetch of HKO current temperature, humidity, and active warning codes."""
    wx: dict[str, Any] = {}

    rhr = _fetch_optional_json(HKO_RHRREAD_URL)
    if rhr:
        temp_data = rhr.get("temperature", {}).get("data", [])
        if isinstance(temp_data, list) and temp_data:
            hko_item = next(
                (item for item in temp_data if isinstance(item, dict) and item.get("place") == "Hong Kong Observatory"),
                None,
            )
            if hko_item and isinstance(hko_item.get("value"), (int, float)):
                wx["temp"] = hko_item["value"]
            else:
                vals = [item["value"] for item in temp_data if isinstance(item, dict) and isinstance(item.get("value"), (int, float))]
                if vals:
                    wx["temp"] = round(sum(vals) / len(vals), 1)
        hum_data = rhr.get("humidity", {}).get("data", [])
        if isinstance(hum_data, list) and hum_data:
            first_hum = hum_data[0]
            if isinstance(first_hum, dict) and isinstance(first_hum.get("value"), (int, float)):
                wx["rh"] = first_hum["value"]

    warnsum = _fetch_optional_json(HKO_WARNSUM_URL)
    if warnsum:
        codes = sorted(
            {
                str(v.get("code") or k).strip()
                for k, v in warnsum.items()
                if isinstance(v, dict)
            }
        )
        if codes:
            wx["warns"] = codes

    return wx if wx else None


def build_snapshot(
    payload: dict[str, Any],
    now_hkt: datetime,
    wx: dict[str, Any] | None = None,
) -> dict[str, Any]:
    hour_key = now_hkt.strftime("%Y-%m-%dT%H")
    rows: dict[str, dict[str, int | None]] = {}

    for row in payload.get("waitTime", []):
        name_tc = (row.get("hospName") or "").strip()
        code = CODE_BY_TC.get(name_tc)
        if not code:
            continue
        rows[code] = {
            "p50": parse_duration_minutes(row.get("t45p50")),
            "p95": parse_duration_minutes(row.get("t45p95")),
            "t3": parse_duration_minutes(row.get("t3p50")),
            "t1": parse_manage_flag(row.get("manageT1case")),
            "t2": parse_manage_flag(row.get("manageT2case")),
        }

    if len(rows) == 0:
        raise RuntimeError("HA API returned zero recognized hospitals")

    snap: dict[str, Any] = {
        "hour": hour_key,
        "ts": now_hkt.strftime("%Y-%m-%d %H:%M:%S"),
        "haUpdate": (payload.get("updateTime") or "").strip(),
        "isOffday": is_weekend_or_holiday(now_hkt),
        "h": rows,
    }
    if wx:
        snap["wx"] = wx
    return snap


def load_json(path: Path, default: Any) -> Any:
    if not path.is_file():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


def load_archive_snapshots(archive_dir: Path, cutoff_dt: datetime) -> list[dict[str, Any]]:
    if not archive_dir.is_dir():
        return []
    cutoff_month = cutoff_dt.strftime("%Y-%m")
    cutoff_hour = cutoff_dt.strftime("%Y-%m-%dT%H")
    by_hour: dict[str, dict[str, Any]] = {}

    for file_path in sorted(archive_dir.glob("*.json")):
        if file_path.stem < cutoff_month:
            continue
        try:
            doc = json.loads(file_path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        for snap in doc.get("snapshots", []):
            hk = snap.get("hour", "")
            if hk >= cutoff_hour:
                by_hour[hk] = snap

    return [by_hour[k] for k in sorted(by_hour.keys())]


def weighted_median(pairs: list[tuple[int, float]]) -> int:
    """Weighted median of (value, weight) pairs so recent weeks adapt to seasonal shifts."""
    ordered = sorted(pairs, key=lambda x: x[0])
    total_w = sum(w for _, w in ordered)
    if total_w <= 0:
        return round(ordered[len(ordered) // 2][0])
    cutoff = total_w * 0.5
    acc = 0.0
    for val, w in ordered:
        acc += w
        if acc >= cutoff:
            return round(val)
    return round(ordered[-1][0])


def weighted_mean(pairs: list[tuple[int, float]]) -> float:
    total_w = sum(w for _, w in pairs)
    if total_w <= 0:
        return round(sum(v for v, _ in pairs) / len(pairs), 1)
    return round(sum(v * w for v, w in pairs) / total_w, 1)


def compute_baseline(
    snapshots: list[dict[str, Any]],
    now_hkt: datetime,
    baseline_days: int,
    half_life_days: float = DEFAULT_HALF_LIFE_DAYS,
) -> dict[str, Any]:
    dates = sorted({s["hour"][:10] for s in snapshots if "hour" in s})
    days_collected = len(dates)
    hl = max(1.0, float(half_life_days))

    # buckets[code]["weekday"|"weekend"][hour_int] = list[(p50_min, weight)]
    buckets: dict[str, dict[str, dict[int, list[tuple[int, float]]]]] = {
        code: {
            "weekday": {hr: [] for hr in range(24)},
            "weekend": {hr: [] for hr in range(24)},
        }
        for code in ALL_CODES
    }
    city_wx_buckets: dict[str, list[tuple[int, float]]] = {
        "cold": [],
        "warm": [],
        "hot": [],
    }
    hosp_wx_buckets: dict[str, dict[str, list[tuple[int, float]]]] = {
        code: {"cold": [], "warm": [], "hot": []}
        for code in ALL_CODES
    }

    temp_snapshots = 0
    cold_hours = 0
    warm_hours = 0
    hot_hours = 0
    latest_wx: dict[str, Any] | None = None

    for snap in snapshots:
        hour_key = snap.get("hour", "")
        if len(hour_key) < 13:
            continue
        try:
            hr = int(hour_key[11:13])
            snap_dt = datetime.strptime(hour_key[:13], "%Y-%m-%dT%H").replace(tzinfo=HKT)
            age_days = max(0.0, (now_hkt - snap_dt).total_seconds() / 86400.0)
        except ValueError:
            continue

        weight = math.pow(0.5, age_days / hl)
        active_bands: list[str] = []
        wx = snap.get("wx")
        if isinstance(wx, dict):
            temp = wx.get("temp")
            has_temp = isinstance(temp, (int, float))
            if has_temp:
                temp_snapshots += 1
            warns = wx.get("warns") if isinstance(wx.get("warns"), list) else []
            is_cold = (has_temp and temp <= COLD_TEMP_THRESHOLD_C) or ("WCOLD" in warns)
            is_warm = has_temp and temp > COLD_TEMP_THRESHOLD_C and ("WCOLD" not in warns)
            is_hot = (has_temp and temp >= HOT_TEMP_THRESHOLD_C) or ("WHOT" in warns)
            if is_cold:
                cold_hours += 1
                active_bands.append("cold")
            if is_warm:
                warm_hours += 1
                active_bands.append("warm")
            if is_hot:
                hot_hours += 1
                active_bands.append("hot")
            latest_wx = wx

        day_type = "weekend" if snap.get("isOffday") else "weekday"
        hosp_map = snap.get("h", {})
        snap_p50_vals: list[int] = []
        for code, vals in hosp_map.items():
            if code not in buckets:
                continue
            p50 = vals.get("p50")
            if isinstance(p50, (int, float)):
                p50_int = int(p50)
                buckets[code][day_type][hr].append((p50_int, weight))
                if active_bands:
                    snap_p50_vals.append(p50_int)
                    for band in active_bands:
                        hosp_wx_buckets[code][band].append((p50_int, weight))

        if active_bands and snap_p50_vals:
            city_avg = round(sum(snap_p50_vals) / len(snap_p50_vals))
            for band in active_bands:
                city_wx_buckets[band].append((city_avg, weight))

    hospitals_out: dict[str, dict[str, dict[str, dict[str, Any]]]] = {}
    for code in ALL_CODES:
        hospitals_out[code] = {"weekday": {}, "weekend": {}}
        for day_type in ("weekday", "weekend"):
            for hr in range(24):
                pairs = buckets[code][day_type][hr]
                if pairs:
                    hospitals_out[code][day_type][str(hr)] = {
                        "med": weighted_median(pairs),
                        "avg": weighted_mean(pairs),
                        "n": len(pairs),
                    }

    city_wx_out: dict[str, dict[str, Any]] = {}
    for band in ("cold", "warm", "hot"):
        pairs = city_wx_buckets[band]
        if pairs:
            city_wx_out[band] = {
                "med": weighted_median(pairs),
                "avg": weighted_mean(pairs),
                "hours": len(pairs),
            }
        else:
            city_wx_out[band] = {
                "med": None,
                "avg": None,
                "hours": 0,
            }

    hosp_wx_out: dict[str, dict[str, dict[str, Any]]] = {}
    for code in ALL_CODES:
        band_map: dict[str, dict[str, Any]] = {}
        for band in ("cold", "warm", "hot"):
            pairs = hosp_wx_buckets[code][band]
            if pairs:
                band_map[band] = {
                    "med": weighted_median(pairs),
                    "avg": weighted_mean(pairs),
                    "n": len(pairs),
                }
        if band_map:
            hosp_wx_out[code] = band_map

    return {
        "schemaVersion": 1,
        "method": f"ew_median_hl{int(round(hl))}d",
        "halfLifeDays": hl if hl % 1 else int(hl),
        "updatedAtHkt": now_hkt.strftime("%Y-%m-%d %H:%M:%S"),
        "windowDays": baseline_days,
        "snapshotCount": len(snapshots),
        "daysCollected": days_collected,
        "readyForComparison": days_collected >= 28,
        "dateRange": {
            "from": dates[0] if dates else None,
            "to": dates[-1] if dates else None,
        },
        "weatherSummary": {
            "tempSnapshots": temp_snapshots,
            "coldHours": cold_hours,
            "warmHours": warm_hours,
            "hotHours": hot_hours,
            "latestWx": latest_wx,
        },
        "weatherComparison": {
            "coldThresholdC": COLD_TEMP_THRESHOLD_C,
            "hotThresholdC": HOT_TEMP_THRESHOLD_C,
            "minHoursPerBand": MIN_WEATHER_HOURS_PER_BAND,
            "ready": (
                len(city_wx_buckets["cold"]) >= MIN_WEATHER_HOURS_PER_BAND
                and len(city_wx_buckets["warm"]) >= MIN_WEATHER_HOURS_PER_BAND
            ),
            "citywide": city_wx_out,
            "hospitals": hosp_wx_out,
        },
        "hospitals": hospitals_out,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Collect HK A&E hourly waiting time snapshot")
    parser.add_argument(
        "--data-dir",
        default="data",
        help="Directory holding archive/, recent-7d.json, and baseline.json",
    )
    parser.add_argument(
        "--baseline-days",
        type=int,
        default=90,
        help="Rolling window size (in days) for baseline.json",
    )
    parser.add_argument(
        "--half-life-days",
        type=float,
        default=DEFAULT_HALF_LIFE_DAYS,
        help="Exponential decay half-life (in days) for weighted baseline",
    )
    parser.add_argument(
        "--skip-existing-hour",
        action="store_true",
        help="Exit without fetching or writing if current HKT hour already exists in archive",
    )
    args = parser.parse_args()

    data_dir = Path(args.data_dir)
    archive_dir = data_dir / "archive"
    now_hkt = datetime.now(HKT)
    hour_key = now_hkt.strftime("%Y-%m-%dT%H")

    # 1. Load monthly cold archive & check idempotency before fetching
    month_key = now_hkt.strftime("%Y-%m")
    archive_path = archive_dir / f"{month_key}.json"
    archive_doc = load_json(
        archive_path,
        {"schemaVersion": 1, "month": month_key, "snapshots": []},
    )
    by_hour = {s["hour"]: s for s in archive_doc.get("snapshots", []) if "hour" in s}

    if args.skip_existing_hour and hour_key in by_hour:
        print(f"Snapshot for {hour_key} already exists; skipping.")
        return

    payload = fetch_ha_json()
    wx = fetch_hko_weather()
    snapshot = build_snapshot(payload, now_hkt, wx=wx)

    by_hour[snapshot["hour"]] = snapshot
    archive_doc["month"] = month_key
    archive_doc["updatedAtHkt"] = now_hkt.strftime("%Y-%m-%d %H:%M:%S")
    archive_doc["snapshots"] = [by_hour[k] for k in sorted(by_hour.keys())]
    save_json(archive_path, archive_doc)

    # 2. Update rolling 7-day hot file (168 hours)
    cutoff_7d = now_hkt - timedelta(hours=168)
    recent_snaps = load_archive_snapshots(archive_dir, cutoff_7d)
    recent_path = data_dir / "recent-7d.json"
    recent_doc = {
        "schemaVersion": 1,
        "updatedAtHkt": now_hkt.strftime("%Y-%m-%d %H:%M:%S"),
        "count": len(recent_snaps),
        "hospitals": ALL_CODES,
        "snapshots": recent_snaps,
    }
    save_json(recent_path, recent_doc)

    # 3. Update rolling 90-day baseline file
    cutoff_base = now_hkt - timedelta(days=max(1, args.baseline_days))
    base_snaps = load_archive_snapshots(archive_dir, cutoff_base)
    baseline_path = data_dir / "baseline.json"
    baseline_doc = compute_baseline(base_snaps, now_hkt, args.baseline_days, args.half_life_days)
    save_json(baseline_path, baseline_doc)

    print(
        f"Collected snapshot {snapshot['hour']} ({len(snapshot['h'])} hospitals, HA update: {snapshot['haUpdate']}, wx: {wx})"
    )
    print(f"  archive:  {archive_path} ({archive_path.stat().st_size} bytes, {len(archive_doc['snapshots'])} hrs)")
    print(f"  recent7d: {recent_path} ({recent_path.stat().st_size} bytes, {len(recent_snaps)} hrs)")
    print(
        f"  baseline: {baseline_path} ({baseline_path.stat().st_size} bytes, "
        f"days={baseline_doc['daysCollected']}, ready={baseline_doc['readyForComparison']})"
    )


if __name__ == "__main__":
    main()
