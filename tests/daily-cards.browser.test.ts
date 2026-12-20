// @ts-nocheck
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";

const html = readFileSync("index.html", "utf8");
const css = ["src/style.css", "src/chrome.css"].map((p) => readFileSync(p, "utf8")).join("\n");
const coming = html.match(/<section id="comingSoon"[\s\S]*?<\/section>/)[0];
let browser;
beforeAll(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true });
});
afterAll(async () => { await browser?.close(); });

describe("responsive page cards in the browser", () => {
  it("keeps all six paper colours in light mode and fits narrow screens", async () => {
    const page = await browser.newPage({ viewport: { width: 320, height: 900 } });
    await page.setContent(`<style>${css}</style><main style="margin:16px">${coming}</main>`);
    const colours = () => page.locator(".coming-soon-card").evaluateAll((nodes) => nodes.map((node) => ({ background: getComputedStyle(node).backgroundColor, ink: getComputedStyle(node).color })));
    const dark = await colours();
    await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });
    const light = await colours();
    expect(light.map((card) => card.ink)).toEqual(dark.map((card) => card.ink));
    for (const card of [...dark, ...light]) {
      // color-mix resolves to color(srgb ...) in Chromium. Paper must remain light.
      const channels = card.background.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/)?.slice(1).map(Number);
      expect(channels).toHaveLength(3);
      expect(Math.min(...channels)).toBeGreaterThan(0.6);
    }
    expect(dark).toHaveLength(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.close();
  });
});
