/** Companion page: on a wide screen the natal chart sits in the left column under From the chart. Phones keep source order. */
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
  it("puts the natal chart in the left column, directly under From the chart", () => {
    const rows = areaRows();
    expect(rows).toEqual([
      ["who", "home"],
      ["traits", "home"],
      ["wheel", "home"],
      ["today", "diary"],
      ["goal", "rant"],
      ["actions", "rant"],
    ]);
    const wheelRow = rows.findIndex((row) => row.includes("wheel"));
    const traitsRow = rows.findIndex((row) => row.includes("traits"));
    expect(wheelRow).toBe(traitsRow + 1);
    expect(rows[wheelRow]).toEqual(["wheel", "home"]);
    expect(rows[traitsRow]?.[0]).toBe("traits");
    // Extra height from a tall Sky & Room stays under the wheel, and the week is the column under the room.
    expect(css).toMatch(/grid-template-rows: auto auto minmax\(auto, 1fr\) auto auto auto;/);
    expect(css).toMatch(/\.diary-entries \{[^}]*max-height:/);
    expect(css).toMatch(/\.diary-entries \{[^}]*overflow-y: auto;/);
    const block = css.slice(css.indexOf("@media (min-width: 900px) {\n  .home-card"));
    expect(block).toMatch(/\.wheel-card \{[^}]*align-self: start/);
    expect(css).toMatch(/\.wheel svg \{ width: 100%; max-width: 100%; height: auto; display: block; \}/);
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
    const letter = html.indexOf('<article class="letter ');
    const diary = html.indexOf('class="card diary"');
    expect(open).toBeGreaterThan(-1);
    expect(open).toBeLessThan(sky);
    expect(sky).toBeLessThan(letter);
    const close = html.indexOf("</div>", html.indexOf("</article>", letter));
    expect(close).toBeLessThan(diary);
    expect(css).toMatch(/^\.today-stack \{ display: contents; \}/m);
    expect(css).toMatch(/\.today-stack \{ grid-area: today; display: grid; gap: 16px; align-content: start; \}/);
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

  it("puts the reason to the left of the phone, and the phone first when the section is narrow", () => {
    const letter = html.slice(html.indexOf('<article class="letter '), html.indexOf('class="card diary"'));
    expect(letter.indexOf("text-phone-device")).toBeLessThan(letter.indexOf("text-phone-aside"));
    expect(letter).toContain("Why they reached out:");
    expect(letter).toContain('id="why"');
    expect(letter).toContain('id="character"');
    expect(css).toMatch(/\.text-phone-row \{[^}]*flex-direction: column/);
    expect(css).toMatch(/@container \(min-width: 520px\) \{\s*\.text-phone-row \{[^}]*flex-direction: row/);
    expect(css).toMatch(/\.text-phone-aside \{ order: -1/);
    expect(css).toMatch(/\.text-phone-kicker \{[^}]*text-decoration: underline/);
    expect(css).toMatch(/\.letter\.text-phone \.character \{[^}]*font-style: italic/);
    expect(css).toMatch(/\.letter\.text-phone \.why \{[^}]*font-weight: 700/);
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
