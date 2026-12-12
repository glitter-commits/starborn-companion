// @ts-nocheck
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AVATAR_KEY, emptyPrefs, loadAvatarPrefs, saveAvatarPrefs } from "../src/room/avatarStore";
import {
  BODY_GLB, HEAD_GLB, MOON_RIM_SOFTEN, PILOT_CAMERA, PILOT_LIGHTS, PROP_SLOTS, SOCKETS, WALL_PAINTS, COMPANION_ANCHOR, DEFAULT_WALL_PAINT,
  modelUrls, pilotHeadFor, pilotRoomFor, roomLayers, spriteLayout, wallPaintFor,
} from "../src/room/pilot";

function memory() {
  const map = new Map<string, string>();
  return { map, store: { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) } };
}
const pub = (p: string) => path.resolve("public", p.replace(/^\.\//, ""));

describe("painted room pilot: wall paint and pilot prefs in starborn.avatar.v1", () => {
  it("defaults to the room's own paint, the auto room and the matching head", () => {
    const prefs = emptyPrefs();
    expect(prefs).toMatchObject({ wallPaint: null, pilotRoom: "auto", pilotHead: "auto" });
    expect(wallPaintFor("taurus", prefs.wallPaint)).toBe("#d9cbb8");
    expect(wallPaintFor("pisces", prefs.wallPaint)).toBe("#8e73a8");
    expect(WALL_PAINTS.map((p) => p.hex)).toEqual(["#d9cbb8", "#8e73a8", "#9fb2a0", "#c79ca3", "#6d7a94", "#c98d72"]);
  });

  it("saves and restores the paint, room and head, and writes nothing new for defaults", () => {
    const { map, store } = memory();
    expect(saveAvatarPrefs(store, emptyPrefs())).toBe(true);
    expect(Object.keys(JSON.parse(map.get(AVATAR_KEY)!)).sort()).toEqual(["bodyMode", "charms", "headMode", "shades", "version"]);
    const prefs = emptyPrefs();
    prefs.wallPaint = "#3F8F86";
    prefs.pilotRoom = "pisces";
    prefs.pilotHead = "taurus";
    expect(saveAvatarPrefs(store, prefs)).toBe(true);
    expect(loadAvatarPrefs(store)).toMatchObject({ wallPaint: "#3f8f86", pilotRoom: "pisces", pilotHead: "taurus" });
    expect([...map.keys()]).toEqual([AVATAR_KEY]);
  });

  it("ignores bad values one by one", () => {
    const { map, store } = memory();
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, wallPaint: "red", pilotRoom: "mars", pilotHead: 3, headMode: "animal" }));
    expect(loadAvatarPrefs(store)).toMatchObject({ wallPaint: null, pilotRoom: "auto", pilotHead: "auto", headMode: "animal" });
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, wallPaint: "#12345" }));
    expect(loadAvatarPrefs(store).wallPaint).toBeNull();
    expect(wallPaintFor("taurus", "not a colour")).toBe(DEFAULT_WALL_PAINT.taurus);
  });
});

describe("painted room pilot: room layers and sprites", () => {
  it("picks the painted room of the Venus sign, or any sign when forced", () => {
    expect(pilotRoomFor(1)).toBe("taurus");
    expect(pilotRoomFor(11)).toBe("pisces");
    expect(pilotRoomFor(2)).toBe("gemini");
    expect(pilotRoomFor(2, "pisces")).toBe("pisces");
    expect(pilotRoomFor(1, "classic")).toBeNull();
  });

  it("lists the shared walls and floor and four prop layers per sign, and every file ships", () => {
    for (const room of ["taurus", "pisces"] as const) {
      const layers = roomLayers(room);
      expect(layers.walls).toBe("./art/pilot/room-walls-neutral.webp");
      expect(layers.floor).toBe("./art/pilot/room-floor-rim.webp");
      expect(layers.props.map((p) => p.slot)).toEqual([...PROP_SLOTS]);
      expect(layers.props.map((p) => p.url)).toEqual(PROP_SLOTS.map((slot) => "./art/pilot/" + room + "/" + slot + ".webp"));
      for (const file of [layers.walls, layers.floor, ...layers.props.map((p) => p.url)]) expect(existsSync(pub(file)), file).toBe(true);
    }
  });

  it("places the 2.5D sprites by the anchors: feet on the room anchor, neck on the head anchor", () => {
    const stand = spriteLayout("standing", "taurus");
    expect(stand.body.x + 87 * 0.5).toBeCloseTo(COMPANION_ANCHOR.x);
    expect(stand.body.y + 275 * 0.5).toBeCloseTo(COMPANION_ANCHOR.y);
    expect(stand.head.x + 122 * 0.5).toBeCloseTo(stand.body.x + 91 * 0.5);
    expect(spriteLayout("asleep", "pisces").head.rotate).toBe(-10);
    for (const pose of ["standing", "busy", "asleep", "late"] as const) {
      const layout = spriteLayout(pose, "pisces");
      for (const box of [layout.body, layout.head]) expect(existsSync(pub(box.url)), box.url).toBe(true);
      expect(layout.charm).not.toHaveProperty("url");
    }
  });
});

describe("painted room pilot: modular 3D companion", () => {
  it("swaps the head between taurus and pisces on one body, with the manifest sockets", () => {
    expect(pilotHeadFor("taurus")).toBe("taurus");
    expect(pilotHeadFor("taurus", "pisces")).toBe("pisces");
    expect(pilotHeadFor("pisces", "auto")).toBe("pisces");
    expect(modelUrls("taurus")).toEqual([BODY_GLB, HEAD_GLB.taurus]);
    expect(modelUrls("pisces")).toEqual([BODY_GLB, HEAD_GLB.pisces]);
    expect([...SOCKETS.neck]).toEqual([0, 0.98, 0]);
    expect([...SOCKETS.charm]).toEqual([0.78, 1.42, 0.3]);
  });

  it("locks the isometric camera and scales the manifest lights by pi", () => {
    expect(PILOT_CAMERA).toMatchObject({ yawDeg: -28, pitchDeg: 27, zoomMin: 1, zoomMax: 1.28 });
    const key = PILOT_LIGHTS.find((l) => l.name === "candle_key")!;
    expect(key.intensity).toBeCloseTo(1.6 * Math.PI, 2);
    // The moon light that grazes every edge is softened so it cannot burn a pale halo onto the cream heads.
    const rim = PILOT_LIGHTS.find((l) => l.name === "moon_rim")!;
    expect(rim.intensity).toBeCloseTo(1.8 * Math.PI * MOON_RIM_SOFTEN, 2);
    expect(rim.intensity).toBeLessThan(key.intensity);
  });

  it("ships Draco models well under 2 MB with a self-hosted decoder", () => {
    const total = [BODY_GLB, HEAD_GLB.taurus, HEAD_GLB.pisces].reduce((sum, file) => sum + statSize(pub(file)), 0);
    expect(total).toBeLessThan(2 * 1024 * 1024);
    for (const file of ["draco_decoder.wasm", "draco_wasm_wrapper.js"]) expect(existsSync(path.resolve("public/draco", file))).toBe(true);
    const source = readFileSync(path.resolve("src/room/companion3d.ts"), "utf8");
    expect(source).toContain("DRACO_PATH");
    expect(source).not.toMatch(/https?:\/\//);
  });
});

function statSize(file: string): number {
  return statSync(file).size;
}
