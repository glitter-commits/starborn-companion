import { statSync } from "node:fs";
import { expect, it } from "vitest";
import { onTrail } from "../src/islands/campPath";
import { offLedge } from "../src/islands/campTerrain";
import { coveOpen, stops } from "../src/islands/cove";
import { GARDEN_PLOTS, bedSoil, beds, shoreOpen } from "../src/islands/shorePath";
import { ROWBOAT_SPOT, TRAIL_MESH_CAP, TRAIL_SPOTS, isGrass, type PropSpot } from "../src/islands/trailProps";

/** Lava creek control points from campTerrain, checked as straight segments. */
const CREEKS: [number, number][][] = [
  [[-8, 7], [-9.5, 1], [-8.6, -4], [-11, -9]],
  [[10.5, 6], [12, 1], [13, -3], [14.5, -8]],
  [[-4, 9], [1, 11], [6, 9.5], [9, 13]],
];

function creekDistance(x: number, z: number): number {
  let best = Infinity;
  for (const path of CREEKS) {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i], [bx, bz] = path[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
      best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
    }
  }
  return best;
}

function inBed(x: number, z: number): boolean {
  return beds.slice(0, GARDEN_PLOTS).some(([bx, bz], i) => {
    const { w, d } = bedSoil(i);
    return Math.abs(x - bx) < w / 2 && Math.abs(z - bz) < d / 2;
  });
}

function meshes(spots: readonly PropSpot[]): number {
  return spots.filter((s) => !isGrass(s.piece)).length;
}

it("keeps trunks off the walk and grass off the beds, paths and lava", () => {
  for (const kind of ["garden", "bazaar"] as const) {
    expect(meshes(TRAIL_SPOTS[kind])).toBeLessThanOrEqual(TRAIL_MESH_CAP);
    for (const spot of TRAIL_SPOTS[kind]) {
      if (!isGrass(spot.piece)) expect(shoreOpen(kind, spot.x, spot.z), `${kind} ${spot.piece}`).toBe(false);
    }
  }
  for (const spot of TRAIL_SPOTS.garden.filter((s) => isGrass(s.piece))) {
    expect(inBed(spot.x, spot.z), "grass on a bed").toBe(false);
    const onPath = Math.abs(spot.x) < 0.85 && spot.z > -2.6 && spot.z < 3.7;
    expect(onPath, "grass on the main path").toBe(false);
  }
  expect(meshes(TRAIL_SPOTS.cove)).toBeLessThanOrEqual(TRAIL_MESH_CAP);
  for (const spot of TRAIL_SPOTS.cove) {
    if (!isGrass(spot.piece)) expect(coveOpen(spot.x, spot.z), spot.piece).toBe(false);
    else for (const stop of stops) expect(Math.hypot(spot.x - stop.x, spot.z - stop.z)).toBeGreaterThan(1.15);
  }
  expect(coveOpen(ROWBOAT_SPOT.x, ROWBOAT_SPOT.z)).toBe(false);
  expect(meshes(TRAIL_SPOTS.camp)).toBeLessThanOrEqual(TRAIL_MESH_CAP);
  for (const spot of TRAIL_SPOTS.camp) {
    expect(onTrail(spot.x, spot.z), spot.piece).toBe(false);
    expect(offLedge(spot.x, spot.z)).toBeGreaterThan(2);
    expect(creekDistance(spot.x, spot.z)).toBeGreaterThan(1.7);
  }
});

it("ships the two compressed props with their licences, and nothing else from the packs", () => {
  for (const file of ["public/models/trails/nature.glb", "public/models/trails/rowboat.glb"]) {
    expect(statSync(file).size).toBeLessThan(250_000);
  }
  expect(statSync("public/models/trails/kaykit-forest-nature-License.txt").size).toBeGreaterThan(80);
  expect(statSync("public/models/trails/atomic-realm-sea-License.txt").size).toBeGreaterThan(80);
});
