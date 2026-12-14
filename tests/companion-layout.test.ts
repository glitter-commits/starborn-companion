/** Companion page layout from 900px: left column is who they are, right column is their life now. Phones keep the page order. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.resolve("src/style.css"), "utf8");
const html = readFileSync(path.resolve("index.html"), "utf8");

describe("companion layout", () => {
  it("puts Sky & Room beside the profile and the natal chart under the reading", () => {
    const areas = css.match(/grid-template-areas:\s*((?:"[^"]+"\s*)+);/);
    expect(areas).not.toBeNull();
    const rows = [...areas![1].matchAll(/"([^"]+)"/g)].map((m) => m[1].trim().split(/\s+/));
    expect(rows.slice(0, 3)).toEqual([
      ["who", "home"],
      ["traits", "home"],
      ["wheel", "today"],
    ]);
    expect(rows.slice(3).every(([a, b]) => a === b)).toBe(true);
    // The extra height of a tall Sky & Room goes under "From the chart", not between the profile and the reading.
    expect(css).toMatch(/grid-template-rows: auto 1fr;/);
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
