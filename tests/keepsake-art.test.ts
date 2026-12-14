// @ts-nocheck
/**
 * @vitest-environment happy-dom
 */
/** Painted keepsake art: every island has two keepsakes, every art file exists and is a real WebP, and Pisces keeps its current art. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ISLANDS } from "../src/islands/islandConfig";
import { KEEPSAKE_ART_IDS, KEEPSAKES_BASE, hasKeepsakeArt, keepsakeArtFor, keepsakeArtUrl } from "../src/islands/keepsakeArt";
import { skyCalendarAt } from "../src/islands/skyCalendar";
import { renderTonightsSky } from "../src/islands/tonightsSky";

const DIR = path.resolve("public/art/keepsakes");
const PISCES = ["pisces-pirate-ship-alarm-clock", "pisces-deadmau5-head"];
const EMOJI = /\p{Extended_Pictographic}|\uFE0F/u;
const sky = (sun) => skyCalendarAt(new Date("2026-12-13T14:00:00Z"), (body) => (body === "Sun" ? sun : 300));

describe("keepsake art", () => {
  it("gives every island exactly two keepsakes", () => {
    expect(ISLANDS).toHaveLength(12);
    for (const island of ISLANDS) expect(island.keepsakes, island.id).toHaveLength(2);
  });

  it("has a painted sprite for every keepsake except the two Pisces ones, and no stray ids", () => {
    const all = ISLANDS.flatMap((island) => island.keepsakes.map((k) => k.id));
    expect(all).toHaveLength(24);
    expect(KEEPSAKE_ART_IDS).toHaveLength(22);
    expect(new Set(KEEPSAKE_ART_IDS).size).toBe(22);
    for (const id of KEEPSAKE_ART_IDS) expect(all, id).toContain(id);
    for (const id of all) expect(hasKeepsakeArt(id), id).toBe(!PISCES.includes(id));
    for (const id of PISCES) expect(keepsakeArtUrl(id)).toBeNull();
  });

  it("ships exactly the 22 files, each a real WebP, and nothing for Pisces", () => {
    const files = readdirSync(DIR).sort();
    expect(files).toEqual(KEEPSAKE_ART_IDS.map((id) => id + ".webp").sort());
    for (const id of KEEPSAKE_ART_IDS) {
      const file = path.join(DIR, id + ".webp");
      expect(existsSync(file), id).toBe(true);
      expect(statSync(file).size, id).toBeGreaterThan(1000);
      const head = readFileSync(file).subarray(0, 12);
      expect(head.subarray(0, 4).toString("latin1"), id).toBe("RIFF");
      expect(head.subarray(8, 12).toString("latin1"), id).toBe("WEBP");
    }
  });

  it("builds sprite URLs under the keepsakes folder and lists an island's pictures in its own order", () => {
    expect(KEEPSAKES_BASE).toBe("./art/keepsakes/");
    expect(keepsakeArtUrl("leo-rhinestone-sun-crown")).toBe("./art/keepsakes/leo-rhinestone-sun-crown.webp");
    expect(keepsakeArtUrl("not-a-keepsake")).toBeNull();
    for (const island of ISLANDS) {
      const pictures = keepsakeArtFor(island.keepsakes);
      expect(pictures.map((p) => p.id), island.id).toEqual(island.keepsakes.map((k) => k.id).filter((id) => !PISCES.includes(id)));
      expect(pictures).toHaveLength(island.id === "pisces" ? 0 : 2);
    }
  });

  it("shows the season island's two keepsakes in the Tonight's sky line, and nothing extra in Pisces season", () => {
    const host = document.createElement("div");
    renderTonightsSky(host, sky(255), false);
    const imgs = [...host.querySelectorAll(".ts-keepsakes img.ts-keepsake")];
    expect(imgs.map((i) => i.dataset.keepsake)).toEqual(["sagittarius-neon-mirror", "sagittarius-infinite-atlas"]);
    expect(imgs.map((i) => i.getAttribute("src"))).toEqual(["./art/keepsakes/sagittarius-neon-mirror.webp", "./art/keepsakes/sagittarius-infinite-atlas.webp"]);
    for (const img of imgs) expect(img.getAttribute("alt")).toBeTruthy();
    renderTonightsSky(host, sky(345), false);
    expect(host.querySelector(".ts-keepsakes")).toBeNull();
    expect(host.querySelector(".ts-season").textContent).toContain("Pisces");
  });

  it("has no emoji in the new code, style or test", () => {
    for (const file of ["src/islands/keepsakeArt.ts", "src/islands/tonightsSky.ts", "src/islands/tonightsSky.css", "tests/keepsake-art.test.ts"]) {
      expect(readFileSync(path.resolve(file), "utf8"), file).not.toMatch(EMOJI);
    }
  });
});
