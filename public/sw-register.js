/* Registers the service worker on the live site only.
   Never cache /admin or /api/v1/admin. public/sw.js skips those paths.
   Inside a Capacitor native shell (window.Capacitor.isNativePlatform()) the app ships its own files, so a worker would
   only serve stale copies after an update: never register one there, and remove any worker or cache an older build left. */
(function () {
  if (!("serviceWorker" in navigator)) return;
  var cap = window.Capacitor;
  if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) {
    try {
      navigator.serviceWorker.getRegistrations().then(function (registrations) {
        registrations.forEach(function (registration) { registration.unregister(); });
      }).catch(function () {});
      if (window.caches && typeof caches.keys === "function") {
        caches.keys().then(function (keys) {
          keys.filter(function (key) { return key.indexOf("starborn-") === 0; }).forEach(function (key) { caches.delete(key); });
        }).catch(function () {});
      }
    } catch (error) {}
    return;
  }
  var host = location.hostname;
  var onPages = host === "starborn-companion.pages.dev" || /\.starborn-companion\.pages\.dev$/.test(host);
  if (!onPages) return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  });
})();
