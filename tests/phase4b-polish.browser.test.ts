// @ts-nocheck
/** Phase 4B polish: stale circle count after Remove, one Rotate button during the prompt, Delete circle confirmation, Shared Sky legend. */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";
import { handleApi } from "../server/api";
import { ShareApi } from "../src/share/api";
import { ShareService } from "../src/share/shareService";
import { createTestD1 } from "./helpers/d1";

const PORT = 4187;
const BASE = "http://127.0.0.1:" + PORT + "/";
let preview;
let browser;
let out;

beforeAll(async () => {
  out = mkdtempSync(path.join(tmpdir(), "starborn-polish-"));
  execFileSync("npx", ["vite", "build", "--mode", "production", "--outDir", out, "--emptyOutDir", "--bypass-lock"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
  preview = spawn("npx", ["vite", "preview", "--outDir", out, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1", "--bypass-lock"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-preview.pid); } catch {}
});

async function setup() {
  const { d1, raw } = createTestD1();
  const env = { DB: d1, RATE_LIMIT_PEPPER: "test-pepper-not-a-secret", ALLOWED_ORIGINS: "http://127.0.0.1:" + PORT };
  let ip = 0;
  let invite = "";
  const errors = [];
  const nodeFetch = (input, init = {}) => handleApi(new Request("https://x.pages.dev" + input, { method: init.method, headers: { ...(init.headers ?? {}), "CF-Connecting-IP": "198.51.100." + (ip++ % 250) }, body: init.body }), env);
  const context = await browser.newContext({ viewport: { width: 430, height: 932 }, colorScheme: "dark" });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const circleReads = [];
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === "GET" && /\/circles\/[^/]+\/cards$/.test(url.pathname)) circleReads.push(url.pathname);
    const body = req.postData();
    const res = await handleApi(new Request("https://x.pages.dev" + url.pathname + url.search, { method: req.method(), headers: { ...req.headers(), "cf-connecting-ip": "198.51.100." + (ip++ % 250) }, body: body ?? undefined }), env);
    const text = await res.text();
    if (req.method() === "POST" && /\/circles$/.test(url.pathname)) { try { invite = JSON.parse(text).inviteCode ?? invite; } catch {} }
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: text });
  });
  return { page, context, env, raw, errors, circleReads, nodeFetch, getInvite: () => invite };
}

async function hatch(page, name, city, date, time) {
  if (await page.locator("#hatch").isHidden()) await page.getByRole("button", { name: "Hatch another" }).click();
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

async function openFriends(page) {
  if (!(await page.locator("#friendsDialog[open]").count())) await page.locator("#friendsBtn").click();
  await page.locator("#friendsScreen .share-panel").waitFor();
}

async function shareAndCreate(page, s) {
  await openFriends(page);
  await page.locator(".share-toggle").click();
  await page.locator("#sharePreview[open]").waitFor();
  await page.locator("#sharePreview").getByRole("button", { name: /^Share/ }).click();
  await page.waitForFunction(() => document.querySelector(".share-toggle")?.getAttribute("aria-checked") === "true");
  await page.locator("#circleName").fill("Polish Club");
  await page.locator("#circleName").press("Enter");
  await page.locator("#friendsScreen .share-circle").waitFor();
  await page.waitForTimeout(400);
}

async function friendJoins(s, name = "Orla") {
  const mem = new Map();
  const svc = new ShareService(new ShareApi(s.nodeFetch), { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v) });
  const orla = { id: "orla-local", name, born: "2001-06-15T03:00:00.000Z", place: { label: "Melbourne, Australia", lat: -37.81, lon: 144.96, tz: "Australia/Melbourne" }, hatchedAt: "2026-12-01T02:00:00.000Z", lastSeen: "2026-12-12T02:00:00.000Z", cheeredDates: [] };
  if (!(await svc.share(orla)).ok) throw new Error("friend share failed");
  if (!(await svc.joinCircle(orla.id, s.getInvite())).ok) throw new Error("friend join failed");
}

const rotateButtons = (page) => page.locator("#friendsScreen .share-circle").getByRole("button", { name: "Rotate invite code" }).count();
const countText = async (page) => (await page.locator("#friendsScreen .share-circle > p.hint").first().textContent()).trim();

describe("Phase 4B polish (browser)", () => {
  it("removing a member updates the count from 2 of 12 to 1 of 12 without reloading; one Rotate button while the prompt is open", async () => {
    const s = await setup();
    const { page } = s;
    await page.goto(BASE, { waitUntil: "load" });
    await hatch(page, "Nyx", "Perth", "1999-04-20", "07:30");
    await shareAndCreate(page, s);
    await friendJoins(s);
    await page.locator("#friendsClose").click();
    await openFriends(page);
    await page.locator("#friendsScreen .share-member").nth(1).waitFor();
    expect(await countText(page)).toBe("2 of 12 companions");
    expect(await rotateButtons(page)).toBe(1);
    const readsBefore = s.circleReads.length;

    await page.locator("#friendsScreen .share-member").filter({ hasText: "Orla" }).getByRole("button", { name: "Remove" }).click();
    await page.locator("#friendsScreen .share-prompt").waitFor();
    expect(await countText(page)).toBe("1 of 12 companions");
    expect(s.circleReads.length).toBe(readsBefore);
    expect(await rotateButtons(page)).toBe(1);
    expect(await page.locator("#friendsScreen .share-prompt").getByRole("button", { name: "Rotate invite code" }).count()).toBe(1);

    // Dismissing the prompt brings the lower Rotate button back.
    await page.locator("#friendsScreen .share-prompt").getByRole("button", { name: "Not now" }).click();
    await page.waitForTimeout(200);
    expect(await page.locator("#friendsScreen .share-prompt").count()).toBe(0);
    expect(await rotateButtons(page)).toBe(1);

    // Completing the rotation from the prompt also brings it back.
    await friendJoins(s, "Mira");
    await page.locator("#friendsClose").click();
    await openFriends(page);
    await page.locator("#friendsScreen .share-member").filter({ hasText: "Mira" }).waitFor();
    await page.locator("#friendsScreen .share-member").filter({ hasText: "Mira" }).getByRole("button", { name: "Remove" }).click();
    await page.locator("#friendsScreen .share-prompt").waitFor();
    expect(await rotateButtons(page)).toBe(1);
    await page.locator("#friendsScreen .share-prompt").getByRole("button", { name: "Rotate invite code" }).click();
    await page.waitForFunction(() => !document.querySelector("#friendsScreen .share-prompt"));
    expect(await rotateButtons(page)).toBe(1);
    expect(s.errors).toEqual([]);
    await s.context.close();
  }, 120_000);

  it("Delete circle asks first: Keep circle cancels, Delete circle confirms; the button has the danger style", async () => {
    const s = await setup();
    const { page } = s;
    await page.goto(BASE, { waitUntil: "load" });
    await hatch(page, "Nyx", "Perth", "1999-04-20", "07:30");
    await shareAndCreate(page, s);
    const del = page.locator("#friendsScreen .share-circle .share-danger-zone").getByRole("button", { name: "Delete circle" });
    expect(await del.count()).toBe(1);
    expect(await del.getAttribute("class")).toContain("share-danger");
    // Not in the same action row as Rotate.
    expect(await page.locator("#friendsScreen .share-circle .form-actions").getByRole("button", { name: "Delete circle" }).count()).toBe(0);

    await del.click();
    const confirm = page.locator("#friendsScreen .share-danger-confirm");
    await confirm.waitFor();
    expect(await confirm.textContent()).toContain("Delete Polish Club?");
    await confirm.getByRole("button", { name: "Keep circle" }).click();
    await page.waitForTimeout(200);
    expect(await page.locator("#friendsScreen .share-danger-confirm").count()).toBe(0);
    expect(Number(s.raw.prepare("SELECT COUNT(*) AS n FROM circles").get().n)).toBe(1);

    await del.click();
    await confirm.waitFor();
    await confirm.getByRole("button", { name: "Delete circle" }).click();
    await page.waitForFunction(() => !document.querySelector("#friendsScreen .share-circle"));
    expect(Number(s.raw.prepare("SELECT COUNT(*) AS n FROM circles").get().n)).toBe(0);
    expect(s.errors).toEqual([]);
    await s.context.close();
  }, 120_000);

  it("Shared Sky legend names each pin colour when friend pins are showing, and keeps Birth places otherwise", async () => {
    const s = await setup();
    const { page } = s;
    await page.goto(BASE, { waitUntil: "load" });
    await hatch(page, "Nyx", "Perth", "1999-04-20", "07:30");
    const openGlobe = async () => {
      await page.locator("#homeStage[data-view='room']").waitFor({ timeout: 20000 });
      await page.locator("#globeTab").click();
      await page.waitForFunction(() => !document.querySelector(".home-loading"), null, { timeout: 20000 });
      await page.waitForTimeout(800);
    };
    await openGlobe();
    expect((await page.locator(".home-legend").textContent()).trim()).toBe("Birth places");
    expect(await page.locator(".home-legend-list").count()).toBe(0);

    await shareAndCreate(page, s);
    await friendJoins(s);
    await page.locator("#friendsClose").click();
    await page.reload({ waitUntil: "load" });
    await openFriends(page);
    await page.locator("#friendsScreen .share-member").nth(1).waitFor();
    await page.locator("#friendsClose").click();
    await openGlobe();
    const items = await page.locator(".home-legend-list li").allTextContents();
    expect(items.map((t) => t.trim())).toEqual(["Your companions", "Friends"]);
    const colours = await page.evaluate(() => {
      const dot = (sel) => getComputedStyle(document.querySelector(sel)).backgroundColor;
      return { current: dot(".home-legend-dot-current"), friend: dot(".home-legend-dot-friend") };
    });
    expect(colours.current).toBe("rgb(255, 138, 76)"); // --ember #ff8a4c, the companion showing now
    expect(colours.friend).toBe("rgb(142, 192, 224)"); // --friend-pin #8ec0e0
    await page.screenshot({ path: "/workspace/star-companion/screenshots-phase4b/polish-shared-sky-legend.png" });
    expect(s.errors).toEqual([]);
    await s.context.close();
  }, 120_000);
});

describe("Phase 4B polish (source)", () => {
  it("friend pins use --friend-pin in both the 3D globe and the flat globe", () => {
    expect(readFileSync(path.resolve("src/room/scene3d.ts"), "utf8")).toContain('pin.friend ? "--friend-pin"');
    expect(readFileSync(path.resolve("src/room/fallback2d.ts"), "utf8")).toContain('pin.friend ? "--friend-pin"');
  });
});
