/** Companion page: profile and Sky & Room are the top, and the natal chart comes after both. Phones keep source order. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve("src/style.css"), "utf8");
const html = readFileSync(path.resolve("index.html"), "utf8");

function areaRows(): string[][] {
  const areas = css.match(/grid-template-areas:\s*((?:"[^"]+"\s*)+);/);
  expect(areas).not.toBeNull();
  return [...areas![1].matchAll(/"([^"]+)"/g)].map((m) => m[1].trim().split(/\s+/));
}

describe("companion layout", () => {
  it("puts the profile and Sky & Room on top, and the natal chart on a later full-width row", () => {
    const rows = areaRows();
    expect(rows.slice(0, 4)).toEqual([
      ["who", "home"],
      ["traits", "home"],
      ["wheel", "wheel"],
      ["today", "today"],
    ]);
    expect(rows.slice(4).every(([a, b]) => a === b)).toBe(true);
    const wheelRow = rows.findIndex((row) => row.includes("wheel"));
    const homeRows = rows.map((row, index) => (row.includes("home") ? index : -1)).filter((index) => index >= 0);
    const whoRows = rows.map((row, index) => (row.includes("who") ? index : -1)).filter((index) => index >= 0);
    expect(wheelRow).toBeGreaterThan(Math.max(...homeRows, ...whoRows));
    expect(rows[wheelRow]).toEqual(["wheel", "wheel"]);
    // The extra height of a tall Sky & Room goes under "From the chart", and the chart's own row is listed after that.
    expect(css).toMatch(/grid-template-rows: auto 1fr auto auto auto auto auto auto;/);
  });

  it("keeps the profile and the room ahead of the natal chart in the page source", () => {
    const companion = html.slice(html.indexOf('id="companion"'), html.indexOf('id="comingSoon"'));
    const who = companion.indexOf('class="card who"');
    const home = companion.indexOf('id="homeCard"');
    const wheel = companion.indexOf('class="card wheel-card"');
    expect(who).toBeGreaterThan(-1);
    expect(who).toBeLessThan(home);
    expect(home).toBeLessThan(wheel);
  });

  it("keeps Today's sky and the text together in one stack, invisible to layout on phones", () => {
    const open = html.indexOf('<div class="today-stack">');
    const sky = html.indexOf('class="card sky"');
    const letter = html.indexOf('<article class="letter">');
    const diary = html.indexOf('class="card diary"');
    expect(open).toBeGreaterThan(-1);
    expect(open).toBeLessThan(sky);
    expect(sky).toBeLessThan(letter);
    const close = html.indexOf("</div>", html.indexOf("</article>", letter));
    expect(close).toBeLessThan(diary);
    expect(css).toMatch(/^\.today-stack \{ display: contents; \}/m);
    expect(css).toMatch(/\.today-stack \{ grid-area: today; display: grid; gap: 16px; align-content: start; \}/);
  });

  it("no longer pins cards to numbered rows, so the areas decide where everything sits", () => {
    for (const sel of [".who", ".traits-card", ".wheel-card", ".sky", ".letter", ".diary", "#goalCard", ".home-card"]) {
      const escaped = sel.replace(/[.#]/g, (c) => "\\" + c);
      expect(css).not.toMatch(new RegExp("^\\s*" + escaped + " \\{ grid-(?:row|column):", "m"));
    }
  });

  it("stacks the room's side panel under the room once it is half the page wide", () => {
    const block = css.slice(css.indexOf("@media (min-width: 900px) {\n  .home-card"));
    expect(block).toMatch(/\.home-body \{ grid-template-columns: minmax\(0, 1fr\); align-items: start; \}/);
  });
});
