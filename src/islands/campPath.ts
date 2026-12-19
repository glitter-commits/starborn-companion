export const stops = [
  { x: -1.2, z: 1.85, label: "Campfire" },
  { x: 4, z: -1.45, label: "Marshmallows" },
  { x: 2.45, z: 2.25, label: "Ember crystals" },
  { x: 4, z: -4.25, label: "Crater lookout" },
  { x: 0.15, z: 2.25, label: "Tent · Inventory" },
] as const;

export type Position = { x: number; z: number };
export const trailStart = { x: 1.25, z: 3.38 };
export const crater = { x: 4, z: -7 };
export const radius = (x: number, z: number) => Math.hypot(x - crater.x, z - crater.z);
export function elevation(x: number, z: number): number {
  return -0.42 + Math.min(4, Math.max(0, 7 - radius(x,z))) * 0.85;
}

// The model's tent, trees, fire and bedroll occupy the north of the ledge.
export function onTrail(x: number, z: number): boolean {
  if (z < 0.28) {
    const r = radius(x,z);
    return r >= 2.38 && r <= 7.38 && (x >= 3.62 || z <= -3.18);
  }
  if (x < -2.65 || x > 4.45 || z > 3.94) return false;
  if (x < 3.15 && z < 1.55) return false;
  if (x > -0.9 && x < 0.78 && z < 2.08) return false;
  return true;
}

export function walkStep(p: Position, dx: number, dz: number, seconds: number): Position {
  const scale = Math.min(0.06, Math.max(0, seconds)) * 1.8 / Math.max(1, Math.hypot(dx, dz));
  const x = onTrail(p.x + dx * scale, p.z) ? p.x + dx * scale : p.x;
  const z = onTrail(x, p.z + dz * scale) ? p.z + dz * scale : p.z;
  return { x, z };
}

export function nearby(p: Position): number {
  if (radius(p.x, p.z) <= 3.1) return 3;
  return stops.findIndex(stop => Math.hypot(p.x - stop.x, p.z - stop.z) < 0.67);
}
