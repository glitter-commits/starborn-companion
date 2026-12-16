// @ts-nocheck
/** Real layout boxes: on a phone the natal chart stays below the profile and the room. From 900px it sits in the left column, directly under From the chart, and does not cross into Sky & Room. */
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
  <div class="today-stack">
    <article class="card sky" style="height:180px">Today's sky</article>
    <article class="letter" style="height:140px">A text</article>
  </div>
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

async function boxes(page) {
  return page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, width: r.width };
    };
    const svg = document.querySelector(".wheel svg");
    const svgBox = svg ? svg.getBoundingClientRect() : null;
    return {
      who: box(".who"),
      home: box(".home-card"),
      traits: box(".traits-card"),
      wheel: box(".wheel-card"),
      layout: box(".layout"),
      svg: svgBox ? { width: svgBox.width, height: svgBox.height } : null,
      overflow: document.querySelector(".wheel-card").scrollWidth - document.querySelector(".wheel-card").clientWidth,
    };
  });
}

describe("natal chart sits with From the chart", () => {
  for (const width of [375, 768]) {
    it(`keeps the chart below the profile and the room at ${width}px`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.setContent(pageHtml, { waitUntil: "load" });
      for (const heights of [
        { who: "360px", home: "720px", traits: "420px" },
        { who: "280px", home: "1600px", traits: "200px" },
      ]) {
        await page.evaluate((next) => {
          const layout = document.querySelector(".layout");
          layout.style.setProperty("--who", next.who);
          layout.style.setProperty("--home", next.home);
          layout.style.setProperty("--traits", next.traits);
        }, heights);
        const placed = await boxes(page);
        expect(placed.who.top).toBeLessThanOrEqual(placed.home.top + 1);
        expect(placed.wheel.top).toBeGreaterThanOrEqual(placed.who.bottom - 1);
        expect(placed.wheel.top).toBeGreaterThanOrEqual(placed.home.bottom - 1);
        expect(placed.wheel.top - placed.traits.bottom).toBeLessThanOrEqual(24);
        expect(placed.overflow).toBeLessThanOrEqual(1);
      }
      await page.close();
    }, 30_000);
  }

  for (const width of [960, 1280, 1440]) {
    it(`places the chart in the left column, directly under From the chart, at ${width}px`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.setContent(pageHtml, { waitUntil: "load" });
      for (const heights of [
        { who: "360px", home: "720px", traits: "420px" },
        { who: "280px", home: "1600px", traits: "200px" },
      ]) {
        await page.evaluate((next) => {
          const layout = document.querySelector(".layout");
          layout.style.setProperty("--who", next.who);
          layout.style.setProperty("--home", next.home);
          layout.style.setProperty("--traits", next.traits);
        }, heights);
        const placed = await boxes(page);
        expect(placed.wheel.top - placed.traits.bottom).toBeGreaterThanOrEqual(0);
        expect(placed.wheel.top - placed.traits.bottom).toBeLessThanOrEqual(24);
        expect(Math.abs(placed.wheel.left - placed.traits.left)).toBeLessThanOrEqual(1);
        expect(placed.wheel.left + placed.wheel.width).toBeLessThanOrEqual(placed.home.left + 1);
        expect(placed.wheel.width).toBeGreaterThan(placed.layout.width * 0.3);
        expect(placed.wheel.width).toBeLessThan(placed.layout.width - 40);
        expect(placed.overflow).toBeLessThanOrEqual(1);
        expect(placed.svg).not.toBeNull();
        expect(placed.svg.height).toBeGreaterThan(0);
        expect(Math.abs(placed.svg.width - placed.svg.height)).toBeLessThanOrEqual(2);
        expect(placed.svg.width).toBeLessThanOrEqual(placed.wheel.width);
      }
      await page.close();
    }, 30_000);
  }
});
