// @ts-nocheck
/** Phase 4C (browser): when the crescent model is requested, the Flat view cutout, data saver, and the three phone screenshots. */
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";
import { handleApi } from "../server/api";
import { ShareApi } from "../src/share/api";
import { ShareService } from "../src/share/shareService";
import { createTestD1 } from "./helpers/d1";

const PORT = 4193;
const BASE = "http://127.0.0.1:" + PORT + "/";
const SHOTS = process.env.PHASE4C_SHOTS ?? "/workspace/star-companion/screenshots-phase4c-v2";
let preview;
let browser;

beforeAll(async () => {
  const out = mkdtempSync(path.join(tmpdir(), "starborn-4c-"));
  execFileSync("npx", ["vite", "build", "--mode", "production", "--outDir", out, "--emptyOutDir", "--bypass-lock"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
  preview = spawn("npx", ["vite", "preview", "--outDir", out, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1", "--bypass-lock"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  mkdirSync(SHOTS, { recursive: true });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-preview.pid); } catch {}
});

async function setup(opts = {}) {
  const { d1 } = createTestD1();
  const env = { DB: d1, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret", ALLOWED_ORIGINS: "http://127.0.0.1:" + PORT };
  let ip = 0;
  let invite = "";
  const errors = [];
  const models = [];
  const nodeFetch = (input, init = {}) => handleApi(new Request("https://x.pages.dev" + input, { method: init.method, headers: { ...(init.headers ?? {}), "CF-Connecting-IP": "198.51.100." + (ip++ % 250) }, body: init.body }), env);
  const context = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, colorScheme: opts.light ? "light" : "dark", reducedMotion: opts.reducedMotion ? "reduce" : "no-preference" });
  if (opts.saveData) await context.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }));
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", (req) => { if (/crescent-moon/.test(req.url())) models.push(path.basename(new URL(req.url()).pathname)); });
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const body = req.postData();
    const res = await handleApi(new Request("https://x.pages.dev" + url.pathname + url.search, { method: req.method(), headers: { ...req.headers(), "cf-connecting-ip": "198.51.100." + (ip++ % 250) }, body: body ?? undefined }), env);
    const text = await res.text();
    if (req.method() === "POST" && /\/circles$/.test(url.pathname)) { try { invite = JSON.parse(text).inviteCode ?? invite; } catch {} }
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: text });
  });
  return { page, context, errors, models, nodeFetch, getInvite: () => invite };
}

async function hatch(page, name, city, date, time) {
  await page.locator("#fName").fill(name);
  await page.locator("#city").click();
  await page.locator("#city").fill(city);
  await page.locator("#cityList [role='option']").first().waitFor();
  await page.locator("#city").press("Enter");
  await page.locator("#cityChosen").waitFor();
  await page.getByLabel("Pick a moment").check();
  await page.locator("#fDate").fill(date);
  await page.locator("#fTime").fill(time);
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction((n) => document.querySelector("#cName")?.textContent === n, name);
}

async function openGlobe(page, settle = 1800) {
  await page.locator("#homeStage[data-view='room']").waitFor({ timeout: 20000 });
  await page.locator("#globeTab").click();
  await page.waitForFunction(() => !document.querySelector(".home-loading"), null, { timeout: 20000 });
  await page.waitForTimeout(settle);
}

/** Scroll the Sky & Room stage to the top of the phone screen, then take the shot. */
async function shoot(page, file) {
  await page.locator(".home-card").evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8));
  await page.waitForTimeout(500);
  await page.screenshot({ path: SHOTS + "/" + file });
}

async function addFriend(s) {
  const { page } = s;
  await page.locator("#friendsBtn").click();
  await page.locator("#friendsScreen .share-panel").waitFor();
  await page.locator(".share-toggle").click();
  await page.locator("#sharePreview[open]").waitFor();
  await page.locator("#sharePreview").getByRole("button", { name: /^Share/ }).click();
  await page.waitForFunction(() => document.querySelector(".share-toggle")?.getAttribute("aria-checked") === "true");
  await page.locator("#circleName").fill("Crescent Club");
  await page.locator("#circleName").press("Enter");
  await page.locator("#friendsScreen .share-circle").waitFor();
  await page.waitForTimeout(400);
  const mem = new Map();
  const svc = new ShareService(new ShareApi(s.nodeFetch), { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) });
  const orla = { id: "orla-local", name: "Orla", born: "2001-06-15T03:00:00.000Z", place: { label: "Melbourne, Australia", lat: -37.81, lon: 144.96, tz: "Australia/Melbourne" }, hatchedAt: "2026-12-01T02:00:00.000Z", lastSeen: "2026-12-12T02:00:00.000Z", cheeredDates: [] };
  if (!(await svc.share(orla)).ok) throw new Error("friend share failed");
  if (!(await svc.joinCircle(orla.id, s.getInvite())).ok) throw new Error("friend join failed");
  await page.locator("#friendsClose").click();
  await page.reload({ waitUntil: "load" });
  // The friends' cards load when the Friends screen opens. Open it once so their pins are known, then close it.
  await page.locator("#friendsBtn").click();
  await page.locator("#friendsScreen .share-member").nth(1).waitFor();
  await page.locator("#friendsClose").click();
}

describe("Phase 4C centrepiece (browser)", () => {
  it("the model is requested only when Shared Sky opens in 3D; the 3D view shows the crescent and the screenshots look right", async () => {
    const s = await setup();
    const { page } = s;
    await page.goto(BASE, { waitUntil: "load" });
    await hatch(page, "Nyx", "Perth", "1999-04-20", "07:30");
    await page.locator("#homeStage[data-view='room']").waitFor({ timeout: 20000 });
    expect(await page.locator("#homeShow").count()).toBe(0);
    expect(s.models).toEqual([]); // the Room shows on its own and never fetches the globe model
    await openGlobe(page, 3000);
    expect(s.models).toEqual(["crescent-moon-draco.glb"]);
    // In 3D the Flat view switch is off: dashed outline, no fill.
    expect(await page.evaluate(() => ({ border: getComputedStyle(document.querySelector("#homeFlat")).borderTopStyle, pressed: document.querySelector("#homeFlat").getAttribute("aria-pressed") }))).toEqual({ border: "dashed", pressed: "false" });
    await shoot(page, "01-shared-sky-3d-crescent.png");
    // Tabs back and forth: the parsed model is cached, so it is not downloaded again.
    await page.locator("#roomTab").click();
    await page.waitForTimeout(400);
    await page.locator("#globeTab").click();
    await page.waitForTimeout(1500);
    expect(s.models).toEqual(["crescent-moon-draco.glb"]);
    expect(s.errors).toEqual([]);
    await s.context.close();
  }, 120_000);

  it("Flat view shows the cutout behind the SVG globe and never requests the model", async () => {
    const s = await setup();
    const { page } = s;
    await page.goto(BASE, { waitUntil: "load" });
    await hatch(page, "Nyx", "Perth", "1999-04-20", "07:30");
    await page.locator("#homeStage[data-view='room']").waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: "Flat view" }).click();
    await page.locator("#globeTab").click();
    await page.locator(".home-flat svg .globe-cutout").waitFor();
    await page.locator("#globeTab[aria-pressed='true']").waitFor();
    await page.waitForFunction(() => getComputedStyle(document.querySelector("#globeTab")).backgroundColor === "rgb(69, 37, 89)");
    await page.waitForTimeout(800);
    expect(await page.locator(".home-flat svg .globe-cutout").getAttribute("aria-hidden")).toBe("true");
    // Pins and labels are never smaller on screen than before Phase 4C (the old 400-unit drawing filled the stage width), and every pin has a 22 px+ hit area.
    const m = await page.evaluate(() => {
      const svg = document.querySelector(".home-flat svg");
      const dot = document.querySelector(".globe-pin circle:not(.globe-pin-hit)");
      const text = document.querySelector(".globe-pin text");
      const hit = document.querySelector(".globe-pin-hit").getBoundingClientRect();
      return { scale: svg.getScreenCTM().a, r: Number(dot.getAttribute("r")), font: Number(text.getAttribute("font-size")), hitW: hit.width, hitH: hit.height, stageW: document.querySelector("#homeStage").getBoundingClientRect().width };
    });
    const old = m.stageW / 400; // px per unit of the old drawing
    expect(m.r * m.scale).toBeGreaterThanOrEqual(8 * old * 0.98);
    expect(m.font * m.scale).toBeGreaterThanOrEqual(13 * old * 0.98);
    expect(m.hitW).toBeGreaterThanOrEqual(22);
    expect(m.hitH).toBeGreaterThanOrEqual(22);
    // Flat view reads as a mode switch, not a second selected tab.
    const look = await page.evaluate(() => {
      const css = (sel) => getComputedStyle(document.querySelector(sel));
      return { flatBg: css("#homeFlat").backgroundColor, flatBorder: css("#homeFlat").borderTopStyle, tabBg: css("#globeTab").backgroundColor, tabBorder: css("#globeTab").borderTopStyle, pressed: document.querySelector("#homeFlat").getAttribute("aria-pressed") };
    });
    expect(look.pressed).toBe("true");
    expect(look.flatBg).not.toBe(look.tabBg);
    expect(look.tabBg).toBe("rgb(69, 37, 89)"); // the selected tab is the solid plum pill (#452559, Velvet Plum & Gold)
    expect(look.flatBorder).not.toBe(look.tabBorder === "solid" ? "dashed" : "solid"); // pressed: solid outline

    expect(s.models).toEqual(["crescent-moon-cutout.webp"]);
    await shoot(page, "02-shared-sky-flat-cutout.png");
    expect(s.errors).toEqual([]);
    await s.context.close();
  }, 120_000);

  it("data saver skips the model and draws the cutout in 3D", async () => {
    const s = await setup({ saveData: true });
    const { page } = s;
    await page.goto(BASE, { waitUntil: "load" });
    await hatch(page, "Nyx", "Perth", "1999-04-20", "07:30");
    await openGlobe(page, 2500);
    expect(s.models).toEqual(["crescent-moon-cutout.webp"]);
    await shoot(page, "04-shared-sky-3d-data-saver-cutout.png");
    expect(s.errors).toEqual([]);
    await s.context.close();
  }, 120_000);

  it("light theme with a friend's pin, and reduced motion shows the crescent completely still", async () => {
    const s = await setup({ light: true, reducedMotion: true });
    const { page } = s;
    await page.goto(BASE, { waitUntil: "load" });
    await hatch(page, "Nyx", "Perth", "1999-04-20", "07:30");
    await addFriend(s);
    await openGlobe(page, 3000);
    expect(s.models).toEqual(["crescent-moon-draco.glb"]);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--globe-fill").trim())).toMatch(/^#[0-9a-f]{6}$/);
    await shoot(page, "03-shared-sky-light-theme.png");
    // Still: two frames a second apart are identical. Headless WebGL can lag one
    // settle frame, so wait until a pair matches rather than failing the first pair.
    let previous = await page.locator(".home-canvas").screenshot();
    let still = false;
    for (let i = 0; i < 4; i++) {
      await page.waitForTimeout(1200);
      const next = await page.locator(".home-canvas").screenshot();
      if (Buffer.compare(previous, next) === 0) {
        still = true;
        break;
      }
      previous = next;
    }
    expect(still).toBe(true);
    // With the sculpture in the scene, every pin is still tappable on the canvas (pin dot sits half a label height under its label).
    for (const name of ["Orla", "Nyx"]) {
      const box = await page.locator(".globe-label", { hasText: name }).boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height * 1.5);
      expect(await page.locator(".home-pin-button", { hasText: name }).getAttribute("aria-pressed"), name).toBe("true");
    }
    expect(s.errors).toEqual([]);
    await s.context.close();
  }, 120_000);
});
