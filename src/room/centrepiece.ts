import type { RenderMode } from "./roomData";

/**
 * Phase 4C: the crescent-moon centrepiece of Shared Sky. Decoration only: no data, no names, no positions.
 * This file has no three.js in it. The lazy 3D chunk (scene3d.ts) loads the sculpture, and the flat view (fallback2d.ts)
 * draws the 2.5D cutout. Neither is ever requested by the entry bundle, the Room tab or the Flat view's model path.
 */

export const CENTREPIECE_GLB = "./models/crescent-moon-draco.glb";
export const CENTREPIECE_CUTOUT = "./models/crescent-moon-cutout.webp";
/** The globe shows first. If the sculpture has not loaded after this long, the cutout is used and a late load is ignored. */
export const CENTREPIECE_TIMEOUT_MS = 8000;

/**
 * Where the sculpture sits, in globe radii (the globe has radius 1 and its centre is the origin).
 *  - hollow: the middle of the crescent's inner curve, in the sculpture's own units (height 1.9, base on y = 0). It is placed on the globe centre.
 *  - scale: scene units per sculpture unit. depth: how far the crescent sits behind the globe centre.
 *  - frame: the part of the picture that stays in view, in globe radii from the globe centre. It is symmetrical, so the globe sits in the middle of the stage.
 *    The sculpture is cropped cleanly at frame.bottom, above the cluster of stars at its foot, and fades into the background over the last `fade` radii (no star is ever cut mid-shape).
 */
export const CRADLE = {
  hollow: { x: 0.05, y: 1.45 },
  scale: 3.5,
  depth: -1.35,
  frame: { halfWidth: 2.25, top: 2.4, bottom: -2.4, fade: 0.55 },
} as const;

/** The 2.5D cutout (cropped from Kimi's storybook art): size in pixels, the crescent's hollow, and pixels per sculpture unit. */
export const CUTOUT_ART = { width: 541, height: 924, hollowX: 270, hollowY: 225, pxPerUnit: 500 } as const;

/** Size and position of the cutout in globe radii, with the hollow on the globe centre. y is up. Used by the flat plane in 3D and the SVG image in 2D. */
export function cutoutPlacement(): { left: number; top: number; width: number; height: number } {
  const k = CRADLE.scale / CUTOUT_ART.pxPerUnit;
  return { left: -CUTOUT_ART.hollowX * k, top: CUTOUT_ART.hollowY * k, width: CUTOUT_ART.width * k, height: CUTOUT_ART.height * k };
}

export type CentrepieceMode = "model" | "model-still" | "cutout" | "none";

/**
 * What the centrepiece shows. Every row of the PHASE-4C-SPEC section 4 table:
 *  - Flat view, no WebGL, 3D chunk failed or context lost (all mode "2d"), data saver, model slow (over 8 s) or failed: "cutout".
 *  - 3D and loaded: "model", or "model-still" under reduced motion (completely still: no sway, no fade, no twinkle).
 *  - 3D and still loading: "none" (the globe and pins show on their own, the sculpture fades in when it arrives).
 * A failed load counts as timed out.
 */
export function centrepieceMode(input: { mode: RenderMode; saveData: boolean; loaded: boolean; timedOut: boolean; reducedMotion: boolean }): CentrepieceMode {
  if (input.mode === "2d" || input.saveData || input.timedOut) return "cutout";
  if (!input.loaded) return "none";
  return input.reducedMotion ? "model-still" : "model";
}

export type Clock = { setTimeout(fn: () => void, ms: number): unknown; clearTimeout(id: unknown): void };
const REAL_CLOCK: Clock = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (id) => clearTimeout(id as number) };

export type CentrepieceGate = {
  mode(): CentrepieceMode;
  /** The model finished loading. Ignored once the cutout has taken over (a late load never swaps back mid-view). */
  loaded(): void;
  /** The model failed to load: the cutout takes over. */
  failed(): void;
  dispose(): void;
};

/** One view of Shared Sky: tracks load, the 8 second timer and the latch. Pure apart from the injected clock. */
export function createCentrepieceGate(opts: {
  mode: RenderMode;
  saveData: boolean;
  reducedMotion: boolean;
  onChange: (mode: CentrepieceMode) => void;
  timeoutMs?: number;
  clock?: Clock;
}): CentrepieceGate {
  const clock = opts.clock ?? REAL_CLOCK;
  let loaded = false;
  let timedOut = false;
  let done = false;
  let timer: unknown;
  const compute = () => centrepieceMode({ mode: opts.mode, saveData: opts.saveData, loaded, timedOut, reducedMotion: opts.reducedMotion });
  let shown = compute();
  const settle = () => {
    if (timer !== undefined) clock.clearTimeout(timer);
    timer = undefined;
  };
  const emit = () => {
    const next = compute();
    if (next === shown) return;
    shown = next;
    opts.onChange(next);
  };
  if (opts.mode === "3d" && !opts.saveData) {
    timer = clock.setTimeout(() => {
      timer = undefined;
      if (done || loaded) return;
      timedOut = true;
      emit();
    }, opts.timeoutMs ?? CENTREPIECE_TIMEOUT_MS);
  }
  return {
    mode: () => shown,
    loaded: () => {
      if (done || timedOut) return;
      loaded = true;
      settle();
      emit();
    },
    failed: () => {
      if (done || loaded) return;
      timedOut = true;
      settle();
      emit();
    },
    dispose: () => {
      done = true;
      settle();
    },
  };
}

/** True when the browser asks pages to save data. The model is then skipped and the small cutout is used. */
export function dataSaverOn(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true;
}
