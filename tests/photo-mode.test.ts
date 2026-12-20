import { describe, expect, it } from "vitest";
import { PHOTO_FILTERS, SCRAPBOOK_MAX, applyFilter, cssFilter, filterById, filterMatrix, overflow, postcardSize, stampDate, stampPlace } from "../src/islands/postcards";
import { PHOTO_ZOOM_MAX, PHOTO_ZOOM_MIN, clampZoom } from "../src/islands/photoMode";

describe("Photo Mode filters", () => {
  it("offers Natural plus three storybook looks", () => {
    expect(PHOTO_FILTERS.map(f => f.name)).toEqual(["Natural", "Warm Film", "Starlight Glow", "Pastel Dream"]);
    expect(filterById("nope").id).toBe("natural");
  });
  it("previews with a CSS filter string", () => {
    expect(cssFilter(filterById("natural"))).toBe("none");
    expect(cssFilter(filterById("starlight"))).toBe("hue-rotate(-14deg) saturate(1.3) brightness(1.1) contrast(0.94)");
  });
  it("leaves pixels alone for Natural and greys stay grey under saturate", () => {
    const px = new Uint8ClampedArray([10, 120, 240, 255]);
    applyFilter(px, filterById("natural"));
    expect([...px]).toEqual([10, 120, 240, 255]);
    const grey = new Uint8ClampedArray([128, 128, 128, 255]);
    applyFilter(grey, { id: "s", name: "s", ops: [["saturate", 1.6]] });
    expect([...grey]).toEqual([128, 128, 128, 255]);
  });
  it("matches the CSS maths for brightness then contrast", () => {
    const px = new Uint8ClampedArray([100, 100, 100, 200]);
    applyFilter(px, { id: "b", name: "b", ops: [["brightness", 1.2], ["contrast", 2]] });
    // 100*1.2 = 120, then (120/255 - .5) * 2 + .5 → 112.5
    expect(Math.abs(px[0] - 112.5)).toBeLessThanOrEqual(0.5);
    expect(px[3]).toBe(200);
    expect(filterMatrix(filterById("natural"))).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
  });
});

describe("postcard stamp and size", () => {
  it("names the island and its sign", () => {
    expect(stampPlace("Mount Basquiat", 1)).toBe("Mount Basquiat · Aries Island");
    expect(stampPlace("Cherry Cove", 4)).toBe("Cherry Cove · Cancer Island");
    expect(stampPlace("Somewhere")).toBe("Somewhere");
  });
  it("dates en-AU", () => {
    expect(stampDate(new Date(2026, 11, 20))).toBe("20/12/2026");
  });
  it("keeps the long edge at 960 px and never upscales", () => {
    expect(postcardSize(780, 1688)).toEqual({ w: 444, h: 960 });
    expect(postcardSize(400, 300)).toEqual({ w: 400, h: 300 });
  });
});

describe("scrapbook", () => {
  it("drops the oldest past the cap", () => {
    const cards = Array.from({ length: SCRAPBOOK_MAX + 2 }, (_, i) => ({ id: "c" + i, taken: i }));
    expect(overflow(cards)).toEqual(["c1", "c0"]);
    expect(overflow(cards.slice(0, 3))).toEqual([]);
  });
  it("clamps Photo Mode zoom", () => {
    expect(clampZoom(0)).toBe(PHOTO_ZOOM_MIN);
    expect(clampZoom(9)).toBe(PHOTO_ZOOM_MAX);
    expect(clampZoom(1)).toBe(1);
  });
});
