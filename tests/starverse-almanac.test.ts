// @ts-nocheck
/**
 * @vitest-environment happy-dom
 */
/** The Starverse Almanac: Kojima's planet guide, the room book's spots, and the light first load. */
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALMANAC, ALMANAC_ORDER, ALMANAC_SPREADS, COMING_SOON, glyphText, pageNode, spreadName, spreadOf } from "../src/room/almanac";
import { BOOK_DEFAULT, BOOK_SIZE, BOOK_SPOTS, bookGeometry, roomBookControls, roomBookLayer } from "../src/room/roomBook";
import { PILOT_SIGNS, roomAnchors } from "../src/room/pilot";

const EMOJI_STYLE = /\uFE0F/u;
const read = (file) => readFileSync(path.resolve(file), "utf8");

describe("The Starverse Almanac guide", () => {
  it("has all 12 planets in the guide's order, in 6 spreads of two", () => {
    expect(ALMANAC.title).toBe("The Starverse Almanac");
    expect(ALMANAC_ORDER).toEqual(["sun", "moon", "rising", "mercury", "venus", "mars", "jupiter", "saturn", "midheaven", "uranus", "neptune", "pluto"]);
    expect(ALMANAC_SPREADS).toBe(6);
    for (const key of ALMANAC_ORDER) expect(ALMANAC.planets[key], key).toBeTruthy();
    expect(spreadOf("sun")).toBe(0);
    expect(spreadOf("venus")).toBe(2);
    expect(spreadOf("pluto")).toBe(5);
    expect(spreadName(0)).toBe("Sun and Moon, spread 1 of 6");
    expect(spreadName(5)).toBe("Neptune and Pluto, spread 6 of 6");
  });

  it("marks only Uranus, Neptune and Pluto as Coming soon", () => {
    const soon = ALMANAC_ORDER.filter((key) => ALMANAC.planets[key].comingSoon);
    expect(soon).toEqual(["uranus", "neptune", "pluto"]);
    for (const key of ALMANAC_ORDER) expect(ALMANAC.planets[key].inApp, key).toBe(!soon.includes(key));
  });

  it("renders every planet page from the guide, with a Coming soon badge on the three outer planets", () => {
    for (const [i, key] of ALMANAC_ORDER.entries()) {
      const p = ALMANAC.planets[key];
      const page = pageNode(key, i % 2 ? "right" : "left");
      expect(page.querySelector("h3")?.textContent).toBe(p.name);
      expect(page.getAttribute("aria-labelledby")).toBe(page.querySelector("h3").id);
      expect(page.querySelector(".alm-domain")?.textContent).toBe(p.domainTitle);
      expect(page.querySelector(".alm-body")?.textContent).toBe(p.controlsInApp);
      expect(page.querySelector(".alm-lore")?.textContent).toBe(p.starverseLore);
      expect(page.querySelector(".alm-medal")?.getAttribute("aria-hidden")).toBe("true");
      expect(page.querySelector(".alm-medal-glyph")?.textContent).toBe(glyphText(p.glyph));
      expect(page.querySelector(".alm-soon")?.textContent ?? null).toBe(p.comingSoon ? COMING_SOON : null);
      expect(page.outerHTML, key).not.toMatch(EMOJI_STYLE);
    }
  });

  it("draws astrological glyphs as text, never as emoji, and keeps AC and MC as letters", () => {
    expect(glyphText("♀")).toBe("♀\uFE0E");
    expect(glyphText("AC")).toBe("AC");
    expect(glyphText("MC")).toBe("MC");
  });

  it("writes Starborn Companion copy only, and matches the room on main (robe tint, full-body Moon Starling)", () => {
    const json = read("src/room/art/almanac.json");
    expect(json).not.toMatch(/Star-Born/i);
    expect(json).not.toMatch(EMOJI_STYLE);
    expect(ALMANAC.planets.sun.controlsInApp).toMatch(/robe/);
    expect(ALMANAC.planets.moon.controlsInApp).toMatch(/painted Starling/);
  });
});

describe("The glowing book in every painted room", () => {
  it("has a spot in all 12 rooms, on the floor, clear of the companion", () => {
    for (const sign of PILOT_SIGNS) {
      const spot = BOOK_SPOTS[sign];
      expect(spot, sign).toBeTruthy();
      const { foot } = roomAnchors(sign);
      expect(spot.x, sign).toBeGreaterThanOrEqual(0);
      expect(spot.x + BOOK_SIZE, sign).toBeLessThanOrEqual(1024);
      expect(spot.y, sign).toBeGreaterThanOrEqual(440);
      expect(spot.y + BOOK_SIZE, sign).toBeLessThanOrEqual(768);
      expect(Math.abs(spot.x + BOOK_SIZE / 2 - foot.x), sign).toBeGreaterThanOrEqual(150);
      expect(Math.hypot(spot.x - BOOK_DEFAULT.x, spot.y - BOOK_DEFAULT.y), sign).toBeLessThan(110);
    }
  });

  it("keeps the manifest's 84px book, padded 108x104 tap box, glow and shadow offsets", () => {
    const g = bookGeometry("libra");
    expect(g.box).toEqual({ x: 728, y: 504, w: 84, h: 84 });
    expect(g.hit).toEqual({ x: 716, y: 494, w: 108, h: 104 });
    expect(g.glow).toEqual({ cx: 770, cy: 550, rx: 52, ry: 40 });
    expect(g.shadow).toEqual({ cx: 770, cy: 582, rx: 35, ry: 6 });
  });

  it("draws the book after the window dressing and before the companion and front table", () => {
    const room = read("src/room/pilotRoom.ts");
    expect(room).toContain("inner.append(sky, back, book, companion, front)");
    const layer = roomBookLayer("scorpio");
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect([...layer.children].map((n) => n.className)).toEqual(["pr-book-shadow", "pr-book-glow", "pr-book-float", "pr-book-motes"]);
    expect(layer.querySelector("img")?.getAttribute("src")).toBe("./art/book/starverse-book-prop.webp");
    expect(layer.querySelectorAll(".pr-book-mote").length).toBeGreaterThanOrEqual(6);
  });

  it("opens from a real labelled button over the painting (the painting itself is one image)", () => {
    const controls = roomBookControls("scorpio", "50% 50%");
    const button = controls.querySelector("button");
    expect(button?.getAttribute("type")).toBe("button");
    expect(button?.getAttribute("aria-label")).toBe("Open the Starverse Almanac");
    expect(button?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(read("src/room/roomView.ts").match(/stage\.append\(view\.frame, view\.controls\)/g)?.length).toBe(2);
  });

  it("ships the room prop, cover and spread, and loads the cover, spread and almanac code only when the book opens", () => {
    for (const file of ["starverse-book-prop.webp", "starverse-book-cover.webp", "starverse-book-spread.webp"]) expect(existsSync(path.resolve("public/art/book", file)), file).toBe(true);
    expect(statSync(path.resolve("public/art/book/starverse-book-prop.webp")).size).toBeLessThan(80_000);
    const roomBook = read("src/room/roomBook.ts");
    expect(roomBook).toContain('import("./almanac")');
    expect(roomBook).not.toMatch(/starverse-book-(cover|spread)/);
    for (const file of ["src/app.ts", "src/main.ts", "src/room/roomView.ts", "src/room/pilotRoom.ts"]) expect(read(file), file).not.toMatch(/from "\.\/almanac"|starverse-book-(cover|spread)/);
  });

  it("keeps style.css free of shadows and hover rules, and honours reduced motion in the book's own CSS", () => {
    const style = read("src/style.css");
    expect(style).not.toMatch(/box-shadow/);
    expect(style).not.toMatch(/:hover/);
    for (const file of ["src/room/almanac.css", "src/room/almanac-room.css"]) {
      const css = read(file);
      expect(css, file).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
      expect(css, file).not.toMatch(/box-shadow/);
    }
    expect(read("src/room/almanac-room.css")).toMatch(/translateY\(-0\.29cqw\)/); // 3px of a 1024px room
  });
});
