import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { allStatusEntries } from "../src/status";
import { GALLERY_COPY } from "../src/room/gallery";
import { STRIP_HATCH, STRIP_KEY, STRIP_OPEN, STRIP_TITLE } from "../src/room/rosterStrip";
import { bigThreeOf, chartFor, liveStatus, portraitCrop, SHORT_STATUS } from "../src/room/starlingInfo";
import { VISIT_BACK_GALLERY } from "../src/room/roomCopy";

const html = readFileSync("index.html", "utf8");
const galleryCss = readFileSync("src/room/gallery.css", "utf8");
const styleCss = readFileSync("src/style.css", "utf8");
const BANNED = /\b(miss(ed)? you|decay|come back|hurry|don't forget|lonely|neglect)\b/i;

describe("Your Starlings strip and Gallery tab (unit)", () => {
  it("has a short pill for every status line, and the pill kind follows presence and pose", () => {
    for (const entry of allStatusEntries()) expect(SHORT_STATUS[entry.text], entry.text).toBeTruthy();
    const perth = liveStatus(new Date("2026-12-13T13:00:00Z"), "Australia/Perth");
    expect(perth.short.length).toBeGreaterThan(0);
    expect(["home", "away", "asleep"]).toContain(perth.kind);
    if (perth.pose === "asleep") expect(perth.kind).toBe("asleep");
  });

  it("writes the Big Three as Sun, Moon and Rising glyphs with a spoken label", () => {
    const natal = castChart(new Date("1999-04-20T07:30:00Z"), -31.95, 115.86);
    const three = bigThreeOf(natal);
    expect(three.glyphs).toMatch(/^\u2609\uFE0E .\uFE0E \u00B7 \u263D\uFE0E .\uFE0E \u00B7 \u2191 .\uFE0E$/u);
    expect(three.label).toMatch(/^Sun \w+, Moon \w+, Rising \w+$/);
    expect(three.glyphs).not.toMatch(/\p{Extended_Pictographic}(?!\uFE0E)/u);
  });

  it("caches charts per saved Starling and returns null for a moment it cannot cast", () => {
    const one = { id: "a", name: "Vesper", born: "1999-08-04T10:30:00.000Z", place: { label: "Perth", lat: -31.95, lon: 115.86, tz: "Australia/Perth" }, hatchedAt: "2026-12-01T00:00:00.000Z", lastSeen: "2026-12-01T00:00:00.000Z", cheeredDates: [] };
    expect(chartFor(one)).toBe(chartFor({ ...one }));
    expect(chartFor({ ...one, born: "not a date" })).toBeNull();
  });

  it("crops a head-and-shoulders square inside the sprite", () => {
    for (const [w, h] of [[624, 1174], [739, 1118], [651, 1003]]) {
      const crop = portraitCrop(w, h);
      expect(crop.x).toBeGreaterThanOrEqual(0);
      expect(crop.x + crop.size).toBeLessThanOrEqual(w);
      expect(crop.size).toBeLessThanOrEqual(h);
    }
  });

  it("keeps the copy calm, emoji-free and on-brand", () => {
    const words = [...GALLERY_COPY, STRIP_TITLE, STRIP_HATCH, STRIP_OPEN, VISIT_BACK_GALLERY, ...Object.values(SHORT_STATUS)];
    for (const text of words) {
      expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(text).not.toMatch(BANNED);
      expect(text).not.toMatch(/star-born|companion app/i);
    }
    expect(STRIP_KEY).toBe("starborn.rosterStrip.v1");
  });

  it("puts the strip under the header, keeps the Saved Starlings label, and adds Gallery between Room and Shared Sky", () => {
    expect(html).toContain('<nav id="roster" class="roster-strip" aria-label="Saved Starlings" hidden></nav>');
    const header = html.slice(html.indexOf('<header class="site-header">'), html.indexOf("</header>"));
    expect(header).not.toContain('id="roster"');
    const room = html.indexOf('id="roomTab"');
    const gallery = html.indexOf('id="galleryTab"');
    const globe = html.indexOf('id="globeTab"');
    expect(room).toBeGreaterThan(0);
    expect(gallery).toBeGreaterThan(room);
    expect(globe).toBeGreaterThan(gallery);
    expect(html).toContain("<span>Shared Sky</span></button>");
  });

  it("styles both themes from variables in its own file, with reduced motion and a phone overflow hint", () => {
    expect(styleCss).not.toContain(".roster-strip");
    expect(styleCss).not.toContain(".gal-");
    for (const token of ["var(--panel)", "var(--line)", "var(--gold)", "var(--ink)", "var(--dim)", "var(--on-gold)"]) expect(galleryCss).toContain(token);
    expect(galleryCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(galleryCss).toMatch(/\.roster-scroll\[data-more="true"\] \.roster-fade \{ opacity: 1; \}/);
    expect(galleryCss).toMatch(/@media \(min-width: 1000px\) \{ \.gal-grid \{ grid-template-columns: repeat\(4/);
    expect(galleryCss).toMatch(/\.gal-grid \{ display: grid; grid-template-columns: repeat\(2/);
  });
});
