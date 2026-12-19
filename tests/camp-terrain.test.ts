import { describe, expect, it } from "vitest";
import { CLIMB_SPOTS, groundHeight, offLedge } from "../src/islands/campTerrain";
import { elevation, onTrail } from "../src/islands/campPath";

describe("Aries walk terrain", () => {
  it("keeps the ground at walk height on every trail spot and never pokes through it", () => {
    for (let x = -3; x <= 12; x += 0.1) for (let z = -15; z <= 4.5; z += 0.1) {
      if (!onTrail(x, z)) continue;
      expect(offLedge(x, z)).toBeLessThan(0.7);
      expect(groundHeight(x, z)).toBeLessThanOrEqual(elevation(x, z) + 0.001);
    }
  });

  it("falls away to a lower plain past the ledge, so there is no slab edge", () => {
    expect(groundHeight(0.9, 0.5)).toBe(-0.44);
    expect(groundHeight(-15, 10)).toBeLessThan(-1.4);
    expect(groundHeight(20, 5)).toBeLessThan(-1.4);
  });

  it("uses all six crystal colours and keeps the left-flank clusters off the path", () => {
    expect(new Set(CLIMB_SPOTS.map(s => s.colour)).size).toBe(6);
    for (const s of CLIMB_SPOTS.filter(s => s.z > -3.18 && s.x < 3.62)) expect(onTrail(s.x, s.z)).toBe(false);
  });
});
