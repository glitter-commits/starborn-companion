// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { Color } from "three";
import { isLeafy, moteCount, swayWeights } from "../src/islands/walkFx";
import { WALK_GLOW_KEY, lowEndDevice, setWalkGlow, walkGlowOn } from "../src/islands/walkGlowSetting";

describe("walk fx (20/12/2026)", () => {
  it("sways the tops of plants, not their roots", () => {
    const w = swayWeights([0, .5, 1]);
    expect(w[0]).toBe(0);
    expect(w[2]).toBe(1);
    expect(w[1]).toBeGreaterThan(0);
    expect(w[1]).toBeLessThan(.5);
  });
  it("finds leafy meshes by name or green colour, and leaves stone alone", () => {
    expect(isLeafy(["Tree_01"])).toBe(true);
    expect(isLeafy(["", "PaletteMaterial001"], new Color(0x428c51))).toBe(true);
    expect(isLeafy(["Well"], new Color(0x8a8a8a))).toBe(false);
    expect(isLeafy(["Door"], new Color(0x773e32))).toBe(false);
  });
  it("uses fewer motes and no glow by default on low-end phones", () => {
    expect(moteCount(true)).toBeLessThan(moteCount(false));
    expect(lowEndDevice(4, 8)).toBe(true);
    expect(lowEndDevice(8, 2)).toBe(true);
    expect(lowEndDevice(8, 8)).toBe(false);
    localStorage.removeItem(WALK_GLOW_KEY);
    expect(walkGlowOn(4, 8)).toBe(false);
    expect(walkGlowOn(8, 8)).toBe(true);
  });
  it("remembers the Settings choice over the automatic default", () => {
    setWalkGlow(true);
    expect(walkGlowOn(2, 1)).toBe(true);
    setWalkGlow(false);
    expect(walkGlowOn(8, 8)).toBe(false);
    localStorage.removeItem(WALK_GLOW_KEY);
  });
});
