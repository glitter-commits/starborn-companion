// @ts-nocheck
/** Your Starlings strip + Sky & Room Gallery tab in a real browser: collapse, switching, Gallery cards, Enter room, Open phone, Friends and Visit room, themes, phones. */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";
import { handleApi } from "../server/api";
import { ShareApi } from "../src/share/api";
import { ShareService } from "../src/share/shareService";
import { createTestD1 } from "./helpers/d1";

const PORT = 4327;
const BASE = "http://127.0.0.1:" + PORT + "/";
let preview;
let browser;

beforeAll(async () => {
  const out = mkdtempSync(path.join(tmpdir(), "starborn-gallery-"));
  execFileSync("npx", ["vite", "build", "--mode", "production", "--bypass-lock", "--outDir", out, "--emptyOutDir"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
  preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--outDir", out, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-preview.pid); } catch {}
});

const place = (label, lat, lon, tz) => ({ label, lat, lon, tz });
const mk = (id, name, born, p) => ({ id, name, born, place: p, hatchedAt: "2026-12-01T00:00:00.000Z", lastSeen: "2026-12-13T00:00:00.000Z", cheeredDates: [] });
const FOUR = [
  mk("v", "Vesper", "1999-08-04T10:30:00.000Z", place("Perth, Australia", -31.95, 115.86, "Australia/Perth")),
  mk("c", "Clover", "1995-09-02T03:10:00.000Z", place("London, United Kingdom", 51.5, -0.12, "Europe/London")),
  mk("s", "Sable", "1990-04-01T20:00:00.000Z", place("New York, United States", 40.71, -74, "America/New_York")),
  mk("l", "Lumi", "2001-07-10T15:00:00.000Z", place("Tokyo, Japan", 35.68, 139.69, "Asia/Tokyo")),
];

async function open(options = {}) {
  const context = await browser.newContext({ viewport: options.viewport ?? { width: 1280, height: 900 }, reducedMotion: options.reduced ? "reduce" : "no-preference" });
  const list = options.list ?? FOUR;
  await context.addInitScript(([roster, theme]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("starborn.companions.v2", JSON.stringify({ list: roster, currentId: roster[0].id }));
    if (theme) localStorage.setItem("starborn.theme", theme);
  }, [list, options.theme ?? "dark"]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("requestfailed", (r) => errors.push("failed " + r.url()));
  page.on("response", (r) => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
  await page.goto(BASE, { waitUntil: "load" });
  await page.waitForFunction((n) => document.querySelectorAll(".roster-portrait-art[data-painted='true']").length === n, list.length);
  return { context, page, errors };
}

async function gallery(page) {
  await page.locator("#galleryTab").click();
  await page.locator(".gal-card").first().waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll(".gal-sprite")].every((c) => c.dataset.painted === "true"));
}

describe("Your Starlings strip and Gallery tab (browser)", () => {
  it("shows Your Starlings (4) with portraits, sign lines, status pills, the open tag and a Hatch card; Hide and Show fold it", async () => {
    const { context, page, errors } = await open();
    expect((await page.locator(".roster-title").textContent()).trim()).toBe("Your Starlings (4)");
    expect(await page.locator("#roster .roster-button").count()).toBe(4);
    expect(await page.locator("#roster .roster-button[aria-pressed='true']").count()).toBe(1);
    expect((await page.locator("#roster .roster-button[aria-pressed='true'] .roster-name").textContent())).toBe("Vesper");
    expect(await page.locator("#roster .roster-open-tag").count()).toBe(1);
    const signs = await page.locator(".roster-signs").allTextContents();
    for (const line of signs) expect(line).toMatch(/^\u2609\uFE0E .+ \u00B7 \u263D\uFE0E .+ \u00B7 \u2191 .+$/u);
    for (const pill of await page.locator(".roster-pill").allTextContents()) expect(pill.trim().length).toBeGreaterThan(0);
    expect(await page.locator(".roster-hatch").textContent()).toContain("Hatch Starling");
    const toggle = page.locator(".roster-toggle");
    expect(await toggle.getAttribute("aria-expanded")).toBe("true");
    await toggle.click();
    expect(await toggle.getAttribute("aria-expanded")).toBe("false");
    expect(await toggle.textContent()).toBe("Show");
    expect(await page.locator("#rosterCards").isVisible()).toBe(false);
    await page.reload({ waitUntil: "load" });
    expect(await page.locator(".roster-toggle").getAttribute("aria-expanded")).toBe("false");
    await page.locator(".roster-toggle").click();
    expect(await page.locator("#rosterCards").isVisible()).toBe(true);
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("switches Starling in one tap, and the Hatch card opens the hatchery", async () => {
    const { context, page, errors } = await open();
    await page.locator("#roster .roster-button", { hasText: "Sable" }).click();
    await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Sable");
    expect(await page.locator("#roster .roster-button[aria-pressed='true'] .roster-name").textContent()).toBe("Sable");
    await page.locator(".roster-hatch").click();
    expect(await page.locator("#hatch").isVisible()).toBe(true);
    expect(await page.locator("#roster .roster-button[aria-pressed='true']").count()).toBe(0);
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("shows a right-edge swipe hint on a 390x844 phone when Starlings overflow, and clears it at the end", async () => {
    const { context, page, errors } = await open({ viewport: { width: 390, height: 844 } });
    await page.waitForFunction(() => document.querySelector(".roster-scroll")?.dataset.more === "true");
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".roster-fade")).opacity === "1");
    await page.locator("#rosterCards").evaluate((n) => { n.scrollLeft = n.scrollWidth; });
    await page.waitForFunction(() => document.querySelector(".roster-scroll")?.dataset.more === "false");
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("Gallery sits between Room and Shared Sky and draws a framed card per Starling with charm, Big Three and status", async () => {
    const { context, page, errors } = await open();
    expect(await page.locator(".home-tabs [data-home-view]").allTextContents()).toEqual(["Room", "Gallery", "Shared Sky", "Islands"]);
    await gallery(page);
    expect(await page.locator("#galleryTab").getAttribute("aria-pressed")).toBe("true");
    expect(await page.locator(".gal-card").count()).toBe(4);
    expect(await page.locator(".gal-card[data-open='true'] .gal-name").textContent()).toBe("Vesper");
    expect(await page.locator(".gal-card .gal-charm img").count()).toBe(4);
    expect(await page.locator(".gal-filter").allTextContents()).toEqual(["Mine (4)", "Friends (0)"]);
    await page.waitForFunction(() => [...document.querySelectorAll(".gal-scene img, .gal-charm img")].every((i) => i.complete && i.naturalWidth > 0));
    const columns = await page.locator(".gal-grid").evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(" ").length);
    expect(columns).toBe(4);
    for (const card of await page.locator(".gal-card").all()) {
      expect(await card.locator(".gal-signs").getAttribute("aria-label")).toMatch(/^Sun \w+, Moon \w+, Rising \w+$/);
      expect((await card.locator(".gal-mood").textContent()).trim().length).toBeGreaterThan(0);
      expect(await card.getByRole("button", { name: /^Enter room/ }).count()).toBe(1);
      expect(await card.getByRole("button", { name: /^Open phone/ }).count()).toBe(1);
    }
    await page.locator(".gal-filter[data-filter='friends']").click();
    expect(await page.locator(".gal-empty").textContent()).toContain("No friends' Starlings here yet");
    expect(await page.locator(".gal-card").count()).toBe(0);
    await page.locator(".gal-filter[data-filter='mine']").click();
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("Enter room switches Starling and the Room tab; Open phone switches and opens their phone; Hatch new Starling opens the hatchery", async () => {
    const { context, page, errors } = await open();
    await gallery(page);
    await page.getByRole("button", { name: "Enter room: Clover" }).click();
    await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Clover");
    await page.locator(".pr-frame").waitFor();
    expect(await page.locator("#roomTab").getAttribute("aria-pressed")).toBe("true");
    await gallery(page);
    await page.getByRole("button", { name: "Open phone: Lumi" }).click();
    await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Lumi");
    await page.locator("#phoneDialog[open]").waitFor();
    await page.keyboard.press("Escape");
    await gallery(page);
    await page.getByRole("button", { name: "+ Hatch new Starling" }).click();
    expect(await page.locator("#hatch").isVisible()).toBe(true);
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("works in Moonlit Pearl on a 390px phone with 2 cards across, and under reduced motion", async () => {
    const { context, page, errors } = await open({ viewport: { width: 390, height: 844 }, theme: "light", reduced: true });
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("light");
    await gallery(page);
    const columns = await page.locator(".gal-grid").evaluate((n) => getComputedStyle(n).gridTemplateColumns.split(" ").length);
    expect(columns).toBe(2);
    const bg = await page.locator(".gal-card").first().evaluate((n) => getComputedStyle(n).backgroundImage);
    expect(bg).toContain("rgb(248, 245, 252)");
    expect(await page.locator(".roster-fade").evaluate((n) => getComputedStyle(n, "::after").animationName)).toBe("none");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("lists Friends' Starlings with Visit room, which opens the Phase 5A visit, and Back returns to the Gallery", async () => {
    const { d1 } = createTestD1();
    const env = { DB: d1, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret", ALLOWED_ORIGINS: "http://127.0.0.1:" + PORT };
    let ip = 0;
    let invite = "";
    const nodeFetch = (input, init = {}) => handleApi(new Request("https://x.pages.dev" + input, { method: init.method, headers: { ...(init.headers ?? {}), "CF-Connecting-IP": "198.51.100." + (ip++ % 250) }, body: init.body }), env);
    const { context, page, errors } = await open({ list: FOUR.slice(0, 1) });
    await page.route("**/api/v1/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const res = await handleApi(new Request("https://x.pages.dev" + url.pathname + url.search, { method: req.method(), headers: { ...req.headers(), "cf-connecting-ip": "198.51.100." + (ip++ % 250) }, body: req.postData() ?? undefined }), env);
      const text = await res.text();
      if (req.method() === "POST" && /\/circles$/.test(url.pathname)) { try { invite = JSON.parse(text).inviteCode ?? invite; } catch {} }
      await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: text });
    });
    await page.locator("#friendsBtn").click();
    await page.locator("#friendsScreen .share-panel").waitFor();
    await page.locator(".share-toggle").click();
    await page.locator("#sharePreview[open]").waitFor();
    await page.locator("#sharePreview").getByRole("button", { name: /^Share/ }).click();
    await page.waitForFunction(() => document.querySelector(".share-toggle")?.getAttribute("aria-checked") === "true");
    await page.locator("#circleName").fill("Gallery Club");
    await page.locator("#circleName").press("Enter");
    await page.locator("#friendsScreen .share-circle").waitFor();
    const mem = new Map();
    const svc = new ShareService(new ShareApi(nodeFetch), { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) });
    const orla = { id: "orla-local", name: "Orla", born: "2001-06-15T03:00:00.000Z", place: { label: "Melbourne, Australia", lat: -37.81, lon: 144.96, tz: "Australia/Melbourne" }, hatchedAt: "2026-12-01T02:00:00.000Z", lastSeen: "2026-12-12T02:00:00.000Z", cheeredDates: [] };
    expect((await svc.share(orla)).ok).toBe(true);
    expect((await svc.joinCircle(orla.id, invite)).ok).toBe(true);
    await page.locator("#friendsClose").click();
    await page.locator("#friendsBtn").click();
    await page.locator("#friendsScreen .share-member").nth(1).waitFor();
    await page.locator("#friendsClose").click();
    await gallery(page);
    expect(await page.locator(".gal-filter").allTextContents()).toEqual(["Mine (1)", "Friends (1)"]);
    expect(await page.locator(".gal-friends-title").textContent()).toBe("Friends' Starlings");
    expect(await page.locator(".gal-friend .gal-name").textContent()).toBe("Orla");
    await page.getByRole("button", { name: "Visit Orla's room" }).click();
    await page.locator("#homeStage[data-visit='true']").waitFor();
    expect(await page.locator("#globeTab").getAttribute("aria-pressed")).toBe("true");
    await page.getByRole("button", { name: "Back to the Gallery" }).click();
    await page.locator(".gal-friend").waitFor();
    expect(await page.locator("#galleryTab").getAttribute("aria-pressed")).toBe("true");
    expect(errors).toEqual([]);
    await context.close();
  }, 120_000);
});
