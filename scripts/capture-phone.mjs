// Phone restyle screenshots (spec section 7, item 9): Lock, Home and one app screen in Pink and Teal at 390 x 844,
// taken from the built app (npm run build, then this script serves dist with vite preview).
// Also checks that "glide to wake" wakes the phone on a tap and on Enter, and fails on any console, page or network error.
// Usage: node scripts/capture-phone.mjs [outDir]    (PHONE_BASE_URL=... to use a server that is already running)
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

const out = path.resolve(process.argv[2] ?? process.env.PHONE_SHOTS_OUT ?? "docs/screenshots/phone-restyle");
const port = Number(process.env.PHONE_PORT ?? 4199);
let base = process.env.PHONE_BASE_URL;
let preview = null;
if (!base) {
  base = "http://127.0.0.1:" + port + "/";
  preview = spawn("npx", ["vite", "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1", "--bypass-lock"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(base); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
}

const DAY = 86400000;
const errors = [];
// Requests the browser itself cancels when the page reloads mid-load (net::ERR_ABORTED) are listed, not counted as errors.
const aborted = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
await mkdir(out, { recursive: true });

async function seeded(context, theme, appTheme = "dark") {
  const page = await context.newPage();
  page.on("console", (message) => { if (message.type() === "error") errors.push(theme + " console: " + message.text()); });
  page.on("pageerror", (error) => errors.push(theme + " page: " + String(error)));
  page.on("requestfailed", (request) => { const why = request.failure()?.errorText ?? ""; if (!/ERR_ABORTED/.test(why)) errors.push(theme + " request failed: " + request.url() + " " + why); else aborted.push(request.url()); });
  page.on("response", (response) => { if (response.status() >= 400) errors.push(theme + " HTTP " + response.status() + ": " + response.url()); });
  await page.goto(base, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await page.locator("#fName").fill("Nyx");
  await page.locator("#city").click();
  await page.locator("#city").fill("Perth");
  await page.locator("#cityList [role='option']").first().waitFor();
  await page.locator("#city").press("Enter");
  await page.locator("#cityChosen").waitFor();
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Nyx");
  // Age the companion so every app has something in it, and mark the phone as opened four days ago so the badges show.
  await page.evaluate(({ theme, appTheme, DAY }) => {
    const key = "starborn.companions.v2";
    const roster = JSON.parse(localStorage.getItem(key));
    const now = Date.now();
    for (const one of roster.list) { one.hatchedAt = new Date(now - 24 * DAY).toISOString(); one.lastSeen = new Date(now - 2 * DAY).toISOString(); }
    localStorage.setItem(key, JSON.stringify(roster));
    const id = roster.list[0].id;
    localStorage.setItem("starborn.phone.v1", JSON.stringify({ version: 1, openedAt: { [id]: new Date(now - 4 * DAY).toISOString() }, hiddenFeedIds: {}, calls: {} }));
    localStorage.setItem("starborn.phoneTheme.v1", JSON.stringify({ version: 1, theme }));
    localStorage.setItem("starborn.theme", appTheme);
  }, { theme, appTheme, DAY });
  await page.reload({ waitUntil: "load" });
  return page;
}

async function openPhone(page) {
  await page.locator("#phoneBtn").click();
  await page.locator("#phoneGlide").waitFor();
  await page.waitForTimeout(150);
}

const shots = [];
for (const theme of ["pink", "teal"]) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: "reduce" });
  const page = await seeded(context, theme);
  await openPhone(page);
  const attr = await page.locator("#phoneDialog").getAttribute("data-phone-theme");
  if (attr !== theme) throw new Error("data-phone-theme is " + attr + ", expected " + theme);
  const focused = await page.evaluate(() => document.activeElement?.id);
  if (focused !== "phoneGlide") errors.push(theme + ": focus is on " + focused + ", not the glide button");
  await page.screenshot({ path: path.join(out, "lock-" + theme + ".png") });
  shots.push("lock-" + theme + ".png");
  // A tap wakes it (pink) / Enter wakes it (teal).
  if (theme === "pink") await page.locator("#phoneGlide").tap();
  else { await page.locator("#phoneGlide").focus(); await page.keyboard.press("Enter"); }
  await page.locator(".phone-apps").waitFor();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, "home-" + theme + ".png") });
  shots.push("home-" + theme + ".png");
  const app = theme === "pink" ? "calendar" : "notes";
  await page.locator('.phone-dock [data-app="' + app + '"], .phone-apps [data-app="' + app + '"]').first().click();
  await page.locator("#phoneBack").waitFor();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(out, "app-" + theme + ".png") });
  shots.push("app-" + theme + ".png (" + app + ")");
  for (const extra of ["photos", "wallet", "feed", "settings", "calendar", "notes"].filter((name) => name !== app)) {
    await page.locator("#phoneBack").click();
    await page.locator('.phone-dock [data-app="' + extra + '"], .phone-apps [data-app="' + extra + '"]').first().click();
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(out, "extra-" + extra + "-" + theme + ".png") });
  }
  await context.close();
}

// The other wake paths on one more page: Space, and a knob drag past 70%.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await seeded(context, "pink");
  await openPhone(page);
  await page.keyboard.press("Space");
  await page.locator(".phone-apps").waitFor();
  await page.locator('[data-app="lock"]').click();
  await page.locator("#phoneGlide").waitFor();
  const knob = await page.locator(".phone-glide-knob").boundingBox();
  const bar = await page.locator("#phoneGlide").boundingBox();
  await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width - 20, knob.y + knob.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.locator(".phone-apps").waitFor();
  await context.close();
}

// P2: the phone stays dark when the app is in light mode.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await seeded(context, "teal", "light");
  await openPhone(page);
  await page.locator("#phoneGlide").click();
  await page.locator(".phone-apps").waitFor();
  await page.screenshot({ path: path.join(out, "home-teal-app-light-mode.png") });
  await context.close();
}

await browser.close();
if (preview) { try { process.kill(-preview.pid); } catch {} }
console.log("screens: " + shots.join(", "));
console.log("errors: " + errors.length);
console.log("cancelled by reload (not errors): " + aborted.length);
for (const line of errors) console.log("  " + line);
if (errors.length) process.exit(1);
