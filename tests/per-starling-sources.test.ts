// @ts-nocheck
import { describe, expect, it } from "vitest";
import { AVATAR_KEY, emptyPrefs, loadAvatarPrefs, saveAvatarPrefs, sourcesForStarling } from "../src/room/avatarStore";
import { roomScene } from "../src/room/roomData";
import { sceneFor } from "../src/room/gallery";
import { castChart } from "../src/chart";
import { readFileSync } from "node:fs";
import path from "node:path";

const memory = () => {
  const map = new Map();
  return { map, store: { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) } };
};

describe("per-Starling head and body sources", () => {
  it("uses an old device-wide pick as the starting value for every Starling", () => {
    const { map, store } = memory();
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, shades: {}, charms: {}, headSource: "rising", bodySource: "moon" }));
    const prefs = loadAvatarPrefs(store);
    expect(prefs.sourcesByStarling).toEqual({});
    for (const id of ["a", "b", "c"]) expect(sourcesForStarling(prefs, id)).toEqual({ headSource: "rising", bodySource: "moon" });
  });

  it("uses a Starling's own pick over the starting value, and leaves the others on the starting value", () => {
    const prefs = { ...emptyPrefs(), headSource: "moon", bodySource: "sun", sourcesByStarling: { a: { headSource: "rising", bodySource: "moon" } } };
    expect(sourcesForStarling(prefs, "a")).toEqual({ headSource: "rising", bodySource: "moon" });
    expect(sourcesForStarling(prefs, "b")).toEqual({ headSource: "moon", bodySource: "sun" });
    expect(sourcesForStarling(emptyPrefs(), "zzz")).toEqual({ headSource: "moon", bodySource: "sun" });
  });

  it("saves and restores per-Starling picks, and keeps an untouched save as before", () => {
    const { map, store } = memory();
    saveAvatarPrefs(store, emptyPrefs());
    expect("sourcesByStarling" in JSON.parse(map.get(AVATAR_KEY))).toBe(false);
    const prefs = emptyPrefs();
    prefs.sourcesByStarling = { a: { headSource: "sun", bodySource: "rising" }, b: { headSource: "rising", bodySource: "moon" } };
    expect(saveAvatarPrefs(store, prefs)).toBe(true);
    expect(loadAvatarPrefs(store).sourcesByStarling).toEqual(prefs.sourcesByStarling);
  });

  it("repairs bad per-Starling entries one value at a time", () => {
    const { map, store } = memory();
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, headSource: "sun", sourcesByStarling: { a: { headSource: "venus", bodySource: "moon" }, b: 4, c: { bodySource: "rising" } } }));
    const prefs = loadAvatarPrefs(store);
    expect(prefs.sourcesByStarling.a).toEqual({ headSource: "sun", bodySource: "moon" });
    expect(prefs.sourcesByStarling.b).toBeUndefined();
    expect(prefs.sourcesByStarling.c).toEqual({ headSource: "sun", bodySource: "rising" });
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, sourcesByStarling: ["x"] }));
    expect(loadAvatarPrefs(store).sourcesByStarling).toEqual({});
  });

  it("draws each saved Starling in the Gallery with its own pick", () => {
    const perth = { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" };
    const mk = (id, born) => ({ id, name: id, born, place: perth, hatchedAt: "2026-12-01T00:00:00.000Z", lastSeen: "2026-12-13T00:00:00.000Z", cheeredDates: [] });
    const current = mk("a", "1999-08-04T10:30:00.000Z");
    const other = mk("b", "1995-09-02T03:10:00.000Z");
    const natal = castChart(new Date(current.born), perth.lat, perth.lon);
    const input = {
      name: "a", natal, band: "morning", statusElement: "earth", status: "Arguing with the kettle, gently", moodNote: "", goal: "Grow a garden", goalStep: 1, gossipToday: false,
      headSource: "rising", bodySource: "moon",
      starlingSources: { a: { headSource: "rising", bodySource: "moon" }, b: { headSource: "sun", bodySource: "rising" } },
      deviceSources: { headSource: "moon", bodySource: "sun" },
    };
    const ctx = { input, current, now: new Date("2026-12-14T00:00:00.000Z"), roster: [current, other] };
    expect(sceneFor(current, ctx).look).toMatchObject({ headSource: "rising", bodySource: "moon" });
    expect(sceneFor(other, ctx).look).toMatchObject({ headSource: "sun", bodySource: "rising" });
    const noPick = { ...ctx, input: { ...input, starlingSources: { a: { headSource: "rising", bodySource: "moon" } } } };
    expect(sceneFor(other, noPick).look).toMatchObject({ headSource: "moon", bodySource: "sun" });
    expect(roomScene(input).look.headSource).toBe("rising");
  });

  it("keeps visited friends' rooms on the defaults and edits only the viewed Starling", () => {
    const visit = readFileSync(path.resolve("src/room/visit.ts"), "utf8");
    expect(visit).toContain("headSource: DEFAULT_HEAD_SOURCE");
    expect(visit).not.toContain("sourcesByStarling");
    const ui = readFileSync(path.resolve("src/room/roomUi.ts"), "utf8");
    expect(ui).toContain("[id]: { headSource: next.headSource, bodySource: next.bodySource }");
    expect(ui).toContain("headSource: prefs.headSource,");
  });
});
