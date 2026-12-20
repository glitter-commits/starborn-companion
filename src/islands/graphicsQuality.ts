/**
 * Graphics quality for the 3D walks (20/12/2026): Low, Medium, High or Auto (the default), in Phone > Settings > 3D walks.
 * Kept free of three.js, like walkGlowSetting.ts, so the phone's Settings screen stays light.
 *
 * - A tier sets the render resolution (pixel ratio, capped at 1 / 1.5 / 2), the sun's shadow map (off / 512 / 1024),
 *   how many floating motes and biome particles there are, antialiasing, and the bloom glow.
 * - Auto starts at Medium on low-end phones and High on the rest, then a watchdog (frameWatchdog) watches the first
 *   10 seconds of a walk and steps heavy effects down one at a time while it stays under ~30 FPS.
 * - The "Glow and richer colours" switch from PR 168 still wins over the tier when the player has set it.
 * Pure, and tested in tests/graphics-quality.test.ts.
 */
import { lowEndDevice, WALK_GLOW_KEY } from "./walkGlowSetting";

export type Quality = "auto" | "low" | "medium" | "high";
export type Tier = Exclude<Quality, "auto">;
export const QUALITY_KEY = "starborn.graphics.v1";
export const QUALITIES: Quality[] = ["auto", "low", "medium", "high"];
export const QUALITY_LABEL: Record<Quality, string> = {
  auto: "Auto (best for this phone)",
  low: "Low (older phones, longest battery)",
  medium: "Medium",
  high: "High (sharpest)",
};

export interface TierSpec {
  /** Highest pixel ratio the walk renders at (never above the screen's own). */
  dpr: number;
  /** Sun shadow map size in pixels, or 0 for no sun shadows (the soft blob under the feet stays). */
  shadow: 0 | 512 | 1024;
  /** Share of the motes and biome particles that are drawn. */
  particles: number;
  bloom: boolean;
  antialias: boolean;
  /** MSAA samples inside the glow pipeline. */
  samples: 0 | 4;
}

export const TIERS: Record<Tier, TierSpec> = {
  low: { dpr: 1, shadow: 0, particles: .35, bloom: false, antialias: false, samples: 0 },
  medium: { dpr: 1.5, shadow: 512, particles: .5, bloom: false, antialias: true, samples: 0 },
  high: { dpr: 2, shadow: 1024, particles: 1, bloom: true, antialias: true, samples: 4 },
};

function store(): Storage | undefined {
  try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; }
}

export function loadQuality(): Quality {
  const saved = store()?.getItem(QUALITY_KEY);
  return QUALITIES.includes(saved as Quality) ? saved as Quality : "auto";
}

export function saveQuality(q: Quality): void {
  try { store()?.setItem(QUALITY_KEY, q); } catch { /* private mode: keep Auto */ }
}

/** The tier a walk starts at: the chosen one, or for Auto, Medium on low-end phones and High on the rest. */
export function startTier(q: Quality = loadQuality(), cores?: number, memory?: number): Tier {
  return q === "auto" ? (lowEndDevice(cores, memory) ? "medium" : "high") : q;
}

/** Bloom on or off: the player's glow switch when they have set it, otherwise what the tier says. */
export function glowFor(tier: Tier): boolean {
  const saved = store()?.getItem(WALK_GLOW_KEY);
  if (saved === "on") return true;
  if (saved === "off") return false;
  return TIERS[tier].bloom;
}

/** The pixel ratio to render at: the tier's cap, never above the screen's own. */
export function pixelRatio(tier: Tier, screen = typeof devicePixelRatio === "number" ? devicePixelRatio : 1): number {
  return Math.min(screen || 1, TIERS[tier].dpr);
}

/* ---------- Auto-downgrade watchdog ---------- */

/** What Auto turns down, in order: the costliest effect for the least visible loss first. */
export const STEPS = ["bloom", "pixels", "shadowSize", "shadows", "particles"] as const;
export type Step = typeof STEPS[number];

export interface WatchdogOptions {
  /** Ignore the first frames while shaders compile and models upload (ms). */
  warmup?: number;
  /** Stop watching this long after the walk opens (ms). */
  until?: number;
  /** Rolling window of frames judged at once. */
  window?: number;
  /** A frame slower than this counts as slow (ms): 34 ms is just under 30 FPS. */
  slowMs?: number;
  /** Step down when this share of the window is slow. */
  share?: number;
}

/**
 * Feed it every frame (time since the walk opened, and that frame's length, both in ms). It answers with the next
 * step to take when most of the last window of frames ran under ~30 FPS, then starts a fresh window so each step
 * gets judged on its own. It gives up after `until` or once every step is taken.
 */
export function frameWatchdog(skip: readonly Step[] = [], { warmup = 1500, until = 10000, window = 45, slowMs = 34, share = .6 }: WatchdogOptions = {}) {
  const left = STEPS.filter((s) => !skip.includes(s));
  let frames: number[] = [];
  return {
    get done() { return left.length === 0; },
    sample(elapsed: number, frameMs: number): Step | null {
      if (!left.length || elapsed < warmup || elapsed > until) return null;
      // A tab switch or a long hitch is not the frame rate: drop it rather than let it tip the window.
      if (frameMs > 500) return null;
      frames.push(frameMs);
      if (frames.length < window) return null;
      const slow = frames.filter((f) => f > slowMs).length;
      frames = frames.slice(1);
      if (slow < share * window) return null;
      frames = [];
      return left.shift() ?? null;
    },
  };
}
