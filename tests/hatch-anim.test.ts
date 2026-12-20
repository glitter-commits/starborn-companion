import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hatchMarkup, HATCH_ANIM_MS, HATCH_BURST_MS } from "../src/hatchAnim";

const css = readFileSync(new URL("../src/hatchAnim.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/app.ts", import.meta.url), "utf8");
const anim = readFileSync(new URL("../src/hatchAnim.ts", import.meta.url), "utf8");

describe("hatch animation", () => {
  it("shows the name and Sun sign, escaping the name", () => {
    const html = hatchMarkup("<Pip>", "Leo");
    expect(html).toContain("&#60;Pip&#62; is hatched!");
    expect(html).toContain("A Leo Sun");
    expect(html).not.toContain("<Pip>");
    expect(html.match(/ha-spark"/g)?.length).toBe(14);
    expect(hatchMarkup("Pip", "")).not.toContain("Sun");
  });

  it("plays after a hatch, short and skippable, and never for reduced motion", () => {
    expect(app).toMatch(/announce\(`\$\{name\} is hatched[\s\S]{0,120}playHatch\(name, sun\)/);
    expect(HATCH_ANIM_MS).toBeLessThanOrEqual(4000);
    expect(css).toContain(`${HATCH_BURST_MS}ms`);
    expect(anim).toContain('addEventListener("pointerdown", finish)');
    expect(anim).toContain("prefers-reduced-motion: reduce");
    expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\.hatch-anim \{ display: none; \}/);
  });

  it("avoids color-mix(), which Ruby's phone WebView drops", () => {
    expect(css).not.toContain("color-mix(");
  });
});
