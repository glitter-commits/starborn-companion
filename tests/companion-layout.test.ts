/** Companion page: narrow screens stack panels; wide screens balance them into two columns. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve("src/style.css"), "utf8");
const html = readFileSync(path.resolve("index.html"), "utf8");

describe("companion layout", () => {
  it("puts compact room controls above the roster, with one changelog link in the footer", () => {
    const bar = html.slice(html.indexOf('id="homeNav"'), html.indexOf('id="roster"'));
    for (const id of ["tonightsSky", "roomTab", "galleryTab", "globeTab", "islandsTab", "homeFlat"]) {
      expect(bar).toContain('id="' + id + '"');
      expect(html.split('id="' + id + '"')).toHaveLength(2);
    }
    expect(html.match(/href="\.\/changelog\.html"/g)).toHaveLength(1);
    expect(html.lastIndexOf('href="./changelog.html"')).toBeGreaterThan(html.indexOf('<footer class="site-footer">'));
    expect(css).toContain("body:has(#main:not([hidden]) #companion:not([hidden])) .home-nav");
  });

  it("balances the desktop panels into two columns", () => {
    const block = css.slice(css.indexOf("@media (min-width: 900px) {"));
    expect(block).toContain("#companion.layout { display: block; column-count: 2; column-gap: 16px; column-fill: balance; }");
    expect(block).toContain("#companion > :not(#phoneBtn) {");
    expect(block).toContain("break-inside: avoid;");
    expect(css).toMatch(/\.wheel svg \{ width: 100%; max-width: 100%; height: auto; display: block; \}/);
  });

  it("puts the room first, then the profile, both ahead of the natal chart in the page source", () => {
    const companion = html.slice(html.indexOf('id="companion"'), html.indexOf('id="comingSoon"'));
    const who = companion.indexOf('class="card who"');
    const home = companion.indexOf('id="homeCard"');
    const wheel = companion.indexOf('class="card wheel-card"');
    expect(who).toBeGreaterThan(-1);
    expect(home).toBeGreaterThan(-1);
    expect(home).toBeLessThan(who);
    expect(who).toBeLessThan(wheel);
  });

  it("removes the duplicate phone mock but keeps the actual phone action", () => {
    const companion = html.slice(html.indexOf('id="companion"'), html.indexOf('id="comingSoon"'));
    expect(companion).not.toContain("text-phone-device");
    expect(companion).not.toContain('id="letterScreen"');
    expect(companion).toContain('id="phoneBtn"');
    expect(html).toContain('<dialog id="phoneDialog"');
  });

  it("shows the week as an always-open card with the same heading as the other panels", () => {
    const card = html.slice(html.indexOf('class="card diary"'), html.indexOf('id="goalCard"'));
    expect(card).toContain('id="diary"');
    expect(card).toContain('id="diarySummary"');
    expect(card).toContain('class="section-title"');
    expect(card).toContain('id="diaryFold"');
    expect(card).toContain('id="diaryEntries"');
    expect(card).not.toContain("<details");
    expect(card).not.toContain("<summary");
    expect(css).not.toMatch(/\.diary summary/);
    const app = readFileSync(path.resolve("src/app.ts"), "utf8");
    expect(app).not.toContain("diary.open");
    expect(app).toContain('"#diarySummary"');
  });

  it("stacks the room's side panel under the room once it is half the page wide", () => {
    const block = css.slice(css.indexOf("@media (min-width: 900px) {"));
    expect(block).toMatch(/\.home-body \{ grid-template-columns: minmax\(0, 1fr\); align-items: start; \}/);
  });
});
