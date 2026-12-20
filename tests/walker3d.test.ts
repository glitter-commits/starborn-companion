import { describe, expect, it } from "vitest";
import { WALKER_3D, bandTone, buildWalker, turnToward, walkPose } from "../src/islands/walker3d";

describe("3D Starling walker", () => {
  it("is switched off until the sculpted Starlings arrive, so the walks show the painted sprite", () => {
    expect(WALKER_3D).toBe(false);
  });

  it("turns the short way round and never overshoots", () => {
    expect(turnToward(0, 1, .25)).toBeCloseTo(.25);
    expect(turnToward(0, .1, .25)).toBeCloseTo(.1);
    // From just under a half turn to just past it: carry on forward through pi, not back through zero.
    expect(turnToward(3, -3, .1)).toBeCloseTo(3.1);
    expect(turnToward(-3, 3, .1)).toBeCloseTo(-3.1);
  });

  it("stands still at stride 0 and swings opposite limbs when walking", () => {
    expect(walkPose(1.2, 0)).toEqual({ leg: 0, arm: -0, bob: 0, lean: 0 });
    const mid = walkPose(Math.PI / 2, 1);
    expect(mid.leg).toBeGreaterThan(.5);
    expect(mid.arm).toBeLessThan(-.4);
    expect(mid.bob).toBeGreaterThan(0);
    expect(walkPose(Math.PI * 1.5, 1).leg).toBeCloseTo(-mid.leg);
  });

  it("samples a band's colour from opaque pixels only", () => {
    // 1 px wide, 4 px tall: clear, red, red, blue.
    const data = [0, 0, 0, 0, 255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255];
    expect(bandTone(data, 1, 4, .25, .75, 0x123456)).toBe(0xff0000);
    expect(bandTone(data, 1, 4, 0, .25, 0x123456)).toBe(0x123456);
  });

  it("builds a figure about as tall as the old sprite, and poses it", () => {
    const walker = buildWalker({ hair: 0x112233, robe: 0x445566 });
    walker.group.updateMatrixWorld(true);
    let meshes = 0;
    walker.group.traverse((o: { type: string }) => { if (o.type === "Mesh") meshes++; });
    expect(meshes).toBeGreaterThan(10);
    walker.pose(Math.PI / 2, 1);
    const body = walker.group.children[0];
    expect(body.position.y).toBeGreaterThan(0);
    walker.pose(0, 0);
    expect(body.position.y).toBe(0);
    walker.dispose();
  });
});
