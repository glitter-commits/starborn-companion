import { wrap360 } from "./chart";

export const ASPECTS = [
  { name: "conjunct", angle: 0 },
  { name: "sextile", angle: 60 },
  { name: "square", angle: 90 },
  { name: "trine", angle: 120 },
  { name: "opposite", angle: 180 },
] as const;

export type AspectName = (typeof ASPECTS)[number]["name"];

export type AspectFamily = "easy" | "hard" | "conjunct";

export function aspectFamily(name: AspectName): AspectFamily {
  switch (name) {
    case "sextile":
    case "trine":
      return "easy";
    case "square":
    case "opposite":
      return "hard";
    case "conjunct":
      return "conjunct";
    default: {
      const unexpected: never = name;
      throw new Error(`Unknown aspect ${String(unexpected)}`);
    }
  }
}

export function shortestArc(a: number, b: number): number {
  const delta = Math.abs(wrap360(a) - wrap360(b));
  return delta > 180 ? 360 - delta : delta;
}

export function findAspect(a: number, b: number, orb: number): { name: AspectName; orb: number } | null {
  const separation = shortestArc(a, b);
  let best: { name: AspectName; orb: number } | null = null;
  for (const aspect of ASPECTS) {
    const delta = Math.abs(separation - aspect.angle);
    if (delta <= orb && (best === null || delta < best.orb)) {
      best = { name: aspect.name, orb: delta };
    }
  }
  return best;
}
