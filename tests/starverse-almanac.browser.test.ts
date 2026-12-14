// @ts-nocheck
/** The Starverse Almanac in a real browser: open by click and keyboard, cover flip, page turns, glyph tabs, Escape, reduced motion, phones. */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";

const PORT = 4317;
const BASE = "http://127.0.0.1:" + PORT + "/";
let preview;
let browser;

beforeAll(async () => {
  const out = mkdtempSync(path.join(tmpdir(), "starborn-almanac-"));
  execFileSync("npx", ["vite", "build", "--mode", "production", "--bypass-lock", "--outDir", out, "--emptyOutDir"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
  preview = spawn("npx", ["vite", "preview", "--bypass-lock", "--outDir", out, "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 300)); } }
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
}, 120_000);

afterAll(async () => {
  await browser?.close();
  try { process.kill(-preview.pid); } catch {}
});

async function room(options = {}) {
  const context = await browser.newContext({ viewport: options.viewport ?? { width: 1280, height: 860 }, reducedMotion: options.reduced ? "reduce" : "no-preference", hasTouch: !!options.touch });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("requestfailed", (r) => errors.push("failed " + r.url()));
  page.on("response", (r) => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
  page.on("request", (r) => requests.push(r.url()));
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
  await page.locator(".pr-frame .pr-book").waitFor({ state: "attached" });
  await page.waitForFunction(() => document.querySelector(".pr-book-prop")?.complete);
  return { context, page, errors, requests };
}

const state = (page) => page.evaluate(() => {
  const book = document.querySelector(".alm-book");
  return {
    open: !!document.querySelector("#almanacDialog")?.open,
    state: book?.dataset.state,
    pos: Number(book?.dataset.pos),
    pages: [...document.querySelectorAll(".alm-slot .alm-page")].map((p) => p.dataset.planet),
    current: [...document.querySelectorAll(".alm-tab[aria-current='true']")].map((t) => t.dataset.planet),
    focus: document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.className,
  };
});
const settle = (page) => page.waitForFunction(() => !document.querySelector(".alm-leaf"), null, { timeout: 3000 });

describe("The Starverse Almanac", () => {
  it("is in the room as a labelled button, and opens by click with the cover flip into Sun and Moon", async () => {
    const { context, page, errors, requests } = await room();
    expect(requests.some((u) => /starverse-book-(cover|spread)/.test(u))).toBe(false);
    expect(requests.some((u) => u.includes("starverse-book-prop.webp"))).toBe(true);
    const order = await page.evaluate(() => [...document.querySelector(".pr-inner").children].map((n) => n.className));
    expect(order).toEqual(["pr-sky", "pr-layer pr-back", "pr-book", "pr-companion", "pr-layer pr-front"]);
    await page.getByRole("button", { name: "Open the Starverse Almanac" }).click();
    await page.locator("#almanacDialog[open]").waitFor();
    expect((await state(page)).state).toMatch(/closed|opening/);
    await page.waitForFunction(() => document.querySelector(".alm-book")?.dataset.state === "open", null, { timeout: 5000 });
    const s = await state(page);
    expect(s.pages).toEqual(["sun", "moon"]);
    expect(s.current).toEqual(["sun", "moon"]);
    expect(s.focus).toBe("Next page");
    expect(await page.locator(".alm-tab").count()).toBe(12);
    expect(await page.locator(".alm-tab[data-soon='true']").evaluateAll((tabs) => tabs.map((t) => t.getAttribute("aria-label")))).toEqual(["Uranus, coming soon", "Neptune, coming soon", "Pluto, coming soon"]);
    expect(requests.some((u) => u.includes("starverse-book-cover.webp"))).toBe(true);
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("turns pages with Next, Prev and the arrow keys, with a 3D leaf, and jumps with the glyph tabs", async () => {
    const { context, page, errors } = await room();
    await page.getByRole("button", { name: "Open the Starverse Almanac" }).click();
    await page.waitForFunction(() => document.querySelector(".alm-book")?.dataset.state === "open", null, { timeout: 5000 });
    await page.getByRole("button", { name: "Next page" }).click();
    expect(await page.locator(".alm-leaf[data-dir='next']").count()).toBe(1);
    await settle(page);
    expect((await state(page)).pages).toEqual(["rising", "mercury"]);
    await page.keyboard.press("ArrowRight");
    await settle(page);
    expect((await state(page)).pages).toEqual(["venus", "mars"]);
    await page.keyboard.press("ArrowLeft");
    await settle(page);
    expect((await state(page)).pages).toEqual(["rising", "mercury"]);
    await page.getByRole("button", { name: "Previous page" }).click();
    await settle(page);
    expect((await state(page)).pages).toEqual(["sun", "moon"]);
    expect(await page.getByRole("button", { name: "Previous page" }).isDisabled()).toBe(true);
    await page.getByRole("button", { name: "Pluto, coming soon" }).click();
    await settle(page);
    const s = await state(page);
    expect(s.pages).toEqual(["neptune", "pluto"]);
    expect(s.current).toEqual(["neptune", "pluto"]);
    expect(await page.locator(".alm-slot .alm-soon").allTextContents()).toEqual(["Coming soon", "Coming soon"]);
    expect(await page.getByRole("button", { name: "Next page" }).isDisabled()).toBe(true);
    await page.getByRole("button", { name: "Jupiter" }).click();
    await settle(page);
    expect((await state(page)).pages).toEqual(["jupiter", "saturn"]);
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("opens from the keyboard, closes with Escape and the close button, and gives focus back to the book", async () => {
    const { context, page, errors } = await room();
    await page.locator(".pr-book-hit").focus();
    await page.keyboard.press("Enter");
    await page.locator("#almanacDialog[open]").waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#almanacDialog")?.open);
    expect(await page.evaluate(() => document.activeElement?.className)).toBe("pr-book-hit");
    await page.keyboard.press("Space");
    await page.locator("#almanacDialog[open]").waitFor();
    await page.getByRole("button", { name: "Close the Starverse Almanac" }).click();
    await page.waitForFunction(() => !document.querySelector("#almanacDialog")?.open);
    expect(await page.evaluate(() => document.activeElement?.className)).toBe("pr-book-hit");
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("with reduced motion: no float or glow pulse, the cover cross-fades, and pages change instantly", async () => {
    const { context, page, errors } = await room({ reduced: true });
    const anim = await page.evaluate(() => [".pr-book-float", ".pr-book-glow"].map((s) => getComputedStyle(document.querySelector(s)).animationName));
    expect(anim).toEqual(["none", "none"]);
    await page.getByRole("button", { name: "Open the Starverse Almanac" }).click();
    await page.locator("#almanacDialog[open]").waitFor();
    expect((await state(page)).state).toBe("open");
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".alm-cover")).transform)).toBe("none");
    await page.keyboard.press("ArrowRight");
    expect(await page.locator(".alm-leaf").count()).toBe(0);
    expect((await state(page)).pages).toEqual(["rising", "mercury"]);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#almanacDialog")?.open);
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);

  it("on a 390px phone shows one readable page at a time, 12 pages, with text inside the page", async () => {
    const { context, page, errors } = await room({ viewport: { width: 390, height: 844 }, touch: true });
    await page.getByRole("button", { name: "Open the Starverse Almanac" }).tap();
    await page.waitForFunction(() => document.querySelector(".alm-book")?.dataset.state === "open", null, { timeout: 5000 });
    expect((await state(page)).pages).toEqual(["sun"]);
    expect(await page.locator(".alm-count").textContent()).toBe("Page 1 of 12");
    const fit = await page.evaluate(() => {
      const p = document.querySelector(".alm-slot .alm-page");
      const body = getComputedStyle(p.querySelector(".alm-body"));
      return { font: parseFloat(body.fontSize), fits: p.scrollHeight <= p.clientHeight + 1, inside: p.getBoundingClientRect().right <= document.querySelector(".alm-spread").getBoundingClientRect().right };
    });
    expect(fit.font).toBeGreaterThanOrEqual(13);
    expect(fit.fits).toBe(true);
    expect(fit.inside).toBe(true);
    await page.getByRole("button", { name: "Next page" }).tap();
    await settle(page);
    expect((await state(page)).pages).toEqual(["moon"]);
    await page.getByRole("button", { name: "Pluto, coming soon" }).tap();
    await settle(page);
    expect((await state(page)).pages).toEqual(["pluto"]);
    expect(errors).toEqual([]);
    await context.close();
  }, 90_000);
});
