/* Starborn Companion service worker. Network first, so an open connection shows the current site.
   The cache is only the fallback when the network fails.
   Never cache /admin or /api/v1/admin, or any other /api/ route. */
const CACHE = "starborn-shell-v1";

/* The worker belongs to the live site only. If one ever starts anywhere else (the Capacitor shell serves https://localhost),
   it removes itself and its caches so an installed app never shows stale files. sw-register.js also never registers it there. */
const LIVE_HOST = /(^|\.)starborn-companion\.pages\.dev$/;
if (!LIVE_HOST.test(self.location.hostname)) {
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (event) => {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((key) => key.startsWith("starborn-")).map((key) => caches.delete(key))))
        .then(() => self.registration.unregister()),
    );
  });
}
const SHELL = ["./index.html", "./manifest.webmanifest", "./icons/app-icon-192.png", "./icons/app-icon-512.png", "./icons/app-icon-maskable-192.png", "./icons/app-icon-maskable-512.png"];

self.addEventListener("install", (event) => {
  if (!LIVE_HOST.test(self.location.hostname)) return;
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  if (!LIVE_HOST.test(self.location.hostname)) return;
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
  );
});

function skipped(pathname) {
  return pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/");
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !LIVE_HOST.test(self.location.hostname)) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || skipped(url.pathname)) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match(request).then((hit) => hit || (request.mode === "navigate" ? caches.match("./index.html") : undefined))),
  );
});
