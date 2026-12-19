import { describe, expect, it } from "vitest";
import * as T from "three";
import { MOODS, applyMood, fogDensity, gemFinish, oceanMaterial, shadeForShadows, shadowSize, shoreBoxes } from "../src/islands/atmosphere";
import { HORIZON } from "../src/islands/campTerrain";

describe("island atmosphere", () => {
  it("fogs out 97% of the scene at the mood's haze distance, inside the camera's far plane", () => {
    expect(Math.exp(-((fogDensity(50) * 50) ** 2))).toBeCloseTo(0.03, 5);
    for (const mood of Object.values(MOODS)) expect(mood.haze).toBeLessThanOrEqual(75);
    expect(MOODS.camp.horizon).toBe(HORIZON);
  });

  it("sets a warm shadow-casting sun, a cool sky bounce and a rim light, with fog in the horizon colour", () => {
    const scene = new T.Scene();
    const rig = applyMood(scene, MOODS.garden);
    expect(rig.sun.castShadow).toBe(true);
    expect(rig.rim.castShadow).toBe(false);
    expect(rig.hemi.color.b).toBeGreaterThan(rig.hemi.color.r);
    const fog = scene.fog as T.FogExp2;
    expect(fog).toBeInstanceOf(T.FogExp2);
    expect(fog.color.getHex()).toBe(new T.Color(MOODS.garden.horizon).getHex());
    expect(scene.children.filter(o => o instanceof T.Light)).toHaveLength(3);
    expect(scene.children.some(o => o.renderOrder === -1)).toBe(true);
    rig.follow(3, 0, 2);
    expect(rig.sun.target.position.z).toBeCloseTo(0, 1);
    expect(rig.sun.position.distanceTo(rig.sun.target.position)).toBeCloseTo(16, 3);
  });

  it("skips the sky dome when the walk draws its own", () => {
    const scene = new T.Scene();
    expect(applyMood(scene, MOODS.camp, { dome: false }).sky).toBeNull();
  });

  it("keeps the shadow map small on low-end phones", () => {
    expect(shadowSize(4)).toBe(512);
    expect(shadowSize(8, 2)).toBe(512);
    expect(shadowSize(8, 8)).toBe(1024);
  });

  it("pads the ocean's shore boxes to three and fogs the sea", () => {
    expect(shoreBoxes([[0, 0, 1, 1]])).toHaveLength(3);
    expect(shoreBoxes([[0, 0, 1, 1]])[2].x).toBeGreaterThan(1000);
    const sea = oceanMaterial(MOODS.cove, { deep: 0, shallow: 0, shores: [[0, 0, 4, 3]] });
    expect(sea.fog).toBe(true);
    expect(sea.uniforms.fogDensity).toBeDefined();
  });

  it("lets flat ground catch shadows and upright props cast them, but not rooms marked off", () => {
    const lit = new T.MeshStandardMaterial();
    const root = new T.Group();
    const ground = new T.Mesh(new T.BoxGeometry(10, .3, 10), lit);
    const tree = new T.Mesh(new T.BoxGeometry(.6, 1.5, .6), lit);
    const room = new T.Group();
    room.userData.shadow = false;
    const wall = new T.Mesh(new T.BoxGeometry(3, 2, .1), lit);
    room.add(wall);
    const glow = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial());
    root.add(ground, tree, room, glow);
    shadeForShadows(root);
    expect([ground.receiveShadow, ground.castShadow]).toEqual([true, false]);
    expect([tree.receiveShadow, tree.castShadow]).toEqual([true, true]);
    expect([wall.receiveShadow, wall.castShadow]).toEqual([true, false]);
    expect([glow.receiveShadow, glow.castShadow]).toEqual([false, false]);
  });

  it("gives gems a glowing clear coat that asks for sky reflections", () => {
    const gem = gemFinish(0xb68cff, { glow: .4 });
    expect(gem.clearcoat).toBe(1);
    expect(gem.emissive.getHex()).toBe(0xb68cff);
    expect(gem.userData.skyEnv).toBe(true);
    expect(gemFinish(0xffffff, { clear: true }).transparent).toBe(true);
  });
});
