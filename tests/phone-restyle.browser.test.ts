// @ts-nocheck
/** Phone restyle in a real browser: "glide to wake" by tap, click, Enter and Space, and where the top bar text really sits (for the contrast test). */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";

const PORT = 4203; // its own port: 4193 is the Phase 4C centrepiece test's, and two previews on one port broke whichever ran second
const BASE = "http://127.0.0.1:" + PORT + "/";
let preview;
let browser;
const errors = [];

beforeAll(async () => {
  const out = mkdtempSync(path.join(tmpdir(), "starborn-phone-restyle-"));
  execFileSync("npx", ["vite", "build", "--mode", "production", "--outDir", out, "--emptyOutDir", "--bypass-lock"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
  preview = spawn("npx", ["vite", "preview", "--outDir", out, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1", "--bypass-lock"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-preview.pid); } catch {}
});

async function phonePage(theme = "pink", options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(BASE, { waitUntil: "load" });
  await page.evaluate((theme) => { localStorage.clear(); localStorage.setItem("starborn.phoneTheme.v1", JSON.stringify({ version: 1, theme })); }, theme);
  await page.reload({ waitUntil: "load" });
  await page.locator("#fName").fill("Nyx");
  await page.locator("#city").click();
  await page.locator("#city").fill("Perth");
  await page.locator("#cityList [role='option']").first().waitFor();
  await page.locator("#city").press("Enter");
  await page.locator("#cityChosen").waitFor();
  await page.getByRole("button", { name: "Hatch", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("#cName")?.textContent === "Nyx");
  await page.locator("#phoneBtn").click();
  await page.locator("#phoneGlide").waitFor();
  return { context, page };
}

describe("glide to wake in a real browser", () => {
  for (const how of ["click", "tap", "Enter", "Space"]) {
    it("wakes the phone with " + how, async () => {
      const { context, page } = await phonePage("pink", how === "tap" ? { hasTouch: true } : {});
      expect(await page.evaluate(() => document.activeElement?.id)).toBe("phoneGlide");
      if (how === "click") await page.locator("#phoneGlide").click();
      if (how === "tap") await page.locator("#phoneGlide").tap();
      if (how === "Enter" || how === "Space") await page.keyboard.press(how);
      await page.locator(".phone-apps").waitFor({ timeout: 3000 });
      expect(await page.locator("#phoneScreen").getAttribute("data-screen")).toBe("home");
      await context.close();
    }, 60_000);
  }

  it("dragging the knob past 70% wakes it too", async () => {
    const { context, page } = await phonePage("teal");
    const knob = await page.locator(".phone-glide-knob").boundingBox();
    const bar = await page.locator("#phoneGlide").boundingBox();
    await page.mouse.move(knob.x + knob.width / 2, knob.y + knob.height / 2);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width - 16, knob.y + knob.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.locator(".phone-apps").waitFor({ timeout: 3000 });
    await context.close();
  }, 60_000);
});

describe("top bar text position (feeds the contrast test in phone-restyle.test.ts)", () => {
  for (const theme of ["pink", "teal"]) {
    it(theme + ": the title's line box starts at least 12px down the 48px bar, the back label's at least 7px down its 32px pill", async () => {
      const { context, page } = await phonePage(theme);
      await page.locator("#phoneGlide").click();
      await page.locator('[data-app="notes"]').click();
      await page.locator("#phoneBack").waitFor();
      await page.evaluate(() => document.fonts.ready);
      const box = await page.evaluate(() => {
        const textTop = (node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return [...range.getClientRects()].reduce((top, rect) => Math.min(top, rect.top), Infinity);
        };
        const bar = document.querySelector("#phoneBar").getBoundingClientRect();
        const label = document.querySelector("#phoneBarLabel");
        const pill = document.querySelector(".phone-back-pill");
        const pillBox = pill.getBoundingClientRect();
        const word = [...pill.childNodes].find((node) => node.nodeType === 3);
        const back = document.querySelector("#phoneBack").getBoundingClientRect();
        return {
          barHeight: bar.height,
          title: textTop(label) - bar.top,
          titleSize: parseFloat(getComputedStyle(label).fontSize),
          titleWeight: getComputedStyle(label).fontWeight,
          pillHeight: pillBox.height,
          back: textTop(word) - pillBox.top,
          backHit: [back.width, back.height],
          themeAttr: document.querySelector("#phoneDialog").dataset.phoneTheme,
        };
      });
      expect(box.themeAttr).toBe(theme);
      expect(box.barHeight).toBe(48);
      expect(box.titleSize).toBe(19);
      expect(Number(box.titleWeight)).toBe(700);
      // The range rect is the font's line box, so the glyphs themselves start lower still.
      expect(box.title).toBeGreaterThanOrEqual(12);
      expect(box.pillHeight).toBe(32);
      expect(box.back).toBeGreaterThanOrEqual(7);
      expect(box.backHit[0]).toBeGreaterThanOrEqual(44);
      expect(box.backHit[1]).toBeGreaterThanOrEqual(44);
      await context.close();
    }, 60_000);
  }

  it("had no page or console errors", () => {
    expect(errors).toEqual([]);
  });
});
