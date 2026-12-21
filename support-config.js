/**
 * 網站設定與自願打賞設定檔（Site & Voluntary Tip Configuration）
 *
 * 只需喺下面填入你嘅真實收款連結、FPS 識別碼或 QR Code 圖片路徑，
 * 頁面會自動隱藏未填寫嘅項目同「設定提示」，即時切換為正式打賞介面！
 *
 * QR Code 圖片可放於 static/assets/ 資料夾，例如：
 *   paymeQrImage: "./assets/payme-qr.png"
 *   fpsQrImage: "./assets/fps-qr.png"
 */

window.HKRadarSiteConfig = {
  canonicalUrl: "https://hinchiu318.github.io/hk-ae-radar/",
  // GoatCounter 匿名統計（零 Cookies，唔收集個人資料）
  // 去 https://www.goatcounter.com 免費開帳號後，將你嘅代碼填入下面（例如 "hk-ae-radar"）即可自動啟用
  goatcounterCode: "hk-ae-radar",
  trackLocalhost: false,
};

window.HKRadarSupportConfig = {
  enabled: true,

  // 開發者署名（可選）
  developerNameZh: "香港獨立開發者",
  developerNameEn: "HK Indie Developer",

  // Buy Me a Coffee / Ko-fi（信用卡 / Apple Pay / Google Pay）
  buyMeACoffeeUrl: "", // 例如 "https://buymeacoffee.com/yourname"
  kofiUrl: "",         // 例如 "https://ko-fi.com/yourname"

  // PayMe（個人 PayLink 或 QR Code 圖片）
  paymeUrl: "https://payme.hsbc/hinchiu318",
  paymeQrImage: "",    // 如想加掃描 QR Code，可把 PayMe QR 截圖放於 static/assets/payme-qr.png 並填入 "./assets/payme-qr.png"

  // 轉數快 FPS（FPS ID / 電話 / 電郵 或 QR Code 圖片）
  fpsId: "",           // 例如 "168888888" 或 "you@example.com"
  fpsAccountName: "",  // 例如 "CHAN T** H**"（方便用戶核對收款名）
  fpsQrImage: "",      // 例如 "./assets/fps-qr.png"
};
