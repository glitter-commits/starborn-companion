// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { Group, Scene } from "three";
import { FRAME_SECONDS, beaconFade, easeOut, framePose, greetYaw, keeperLife, landmarkCues } from "../src/islands/landmarks";

describe("living shops and landmarks (20/12/2026)", () => {
  it("eases the discovery camera in 0.4 s with a soft landing", () => {
    expect(FRAME_SECONDS).toBe(0.4);
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
    expect(easeOut(2)).toBe(1);
  });
  it("frames the Starling and the keeper together, from the side the camera is already on", () => {
    const player = { x: 0, y: 0, z: 1.4 }, keeper = { x: 0, y: 1.25, z: -1.84 };
    const right = framePose(player, keeper, { x: 2, y: 3, z: 5 }, false);
    const left = framePose(player, keeper, { x: -2, y: 3, z: 5 }, false);
    expect(right.pos.x).toBeGreaterThan(0);
    expect(left.pos.x).toBeLessThan(0);
    // Behind the Starling (away from the keeper), above both, aiming between them.
    expect(right.pos.z).toBeGreaterThan(player.z);
    expect(right.pos.y).toBeGreaterThan(keeper.y);
    expect(right.look.z).toBeCloseTo((player.z + keeper.z) / 2);
    // Aims below the pair, lifting both above the shop sheet; phones pull back further for their narrow view.
    expect(right.look.y).toBeLessThan((player.y + 0.7 + keeper.y) / 2);
    const phone = framePose(player, keeper, { x: 2, y: 3, z: 5 }, true);
    const far = (p: { x: number; z: number }) => Math.hypot(p.x - right.look.x, p.z - right.look.z);
    expect(far(phone.pos)).toBeGreaterThan(far(right.pos));
  });
  it("turns keepers toward the Starling but never spins their heads round", () => {
    expect(greetYaw(0, 0, 0, 2)).toBeCloseTo(0);
    expect(greetYaw(0, 0, 2, 0)).toBeCloseTo(1.1);
    expect(greetYaw(0, 0, -1, -3)).toBeCloseTo(-1.1);
  });
  it("shows beacons from afar and fades them out at the shop front", () => {
    expect(beaconFade(10)).toBe(1);
    expect(beaconFade(1)).toBe(0);
    expect(beaconFade(2.5)).toBeGreaterThan(0);
  });
  it("adds no lights and cleans up after itself", () => {
    const scene = new Scene();
    const cues = landmarkCues(scene, [{ x: 0, z: 0 }, { x: 3, z: 1 }]);
    expect(scene.children.length).toBe(6);
    cues.update(1000, { x: 10, z: 10 }, true);
    expect(scene.children.some((o) => (o as { isLight?: boolean }).isLight)).toBe(false);
    cues.dispose();
    expect(scene.children.length).toBe(0);
  });
  it("keepers turn and wave when the Starling comes into range", () => {
    const root = new Group(), head = new Group(), arm = new Group();
    root.add(head, arm);
    const life = keeperLife({ root, head, arm }, 2);
    life.update(0, 0.016, { x: 6, z: 0 }, true);
    expect(head.rotation.y).toBeCloseTo(0);
    life.update(100, 0.2, { x: 1.5, z: 0.5 }, true);
    life.update(500, 0.2, { x: 1.5, z: 0.5 }, true);
    expect(head.rotation.y).toBeGreaterThan(0.2);
    expect(arm.rotation.z).toBeGreaterThan(0.5);
  });
});
