// @ts-nocheck
/** The painted island map in a real browser: coins on the ring, names that wrap on spaces, real open state, and the Room never shows a visit. */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";
import { ISLANDS } from "../src/islands/islandConfig";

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

/** Rectangles for each coin. */
async function tileCheck(page) {
  await page.locator(".isl-map").scrollIntoViewIfNeeded();
  return page.evaluate(() => {
    const pins = [...document.querySelectorAll(".isl-pin")];
    const ring = getComputedStyle(document.querySelector(".isl-list")).position === "absolute";
    const stageWidth = document.querySelector("#homeStage").getBoundingClientRect().width;
    const parts = pins.map((p) => ({ id: p.dataset.island, rects: [p.querySelector("img").getBoundingClientRect()] }));
    const overlaps = [];
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      for (const a of parts[i].rects) for (const b of parts[j].rects) {
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) overlaps.push(parts[i].id + "/" + parts[j].id);
      }
    }
    const outside = parts.filter((p) => p.rects.some((r) => r.left < 0 || r.right > innerWidth + 0.5)).map((p) => p.id);
    const names = [...document.querySelectorAll(".isl-name")].map((el) => {
      const text = el.textContent;
      const node = el.firstChild;
      const range = document.createRange();
      const lines = [];
      let current = "";
      let last = null;
      for (let i = 0; i < text.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const top = range.getBoundingClientRect().top;
        if (last !== null && top - last > 2) { lines.push(current); current = text[i]; }
        else current += text[i];
        last = top;
      }
      if (current) lines.push(current);
      const words = text.split(" ");
      let at = 0;
      const whole = lines.every((line) => line.trim().split(/\s+/).filter(Boolean).every((part) => part === words[at++]));
      const box = el.parentElement.getBoundingClientRect().width;
      return { text, lines, whole: whole && at === words.length, overflow: el.scrollWidth > box + 1 };
    });
    const board = document.querySelector(".isl-board").getBoundingClientRect();
    const cx = board.left + board.width * 0.5;
    const cy = board.top + board.height * 0.494;
    const outer = board.width * 0.37;
    const thick = Math.max(4, board.width * 0.018);
    const chainHits = [...document.querySelectorAll(".isl-name, .isl-state")].filter((el) => {
      const r = el.getBoundingClientRect();
      const pts = [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom], [(r.left + r.right) / 2, (r.top + r.bottom) / 2]];
      return pts.some(([x, y]) => Math.abs(Math.hypot(x - cx, y - cy) - outer) < thick);
    }).map((el) => el.textContent);
    return { ring, stageWidth, overlaps: [...new Set(overlaps)], outside, tiles: pins.length, buttons: document.querySelectorAll("#homeStage button.isl-pin").length, text: document.querySelector("#homeStage").textContent + document.querySelector("#homeSide").textContent,
      html: document.querySelector("#homeStage").innerHTML + document.querySelector("#homeSide").innerHTML,
      loaded: [...document.querySelectorAll(".isl-map img")].every((img) => img.complete && img.naturalWidth > 0),
      coins: document.querySelectorAll(".isl-coin").length,
      minCoin: Math.min(...[...document.querySelectorAll(".isl-coin")].map((img) => img.getBoundingClientRect().width)), scrollX: document.documentElement.scrollWidth > innerWidth,
      names, chainHits, clusters: document.querySelectorAll(".isl-cluster").length };
  });
}

describe("island map coins", () => {
  for (const width of [1440, 1280, 900, 850, 849, 700, 560, 390, 375]) {
    it("at " + width + "px wide twelve named coins keep the existing layout, wrap on spaces, and stay off the chain", async () => {
      const { context, page } = await openMap(width);
      const result = await tileCheck(page);
      expect(result.tiles).toBe(12);
      expect(result.overlaps).toEqual([]);
      expect(result.outside).toEqual([]);
      expect(result.scrollX).toBe(false);
      expect(result.buttons).toBe(12);
      // Map v2: the coins sit in four realm cards at every width, never on the old ring.
      expect(result.ring).toBe(false);
      expect(result.clusters).toBe(4);
      expect(result.coins).toBe(12);
      expect(result.loaded).toBe(true);
      expect(result.minCoin).toBeGreaterThanOrEqual(width >= 850 ? 80 : 60);
      if (result.ring) expect(result.chainHits).toEqual([]);
      expect(result.names).toHaveLength(12);
      for (const island of ISLANDS) {
        const row = result.names.find((name) => name.text === island.name);
        expect(row, island.name).toBeTruthy();
        expect(row.whole, island.name + " " + row.lines.join("|")).toBe(true);
        expect(row.overflow, island.name).toBe(false);
      }
      expect(result.text).toContain("Not open yet");
      expect(result.text).not.toMatch(/Open for|Not charted|Sun, Moon or Rising/);
      await context.close();
    }, 60_000);
  }
});

describe("the way to the islands", () => {
  for (const width of [390, 1280]) {
    it("shows the rainbow portal in the Room and all twelve coins inside the map frame at " + width + "px", async () => {
      const { context, page } = await openMap(width);
      await page.locator("#roomTab").click();
      const portal = page.locator("#islandsTeaser");
      await portal.locator(".islands-portal-swirl").waitFor({ state: "visible" });
      await portal.click();
      await page.locator(".isl-pin").first().waitFor();
      const map = await page.evaluate(() => {
        const stage = document.querySelector("#homeStage");
        const frame = stage.getBoundingClientRect();
        const inside = [...document.querySelectorAll(".isl-pin")].filter((pin) => pin.getBoundingClientRect().bottom <= frame.bottom + 1).length;
        return { inside, hidden: stage.scrollHeight - stage.clientHeight };
      });
      expect(map.inside).toBe(12);
      expect(map.hidden).toBeLessThanOrEqual(1);
      await context.close();
    }, 60_000);
  }
});

describe("island release list in the browser", () => {
  it("only released coins are lit, the rest dimmed the same way, and a saved open island or choices change nothing", async () => {
    const { context, page } = await openMap(1280, { islands: { version: 1, opened: { aries: { by: "hatch", at: "2026-12-01T00:00:00.000Z" }, leo: { by: "goal", at: "2026-12-02T00:00:00.000Z" } }, goalsCounted: { a: 2 }, choices: 2 } });
    await page.waitForFunction(() => [...document.querySelectorAll(".isl-coin")].every((img) => img.complete && img.naturalWidth > 0));
    const info = await page.evaluate(() => ({
      released: [...document.querySelectorAll(".isl-pin")].map((tile) => tile.dataset.released),
      filters: [...new Set([...document.querySelectorAll(".isl-pin[data-released='false']:not([data-soon]) .isl-coin")].map((img) => getComputedStyle(img).filter))],
      buttons: document.querySelectorAll("#homeStage button.isl-pin").length,
    }));
    expect(info.released).toEqual(Array.from({ length: 12 }, (_, i) => (i < 4 ? "true" : "false")));
    expect(info.filters).toHaveLength(1);
    expect(info.filters[0]).toContain("grayscale(1)");
    expect(info.buttons).toBe(12);
    // A tap stays on the map and repeats the name. It does not write a save or leave the tab.
    const before = page.url();
    await page.locator(".isl-pin").nth(5).click();
    await page.waitForTimeout(200);
    expect(page.url()).toBe(before);
    expect(await page.locator(".isl-detail-name").textContent()).toBe(ISLANDS[5].name);
    expect(await page.locator(".isl-detail-state").textContent()).toBe("Not open yet");
    expect(await page.locator(".isl-pin").count()).toBe(12);
    expect(await page.locator("#islandsTab").getAttribute("aria-pressed")).toBe("true");
    expect(await page.evaluate(() => window.__islandWrites)).toBe(0);
    await context.close();
  }, 60_000);

  it("an island on the release list would show in full colour, unlike the dimmed ones", async () => {
    const { context, page } = await openMap(1280);
    await page.waitForFunction(() => [...document.querySelectorAll(".isl-coin")].every((img) => img.complete && img.naturalWidth > 0));
    // Stand in for a release by marking one coin the way the renderer marks a released island.
    const filters = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll(".isl-pin")];
      const dim = getComputedStyle(tiles[5].querySelector("img")).filter;
      tiles[5].dataset.released = "true";
      const lit = getComputedStyle(tiles[5].querySelector("img")).filter;
      return { dim, lit };
    });
    expect(filters.dim).toContain("grayscale(1)");
    expect(filters.lit).not.toContain("grayscale");
    await context.close();
  }, 60_000);
});

describe("islands save", () => {
  it("is not read or written by the map, and a saved visit or open island changes nothing on screen", async () => {
    const { context, page } = await openMap(1280, { islands: { version: 1, opened: { aries: { by: "hatch", at: "2026-12-01T00:00:00.000Z" } }, goalsCounted: {}, choices: 2 } });
    expect(await page.evaluate(() => window.__islandWrites)).toBe(0);
    expect(await page.locator(".isl-pin").count()).toBe(12);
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
    // No island name anywhere in the Room tab, in its text or its labels.
    // The islands teaser button is the way out to the map, so it may name the open shores; the rest of the card may not.
    const html = await page.evaluate(() => {
      const card = document.querySelector("#homeCard").cloneNode(true);
      card.querySelector("#islandsTeaser")?.remove();
      return card.innerHTML;
    });
    for (const island of ISLANDS) expect(html).not.toContain(island.name);
    expect(await page.locator(".isl-visit-line").count()).toBe(0);
    await context.close();
  }, 60_000);

  it("the Tonight's sky line names no island", async () => {
    const { context, page } = await openMap(1280);
    const line = await page.locator("#tonightsSky").textContent();
    // New and Full Moon nights add a warm note after the season sentence, so the
    // whole line does not always end with "season."
    const season = await page.locator("#tonightsSky .ts-season").textContent();
    expect(season).toMatch(/season\.$/);
    expect(line).toContain(season);
    expect(line).not.toMatch(/ season on /);
    for (const island of ISLANDS) expect(line).not.toContain(island.name);
    await context.close();
  }, 60_000);
});
