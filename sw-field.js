/* McKimm Field — Service Worker
   Offline-first caching for the single-file app. */
const CACHE = "mckimm-field-v73";
const APP_SHELL = [
  "./",
  "./McKimm-Field.html",
  "./manifest-field.json",
  "./icon-192.png",
  "./icon-512.png",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(APP_SHELL).catch(err => {
      // Best-effort: cache what we can, ignore CDN failures
      console.warn("Some cache adds failed:", err);
    }))
  );
  /* 8 Dec 2026: McKimm Pivot (sw.js) and McKimm Field (sw-field.js) share one service-worker slot on this site. If both apps were open
     in the same browser, each one took the slot from the other, the page reloaded, and they kept doing it every second. A new worker
     now only takes over straight away when it is an update of the one already running; if the other app's worker is running it waits
     its turn (it takes over later, when the apps are closed), so the two no longer fight. */
  const running = self.registration && self.registration.active;
  if (!running || running.scriptURL === self.location.href) self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  // Network-first for HTML so updates flow through
  // Network-first for HTML and the app's own JS (it changes during active development);
  // cache-first stays for CDN libs, icons, manifest.
  if (req.destination === "document" || req.url.endsWith(".html") || (req.url.endsWith(".js") || req.url.endsWith(".json")) && req.url.startsWith(self.location.origin)) {
    e.respondWith(
      // no-store: bypass the browser's own HTTP cache too, not just this
      // service worker's Cache Storage \u2014 otherwise a "network-first"
      // fetch can still resolve from a stale disk-cached response.
      fetch(req, { cache: "no-store" }).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }
  // Cache-first for everything else
  e.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }))
  );
});
