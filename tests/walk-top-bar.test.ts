import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const walk = readFileSync("src/islands/runWalk.ts", "utf8");
const css = readFileSync("src/islands/campWalk.css", "utf8");

describe("walk top bar on phones (20/12/2026)", () => {
  it("writes the walking hint into the footer, not the Photo button's icon", () => {
    expect(walk).toContain('dialog.querySelector("footer span")');
    expect(walk).not.toMatch(/dialog\.querySelector\("span"\)/);
  });
  it("keeps every button but slims the row on phone widths", () => {
    const phone = css.slice(css.indexOf("@media (max-width:600px)"));
    expect(phone).toContain("white-space:nowrap");
    expect(phone).toContain(".walk-lb");
    expect(phone).not.toMatch(/display:\s*none/);
  });
});
