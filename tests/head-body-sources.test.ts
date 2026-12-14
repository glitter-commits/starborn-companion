// @ts-nocheck
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { AVATAR_KEY, emptyPrefs, loadAvatarPrefs, saveAvatarPrefs } from "../src/room/avatarStore";
import { avatarParts } from "../src/room/bigThreeAvatar";
import { allRoomLines } from "../src/room/roomCopy";
import { roomScene } from "../src/room/roomData";
import { bodySignOf, effectiveSource, headSignOf, isSignSource, risingAvailable, SIGN_SOURCES } from "../src/room/signSources";

const perth = { lat: -31.9505, lon: 115.8605 };
const natal = castChart(new Date("2001-06-15T03:00:00.000Z"), perth.lat, perth.lon);
const base = { name: "Nyx", natal, band: "morning", statusElement: "earth", status: "Arguing with the kettle, gently", moodNote: "", goal: "Grow a garden", goalStep: 1, gossipToday: false };
const memory = () => {
  const map = new Map();
  return { map, store: { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) } };
};
const trio = { sun: 2, moon: 5, rising: 9 };

describe("head and body signs: Sun, Moon or Rising", () => {
  it("keeps the current mapping by default: Moon head, Sun body", () => {
    expect(headSignOf(trio)).toBe(5);
    expect(bodySignOf(trio)).toBe(2);
    expect(headSignOf({ ...trio, headSource: "moon", bodySource: "sun" })).toBe(5);
    expect(bodySignOf({ ...trio, headSource: "moon", bodySource: "sun" })).toBe(2);
  });

  it("switches the head and the body through Sun, Moon and Rising on their own", () => {
    expect(SIGN_SOURCES).toEqual(["sun", "moon", "rising"]);
    for (const source of SIGN_SOURCES) {
      expect(headSignOf({ ...trio, headSource: source })).toBe(trio[source]);
      expect(bodySignOf({ ...trio, bodySource: source })).toBe(trio[source]);
    }
    const both = { ...trio, headSource: "rising", bodySource: "moon" };
    expect(headSignOf(both)).toBe(9);
    expect(bodySignOf(both)).toBe(5);
  });

  it("falls back to the default placement when Rising is not known", () => {
    const unknown = { ...trio, risingKnown: false, headSource: "rising", bodySource: "rising" };
    expect(risingAvailable(unknown)).toBe(false);
    expect(headSignOf(unknown)).toBe(5);
    expect(bodySignOf(unknown)).toBe(2);
    expect(risingAvailable({ rising: Number.NaN })).toBe(false);
    expect(headSignOf({ sun: 1, moon: 3, rising: Number.NaN, headSource: "rising" })).toBe(3);
    expect(risingAvailable(trio)).toBe(true);
  });

  it("ignores a source it does not know", () => {
    expect(isSignSource("venus")).toBe(false);
    expect(headSignOf({ ...trio, headSource: "venus" })).toBe(5);
    expect(bodySignOf({ ...trio, bodySource: undefined })).toBe(2);
  });
});

describe("roomScene carries the head and body sources", () => {
  it("defaults to Moon head and Sun body with a known Rising", () => {
    const { look } = roomScene(base);
    expect(look).toMatchObject({ headSource: "moon", bodySource: "sun", risingKnown: true });
    expect(headSignOf(look)).toBe(look.moon);
    expect(bodySignOf(look)).toBe(look.sun);
  });

  it("passes the picks through and marks Rising unknown when asked", () => {
    const picked = roomScene({ ...base, headSource: "rising", bodySource: "moon" }).look;
    expect(headSignOf(picked)).toBe(picked.rising);
    expect(bodySignOf(picked)).toBe(picked.moon);
    const noTime = roomScene({ ...base, headSource: "rising", bodySource: "rising", risingKnown: false }).look;
    expect(noTime.risingKnown).toBe(false);
    expect(headSignOf(noTime)).toBe(noTime.moon);
    expect(bodySignOf(noTime)).toBe(noTime.sun);
  });

  it("uses the chosen sign for the 3D and flat avatar parts, and Rising only changes what it dresses", () => {
    const parts = (extra) => avatarParts({ sun: 2, moon: 5, rising: 9, ...extra });
    const def = parts({});
    const swapped = parts({ headSource: "sun", bodySource: "moon" });
    expect(JSON.stringify(swapped.crest)).toBe(JSON.stringify(parts({ moon: 2 }).crest));
    expect(JSON.stringify(swapped.body)).toBe(JSON.stringify(parts({ sun: 5 }).body));
    expect(JSON.stringify(swapped.crest)).not.toBe(JSON.stringify(def.crest));
    expect(JSON.stringify(swapped.body)).not.toBe(JSON.stringify(def.body));
    const rising = parts({ headSource: "rising", bodySource: "rising" });
    expect(JSON.stringify(rising.crest)).toBe(JSON.stringify(parts({ moon: 9 }).crest));
    expect(JSON.stringify(rising.body)).toBe(JSON.stringify(parts({ sun: 9 }).body));
    const unknown = parts({ headSource: "rising", bodySource: "rising", risingKnown: false });
    expect(JSON.stringify(unknown)).toBe(JSON.stringify(def));
  });
});

describe("head and body sources are saved in starborn.avatar.v1", () => {
  it("defaults, round-trips and keeps an untouched save looking as before", () => {
    const { map, store } = memory();
    expect(loadAvatarPrefs(store)).toMatchObject({ headSource: "moon", bodySource: "sun" });
    expect(saveAvatarPrefs(store, emptyPrefs())).toBe(true);
    const plain = JSON.parse(map.get(AVATAR_KEY));
    expect("headSource" in plain).toBe(false);
    expect("bodySource" in plain).toBe(false);
    const prefs = emptyPrefs();
    prefs.headSource = "rising";
    prefs.bodySource = "moon";
    expect(saveAvatarPrefs(store, prefs)).toBe(true);
    expect(JSON.parse(map.get(AVATAR_KEY))).toMatchObject({ headSource: "rising", bodySource: "moon" });
    expect(loadAvatarPrefs(store)).toMatchObject({ headSource: "rising", bodySource: "moon" });
  });

  it("takes a bad saved value back to the default one at a time", () => {
    const { map, store } = memory();
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, headSource: "venus", bodySource: "rising" }));
    expect(loadAvatarPrefs(store)).toMatchObject({ headSource: "moon", bodySource: "rising" });
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, headSource: 4, bodySource: null }));
    expect(loadAvatarPrefs(store)).toMatchObject({ headSource: "moon", bodySource: "sun" });
  });
});

describe("the picker toggle", () => {
  const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");

  it("is a pressed-state button group for head and body, with Rising held back when it is not known", () => {
    expect(view).toContain("sourceGroup(\"head\"");
    expect(view).toContain("sourceGroup(\"body\"");
    expect(view).toContain('"aria-pressed"');
    expect(view).toContain('button.setAttribute("aria-disabled", "true")');
    expect(view).toContain("if (off) return;");
    expect(view).toContain("risingAvailable(scene.look)");
  });

  it("has plain, emoji-free wording that covers all three signs and the missing-Rising case", () => {
    const lines = allRoomLines().filter((line) => /sign|Rising|Sun|Moon/.test(line)).join("\n");
    expect(lines).toContain("Head sign");
    expect(lines).toContain("Body sign");
    expect(lines).toContain("Rising (needs birth time)");
    for (const line of allRoomLines()) expect(line).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("repaints the Your Starlings strip and the painted room from the same head and body signs", () => {
    const strip = readFileSync(path.resolve("src/room/rosterStrip.ts"), "utf8");
    expect(strip).toContain("headSignOf({ ...three, ...sources })");
    expect(strip).toContain("AVATAR_PREFS_EVENT");
    const room = readFileSync(path.resolve("src/room/pilotRoom.ts"), "utf8");
    expect(room).toContain("headSignOf(next.look)");
    const gallery = readFileSync(path.resolve("src/room/gallery.ts"), "utf8");
    expect(gallery).toContain("wearableSprite(headSign, pose, bodySign)");
  });
});

describe("review follow-ups", () => {
  it("never shows the unavailable Rising option as chosen: the fallback is the effective source", () => {
    const unknown = { ...trio, risingKnown: false };
    expect(effectiveSource(unknown, "rising", "head")).toBe("moon");
    expect(effectiveSource(unknown, "rising", "body")).toBe("sun");
    expect(effectiveSource(unknown, "sun", "head")).toBe("sun");
    expect(effectiveSource(unknown, "moon", "body")).toBe("moon");
    expect(effectiveSource(trio, "rising", "head")).toBe("rising");
    expect(effectiveSource(trio, undefined, "head")).toBe("moon");
    const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");
    expect(view).toContain('button.setAttribute("aria-pressed", !off && shown() === value ? "true" : "false")');
    expect(view).toContain("effectiveSource(scene.look, get(), part)");
  });

  it("visited rooms use the shared default sources", () => {
    const visit = readFileSync(path.resolve("src/room/visit.ts"), "utf8");
    expect(visit).toContain("headSource: DEFAULT_HEAD_SOURCE");
    expect(visit).toContain("bodySource: DEFAULT_BODY_SOURCE");
    expect(visit).not.toContain('headSource: "moon"');
  });

  it("only repaints the Your Starlings strip when a head or body source changed, and binds its listener once", () => {
    const ui = readFileSync(path.resolve("src/room/roomUi.ts"), "utf8");
    expect(ui).toContain("const sourcesChanged = before.headSource !== next.headSource || before.bodySource !== next.bodySource");
    expect(ui).toContain("if (sourcesChanged) window.dispatchEvent");
    const strip = readFileSync(path.resolve("src/room/rosterStrip.ts"), "utf8");
    expect(strip).toContain('if (nav.dataset.sourcesListener !== "true")');
    expect(strip.match(/addEventListener\(AVATAR_PREFS_EVENT/g)).toHaveLength(1);
  });
});
