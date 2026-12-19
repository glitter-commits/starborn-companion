// @ts-nocheck
/** Real layout boxes: phones stack panels; desktop balances them into two columns. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium } from "playwright-core";

const css = readFileSync(path.resolve("src/style.css"), "utf8");

const pageHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><style>${css}</style></head>
<body>
<section class="layout" id="companion">
  <article class="card who" style="height:var(--who, 360px)">Profile<button type="button">Their phone</button></article>
  <article class="card home-card" id="homeCard" style="height:var(--home, 720px)">Sky &amp; Room</article>
  <article class="card sky" style="height:180px">Today's sky</article>
  <article class="card diary" style="height:48px">This week</article>
  <article class="card" id="goalCard" style="height:80px">The goal</article>
  <article class="card traits-card" style="height:var(--traits, 420px)">From the chart</article>
  <article class="card wheel-card"><h2>Natal chart</h2><div class="wheel"><svg viewBox="0 0 640 640"></svg></div></article>
  <div class="actions" style="height:44px">Actions</div>
</section>
</body></html>`;

let browser;

beforeAll(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
});

afterAll(async () => {
  await browser?.close();
});

async function layoutState(page) {
  return page.evaluate(() => {
    const layout = document.querySelector(".layout");
    const children = [...layout.children];
    return {
      columns: getComputedStyle(layout).columnCount,
      columnGap: getComputedStyle(layout).columnGap,
      children: children.map((child) => {
        const rect = child.getBoundingClientRect();
        return { id: child.id, left: Math.round(rect.left), top: Math.round(rect.top), bottom: Math.round(rect.bottom), breakInside: getComputedStyle(child).breakInside };
      }),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
}

describe("responsive companion layout", () => {
  for (const width of [375, 768]) {
    it(`stacks the panels in page order at ${width}px`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.setContent(pageHtml, { waitUntil: "load" });
      const state = await layoutState(page);
      expect(state.columns).toBe("auto");
      expect(new Set(state.children.map((child) => child.left)).size).toBe(1);
      // The room (homeCard) is the first thing on load, so it sits at the top; the rest keep their page order below it.
      const visual = [...state.children].sort((a, b) => a.top - b.top);
      expect(visual[0].id).toBe("homeCard");
      expect(visual.every((child, index, list) => index === 0 || child.top >= list[index - 1].bottom)).toBe(true);
      expect(state.overflow).toBeLessThanOrEqual(1);
      await page.close();
    }, 30_000);
  }

  for (const width of [960, 1280, 1440]) {
    it(`balances all panels into two columns without overflow at ${width}px`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.setContent(pageHtml, { waitUntil: "load" });
      const state = await layoutState(page);
      expect(state.columns).toBe("2");
      expect(state.columnGap).toBe("16px");
      expect(new Set(state.children.map((child) => child.left)).size).toBe(2);
      expect(state.children.every((child) => child.breakInside === "avoid")).toBe(true);
      expect(state.overflow).toBeLessThanOrEqual(1);
      await page.close();
    }, 30_000);
  }
});
