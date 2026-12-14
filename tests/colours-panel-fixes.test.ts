/**
 * @vitest-environment happy-dom
 */
// Colours panel fixes: the room Starling follows the head and body choices, no stale head or hood is left behind,
// the shade rows follow the chosen signs with the right element for all 12 signs, and an open collar leaves no bare notch.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { castChart } from "../src/chart";
import { elementOf, signIndex } from "../src/format";
import { PILOT_SIGNS, elementOfSignIndex } from "../src/room/pilot";
import { elementOfSign } from "../src/room/bigThreeAvatar";
import type { RoomInput } from "../src/room/roomData";
import { SHADE_ELEMENT, SHADE_ROLE } from "../src/room/roomCopy";
import { shadeGroupsFor } from "../src/room/shadeGroups";
import { NECK_COVER, neckCoverLayer, wearFiles } from "../src/room/wearable";
import { bodySignOf, headSignOf, SIGN_SOURCES, type SignSource } from "../src/room/signSources";
import type { Companion } from "../src/storage";

// The room asks wearableSprite for each composite. A stand-in records the asks and can be told to fail.
const asks: string[] = [];
let failKey = "";
vi.mock("../src/room/spriteArt", () => ({
  wearableSprite: vi.fn(async (moon: number, pose: string, sun: number) => {
    asks.push(moon + "_" + pose + "_" + sun);
    if (asks[asks.length - 1] === failKey) throw new Error("layer failed to load");
    const canvas = document.createElement("canvas");
    canvas.width = 100 + moon;
    canvas.height = 150 + sun;
    return canvas;
  }),
  wearableUrls: () => [],
  wearableKeys: () => [],
}));

const { renderHome } = await import("../src/room/roomView");

// Aries is 0 ... Pisces is 11. Fire: Aries Leo Sagittarius. Earth: Taurus Virgo Capricorn. Air: Gemini Libra Aquarius. Water: Cancer Scorpio Pisces.
const ELEMENT_OF_SIGN = ["fire", "earth", "air", "water", "fire", "earth", "air", "water", "fire", "earth", "air", "water"] as const;
const FIRE = [0, 4, 8], EARTH = [1, 5, 9], AIR = [2, 6, 10], WATER = [3, 7, 11];

describe("sign-to-element map, all 12 signs", () => {
  it("puts every sign in its element in every helper the card and swatches use", () => {
    for (const sign of FIRE) expect(ELEMENT_OF_SIGN[sign]).toBe("fire");
    for (const sign of EARTH) expect(ELEMENT_OF_SIGN[sign]).toBe("earth");
    for (const sign of AIR) expect(ELEMENT_OF_SIGN[sign]).toBe("air");
    for (const sign of WATER) expect(ELEMENT_OF_SIGN[sign]).toBe("water");
    expect(PILOT_SIGNS).toHaveLength(12);
    for (let sign = 0; sign < 12; sign += 1) {
      expect(elementOfSign(sign), PILOT_SIGNS[sign]).toBe(ELEMENT_OF_SIGN[sign]);
      expect(elementOfSignIndex(sign), PILOT_SIGNS[sign]).toBe(ELEMENT_OF_SIGN[sign]);
      expect(elementOf(sign * 30 + 12), PILOT_SIGNS[sign]).toBe(ELEMENT_OF_SIGN[sign]);
    }
    expect(PILOT_SIGNS[10]).toBe("aquarius");
    expect(elementOfSign(10)).toBe("air");
  });

  it("builds the shade rows from the chosen Head sign and Body sign, never always the Sun and Moon", () => {
    // Sun Scorpio (7, water), Moon Taurus (1, earth), Rising Aquarius (10, air).
    const trio = { sun: 7, moon: 1, rising: 10 };
    expect(shadeGroupsFor(trio)).toEqual([{ element: "water", roles: [SHADE_ROLE.sun] }, { element: "earth", roles: [SHADE_ROLE.moon] }]);
    // Body switched to Rising: the card says Air, not Water.
    expect(shadeGroupsFor({ ...trio, bodySource: "rising" })).toEqual([{ element: "air", roles: [SHADE_ROLE.sun] }, { element: "earth", roles: [SHADE_ROLE.moon] }]);
    // Head switched to Rising too: one shared Air row.
    expect(shadeGroupsFor({ ...trio, bodySource: "rising", headSource: "rising" })).toEqual([{ element: "air", roles: [SHADE_ROLE.sun, SHADE_ROLE.moon] }]);
    for (const head of SIGN_SOURCES) for (const body of SIGN_SOURCES) {
      const look = { ...trio, headSource: head as SignSource, bodySource: body as SignSource };
      const groups = shadeGroupsFor(look);
      const bodyGroup = groups.find((group) => group.roles.includes(SHADE_ROLE.sun));
      const headGroup = groups.find((group) => group.roles.includes(SHADE_ROLE.moon));
      expect(bodyGroup?.element, "body " + body).toBe(ELEMENT_OF_SIGN[bodySignOf(look)]);
      expect(headGroup?.element, "head " + head).toBe(ELEMENT_OF_SIGN[headSignOf(look)]);
    }
  });

  it("reads the right element for every one of the 12 signs as the body and as the head", () => {
    for (let sign = 0; sign < 12; sign += 1) {
      const look = { sun: sign, moon: (sign + 5) % 12, rising: sign, headSource: "rising" as const, bodySource: "sun" as const };
      const groups = shadeGroupsFor(look);
      expect(groups.find((group) => group.roles.includes(SHADE_ROLE.sun))?.element, PILOT_SIGNS[sign] + " body").toBe(ELEMENT_OF_SIGN[sign]);
      expect(groups.find((group) => group.roles.includes(SHADE_ROLE.moon))?.element, PILOT_SIGNS[sign] + " head").toBe(ELEMENT_OF_SIGN[sign]);
    }
  });
});

describe("wearable layers: only the chosen head and outfit, no stale hood", () => {
  it("asks for one head and one outfit and collar, all from the chosen signs", () => {
    for (const pose of ["standing", "busy", "late"] as const) {
      for (let head = 0; head < 12; head += 1) for (let body = 0; body < 12; body += 1) {
        const files = wearFiles(PILOT_SIGNS[head]!, pose, PILOT_SIGNS[body]!);
        expect(files.head).toContain("head-" + PILOT_SIGNS[head] + ".webp");
        expect(files.body).toContain("outfit-" + PILOT_SIGNS[body] + "-" + pose + ".webp");
        expect(files.collar).toContain("collar-front-" + PILOT_SIGNS[body]);
        for (const other of PILOT_SIGNS.filter((_, index) => index !== body)) expect(files.body + files.collar).not.toContain("-" + other);
        for (const other of PILOT_SIGNS.filter((_, index) => index !== head)) expect(files.head).not.toContain("head-" + other);
      }
    }
  });
});

// ---- the room, in a DOM ----
const nyx: Companion = {
  id: "nyx", name: "Nyx", born: "2000-01-01T12:00:00.000Z",
  place: { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" },
  hatchedAt: "2026-03-01T04:00:00.000Z", lastSeen: "2026-12-13T00:00:00.000Z", cheeredDates: [],
};
const natal = castChart(new Date(nyx.born), nyx.place.lat, nyx.place.lon);
const now = new Date("2026-12-13T05:00:00.000Z");
const trio = { sun: signIndex(natal.planets.Sun.lon), moon: signIndex(natal.planets.Moon.lon), rising: signIndex(natal.ascendant) };
let stage: HTMLElement, side: HTMLElement;
const input = (): RoomInput => ({ name: nyx.name, natal, band: "morning", statusElement: "earth", status: "At the window", presence: "home", moodNote: "", goal: "Grow a garden", goalStep: 1, gossipToday: false, pilotControls: false });

function mount(): void {
  stage = document.createElement("div");
  side = document.createElement("div");
  document.body.append(stage, side);
  renderHome(stage, side, { input: input(), current: nyx, roster: [nyx], now, view: "room", flat: true, webgl: false, reducedMotion: false, onVisit: () => undefined, onPrefs: () => undefined });
}
const settle = async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); await new Promise((resolve) => setTimeout(resolve, 0)); };
const pick = async (part: "head" | "body", value: SignSource) => {
  side.querySelector<HTMLButtonElement>('button[data-source="' + part + '"][data-value="' + value + '"]')!.click();
  await settle();
};
const roomSprite = () => stage.querySelector<HTMLCanvasElement>("canvas.pr-sprite:not(.pr-sprite-charm)")!;
const rows = () => [...side.querySelectorAll(".shade-group[aria-label]")].map((group) => group.getAttribute("aria-label")!).filter((label) => /: (Fire|Earth|Air|Water)$/.test(label));

beforeEach(() => { asks.length = 0; failKey = ""; });
afterEach(() => { document.body.replaceChildren(); localStorage.clear(); });

describe("the room Starling follows the Colours panel", () => {
  it("redraws the head whenever the Head sign changes, and the body whenever the Body sign changes", async () => {
    mount();
    await settle();
    const pose = roomSprite().dataset.sprite!.split("_")[1]!;
    expect(roomSprite().dataset.sprite).toBe(trio.moon + "_" + pose + "_" + trio.sun);
    await pick("head", "sun");
    expect(roomSprite().dataset.sprite).toBe(trio.sun + "_" + pose + "_" + trio.sun);
    await pick("head", "rising");
    expect(roomSprite().dataset.sprite).toBe(trio.rising + "_" + pose + "_" + trio.sun);
    await pick("body", "moon");
    expect(roomSprite().dataset.sprite).toBe(trio.rising + "_" + pose + "_" + trio.moon);
    await pick("body", "rising");
    expect(roomSprite().dataset.sprite).toBe(trio.rising + "_" + pose + "_" + trio.rising);
    await pick("body", "sun");
    await pick("head", "moon");
    expect(roomSprite().dataset.sprite).toBe(trio.moon + "_" + pose + "_" + trio.sun);
    expect(roomSprite().dataset.ready).toBe("true");
  });

  it("redraws on a head type change too (Crest or Animal)", async () => {
    mount();
    await settle();
    const before = asks.length;
    side.querySelector<HTMLButtonElement>('button[data-mode="head"][data-value="animal"]')!.click();
    await settle();
    expect(asks.length).toBe(before + 1);
    side.querySelector<HTMLButtonElement>('button[data-mode="head"][data-value="crest"]')!.click();
    await settle();
    expect(asks.length).toBe(before + 2);
    expect(roomSprite().dataset.ready).toBe("true");
  });

  it("never leaves the old Starling on screen when a layer fails, and tries again on the next change", async () => {
    mount();
    await settle();
    const pose = roomSprite().dataset.sprite!.split("_")[1]!;
    const bad = trio.moon + "_" + pose + "_" + trio.moon;
    failKey = bad;
    await pick("body", "moon");
    expect(roomSprite().dataset.ready).toBe("failed");
    expect(roomSprite().width).toBe(1);
    await pick("body", "sun");
    expect(roomSprite().dataset.ready).toBe("true");
    expect(roomSprite().dataset.sprite).toBe(trio.moon + "_" + pose + "_" + trio.sun);
    // The failed pick is asked for again once the files load, not remembered as done.
    failKey = "";
    const before = asks.filter((ask) => ask === bad).length;
    await pick("body", "moon");
    expect(asks.filter((ask) => ask === bad).length).toBeGreaterThan(before);
    expect(roomSprite().dataset.ready).toBe("true");
    expect(roomSprite().dataset.sprite).toBe(bad);
  });

  it("changes the shade rows with the chosen signs, with the right element", async () => {
    mount();
    await settle();
    const expectRows = (head: SignSource, body: SignSource) => {
      const look = { ...trio, headSource: head, bodySource: body };
      const wanted = shadeGroupsFor(look).map((group) => group.roles.join(" + ") + ": " + SHADE_ELEMENT[group.element]);
      expect(rows()).toEqual(wanted);
    };
    expectRows("moon", "sun");
    for (const body of SIGN_SOURCES) {
      await pick("body", body);
      expectRows("moon", body);
    }
    for (const head of SIGN_SOURCES) {
      await pick("head", head);
      expectRows(head, "rising");
    }
    // The swatches in a row are that row's element.
    await pick("body", "rising");
    await pick("head", "rising");
    const swatchElements = new Set([...side.querySelectorAll<HTMLElement>(".shade-swatch")].map((swatch) => swatch.dataset.element));
    expect([...swatchElements]).toEqual([ELEMENT_OF_SIGN[trio.rising]]);
  });
});

describe("neck cover: no bare notch under the chin", () => {
  // A 40 x 40 composite. A collar with two tips (left tip top at y 10, right tip top at y 16) and a chest below the V,
  // and a head whose chin ends at y 8. The V in between is see-through.
  const w = 40, h = 40;
  const px = new Uint8ClampedArray(w * h * 4);
  const head = new Uint8ClampedArray(w * h);
  const paint = (x: number, y: number, rgb: [number, number, number]) => { const o = (y * w + x) * 4; px[o] = rgb[0]; px[o + 1] = rgb[1]; px[o + 2] = rgb[2]; px[o + 3] = 255; };
  for (let y = 10; y < h; y += 1) for (let x = 6; x < 16; x += 1) paint(x, y, [200, 0, 200]);
  for (let y = 16; y < h; y += 1) for (let x = 24; x < 34; x += 1) paint(x, y, [0, 120, 220]);
  for (let y = 24; y < h; y += 1) for (let x = 16; x < 24; x += 1) paint(x, y, [90, 90, 90]);
  for (let y = 0; y < 9; y += 1) for (let x = 8; x < 32; x += 1) head[y * w + x] = 255;
  const alphaAt = (layer: Uint8ClampedArray, x: number, y: number) => layer[(y * w + x) * 4 + 3]!;

  it("fills the notch between the chin and the collar and nothing else", () => {
    const cover = neckCoverLayer(px, head, w, h, [20, 9])!;
    expect(cover).not.toBeNull();
    expect(alphaAt(cover, 20, 20)).toBe(255);
    // Near the chin the top of the cover fades in over the feather rows, and it is fully there below them.
    expect(alphaAt(cover, 18, 12)).toBeGreaterThan(0);
    expect(alphaAt(cover, 18, 16)).toBe(255);
    // Cloth, the head, and open air outside the collar tips are left alone.
    expect(alphaAt(cover, 10, 20)).toBe(0);
    expect(alphaAt(cover, 28, 20)).toBe(0);
    expect(alphaAt(cover, 20, 3)).toBe(0);
    expect(alphaAt(cover, 2, 12)).toBe(0);
    expect(alphaAt(cover, 37, 20)).toBe(0);
    // Darker than the cloth beside it, so it reads as shadow inside the collar.
    const o = (20 * w + 20) * 4;
    expect(cover[o]! + cover[o + 1]! + cover[o + 2]!).toBeLessThan(200 + 0 + 200);
    expect(NECK_COVER.shade).toBeLessThan(1);
  });

  it("does nothing when there is no gap, or no head above", () => {
    const closed = new Uint8ClampedArray(px);
    for (let y = 10; y < h; y += 1) for (let x = 16; x < 24; x += 1) { const o = (y * w + x) * 4; closed[o] = 10; closed[o + 1] = 10; closed[o + 2] = 10; closed[o + 3] = 255; }
    for (let y = 10; y < 16; y += 1) for (let x = 24; x < 34; x += 1) { const o = (y * w + x) * 4; closed[o + 3] = 255; }
    expect(neckCoverLayer(closed, new Uint8ClampedArray(w * h), w, h, [20, 9])).toBeNull();
    expect(neckCoverLayer(new Uint8ClampedArray(w * h * 4), head, w, h, [20, 9])).toBeNull();
  });
});
