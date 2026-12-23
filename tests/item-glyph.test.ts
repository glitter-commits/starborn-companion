/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from "vitest";
import { itemGlyph } from "../src/islands/itemGlyph";

describe("inventory glyphs", () => {
  it("draws a mark for a keepsake and for a thing with no picture of its own", () => {
    for (const item of [
      { id: "aries-backpack", kind: "keepsake" as const },
      { id: "aries-chest", kind: "keepsake" as const },
      { id: "cancer-listening-shell", kind: "keepsake" as const },
      { id: "taurus-anzac-biscuits", kind: "keepsake" as const },
      { id: "seed-carrot", kind: "seed" as const },
      { id: "ember-crystal", kind: "find" as const },
    ]) {
      const mark = itemGlyph(item);
      expect(mark.tagName.toLowerCase()).toBe("svg");
      expect(mark.querySelector("path")?.getAttribute("d")?.length ?? 0).toBeGreaterThan(8);
    }
  });
});
