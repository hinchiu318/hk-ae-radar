/**
 * HK A&E Waiting Time Radar — Service Worker
 *
 * Caching policy:
 * - Medical live data (HA Open Data, /api/*), historical JSON (raw.githubusercontent.com),
 *   analytics (GoatCounter), and map tiles ALWAYS bypass the cache so users never receive
 *   stale waiting times.
 * - Page navigations use Network-First with cached app-shell fallback.
 * - Same-origin static assets (CSS/JS/icons/vendor) use Stale-While-Revalidate.
 */

const CACHE_NAME = "hk-ae-radar-v11";
const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css?v=20270102d",
  "./app.js?v=20270102d",
  "./alerts.js?v=20270102d",
  "./share-card.js?v=20270102d",
  "./history.js?v=20270102d",
  "./hospitals.js?v=20270102d",
  "./map.js?v=20270102d",
  "./support-config.js?v=20270102d",
  "./manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/favicon-32.png",
  "./vendor/leaflet/leaflet.css",
  "./vendor/leaflet/leaflet.js",
];

function shouldBypassCache(url) {
  const host = url.hostname.toLowerCase();
  const path = url.pathname.toLowerCase();

  if (host.includes("ha.org.hk")) return true;
  if (host.includes("als.gov.hk")) return true;
  if (host.includes("raw.githubusercontent.com")) return true;
  if (host.includes("gc.zgo.at") || host.includes("goatcounter.com")) return true;
  if (host.includes("hkmapservice.gov.hk")) return true;
  if (path.endsWith("/api/aedwt") || path.endsWith("/api/health") || path.includes("/api/")) {
    return true;
  }
  return false;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(PRECACHE_ASSETS.map((asset) => cache.add(asset)))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_err) {
    return;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Never cache live HA waiting times, history JSON, API endpoints, analytics, or map tiles
  if (shouldBypassCache(url)) {
    return;
  }

  // Network-First for navigations (HTML app shell)
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((response) => {
          if (response && response.ok && url.origin === self.location.origin) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(req)
            .then((cached) => cached || caches.match("./index.html") || caches.match("./"))
        )
    );
    return;
  }

  // Stale-While-Revalidate for same-origin static assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow("./");
        }
        return undefined;
      })
  );
});
