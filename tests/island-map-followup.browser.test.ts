// @ts-nocheck
/** Phase 6.4 in a real browser, with every island undiscovered: tiles never overlap, show no names, take no taps, and the Room never shows a visit. */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";

const PORT = 4361;
const BASE = "http://127.0.0.1:" + PORT + "/";
let preview;
let browser;

beforeAll(async () => {
  const out = mkdtempSync(path.join(tmpdir(), "starborn-island-map-"));
  execFileSync("npx", ["vite", "build", "--mode", "production", "--bypass-lock", "--outDir", out, "--emptyOutDir"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
  preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--outDir", out, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-preview.pid); } catch {}
});

const LIST = [{ id: "v", name: "Vesper", born: "1999-08-04T10:30:00.000Z", place: { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" }, hatchedAt: "2026-12-01T00:00:00.000Z", lastSeen: "2026-12-13T00:00:00.000Z", cheeredDates: [] }];

async function openMap(width, extra = {}) {
  const context = await browser.newContext({ viewport: { width, height: 1000 } });
  await context.addInitScript(([roster, extra]) => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("starborn.companions.v2", JSON.stringify({ list: roster, currentId: roster[0].id }));
      if (extra.islands) localStorage.setItem("starborn.islands.v1", JSON.stringify(extra.islands));
    }
    // Count writes to the islands save.
    window.__islandWrites = 0;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "starborn.islands.v1") window.__islandWrites += 1;
      return setItem.call(this, key, value);
    };
  }, [LIST, extra]);
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "load" });
  await page.locator("#islandsTab").click();
  await page.locator(".isl-pin").first().waitFor();
  return { context, page };
}

/** Rectangles for each tile: its art, name and state on the ring; the whole tile in the grid. */
async function tileCheck(page) {
  await page.locator(".isl-map").scrollIntoViewIfNeeded();
  return page.evaluate(() => {
    const pins = [...document.querySelectorAll(".isl-pin")];
    const ring = getComputedStyle(document.querySelector(".isl-list")).position === "absolute";
    const stageWidth = document.querySelector("#homeStage").getBoundingClientRect().width;
    const parts = pins.map((p) => ({ id: p.dataset.island, rects: ring ? [...p.children].map((c) => c.getBoundingClientRect()) : [p.getBoundingClientRect()] }));
    const overlaps = [];
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      for (const a of parts[i].rects) for (const b of parts[j].rects) {
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) overlaps.push(parts[i].id + "/" + parts[j].id);
      }
    }
    const outside = parts.filter((p) => p.rects.some((r) => r.left < 0 || r.right > innerWidth + 0.5)).map((p) => p.id);
    return { ring, stageWidth, overlaps: [...new Set(overlaps)], outside, tiles: pins.length, buttons: document.querySelectorAll("#homeStage button, #homeSide button").length, text: document.querySelector("#homeStage").textContent + document.querySelector("#homeSide").textContent, scrollX: document.documentElement.scrollWidth > innerWidth };
  });
}

describe("island map tiles", () => {
  for (const width of [1440, 1280, 900, 850, 849, 700, 560, 390, 375]) {
    it("at " + width + "px wide twelve undiscovered tiles never overlap and nothing takes a tap", async () => {
      const { context, page } = await openMap(width);
      const result = await tileCheck(page);
      expect(result.tiles).toBe(12);
      expect(result.overlaps).toEqual([]);
      expect(result.outside).toEqual([]);
      expect(result.scrollX).toBe(false);
      expect(result.buttons).toBe(0);
      // The ring needs room, judged by the map's own width. A narrow map keeps the grid.
      expect(result.ring).toBe(result.stageWidth >= 700);
      expect(result.text).not.toMatch(/Sienna|Basquiat|Nova Atoll|Jojo|Prosperity|Silverfin|Waratah|Cherry|Freyjania|Karri|Diemond|Blackwood|Open for|Not open yet/);
      await context.close();
    }, 60_000);
  }
});

describe("islands save", () => {
  it("is not read or written by the map, and a saved visit or open island changes nothing on screen", async () => {
    const { context, page } = await openMap(1280, { islands: { version: 1, opened: { aries: { by: "hatch", at: "2026-12-01T00:00:00.000Z" } }, goalsCounted: {}, choices: 2 } });
    expect(await page.evaluate(() => window.__islandWrites)).toBe(0);
    expect(await page.locator(".isl-pin[data-state=undiscovered]").count()).toBe(12);
    await page.locator(".isl-choose, .isl-choice-line").count().then((n) => expect(n).toBe(0));
    await page.locator("#roomTab").click();
    await page.locator("#islandsTab").click();
    await page.locator("#galleryTab").click();
    await page.locator("#islandsTab").click();
    await page.evaluate(() => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === "light" ? "dark" : "light"; });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__islandWrites)).toBe(0);
    await context.close();
  }, 60_000);
});

describe("the Room", () => {
  it("shows the Starling's own home, with no visiting line or back button, from the Room tab", async () => {
    const { context, page } = await openMap(1280);
    await page.locator("#roomTab").click();
    await page.locator(".pr-frame").waitFor();
    const text = await page.locator("#homeSide").textContent();
    expect(text).not.toMatch(/is visiting|Back to the island map/);
    expect(await page.locator(".isl-visit-line").count()).toBe(0);
    await context.close();
  }, 60_000);

  it("the Tonight's sky line names no island", async () => {
    const { context, page } = await openMap(1280);
    const line = await page.locator("#tonightsSky").textContent();
    expect(line).toMatch(/season\.$/);
    expect(line).not.toMatch(/ season on /);
    await context.close();
  }, 60_000);
});
