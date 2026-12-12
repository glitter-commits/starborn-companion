// @ts-nocheck
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import {
  BODY_GLB, HEAD_GLB, PILOT_SIGNS, PROP_SLOTS, SCULPTED_SIGNS, DEFAULT_WALL_PAINT, ROOM_H, ROOM_W,
  hasSculptedHead, modelUrls, pilotHeadFor, pilotRoomFor, roomLayers, spriteLayout, wallPaintFor,
} from "../src/room/pilot";
import { PILOT_HEADS, PILOT_ROOMS } from "../src/room/pilotPrefs";
import { companionRoute } from "../src/room/pilotGate";
import { roomScene } from "../src/room/roomData";
import { castChart } from "../src/chart";
import anchors from "../src/room/pilot/anchors.json";

const pub = (p: string) => path.resolve("public", p.replace(/^\.\//, ""));

/** Pixel size of a WebP (VP8, VP8L or VP8X), read straight from its header. */
function webpSize(file: string): [number, number] {
  const b = readFileSync(file);
  expect(b.toString("ascii", 0, 4)).toBe("RIFF");
  expect(b.toString("ascii", 8, 12)).toBe("WEBP");
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === "VP8L") {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

const ZODIAC = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"];

describe("painted rooms: all twelve signs", () => {
  it("lists all twelve signs in zodiac order, with a room and a head choice for each", () => {
    expect([...PILOT_SIGNS]).toEqual(ZODIAC);
    expect(PILOT_ROOMS).toEqual(["auto", ...ZODIAC, "classic"]);
    expect(PILOT_HEADS).toEqual(["auto", ...ZODIAC]);
    ZODIAC.forEach((sign, index) => expect(pilotRoomFor(index), sign).toBe(sign));
    expect(pilotRoomFor(0, "classic")).toBeNull();
  });

  it("gives every sign four real 1024x768 room layers", () => {
    for (const sign of ZODIAC) {
      const layers = roomLayers(sign);
      expect(layers.props.map((p) => p.slot)).toEqual([...PROP_SLOTS]);
      expect(layers.props.map((p) => p.url)).toEqual(PROP_SLOTS.map((slot) => "./art/pilot/" + sign + "/" + slot + ".webp"));
      for (const prop of layers.props) {
        expect(existsSync(pub(prop.url)), prop.url).toBe(true);
        expect(webpSize(pub(prop.url)), prop.url).toEqual([ROOM_W, ROOM_H]);
      }
    }
  });

  it("gives every sign its own wall tint and uses it unless the player picks a paint", () => {
    const seen = new Set<string>();
    for (const sign of ZODIAC) {
      const tint = DEFAULT_WALL_PAINT[sign];
      expect(tint, sign).toMatch(/^#[0-9a-f]{6}$/);
      expect(wallPaintFor(sign, null)).toBe(tint);
      expect(wallPaintFor(sign, "#112233")).toBe("#112233");
      seen.add(tint);
    }
    expect(seen.size).toBe(12);
    expect(DEFAULT_WALL_PAINT).toMatchObject({ scorpio: "#6a4058", aries: "#c98a6e", gemini: "#a2a8dc", cancer: "#9cc6c2", leo: "#dcae62", virgo: "#c9c6a4", libra: "#dcaab0", sagittarius: "#5d5f9e", capricorn: "#646c7a", aquarius: "#7fb2e0", taurus: "#d9cbb8", pisces: "#8e73a8" });
  });

  it("ships a 2.5D head sprite for every sign whose size matches its anchors, with the neck inside the sprite", () => {
    for (const sign of ZODIAC) {
      const head = anchors.heads[sign];
      expect(head.file).toBe("companion/head-" + sign + ".png");
      const url = "./art/pilot/companion/head-" + sign + ".webp";
      expect(existsSync(pub(url)), url).toBe(true);
      expect(webpSize(pub(url)), sign).toEqual(head.size);
      expect(head.neckAnchor[0]).toBeGreaterThan(0);
      expect(head.neckAnchor[0]).toBeLessThanOrEqual(head.size[0]);
      expect(head.neckAnchor[1]).toBeGreaterThan(0);
      expect(head.neckAnchor[1]).toBeLessThanOrEqual(head.size[1]);
    }
    expect(anchors.heads.scorpio).toMatchObject({ size: [236, 303], neckAnchor: [118, 284] });
    expect(anchors.heads.aquarius).toMatchObject({ size: [236, 236], neckAnchor: [117, 230] });
  });

  it("lays out every sign's head sprite on every pose with files that exist", () => {
    for (const sign of ZODIAC) {
      for (const pose of ["standing", "busy", "asleep", "late"] as const) {
        const layout = spriteLayout(pose, sign);
        expect(layout.head.url).toBe("./art/pilot/companion/head-" + sign + ".webp");
        for (const box of [layout.body, layout.head]) expect(existsSync(pub(box.url)), box.url).toBe(true);
        expect(layout.head.w).toBeGreaterThan(0);
      }
    }
  });
});

describe("painted rooms: 3D heads stay on Taurus and Pisces only", () => {
  it("has a sculpted head for just Taurus and Pisces, and asks for no model for the other ten", () => {
    expect([...SCULPTED_SIGNS]).toEqual(["taurus", "pisces"]);
    for (const sign of ZODIAC) {
      const sculpted = sign === "taurus" || sign === "pisces";
      expect(hasSculptedHead(sign), sign).toBe(sculpted);
      expect(modelUrls(sign), sign).toEqual(sculpted ? [BODY_GLB, HEAD_GLB[sign]] : []);
    }
  });

  it("routes a standing companion to 3D only with a sculpted head, and to the sprite otherwise", () => {
    expect(companionRoute("standing", { present: true, webgl: true, sculpted: true })).toBe("3d");
    expect(companionRoute("standing", { present: true, webgl: true })).toBe("3d");
    expect(companionRoute("standing", { present: true, webgl: true, sculpted: false })).toBe("sprite");
    expect(companionRoute("standing", { present: false, webgl: true, sculpted: false })).toBe("hidden");
  });

  it("ships exactly the three pilot .glb files plus the Shared Sky crescent, and no Hunyuan3D output", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    const all = files(path.resolve("public")).map((f) => path.relative(path.resolve("public"), f));
    expect(all.filter((f) => /\.(glb|gltf|obj|fbx)$/i.test(f)).sort()).toEqual(["models/crescent-moon-draco.glb", "models/pilot/body-base-draco.glb", "models/pilot/head-pisces-draco.glb", "models/pilot/head-taurus-draco.glb"]);
    expect(all.filter((f) => /hunyuan|trellis|-hi\.png$|tripo-input/i.test(f))).toEqual([]);
    expect(all.filter((f) => /^art\/pilot\/companion\/head-.*\.png$/.test(f))).toEqual([]);
    expect(Object.keys(HEAD_GLB).sort()).toEqual(["pisces", "taurus"]);
  });
});

describe("painted rooms: the scene for every Venus sign", () => {
  const natal = castChart(new Date("1999-04-20T07:30:00Z"), -37.8, 145);
  const base = { name: "Nyx", natal, band: "afternoon", statusElement: "earth", status: "Reading the night's notes out loud.", moodNote: "", goal: "g", goalStep: 0, gossipToday: false };

  it("puts a companion in the painted room of their Venus sign with the matching head", () => {
    const auto = roomScene({ ...base, pilotControls: false }).pilot;
    expect(auto.room).not.toBeNull();
    expect(auto.head).toBe(auto.room);
    expect(auto.wallPaint).toBe(DEFAULT_WALL_PAINT[auto.room]);
  });

  it("forces any room and head from the dev controls, for all twelve signs", () => {
    for (const sign of ZODIAC) {
      expect(roomScene({ ...base, pilotControls: true, pilotRoom: sign }).pilot).toMatchObject({ room: sign, head: sign, wallPaint: DEFAULT_WALL_PAINT[sign] });
      expect(pilotHeadFor(sign, "scorpio")).toBe("scorpio");
    }
    expect(roomScene({ ...base, pilotControls: true, pilotRoom: "classic" }).pilot.room).toBeNull();
  });
});

/** The plain \`npm run build\` environment: vitest's own NODE_ENV and VITEST flags would change what vite bakes in. */
function cleanEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (key === "NODE_ENV" || key === "VITEST" || key.startsWith("VITEST_") || key === "TEST") delete env[key];
  return env;
}

describe("painted rooms: bundle", () => {
  it("leaves the main bundle at 165.82 kB raw, 63.48 kB gzip (as vite reports it, give or take hashed chunk names), with the sign art outside it", () => {
    // Its own output folder, so it never races the other bundle tests that rebuild dist/.
    const out = mkdtempSync(path.join(tmpdir(), "starborn-all-signs-"));
    const report = execFileSync("npx", ["vite", "build", "--bypass-lock", "--outDir", out, "--emptyOutDir"], { encoding: "utf8", env: cleanEnv() });
    const html = readFileSync(path.join(out, "index.html"), "utf8");
    const entry = /<script[^>]*type="module"[^>]*src="\.\/assets\/([^"]+\.js)"/.exec(html)?.[1];
    expect(entry).toBeTruthy();
    const line = report.split("\n").find((l) => l.includes("assets/" + entry));
    expect(line, report).toBeTruthy();
    // The main code is byte-for-byte what origin/main ships (165.82 kB); only a lazy chunk's hashed file name can move its gzip by a few bytes.
    // Origin/main reports 63.48 kB; the build's hashed lazy-chunk names put it on the 63.48/63.49 rounding edge.
    expect(line).toMatch(/165\.82 kB\s+│ gzip:\s+63\.4[89] kB/);
    // The sign art is only ever a plain image URL in the lazy room chunk, never bundled.
    expect(readFileSync(path.join(out, "assets", entry), "utf8")).not.toMatch(/\.(glb|webp)["'`]/);
  }, 90_000);
});
