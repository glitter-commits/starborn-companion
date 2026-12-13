import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
const PORT = 4391, BASE = "http://127.0.0.1:" + PORT + "/";
const OUT = process.env.OUT ?? "/var/tmp/starborn/starborn-gallery-shots";
const preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore", detached: true });
for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
const place = (label, lat, lon, tz) => ({ label, lat, lon, tz });
const P = place("Perth, Australia", -31.95, 115.86, "Australia/Perth");
const mk = (id, name, born, p = P) => ({ id, name, born, place: p, hatchedAt: "2026-12-01T00:00:00.000Z", lastSeen: "2026-12-13T00:00:00.000Z", cheeredDates: [] });
const list = [
  mk("v", "Vesper", "1999-08-04T10:30:00.000Z"),
  mk("c", "Clover", "1995-09-02T03:10:00.000Z", place("London, United Kingdom", 51.5, -0.12, "Europe/London")),
  mk("s", "Sable", "1990-04-01T20:00:00.000Z", place("New York, United States", 40.71, -74, "America/New_York")),
  mk("l", "Lumi", "2001-07-10T15:00:00.000Z", place("Tokyo, Japan", 35.68, 139.69, "Asia/Tokyo")),
];
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const errors = [];
async function shot(name, viewport, theme, tab) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: theme });
  await ctx.addInitScript(([roster, theme]) => { localStorage.setItem("starborn.companions.v2", JSON.stringify({ list: roster, currentId: "v" })); localStorage.setItem("starborn.theme", theme); }, [list, theme]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(name + " " + e));
  page.on("console", (m) => { if (m.type() === "error") errors.push(name + " " + m.text()); });
  page.on("response", (r) => { if (r.status() >= 400) errors.push(name + " " + r.status() + " " + r.url()); });
  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForFunction(() => document.querySelectorAll(".roster-portrait-art[data-painted='true']").length === 4);
  if (tab) {
    await page.locator("#galleryTab").click();
    await page.locator(".gal-card").first().waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll(".gal-sprite")].every((c) => c.dataset.painted === "true") && [...document.querySelectorAll(".gal-scene img, .gal-charm img")].every((i) => i.complete && i.naturalWidth > 0));
    await page.waitForTimeout(300);
    await page.locator("#homeCard").screenshot({ path: OUT + "/" + name + ".png" });
  } else {
    await page.waitForTimeout(300);
    await page.screenshot({ path: OUT + "/" + name + ".png" });
  }
  await ctx.close();
}
await shot("strip-desktop-dark", { width: 1280, height: 900 }, "dark", false);
await shot("strip-phone-dark", { width: 390, height: 844 }, "dark", false);
await shot("gallery-desktop-dark", { width: 1280, height: 900 }, "dark", true);
await shot("gallery-phone-light", { width: 390, height: 844 }, "light", true);
await shot("gallery-desktop-light", { width: 1280, height: 900 }, "light", true);
console.log(JSON.stringify(errors));
await browser.close();
try { process.kill(-preview.pid); } catch {}
