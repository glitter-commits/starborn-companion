/* Registers the service worker on the live site only.
   Never cache /admin or /api/v1/admin. public/sw.js skips those paths.
   The installed Android app is the shell itself, so it does not register a worker. */
(function () {
  if (!("serviceWorker" in navigator)) return;
  var cap = window.Capacitor;
  if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) return;
  var host = location.hostname;
  var onPages = host === "starborn-companion.pages.dev" || /\.starborn-companion\.pages\.dev$/.test(host);
  if (!onPages) return;
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("./sw.js").catch(function () {});
  });
})();
