// @ts-nocheck
/** Full-body sprites, live Sun dressing and the bespoke layered Venus rooms (replaces the painted-room pilot tests). */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PILOT_ROOMS, PILOT_SIGNS, PJ_TINT, ROOM_H, ROOM_W, SPRITE_POSES, elementOfSignIndex, pilotRoomFor, pjTileUrl, roomAnchors, roomLayers } from "../src/room/pilot";
import { wearBox } from "../src/room/wearable";
import { companionRoute } from "../src/room/pilotGate";
import { AVATAR_KEY, emptyPrefs, loadAvatarPrefs, saveAvatarPrefs } from "../src/room/avatarStore";
import { dressPixels, maskedMedianLum, wearableUrls } from "../src/room/spriteArt";
import { roomScene } from "../src/room/roomData";
import { castChart } from "../src/chart";

const ZODIAC = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"];
const pub = (p: string) => path.resolve("public", p.replace(/^\.\//, ""));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));

function webpSize(file: string): [number, number] {
  const b = readFileSync(file);
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === "VP8L") { const bits = b.readUInt32LE(21); return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe("bespoke layered Venus rooms", () => {
  it("has all twelve rooms, picked by Venus sign, with no classic fallback", () => {
    expect([...PILOT_SIGNS]).toEqual(ZODIAC);
    expect(PILOT_ROOMS).toEqual(["auto", ...ZODIAC]);
    ZODIAC.forEach((sign, i) => expect(pilotRoomFor(i)).toBe(sign));
    expect(pilotRoomFor(2, "scorpio")).toBe("scorpio");
  });

  it("ships two 1024x768 layers per room, and per-sign window, foot and height anchors", () => {
    for (const sign of ZODIAC) {
      const layers = roomLayers(sign);
      expect(layers).toEqual({ back: "./art/rooms/" + sign + "/room-back.webp", front: "./art/rooms/" + sign + "/front-props.webp" });
      for (const url of [layers.back, layers.front]) {
        expect(webpSize(pub(url)), url).toEqual([ROOM_W, ROOM_H]);
        expect(statSync(pub(url)).size, url).toBeLessThan(200 * 1024);
      }
      const a = roomAnchors(sign);
      expect(a.height).toBe(280);
      const [x, y, w, h] = a.window;
      expect(x + w).toBeLessThanOrEqual(ROOM_W);
      expect(y + h).toBeLessThan(a.foot.y);
      expect(a.foot.x).toBeGreaterThan(300);
      expect(a.foot.x).toBeLessThan(724);
    }
  });

  it("removed the legacy shared-wall rooms, separate heads and 3D pilot models", () => {
    const all = files(path.resolve("public")).map((f) => path.relative(path.resolve("public"), f).split(path.sep).join("/"));
    expect(all.filter((f) => f.startsWith("art/pilot/") || f.startsWith("models/pilot/"))).toEqual([]);
    expect(all.filter((f) => /\.(glb|gltf)$/i.test(f) && !/^models\/(garden|camp|bazaar|trails|sanctuary)\//.test(f))).toEqual(["models/crescent-moon-draco.glb", "models/deep_space_skybox.glb"]);
    expect(existsSync(path.resolve("src/room/companion3d.ts"))).toBe(false);
  });
});

describe("wearable Starlings replace the full-body sprites", () => {
  it("removed the full-body sprites and robe masks, and keeps a Sun pyjama tile per sign", () => {
    for (const pose of ["standing", "busy", "late", "asleep"]) expect(existsSync(path.resolve("public/art/companions", pose)), pose).toBe(false);
    expect(existsSync(path.resolve("src/room/art/sprites.json"))).toBe(false);
    for (const sign of ZODIAC) expect(existsSync(pub(pjTileUrl(sign))), sign).toBe(true);
  });

  it("stands the Starling on the room's foot point at the room's height", () => {
    for (const room of ZODIAC) {
      const a = roomAnchors(room);
      for (const pose of SPRITE_POSES) {
        const box = wearBox("scorpio", pose, "leo", room);
        expect(box.x).toBeLessThan(a.foot.x);
        expect(box.x + box.w).toBeGreaterThan(a.foot.x);
        expect(box.y).toBeLessThan(a.foot.y);
        expect(box.y + box.h).toBeGreaterThanOrEqual(a.foot.y);
      }
    }
  });

  it("fetches only one Sun outfit + collar and one Moon head, and the PJ body + SUN pyjama tile only when asleep", () => {
    // Leo Sun (4), Scorpio Moon (7).
    expect(wearableUrls(7, "asleep", 4)).toEqual(["./art/items/pj-body/body-asleep.webp", "./art/items/heads/head-scorpio-asleep.webp", "./art/items/pj-body/body-asleep-mask.webp", "./art/companions/pj-tiles/leo.webp"]);
    expect(wearableUrls(7, "standing", 4)).toEqual(["./art/items/outfits/outfit-leo-standing.webp", "./art/items/heads/head-scorpio.webp", "./art/items/collars/collar-front-leo.webp"]);
    expect(wearableUrls(7, "busy", 1)).toEqual(["./art/items/outfits/outfit-taurus-busy.webp", "./art/items/heads/head-scorpio.webp", "./art/items/collars/collar-front-taurus-busy.webp"]);
  });

  it("uses the agreed Sun element pyjama colours", () => {
    expect(PJ_TINT).toEqual({ fire: "#a63e36", earth: "#436649", air: "#525698", water: "#327082" });
    expect(elementOfSignIndex(4)).toBe("fire");
    expect(elementOfSignIndex(7)).toBe("water");
  });

  it("tints only masked cloth, keeps fold shading, and lays the motif only on the cloth", () => {
    // 4 pixels: masked dark fold, masked light fold, unmasked, masked with motif.
    const p = new Uint8ClampedArray([60, 80, 60, 255, 160, 190, 160, 255, 200, 150, 120, 255, 160, 190, 160, 255]);
    const m = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255]);
    const tile = { size: 2, data: new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 220, 0, 255]) };
    const ref = maskedMedianLum(p, m);
    dressPixels(p, m, 2, "#a63e36", ref, tile);
    expect([...p.slice(8, 12)]).toEqual([200, 150, 120, 255]);
    expect(p[0]).toBeGreaterThan(p[1]);
    expect(p[4]).toBeGreaterThan(p[0]);
    expect(p[12]).toBeGreaterThan(200);
    expect(p[13]).toBeGreaterThan(150);
  });

  it("never routes to a 3D companion", () => {
    expect(companionRoute({ present: true })).toBe("sprite");
    expect(companionRoute({ present: false })).toBe("hidden");
  });
});

describe("prefs and scene", () => {
  it("saves only the dev room pref beside the look, and drops old wall-paint and head keys", () => {
    const map = new Map();
    const store = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, wallPaint: "#123456", pilotHead: "pisces", pilotRoom: "classic" }));
    expect(loadAvatarPrefs(store)).toEqual(emptyPrefs());
    const prefs = emptyPrefs();
    prefs.pilotRoom = "scorpio";
    saveAvatarPrefs(store, prefs);
    expect(JSON.parse(map.get(AVATAR_KEY))).not.toHaveProperty("wallPaint");
    expect(loadAvatarPrefs(store).pilotRoom).toBe("scorpio");
  });

  it("ignores a forced room on production", () => {
    const natal = castChart(new Date("1999-04-20T07:30:00Z"), -37.8, 145);
    const base = { name: "Nyx", natal, band: "afternoon", statusElement: "earth", status: "Reading the night's notes out loud.", moodNote: "", goal: "g", goalStep: 0, gossipToday: false };
    const own = roomScene(base).pilot.room;
    expect(roomScene({ ...base, pilotRoom: own === "scorpio" ? "leo" : "scorpio", pilotControls: false }).pilot.room).toBe(own);
    expect(roomScene({ ...base, pilotRoom: "scorpio", pilotControls: true }).pilot.room).toBe("scorpio");
  });
});
