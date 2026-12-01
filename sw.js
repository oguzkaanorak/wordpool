// WordPool service worker: uygulama dosyalarını önbelleğe alır, internet yokken de açılır.
// Dosyalar değişince CACHE adını artır (ör. wordpool-v4).
const CACHE = "wordpool-v3";
const APP_FILES = [
  "./",
  "index.html",
  "style.css?v=3",
  "app.js?v=3",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // Sözlük/çeviri API'leri ve diğer siteler her zaman internetten gelsin
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  // Önce internet (güncel sürüm), bağlantı yoksa önbellek
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});
