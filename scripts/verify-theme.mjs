// Renders the built app (dist/) in headless Chrome and checks the Velvet Plum & Gold / Moonlit Pearl theme pairing.
// Usage: npx vite preview --port 4310 --strictPort --host 127.0.0.1 & node scripts/verify-theme.mjs [outDir]
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://127.0.0.1:4310/";
const OUT = process.argv[2] ?? "/workspace/starborn-theme-verify";
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const problems = [];
const report = [];

async function newPage(viewport, theme, prefers) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: prefers ?? theme });
  if (theme) await context.addInitScript((t) => { try { localStorage.setItem("starborn.theme", t); } catch {} }, theme);
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push("pageerror: " + e));
  page.on("console", (m) => { if (m.type() === "error") problems.push("console: " + m.text()); });
  page.on("requestfailed", (r) => problems.push("requestfailed: " + r.url()));
  page.on("response", (r) => { if (r.status() >= 400) problems.push("http " + r.status() + ": " + r.url()); });
  return { context, page };
}

const read = (page) => page.evaluate(() => ({
  dataTheme: document.documentElement.getAttribute("data-theme"),
  computedColorScheme: getComputedStyle(document.documentElement).colorScheme,
  metaColorScheme: document.querySelector('meta[name="color-scheme"]')?.getAttribute("content"),
  metaThemeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
  bodyBg: getComputedStyle(document.body).backgroundColor,
  rootBg: getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),
}));

async function hatch(page) {
  await page.locator("#fName").fill("Nyx");
  await page.locator("#city").click();
  await page.locator("#city").fill("Perth");
  await page.locator("#cityList [role='option']").first().waitFor();
  await page.locator("#city").press("Enter");
  await page.locator("#cityChosen").waitFor();
  await page.getByLabel("Pick a moment").check();
  await page.locator("#fDate").fill("2026-12-12");
  await page.locator("#fTime").fill("23:32");
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Nyx");
}

// 1. Early script, before the bundle: a saved theme is applied on first paint, and a visit with nothing saved follows the device.
for (const [saved, prefers] of [["dark", "light"], ["light", "dark"], [null, "light"], [null, "dark"]]) {
  const { context, page } = await newPage({ width: 1280, height: 900 }, saved, prefers);
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  report.push({ step: "first-paint index saved=" + saved + " device=" + prefers, ...(await read(page)) });
  await context.close();
}

// 2. Toggle both ways on the app, with the hatched companion on screen. Screenshots.
for (const [theme, view, file] of [["dark", { width: 1280, height: 900 }, "dark-desktop.png"], ["light", { width: 1280, height: 900 }, "light-desktop.png"], ["light", { width: 390, height: 844 }, "light-mobile.png"], ["dark", { width: 390, height: 844 }, "dark-mobile.png"]]) {
  const { context, page } = await newPage(view, theme);
  await page.goto(BASE);
  await hatch(page);
  await page.waitForTimeout(600);
  report.push({ step: "app " + file + " (loaded as " + theme + ")", ...(await read(page)) });
  await page.screenshot({ path: OUT + "/" + file, fullPage: false });
  if (file === "dark-desktop.png" || file === "light-desktop.png") {
    // the Shared Sky globe (3D) in this theme
    if (await page.locator("#globeTab").isHidden()) await page.locator("#homeShow").click();
    await page.locator("#globeTab").click();
    await page.waitForFunction(() => !document.querySelector(".home-loading"), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1800);
    await page.locator("#homeStage").scrollIntoViewIfNeeded();
    await page.screenshot({ path: OUT + "/" + file.replace(".png", "-shared-sky.png") });
  }
  // toggle to the other theme through the real button
  await page.locator("#themeToggle").click();
  const flipped = await read(page);
  report.push({ step: "app " + file + " after toggle", ...flipped });
  if (file === "light-desktop.png") await page.screenshot({ path: OUT + "/dark-desktop-toggled-from-light.png" });
  await page.locator("#themeToggle").click();
  report.push({ step: "app " + file + " after toggle back", ...(await read(page)) });
  await context.close();
}

// 3. The other pages, in both themes.
for (const [url, label] of [["changelog.html", "changelog"], ["privacy.html", "privacy"]]) {
  for (const theme of ["dark", "light"]) {
    const { context, page } = await newPage({ width: 390, height: 844 }, theme);
    await page.goto(BASE + url);
    report.push({ step: label + " " + theme, ...(await read(page)) });
    await page.screenshot({ path: OUT + "/" + label + "-" + theme + "-mobile.png" });
    if (label === "changelog") {
      await page.locator("#themeToggle").click();
      report.push({ step: label + " " + theme + " after toggle", ...(await read(page)) });
    }
    await context.close();
  }
}
// admin page: static check only (its data calls need Cloudflare Access, so API errors are not counted here)
for (const theme of ["dark", "light"]) {
  const { context, page } = await newPage({ width: 390, height: 844 }, theme);
  const before = problems.length;
  await page.goto(BASE + "admin/index.html");
  report.push({ step: "admin " + theme, ...(await read(page)) });
  await page.screenshot({ path: OUT + "/admin-" + theme + "-mobile.png" });
  problems.length = before;
  await context.close();
}

writeFileSync(OUT + "/theme-check.json", JSON.stringify({ report, problems }, null, 2));
for (const r of report) console.log(JSON.stringify(r));
console.log("PROBLEMS:", problems.length, problems.slice(0, 10));
await browser.close();
