// @ts-nocheck
/** The 2D painted-room sprite draws the player's chosen charm (not a fixed sun) and a warm gold foot hoop, like the 3D companion. */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";

const PORT = 4297;
const BASE = "http://127.0.0.1:" + PORT + "/";
let preview;
let browser;

beforeAll(async () => {
  const out = mkdtempSync(path.join(tmpdir(), "starborn-charm-"));
  execFileSync("npx", ["vite", "build", "--mode", "production", "--bypass-lock", "--outDir", out, "--emptyOutDir"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
  preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--outDir", out, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-preview.pid); } catch {}
});

async function flatRoom(avatarPrefs) {
  const context = await browser.newContext({ viewport: { width: 430, height: 932 } });
  await context.addInitScript((prefs) => localStorage.setItem("starborn.avatar.v1", JSON.stringify(prefs)), avatarPrefs);
  const page = await context.newPage();
  // Pin the clock: whether the Starling is home or away depends on the date, and these tests need it home.
  await page.clock.setFixedTime(new Date("2026-12-14T03:00:00.000Z"));
  const requests = [];
  const errors = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + "?dev=1");
  await page.locator("#fName").fill("Nyx");
  await page.locator("#city").click();
  await page.locator("#city").fill("Perth");
  await page.locator("#cityList [role='option']").first().waitFor();
  await page.locator("#city").press("Enter");
  await page.locator("#cityChosen").waitFor();
  await page.getByLabel("Pick a moment").check();
  await page.locator("#fDate").fill("1999-04-20");
  await page.locator("#fTime").fill("07:30");
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Nyx");
  await page.locator("#roomTab").click();
  await page.locator(".pr-frame").waitFor();
  await page.getByRole("button", { name: "Flat view" }).click();
  await page.waitForFunction(() => document.querySelector(".pr-frame")?.dataset.companion === "sprite" && document.querySelector(".pr-sprite-charm img")?.complete);
  const info = await page.evaluate(() => {
    const slot = document.querySelector(".pr-sprite-charm");
    const before = getComputedStyle(document.querySelector(".pr-glow"), "::before");
    const glow = getComputedStyle(document.querySelector(".pr-glow"));
    const img = slot.querySelector("img");
    return { charm: slot.dataset.charm, painted: slot.dataset.painted, src: img?.getAttribute("src") ?? "", loaded: (img?.naturalWidth ?? 0) > 0, svg: slot.innerHTML, borderColor: before.borderTopColor, glowBackground: glow.backgroundImage, hasImgCharm: !!document.querySelector("img[src*='charm-']") };
  });
  await context.close();
  return { info, requests, errors };
}

describe("painted room 2D sprite: chosen charm and gold hoop", () => {
  it("draws the picked charm live, not a fixed sun picture, and follows the picker", async () => {
    const own = await flatRoom({ version: 1, pilotRoom: "taurus" });
    const picks = {};
    for (let sign = 0; sign < 12; sign++) picks[sign] = "7.1"; // Scorpio's crystal shard for any Rising sign
    const picked = await flatRoom({ version: 1, pilotRoom: "taurus", charms: picks });
    expect(picked.info.charm).toBe("7.1");
    expect(own.info.charm).not.toBe("7.1");
    // Kojima's painted charm sprite for the picked charm, not a fixed sun picture.
    expect(picked.info.src).toContain("art/items/charms/charm-7.1.webp");
    expect(own.info.src).toMatch(/art\/items\/charms\/charm-\d+\.0\.webp$/);
    expect(picked.info.src).not.toBe(own.info.src);
    for (const run of [own, picked]) {
      expect(run.info.painted).toBe("true");
      expect(run.info.loaded).toBe(true);
      expect(run.requests.filter((url) => url.includes("art/items/charms/icons/"))).toEqual(expect.any(Array));
      expect(run.requests.filter((url) => /charm-(sun|crescent)/.test(url))).toEqual([]);
      expect(run.errors).toEqual([]);
    }
  }, 90_000);

  it("uses a warm gold hoop with no teal or Rising colour in the foot light", async () => {
    const run = await flatRoom({ version: 1, pilotRoom: "aries" });
    expect(run.info.borderColor).toBe("rgb(230, 179, 79)");
    expect(run.info.glowBackground).toContain("rgba(255, 222, 160");
    expect(run.info.glowBackground).not.toMatch(/color-mix|var\(/);
  }, 90_000);
});
