// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import * as T from "three";
import { freeScene } from "../src/islands/runWalk";
import { frameWatchdog, glowFor, loadQuality, pixelRatio, QUALITY_KEY, saveQuality, startTier, STEPS, TIERS } from "../src/islands/graphicsQuality";
import { setWalkGlow, WALK_GLOW_KEY } from "../src/islands/walkGlowSetting";

afterEach(() => { localStorage.removeItem(QUALITY_KEY); localStorage.removeItem(WALK_GLOW_KEY); });

describe("graphics quality tiers (20/12/2026)", () => {
  it("defaults to Auto and remembers the Settings choice", () => {
    expect(loadQuality()).toBe("auto");
    saveQuality("low");
    expect(loadQuality()).toBe("low");
    localStorage.setItem(QUALITY_KEY, "ultra");
    expect(loadQuality()).toBe("auto");
  });
  it("Auto starts at Medium on low-end phones and High on the rest; a chosen tier is kept", () => {
    expect(startTier("auto", 4, 8)).toBe("medium");
    expect(startTier("auto", 8, 2)).toBe("medium");
    expect(startTier("auto", 8, 8)).toBe("high");
    expect(startTier("low", 8, 8)).toBe("low");
    expect(startTier("high", 2, 1)).toBe("high");
  });
  it("tiers get lighter from High to Low, with the pixel ratio capped between 1 and 2", () => {
    const { low, medium, high } = TIERS;
    expect([low.dpr, medium.dpr, high.dpr]).toEqual([1, 1.5, 2]);
    expect(low.shadow).toBe(0);
    expect(medium.shadow).toBeLessThan(high.shadow);
    expect(low.particles).toBeLessThan(medium.particles);
    expect(medium.particles).toBeLessThan(high.particles);
    expect([low.bloom, medium.bloom, high.bloom]).toEqual([false, false, true]);
    expect(pixelRatio("high", 3)).toBe(2);
    expect(pixelRatio("high", 1.25)).toBe(1.25);
    expect(pixelRatio("medium", 3)).toBe(1.5);
    expect(pixelRatio("low", 3)).toBe(1);
  });
  it("keeps PR 168's glow switch in charge once it is set", () => {
    expect(glowFor("high")).toBe(true);
    expect(glowFor("medium")).toBe(false);
    setWalkGlow(false);
    expect(glowFor("high")).toBe(false);
    setWalkGlow(true);
    expect(glowFor("low")).toBe(true);
  });
});

describe("auto-downgrade watchdog", () => {
  const run = (dog: ReturnType<typeof frameWatchdog>, frameMs: number, from: number, to: number) => {
    const steps: string[] = [];
    for (let t = from; t < to; t += frameMs) { const s = dog.sample(t, frameMs); if (s) steps.push(s); }
    return steps;
  };
  it("leaves a smooth walk alone", () => {
    expect(run(frameWatchdog(), 16.7, 0, 10000)).toEqual([]);
  });
  it("steps down one effect at a time, cheapest loss first, while it stays under 30 FPS", () => {
    const steps = run(frameWatchdog(), 45, 0, 10000);
    expect(steps.length).toBeGreaterThan(1);
    expect(steps).toEqual(STEPS.slice(0, steps.length));
    expect(steps[0]).toBe("bloom");
  });
  it("judges each step on fresh frames, so one recovery stops it", () => {
    const dog = frameWatchdog();
    const first = run(dog, 45, 0, 3700);
    expect(first).toEqual(["bloom"]);
    expect(run(dog, 16.7, 3700, 10000)).toEqual([]);
  });
  it("skips effects that are already off and stops after 10 seconds", () => {
    const dog = frameWatchdog(["bloom", "shadowSize"]);
    expect(run(dog, 45, 0, 4000)[0]).toBe("pixels");
    expect(run(frameWatchdog(), 45, 10001, 20000)).toEqual([]);
  });
  it("ignores the warm-up and long hitches like a tab switch", () => {
    expect(run(frameWatchdog(), 45, 0, 1499)).toEqual([]);
    expect(run(frameWatchdog(), 900, 1500, 10000)).toEqual([]);
  });
});

describe("walk cleanup", () => {
  it("freeScene disposes geometry, materials, map textures and shader-uniform textures once each", () => {
    const map = new T.Texture(), glowTex = new T.Texture(), bg = new T.Texture();
    const scene = new T.Scene();
    scene.background = bg;
    const mat = new T.MeshBasicMaterial({ map });
    const geo = new T.BoxGeometry();
    scene.add(new T.Mesh(geo, mat), new T.Mesh(geo, mat));
    const pts = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({ uniforms: { uTex: { value: glowTex } } }));
    scene.add(new T.Group().add(pts));
    const count = new Map<object, number>();
    for (const o of [map, glowTex, bg, mat, geo, pts.geometry, pts.material]) o.addEventListener("dispose", () => count.set(o, (count.get(o) ?? 0) + 1));
    freeScene(scene);
    expect([map, glowTex, bg, pts.geometry, pts.material].map((o) => count.get(o))).toEqual([1, 1, 1, 1, 1]);
    expect(count.get(mat)).toBeGreaterThanOrEqual(1);
    expect(count.get(geo)).toBeGreaterThanOrEqual(1);
  });
  const src = readFileSync(path.resolve("src/islands/runWalk.ts"), "utf8");
  it("frees every scene's GPU resources and hands the WebGL context back on close", () => {
    expect(src).toContain("freeScene(scene)");
    expect(src).toContain("freeScene(overlay)");
    expect(src).toContain("renderer.forceContextLoss()");
  });
  it("keeps three.js out of the Settings screen's imports", () => {
    expect(readFileSync(path.resolve("src/islands/graphicsQuality.ts"), "utf8")).not.toMatch(/from "three"/);
  });
});
