/* Early theme: runs before first paint so the page, the browser colour and color-scheme match the saved theme.
   Loaded as a plain blocking script by pages without the main bundle (Privacy, admin). Same rules as the inline script in index.html. */
(function () {
  var theme = "dark";
  try {
    var stored = localStorage.getItem("starborn.theme");
    theme = stored === "light" || stored === "dark"
      ? stored
      : (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  } catch (error) {
    theme = "dark";
  }
  if (!location.pathname.startsWith("/admin")) theme = "dark";
  var light = theme === "light";
  document.documentElement.setAttribute("data-theme", theme);
  var color = document.querySelector('meta[name="theme-color"]');
  if (color) color.setAttribute("content", light ? "#f3effa" : "#150c1f");
  var scheme = document.querySelector('meta[name="color-scheme"]');
  if (scheme) scheme.setAttribute("content", light ? "only light" : "only dark");
})();
