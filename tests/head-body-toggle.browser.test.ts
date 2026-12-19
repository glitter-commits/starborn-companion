// @ts-nocheck
/** The Head sign and Body sign switch in the Colours picker, in a real browser: Sun, Moon or Rising, saved on the device. */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";
import { castChart } from "../src/chart";
import { signIndex } from "../src/format";

const PORT = 4331;
const BASE = "http://127.0.0.1:" + PORT + "/";
let preview;
let browser;

beforeAll(async () => {
  const out = mkdtempSync(path.join(tmpdir(), "starborn-sources-"));
  execFileSync("npx", ["vite", "build", "--mode", "production", "--bypass-lock", "--outDir", out, "--emptyOutDir"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
  preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--outDir", out, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-preview.pid); } catch {}
});

const perth = { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" };
const born = "1999-08-04T10:30:00.000Z";
const companion = { id: "v", name: "Vesper", born, place: perth, hatchedAt: "2026-12-01T00:00:00.000Z", lastSeen: "2026-12-13T00:00:00.000Z", cheeredDates: [] };
const chart = castChart(new Date(born), perth.lat, perth.lon);
const signs = { sun: signIndex(chart.planets.Sun.lon), moon: signIndex(chart.planets.Moon.lon), rising: signIndex(chart.ascendant) };

async function openRoom() {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  await context.addInitScript((roster) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("starborn.companions.v2", JSON.stringify({ list: [roster], currentId: roster.id }));
  }, companion);
  const page = await context.newPage();
  // Pin the clock: whether the Starling is home or away depends on the date, and these tests need it home.
  await page.clock.setFixedTime(new Date("2026-12-14T03:00:00.000Z"));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: "load" });
  await page.locator("#roomTab").click();
  await page.locator("canvas.pr-sprite[data-ready='true']").waitFor();
  // The Dress them panel starts folded shut, so the room comes first: open it to reach the choices.
  await page.locator("summary.shade-title").click();
  return { context, page, errors };
}

const spriteKey = (page) => page.locator("canvas.pr-sprite").getAttribute("data-sprite");
const pressed = (page, part) => page.locator("button.source-choice[data-source='" + part + "'][aria-pressed='true']").getAttribute("data-value");

describe("Head sign and Body sign switch (browser)", () => {
  it("starts on Moon head and Sun body, then switches each part through Sun, Moon and Rising and keeps the choice", async () => {
    const { context, page, errors } = await openRoom();
    expect(await pressed(page, "head")).toBe("moon");
    expect(await pressed(page, "body")).toBe("sun");
    expect(await page.locator("button.source-choice").count()).toBe(6);
    const parse = async () => { const [head, , body] = (await spriteKey(page)).split("_"); return [Number(head), Number(body)]; };
    expect(await parse()).toEqual([signs.moon, signs.sun]);

    const head = (value) => page.locator("button.source-choice[data-source='head'][data-value='" + value + "']");
    const body = (value) => page.locator("button.source-choice[data-source='body'][data-value='" + value + "']");
    for (const source of ["sun", "rising", "moon"]) {
      await head(source).click();
      expect(await head(source).getAttribute("aria-pressed")).toBe("true");
      await page.waitForFunction(([want]) => document.querySelector("canvas.pr-sprite")?.dataset.sprite?.startsWith(want + "_"), [signs[source]]);
    }
    await head("rising").click();
    await body("moon").click();
    await page.waitForFunction(([h, b]) => /^(\d+)_\w+_(\d+)$/.test(document.querySelector("canvas.pr-sprite")?.dataset.sprite ?? "") && document.querySelector("canvas.pr-sprite").dataset.sprite.split("_")[0] === String(h) && document.querySelector("canvas.pr-sprite").dataset.sprite.split("_")[2] === String(b), [signs.rising, signs.moon]);
    expect(await pressed(page, "head")).toBe("rising");
    expect(await pressed(page, "body")).toBe("moon");
    const saved = JSON.parse(await page.evaluate(() => localStorage.getItem("starborn.avatar.v1")));
    // Per-Starling: the pick is saved under the viewed Starling's id; the device-wide starting values stay at the defaults.
    expect(saved.sourcesByStarling).toEqual({ v: { headSource: "rising", bodySource: "moon" } });
    expect(saved.headSource).toBeUndefined();
    expect(saved.bodySource).toBeUndefined();
    expect(await page.locator("#roster .roster-portrait-art[data-painted='true']").count()).toBe(1);

    await page.reload({ waitUntil: "load" });
    await page.locator("#roomTab").click();
    await page.locator("canvas.pr-sprite[data-ready='true']").waitFor();
    expect(await pressed(page, "head")).toBe("rising");
    expect(await pressed(page, "body")).toBe("moon");
    expect(await parse()).toEqual([signs.rising, signs.moon]);
    expect(errors).toEqual([]);
    await context.close();
  }, 120_000);

  it("is keyboard friendly: the choices are buttons that take Tab and Space", async () => {
    const { context, page } = await openRoom();
    const sun = page.locator("button.source-choice[data-source='head'][data-value='sun']");
    expect(await sun.evaluate((n) => n.tagName)).toBe("BUTTON");
    await sun.focus();
    await page.keyboard.press("Space");
    expect(await sun.getAttribute("aria-pressed")).toBe("true");
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.dataset.value)).toBe("moon");
    await context.close();
  }, 90_000);
});
