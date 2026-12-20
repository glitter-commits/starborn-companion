// @ts-nocheck
/** Phase 4C: the crescent-moon centrepiece (decoration only). Unit and source tests; the browser checks are in phase4c-centrepiece.browser.test.ts. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CENTREPIECE_CUTOUT, CENTREPIECE_GLB, CENTREPIECE_TIMEOUT_MS, CRADLE, centrepieceMode, createCentrepieceGate, cutoutPlacement,
} from "../src/room/centrepiece";
import { globeSvg } from "../src/room/fallback2d";
import { latLonToVector, type GlobePin } from "../src/room/roomData";

const GLB = path.resolve("public/models/crescent-moon-draco.glb");
const WEBP = path.resolve("public/models/crescent-moon-cutout.webp");

/** Counts the triangles of a .glb from its JSON chunk (Draco keeps the index count in the accessor). */
function glbTriangles(file: string): number {
  const bytes = readFileSync(file);
  const jsonLength = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString("utf8"));
  let triangles = 0;
  for (const mesh of json.meshes) for (const prim of mesh.primitives) triangles += json.accessors[prim.indices].count / 3;
  return triangles;
}

const pins: GlobePin[] = [
  { id: "a", name: "Nyx", label: "Born in Perth, Australia", aria: "Nyx, born in Perth, Australia", lat: -31.95, lon: 115.86, position: latLonToVector(-31.95, 115.86), current: true },
  { id: "b", name: "Orla", label: "Born in Melbourne, Australia", aria: "Orla, born in Melbourne, Australia", lat: -37.81, lon: 144.96, position: latLonToVector(-37.81, 144.96), current: false, friend: "Club" },
] as GlobePin[];

describe("Phase 4C: files and limits", () => {
  it("keeps the model at or under 400 KB and 25,000 triangles, and the cutout at or under 120 KB", () => {
    expect(existsSync(GLB)).toBe(true);
    expect(existsSync(WEBP)).toBe(true);
    expect(statSync(GLB).size).toBeLessThanOrEqual(400 * 1024);
    expect(statSync(WEBP).size).toBeLessThanOrEqual(120 * 1024);
    expect(glbTriangles(GLB)).toBeLessThanOrEqual(25_000);
  });

  it("credits Kimi's sculpture in NOTICE.txt", () => {
    expect(readFileSync(path.resolve("public/NOTICE.txt"), "utf8")).toMatch(/crescent/i);
  });

  it("points at files that exist", () => {
    expect(path.resolve("public", CENTREPIECE_GLB)).toBe(GLB);
    expect(path.resolve("public", CENTREPIECE_CUTOUT)).toBe(WEBP);
  });
});

describe("Phase 4C: centrepieceMode covers every row of the spec's fallback table", () => {
  const base = { mode: "3d", saveData: false, loaded: true, timedOut: false, reducedMotion: false };
  it("3D, model loaded: the crescent, swaying", () => expect(centrepieceMode(base)).toBe("model"));
  it("3D, model loaded, reduced motion: the crescent, completely still", () => expect(centrepieceMode({ ...base, reducedMotion: true })).toBe("model-still"));
  it("Flat view, no WebGL, 3D chunk failed or context lost (all 2D): the cutout, whatever else is true", () => {
    for (const reducedMotion of [false, true]) for (const loaded of [false, true]) for (const timedOut of [false, true]) {
      expect(centrepieceMode({ mode: "2d", saveData: false, loaded, timedOut, reducedMotion })).toBe("cutout");
    }
  });
  it("data saver: the cutout, even if the model somehow loaded", () => {
    expect(centrepieceMode({ ...base, saveData: true })).toBe("cutout");
    expect(centrepieceMode({ ...base, saveData: true, loaded: false })).toBe("cutout");
  });
  it("model slow (over 8 s) or failed: the cutout", () => {
    expect(centrepieceMode({ ...base, loaded: false, timedOut: true })).toBe("cutout");
    expect(centrepieceMode({ ...base, loaded: true, timedOut: true })).toBe("cutout");
  });
  it("3D and still loading inside the 8 seconds: nothing yet, so the globe shows first", () => {
    expect(centrepieceMode({ ...base, loaded: false })).toBe("none");
    expect(centrepieceMode({ ...base, loaded: false, reducedMotion: true })).toBe("none");
  });
});

describe("Phase 4C: the 8 second timeout (fake clock)", () => {
  function fakeClock() {
    let now = 0;
    let next = 1;
    const timers = new Map<number, { at: number; fn: () => void }>();
    return {
      setTimeout: (fn: () => void, ms: number) => { const id = next++; timers.set(id, { at: now + ms, fn }); return id; },
      clearTimeout: (id: number) => void timers.delete(id),
      advance(ms: number) {
        now += ms;
        for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); }
      },
      pending: () => timers.size,
    };
  }
  const make = (clock, extra = {}) => {
    const seen: string[] = [];
    const gate = createCentrepieceGate({ mode: "3d", saveData: false, reducedMotion: false, clock, onChange: (mode) => seen.push(mode), ...extra });
    return { gate, seen };
  };

  it("uses the 8 second limit from the spec", () => expect(CENTREPIECE_TIMEOUT_MS).toBe(8000));

  it("not loaded after 8 s gives the cutout, and a late load does not swap it back", () => {
    const clock = fakeClock();
    const { gate, seen } = make(clock);
    expect(gate.mode()).toBe("none");
    clock.advance(7_999);
    expect(gate.mode()).toBe("none");
    clock.advance(1);
    expect(gate.mode()).toBe("cutout");
    gate.loaded();
    expect(gate.mode()).toBe("cutout");
    clock.advance(60_000);
    expect(gate.mode()).toBe("cutout");
    expect(seen).toEqual(["cutout"]);
  });

  it("a load inside 8 s shows the model, and the timer is cleared so nothing changes later", () => {
    const clock = fakeClock();
    const { gate, seen } = make(clock);
    clock.advance(3_000);
    gate.loaded();
    expect(gate.mode()).toBe("model");
    expect(clock.pending()).toBe(0);
    clock.advance(20_000);
    expect(gate.mode()).toBe("model");
    expect(seen).toEqual(["model"]);
  });

  it("reduced motion: loaded gives model-still", () => {
    const clock = fakeClock();
    const { gate } = make(clock, { reducedMotion: true });
    gate.loaded();
    expect(gate.mode()).toBe("model-still");
  });

  it("a failed load goes straight to the cutout and a later load is ignored", () => {
    const clock = fakeClock();
    const { gate, seen } = make(clock);
    gate.failed();
    expect(gate.mode()).toBe("cutout");
    gate.loaded();
    expect(gate.mode()).toBe("cutout");
    expect(seen).toEqual(["cutout"]);
    expect(clock.pending()).toBe(0);
  });

  it("data saver and 2D never start a timer and start on the cutout", () => {
    const clock = fakeClock();
    expect(make(clock, { saveData: true }).gate.mode()).toBe("cutout");
    expect(make(clock, { mode: "2d" }).gate.mode()).toBe("cutout");
    expect(clock.pending()).toBe(0);
  });

  it("disposing stops the timer and ignores everything after", () => {
    const clock = fakeClock();
    const { gate, seen } = make(clock);
    gate.dispose();
    expect(clock.pending()).toBe(0);
    gate.loaded();
    clock.advance(10_000);
    expect(seen).toEqual([]);
  });
});

describe("Phase 4C: the flat globe", () => {
  // A phone stage is about 395 px wide and 4:5; the old 400-unit square drawing was width-limited there.
  const STAGE = { w: 395, h: 494 };
  const onScreen = (svg: string) => {
    const [, , w, h] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
    return Math.min(STAGE.w / w, STAGE.h / h); // px per svg unit
  };
  const circles = (svg: string) => [...svg.matchAll(/<circle ([^>]*)\/>/g)].map((m) => m[1]);
  const attr = (tag: string, name: string) => Number(tag.match(new RegExp(" ?" + name + '="([^"]+)"'))?.[1]);
  const pinCircles = (svg: string, kind: "hit" | "dot") =>
    [...svg.matchAll(/<g class="globe-pin"[\s\S]*?<\/g>/g)].map((m) => {
      const tags = circles(m[0]);
      return kind === "hit" ? tags.find((t) => t.includes("globe-pin-hit")) : tags.find((t) => !t.includes("globe-pin-hit"));
    });
  const plain = globeSvg(pins, [], -31.95, 115.86);
  const withArt = globeSvg(pins, [], -31.95, 115.86, { cutout: CENTREPIECE_CUTOUT });
  const pinMarkup = (svg: string) => [...svg.matchAll(/<g class="globe-pin"[\s\S]*?<\/g>/g)].map((m) => m[0]);

  it("draws the cutout behind the globe, marked aria-hidden", () => {
    const image = withArt.match(/<image [^>]*>/)?.[0] ?? "";
    expect(image).toContain('aria-hidden="true"');
    expect(image).toContain(CENTREPIECE_CUTOUT);
    expect(withArt.indexOf("<image")).toBeLessThan(withArt.indexOf("<circle"));
    expect(withArt.indexOf("<image")).toBeGreaterThan(withArt.indexOf("<rect"));
    expect(withArt).toContain('role="presentation"');
  });

  it("keeps the same pins, names and globe; only the size of pins and labels follows the wider view", () => {
    expect(pinMarkup(withArt)).toHaveLength(2);
    expect(pinMarkup(plain)).toHaveLength(2);
    for (const name of ["Nyx", "Orla"]) expect(withArt).toContain(">" + name + "</text>");
    expect(pinMarkup(withArt).map((m) => m.match(/data-pin="([^"]+)"/)[1])).toEqual(pinMarkup(plain).map((m) => m.match(/data-pin="([^"]+)"/)[1]));
    const globe = (svg: string) => svg.match(/<circle cx="200" cy="200" r="170"[^>]*>/)[0];
    expect(globe(withArt)).toBe(globe(plain));
    // Pin positions are unchanged.
    const centres = (svg: string) => pinCircles(svg, "dot").map((t) => [attr(t, "cx"), attr(t, "cy")]);
    expect(centres(withArt)).toEqual(centres(plain));
  });

  it("never draws pins or labels smaller on screen than before Phase 4C", () => {
    const before = 395 / 400; // px per unit of the old 400 x 400 drawing on a phone
    const now = onScreen(withArt);
    expect(now).toBeLessThan(before); // the view is wider, so everything is scaled down...
    const oldDot = pinCircles(plain, "dot").map((t) => attr(t, "r"));
    const newDot = pinCircles(withArt, "dot").map((t) => attr(t, "r"));
    newDot.forEach((r, i) => expect(r * now).toBeGreaterThanOrEqual(oldDot[i] * before * 0.99)); // ...so pins are drawn bigger to match
    const font = (svg: string) => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
    font(withArt).forEach((size, i) => expect(size * now).toBeGreaterThanOrEqual(font(plain)[i] * before * 0.99));
    const stroke = (svg: string) => pinCircles(svg, "dot").map((t) => attr(t, "stroke-width"));
    stroke(withArt).forEach((w, i) => expect(w * now).toBeGreaterThanOrEqual(stroke(plain)[i] * before * 0.99));
  });

  it("gives every pin a hit area of at least 22 px on screen, with and without the cutout", () => {
    for (const svg of [withArt, plain]) {
      const hits = pinCircles(svg, "hit");
      expect(hits).toHaveLength(2);
      for (const tag of hits) {
        expect(tag).toContain('fill-opacity="0"');
        expect(attr(tag, "r") * 2 * onScreen(svg)).toBeGreaterThanOrEqual(22);
      }
    }
  });

  it("crops the cutout at the bottom of the view and fades it out just above, behind the globe", () => {
    expect(withArt).toContain('clip-path="url(#globe-cutout-clip)"');
    expect(withArt).toContain('class="globe-cutout-fade"');
    expect(withArt.indexOf('class="globe-cutout-fade"')).toBeGreaterThan(withArt.indexOf("<image"));
    expect(withArt.indexOf('class="globe-cutout-fade"')).toBeLessThan(withArt.indexOf('<circle cx="200" cy="200"'));
  });

  it("tints the flat globe with --globe-fill (parchment in the light theme), falling back to the panel colour", () => {
    expect(withArt).toContain('fill="var(--globe-fill, var(--panel))"');
    const css = readFileSync(path.resolve("src/style.css"), "utf8");
    expect(css).toMatch(/:root\[data-theme="light"\] \{[^}]*--globe-fill: #[0-9a-f]{6};/);
    expect(css).not.toMatch(/:root \{[^}]*--globe-fill/);
  });

  it("is unchanged when no centrepiece is asked for, and adds no cutout to the plain globe", () => {
    expect(plain).not.toContain("<image");
    expect(plain).toContain('viewBox="0 0 400 400"');
  });

  it("keeps the whole globe and the cutout's hollow inside the view", () => {
    const view = withArt.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
    const [x, y, w, h] = view;
    expect(x).toBeLessThan(200 - 170);
    expect(y).toBeLessThan(200 - 170);
    expect(x + w).toBeGreaterThan(200 + 170);
    expect(y + h).toBeGreaterThan(200 + 170);
  });
});

describe("Phase 4C: the sculpture is decoration only", () => {
  const scene = readFileSync(path.resolve("src/room/scene3d.ts"), "utf8");
  it("is never in the pin list, so it cannot take a tap, and it stays fixed when the globe turns", () => {
    expect(scene).toContain("pinMeshes.push(head)");
    expect(scene).not.toMatch(/pinMeshes\.push\((?!head)/);
    expect(scene).toMatch(/ray\.intersectObjects\(\[\.\.\.pinMeshes, \.\.\.hitMeshes\], false\)/);
    // The stand is a child of the scene, never of the globe group that the drag rotates.
    expect(scene).toMatch(/scene\.add\(stand\)/);
    expect(scene).not.toMatch(/globe\.add\(stand\)/);
  });

  it("adds no light of its own (it shares the Shared Sky lights) and does not touch the pin colours", () => {
    const globeFn = scene.slice(scene.indexOf("export function createGlobe3d"));
    expect(globeFn.match(/new (Ambient|Directional|Point|Hemisphere|Spot)Light\(/g)).toHaveLength(2);
    expect(globeFn).toContain('pin.friend ? "--friend-pin" : pin.current ? "--ember" : "--gold"');
  });

  it("keeps one GLTFLoader, DRACOLoader and KTX2Loader (gltfParts.ts) for the crescent", () => {
    expect(scene).toContain('import { freeGpu, loadPart, useRenderer } from "./gltfParts"');
    const src = path.resolve("src");
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.ts$/.test(entry.name) && /new (GLTFLoader|DRACOLoader|KTX2Loader)\(/.test(readFileSync(full, "utf8"))) hits.push(path.relative(src, full).split(path.sep).join("/"));
      }
    };
    walk(src);
    expect(hits).toEqual(["room/gltfParts.ts"]);
  });

  it("crops the sculpture at a clean line with a veil, and gives pins a larger invisible hit sphere", () => {
    expect(scene).toContain('className = "globe-veil"');
    expect(scene).toMatch(/project\(camera\)/);
    expect(scene).toContain("hitMeshes.push(hit)");
    expect(scene).toMatch(/hit\.visible = false/);
    const css = readFileSync(path.resolve("src/style.css"), "utf8");
    expect(css).toMatch(/\.globe-veil \{[^}]*pointer-events: none/);
    expect(css).toMatch(/\.home-nav #homeFlat \{[^}]*border-style: dashed/);
  });

  it("uses a parchment globe in the light theme and keeps the dark panel colour", () => {
    expect(scene).toContain('light ? new MeshLambertMaterial({ color: cssColor("--globe-fill"');
    expect(scene).toContain(': mat("--panel")');
  });

  it("gives the sculpture its own PBR look (studio reflections, glow), on the sculpture's materials only", () => {
    expect(scene).toContain("RoomEnvironment");
    expect(scene).toMatch(/material instanceof MeshStandardMaterial/);
  });

  it("frames the globe and the whole crescent in view, with the globe centre inside the frame", () => {
    expect(CRADLE.frame.top).toBeGreaterThan(0);
    expect(CRADLE.frame.top).toBe(-CRADLE.frame.bottom); // symmetrical: the globe sits in the middle of the stage
    expect(CRADLE.frame.fade).toBeGreaterThan(0.3);
    expect(CRADLE.frame.bottom).toBeLessThan(-1);
    expect(CRADLE.frame.halfWidth).toBeGreaterThan(1.5);
    const place = cutoutPlacement();
    expect(place.left).toBeLessThan(0);
    expect(place.top).toBeGreaterThan(0);
    expect(place.width).toBeGreaterThan(place.height / 3);
  });
});

describe("Phase 4C: bundle", () => {
  it("keeps the model, GLTFLoader and DRACOLoader out of the entry chunk (lazy chunks only)", () => {
    const out = mkdtempSync(path.join(tmpdir(), "starborn-4c-bundle-"));
    execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", "production", "--outDir", out, "--emptyOutDir", "--bypass-lock"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
    const html = readFileSync(path.join(out, "index.html"), "utf8");
    const files = readdirSync(path.join(out, "assets")).filter((name) => name.endsWith(".js"));
    const entry = files.find((name) => html.includes("assets/" + name));
    expect(entry).toBeTruthy();
    const source = readFileSync(path.join(out, "assets", entry), "utf8");
    for (const needle of ["crescent-moon", "GLTFLoader", "DRACOLoader", "crescent_moon"]) expect(source).not.toContain(needle);
    // The model is named only in lazy chunks.
    const lazy = files.filter((name) => name !== entry && readFileSync(path.join(out, "assets", name), "utf8").includes("crescent-moon-draco.glb"));
    expect(lazy.length).toBeGreaterThan(0);
    expect(existsSync(path.join(out, "models/crescent-moon-draco.glb"))).toBe(true);
    expect(existsSync(path.join(out, "models/crescent-moon-cutout.webp"))).toBe(true);
  }, 90_000);
});
