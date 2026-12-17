/* Registers the service worker on the live site only.
   Never cache /admin or /api/v1/admin. public/sw.js skips those paths.
   The installed Android app is the shell itself, so it does not register a worker. */
(function () {
  if (!("serviceWorker" in navigator)) return;
  var cap = window.Capacitor;
  if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) {
    // Native shell: never run sw.js, and clear any worker or cache left by an older build so the app cannot serve stale files.
    navigator.serviceWorker.getRegistrations().then(function (regs) {
      regs.forEach(function (reg) { reg.unregister(); });
    }).catch(function () {});
    if (window.caches && caches.keys) {
      caches.keys().then(function (keys) { keys.forEach(function (key) { caches.delete(key); }); }).catch(function () {});
    }
    return;
  }
  var host = location.hostname;
  var onPages = host === "starborn-companion.pages.dev" || /\.starborn-companion\.pages\.dev$/.test(host);
  if (!onPages) return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  });
})();
