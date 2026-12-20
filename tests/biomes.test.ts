import { describe, expect, it } from "vitest";
import * as T from "three";
import { BIOMES, CONSTELLATIONS, biomeFor, biomeShift, constellation, constellationDirs, easeAt, elementOf, mixLook, lookOf, resetBiomeMemory, ARRIVAL } from "../src/islands/biomes";
import { MOODS, applyMood, oceanMaterial, skyDome, skyStops } from "../src/islands/atmosphere";
import { HORIZON } from "../src/islands/campTerrain";
import { motes } from "../src/islands/walkFx";

describe("island biomes", () => {
  it("maps the twelve signs to their elements", () => {
    expect([1, 2, 3, 4, 5, 8, 9, 12].map(elementOf)).toEqual(["fire", "earth", "air", "water", "fire", "water", "fire", "water"]);
    expect(biomeFor(4)).toBe(BIOMES.water);
  });

  it("gives each open walk a different biome, keeping Aries' night dome horizon", () => {
    const els = Object.values(MOODS).map(m => m.biome?.element);
    expect(new Set(els).size).toBe(4);
    expect(MOODS.camp.horizon).toBe(HORIZON);
    expect(MOODS.garden.stars).toBe(false);
    expect(MOODS.cove.stars).toBe(true);
  });

  it("has a constellation with valid lines for every sign", () => {
    expect(CONSTELLATIONS).toHaveLength(12);
    for (const c of CONSTELLATIONS) for (const [a, b] of c.lines) { expect(c.stars[a]).toBeDefined(); expect(c.stars[b]).toBeDefined(); }
    for (const d of constellationDirs(3)) { expect(d.length()).toBeCloseTo(1, 5); expect(d.y).toBeGreaterThan(.2); }
    const sky = constellation(4, .8);
    expect(sky.group.children).toHaveLength(2);
    expect(constellation(2, 0).group.visible).toBe(false);
  });

  it("builds a four-stop dome with the biome's bands and aurora", () => {
    expect(skyStops(MOODS.cove)).toEqual([BIOMES.water.horizon, BIOMES.water.low, BIOMES.water.high, BIOMES.water.zenith]);
    const dome = skyDome(MOODS.cove);
    const u = (dome.material as T.ShaderMaterial).uniforms;
    expect(u.aurora.value).toBeGreaterThan(0);
    expect(u.clouds.value).toBe(0);
    expect((skyDome(MOODS.bazaar).material as T.ShaderMaterial).uniforms.clouds.value).toBeGreaterThan(0);
  });

  it("tints the sea by biome and lets Water foam glow", () => {
    const sea = oceanMaterial(MOODS.cove, { deep: 0, shallow: 0, shores: [] });
    expect(sea.uniforms.deep.value.getHex()).toBe(new T.Color(BIOMES.water.deep).getHex());
    expect(sea.uniforms.glowFoam.value).toBeGreaterThan(.5);
    expect(oceanMaterial(MOODS.garden, { deep: 0, shallow: 0, shores: [] }).uniforms.glowFoam.value).toBe(0);
  });

  it("eases from the last island's light to this one and then stops", () => {
    expect(easeAt(0)).toBe(0);
    expect(easeAt(1200)).toBeCloseTo(.5, 5);
    expect(easeAt(5000)).toBe(1);
    expect(mixLook(ARRIVAL, lookOf(BIOMES.earth), 1).sun.getHex()).toBe(new T.Color(BIOMES.earth.sun).getHex());
    resetBiomeMemory();
    const first = new T.Scene(), rig1 = applyMood(first, MOODS.garden);
    const s1 = biomeShift(first, rig1, BIOMES.earth, 0);
    expect(rig1.sun.color.getHex()).toBe(new T.Color(ARRIVAL.sun).getHex());
    expect(s1.update(3000)).toBe(false);
    expect(rig1.sun.color.getHex()).toBe(new T.Color(BIOMES.earth.sun).getHex());
    // The next island starts from the garden's look.
    const next = new T.Scene(), rig2 = applyMood(next, MOODS.cove);
    biomeShift(next, rig2, BIOMES.water, 0);
    expect((next.fog as T.FogExp2).color.getHex()).toBe(new T.Color(BIOMES.earth.horizon).getHex());
  });

  it("styles the PR 168 motes as biome particles without adding draw calls", () => {
    const embers = motes(0xff8a3d, true, BIOMES.fire.particles);
    const u = (embers.points.material as T.ShaderMaterial).uniforms;
    expect(u.uFlow.value.y).toBeGreaterThan(.3);
    expect(embers.points.geometry.getAttribute("position").count).toBe(45);
    expect((motes(0xffffff, true).points.material as T.ShaderMaterial).uniforms.uSway.value).toBe(.6);
  });
});
