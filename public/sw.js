/* Starborn Companion service worker. Network first, so an open connection shows the current site.
   The cache is only the fallback when the network fails.
   Never cache /admin or /api/v1/admin, or any other /api/ route. */
const CACHE = "starborn-shell-v2";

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
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([...new Set(SHELL.concat(/* offline files */).map(file => new URL(file, self.location.href).href))])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  if (!LIVE_HOST.test(self.location.hostname)) return;
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("starborn-shell-") && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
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
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic" && response.status !== 206) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => undefined);
      }
      if (response.status < 500) return response;
    } catch { /* Connection lost. Use the installed version below. */ }
    const offline = new Response("Offline", { status: 503 });
    try {
      const cache = await caches.open(CACHE);
      return await cache.match(request, {ignoreSearch:true, ignoreVary:true})
        || (request.mode === "navigate" && await cache.match("./index.html"))
        || offline;
    } catch { return offline; }
  })());
});
