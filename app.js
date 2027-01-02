/**
 * 全港急症室實時輪候雷達前端主程式（支援繁體中文 / 英文雙語切換）
 */

(function () {
  "use strict";

  const {
    DISTRICTS,
    DISTRICT_BY_ID,
    META_BY_TC,
    META_BY_EN_NORM,
    parseDurationMinutes,
    isOnCheungChau,
    estimateTravel,
    getWaitStatus,
    formatDuration,
  } = window.HKRadarGeo;
  const RadarMap = window.HKRadarMap;

  const HA_AED_TC_URL = "https://www.ha.org.hk/opendata/aed/aedwtdata2-tc.json";
  const HA_AED_EN_URL = "https://www.ha.org.hk/opendata/aed/aedwtdata2-en.json";
  const ALS_LOOKUP_URL = "https://www.als.gov.hk/lookup";

  const AUTO_REFRESH_SECONDS = 300; // 5 分鐘
  const STORAGE_KEYS = {
    THEME: "hk_ae_radar_theme",
    LANG: "hk_ae_radar_lang",
    LOCATION: "hk_ae_radar_location",
    REGION: "hk_ae_radar_region",
    VISITS: "hk_ae_radar_visits",
    PWA_DISMISSED: "hk_ae_radar_pwa_dismissed",
    PINNED: "hk_ae_radar_pinned",
  };
  const SESSION_VISIT_KEY = "hk_ae_radar_visit_counted";
  const DEFAULT_CANONICAL_URL = "https://hinchiu318.github.io/hk-ae-radar/";

  const QUICK_DISTRICT_IDS = [
    "yau_tsim_mong",
    "central_western",
    "wan_chai",
    "kwun_tong",
    "sha_tin",
    "tsuen_wan",
    "tuen_mun",
    "yuen_long",
    "sai_kung_tko",
  ];

  const I18N = {
    zh: {
      htmlLang: "zh-HK",
      pageTitle: "香港急症室輪候時間實時雷達｜急症室等幾耐一目了然 · HK A&E Waiting Time Radar",
      brandTitle: "全港急症室實時輪候雷達",
      brandSub: "HK A&E Waiting Time Radar · 醫管局官方 Open Data（每 15 分鐘更新）· 零廣告",
      refreshTitle: "每 5 分鐘自動向醫管局 API 檢查最新數據",
      refreshLabel: "自動刷新",
      refreshBtn: "立即更新",
      langSwitch: "EN",
      darkLabel: "深色",
      lightLabel: "淺色",
      sourceLive: "醫管局每 15 分鐘更新",
      sourceStale: "緩存備援數據",
      officialTimePrefix: "醫管局數據時間：",
      syncedAt: (t) => `（本機最後檢查 ${t}）`,
      ageJustNow: "剛更新",
      ageMinsAgo: (m) => `約 ${m} 分鐘前`,
      ageHrsAgo: (h) => `約 ${h} 小時前`,
      staleFallback: "現正顯示上次緩存資料，稍後將自動重試更新。",
      kpiFastest: "全港陸路最短輪候（不含長洲）",
      kpiFastestAll: "全港最短輪候（含長洲）",
      ferryOnlyTag: "⛴️ 須搭船前往",
      kpiSlowest: "全港最長輪候（次緊急/非緊急中位數）",
      kpiDist: "18 間急症室實時狀態分佈",
      kpiResus: "搶救／危急個案提示",
      resusCount: (n) => `${n} 間處理中`,
      resusSub: (t1, t2, unique) =>
        `危殆 ${t1} 間 · 危急 ${t2} 間${t1 + t2 > unique ? "（部份醫院同時處理兩類）" : ""}`,
      colorGreen: "綠",
      colorYellow: "黃",
      colorOrange: "橙",
      colorRed: "紅",
      locationTitle: "📍 我喺邊區？",
      locationDesc: "選擇地區、輸入屋苑／街道地址或用 GPS 定位，即刻對比「最近醫院」同「計埋車程整體最快」",
      addressPlaceholder: "或直接輸入香港地址／屋苑／大廈（如：太古城、沙田第一城、皇后大道中 100 號）",
      addressSearchBtn: "搜尋地址",
      addressSearching: "搜尋中...",
      addressNotFound: "找不到相關香港地址，請嘗試輸入屋苑、大廈或街道名稱。",
      addressError: "暫時未能連線至香港政府地址搜尋服務，請改用地區選擇。",
      addressFooterNote: "資料來源：香港特區政府地址搜尋服務（座標僅於本機計算，不作追蹤）",
      locStatusAddress: (name) =>
        `<span>🏠 已定位地址：<strong>${name}</strong>（精確座標估算車程）</span>`,
      toastAddressSet: (name) => `已定位至：${name}`,
      selectDistrictPlaceholder: "— 請選擇你身處地區 —",
      regionGroupHk: "香港島",
      regionGroupKln: "九龍",
      regionGroupNt: "新界及離島",
      gpsBtn: "📡 GPS 自動定位",
      gpsLocating: "📡 定位中...",
      clearLoc: "清除位置",
      quickLabel: "快選：",
      recPlaceholderHtml:
        "👆 點選上方地區或按 <strong>GPS 自動定位</strong>，即時比較「最近醫院」與「計埋車程整體最快見醫生」建議！",
      locStatusGps: (lat, lng) =>
        `<span>📡 已使用 <strong>GPS 定位</strong>（${lat}, ${lng}）估算全港醫院距離及車程</span>`,
      locStatusDistrict: (name) => `<span>📍 已選擇所在地區：<strong>${name}</strong></span>`,
      badgeNearest: "📍 距離最近醫院",
      badgeFastest: "⚡ 計埋車程整體最快",
      badgeBothFastestNearest: "📍 距離最近 · ⚡ 整體最快",
      badgeRunnerUp: "🥈 次快備選醫院",
      sameHospitalNearest: "目前同時係最快見醫生選擇",
      distOnlyApprox: (km) => `距離僅約 ${km} km`,
      sameHospitalFastest: "最近醫院已經係目前整體最快選擇 ✓",
      fasterBy: (dur) => `按中位數估算，預計可快約 ${dur}（實際視乎即場分流及路況）`,
      similarToNearest: "與最近醫院相若（實際視乎即場分流及路況）",
      slowerBy: (dur) => `按中位數估算，預計多約 ${dur}（備選參考）`,
      sameAsFastestBackup: "按中位數估算，總耗時與最快醫院相若（備選參考）",
      recP95Short: (v) => `95% 內：${v}`,
      metricDist: "直線距離",
      metricTravel: "估算車程",
      metricWait: "急症室輪候",
      metricTotal: "預計總耗時",
      approxKm: (km) => `約 ${km} km`,
      approxDur: (dur) => `約 ${dur}`,
      splitTravelLegend: (mins) => `🟦 車程 ${mins} 分鐘`,
      splitWaitLegend: (wait) => `⏱️ 醫院輪候 ${wait}`,
      navBtnShort: "🗺️ Google Maps 導航",
      travelDisclaimerHtml:
        "💡 車程按直線距離配合香港道路繞行系數及過海隧道緩衝估算（僅供非緊急參考，未計即時塞車）。如屬危殆／嚴重急症，請立即致電 <strong>999</strong> 或前往最近急症室，切勿因輪候時間延誤求醫！",
      tabAll: "全部",
      tabHk: "港島",
      tabKln: "九龍",
      tabNt: "新界及離島",
      searchPlaceholder: "搜尋醫院、地區或英文名...",
      sortWait: "排序：最短輪候時間",
      sortTotalEnabled: "排序：車程＋輪候最快",
      sortTotalDisabled: "排序：車程＋輪候最快（需先選地區）",
      sortDistEnabled: "排序：直線距離最近",
      sortDistDisabled: "排序：直線距離最近（需先選地區）",
      statusFilterLabel: "色標說明 / 篩選：",
      legendAll: "全部顯示",
      legendGreen: "綠 · 較快（≤ 1 小時）",
      legendYellow: "黃 · 一般（1.5–2 小時）",
      legendOrange: "橙 · 繁忙（2.5–3 小時）",
      legendRed: "紅 · 爆滿（> 3 小時）",
      mapTitle: "🗺️ 全港急症室實時地圖雷達",
      mapDesc: "低縮放自動簡化圖釘防遮蓋，放大地圖或移過圖釘可顯示完整院名，點擊可查看詳情或導航",
      mapFitAll: "顯示全港",
      mapFitNear: "聚焦附近",
      mapCollapse: "收合地圖",
      mapExpand: "展開地圖",
      mapTileWarning: "地圖底圖暫時未能載入，醫院位置及輪候標記仍可正常點擊查看。",
      errorTitle: "⚠️ 暫時未能載入醫管局即時數據",
      errorMsg: (err) => `未能讀取醫管局即時 API（${err}）。請檢查網絡後點擊重試。`,
      retryBtn: "重試連線",
      resultsCount: (shown, total) => `顯示 ${shown} / ${total} 間公立醫院急症室`,
      resultsHint: "以第 IV／V 類中位數輪候排序；須搭船前往嘅長洲醫院自動置底（居於長洲可選地區或釘選置頂）",
      emptyText: "找不到符合篩選條件嘅急症室，請嘗試更改分區或清除搜尋關鍵字。",
      resetFilters: "重設全部篩選",
      alertT1Multi: "🚨 多名危殆病人搶救中",
      alertT1: "🔴 正處理第 I 類危殆個案",
      alertT2Multi: "🚨 多名危急病人搶救中",
      alertT2: "🟠 正處理第 II 類危急個案",
      waitT45Label: "次緊急 / 非緊急（第 IV & V 類）",
      waitMedianSub: "中位數（50% 病人）",
      waitP95Label: "大部份病人 (95%)",
      waitP95Val: (v) => `${v} 內`,
      triageT1: "第 I 類危殆",
      triageT2: "第 II 類危急",
      triageT3: "第 III 類緊急",
      triageT3Most: (v) => `大部份 ${v}`,
      cardDistLabel: "直線距離",
      cardTravelLabel: "估算車程",
      cardFerryLabel: "預估連渡輪",
      cardTotalLabel: "車程＋輪候",
      copyBtn: "複製",
      copyTitle: "複製電話號碼",
      focusMapBtn: "📍 地圖查看",
      toastGpsUnsupported: "此瀏覽器不支援 GPS 定位功能，請改用地區選擇。",
      toastGpsOk: "已成功透過 GPS 定位並估算距離與車程",
      toastGpsFail: "無法取得定位，請改選「我喺邊區？」下拉選單。",
      toastGpsDenied: "定位權限未開啟，請改用地區快速選擇。",
      toastCopied: (hosp, tel) => `已複製 ${hosp} 電話：${tel}`,
      toastTel: (tel) => `電話：${tel}`,
      supportTop: "支持",
      supportPill: "☕ 零廣告 · 免費維護",
      supportTitle: "覺得呢個雷達幫到你？歡迎自願支持維護成本",
      supportDesc: "本工具完全免費、零廣告，只用匿名統計，唔收集個人資料。如深夜急症輪候時幫到你慳時間，歡迎自願支持維護成本。",
      supportCta: "自願支持維護成本（PayMe / FPS / 咖啡）",
      supportModalTitle: "☕ 自願支持零廣告運作",
      supportModalSub: (dev) => `由 ${dev} 個人維護 · 零廣告 · 只用匿名統計，唔收集個人資料`,
      supportModalNote: "純屬自願支持維護成本，無定價、無回報、唔涉及任何醫療服務或收費解鎖功能。無論有無支持，所有功能永遠免費無廣告。",
      shareCardLabel: "📤 轉發呢個就醫比較結果",
      shareWhatsappLabel: "WhatsApp 轉發",
      shareImageLabel: "🖼️ 分享靚圖卡",
      shareImageGenerating: "生成圖卡中...",
      shareCopyLabel: "複製結果",
      topShareImgLabel: "靚圖卡",
      toastShareImgSaved: "已下載靚圖卡！可直接傳送至 WhatsApp / IG",
      toastShareImgDone: "已開啟圖卡分享",
      toastShareImgFail: "暫時未能生成圖卡，請改用 WhatsApp 文字轉發。",
      alertTopLabel: "提醒",
      alertBtnSet: "提醒",
      alertBtnActive: (h) => `≤${h}h`,
      alertBtnTitle: "設定輪候降時提醒",
      alertModalTitle: "🔔 設定輪候降時提醒",
      alertModalSub: "輪候時間跌至目標以下即自動通知你，唔使不斷手動重整",
      alertHospLabel: "選擇醫院",
      alertThresholdLabel: "當次緊急／非緊急中位輪候跌至",
      alertSoundLabel: "跌穿時同時播放柔和提示音",
      saveAlertBtn: "🔔 啟用提醒",
      testAlertBtn: "測試通知",
      activeAlertsTitle: "現正監察中",
      activeAlertsEmpty: "暫未設定提醒。揀一間醫院同目標時間即可開始監察。",
      activeAlertsBarLabel: "正監察：",
      alertManageBtn: "管理",
      alertModalNote: "💡 零帳號私隱設計：保持分頁或主畫面 App 開啟，每 5 分鐘自動檢查並發出系統通知（不會將選擇傳送至伺服器）。",
      toastAlertSaved: (name, h) => `已設定提醒：${name} 跌至 ≤ ${h} 小時即通知`,
      toastAlertSavedNoPerm: (name, h) => `已設定頁內提醒（未開啟系統通知）：${name} ≤ ${h} 小時`,
      toastAlertRemoved: (name) => `已取消 ${name} 提醒`,
      toastAlertTestOk: "已發出測試通知及提示音",
      toastAlertTestDenied: "瀏覽器未開啟通知權限，仍會顯示頁內醒目提醒及提示音。",
      triggeredTitle: (name, wait) => `🎉 ${name} 輪候已跌至 ${wait}！`,
      triggeredSub: (h) => `已達到你設定嘅 ≤ ${h} 小時目標，可以考慮出發。`,
      triggeredNavBtn: "🗺️ 立即導航",
      triggeredDismissBtn: "關閉",
      alertThrOpt: (h) => `≤ ${h} 小時`,
      alertStatusTriggered: "已達標",
      alertStatusWatching: "監察中",
      shareSummary: (minW, minH, maxW, maxH) =>
        `而家全港最短輪候 ${minW}（${minH}），最長 ${maxW}（${maxH}）`,
      shareSummaryRoad: (minW, minH, maxW, maxH) =>
        `而家全港陸路最短輪候 ${minW}（${minH}，不含長洲），最長 ${maxW}（${maxH}）`,
      shareTextFull: (summary, recLine, url) =>
        `${summary}${recLine ? `\n${recLine}` : ""}\n即時查看：${url}`,
      shareRecLine: (locName, hospName, totalText) =>
        `📍 由${locName}出發，計埋車程整體最快係${hospName}（預計共 ${totalText}）`,
      shareRecCardSummarySame: (locName, bestName, bestWait, bestP95, bestTotal, backupName, backupTotal) =>
        `由${locName}出發：最近兼最快係${bestName}（中位數 ${bestWait}，95% 內 ${bestP95}，連車程約 ${bestTotal}）${backupName ? `；次快備選：${backupName}（約 ${backupTotal}）` : ""}`,
      shareRecCardSummaryDiff: (locName, nearName, nearWait, nearTotal, fastName, fastWait, fastP95, fastTotal) =>
        `由${locName}出發：最近 ${nearName}（輪候 ${nearWait}，連車程約 ${nearTotal}）｜計埋車程最快 ${fastName}（輪候 ${fastWait}，95% 內 ${fastP95}，連車程約 ${fastTotal}）`,
      shareRecTextFull: (summary, updateTimeStr, url) =>
        `【急症室輪候參考】\n${summary}${updateTimeStr ? `\n醫管局數據時間：${updateTimeStr}` : ""}\n查看詳細地圖：${url}`,
      toastCopiedShare: "已複製即時輪候摘要及連結",
      contextualTipText: "☕ 覺得呢個建議幫你慳到時間？",
      contextualTipPayme: "自願支持維護成本（PayMe）↗",
      contextualTipModal: "自願支持維護成本",
      pwaTitle: "加入主畫面，急症一按即開",
      pwaDescAndroid: "將呢個雷達加到手機主畫面，下次無需再開瀏覽器搜尋。",
      pwaDescIos: "點按 Safari 底部「分享」圖示，再選「加入主畫面」即可一按即開。",
      pwaBtnInstall: "加入主畫面",
      pwaBtnGotIt: "知道了",
      topShareWa: "WhatsApp 分享",
      topShareCopy: "複製概況",
      pinTitleAdd: "釘選置頂",
      pinTitleRemove: "取消釘選",
      pinnedTag: "已釘選",
      pinnedToastAdd: (name) => `已釘選 ${name} 到列表最頂`,
      pinnedToastRemove: (name) => `已取消釘選 ${name}`,
      histDirUp: "↗ 上升中",
      histDirDown: "↘ 回落中",
      histDirFlat: "→ 平穩",
      histSparkLabel: "走勢",
      histViewBtn: "詳細",
      histModalTitle: (name) => `📈 ${name} · 輪候走勢`,
      histModalSub: (n) => `已紀錄過去 ${n} 小時真實數據（源自醫管局官方 Open Data）`,
      histModalNote: "數據每小時自動保存於公開資料分支；僅供非緊急參考，危殆病人優先。",
      histCollectingBar: (hrs, days, target) =>
        `<span>📈 已記錄過去 <strong>${hrs}</strong> 小時走勢（點擊各院查看曲線）</span><span class="hist-comp-pill is-collecting">滿 ${target} 日自動解鎖「比平時忙／靜」（已累積 ${days} 日）</span>`,
      histCityQuiet: (h) => `今日呢個鐘全港整體比平時靜約 ${h} 小時`,
      histCityBusy: (h) => `今日呢個鐘全港整體比平時忙約 ${h} 小時`,
      histCityNormal: "今日呢個鐘全港整體輪候與平時相若",
      histCitySub: (n, hr, isWe) =>
        `對照平時${isWe ? "週末／假期" : "平日"} ${String(hr).padStart(2, "0")}:00（${n} 間醫院）`,
      histQuieterBy: (h) => `比平時靜 ${h} 小時`,
      histBusierBy: (h) => `比平時忙 ${h} 小時`,
      histSameAsUsual: "與平時相若",
      swUpdatedToast: "已更新至最新版本，正在重新載入...",
      supportSetupHint: "🛠️ 尚未填入個人收款資料（預覽模式）：只需編輯 static/support-config.js 填入你嘅 PayMe、FPS 或 Buy Me a Coffee 連結／QR Code 圖片路徑，就會自動顯示正式收款方式！",
      supportPaymeTitle: "PayMe（香港用戶最方便）",
      supportPaymeDesc: "透過 PayMe PayLink 或掃描 QR Code 隨心打賞",
      supportPaymeBtn: "打開 PayMe",
      supportPaymeCopy: "複製 PayLink",
      supportPaymePlaceholder: "待於 support-config.js 填入 paymeUrl 或 paymeQrImage",
      toastCopiedPayme: "已複製 PayMe PayLink",
      supportFpsTitle: "轉數快 FPS（零手續費）",
      supportFpsDesc: "香港銀行 App 轉數快直接過數，免平台抽成",
      supportFpsIdLabel: "FPS 識別碼 / 帳號",
      supportFpsNameLabel: "收款人核對",
      supportFpsCopy: "複製 FPS 號碼",
      supportFpsPlaceholder: "待於 support-config.js 填入 fpsId 或 fpsQrImage",
      supportCoffeeTitle: "Buy Me a Coffee / Ko-fi",
      supportCoffeeDesc: "支援信用卡、Apple Pay 及 Google Pay（海外亦適用）",
      supportBmacBtn: "☕ Buy Me a Coffee",
      supportKofiBtn: "☕ Ko-fi",
      supportCoffeePlaceholder: "待於 support-config.js 填入 buyMeACoffeeUrl 或 kofiUrl",
      toastCopiedFps: (val) => `已複製轉數快 FPS：${val}`,
      footerHtml: `
        <div class="disclaimer-grid">
          <div class="disclaimer-block">
            <h3>🏥 急症室分流制度及輪候時間說明</h3>
            <ul>
              <li><strong>第 I 類（危殆）及第 II 類（危急）：</strong>優先獲得即時或 15 分鐘內診治。如系統顯示「正搶救／不適用」，代表該院急症室正處理多名搶救個案。</li>
              <li><strong>第 III 類（緊急）：</strong>顯示預計分鐘（中位數 P50 及大部份病人 P95 可就診時間）。</li>
              <li><strong>第 IV 類（次緊急）及第 V 類（非緊急）：</strong>以小時顯示（向上捨入至最接近 0.5 小時）。左方數字為<strong>一半輪候病人（中位數）</strong>預計就診時間，右方為<strong>大部份（95%）</strong>輪候病人預計時間。</li>
            </ul>
          </div>
          <div class="disclaimer-block">
            <h3>⚠️ 官方免責聲明及求診須知</h3>
            <p>以上急症室輪候時間統計數字由<strong>香港醫院管理局（HA）</strong>根據現有最新資訊及過去數小時數據估算，<strong>僅供參考</strong>，並非實際保證輪候時間。</p>
            <p>急症室會<strong>優先診治被分流為危殆及危急的病人</strong>，次緊急及非緊急類病人可能需要較長時間等候，敬請體諒。病況輕微的市民亦可考慮使用其他醫療服務（<a href="https://apps.pcdirectory.gov.hk/public/tc" target="_blank" rel="noopener noreferrer">基層醫療指南</a> 或 <a href="https://www.hkdoctors.org" target="_blank" rel="noopener noreferrer">香港醫生網</a>）。如遇緊急情況，請立即致電 <strong>999</strong>。</p>
            <p class="data-credit">數據來源：<a href="https://www.ha.org.hk/opendata/aed/aedwtdata2-tc.json" target="_blank" rel="noopener noreferrer">香港醫院管理局 Open Data API (aedwtdata2)</a> · 地圖底圖：香港地政總署 · 零廣告 · 只用匿名統計，唔收集個人資料</p>
          </div>
        </div>
      `,
    },
    en: {
      htmlLang: "en",
      pageTitle: "HK A&E Waiting Time Radar · Live Hong Kong Public Hospital Queue",
      brandTitle: "HK A&E Waiting Time Radar",
      brandSub: "Hospital Authority Open Data (Updates Every 15 Min) · Ad-Free",
      refreshTitle: "Auto-checks Hospital Authority Open Data every 5 minutes",
      refreshLabel: "Auto-refresh",
      refreshBtn: "Refresh",
      langSwitch: "繁中",
      darkLabel: "Dark",
      lightLabel: "Light",
      sourceLive: "HA Updates Every 15 Min",
      sourceStale: "Cached Fallback",
      officialTimePrefix: "HA Official Data Time: ",
      syncedAt: (t) => `(Checked ${t})`,
      ageJustNow: "just updated",
      ageMinsAgo: (m) => `~${m} min ago`,
      ageHrsAgo: (h) => `~${h} hr ago`,
      staleFallback: "Showing cached data while HA API is temporarily unreachable.",
      kpiFastest: "Shortest Wait (17 Road-Accessible)",
      kpiFastestAll: "Shortest Wait (All 18 A&Es)",
      ferryOnlyTag: "⛴️ Ferry Only",
      kpiSlowest: "Longest Wait (T4/T5 Median)",
      kpiDist: "18 A&E Live Status Distribution",
      kpiResus: "Active Resuscitation / T1–T2 Alerts",
      resusCount: (n) => `${n} Active`,
      resusSub: (t1, t2, unique) =>
        `Critical: ${t1} · Emergency: ${t2}${t1 + t2 > unique ? " (some overlap)" : ""}`,
      colorGreen: "Green",
      colorYellow: "Yellow",
      colorOrange: "Orange",
      colorRed: "Red",
      locationTitle: "📍 Where am I?",
      locationDesc: "Choose your district, search an HK address/estate, or use GPS to compare Nearest vs. Fastest Overall (Travel + Wait).",
      addressPlaceholder: "Or enter HK address, estate, or building (e.g. Taikoo Shing, Langham Place)",
      addressSearchBtn: "Find",
      addressSearching: "Searching...",
      addressNotFound: "No matching HK address found. Try an estate, building, or street name.",
      addressError: "Address lookup is temporarily unavailable. Please select a district instead.",
      addressFooterNote: "Powered by HKSAR Address Lookup Service (coordinates stay on-device)",
      locStatusAddress: (name) =>
        `<span>🏠 Address: <strong>${name}</strong> (exact coordinate estimate)</span>`,
      toastAddressSet: (name) => `Location set to: ${name}`,
      selectDistrictPlaceholder: "— Select your HK district —",
      regionGroupHk: "Hong Kong Island",
      regionGroupKln: "Kowloon",
      regionGroupNt: "New Territories & Islands",
      gpsBtn: "📡 Use GPS",
      gpsLocating: "📡 Locating...",
      clearLoc: "Clear",
      quickLabel: "Quick pick:",
      recPlaceholderHtml:
        "👆 Pick a district above or tap <strong>Use GPS</strong> to compare the <strong>Nearest Hospital</strong> vs. <strong>Fastest Overall</strong>!",
      locStatusGps: (lat, lng) =>
        `<span>📡 Using <strong>GPS Location</strong> (${lat}, ${lng}) to estimate distance & travel time</span>`,
      locStatusDistrict: (name) => `<span>📍 Selected District: <strong>${name}</strong></span>`,
      badgeNearest: "📍 Nearest Hospital",
      badgeFastest: "⚡ Fastest Overall",
      badgeBothFastestNearest: "📍 Nearest · ⚡ Fastest Overall",
      badgeRunnerUp: "🥈 Next Fastest Backup",
      sameHospitalNearest: "Also the fastest overall choice right now",
      distOnlyApprox: (km) => `Only ~${km} km straight-line away`,
      sameHospitalFastest: "Your nearest hospital is already the fastest overall ✓",
      fasterBy: (dur) => `Est. ~${dur} faster by median wait (varies with triage & traffic)`,
      similarToNearest: "Similar total time to nearest hospital (varies with triage & traffic)",
      slowerBy: (dur) => `Est. ~${dur} slower by median wait (backup option)`,
      sameAsFastestBackup: "Similar total time to fastest option (backup)",
      recP95Short: (v) => `95%: ≤ ${v}`,
      metricDist: "Distance",
      metricTravel: "Est. Travel",
      metricWait: "A&E Wait",
      metricTotal: "Est. Total",
      approxKm: (km) => `~${km} km`,
      approxDur: (dur) => `~${dur}`,
      splitTravelLegend: (mins) => `🟦 Travel ~${mins} min`,
      splitWaitLegend: (wait) => `⏱️ A&E Wait ${wait}`,
      navBtnShort: "🗺️ Google Maps",
      travelDisclaimerHtml:
        "💡 Travel time is estimated from straight-line distance with HK road & cross-harbour tunnel buffers (live traffic excluded). For life-threatening emergencies, call <strong>999</strong> or go to the nearest A&E immediately.",
      tabAll: "All",
      tabHk: "HK Island",
      tabKln: "Kowloon",
      tabNt: "NT & Islands",
      searchPlaceholder: "Search hospital, district, or cluster...",
      sortWait: "Sort: Shortest Wait",
      sortTotalEnabled: "Sort: Fastest Total (Travel + Wait)",
      sortTotalDisabled: "Sort: Fastest Total (Select location first)",
      sortDistEnabled: "Sort: Nearest Distance",
      sortDistDisabled: "Sort: Nearest Distance (Select location first)",
      statusFilterLabel: "Status Legend / Filter:",
      legendAll: "Show All",
      legendGreen: "Green · Fast (≤ 1 hr)",
      legendYellow: "Yellow · Moderate (1.5–2 hrs)",
      legendOrange: "Orange · Busy (2.5–3 hrs)",
      legendRed: "Red · Crowded (> 3 hrs)",
      mapTitle: "🗺️ Hong Kong Live A&E Radar Map",
      mapDesc: "Pins compact automatically when zoomed out to prevent overlap. Zoom in or hover for full names.",
      mapFitAll: "All HK",
      mapFitNear: "Focus Nearby",
      mapCollapse: "Hide Map",
      mapExpand: "Show Map",
      mapTileWarning: "Basemap tiles could not be loaded right now. Hospital pins and waiting times remain interactive.",
      errorTitle: "⚠️ Unable to load live Hospital Authority data",
      errorMsg: (err) => `Failed to fetch HA Open Data API (${err}). Please check your connection and retry.`,
      retryBtn: "Retry",
      resultsCount: (shown, total) => `Showing ${shown} of ${total} Public Hospital A&E Departments`,
      resultsHint: "Sorted by Triage IV & V median wait; ferry-only St John Hospital (Cheung Chau) is placed at the bottom unless selected or pinned",
      emptyText: "No A&E departments match your current filter. Try clearing your search or region filter.",
      resetFilters: "Reset All Filters",
      alertT1Multi: "🚨 Managing Multiple Critical Resuscitation Cases",
      alertT1: "🔴 Managing Triage I (Critical) Case",
      alertT2Multi: "🚨 Managing Multiple Emergency Resuscitation Cases",
      alertT2: "🟠 Managing Triage II (Emergency) Case",
      waitT45Label: "Semi-urgent & Non-urgent (Triage IV & V)",
      waitMedianSub: "Median (50% seen)",
      waitP95Label: "Majority (95% seen)",
      waitP95Val: (v) => `≤ ${v}`,
      triageT1: "T1 Critical",
      triageT2: "T2 Emergency",
      triageT3: "T3 Urgent",
      triageT3Most: (v) => `95%: ${v}`,
      cardDistLabel: "Distance",
      cardTravelLabel: "Est. Travel",
      cardFerryLabel: "Incl. Ferry",
      cardTotalLabel: "Travel + Wait",
      copyBtn: "Copy",
      copyTitle: "Copy phone number",
      focusMapBtn: "📍 On Map",
      toastGpsUnsupported: "Geolocation is not supported in this browser. Please select a district instead.",
      toastGpsOk: "GPS location updated. Distance and travel times recalculated.",
      toastGpsFail: "Could not get GPS location. Please choose a district from the list.",
      toastGpsDenied: "Location permission denied. Please use the district selector.",
      toastCopied: (hosp, tel) => `Copied ${hosp} tel: ${tel}`,
      toastTel: (tel) => `Tel: ${tel}`,
      supportTop: "Tip",
      supportPill: "☕ Ad-Free · Free Forever",
      supportTitle: "Found this radar helpful? Voluntarily support maintenance",
      supportDesc: "100% free with zero ads — anonymous stats only, no personal data collected. If this saved you time during a late-night visit, voluntary tips help cover maintenance costs.",
      supportCta: "Support Maintenance (PayMe / FPS / Coffee)",
      supportModalTitle: "☕ Support This Ad-Free Radar",
      supportModalSub: (dev) => `Independently maintained by ${dev} · Ad-free · Anonymous stats only, no personal data`,
      supportModalNote: "100% voluntary contribution toward maintenance costs. No pricing, no perks, no locked features, and no medical services sold — every feature stays free & ad-free.",
      shareCardLabel: "📤 Share This Comparison",
      shareWhatsappLabel: "Share on WhatsApp",
      shareImageLabel: "🖼️ Share Image Card",
      shareImageGenerating: "Creating image...",
      shareCopyLabel: "Copy Result",
      topShareImgLabel: "Image",
      toastShareImgSaved: "Saved share card PNG! Ready for WhatsApp / IG",
      toastShareImgDone: "Opened image share sheet",
      toastShareImgFail: "Could not create image card. Please use WhatsApp text share.",
      alertTopLabel: "Alerts",
      alertBtnSet: "Alert",
      alertBtnActive: (h) => `≤${h}h`,
      alertBtnTitle: "Set wait-time drop alert",
      alertModalTitle: "🔔 Wait-Time Drop Alert",
      alertModalSub: "Get notified automatically when waiting times drop to your target — no more manual refreshing.",
      alertHospLabel: "Select Hospital",
      alertThresholdLabel: "Notify when Triage IV/V median drops to",
      alertSoundLabel: "Play a gentle chime when triggered",
      saveAlertBtn: "🔔 Enable Alert",
      testAlertBtn: "Test Alert",
      activeAlertsTitle: "Active Alerts",
      activeAlertsEmpty: "No alerts set yet. Pick a hospital and target threshold above.",
      activeAlertsBarLabel: "Watching:",
      alertManageBtn: "Manage",
      alertModalNote: "💡 Zero-account privacy: Keep this tab or Home Screen app open to auto-check every 5 min. Alert choices stay on your device.",
      toastAlertSaved: (name, h) => `Alert set: notify when ${name} drops to ≤ ${h} hr`,
      toastAlertSavedNoPerm: (name, h) => `In-page alert set (OS notifications off): ${name} ≤ ${h} hr`,
      toastAlertRemoved: (name) => `Removed alert for ${name}`,
      toastAlertTestOk: "Test notification & chime sent",
      toastAlertTestDenied: "Browser notifications blocked — in-page banner & chime still work.",
      triggeredTitle: (name, wait) => `🎉 ${name} dropped to ${wait}!`,
      triggeredSub: (h) => `Reached your ≤ ${h} hr target.`,
      triggeredNavBtn: "🗺️ Navigate",
      triggeredDismissBtn: "Dismiss",
      alertThrOpt: (h) => `≤ ${h} hr`,
      alertStatusTriggered: "Reached",
      alertStatusWatching: "Watching",
      shareSummary: (minW, minH, maxW, maxH) =>
        `HK A&E now: shortest ${minW} (${minH}), longest ${maxW} (${maxH})`,
      shareSummaryRoad: (minW, minH, maxW, maxH) =>
        `HK A&E now (road-accessible): shortest ${minW} (${minH}), longest ${maxW} (${maxH})`,
      shareTextFull: (summary, recLine, url) =>
        `${summary}${recLine ? `\n${recLine}` : ""}\nLive radar: ${url}`,
      shareRecLine: (locName, hospName, totalText) =>
        `📍 From ${locName}, fastest overall is ${hospName} (~${totalText} total)`,
      shareRecCardSummarySame: (locName, bestName, bestWait, bestP95, bestTotal, backupName, backupTotal) =>
        `From ${locName}: Nearest & fastest is ${bestName} (median ${bestWait}, 95% ≤ ${bestP95}, ~${bestTotal} total)${backupName ? `; backup: ${backupName} (~${backupTotal})` : ""}`,
      shareRecCardSummaryDiff: (locName, nearName, nearWait, nearTotal, fastName, fastWait, fastP95, fastTotal) =>
        `From ${locName}: Nearest ${nearName} (${nearWait} wait, ~${nearTotal} total) | Fastest overall ${fastName} (${fastWait} wait, 95% ≤ ${fastP95}, ~${fastTotal} total)`,
      shareRecTextFull: (summary, updateTimeStr, url) =>
        `[HK A&E Waiting Time Ref.]\n${summary}${updateTimeStr ? `\nHA Data Time: ${updateTimeStr}` : ""}\nMap & details: ${url}`,
      toastCopiedShare: "Copied live wait summary & link",
      contextualTipText: "☕ Did this comparison save you time?",
      contextualTipPayme: "Voluntarily support maintenance (PayMe) ↗",
      contextualTipModal: "Voluntarily support maintenance",
      pwaTitle: "Add to Home Screen for quick access",
      pwaDescAndroid: "Install this radar on your phone so it opens in one tap next time.",
      pwaDescIos: "Tap Safari's Share icon, then choose \"Add to Home Screen\" for one-tap access.",
      pwaBtnInstall: "Add to Home Screen",
      pwaBtnGotIt: "Got it",
      topShareWa: "Share",
      topShareCopy: "Copy Summary",
      pinTitleAdd: "Pin to top",
      pinTitleRemove: "Unpin",
      pinnedTag: "Pinned",
      pinnedToastAdd: (name) => `Pinned ${name} to the top`,
      pinnedToastRemove: (name) => `Unpinned ${name}`,
      histDirUp: "↗ Rising",
      histDirDown: "↘ Easing",
      histDirFlat: "→ Steady",
      histSparkLabel: "Trend",
      histViewBtn: "Chart",
      histModalTitle: (name) => `📈 ${name} · Wait Trend`,
      histModalSub: (n) => `${n} hourly snapshots recorded (Hospital Authority Open Data)`,
      histModalNote: "Snapshots are archived hourly in a public data branch. Reference only; critical cases take priority.",
      histCollectingBar: (hrs, days, target) =>
        `<span>📈 <strong>${hrs}</strong> hrs of trend data recorded (tap any card to view)</span><span class="hist-comp-pill is-collecting">Unlocks 'vs usual' at ${target}d (${days}d collected)</span>`,
      histCityQuiet: (h) => `Citywide A&E is ~${h} hr quieter than usual right now`,
      histCityBusy: (h) => `Citywide A&E is ~${h} hr busier than usual right now`,
      histCityNormal: "Citywide A&E waits are close to usual right now",
      histCitySub: (n, hr, isWe) =>
        `vs usual ${isWe ? "weekend/holiday" : "weekday"} ${String(hr).padStart(2, "0")}:00 (${n} hospitals)`,
      histQuieterBy: (h) => `${h}h quieter than usual`,
      histBusierBy: (h) => `${h}h busier than usual`,
      histSameAsUsual: "Close to usual",
      swUpdatedToast: "New version available — reloading...",
      supportSetupHint: "🛠️ Setup preview mode: Edit static/support-config.js with your PayMe link/QR, FPS ID/QR, or Buy Me a Coffee URL to go live!",
      supportPaymeTitle: "PayMe (HSBC Hong Kong)",
      supportPaymeDesc: "Send a quick voluntary tip via PayLink or QR code",
      supportPaymeBtn: "Open PayMe",
      supportPaymeCopy: "Copy PayLink",
      supportPaymePlaceholder: "Set paymeUrl or paymeQrImage in support-config.js",
      toastCopiedPayme: "Copied PayMe PayLink",
      supportFpsTitle: "FPS (Faster Payment System)",
      supportFpsDesc: "Direct HK bank transfer with zero platform fees",
      supportFpsIdLabel: "FPS ID / Account",
      supportFpsNameLabel: "Recipient Name",
      supportFpsCopy: "Copy FPS ID",
      supportFpsPlaceholder: "Set fpsId or fpsQrImage in support-config.js",
      supportCoffeeTitle: "Buy Me a Coffee / Ko-fi",
      supportCoffeeDesc: "Supports Card, Apple Pay & Google Pay worldwide",
      supportBmacBtn: "☕ Buy Me a Coffee",
      supportKofiBtn: "☕ Ko-fi",
      supportCoffeePlaceholder: "Set buyMeACoffeeUrl or kofiUrl in support-config.js",
      toastCopiedFps: (val) => `Copied FPS ID: ${val}`,
      footerHtml: `
        <div class="disclaimer-grid">
          <div class="disclaimer-block">
            <h3>🏥 A&amp;E Triage System &amp; Waiting Time Guide</h3>
            <ul>
              <li><strong>Category I (Critical) &amp; Category II (Emergency):</strong> Prioritized for immediate consultation or within 15 minutes. Active resuscitation badges indicate ongoing life-saving cases.</li>
              <li><strong>Category III (Urgent):</strong> Estimated waiting time in minutes (median 50% and majority 95% of waiting patients).</li>
              <li><strong>Category IV (Semi-urgent) &amp; Category V (Non-urgent):</strong> Estimated in hours (rounded up to the nearest 0.5 hr), showing both <strong>median (50%)</strong> and <strong>majority (95%)</strong> wait times.</li>
            </ul>
          </div>
          <div class="disclaimer-block">
            <h3>⚠️ Official Disclaimer &amp; Medical Advisory</h3>
            <p>A&amp;E waiting times are provided by the <strong>Hong Kong Hospital Authority (HA)</strong> based on recent hours and latest information. Figures are for <strong>reference only</strong> and are not guaranteed waiting times.</p>
            <p>A&amp;E departments <strong>prioritize critical and emergency patients</strong>. Patients with mild conditions may consider primary care clinics (<a href="https://apps.pcdirectory.gov.hk/public/en" target="_blank" rel="noopener noreferrer">Primary Care Directory</a> or <a href="https://www.hkdoctors.org" target="_blank" rel="noopener noreferrer">HK Doctors</a>). For emergencies, call <strong>999</strong> immediately.</p>
            <p class="data-credit">Data Source: <a href="https://www.ha.org.hk/opendata/aed/aedwtdata2-en.json" target="_blank" rel="noopener noreferrer">Hospital Authority Open Data API (aedwtdata2)</a> · Basemap: Lands Department, HKSAR · Zero Ads · Anonymous stats only, no personal data</p>
          </div>
        </div>
      `,
    },
  };

  const state = {
    hospitals: [],
    updateTime: "",
    updateTimeEn: "",
    fetchedAtHkt: "",
    stale: false,
    warning: "",
    loading: true,
    error: "",
    lang: loadSavedLang(),
    region: localStorage.getItem(STORAGE_KEYS.REGION) || "all",
    status: "all",
    search: "",
    sortBy: "wait",
    userLocation: loadSavedLocation(),
    pinnedCodes: loadPinnedCodes(),
    nearestCode: null,
    fastestCode: null,
    mapCollapsed: false,
    hasAutoFittedInitial: false,
    countdown: AUTO_REFRESH_SECONDS,
    theme: loadSavedTheme(),
    latestShareText: "",
    latestShareCardData: null,
    topShareText: "",
    topShareCardData: null,
    openSupportOnLoad: false,
    forcePwaPrompt: false,
    activeHistoryCode: null,
    selectedAlertThreshold: 90,
    triggeredAlertQueue: [],
  };

  const el = {
    brandTitle: document.getElementById("brandTitle"),
    brandSub: document.getElementById("brandSub"),
    refreshPill: document.getElementById("refreshPill"),
    refreshLabel: document.getElementById("refreshLabel"),
    refreshBtnLabel: document.getElementById("refreshBtnLabel"),
    liveDot: document.getElementById("liveDot"),
    countdownText: document.getElementById("countdownText"),
    refreshBtn: document.getElementById("refreshBtn"),
    alertTopBtn: document.getElementById("alertTopBtn"),
    alertTopLabel: document.getElementById("alertTopLabel"),
    alertTopCount: document.getElementById("alertTopCount"),
    supportTopBtn: document.getElementById("supportTopBtn"),
    supportTopLabel: document.getElementById("supportTopLabel"),
    langToggle: document.getElementById("langToggle"),
    langLabel: document.getElementById("langLabel"),
    themeToggle: document.getElementById("themeToggle"),
    themeIcon: document.getElementById("themeIcon"),
    themeLabel: document.getElementById("themeLabel"),
    sourceBadge: document.getElementById("sourceBadge"),
    officialTimePrefix: document.getElementById("officialTimePrefix"),
    officialUpdateTime: document.getElementById("officialUpdateTime"),
    localFetchTime: document.getElementById("localFetchTime"),
    topShareActions: document.getElementById("topShareActions"),
    topShareWhatsapp: document.getElementById("topShareWhatsapp"),
    topShareWaLabel: document.getElementById("topShareWaLabel"),
    topShareImageBtn: document.getElementById("topShareImageBtn"),
    topShareImgLabel: document.getElementById("topShareImgLabel"),
    topShareCopy: document.getElementById("topShareCopy"),
    topShareCopyLabel: document.getElementById("topShareCopyLabel"),
    historyStatusBar: document.getElementById("historyStatusBar"),
    triggeredAlertBanner: document.getElementById("triggeredAlertBanner"),
    activeAlertsBar: document.getElementById("activeAlertsBar"),
    staleBanner: document.getElementById("staleBanner"),

    kpiFastestLabel: document.getElementById("kpiFastestLabel"),
    kpiSlowestLabel: document.getElementById("kpiSlowestLabel"),
    kpiDistLabel: document.getElementById("kpiDistLabel"),
    kpiResusLabel: document.getElementById("kpiResusLabel"),
    kpiFastestWait: document.getElementById("kpiFastestWait"),
    kpiFastestHosp: document.getElementById("kpiFastestHosp"),
    kpiSlowestWait: document.getElementById("kpiSlowestWait"),
    kpiSlowestHosp: document.getElementById("kpiSlowestHosp"),
    distCounts: document.getElementById("distCounts"),
    distBar: document.getElementById("distBar"),
    kpiResusCount: document.getElementById("kpiResusCount"),
    kpiResusSub: document.getElementById("kpiResusSub"),

    locationTitle: document.getElementById("locationTitle"),
    locationDesc: document.getElementById("locationDesc"),
    districtSelect: document.getElementById("districtSelect"),
    addressSearchWrap: document.getElementById("addressSearchWrap"),
    addressInput: document.getElementById("addressInput"),
    addressSearchBtn: document.getElementById("addressSearchBtn"),
    addressSuggestions: document.getElementById("addressSuggestions"),
    quickDistricts: document.getElementById("quickDistricts"),
    gpsBtn: document.getElementById("gpsBtn"),
    clearLocBtn: document.getElementById("clearLocBtn"),
    locationStatus: document.getElementById("locationStatus"),
    recPlaceholder: document.getElementById("recPlaceholder"),
    recPlaceholderText: document.getElementById("recPlaceholderText"),
    comparisonGrid: document.getElementById("comparisonGrid"),
    recNearestCard: document.getElementById("recNearestCard"),
    recFastestCard: document.getElementById("recFastestCard"),
    postRecStrip: document.getElementById("postRecStrip"),
    shareCardLabel: document.getElementById("shareCardLabel"),
    shareSummaryText: document.getElementById("shareSummaryText"),
    shareWhatsappBtn: document.getElementById("shareWhatsappBtn"),
    shareWhatsappLabel: document.getElementById("shareWhatsappLabel"),
    shareImageBtn: document.getElementById("shareImageBtn"),
    shareImageLabel: document.getElementById("shareImageLabel"),
    shareCopyBtn: document.getElementById("shareCopyBtn"),
    shareCopyLabel: document.getElementById("shareCopyLabel"),
    contextualTipBar: document.getElementById("contextualTipBar"),
    contextualTipText: document.getElementById("contextualTipText"),
    contextualTipLink: document.getElementById("contextualTipLink"),
    travelDisclaimer: document.getElementById("travelDisclaimer"),

    regionTabs: document.querySelectorAll(".tab-btn"),
    tabAllLabel: document.getElementById("tabAllLabel"),
    tabHkLabel: document.getElementById("tabHkLabel"),
    tabKlnLabel: document.getElementById("tabKlnLabel"),
    tabNtLabel: document.getElementById("tabNtLabel"),
    statusPills: document.querySelectorAll(".legend-pill"),
    statusFilterLabel: document.getElementById("statusFilterLabel"),
    legendAll: document.getElementById("legendAll"),
    legendGreen: document.getElementById("legendGreen"),
    legendYellow: document.getElementById("legendYellow"),
    legendOrange: document.getElementById("legendOrange"),
    legendRed: document.getElementById("legendRed"),
    searchInput: document.getElementById("searchInput"),
    sortSelect: document.getElementById("sortSelect"),
    sortOptionWait: document.getElementById("sortOptionWait"),
    sortOptionTotal: document.getElementById("sortOptionTotal"),
    sortOptionDistance: document.getElementById("sortOptionDistance"),

    countAll: document.getElementById("countAll"),
    countHk: document.getElementById("countHk"),
    countKln: document.getElementById("countKln"),
    countNt: document.getElementById("countNt"),

    mapSection: document.getElementById("mapSection"),
    mapTitle: document.getElementById("mapTitle"),
    mapDesc: document.getElementById("mapDesc"),
    mapBody: document.getElementById("mapBody"),
    mapWarning: document.getElementById("mapWarning"),
    mapFitAllBtn: document.getElementById("mapFitAllBtn"),
    mapFitNearBtn: document.getElementById("mapFitNearBtn"),
    mapToggleBtn: document.getElementById("mapToggleBtn"),

    errorBox: document.getElementById("errorBox"),
    errorTitle: document.getElementById("errorTitle"),
    errorMessage: document.getElementById("errorMessage"),
    retryBtn: document.getElementById("retryBtn"),
    resultsCountText: document.getElementById("resultsCountText"),
    resultsHint: document.getElementById("resultsHint"),
    hospitalGrid: document.getElementById("hospitalGrid"),
    emptyState: document.getElementById("emptyState"),
    emptyText: document.getElementById("emptyText"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    supportSection: document.getElementById("supportSection"),
    supportPill: document.getElementById("supportPill"),
    supportTitle: document.getElementById("supportTitle"),
    supportDesc: document.getElementById("supportDesc"),
    openSupportBtn: document.getElementById("openSupportBtn"),
    openSupportLabel: document.getElementById("openSupportLabel"),
    supportModal: document.getElementById("supportModal"),
    supportModalTitle: document.getElementById("supportModalTitle"),
    supportModalSub: document.getElementById("supportModalSub"),
    supportModalBody: document.getElementById("supportModalBody"),
    supportModalNote: document.getElementById("supportModalNote"),
    closeSupportModal: document.getElementById("closeSupportModal"),
    historyModal: document.getElementById("historyModal"),
    historyModalTitle: document.getElementById("historyModalTitle"),
    historyModalSub: document.getElementById("historyModalSub"),
    historyModalBody: document.getElementById("historyModalBody"),
    historyModalNote: document.getElementById("historyModalNote"),
    closeHistoryModal: document.getElementById("closeHistoryModal"),
    alertModal: document.getElementById("alertModal"),
    alertModalTitle: document.getElementById("alertModalTitle"),
    alertModalSub: document.getElementById("alertModalSub"),
    closeAlertModal: document.getElementById("closeAlertModal"),
    alertHospLabel: document.getElementById("alertHospLabel"),
    alertHospSelect: document.getElementById("alertHospSelect"),
    alertThresholdLabel: document.getElementById("alertThresholdLabel"),
    thresholdPills: document.getElementById("thresholdPills"),
    alertSoundChk: document.getElementById("alertSoundChk"),
    alertSoundLabel: document.getElementById("alertSoundLabel"),
    saveAlertBtn: document.getElementById("saveAlertBtn"),
    testAlertBtn: document.getElementById("testAlertBtn"),
    activeAlertsTitle: document.getElementById("activeAlertsTitle"),
    activeAlertsList: document.getElementById("activeAlertsList"),
    alertModalNote: document.getElementById("alertModalNote"),
    disclaimerFooter: document.getElementById("disclaimerFooter"),
    pwaInstallBanner: document.getElementById("pwaInstallBanner"),
    pwaInstallTitle: document.getElementById("pwaInstallTitle"),
    pwaInstallDesc: document.getElementById("pwaInstallDesc"),
    pwaInstallBtn: document.getElementById("pwaInstallBtn"),
    pwaDismissBtn: document.getElementById("pwaDismissBtn"),
    toast: document.getElementById("toast"),
  };

  let timerHandle = null;
  let toastTimeout = null;
  let addrDebounceTimer = null;
  let addrAbortController = null;
  let lastAddressResults = [];
  let deferredInstallPrompt = null;
  let isIosDevice = false;

  function getCanonicalUrl() {
    const cfg = window.HKRadarSiteConfig || {};
    return (cfg.canonicalUrl || DEFAULT_CANONICAL_URL).trim();
  }

  function initAnalytics() {
    if (!Array.isArray(window.__HKRadarTrackedEvents)) {
      window.__HKRadarTrackedEvents = [];
    }
    const cfg = window.HKRadarSiteConfig || {};
    const code = (cfg.goatcounterCode || "").trim();
    if (!code) return;
    const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
    if (isLocal && !cfg.trackLocalhost) return;
    if (document.querySelector("script[data-goatcounter]")) return;

    const script = document.createElement("script");
    script.async = true;
    script.src = "https://gc.zgo.at/count.js";
    script.setAttribute("data-goatcounter", `https://${code}.goatcounter.com/count`);
    document.head.appendChild(script);
  }

  function trackEvent(eventPath, title) {
    try {
      if (!Array.isArray(window.__HKRadarTrackedEvents)) {
        window.__HKRadarTrackedEvents = [];
      }
      window.__HKRadarTrackedEvents.push({
        path: eventPath,
        title: title || eventPath,
        ts: Date.now(),
      });
      if (window.__HKRadarTrackedEvents.length > 50) {
        window.__HKRadarTrackedEvents.shift();
      }
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: eventPath,
          title: title || eventPath,
          event: true,
        });
      }
    } catch (_e) {
      // Analytics failures must never disrupt the app
    }
  }

  function t() {
    return I18N[state.lang] || I18N.zh;
  }

  function loadSavedLang() {
    const saved = localStorage.getItem(STORAGE_KEYS.LANG);
    if (saved === "en" || saved === "zh") return saved;
    return "zh";
  }

  function loadSavedTheme() {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    if (saved === "dark" || saved === "light") return saved;
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
    return "light";
  }

  function loadPinnedCodes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PINNED);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((c) => typeof c === "string") : [];
    } catch (_e) {
      return [];
    }
  }

  function savePinnedCodes(codes) {
    try {
      localStorage.setItem(STORAGE_KEYS.PINNED, JSON.stringify(codes));
    } catch (_e) {
      // ignore storage errors
    }
  }

  function syncUrlParams() {
    try {
      const url = new URL(window.location.href);
      if (state.userLocation && state.userLocation.type === "district" && state.userLocation.id) {
        url.searchParams.set("district", state.userLocation.id);
      } else {
        url.searchParams.delete("district");
      }
      if (state.lang === "en") {
        url.searchParams.set("lang", "en");
      } else {
        url.searchParams.delete("lang");
      }
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (_e) {
      // ignore history errors
    }
  }

  function loadSavedLocation() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LOCATION);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.lat === "number" && typeof parsed.lng === "number") {
        if (parsed.type === "district" && parsed.id && DISTRICT_BY_ID[parsed.id]) {
          const d = DISTRICT_BY_ID[parsed.id];
          parsed.name = d.name;
          parsed.nameEn = d.nameEn;
        }
        return parsed;
      }
    } catch (_e) {
      // ignore corrupted storage
    }
    return null;
  }

  function saveLocation(loc) {
    if (!loc) {
      localStorage.removeItem(STORAGE_KEYS.LOCATION);
    } else {
      localStorage.setItem(STORAGE_KEYS.LOCATION, JSON.stringify(loc));
    }
  }

  function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
    const themeMeta = document.getElementById("themeColorMeta");
    if (themeMeta) {
      themeMeta.setAttribute("content", theme === "dark" ? "#111827" : "#ffffff");
    }
    const dict = t();
    if (theme === "dark") {
      el.themeIcon.textContent = "☀️";
      el.themeLabel.textContent = dict.lightLabel;
    } else {
      el.themeIcon.textContent = "🌙";
      el.themeLabel.textContent = dict.darkLabel;
    }
  }

  function buildDistrictDropdown() {
    const dict = t();
    const isEn = state.lang === "en";
    const groups = [
      { key: "hk", label: dict.regionGroupHk },
      { key: "kln", label: dict.regionGroupKln },
      { key: "nt", label: dict.regionGroupNt },
    ];

    const optionsHtml = [
      `<option value="">${escapeHtml(dict.selectDistrictPlaceholder)}</option>`,
      ...groups.map((g) => {
        const items = DISTRICTS.filter((d) => d.region === g.key)
          .map(
            (d) =>
              `<option value="${escapeHtml(d.id)}">${escapeHtml(isEn ? d.nameEn : d.name)}</option>`
          )
          .join("");
        return `<optgroup label="${escapeHtml(g.label)}">${items}</optgroup>`;
      }),
    ].join("");

    el.districtSelect.innerHTML = optionsHtml;
    el.districtSelect.value =
      state.userLocation && state.userLocation.type === "district" ? state.userLocation.id : "";
  }

  function buildQuickDistrictChips() {
    const dict = t();
    const isEn = state.lang === "en";
    const chipsHtml = QUICK_DISTRICT_IDS.map((id) => {
      const d = DISTRICT_BY_ID[id];
      if (!d) return "";
      const active =
        state.userLocation && state.userLocation.type === "district" && state.userLocation.id === id;
      return `<button type="button" class="chip-btn ${active ? "active" : ""}" data-district="${escapeHtml(
        id
      )}">${escapeHtml(isEn ? d.shortNameEn : d.shortName)}</button>`;
    }).join("");

    el.quickDistricts.innerHTML = `<span class="quick-label">${escapeHtml(
      dict.quickLabel
    )}</span>${chipsHtml}`;
  }

  function applyStaticLanguage() {
    const dict = t();
    document.documentElement.lang = dict.htmlLang;
    document.title = dict.pageTitle;

    el.brandTitle.textContent = dict.brandTitle;
    el.brandSub.textContent = dict.brandSub;
    el.refreshPill.title = dict.refreshTitle;
    el.refreshLabel.textContent = dict.refreshLabel;
    el.refreshBtnLabel.textContent = dict.refreshBtn;
    el.langLabel.textContent = dict.langSwitch;
    el.themeLabel.textContent = state.theme === "dark" ? dict.lightLabel : dict.darkLabel;

    el.officialTimePrefix.textContent = dict.officialTimePrefix;
    el.kpiFastestLabel.textContent = dict.kpiFastest;
    el.kpiSlowestLabel.textContent = dict.kpiSlowest;
    el.kpiDistLabel.textContent = dict.kpiDist;
    el.kpiResusLabel.textContent = dict.kpiResus;

    el.locationTitle.textContent = dict.locationTitle;
    el.locationDesc.textContent = dict.locationDesc;
    if (el.addressInput) el.addressInput.placeholder = dict.addressPlaceholder;
    if (el.addressSearchBtn) el.addressSearchBtn.textContent = dict.addressSearchBtn;
    el.gpsBtn.innerHTML = `<span>${escapeHtml(dict.gpsBtn)}</span>`;
    el.clearLocBtn.textContent = dict.clearLoc;
    el.recPlaceholderText.innerHTML = dict.recPlaceholderHtml;
    el.travelDisclaimer.innerHTML = dict.travelDisclaimerHtml;
    el.shareCardLabel.textContent = dict.shareCardLabel;
    el.shareWhatsappLabel.textContent = dict.shareWhatsappLabel;
    if (el.shareImageLabel) el.shareImageLabel.textContent = dict.shareImageLabel;
    el.shareCopyLabel.textContent = dict.shareCopyLabel;
    el.topShareWaLabel.textContent = dict.topShareWa;
    if (el.topShareImgLabel) el.topShareImgLabel.textContent = dict.topShareImgLabel;
    el.topShareCopyLabel.textContent = dict.topShareCopy;
    if (el.alertTopLabel) el.alertTopLabel.textContent = dict.alertTopLabel;
    if (el.alertModalTitle) {
      el.alertModalTitle.textContent = dict.alertModalTitle;
      el.alertModalSub.textContent = dict.alertModalSub;
      el.alertHospLabel.textContent = dict.alertHospLabel;
      el.alertThresholdLabel.textContent = dict.alertThresholdLabel;
      el.alertSoundLabel.textContent = dict.alertSoundLabel;
      el.saveAlertBtn.textContent = dict.saveAlertBtn;
      el.testAlertBtn.textContent = dict.testAlertBtn;
      el.activeAlertsTitle.textContent = dict.activeAlertsTitle;
      el.alertModalNote.textContent = dict.alertModalNote;
      el.thresholdPills.querySelectorAll(".threshold-pill").forEach((btn) => {
        const mins = Number(btn.dataset.threshold);
        const hrs = (mins / 60).toFixed(mins % 60 === 0 ? 0 : 1);
        btn.textContent = dict.alertThrOpt(hrs);
      });
    }
    el.historyModalNote.textContent = dict.histModalNote;
    el.contextualTipText.textContent = dict.contextualTipText;
    updatePwaBannerCopy();

    buildDistrictDropdown();
    buildQuickDistrictChips();

    el.tabAllLabel.textContent = dict.tabAll;
    el.tabHkLabel.textContent = dict.tabHk;
    el.tabKlnLabel.textContent = dict.tabKln;
    el.tabNtLabel.textContent = dict.tabNt;
    el.searchInput.placeholder = dict.searchPlaceholder;
    el.sortOptionWait.textContent = dict.sortWait;

    el.statusFilterLabel.textContent = dict.statusFilterLabel;
    el.legendAll.textContent = dict.legendAll;
    el.legendGreen.innerHTML = `<span class="dot"></span>${escapeHtml(dict.legendGreen)}`;
    el.legendYellow.innerHTML = `<span class="dot"></span>${escapeHtml(dict.legendYellow)}`;
    el.legendOrange.innerHTML = `<span class="dot"></span>${escapeHtml(dict.legendOrange)}`;
    el.legendRed.innerHTML = `<span class="dot"></span>${escapeHtml(dict.legendRed)}`;

    el.mapTitle.textContent = dict.mapTitle;
    el.mapDesc.textContent = dict.mapDesc;
    el.mapFitAllBtn.textContent = dict.mapFitAll;
    el.mapFitNearBtn.textContent = dict.mapFitNear;
    el.mapToggleBtn.textContent = state.mapCollapsed ? dict.mapExpand : dict.mapCollapse;
    if (!el.mapWarning.classList.contains("hidden")) {
      el.mapWarning.textContent = dict.mapTileWarning;
    }

    el.errorTitle.textContent = dict.errorTitle;
    el.retryBtn.textContent = dict.retryBtn;
    el.resultsHint.textContent = dict.resultsHint;
    el.emptyText.textContent = dict.emptyText;
    el.resetFiltersBtn.textContent = dict.resetFilters;
    el.disclaimerFooter.innerHTML = dict.footerHtml;
    renderSupportUI();
  }

  function safeExternalUrl(url) {
    if (!url || typeof url !== "string") return "";
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return "";
  }

  function renderSupportUI() {
    const cfg = window.HKRadarSupportConfig || { enabled: false };
    const dict = t();
    const isEn = state.lang === "en";

    if (!cfg.enabled) {
      el.supportTopBtn.classList.add("hidden");
      el.supportSection.classList.add("hidden");
      return;
    }

    el.supportTopBtn.classList.remove("hidden");
    el.supportSection.classList.remove("hidden");

    el.supportTopLabel.textContent = dict.supportTop;
    el.supportPill.textContent = dict.supportPill;
    el.supportTitle.textContent = dict.supportTitle;
    el.supportDesc.textContent = dict.supportDesc;
    el.openSupportLabel.textContent = dict.supportCta;

    const devName = isEn
      ? cfg.developerNameEn || "HK Indie Developer"
      : cfg.developerNameZh || "香港獨立開發者";
    el.supportModalTitle.textContent = dict.supportModalTitle;
    el.supportModalSub.textContent = dict.supportModalSub(devName);
    el.supportModalNote.textContent = dict.supportModalNote;

    const paymeUrl = safeExternalUrl(cfg.paymeUrl);
    const paymeQr = (cfg.paymeQrImage || "").trim();
    const fpsId = (cfg.fpsId || "").trim();
    const fpsName = (cfg.fpsAccountName || "").trim();
    const fpsQr = (cfg.fpsQrImage || "").trim();
    const bmacUrl = safeExternalUrl(cfg.buyMeACoffeeUrl);
    const kofiUrl = safeExternalUrl(cfg.kofiUrl);

    const hasPayme = Boolean(paymeUrl || paymeQr);
    const hasFps = Boolean(fpsId || fpsQr);
    const hasCoffee = Boolean(bmacUrl || kofiUrl);
    const isPreviewMode = !hasPayme && !hasFps && !hasCoffee;

    const activeMethodLabels = [];
    if (hasPayme) activeMethodLabels.push("PayMe");
    if (hasFps) activeMethodLabels.push("FPS");
    if (hasCoffee) activeMethodLabels.push(isEn ? "Coffee" : "咖啡");
    el.openSupportLabel.textContent =
      activeMethodLabels.length > 0
        ? isEn
          ? `Support via ${activeMethodLabels.join(" / ")}`
          : `自願用 ${activeMethodLabels.join(" / ")} 支持`
        : dict.supportCta;

    const cards = [];

    if (hasPayme || isPreviewMode) {
      cards.push(`
        <div class="tip-option ${!hasPayme ? "is-preview" : ""}">
          <div class="tip-option-head">
            <span class="tip-icon tip-payme">P</span>
            <div>
              <h4>${escapeHtml(dict.supportPaymeTitle)}</h4>
              <p>${escapeHtml(dict.supportPaymeDesc)}</p>
            </div>
          </div>
          ${
            paymeQr
              ? `<div class="tip-qr-wrap"><img src="${escapeHtml(paymeQr)}" alt="PayMe QR Code" class="tip-qr-img" /></div>`
              : ""
          }
          ${
            paymeUrl
              ? `<div class="fps-info-box">
                  <div>
                    <small>PayMe PayLink</small>
                    <strong>${escapeHtml(paymeUrl.replace(/^https?:\/\//i, ""))}</strong>
                  </div>
                  <div class="tip-links-row">
                    <a href="${escapeHtml(paymeUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" data-track-tip="payme">${escapeHtml(dict.supportPaymeBtn)} ↗</a>
                    <button type="button" class="btn btn-secondary btn-sm" data-copy-payme="${escapeHtml(paymeUrl)}">${escapeHtml(dict.supportPaymeCopy)}</button>
                  </div>
                </div>`
              : !paymeQr
              ? `<div class="tip-placeholder">${escapeHtml(dict.supportPaymePlaceholder)}</div>`
              : ""
          }
        </div>
      `);
    }

    if (hasFps || isPreviewMode) {
      cards.push(`
        <div class="tip-option ${!hasFps ? "is-preview" : ""}">
          <div class="tip-option-head">
            <span class="tip-icon tip-fps">FPS</span>
            <div>
              <h4>${escapeHtml(dict.supportFpsTitle)}</h4>
              <p>${escapeHtml(dict.supportFpsDesc)}</p>
            </div>
          </div>
          ${
            fpsQr
              ? `<div class="tip-qr-wrap"><img src="${escapeHtml(fpsQr)}" alt="FPS QR Code" class="tip-qr-img" /></div>`
              : ""
          }
          ${
            fpsId
              ? `<div class="fps-info-box">
                  <div>
                    <small>${escapeHtml(dict.supportFpsIdLabel)}</small>
                    <strong>${escapeHtml(fpsId)}</strong>
                    ${
                      fpsName
                        ? `<small class="fps-name">${escapeHtml(dict.supportFpsNameLabel)}: ${escapeHtml(fpsName)}</small>`
                        : ""
                    }
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-copy-fps="${escapeHtml(fpsId)}">${escapeHtml(dict.supportFpsCopy)}</button>
                </div>`
              : !fpsQr
              ? `<div class="tip-placeholder">${escapeHtml(dict.supportFpsPlaceholder)}</div>`
              : ""
          }
        </div>
      `);
    }

    if (hasCoffee || isPreviewMode) {
      cards.push(`
        <div class="tip-option ${!hasCoffee ? "is-preview" : ""}">
          <div class="tip-option-head">
            <span class="tip-icon tip-coffee">☕</span>
            <div>
              <h4>${escapeHtml(dict.supportCoffeeTitle)}</h4>
              <p>${escapeHtml(dict.supportCoffeeDesc)}</p>
            </div>
          </div>
          ${
            hasCoffee
              ? `<div class="tip-links-row">
                  ${
                    bmacUrl
                      ? `<a href="${escapeHtml(bmacUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-support-cta btn-sm" data-track-tip="coffee">${escapeHtml(dict.supportBmacBtn)} ↗</a>`
                      : ""
                  }
                  ${
                    kofiUrl
                      ? `<a href="${escapeHtml(kofiUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm" data-track-tip="coffee">${escapeHtml(dict.supportKofiBtn)} ↗</a>`
                      : ""
                  }
                </div>`
              : `<div class="tip-placeholder">${escapeHtml(dict.supportCoffeePlaceholder)}</div>`
          }
        </div>
      `);
    }

    el.supportModalBody.innerHTML = `
      ${isPreviewMode ? `<div class="tip-setup-hint">${escapeHtml(dict.supportSetupHint)}</div>` : ""}
      <div class="tip-options-grid">${cards.join("")}</div>
    `;
  }

  function openSupportModal() {
    el.supportModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    el.closeSupportModal.focus();
  }

  function closeSupportModal() {
    el.supportModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function openHistoryModal(code) {
    if (!window.HKRadarHistory) return;
    const hospital = state.hospitals.find((h) => h.code === code);
    if (!hospital) return;
    const dict = t();
    state.activeHistoryCode = code;
    const hState = window.HKRadarHistory.getState();
    const trend = window.HKRadarHistory.getHospitalTrend(code, hospital.t45p50Minutes);
    const snapCount = trend ? trend.points.length : hState.snapshotCount || 0;
    el.historyModalTitle.textContent = dict.histModalTitle(hospPrimaryName(hospital));
    el.historyModalSub.textContent = dict.histModalSub(snapCount);
    el.historyModalNote.textContent = dict.histModalNote;
    window.HKRadarHistory.renderTrendModalBody(hospital, el.historyModalBody, {
      lang: state.lang,
      currentWaitMinutes: hospital.t45p50Minutes,
      escapeHtml,
      formatDuration,
    });
    el.historyModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    el.closeHistoryModal.focus();
  }

  function closeHistoryModal() {
    state.activeHistoryCode = null;
    el.historyModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function fmtThrHrs(mins) {
    return (mins / 60).toFixed(mins % 60 === 0 ? 0 : 1);
  }

  function populateAlertHospitalSelect(preselectCode) {
    if (!el.alertHospSelect) return;
    const isEn = state.lang === "en";
    const list = [...state.hospitals].sort((a, b) =>
      hospPrimaryName(a).localeCompare(hospPrimaryName(b), isEn ? "en" : "zh-HK")
    );
    el.alertHospSelect.innerHTML = list
      .map((h) => {
        const waitTxt = hospWaitText(h, "t45p50");
        return `<option value="${escapeHtml(h.code)}">${escapeHtml(
          hospPrimaryName(h)
        )} (${escapeHtml(waitTxt)})</option>`;
      })
      .join("");
    if (preselectCode && list.some((h) => h.code === preselectCode)) {
      el.alertHospSelect.value = preselectCode;
    }
  }

  function syncThresholdPillUI() {
    if (!el.thresholdPills) return;
    el.thresholdPills.querySelectorAll(".threshold-pill").forEach((btn) => {
      btn.classList.toggle("is-active", Number(btn.dataset.threshold) === state.selectedAlertThreshold);
    });
  }

  function renderActiveAlertsUI() {
    if (!window.HKRadarAlerts) return;
    const dict = t();
    const list = window.HKRadarAlerts.getAlerts();
    const byCode = new Map(state.hospitals.map((h) => [h.code, h]));

    if (el.alertTopCount) {
      if (list.length > 0) {
        el.alertTopCount.textContent = String(list.length);
        el.alertTopCount.classList.remove("hidden");
        el.alertTopBtn.classList.add("has-alerts");
      } else {
        el.alertTopCount.classList.add("hidden");
        el.alertTopBtn.classList.remove("has-alerts");
      }
    }

    if (el.activeAlertsBar) {
      if (list.length === 0) {
        el.activeAlertsBar.classList.add("hidden");
        el.activeAlertsBar.innerHTML = "";
      } else {
        const chips = list
          .map((a) => {
            const h = byCode.get(a.code);
            const label = h ? hospShortDisplay(h) : a.code;
            const thr = fmtThrHrs(a.thresholdMin);
            return `<span class="active-alert-chip ${a.triggered ? "is-triggered" : ""}">
              🔔 ${escapeHtml(label)} ≤ ${escapeHtml(thr)}h
              <button type="button" data-remove-alert="${escapeHtml(a.code)}" aria-label="${escapeHtml(label)}">×</button>
            </span>`;
          })
          .join("");
        el.activeAlertsBar.innerHTML = `
          <div class="active-alerts-chips">
            <span class="active-alerts-prefix">${escapeHtml(dict.activeAlertsBarLabel)}</span>
            ${chips}
          </div>
          <button type="button" class="btn btn-secondary btn-xs" id="manageAlertsInlineBtn">${escapeHtml(dict.alertManageBtn)}</button>
        `;
        el.activeAlertsBar.classList.remove("hidden");
      }
    }

    if (el.activeAlertsList) {
      if (list.length === 0) {
        el.activeAlertsList.innerHTML = `<p class="active-alerts-empty">${escapeHtml(dict.activeAlertsEmpty)}</p>`;
      } else {
        el.activeAlertsList.innerHTML = list
          .map((a) => {
            const h = byCode.get(a.code);
            const name = h ? hospPrimaryName(h) : a.code;
            const curWait = h ? hospWaitText(h, "t45p50") : "--";
            const thr = fmtThrHrs(a.thresholdMin);
            const statusText = a.triggered ? dict.alertStatusTriggered : dict.alertStatusWatching;
            return `<div class="active-alert-row">
              <div>
                <strong>${escapeHtml(name)}</strong>
                <small>${escapeHtml(dict.alertThrOpt(thr))} · ${escapeHtml(curWait)}</small>
              </div>
              <div class="active-alert-row-right">
                <span class="alert-row-status ${a.triggered ? "is-triggered" : ""}">${escapeHtml(statusText)}</span>
                <button type="button" class="btn btn-ghost btn-xs" data-remove-alert="${escapeHtml(a.code)}">×</button>
              </div>
            </div>`;
          })
          .join("");
      }
    }
  }

  function renderTriggeredAlertBanner() {
    if (!el.triggeredAlertBanner) return;
    const queue = state.triggeredAlertQueue;
    if (!queue || queue.length === 0) {
      el.triggeredAlertBanner.classList.add("hidden");
      el.triggeredAlertBanner.innerHTML = "";
      return;
    }
    const dict = t();
    const { alert, hospital } = queue[0];
    const hName = hospPrimaryName(hospital);
    const waitText = hospWaitText(hospital, "t45p50");
    const thr = fmtThrHrs(alert.thresholdMin);
    el.triggeredAlertBanner.innerHTML = `
      <div class="triggered-alert-text">
        <strong>${escapeHtml(dict.triggeredTitle(hName, waitText))}</strong>
        <span>${escapeHtml(dict.triggeredSub(thr))}</span>
      </div>
      <div class="triggered-alert-actions">
        <a href="${mapsNavUrl(hospital)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" data-nav-hosp="${escapeHtml(hospital.code)}" data-nav-src="alert">${escapeHtml(dict.triggeredNavBtn)}</a>
        <button type="button" class="btn btn-secondary btn-sm" id="dismissTriggeredAlertBtn">${escapeHtml(dict.triggeredDismissBtn)}</button>
      </div>
    `;
    el.triggeredAlertBanner.classList.remove("hidden");
  }

  function openAlertModal(preselectCode) {
    if (!el.alertModal || !window.HKRadarAlerts) return;
    populateAlertHospitalSelect(preselectCode);
    const targetCode = preselectCode || el.alertHospSelect.value;
    const existing = targetCode ? window.HKRadarAlerts.getAlertFor(targetCode) : null;
    if (existing) {
      state.selectedAlertThreshold = existing.thresholdMin;
      el.alertSoundChk.checked = Boolean(existing.sound);
    }
    syncThresholdPillUI();
    renderActiveAlertsUI();
    el.alertModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    el.closeAlertModal.focus();
  }

  function closeAlertModal() {
    if (!el.alertModal) return;
    el.alertModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function setLanguage(lang) {
    state.lang = lang === "en" ? "en" : "zh";
    localStorage.setItem(STORAGE_KEYS.LANG, state.lang);
    syncUrlParams();
    applyStaticLanguage();
    if (state.hospitals.length > 0) {
      renderAll();
    } else if (state.error) {
      renderError();
    }
    if (state.activeHistoryCode && !el.historyModal.classList.contains("hidden")) {
      openHistoryModal(state.activeHistoryCode);
    }
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.toast.classList.add("hidden");
    }, 2400);
  }

  function formatCountdown(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function startCountdown() {
    clearInterval(timerHandle);
    state.countdown = AUTO_REFRESH_SECONDS;
    el.countdownText.textContent = formatCountdown(state.countdown);

    timerHandle = setInterval(() => {
      state.countdown -= 1;
      if (state.countdown <= 0) {
        state.countdown = AUTO_REFRESH_SECONDS;
        fetchWaitTimes(true);
      }
      el.countdownText.textContent = formatCountdown(state.countdown);
    }, 1000);
  }

  function formatHktNow() {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Hong_Kong",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).formatToParts(new Date());
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
    } catch (_e) {
      const now = new Date();
      return now.toTimeString().slice(0, 8);
    }
  }

  async function fetchFromHospitalAuthorityDirect() {
    const bust = `?_=${Date.now()}`;
    const [resTc, resEn] = await Promise.all([
      fetch(HA_AED_TC_URL + bust, { cache: "no-store" }),
      fetch(HA_AED_EN_URL + bust, { cache: "no-store" }).catch(() => null),
    ]);

    if (!resTc.ok) {
      throw new Error(`HA TC API HTTP ${resTc.status}`);
    }

    const dataTc = await resTc.json();
    let dataEn = { waitTime: [], updateTime: "" };
    if (resEn && resEn.ok) {
      try {
        dataEn = await resEn.json();
      } catch (_e) {
        // ignore secondary EN parse failure
      }
    }

    const enByIdx = Array.isArray(dataEn.waitTime) ? dataEn.waitTime : [];
    const enByName = Object.fromEntries(
      enByIdx
        .filter((row) => row && row.hospName)
        .map((row) => [row.hospName.replace(/\./g, "").toLowerCase(), row])
    );

    const tcRows = Array.isArray(dataTc.waitTime) ? dataTc.waitTime : [];
    const hospitals = tcRows.map((rowTc, idx) => {
      const nameTc = (rowTc.hospName || "").trim();
      let meta = META_BY_TC[nameTc] || null;

      let rowEn = null;
      if (meta) {
        rowEn = enByName[meta.nameEn.replace(/\./g, "").toLowerCase()] || null;
      }
      if (!rowEn && idx < enByIdx.length) {
        rowEn = enByIdx[idx];
      }
      if (!rowEn) {
        rowEn = {};
      }
      if (!meta && rowEn.hospName) {
        meta = META_BY_EN_NORM[rowEn.hospName.replace(/\./g, "").toLowerCase()] || null;
      }

      return {
        code: meta ? meta.code : `H${String(idx + 1).padStart(2, "0")}`,
        nameTc,
        nameEn: meta ? meta.nameEn : rowEn.hospName || "",
        region: meta ? meta.region : "nt",
        regionTc: meta ? meta.regionTc : "新界及離島",
        regionEn: meta ? meta.regionEn : "New Territories & Islands",
        districtTc: meta ? meta.districtTc : "",
        districtEn: meta ? meta.districtEn : "",
        clusterTc: meta ? meta.clusterTc : "",
        clusterEn: meta ? meta.clusterEn : "",
        addressTc: meta ? meta.addressTc : "",
        addressEn: meta ? meta.addressEn : "",
        tel: meta ? meta.tel : "",
        lat: meta ? meta.lat : null,
        lng: meta ? meta.lng : null,
        requiresFerry: meta ? meta.requiresFerry : false,
        tags: meta ? meta.tags : [],
        t1wt: rowTc.t1wt || "",
        t1wtEn: rowEn.t1wt || "",
        manageT1case: rowTc.manageT1case || "",
        manageT1caseEn: rowEn.manageT1case || "",
        t2wt: rowTc.t2wt || "",
        t2wtEn: rowEn.t2wt || "",
        manageT2case: rowTc.manageT2case || "",
        manageT2caseEn: rowEn.manageT2case || "",
        t3p50: rowTc.t3p50 || "",
        t3p50En: rowEn.t3p50 || "",
        t3p95: rowTc.t3p95 || "",
        t3p95En: rowEn.t3p95 || "",
        t45p50: rowTc.t45p50 || "",
        t45p50En: rowEn.t45p50 || "",
        t45p95: rowTc.t45p95 || "",
        t45p95En: rowEn.t45p95 || "",
        t45p50Minutes: parseDurationMinutes(rowTc.t45p50),
        t45p95Minutes: parseDurationMinutes(rowTc.t45p95),
        t3p50Minutes: parseDurationMinutes(rowTc.t3p50),
        t3p95Minutes: parseDurationMinutes(rowTc.t3p95),
      };
    });

    hospitals.sort((a, b) => {
      const wa = a.t45p50Minutes ?? 99999;
      const wb = b.t45p50Minutes ?? 99999;
      if (wa !== wb) return wa - wb;
      const p95a = a.t45p95Minutes ?? 99999;
      const p95b = b.t45p95Minutes ?? 99999;
      if (p95a !== p95b) return p95a - p95b;
      const t3a = a.t3p50Minutes ?? 99999;
      const t3b = b.t3p50Minutes ?? 99999;
      if (t3a !== t3b) return t3a - t3b;
      return a.nameTc.localeCompare(b.nameTc, "zh-HK");
    });

    return {
      updateTime: dataTc.updateTime || "",
      updateTimeEn: dataEn.updateTime || "",
      fetchedAtHkt: formatHktNow(),
      stale: false,
      warning: "",
      hospitals,
    };
  }

  async function fetchWaitTimes(forceRefresh = false) {
    state.loading = true;
    state.error = "";
    el.refreshBtn.classList.add("is-spinning");
    el.refreshBtn.disabled = true;
    el.errorBox.classList.add("hidden");

    try {
      const isLocalhost = ["localhost", "127.0.0.1"].includes(window.location.hostname);
      let data = null;

      if (isLocalhost) {
        try {
          const endpoint = forceRefresh ? "./api/aedwt?refresh=1" : "./api/aedwt";
          const response = await fetch(endpoint, { cache: "no-store" });
          if (response.ok) {
            const parsed = await response.json();
            if (!parsed.error) {
              data = parsed;
            }
          }
        } catch (_proxyErr) {
          // Local proxy not present (e.g. plain static server) -> fall back to direct HA API
        }
      }

      if (!data) {
        data = await fetchFromHospitalAuthorityDirect();
      }

      state.hospitals = Array.isArray(data.hospitals) ? data.hospitals : [];
      state.updateTime = data.updateTime || "";
      state.updateTimeEn = data.updateTimeEn || "";
      state.fetchedAtHkt = data.fetchedAtHkt || "";
      state.stale = Boolean(data.stale);
      state.warning = data.warning || "";

      state.countdown = AUTO_REFRESH_SECONDS;
      el.countdownText.textContent = formatCountdown(state.countdown);
      renderAll();
      if (window.HKRadarAlerts) {
        const updateStr =
          state.lang === "en"
            ? state.updateTimeEn || state.updateTime || ""
            : state.updateTime || state.updateTimeEn || "";
        window.HKRadarAlerts.evaluate(state.hospitals, {
          lang: state.lang,
          updateTime: updateStr,
          onTriggered: (alert, hospital) => {
            trackEvent(`event/alert-triggered/${hospital.code}`, `Alert triggered ${hospital.code}`);
            state.triggeredAlertQueue.unshift({ alert, hospital });
            renderTriggeredAlertBanner();
          },
        });
        renderActiveAlertsUI();
      }
      if (forceRefresh && window.HKRadarHistory) {
        window.HKRadarHistory.load(true).then(() => {
          if (state.hospitals.length > 0) renderAll();
        });
      }
    } catch (err) {
      state.error = err.message || "Network error";
      renderError();
    } finally {
      state.loading = false;
      el.refreshBtn.classList.remove("is-spinning");
      el.refreshBtn.disabled = false;
    }
  }

  function renderError() {
    el.errorMessage.textContent = t().errorMsg(state.error);
    el.errorBox.classList.remove("hidden");
    el.liveDot.classList.add("is-error");
    if (state.hospitals.length === 0) {
      el.hospitalGrid.innerHTML = "";
    }
  }

  function enrichHospitals() {
    return state.hospitals.map((h) => {
      const status = getWaitStatus(h.t45p50Minutes, state.lang);
      const travel = state.userLocation ? estimateTravel(state.userLocation, h) : null;
      const totalMinutes =
        travel && h.t45p50Minutes != null ? travel.travelMinutes + h.t45p50Minutes : null;

      return {
        ...h,
        status,
        travel,
        totalMinutes,
      };
    });
  }

  function hospPrimaryName(h) {
    return state.lang === "en" ? h.nameEn || h.nameTc : h.nameTc;
  }

  function hospSecondaryName(h) {
    return state.lang === "en" ? h.nameTc : h.nameEn;
  }

  function hospShortDisplay(h) {
    if (state.lang === "en") {
      return (h.nameEn || h.code)
        .replace(" Hospital", "")
        .replace(" Medical Centre", "")
        .replace("Pamela Youde Nethersole Eastern", "PYNEH")
        .replace("Alice Ho Miu Ling Nethersole", "AHNH");
    }
    return h.nameTc.replace("醫院", "");
  }

  function hospWaitText(h, fieldBase) {
    if (state.lang === "en") {
      return h[`${fieldBase}En`] || h[fieldBase] || "--";
    }
    return h[fieldBase] || h[`${fieldBase}En`] || "--";
  }

  function isUserOnCheungChau() {
    const loc = state.userLocation;
    if (!loc) return false;
    if (loc.isCheungChau || loc.id === "cheung_chau") return true;
    return typeof isOnCheungChau === "function" && isOnCheungChau(loc.lat, loc.lng);
  }

  function buildCitywideSharePayload(enriched, recLine = "") {
    const dict = t();
    const valid = enriched.filter((h) => h.t45p50Minutes != null);
    if (valid.length === 0) return null;
    const onCC = isUserOnCheungChau();
    const roadValid = valid.filter((h) => !h.requiresFerry);
    const shortestPool = onCC || roadValid.length === 0 ? valid : roadValid;
    const minWait = Math.min(...shortestPool.map((h) => h.t45p50Minutes));
    const maxWait = Math.max(...valid.map((h) => h.t45p50Minutes));
    const fastestList = shortestPool.filter((h) => h.t45p50Minutes === minWait);
    const slowestList = valid.filter((h) => h.t45p50Minutes === maxWait);
    const minWaitStr = hospWaitText(fastestList[0], "t45p50");
    const maxWaitStr = hospWaitText(slowestList[0], "t45p50");
    const sep = state.lang === "en" ? ", " : "、";
    const minHospNames = fastestList.map(hospShortDisplay).join(sep);
    const maxHospNames = slowestList.map(hospShortDisplay).join(sep);
    const summary = onCC
      ? dict.shareSummary(minWaitStr, minHospNames, maxWaitStr, maxHospNames)
      : dict.shareSummaryRoad(minWaitStr, minHospNames, maxWaitStr, maxHospNames);
    const shareText = dict.shareTextFull(summary, recLine, getCanonicalUrl());
    return { summary, shareText };
  }

  function parseHaUpdateTimeMs(text) {
    if (!text || typeof text !== "string") return null;
    const tc = text.match(/(\d{4})年(\d{1,2})月(\d{1,2})日\s*(上午|下午)?(\d{1,2})時(\d{1,2})分/);
    if (tc) {
      let hr = parseInt(tc[5], 10);
      if (tc[4] === "下午" && hr < 12) hr += 12;
      if (tc[4] === "上午" && hr === 12) hr = 0;
      const iso = `${tc[1]}-${String(tc[2]).padStart(2, "0")}-${String(tc[3]).padStart(2, "0")}T${String(hr).padStart(2, "0")}:${String(tc[6]).padStart(2, "0")}:00+08:00`;
      const ms = Date.parse(iso);
      return Number.isFinite(ms) ? ms : null;
    }
    const en = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (en) {
      let hr = parseInt(en[4], 10);
      const ap = (en[6] || "").toUpperCase();
      if (ap === "PM" && hr < 12) hr += 12;
      if (ap === "AM" && hr === 12) hr = 0;
      const iso = `${en[3]}-${String(en[2]).padStart(2, "0")}-${String(en[1]).padStart(2, "0")}T${String(hr).padStart(2, "0")}:${en[5]}:00+08:00`;
      const ms = Date.parse(iso);
      return Number.isFinite(ms) ? ms : null;
    }
    return null;
  }

  function formatOfficialAge(text, lang) {
    const ms = parseHaUpdateTimeMs(text);
    if (ms == null) return "";
    const diffMins = Math.round((Date.now() - ms) / 60000);
    if (diffMins < -5 || diffMins > 1440) return "";
    const dict = I18N[lang] || I18N.zh;
    if (diffMins <= 1) return dict.ageJustNow;
    if (diffMins < 60) return dict.ageMinsAgo(diffMins);
    return dict.ageHrsAgo(Math.round((diffMins / 60) * 10) / 10);
  }

  function renderHistoryStatusBar(enriched) {
    if (!el.historyStatusBar || !window.HKRadarHistory) return;
    const dict = t();
    const isEn = state.lang === "en";
    const sum = window.HKRadarHistory.getCitywideSummary(enriched);
    if (!sum || (!sum.ready && sum.snapshotCount < 2)) {
      el.historyStatusBar.classList.add("hidden");
      return;
    }

    const wx = window.HKRadarHistory.getLatestWeather
      ? window.HKRadarHistory.getLatestWeather()
      : null;
    let wxChip = "";
    if (wx && typeof wx.temp === "number") {
      const warns = Array.isArray(wx.warns) ? wx.warns : [];
      let warnTxt = "";
      if (warns.includes("WCOLD")) {
        warnTxt = isEn ? " · ❄️ Cold" : " · ❄️ 寒冷";
      } else if (warns.includes("WHOT")) {
        warnTxt = isEn ? " · 🔥 Hot" : " · 🔥 酷熱";
      }
      wxChip = `<span class="hist-wx-pill">🌡️ ${escapeHtml(
        `${isEn ? "HKO HQ" : "天文台總部"} ${wx.temp}°C`
      )}${escapeHtml(warnTxt)}</span>`;
    }

    if (sum.ready) {
      const absH = window.HKRadarHistory.formatHoursNum(Math.abs(sum.avgDiffMin));
      let cls = "is-normal";
      let msg = dict.histCityNormal;
      let pill = "≈ 0h";
      if (sum.avgDiffMin <= -20) {
        cls = "is-quiet";
        msg = dict.histCityQuiet(absH);
        pill = `↓ ${absH}h`;
      } else if (sum.avgDiffMin >= 20) {
        cls = "is-busy";
        msg = dict.histCityBusy(absH);
        pill = `↑ ${absH}h`;
      }
      const sub = dict.histCitySub(sum.comparedCount, sum.hktHour, sum.dayType === "weekend");
      const demoTag = sum.isDemo
        ? `<span class="hist-comp-pill is-collecting">${isEn ? "Preview" : "預覽"}</span>`
        : "";
      el.historyStatusBar.innerHTML = `
        <div class="hist-bar-left">
          <span class="hist-comp-pill ${cls}">${escapeHtml(pill)}</span>
          <strong>${escapeHtml(msg)}</strong>
          ${wxChip}
          ${demoTag}
        </div>
        <span class="hist-bar-sub">${escapeHtml(sub)}</span>
      `;
    } else {
      el.historyStatusBar.innerHTML = `${dict.histCollectingBar(
        sum.snapshotCount,
        sum.daysCollected,
        sum.targetDays
      )}${wxChip}`;
    }
    el.historyStatusBar.classList.remove("hidden");
  }

  function renderStatusHeader(enriched) {
    const dict = t();
    const isEn = state.lang === "en";

    const officialStr = isEn
      ? state.updateTimeEn || state.updateTime || "--"
      : state.updateTime || state.updateTimeEn || "--";
    const ageStr = formatOfficialAge(state.updateTime || state.updateTimeEn, state.lang);
    el.officialUpdateTime.innerHTML = ageStr
      ? `${escapeHtml(officialStr)} <span class="official-age-tag">${escapeHtml(ageStr)}</span>`
      : escapeHtml(officialStr);
    el.localFetchTime.textContent = state.fetchedAtHkt
      ? dict.syncedAt(state.fetchedAtHkt.slice(11))
      : "";

    if (state.stale) {
      el.liveDot.classList.add("is-stale");
      el.liveDot.classList.remove("is-error");
      el.sourceBadge.textContent = dict.sourceStale;
      el.sourceBadge.classList.add("is-stale");
      el.staleBanner.textContent = isEn ? dict.staleFallback : state.warning || dict.staleFallback;
      el.staleBanner.classList.remove("hidden");
    } else {
      el.liveDot.classList.remove("is-stale", "is-error");
      el.sourceBadge.textContent = dict.sourceLive;
      el.sourceBadge.classList.remove("is-stale");
      el.staleBanner.classList.add("hidden");
    }

    const onCC = isUserOnCheungChau();
    if (el.kpiFastestLabel) {
      el.kpiFastestLabel.textContent = onCC ? dict.kpiFastestAll : dict.kpiFastest;
    }

    const valid = enriched.filter((h) => h.t45p50Minutes != null);
    const roadValid = valid.filter((h) => !h.requiresFerry);
    const shortestPool = onCC || roadValid.length === 0 ? valid : roadValid;
    if (valid.length > 0) {
      const minWait = Math.min(...shortestPool.map((h) => h.t45p50Minutes));
      const maxWait = Math.max(...valid.map((h) => h.t45p50Minutes));
      const fastestList = shortestPool.filter((h) => h.t45p50Minutes === minWait);
      const slowestList = valid.filter((h) => h.t45p50Minutes === maxWait);

      el.kpiFastestWait.textContent = hospWaitText(fastestList[0], "t45p50");
      el.kpiFastestHosp.textContent = fastestList.map(hospShortDisplay).join(" · ");

      el.kpiSlowestWait.textContent = hospWaitText(slowestList[0], "t45p50");
      el.kpiSlowestHosp.textContent = slowestList.map(hospShortDisplay).join(" · ");
    }

    const counts = { green: 0, yellow: 0, orange: 0, red: 0 };
    enriched.forEach((h) => {
      if (counts[h.status.key] !== undefined) counts[h.status.key] += 1;
    });

    el.distCounts.innerHTML = `
      <span class="dist-chip green">${escapeHtml(dict.colorGreen)} <strong>${counts.green}</strong></span>
      <span class="dist-chip yellow">${escapeHtml(dict.colorYellow)} <strong>${counts.yellow}</strong></span>
      <span class="dist-chip orange">${escapeHtml(dict.colorOrange)} <strong>${counts.orange}</strong></span>
      <span class="dist-chip red">${escapeHtml(dict.colorRed)} <strong>${counts.red}</strong></span>
    `;

    const totalCount = Math.max(1, enriched.length);
    el.distBar.innerHTML = ["green", "yellow", "orange", "red"]
      .filter((k) => counts[k] > 0)
      .map(
        (k) =>
          `<span class="dist-seg ${k}" style="width: ${(counts[k] / totalCount) * 100}%"></span>`
      )
      .join("");

    const activeT1 = enriched.filter(
      (h) => h.manageT1case === "是" || h.manageT1case === "不適用"
    );
    const activeT2 = enriched.filter(
      (h) => h.manageT2case === "是" || h.manageT2case === "不適用"
    );
    const activeAny = new Set([...activeT1, ...activeT2].map((h) => h.code));
    el.kpiResusCount.textContent = dict.resusCount(activeAny.size);
    el.kpiResusSub.textContent = dict.resusSub(activeT1.length, activeT2.length, activeAny.size);

    const topPayload = buildCitywideSharePayload(enriched);
    if (topPayload && el.topShareActions) {
      state.topShareText = topPayload.shareText;
      el.topShareWhatsapp.href = `https://wa.me/?text=${encodeURIComponent(topPayload.shareText)}`;
      const valid = enriched.filter((h) => h.t45p50Minutes != null);
      if (valid.length > 0) {
        const minWait = Math.min(...shortestPool.map((h) => h.t45p50Minutes));
        const maxWait = Math.max(...valid.map((h) => h.t45p50Minutes));
        const fList = shortestPool.filter((h) => h.t45p50Minutes === minWait);
        const sList = valid.filter((h) => h.t45p50Minutes === maxWait);
        const sep = isEn ? ", " : "、";
        const countsMap = { green: 0, yellow: 0, orange: 0, red: 0 };
        enriched.forEach((h) => {
          if (countsMap[h.status.key] !== undefined) countsMap[h.status.key] += 1;
        });
        state.topShareCardData = {
          mode: "citywide",
          updateTime: isEn ? state.updateTimeEn || state.updateTime : state.updateTime || state.updateTimeEn,
          counts: countsMap,
          card1: {
            highlight: true,
            badge: onCC
              ? isEn
                ? "🟢 Shortest Wait"
                : "🟢 全港最短輪候"
              : isEn
              ? "🟢 Shortest (Road-Accessible)"
              : "🟢 陸路最短輪候",
            statusKey: fList[0].status.key,
            waitText: hospWaitText(fList[0], "t45p50"),
            titleSize: "medium",
            title: fList.map(hospShortDisplay).join(sep),
            subLine: isEn ? `95% seen: ≤ ${hospWaitText(fList[0], "t45p95")}` : `大部份 (95%)：${hospWaitText(fList[0], "t45p95")} 內`,
            noteLine: onCC
              ? fList.length === 1
                ? isEn
                  ? "Shortest wait in Hong Kong"
                  : "全港最短輪候醫院"
                : isEn
                ? `${fList.length} hospitals tied shortest`
                : `共 ${fList.length} 間醫院並列最短`
              : fList.length === 1
              ? isEn
                ? "Excl. Cheung Chau (ferry only)"
                : "陸路最短（不含須搭船長洲）"
              : isEn
              ? `${fList.length} road-accessible A&Es tied`
              : `共 ${fList.length} 間陸路醫院並列最短`,
            noteStyle: "green",
          },
          card2: {
            highlight: false,
            badge: isEn ? "🔴 Longest Wait" : "🔴 全港最長輪候",
            statusKey: sList[0].status.key,
            waitText: hospWaitText(sList[0], "t45p50"),
            titleSize: "medium",
            title: sList.map(hospShortDisplay).join(sep),
            subLine: isEn ? `95% seen: ≤ ${hospWaitText(sList[0], "t45p95")}` : `大部份 (95%)：${hospWaitText(sList[0], "t45p95")} 內`,
            noteLine:
              sList.length === 1
                ? isEn
                  ? "Longest wait in Hong Kong"
                  : "全港最長輪候醫院"
                : isEn
                ? `${sList.length} hospitals tied longest`
                : `共 ${sList.length} 間醫院並列最長`,
            noteStyle: "neutral",
          },
        };
      }
      el.topShareActions.classList.remove("hidden");
    } else if (el.topShareActions) {
      el.topShareActions.classList.add("hidden");
    }

    renderHistoryStatusBar(enriched);

    el.countAll.textContent = enriched.length;
    el.countHk.textContent = enriched.filter((h) => h.region === "hk").length;
    el.countKln.textContent = enriched.filter((h) => h.region === "kln").length;
    el.countNt.textContent = enriched.filter((h) => h.region === "nt").length;
  }

  function mapsNavUrl(hospital) {
    if (hospital.lat != null && hospital.lng != null) {
      return `https://www.google.com/maps/dir/?api=1&destination=${hospital.lat},${hospital.lng}`;
    }
    const query = state.lang === "en" ? `${hospital.nameEn} A&E` : `${hospital.nameTc} 急症室`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }

  function renderLocationSection(enriched) {
    const dict = t();
    const isEn = state.lang === "en";
    const loc = state.userLocation;

    el.districtSelect.value = loc && loc.type === "district" ? loc.id : "";
    el.quickDistricts.querySelectorAll(".chip-btn").forEach((btn) => {
      btn.classList.toggle(
        "active",
        Boolean(loc && loc.type === "district" && btn.dataset.district === loc.id)
      );
    });

    if (!loc) {
      state.nearestCode = null;
      state.fastestCode = null;
      el.mapFitNearBtn.classList.add("hidden");
      el.clearLocBtn.classList.add("hidden");
      el.locationStatus.classList.add("hidden");
      el.recPlaceholder.classList.remove("hidden");
      el.comparisonGrid.classList.add("hidden");
      el.postRecStrip.classList.add("hidden");
      el.travelDisclaimer.classList.add("hidden");
      el.sortOptionTotal.disabled = true;
      el.sortOptionDistance.disabled = true;
      el.sortOptionTotal.textContent = dict.sortTotalDisabled;
      el.sortOptionDistance.textContent = dict.sortDistDisabled;
      if (state.sortBy !== "wait") {
        state.sortBy = "wait";
        el.sortSelect.value = "wait";
      }
      return;
    }

    el.mapFitNearBtn.classList.remove("hidden");
    el.clearLocBtn.classList.remove("hidden");
    el.sortOptionTotal.disabled = false;
    el.sortOptionDistance.disabled = false;
    el.sortOptionTotal.textContent = dict.sortTotalEnabled;
    el.sortOptionDistance.textContent = dict.sortDistEnabled;

    const locDisplayName = isEn ? loc.nameEn || loc.name : loc.name;
    if (el.addressInput && document.activeElement !== el.addressInput) {
      el.addressInput.value = loc.type === "address" ? locDisplayName : "";
    }
    el.locationStatus.classList.remove("hidden");
    el.locationStatus.innerHTML =
      loc.type === "gps"
        ? dict.locStatusGps(loc.lat.toFixed(4), loc.lng.toFixed(4))
        : loc.type === "address"
        ? dict.locStatusAddress(escapeHtml(locDisplayName))
        : dict.locStatusDistrict(escapeHtml(locDisplayName));

    const reachable = enriched.filter((h) => h.travel && !h.travel.ferryRequired);
    const pool = reachable.length > 0 ? reachable : enriched.filter((h) => h.travel);

    if (pool.length === 0) {
      state.nearestCode = null;
      state.fastestCode = null;
      return;
    }

    const nearest = [...pool].sort((a, b) => a.travel.distanceKm - b.travel.distanceKm)[0];
    const withWait = pool.filter((h) => h.totalMinutes != null);
    const sortedByTotal =
      withWait.length > 0
        ? [...withWait].sort((a, b) => {
            if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes - b.totalMinutes;
            const p95a = a.t45p95Minutes ?? 9999;
            const p95b = b.t45p95Minutes ?? 9999;
            if (p95a !== p95b) return p95a - p95b;
            return a.travel.distanceKm - b.travel.distanceKm;
          })
        : [nearest];
    const fastestTotal = sortedByTotal[0];

    state.nearestCode = nearest.code;
    state.fastestCode = fastestTotal.code;

    el.recPlaceholder.classList.add("hidden");
    el.comparisonGrid.classList.remove("hidden");
    el.travelDisclaimer.classList.remove("hidden");

    const nearestTotalStr =
      nearest.totalMinutes != null ? formatDuration(nearest.totalMinutes, state.lang) : "--";
    const fastestTotalStr =
      fastestTotal.totalMinutes != null ? formatDuration(fastestTotal.totalMinutes, state.lang) : "--";

    const sameHospital = nearest.code === fastestTotal.code;
    const savedMinutes =
      nearest.totalMinutes != null && fastestTotal.totalMinutes != null
        ? nearest.totalMinutes - fastestTotal.totalMinutes
        : 0;

    let runnerUpForShare = null;
    if (sameHospital) {
      const runnerUp =
        sortedByTotal.find((h) => h.code !== fastestTotal.code) ||
        pool.find((h) => h.code !== fastestTotal.code) ||
        null;
      runnerUpForShare = runnerUp;

      el.recNearestCard.className = "rec-card rec-fastest";
      el.recNearestCard.innerHTML = buildRecCardHtml({
        badge: dict.badgeBothFastestNearest,
        badgeClass: "badge-fastest",
        hospital: fastestTotal,
        totalText: fastestTotalStr,
        highlightNote: dict.sameHospitalFastest,
        showSplitBar: true,
      });

      if (runnerUp) {
        const runnerUpTotalStr =
          runnerUp.totalMinutes != null ? formatDuration(runnerUp.totalMinutes, state.lang) : "--";
        const extraMinutes =
          runnerUp.totalMinutes != null && fastestTotal.totalMinutes != null
            ? runnerUp.totalMinutes - fastestTotal.totalMinutes
            : 0;
        el.recFastestCard.className = "rec-card rec-backup";
        el.recFastestCard.innerHTML = buildRecCardHtml({
          badge: dict.badgeRunnerUp,
          badgeClass: "badge-nearest",
          hospital: runnerUp,
          totalText: runnerUpTotalStr,
          highlightNote:
            extraMinutes > 0
              ? dict.slowerBy(formatDuration(extraMinutes, state.lang))
              : dict.sameAsFastestBackup,
          showSplitBar: true,
        });
      } else {
        el.recFastestCard.className = "rec-card rec-backup hidden";
        el.recFastestCard.innerHTML = "";
      }
    } else {
      el.recNearestCard.className = "rec-card rec-nearest";
      el.recNearestCard.innerHTML = buildRecCardHtml({
        badge: dict.badgeNearest,
        badgeClass: "badge-nearest",
        hospital: nearest,
        totalText: nearestTotalStr,
        highlightNote: dict.distOnlyApprox(nearest.travel.distanceKm.toFixed(1)),
      });

      const fastestNote =
        savedMinutes > 0
          ? dict.fasterBy(formatDuration(savedMinutes, state.lang))
          : dict.similarToNearest;

      el.recFastestCard.className = "rec-card rec-fastest";
      el.recFastestCard.innerHTML = buildRecCardHtml({
        badge: dict.badgeFastest,
        badgeClass: "badge-fastest",
        hospital: fastestTotal,
        totalText: fastestTotalStr,
        highlightNote: fastestNote,
        showSplitBar: true,
      });
    }

    renderPostRecStrip(
      nearest,
      fastestTotal,
      runnerUpForShare,
      sameHospital,
      nearestTotalStr,
      fastestTotalStr,
      locDisplayName
    );
  }

  function renderPostRecStrip(
    nearest,
    fastestTotal,
    runnerUp,
    sameHospital,
    nearestTotalStr,
    fastestTotalStr,
    locDisplayName
  ) {
    const dict = t();
    if (!nearest || !fastestTotal) {
      el.postRecStrip.classList.add("hidden");
      return;
    }

    const isEn = state.lang === "en";
    const bestWait = hospWaitText(fastestTotal, "t45p50");
    const bestP95 = hospWaitText(fastestTotal, "t45p95");
    const nearWait = hospWaitText(nearest, "t45p50");
    const nearP95 = hospWaitText(nearest, "t45p95");
    const backupTotalStr =
      runnerUp && runnerUp.totalMinutes != null
        ? formatDuration(runnerUp.totalMinutes, state.lang)
        : "--";
    const savedMin =
      nearest.totalMinutes != null && fastestTotal.totalMinutes != null
        ? nearest.totalMinutes - fastestTotal.totalMinutes
        : 0;
    const extraMin =
      runnerUp && runnerUp.totalMinutes != null && fastestTotal.totalMinutes != null
        ? runnerUp.totalMinutes - fastestTotal.totalMinutes
        : 0;

    const summary = sameHospital
      ? dict.shareRecCardSummarySame(
          locDisplayName,
          hospShortDisplay(fastestTotal),
          bestWait,
          bestP95,
          fastestTotalStr,
          runnerUp ? hospShortDisplay(runnerUp) : "",
          backupTotalStr
        )
      : dict.shareRecCardSummaryDiff(
          locDisplayName,
          hospShortDisplay(nearest),
          nearWait,
          nearestTotalStr,
          hospShortDisplay(fastestTotal),
          bestWait,
          bestP95,
          fastestTotalStr
        );

    const shareUrl =
      state.userLocation && state.userLocation.type === "district" && state.userLocation.id
        ? `${getCanonicalUrl()}?district=${encodeURIComponent(state.userLocation.id)}`
        : getCanonicalUrl();
    const updateTimeStr =
      isEn
        ? state.updateTimeEn || state.updateTime || ""
        : state.updateTime || state.updateTimeEn || "";
    const shareText = dict.shareRecTextFull(summary, updateTimeStr, shareUrl);

    state.latestShareText = shareText;
    el.shareSummaryText.textContent = summary;
    el.shareWhatsappBtn.href = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

    // Build gorgeous 1080×1080 PNG canvas payload (no duplicate in-page cards)
    const bestSub = isEn
      ? `95% ≤ ${bestP95} · Travel ~${formatDuration(fastestTotal.travel.travelMinutes, state.lang)} · Total ~${fastestTotalStr}`
      : `95% 內 ${bestP95} · 車程約 ${formatDuration(fastestTotal.travel.travelMinutes, state.lang)} · 共約 ${fastestTotalStr}`;
    const card1Data = sameHospital
      ? {
          highlight: true,
          badge: dict.badgeBothFastestNearest,
          statusKey: fastestTotal.status.key,
          waitText: bestWait,
          titleSize: "large",
          title: hospPrimaryName(fastestTotal),
          subLine: bestSub,
          noteLine: dict.sameHospitalFastest,
          noteStyle: "green",
        }
      : {
          highlight: false,
          badge: dict.badgeNearest,
          statusKey: nearest.status.key,
          waitText: nearWait,
          titleSize: "large",
          title: hospPrimaryName(nearest),
          subLine: isEn
            ? `95% ≤ ${nearP95} · Travel ~${formatDuration(nearest.travel.travelMinutes, state.lang)} · Total ~${nearestTotalStr}`
            : `95% 內 ${nearP95} · 車程約 ${formatDuration(nearest.travel.travelMinutes, state.lang)} · 共約 ${nearestTotalStr}`,
          noteLine: dict.distOnlyApprox(nearest.travel.distanceKm.toFixed(1)),
          noteStyle: "neutral",
        };
    const card2Data = sameHospital
      ? runnerUp
        ? {
            highlight: false,
            badge: dict.badgeRunnerUp,
            statusKey: runnerUp.status.key,
            waitText: hospWaitText(runnerUp, "t45p50"),
            titleSize: "large",
            title: hospPrimaryName(runnerUp),
            subLine: isEn
              ? `95% ≤ ${hospWaitText(runnerUp, "t45p95")} · Travel ~${formatDuration(runnerUp.travel.travelMinutes, state.lang)} · Total ~${backupTotalStr}`
              : `95% 內 ${hospWaitText(runnerUp, "t45p95")} · 車程約 ${formatDuration(runnerUp.travel.travelMinutes, state.lang)} · 共約 ${backupTotalStr}`,
            noteLine:
              extraMin > 0
                ? dict.slowerBy(formatDuration(extraMin, state.lang))
                : dict.sameAsFastestBackup,
            noteStyle: "neutral",
          }
        : null
      : {
          highlight: true,
          badge: dict.badgeFastest,
          statusKey: fastestTotal.status.key,
          waitText: bestWait,
          titleSize: "large",
          title: hospPrimaryName(fastestTotal),
          subLine: bestSub,
          noteLine:
            savedMin > 0
              ? dict.fasterBy(formatDuration(savedMin, state.lang))
              : dict.similarToNearest,
          noteStyle: savedMin > 0 ? "green" : "neutral",
        };

    state.latestShareCardData = {
      mode: "rec",
      locationName: locDisplayName,
      updateTime: updateTimeStr,
      card1: card1Data,
      card2: card2Data,
    };

    const cfg = window.HKRadarSupportConfig || { enabled: false };
    if (cfg.enabled) {
      const paymeUrl = safeExternalUrl(cfg.paymeUrl);
      el.contextualTipText.textContent = dict.contextualTipText;
      if (paymeUrl) {
        el.contextualTipLink.href = paymeUrl;
        el.contextualTipLink.textContent = dict.contextualTipPayme;
        el.contextualTipLink.setAttribute("data-tip-mode", "payme");
      } else {
        el.contextualTipLink.href = "#supportSection";
        el.contextualTipLink.textContent = dict.contextualTipModal;
        el.contextualTipLink.setAttribute("data-tip-mode", "modal");
      }
      el.contextualTipBar.classList.remove("hidden");
    } else {
      el.contextualTipBar.classList.add("hidden");
    }

    el.postRecStrip.classList.remove("hidden");
  }

  function buildRecCardHtml({ badge, badgeClass, hospital, totalText, highlightNote, showSplitBar }) {
    const dict = t();
    const isEn = state.lang === "en";
    const status = hospital.status;
    const travelMin = hospital.travel.travelMinutes;
    const waitMin = hospital.t45p50Minutes || 0;
    const total = Math.max(1, travelMin + waitMin);
    const travelPct = Math.round((travelMin / total) * 100);
    const waitPct = 100 - travelPct;
    const waitStr = hospWaitText(hospital, "t45p50");
    const waitP95Str = hospWaitText(hospital, "t45p95");
    const districtLabel = isEn ? hospital.districtEn || hospital.districtTc : hospital.districtTc;

    return `
      <div class="rec-top">
        <span class="rec-badge ${badgeClass}">${escapeHtml(badge)}</span>
        <span class="status-pill status-${status.key}"><span class="dot"></span>${escapeHtml(waitStr)}</span>
      </div>
      <div class="rec-title-group">
        <h3>${escapeHtml(hospPrimaryName(hospital))}</h3>
        <p class="rec-en">${escapeHtml(hospSecondaryName(hospital))} · ${escapeHtml(districtLabel)}</p>
      </div>
      <p class="rec-highlight">${escapeHtml(highlightNote)}</p>

      <div class="rec-metrics">
        <div class="rec-metric">
          <span>${escapeHtml(dict.metricDist)}</span>
          <strong>${escapeHtml(dict.approxKm(hospital.travel.distanceKm.toFixed(1)))}</strong>
        </div>
        <div class="rec-metric">
          <span>${escapeHtml(dict.metricTravel)}</span>
          <strong>${escapeHtml(dict.approxDur(formatDuration(travelMin, state.lang)))}</strong>
        </div>
        <div class="rec-metric">
          <span>${escapeHtml(dict.metricWait)}</span>
          <strong class="text-${status.key}">${escapeHtml(waitStr)}</strong>
          <small class="rec-metric-sub">${escapeHtml(dict.recP95Short(waitP95Str))}</small>
        </div>
        <div class="rec-metric rec-metric-total">
          <span>${escapeHtml(dict.metricTotal)}</span>
          <strong>${escapeHtml(dict.approxDur(totalText))}</strong>
        </div>
      </div>

      ${
        showSplitBar
          ? `<div class="split-bar-wrap" aria-label="Travel vs Wait breakdown">
              <div class="split-bar">
                <span class="split-travel" style="width:${travelPct}%"></span>
                <span class="split-wait status-${status.key}" style="width:${waitPct}%"></span>
              </div>
              <div class="split-legend">
                <span>${escapeHtml(dict.splitTravelLegend(travelMin))}</span>
                <span>${escapeHtml(dict.splitWaitLegend(waitStr))}</span>
              </div>
            </div>`
          : ""
      }

      <div class="rec-actions">
        <a href="${mapsNavUrl(hospital)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" data-nav-hosp="${escapeHtml(hospital.code)}" data-nav-src="rec">
          ${escapeHtml(dict.navBtnShort)}
        </a>
        <a href="tel:${escapeHtml(hospital.tel.replace(/\s+/g, ""))}" class="btn btn-secondary btn-sm">
          📞 ${escapeHtml(hospital.tel)}
        </a>
      </div>
    `;
  }

  function getFilteredAndSorted(enriched) {
    const query = state.search.trim().toLowerCase();

    const filtered = enriched.filter((h) => {
      if (state.region !== "all" && h.region !== state.region) return false;
      if (state.status !== "all" && h.status.key !== state.status) return false;
      if (query) {
        const haystack = [
          h.nameTc,
          h.nameEn,
          h.districtTc,
          h.districtEn,
          h.clusterTc,
          h.clusterEn,
          h.addressTc,
          h.addressEn,
          h.regionTc,
          h.regionEn,
          ...(h.tags || []),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    const pinnedSet = new Set(state.pinnedCodes);
    const onCC = isUserOnCheungChau();
    const sorted = [...filtered].sort((a, b) => {
      const aPin = pinnedSet.has(a.code) ? 0 : 1;
      const bPin = pinnedSet.has(b.code) ? 0 : 1;
      if (aPin !== bPin) return aPin - bPin;
      if (!onCC && state.sortBy !== "distance") {
        const aFerry = Boolean(a.requiresFerry);
        const bFerry = Boolean(b.requiresFerry);
        if (aFerry !== bFerry) return aFerry ? 1 : -1;
      }
      if (state.sortBy === "distance" && a.travel && b.travel) {
        return a.travel.distanceKm - b.travel.distanceKm;
      }
      if (state.sortBy === "total" && a.travel && b.travel) {
        if (a.travel.ferryRequired !== b.travel.ferryRequired) {
          return a.travel.ferryRequired ? 1 : -1;
        }
        const ta = a.totalMinutes ?? 99999;
        const tb = b.totalMinutes ?? 99999;
        if (ta !== tb) return ta - tb;
      }
      const wa = a.t45p50Minutes ?? 99999;
      const wb = b.t45p50Minutes ?? 99999;
      if (wa !== wb) return wa - wb;
      const p95a = a.t45p95Minutes ?? 99999;
      const p95b = b.t45p95Minutes ?? 99999;
      if (p95a !== p95b) return p95a - p95b;
      const t3a = a.t3p50Minutes ?? 99999;
      const t3b = b.t3p50Minutes ?? 99999;
      if (t3a !== t3b) return t3a - t3b;
      if (a.travel && b.travel) return a.travel.distanceKm - b.travel.distanceKm;
      return hospPrimaryName(a).localeCompare(hospPrimaryName(b), state.lang === "en" ? "en" : "zh-HK");
    });

    return sorted;
  }

  function buildAlertBadges(hospital) {
    const dict = t();
    const badges = [];
    if (
      hospital.manageT1case === "不適用" ||
      (hospital.t1wt && hospital.t1wt.includes("搶救"))
    ) {
      badges.push(`<span class="alert-badge alert-critical">${escapeHtml(dict.alertT1Multi)}</span>`);
    } else if (hospital.manageT1case === "是") {
      badges.push(`<span class="alert-badge alert-t1">${escapeHtml(dict.alertT1)}</span>`);
    }

    if (
      hospital.manageT2case === "不適用" ||
      (hospital.t2wt && hospital.t2wt.includes("搶救"))
    ) {
      badges.push(`<span class="alert-badge alert-critical">${escapeHtml(dict.alertT2Multi)}</span>`);
    } else if (hospital.manageT2case === "是") {
      badges.push(`<span class="alert-badge alert-t2">${escapeHtml(dict.alertT2)}</span>`);
    }
    return badges.join("");
  }

  function renderHospitalGrid(enriched) {
    const dict = t();
    const isEn = state.lang === "en";
    const onCC = isUserOnCheungChau();
    const list = getFilteredAndSorted(enriched);

    el.resultsCountText.textContent = dict.resultsCount(list.length, enriched.length);

    if (list.length === 0) {
      el.hospitalGrid.innerHTML = "";
      el.emptyState.classList.remove("hidden");
      return;
    }

    el.emptyState.classList.add("hidden");

    el.hospitalGrid.innerHTML = list
      .map((h, index) => {
        const status = h.status;
        const pct =
          h.t45p50Minutes != null
            ? Math.min(100, Math.max(8, Math.round((h.t45p50Minutes / 360) * 100)))
            : 0;
        const alertHtml = buildAlertBadges(h);
        const telHref = h.tel.replace(/\s+/g, "");

        const regionLabel = isEn ? h.regionEn || h.regionTc : h.regionTc;
        const districtLabel = isEn ? h.districtEn || h.districtTc : h.districtTc;
        const clusterLabel = isEn ? h.clusterEn || h.clusterTc : h.clusterTc;
        const addressLabel = isEn ? h.addressEn || h.addressTc : h.addressTc;

        const t45p50Str = hospWaitText(h, "t45p50");
        const t45p95Str = hospWaitText(h, "t45p95");
        const t1Str = hospWaitText(h, "t1wt");
        const t2Str = hospWaitText(h, "t2wt");
        const t3p50Str = hospWaitText(h, "t3p50");
        const t3p95Str = hospWaitText(h, "t3p95");

        let distanceHtml = "";
        if (h.travel) {
          const totalText =
            h.totalMinutes != null ? formatDuration(h.totalMinutes, state.lang) : "--";
          const travelNote = isEn ? h.travel.noteEn : h.travel.note;
          distanceHtml = `
            <div class="distance-row ${h.travel.ferryRequired ? "is-ferry" : ""}">
              <div class="dist-item">
                <span>${escapeHtml(dict.cardDistLabel)}</span>
                <strong>${escapeHtml(dict.approxKm(h.travel.distanceKm.toFixed(1)))}</strong>
              </div>
              <div class="dist-item">
                <span>${escapeHtml(
                  h.travel.ferryRequired ? dict.cardFerryLabel : dict.cardTravelLabel
                )}</span>
                <strong>${escapeHtml(dict.approxDur(formatDuration(h.travel.travelMinutes, state.lang)))}</strong>
              </div>
              <div class="dist-item">
                <span>${escapeHtml(dict.cardTotalLabel)}</span>
                <strong>${escapeHtml(dict.approxDur(totalText))}</strong>
              </div>
            </div>
            ${
              travelNote
                ? `<div class="travel-note">${h.travel.ferryRequired ? "⛴️" : "🚘"} ${escapeHtml(
                    travelNote
                  )}</div>`
                : ""
            }
          `;
        }

        const isPinned = state.pinnedCodes.includes(h.code);
        const existingAlert = window.HKRadarAlerts ? window.HKRadarAlerts.getAlertFor(h.code) : null;
        const alertBtnText = existingAlert ? dict.alertBtnActive(fmtThrHrs(existingAlert.thresholdMin)) : "";
        const trend = window.HKRadarHistory
          ? window.HKRadarHistory.getHospitalTrend(h.code, h.t45p50Minutes)
          : null;

        let compBadgeHtml = "";
        if (trend && trend.comparison) {
          const absH = window.HKRadarHistory.formatHoursNum(Math.abs(trend.diffMin));
          if (trend.comparison === "quieter") {
            compBadgeHtml = `<span class="hist-comp-pill is-quiet">↓ ${escapeHtml(dict.histQuieterBy(absH))}</span>`;
          } else if (trend.comparison === "busier") {
            compBadgeHtml = `<span class="hist-comp-pill is-busy">↑ ${escapeHtml(dict.histBusierBy(absH))}</span>`;
          } else {
            compBadgeHtml = `<span class="hist-comp-pill is-normal">${escapeHtml(dict.histSameAsUsual)}</span>`;
          }
        }

        let sparkRowHtml = "";
        if (trend && trend.points.length >= 2) {
          const dirLabel =
            trend.direction === "up"
              ? dict.histDirUp
              : trend.direction === "down"
              ? dict.histDirDown
              : dict.histDirFlat;
          const minH = window.HKRadarHistory.formatHoursNum(trend.minMin);
          const maxH = window.HKRadarHistory.formatHoursNum(trend.maxMin);
          const sparkSvg = window.HKRadarHistory.buildSparklineSvg(trend.points, status.key);
          sparkRowHtml = `
            <button type="button" class="card-spark-row" data-open-history="${escapeHtml(h.code)}" aria-label="${escapeHtml(hospPrimaryName(h))} ${escapeHtml(dict.histSparkLabel)}">
              <div class="spark-meta">
                <span class="trend-dir is-${trend.direction}">${escapeHtml(dirLabel)}</span>
                <small>${escapeHtml(minH)}–${escapeHtml(maxH)}h</small>
              </div>
              <div class="spark-graphic">${sparkSvg}</div>
              <span class="spark-cta">${escapeHtml(dict.histViewBtn)} ›</span>
            </button>
          `;
        }

        return `
          <article class="hospital-card status-${status.key}${isPinned ? " is-pinned" : ""}" data-code="${escapeHtml(h.code)}">
            <div class="card-accent"></div>
            <div class="card-body">
              <div class="card-top">
                <div class="rank-and-region">
                  <button type="button" class="pin-btn ${isPinned ? "is-pinned" : ""}" data-pin-hosp="${escapeHtml(h.code)}" aria-pressed="${isPinned}" title="${escapeHtml(isPinned ? dict.pinTitleRemove : dict.pinTitleAdd)}" aria-label="${escapeHtml(isPinned ? dict.pinTitleRemove : dict.pinTitleAdd)}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="${isPinned ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></button>
                  <button type="button" class="alert-btn ${existingAlert ? "is-active" : ""}" data-alert-hosp="${escapeHtml(h.code)}" title="${escapeHtml(dict.alertBtnTitle)}" aria-label="${escapeHtml(dict.alertBtnTitle)}"><span aria-hidden="true">${existingAlert ? "🔔" : "🔕"}</span>${alertBtnText ? `<span class="alert-btn-txt">${escapeHtml(alertBtnText)}</span>` : ""}</button>
                  <span class="rank-badge">#${index + 1}</span>
                  ${isPinned ? `<span class="pinned-tag">${escapeHtml(dict.pinnedTag)}</span>` : ""}
                  ${h.requiresFerry && !onCC ? `<span class="ferry-tag">${escapeHtml(dict.ferryOnlyTag)}</span>` : ""}
                  <span class="region-tag">${escapeHtml(regionLabel)} · ${escapeHtml(districtLabel)}</span>
                </div>
                <span class="status-pill status-${status.key}">
                  <span class="dot"></span>${escapeHtml(status.label)}
                </span>
              </div>

              <div class="hosp-heading">
                <h3>${escapeHtml(hospPrimaryName(h))}</h3>
                <p class="hosp-en">${escapeHtml(hospSecondaryName(h))}</p>
                <p class="hosp-cluster">${escapeHtml(clusterLabel)}</p>
              </div>

              ${alertHtml ? `<div class="alert-row">${alertHtml}</div>` : ""}

              <div class="wait-hero">
                <div class="wait-main">
                  <span class="wait-label">${escapeHtml(dict.waitT45Label)}</span>
                  <div class="wait-numbers">
                    <strong class="wait-big text-${status.key}">${escapeHtml(t45p50Str)}</strong>
                    <span class="wait-sub">${escapeHtml(dict.waitMedianSub)}</span>
                  </div>
                </div>
                <div class="wait-p95">
                  <span class="p95-label">${escapeHtml(dict.waitP95Label)}</span>
                  <strong>${escapeHtml(dict.waitP95Val(t45p95Str))}</strong>
                </div>
              </div>

              <div class="wait-meter" aria-hidden="true">
                <div class="wait-meter-fill status-${status.key}" style="width: ${pct}%"></div>
              </div>

              ${compBadgeHtml ? `<div class="wait-comp-row">${compBadgeHtml}</div>` : ""}
              ${sparkRowHtml}

              <div class="triage-mini-grid">
                <div class="triage-cell">
                  <span class="triage-title">${escapeHtml(dict.triageT1)}</span>
                  <strong>${escapeHtml(t1Str)}</strong>
                </div>
                <div class="triage-cell">
                  <span class="triage-title">${escapeHtml(dict.triageT2)}</span>
                  <strong>${escapeHtml(t2Str)}</strong>
                </div>
                <div class="triage-cell">
                  <span class="triage-title">${escapeHtml(dict.triageT3)}</span>
                  <strong>${escapeHtml(t3p50Str)}</strong>
                  <small>${escapeHtml(dict.triageT3Most(t3p95Str))}</small>
                </div>
              </div>

              ${distanceHtml}

              <div class="hosp-meta">
                <div class="meta-line">
                  <span class="meta-icon" aria-hidden="true">📍</span>
                  <span>${escapeHtml(addressLabel)}</span>
                </div>
                <div class="meta-line">
                  <span class="meta-icon" aria-hidden="true">📞</span>
                  <a href="tel:${escapeHtml(telHref)}" class="tel-link">${escapeHtml(h.tel)}</a>
                  <button type="button" class="copy-tel-btn" data-tel="${escapeHtml(
                    h.tel
                  )}" data-hosp="${escapeHtml(hospPrimaryName(h))}" title="${escapeHtml(
          dict.copyTitle
        )}">${escapeHtml(dict.copyBtn)}</button>
                </div>
              </div>

              <div class="card-footer-actions">
                <a href="${mapsNavUrl(h)}" target="_blank" rel="noopener noreferrer" class="btn btn-map" data-nav-hosp="${escapeHtml(h.code)}" data-nav-src="card">
                  ${escapeHtml(dict.navBtnShort)}
                </a>
                <button type="button" class="btn btn-secondary btn-focus-map" data-focus-map="${escapeHtml(
                  h.code
                )}">
                  ${escapeHtml(dict.focusMapBtn)}
                </button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function syncFilterUI() {
    el.regionTabs.forEach((btn) => {
      const active = btn.dataset.region === state.region;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });

    el.statusPills.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.status === state.status);
    });
  }

  function syncMap(filteredList, fitMode) {
    if (!RadarMap) return;
    RadarMap.render({
      lang: state.lang,
      hospitals: filteredList,
      userLocation: state.userLocation,
      nearestCode: state.nearestCode,
      fastestCode: state.fastestCode,
      formatDuration,
      escapeHtml,
      mapsNavUrl,
    });
    if (fitMode === "near" && state.userLocation) {
      RadarMap.fitNearUser();
    } else if (fitMode === "visible") {
      RadarMap.fitVisible(filteredList, state.userLocation);
    } else if (fitMode === "all") {
      RadarMap.fitAllHK();
    }
  }

  function renderAll(fitMode) {
    syncFilterUI();
    const enriched = enrichHospitals();
    renderStatusHeader(enriched);
    renderLocationSection(enriched);
    const filteredList = getFilteredAndSorted(enriched);
    renderHospitalGrid(enriched);

    let effectiveFit = fitMode;
    if (!effectiveFit && !state.hasAutoFittedInitial && filteredList.length > 0) {
      state.hasAutoFittedInitial = true;
      if (state.userLocation) {
        effectiveFit = "near";
      } else if (state.region !== "all") {
        effectiveFit = "visible";
      } else {
        effectiveFit = "all";
      }
    }
    syncMap(filteredList, effectiveFit);
  }

  function setDistrictLocation(districtId) {
    const dist = DISTRICT_BY_ID[districtId];
    if (!dist) return;
    state.userLocation = {
      type: "district",
      id: dist.id,
      name: dist.name,
      nameEn: dist.nameEn,
      region: dist.region,
      isCheungChau: Boolean(dist.isCheungChau),
      lat: dist.lat,
      lng: dist.lng,
    };
    saveLocation(state.userLocation);
  }

  function bindEvents() {
    el.langToggle.addEventListener("click", () => {
      setLanguage(state.lang === "zh" ? "en" : "zh");
    });

    el.themeToggle.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark");
    });

    el.refreshBtn.addEventListener("click", () => {
      fetchWaitTimes(true);
    });

    el.retryBtn.addEventListener("click", () => {
      fetchWaitTimes(true);
    });

    el.regionTabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.region = btn.dataset.region;
        localStorage.setItem(STORAGE_KEYS.REGION, state.region);
        renderAll(state.region === "all" && !state.userLocation ? "all" : "visible");
      });
    });

    el.statusPills.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.status = btn.dataset.status;
        renderAll("visible");
      });
    });

    el.searchInput.addEventListener("input", (e) => {
      state.search = e.target.value;
      const enriched = enrichHospitals();
      renderHospitalGrid(enriched);
      syncMap(getFilteredAndSorted(enriched));
    });

    el.sortSelect.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      renderHospitalGrid(enrichHospitals());
    });

    el.districtSelect.addEventListener("change", (e) => {
      const id = e.target.value;
      hideAddressSuggestions();
      if (el.addressInput) el.addressInput.value = "";
      if (!id) {
        state.userLocation = null;
        saveLocation(null);
        syncUrlParams();
        renderAll("all");
      } else {
        trackEvent(`event/district-select/${id}`, `Select district ${id}`);
        setDistrictLocation(id);
        syncUrlParams();
        renderAll("near");
      }
    });

    el.quickDistricts.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip-btn");
      if (!btn) return;
      hideAddressSuggestions();
      if (el.addressInput) el.addressInput.value = "";
      const id = btn.dataset.district;
      trackEvent(`event/district-select/${id}`, `Quick district ${id}`);
      setDistrictLocation(id);
      syncUrlParams();
      renderAll("near");
    });

    if (el.addressInput && el.addressSearchBtn && el.addressSuggestions) {
      el.addressInput.addEventListener("input", (e) => {
        const val = (e.target.value || "").trim();
        clearTimeout(addrDebounceTimer);
        if (val.length < 2) {
          hideAddressSuggestions();
          return;
        }
        addrDebounceTimer = setTimeout(() => {
          runAddressLookup(val, false);
        }, 380);
      });

      el.addressInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          clearTimeout(addrDebounceTimer);
          const val = (el.addressInput.value || "").trim();
          if (val.length >= 2) runAddressLookup(val, true);
        } else if (e.key === "Escape") {
          hideAddressSuggestions();
        }
      });

      el.addressSearchBtn.addEventListener("click", () => {
        clearTimeout(addrDebounceTimer);
        const val = (el.addressInput.value || "").trim();
        if (val.length >= 2) runAddressLookup(val, true);
      });

      el.addressSuggestions.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-addr-idx]");
        if (!btn) return;
        const idx = parseInt(btn.getAttribute("data-addr-idx"), 10);
        const picked = lastAddressResults[idx];
        if (!picked) return;
        state.userLocation = {
          type: "address",
          name: picked.nameZh,
          nameEn: picked.nameEn,
          region: picked.region,
          lat: picked.lat,
          lng: picked.lng,
        };
        saveLocation(state.userLocation);
        syncUrlParams();
        trackEvent("event/address-search", "Address search selected");
        el.addressInput.value = state.lang === "en" ? picked.nameEn : picked.nameZh;
        hideAddressSuggestions();
        renderAll("near");
        showToast(t().toastAddressSet(state.lang === "en" ? picked.nameEn : picked.nameZh));
      });

      document.addEventListener("click", (e) => {
        if (el.addressSearchWrap && !el.addressSearchWrap.contains(e.target)) {
          hideAddressSuggestions();
        }
      });
    }

    el.topShareWhatsapp.addEventListener("click", () => {
      trackEvent("event/share-whatsapp-top", "Share WhatsApp (top)");
    });

    el.topShareCopy.addEventListener("click", () => {
      trackEvent("event/share-copy-top", "Share Copy Summary (top)");
      const text = state.topShareText || getCanonicalUrl();
      if (navigator.clipboard && text) {
        navigator.clipboard.writeText(text).then(
          () => showToast(t().toastCopiedShare),
          () => showToast(getCanonicalUrl())
        );
      } else {
        showToast(getCanonicalUrl());
      }
    });

    async function handleShareImage(btn, labelEl, cardData, shareText, eventName) {
      if (!window.HKRadarShareCard || !cardData) return;
      trackEvent(eventName, eventName);
      const origText = labelEl ? labelEl.textContent : "";
      if (btn) btn.disabled = true;
      if (labelEl) labelEl.textContent = t().shareImageGenerating;
      try {
        const res = await window.HKRadarShareCard.shareOrDownload(cardData, {
          lang: state.lang,
          shareText,
        });
        if (res === "downloaded") showToast(t().toastShareImgSaved);
        else if (res === "shared") showToast(t().toastShareImgDone);
      } catch (_e) {
        showToast(t().toastShareImgFail);
      } finally {
        if (btn) btn.disabled = false;
        if (labelEl) labelEl.textContent = origText;
      }
    }

    if (el.shareImageBtn) {
      el.shareImageBtn.addEventListener("click", () =>
        handleShareImage(
          el.shareImageBtn,
          el.shareImageLabel,
          state.latestShareCardData,
          state.latestShareText,
          "event/share-image"
        )
      );
    }

    if (el.topShareImageBtn) {
      el.topShareImageBtn.addEventListener("click", () =>
        handleShareImage(
          el.topShareImageBtn,
          el.topShareImgLabel,
          state.topShareCardData,
          state.topShareText,
          "event/share-image-top"
        )
      );
    }

    // Alerts UI bindings
    if (el.alertTopBtn) {
      el.alertTopBtn.addEventListener("click", () => {
        trackEvent("event/alert-open-modal", "Open alert modal (top)");
        openAlertModal();
      });
    }
    if (el.closeAlertModal) {
      el.closeAlertModal.addEventListener("click", closeAlertModal);
    }
    if (el.alertModal) {
      el.alertModal.addEventListener("click", (e) => {
        if (e.target === el.alertModal) {
          closeAlertModal();
          return;
        }
        const rmBtn = e.target.closest("[data-remove-alert]");
        if (rmBtn && window.HKRadarAlerts) {
          const code = rmBtn.getAttribute("data-remove-alert");
          const hosp = state.hospitals.find((h) => h.code === code);
          window.HKRadarAlerts.removeAlert(code);
          renderActiveAlertsUI();
          renderHospitalGrid(enrichHospitals());
          showToast(t().toastAlertRemoved(hosp ? hospPrimaryName(hosp) : code));
        }
      });
    }
    if (el.thresholdPills) {
      el.thresholdPills.addEventListener("click", (e) => {
        const pill = e.target.closest(".threshold-pill");
        if (!pill) return;
        state.selectedAlertThreshold = Number(pill.dataset.threshold);
        syncThresholdPillUI();
      });
    }
    if (el.saveAlertBtn) {
      el.saveAlertBtn.addEventListener("click", async () => {
        if (!window.HKRadarAlerts) return;
        const code = el.alertHospSelect.value;
        if (!code) return;
        const perm = await window.HKRadarAlerts.requestPermission();
        const mins = state.selectedAlertThreshold;
        const sound = el.alertSoundChk.checked;
        window.HKRadarAlerts.upsertAlert(code, mins, sound);
        trackEvent(`event/alert-set/${code}`, `Set alert ${code} <= ${mins}`);
        const hosp = state.hospitals.find((h) => h.code === code);
        const hName = hosp ? hospPrimaryName(hosp) : code;
        const hrs = fmtThrHrs(mins);
        renderActiveAlertsUI();
        renderHospitalGrid(enrichHospitals());
        showToast(
          perm === "granted"
            ? t().toastAlertSaved(hName, hrs)
            : t().toastAlertSavedNoPerm(hName, hrs)
        );
        // Immediate check in case hospital is already <= threshold right now
        window.HKRadarAlerts.evaluate(state.hospitals, {
          lang: state.lang,
          updateTime:
            state.lang === "en" ? state.updateTimeEn || state.updateTime : state.updateTime || state.updateTimeEn,
          onTriggered: (alert, h) => {
            state.triggeredAlertQueue.unshift({ alert, hospital: h });
            renderTriggeredAlertBanner();
          },
        });
        renderActiveAlertsUI();
      });
    }
    if (el.testAlertBtn) {
      el.testAlertBtn.addEventListener("click", async () => {
        if (!window.HKRadarAlerts) return;
        trackEvent("event/alert-test", "Test alert notification");
        const perm = await window.HKRadarAlerts.requestPermission();
        await window.HKRadarAlerts.testNotification(state.lang);
        showToast(perm === "granted" ? t().toastAlertTestOk : t().toastAlertTestDenied);
      });
    }
    if (el.activeAlertsBar) {
      el.activeAlertsBar.addEventListener("click", (e) => {
        const rmBtn = e.target.closest("[data-remove-alert]");
        if (rmBtn && window.HKRadarAlerts) {
          const code = rmBtn.getAttribute("data-remove-alert");
          const hosp = state.hospitals.find((h) => h.code === code);
          window.HKRadarAlerts.removeAlert(code);
          renderActiveAlertsUI();
          renderHospitalGrid(enrichHospitals());
          showToast(t().toastAlertRemoved(hosp ? hospPrimaryName(hosp) : code));
          return;
        }
        if (e.target.closest("#manageAlertsInlineBtn")) {
          openAlertModal();
        }
      });
    }
    if (el.triggeredAlertBanner) {
      el.triggeredAlertBanner.addEventListener("click", (e) => {
        if (e.target.closest("#dismissTriggeredAlertBtn")) {
          state.triggeredAlertQueue.shift();
          renderTriggeredAlertBanner();
        }
      });
    }

    el.shareWhatsappBtn.addEventListener("click", () => {
      trackEvent("event/share-whatsapp", "Share WhatsApp");
    });

    el.shareCopyBtn.addEventListener("click", () => {
      trackEvent("event/share-copy", "Share Copy Link");
      const text = state.latestShareText || getCanonicalUrl();
      if (navigator.clipboard && text) {
        navigator.clipboard.writeText(text).then(
          () => showToast(t().toastCopiedShare),
          () => showToast(getCanonicalUrl())
        );
      } else {
        showToast(getCanonicalUrl());
      }
    });

    el.contextualTipLink.addEventListener("click", (e) => {
      const mode = el.contextualTipLink.getAttribute("data-tip-mode");
      if (mode === "payme") {
        trackEvent("event/tip-contextual-payme", "Contextual PayMe tip click");
        return;
      }
      e.preventDefault();
      trackEvent("event/tip-open-modal", "Open support modal (contextual)");
      openSupportModal();
    });

    // Delegated tracking for all Google Maps external navigation links
    document.addEventListener("click", (e) => {
      const navLink = e.target.closest("a[data-nav-hosp]");
      if (navLink) {
        const code = navLink.getAttribute("data-nav-hosp");
        const src = navLink.getAttribute("data-nav-src") || "unknown";
        trackEvent(`event/nav-maps/${code}`, `Maps nav ${code} (${src})`);
      }
    });

    el.gpsBtn.addEventListener("click", () => {
      const dict = t();
      trackEvent("event/gps-click", "GPS button click");
      if (!navigator.geolocation) {
        showToast(dict.toastGpsUnsupported);
        return;
      }
      el.gpsBtn.disabled = true;
      el.gpsBtn.innerHTML = `<span>${escapeHtml(dict.gpsLocating)}</span>`;

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          el.gpsBtn.disabled = false;
          el.gpsBtn.innerHTML = `<span>${escapeHtml(t().gpsBtn)}</span>`;
          trackEvent("event/gps-success", "GPS success");
          state.userLocation = {
            type: "gps",
            name: "GPS 目前位置",
            nameEn: "GPS Current Location",
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          saveLocation(state.userLocation);
          syncUrlParams();
          renderAll("near");
          showToast(t().toastGpsOk);
        },
        (err) => {
          el.gpsBtn.disabled = false;
          el.gpsBtn.innerHTML = `<span>${escapeHtml(t().gpsBtn)}</span>`;
          if (err.code === 1) trackEvent("event/gps-denied", "GPS denied");
          showToast(err.code === 1 ? t().toastGpsDenied : t().toastGpsFail);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    });

    el.clearLocBtn.addEventListener("click", () => {
      state.userLocation = null;
      saveLocation(null);
      if (el.addressInput) el.addressInput.value = "";
      hideAddressSuggestions();
      syncUrlParams();
      renderAll("all");
    });

    el.resetFiltersBtn.addEventListener("click", () => {
      state.region = "all";
      state.status = "all";
      state.search = "";
      el.searchInput.value = "";
      localStorage.setItem(STORAGE_KEYS.REGION, "all");
      renderAll("all");
    });

    el.mapFitAllBtn.addEventListener("click", () => {
      if (state.mapCollapsed) expandMap();
      if (RadarMap) RadarMap.fitAllHK();
    });

    el.mapFitNearBtn.addEventListener("click", () => {
      if (state.mapCollapsed) expandMap();
      if (RadarMap) RadarMap.fitNearUser();
    });

    el.mapToggleBtn.addEventListener("click", () => {
      if (state.mapCollapsed) {
        expandMap();
      } else {
        state.mapCollapsed = true;
        el.mapBody.classList.add("hidden");
        el.mapToggleBtn.textContent = t().mapExpand;
        el.mapToggleBtn.setAttribute("aria-expanded", "false");
      }
    });

    el.supportTopBtn.addEventListener("click", () => {
      trackEvent("event/tip-open-modal", "Open support modal (top)");
      openSupportModal();
    });
    el.openSupportBtn.addEventListener("click", () => {
      trackEvent("event/tip-open-modal", "Open support modal (footer)");
      openSupportModal();
    });
    el.closeSupportModal.addEventListener("click", closeSupportModal);
    el.supportModal.addEventListener("click", (e) => {
      if (e.target === el.supportModal) {
        closeSupportModal();
        return;
      }
      const tipLink = e.target.closest("[data-track-tip]");
      if (tipLink) {
        const kind = tipLink.getAttribute("data-track-tip");
        trackEvent(`event/tip-${kind}-click`, `Tip ${kind} link click`);
      }
      const copyPaymeBtn = e.target.closest("[data-copy-payme]");
      if (copyPaymeBtn) {
        trackEvent("event/tip-payme-copy", "Copy PayMe PayLink");
        const val = copyPaymeBtn.getAttribute("data-copy-payme");
        if (navigator.clipboard && val) {
          navigator.clipboard.writeText(val).then(
            () => showToast(t().toastCopiedPayme),
            () => showToast(val)
          );
        } else if (val) {
          showToast(val);
        }
        return;
      }

      const copyFpsBtn = e.target.closest("[data-copy-fps]");
      if (copyFpsBtn) {
        trackEvent("event/tip-fps-copy", "Copy FPS ID");
        const val = copyFpsBtn.getAttribute("data-copy-fps");
        if (navigator.clipboard && val) {
          navigator.clipboard.writeText(val).then(
            () => showToast(t().toastCopiedFps(val)),
            () => showToast(val)
          );
        } else if (val) {
          showToast(val);
        }
      }
    });

    el.pwaInstallBtn.addEventListener("click", () => {
      trackEvent("event/pwa-install-click", "PWA install prompt click");
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice
          .then((choice) => {
            if (choice && choice.outcome === "accepted") {
              trackEvent("event/pwa-install-accepted", "PWA install accepted");
            }
            deferredInstallPrompt = null;
            el.pwaInstallBanner.classList.add("hidden");
          })
          .catch(() => {
            el.pwaInstallBanner.classList.add("hidden");
          });
      } else {
        localStorage.setItem(STORAGE_KEYS.PWA_DISMISSED, "1");
        el.pwaInstallBanner.classList.add("hidden");
      }
    });

    el.pwaDismissBtn.addEventListener("click", () => {
      trackEvent("event/pwa-install-dismiss", "PWA install prompt dismissed");
      localStorage.setItem(STORAGE_KEYS.PWA_DISMISSED, "1");
      el.pwaInstallBanner.classList.add("hidden");
    });
    el.closeHistoryModal.addEventListener("click", closeHistoryModal);
    el.historyModal.addEventListener("click", (e) => {
      if (e.target === el.historyModal) closeHistoryModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !el.supportModal.classList.contains("hidden")) {
        closeSupportModal();
      }
      if (e.key === "Escape" && !el.historyModal.classList.contains("hidden")) {
        closeHistoryModal();
      }
      if (e.key === "Escape" && el.alertModal && !el.alertModal.classList.contains("hidden")) {
        closeAlertModal();
      }
    });

    el.hospitalGrid.addEventListener("click", (e) => {
      const alertBtn = e.target.closest("[data-alert-hosp]");
      if (alertBtn) {
        const code = alertBtn.getAttribute("data-alert-hosp");
        trackEvent(`event/alert-open-card/${code}`, `Open alert modal ${code}`);
        openAlertModal(code);
        return;
      }

      const pinBtn = e.target.closest("[data-pin-hosp]");
      if (pinBtn) {
        const code = pinBtn.getAttribute("data-pin-hosp");
        const hosp = state.hospitals.find((h) => h.code === code);
        const idx = state.pinnedCodes.indexOf(code);
        if (idx >= 0) {
          state.pinnedCodes.splice(idx, 1);
          savePinnedCodes(state.pinnedCodes);
          trackEvent(`event/pin-hospital/${code}`, `Unpin ${code}`);
          showToast(t().pinnedToastRemove(hosp ? hospPrimaryName(hosp) : code));
        } else {
          state.pinnedCodes.push(code);
          savePinnedCodes(state.pinnedCodes);
          trackEvent(`event/pin-hospital/${code}`, `Pin ${code}`);
          showToast(t().pinnedToastAdd(hosp ? hospPrimaryName(hosp) : code));
        }
        renderHospitalGrid(enrichHospitals());
        return;
      }

      const histBtn = e.target.closest("[data-open-history]");
      if (histBtn) {
        const code = histBtn.getAttribute("data-open-history");
        trackEvent(`event/history-open/${code}`, `Open trend chart ${code}`);
        openHistoryModal(code);
        return;
      }

      const focusBtn = e.target.closest("[data-focus-map]");
      if (focusBtn) {
        const code = focusBtn.getAttribute("data-focus-map");
        if (state.mapCollapsed) expandMap();
        el.mapSection.scrollIntoView({ behavior: "smooth", block: "center" });
        if (RadarMap) RadarMap.focusHospital(code);
        return;
      }

      const btn = e.target.closest(".copy-tel-btn");
      if (!btn) return;
      const tel = btn.dataset.tel;
      const hosp = btn.dataset.hosp;
      if (navigator.clipboard && tel) {
        navigator.clipboard.writeText(tel).then(
          () => showToast(t().toastCopied(hosp, tel)),
          () => showToast(t().toastTel(tel))
        );
      } else {
        showToast(t().toastTel(tel));
      }
    });
  }

  function hideAddressSuggestions() {
    if (!el.addressSuggestions) return;
    el.addressSuggestions.classList.add("hidden");
    el.addressSuggestions.innerHTML = "";
  }

  function parseAlsSuggestions(json, explicitSubmit) {
    const rawList = Array.isArray(json?.SuggestedAddress) ? json.SuggestedAddress : [];
    const seen = new Set();
    const minScore = 58;
    const out = [];

    for (const entry of rawList) {
      const prem = entry?.Address?.PremisesAddress;
      if (!prem) continue;
      const score = parseFloat(entry?.ValidationInformation?.Score || "0");
      if (Number.isFinite(score) && score < minScore) {
        continue;
      }

      const geoRaw = prem.GeospatialInformation;
      const geo = Array.isArray(geoRaw) ? geoRaw[0] : geoRaw;
      const lat = parseFloat(geo?.Latitude);
      const lng = parseFloat(geo?.Longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      const chi = prem.ChiPremisesAddress || {};
      const eng = prem.EngPremisesAddress || {};
      const chiBldg = (chi.BuildingName || "").trim();
      const chiEstate = (chi.ChiEstate?.EstateName || "").trim();
      const chiStreet = (chi.ChiStreet?.StreetName || "").trim();
      const chiNo = (chi.ChiStreet?.BuildingNoFrom || "").trim();
      const chiDistrict = (chi.ChiDistrict?.DcDistrict || "").trim();

      const engBldg = (eng.BuildingName || "").trim();
      const engEstate = (eng.EngEstate?.EstateName || "").trim();
      const engStreet = (eng.EngStreet?.StreetName || "").trim();
      const engNo = (eng.EngStreet?.BuildingNoFrom || "").trim();
      const engDistrict = (eng.EngDistrict?.DcDistrict || "").trim();

      const nameZh =
        chiBldg ||
        chiEstate ||
        (chiStreet ? `${chiStreet}${chiNo ? ` ${chiNo} 號` : ""}` : "") ||
        engBldg ||
        engEstate;
      const nameEn =
        engBldg ||
        engEstate ||
        (engStreet ? `${engNo ? `${engNo} ` : ""}${engStreet}` : "") ||
        nameZh;
      if (!nameZh) continue;

      const subPartsZh = [];
      if (chiEstate && chiEstate !== nameZh) subPartsZh.push(chiEstate);
      if (chiStreet) {
        const st = `${chiStreet}${chiNo ? ` ${chiNo} 號` : ""}`;
        if (st !== nameZh) subPartsZh.push(st);
      }
      if (chiDistrict) subPartsZh.push(chiDistrict);

      const subPartsEn = [];
      if (engEstate && engEstate !== nameEn) subPartsEn.push(engEstate);
      if (engStreet) {
        const st = `${engNo ? `${engNo} ` : ""}${engStreet}`;
        if (st !== nameEn) subPartsEn.push(st);
      }
      if (engDistrict) subPartsEn.push(engDistrict);

      const regCode = (eng.Region || "").toUpperCase();
      const region = regCode === "HK" ? "hk" : regCode === "KLN" ? "kln" : "nt";
      const dedupKey = `${nameZh}|${chiDistrict}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      out.push({
        nameZh,
        nameEn,
        subZh: subPartsZh.join(" · "),
        subEn: subPartsEn.join(" · "),
        region,
        lat,
        lng,
      });
      if (out.length >= 5) break;
    }

    return out;
  }

  function runAddressLookup(rawQuery, explicitSubmit) {
    if (!el.addressSuggestions) return;
    const dict = t();
    if (addrAbortController) {
      addrAbortController.abort();
    }
    addrAbortController = new AbortController();

    el.addressSuggestions.innerHTML = `<div class="address-status-msg">${escapeHtml(dict.addressSearching)}</div>`;
    el.addressSuggestions.classList.remove("hidden");

    const url = `${ALS_LOOKUP_URL}?q=${encodeURIComponent(rawQuery)}&n=6`;
    fetch(url, {
      headers: { Accept: "application/json" },
      signal: addrAbortController.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`ALS HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        const items = parseAlsSuggestions(json, explicitSubmit);
        lastAddressResults = items;
        if (items.length === 0) {
          el.addressSuggestions.innerHTML = `<div class="address-status-msg">${escapeHtml(dict.addressNotFound)}</div>`;
          return;
        }
        const isEn = state.lang === "en";
        const rowsHtml = items
          .map(
            (item, idx) => `
              <button type="button" class="address-item" role="option" data-addr-idx="${idx}">
                <span class="address-item-title">${escapeHtml(isEn ? item.nameEn : item.nameZh)}</span>
                <span class="address-item-sub">${escapeHtml(isEn ? item.subEn : item.subZh)}</span>
              </button>
            `
          )
          .join("");
        el.addressSuggestions.innerHTML = `${rowsHtml}<div class="address-credit">${escapeHtml(dict.addressFooterNote)}</div>`;
      })
      .catch((err) => {
        if (err && err.name === "AbortError") return;
        el.addressSuggestions.innerHTML = `<div class="address-status-msg">${escapeHtml(dict.addressError)}</div>`;
      });
  }

  function expandMap() {
    state.mapCollapsed = false;
    el.mapBody.classList.remove("hidden");
    el.mapToggleBtn.textContent = t().mapCollapse;
    el.mapToggleBtn.setAttribute("aria-expanded", "true");
    if (RadarMap) RadarMap.invalidateSize();
  }

  function jumpToHospitalCard(code) {
    const card = el.hospitalGrid.querySelector(`[data-code="${code}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.remove("is-highlighted");
    void card.offsetWidth;
    card.classList.add("is-highlighted");
    setTimeout(() => card.classList.remove("is-highlighted"), 1800);
  }

  function applyQueryParams() {
    const params = new URLSearchParams(window.location.search);
    const langParam = params.get("lang");
    if (langParam === "en" || langParam === "zh") {
      state.lang = langParam;
    }
    const themeParam = params.get("theme");
    if (themeParam === "dark" || themeParam === "light") {
      state.theme = themeParam;
    }
    const regionParam = params.get("region");
    if (regionParam && ["all", "hk", "kln", "nt"].includes(regionParam)) {
      state.region = regionParam;
    }
    const districtParam = params.get("district");
    if (districtParam && DISTRICT_BY_ID[districtParam]) {
      setDistrictLocation(districtParam);
    }
    if (params.get("support") === "1") {
      state.openSupportOnLoad = true;
    }
    if (params.get("pwa_prompt") === "1") {
      state.forcePwaPrompt = true;
    }
  }

  function isStandalonePwa() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function updatePwaBannerCopy() {
    if (!el.pwaInstallBanner) return;
    const dict = t();
    el.pwaInstallTitle.textContent = dict.pwaTitle;
    if (deferredInstallPrompt) {
      el.pwaInstallDesc.textContent = dict.pwaDescAndroid;
      el.pwaInstallBtn.textContent = dict.pwaBtnInstall;
    } else if (isIosDevice) {
      el.pwaInstallDesc.textContent = dict.pwaDescIos;
      el.pwaInstallBtn.textContent = dict.pwaBtnGotIt;
    } else {
      el.pwaInstallDesc.textContent = dict.pwaDescAndroid;
      el.pwaInstallBtn.textContent = dict.pwaBtnGotIt;
    }
  }

  function isMobileOrTablet() {
    const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
    return Boolean(coarse || mobileUa);
  }

  function maybeShowPwaPrompt() {
    if (!el.pwaInstallBanner) return;
    if (!state.forcePwaPrompt) {
      if (!isMobileOrTablet()) return;
      if (isStandalonePwa()) return;
      if (localStorage.getItem(STORAGE_KEYS.PWA_DISMISSED) === "1") return;
      const visits = parseInt(localStorage.getItem(STORAGE_KEYS.VISITS) || "0", 10);
      if (visits < 2) return;
      if (!deferredInstallPrompt && !isIosDevice) return;
    }
    updatePwaBannerCopy();
    el.pwaInstallBanner.classList.remove("hidden");
  }

  function initPwa() {
    if ("serviceWorker" in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloading = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || reloading) return;
        reloading = true;
        showToast(t().swUpdatedToast);
        setTimeout(() => window.location.reload(), 650);
      });
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {
          // ignore SW registration failure in restricted environments
        });
      });
    }

    try {
      if (!sessionStorage.getItem(SESSION_VISIT_KEY)) {
        sessionStorage.setItem(SESSION_VISIT_KEY, "1");
        const prev = parseInt(localStorage.getItem(STORAGE_KEYS.VISITS) || "0", 10);
        const next = Number.isFinite(prev) ? prev + 1 : 1;
        localStorage.setItem(STORAGE_KEYS.VISITS, String(next));
      }
    } catch (_e) {
      // ignore storage errors
    }

    const ua = navigator.userAgent || "";
    isIosDevice = /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      maybeShowPwaPrompt();
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      if (el.pwaInstallBanner) el.pwaInstallBanner.classList.add("hidden");
    });

    if (state.forcePwaPrompt || isIosDevice) {
      maybeShowPwaPrompt();
    }
  }

  function init() {
    applyQueryParams();
    initAnalytics();
    applyTheme(state.theme);
    applyStaticLanguage();
    if (RadarMap) {
      RadarMap.init("aeMap", {
        lang: state.lang,
        onCardJump: jumpToHospitalCard,
        onTileWarning: () => {
          el.mapWarning.textContent = t().mapTileWarning;
          el.mapWarning.classList.remove("hidden");
        },
      });
    }
    bindEvents();
    initPwa();
    renderActiveAlertsUI();
    if (state.openSupportOnLoad && window.HKRadarSupportConfig?.enabled) {
      openSupportModal();
    }
    startCountdown();
    fetchWaitTimes(false);
    if (window.HKRadarHistory) {
      window.HKRadarHistory.load(false).then(() => {
        if (state.hospitals.length > 0) {
          const enriched = enrichHospitals();
          renderHistoryStatusBar(enriched);
          renderHospitalGrid(enriched);
        }
      });
    }
  }

  init();
})();
