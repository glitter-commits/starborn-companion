// @ts-nocheck
/** Phase 6.4 follow-up in a real browser: island tap areas never overlap, a failed goal choice explains itself, and redraws do not rewrite the islands save. */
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

/** Rectangles that take taps for each island: its art, name and state on the ring; its whole button in the grid. */
async function tapCheck(page) {
  await page.locator(".isl-map").scrollIntoViewIfNeeded();
  return page.evaluate(() => {
    const pins = [...document.querySelectorAll(".isl-pin")];
    const ring = getComputedStyle(document.querySelector(".isl-list")).position === "absolute";
    const parts = pins.map((p) => ({ id: p.dataset.island, rects: ring ? [...p.children].map((c) => c.getBoundingClientRect()) : [p.getBoundingClientRect()] }));
    const overlaps = [];
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      for (const a of parts[i].rects) for (const b of parts[j].rects) {
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) overlaps.push(parts[i].id + "/" + parts[j].id);
      }
    }
    const wrong = [];
    for (const p of parts) for (const r of p.rects) for (let y = r.top + 1; y < r.bottom; y += 3) for (let x = r.left + 1; x < r.right; x += 3) {
      const el = document.elementFromPoint(x, y);
      const got = el && el.closest ? el.closest(".isl-pin") : null;
      if (got && got.dataset.island !== p.id) wrong.push(p.id + "->" + got.dataset.island);
    }
    const smallest = Math.min(...parts.map((p) => {
      const w = Math.max(...p.rects.map((r) => r.right)) - Math.min(...p.rects.map((r) => r.left));
      const h = Math.max(...p.rects.map((r) => r.bottom)) - Math.min(...p.rects.map((r) => r.top));
      return Math.min(w, h);
    }));
    return { ring, overlaps: [...new Set(overlaps)], wrong: [...new Set(wrong)], smallest };
  });
}

describe("island map tap areas", () => {
  for (const width of [1280, 900, 850, 849, 700, 560, 390]) {
    it("at " + width + "px wide no island's tap area covers another island", async () => {
      const { context, page } = await openMap(width);
      const result = await tapCheck(page);
      expect(result.overlaps).toEqual([]);
      expect(result.wrong).toEqual([]);
      expect(result.smallest).toBeGreaterThanOrEqual(44);
      if (width >= 850) expect(result.ring).toBe(true);
      await context.close();
    }, 60_000);
  }
});

describe("islands save writes", () => {
  it("writes once when the map first syncs, then not again on redraws", async () => {
    const { context, page } = await openMap(1280);
    expect(await page.evaluate(() => window.__islandWrites)).toBe(1);
    await page.locator("#roomTab").click();
    await page.locator("#islandsTab").click();
    await page.locator(".isl-pin").first().waitFor();
    await page.locator("#galleryTab").click();
    await page.locator("#islandsTab").click();
    await page.locator(".isl-pin").first().waitFor();
    // A theme change redraws the view too.
    await page.evaluate(() => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === "light" ? "dark" : "light"; });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__islandWrites)).toBe(1);
    await context.close();
  }, 60_000);
});

describe("failed goal choice", () => {
  it("says gently that the island is open already and keeps the choice", async () => {
    const { context, page } = await openMap(1280, { islands: { version: 1, opened: {}, goalsCounted: {}, choices: 1 } });
    const closed = page.locator(".isl-pin[data-state=closed]").first();
    const id = await closed.getAttribute("data-island");
    await closed.click();
    await page.locator(".isl-choose").waitFor();
    // Another tab opens that island before the choice is made.
    await page.evaluate((id) => {
      const save = JSON.parse(localStorage.getItem("starborn.islands.v1"));
      save.opened[id] = { by: "goal", at: new Date().toISOString() };
      save.choices = Math.max(0, save.choices - 1);
      localStorage.setItem("starborn.islands.v1", JSON.stringify(save));
    }, id);
    await page.locator(".isl-choose").click();
    const notice = page.locator(".isl-notice");
    await notice.waitFor();
    const text = (await notice.textContent()).trim();
    expect(text).toMatch(/ is open already\. The map is up to date\.$/);
    expect(text).not.toMatch(/lock/i);
    await context.close();
  }, 60_000);
});
