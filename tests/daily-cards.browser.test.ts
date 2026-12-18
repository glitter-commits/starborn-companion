// @ts-nocheck
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";

const html = readFileSync("index.html", "utf8");
const css = ["src/style.css", "src/phone/phone.css", "src/chrome.css"].map((p) => readFileSync(p, "utf8")).join("\n");
const letter = html.match(/<article class="letter text-phone">[\s\S]*?<\/article>/)[0];
const coming = html.match(/<section id="comingSoon"[\s\S]*?<\/section>/)[0];
let browser;
beforeAll(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true });
});
afterAll(async () => { await browser?.close(); });

describe("daily cards in the browser", () => {
  for (const width of [320, 360, 1280]) {
    it(`keeps the start and end of a long daily text reachable at ${width}px`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 700 } });
      await page.setContent(`<style>${css}</style><main style="margin:16px;max-width:552px">${letter}</main>`);
      await page.locator("#message").evaluate((node) => { node.textContent = "A longer daily text with a memory and gossip from another Starling. ".repeat(12); });
      const thread = page.locator(".text-phone-thread");
      expect(await thread.getAttribute("tabindex")).toBe("0");
      const start = await thread.evaluate((node) => {
        const top = node.getBoundingClientRect().top;
        return { top, messageTop: node.querySelector(".phone-notice").getBoundingClientRect().top, scrollHeight: node.scrollHeight, height: node.clientHeight };
      });
      expect(start.messageTop).toBeGreaterThanOrEqual(start.top - 1);
      expect(start.scrollHeight).toBeGreaterThan(start.height);
      await thread.evaluate((node) => { node.scrollTop = node.scrollHeight; });
      expect(await thread.evaluate((node) => node.querySelector(".text-phone-stamp").getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom + 1)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.close();
    });
  }

  it("keeps the desktop week compact beside a tall daily section", async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.setContent(`<style>${css}.layout{grid-template-areas:'today diary';grid-template-rows:auto}</style><section class="layout" style="margin:16px"><div class="today-stack" style="height:1000px"></div><article class="card diary"><h2>This week</h2><div class="diary-entries">${"<p>A day in their week.</p>".repeat(40)}</div></article></section>`);
    const size = await page.locator(".diary").evaluate((node) => ({ height: node.getBoundingClientRect().height, listHeight: node.querySelector(".diary-entries").clientHeight }));
    expect(size.height).toBeLessThan(600);
    expect(size.listHeight).toBeLessThanOrEqual(448);
    await page.close();
  });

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
