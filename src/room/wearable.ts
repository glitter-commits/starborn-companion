import wearableJson from "./art/wearable.json";
import { roomAnchors, type PilotSign, type SpriteBox, type SpritePose } from "./pilot";
import { ITEMS_BASE } from "./paintedItems";

/**
 * Wearable Starlings, as pure data and maths so tests can use it.
 *  - standing, busy, late: the Sun sign's painted outfit for that pose, a soft chin shadow (made from the head's alpha
 *    and clipped to the outfit's alpha), the Moon sign's head on the outfit's headAnchor, then the front collar strip
 *    drawn at (0, 0) on the outfit so the lapel and clasp tuck the chin in.
 *  - asleep: the plain PJ body (Sun colour and motif tile, live) with the Moon sign's closed-eye head.
 * The composite canvas is the union of the body and the rotated head, so nothing is cropped. Only the files for one
 * Starling's current pose are ever fetched.
 */

export type WearPose = Exclude<SpritePose, "asleep">;
export const WEAR_POSES: readonly WearPose[] = ["standing", "busy", "late"];
type Pt = readonly [number, number];
type OutfitPose = { size: number[]; headAnchor: number[]; footAnchor: number[]; nudge: number[] };
type HeadData = { size: number[]; neckAnchor: number[]; scale: number };

export const WEARABLE = wearableJson;
export const CHIN_SHADOW = {
  color: wearableJson.chinShadow.color,
  opacity: wearableJson.chinShadow.opacity,
  offset: [wearableJson.chinShadow.offset[0]!, wearableJson.chinShadow.offset[1]!] as Pt,
  blur: wearableJson.chinShadow.blur,
};

const pt = (a: number[]): Pt => [a[0]!, a[1]!];

export function headRotDeg(pose: SpritePose): number {
  return (wearableJson.headRotDeg as Record<SpritePose, number>)[pose];
}

export function outfitPose(sun: PilotSign, pose: WearPose): { size: Pt; headAnchor: Pt; footAnchor: Pt; nudge: Pt } {
  const o = (wearableJson.outfits as Record<string, Record<WearPose, OutfitPose>>)[sun]![pose];
  return { size: pt(o.size), headAnchor: pt(o.headAnchor), footAnchor: pt(o.footAnchor), nudge: pt(o.nudge) };
}

export function headData(moon: PilotSign): { size: Pt; neckAnchor: Pt; scale: number } {
  const h = (wearableJson.heads as Record<string, HeadData>)[moon]!;
  return { size: pt(h.size), neckAnchor: pt(h.neckAnchor), scale: h.scale };
}

/* ---------- File names ---------- */

export function wearOutfitUrl(sun: PilotSign, pose: WearPose, base: string = ITEMS_BASE): string {
  return base + "outfits/outfit-" + sun + "-" + pose + ".webp";
}
export function collarFrontUrl(sun: PilotSign, pose: WearPose, base: string = ITEMS_BASE): string {
  return base + "collars/collar-front-" + sun + (pose === "standing" ? "" : "-" + pose) + ".webp";
}
export function headUrl(moon: PilotSign, asleep: boolean, base: string = ITEMS_BASE): string {
  return base + "heads/head-" + moon + (asleep ? "-asleep" : "") + ".webp";
}
export const PJ_BODY_URL = ITEMS_BASE + "pj-body/body-asleep.webp";
export const PJ_MASK_URL = ITEMS_BASE + "pj-body/body-asleep-mask.webp";

export type WearFiles = { body: string; mask: string | null; head: string; collar: string | null };
/** The files one wearable Starling pose needs. asleep has no collar and uses the PJ body and its cloth mask. */
export function wearFiles(moon: PilotSign, pose: SpritePose, sun: PilotSign): WearFiles {
  if (pose === "asleep") return { body: PJ_BODY_URL, mask: PJ_MASK_URL, head: headUrl(moon, true), collar: null };
  return { body: wearOutfitUrl(sun, pose), mask: null, head: headUrl(moon, false), collar: collarFrontUrl(sun, pose) };
}

/* ---------- Layout ---------- */

export type WearLayout = {
  /** Composite canvas size. */
  w: number;
  h: number;
  /** Where the body's (0, 0) lands on the composite. */
  body: { x: number; y: number; w: number; h: number };
  /** Head neck point on the composite, the head's neckAnchor (drawn about it, rotated by rot degrees), and its size. */
  neck: Pt;
  neckAnchor: Pt;
  headSize: Pt;
  headScale: number;
  rot: number;
  /** Boot baseline on the composite. */
  foot: Pt;
};

function rotatedBox(size: Pt, anchor: Pt, scale: number, deg: number, at: Pt): [number, number, number, number] {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const xs: number[] = [], ys: number[] = [];
  for (const [px, py] of [[0, 0], [size[0], 0], [0, size[1]], [size[0], size[1]]] as const) {
    const dx = (px - anchor[0]) * scale, dy = (py - anchor[1]) * scale;
    xs.push(at[0] + dx * c - dy * s);
    ys.push(at[1] + dx * s + dy * c);
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Composite layout in body pixels for one Moon head on one Sun outfit (or the PJ body) in one pose. */
export function wearLayout(moon: PilotSign, pose: SpritePose, sun: PilotSign): WearLayout {
  const asleep = pose === "asleep";
  const b = asleep ? wearableJson.asleepBody : null;
  const o = asleep ? null : outfitPose(sun, pose);
  const size: Pt = b ? pt(b.size) : o!.size;
  const anchor: Pt = b ? pt(b.headAnchor) : [o!.headAnchor[0] + o!.nudge[0], o!.headAnchor[1] + o!.nudge[1]];
  const footB: Pt = b ? pt(b.footAnchor) : o!.footAnchor;
  const head = headData(moon);
  const rot = headRotDeg(pose);
  const [x0, y0, x1, y1] = rotatedBox(head.size, head.neckAnchor, head.scale, rot, anchor);
  const left = Math.floor(Math.min(0, x0)), top = Math.floor(Math.min(0, y0));
  const right = Math.ceil(Math.max(size[0], x1)), bottom = Math.ceil(Math.max(size[1], y1));
  const ox = -left, oy = -top;
  return {
    w: right - left,
    h: bottom - top,
    body: { x: ox, y: oy, w: size[0], h: size[1] },
    neck: [anchor[0] + ox, anchor[1] + oy],
    neckAnchor: head.neckAnchor,
    headSize: head.size,
    headScale: head.scale,
    rot,
    foot: [footB[0] + ox, footB[1] + oy],
  };
}

/**
 * Room-pixel box for a wearable composite. Every pose uses the same scale for one Starling (the standing composite's
 * height fills the room's companion height), so the head is the same size whether standing, busy, late or asleep.
 * The boot baseline sits 4 room px under the room's foot point, like the full-body sprites.
 */
export function wearBox(moon: PilotSign, pose: SpritePose, sun: PilotSign, room: PilotSign): SpriteBox & { k: number } {
  const a = roomAnchors(room);
  const ref = wearLayout(moon, "standing", sun);
  const lay = pose === "standing" ? ref : wearLayout(moon, pose, sun);
  const k = a.height / (ref.foot[1] + (ref.h - ref.foot[1]) * 0);
  return { x: a.foot.x - lay.foot[0] * k, y: a.foot.y + 4 - lay.foot[1] * k, w: lay.w * k, h: lay.h * k, k };
}

/** Body pixel to room pixel for a composite placed at box. */
export function wearPoint(moon: PilotSign, pose: SpritePose, sun: PilotSign, room: PilotSign, p: Pt): Pt {
  const box = wearBox(moon, pose, sun, room);
  const lay = wearLayout(moon, pose, sun);
  return [box.x + (p[0] + lay.body.x) * box.k, box.y + (p[1] + lay.body.y) * box.k];
}

/** The lowered hand of every standing outfit (they share one 265x281 canvas), in outfit pixels. */
export const STANDING_HAND: Pt = pt(wearableJson.standingHand);
type CharmAnchorSpec = { from: string; point?: number[]; offset?: number[] };
/**
 * Where the Rising charm floats, per pose, in body pixels. standing keeps the raised palm of the standing outfits.
 * busy floats beside the right shoulder (above the notebook). late holds the lantern in the right hand, so the charm
 * floats by the opposite (left) shoulder, clear of the lantern and of wide heads' ears and fins. asleep floats beside
 * the right side of the sleeping head. busy, late and asleep are offsets from the body's headAnchor, so they follow
 * each outfit's own canvas.
 */
export function charmAnchor(sun: PilotSign, pose: SpritePose): Pt {
  const spec = (wearableJson.charmAnchors as Record<SpritePose, CharmAnchorSpec>)[pose];
  if (spec.from === "outfit" && spec.point) return pt(spec.point);
  const head: Pt = pose === "asleep" ? pt(wearableJson.asleepBody.headAnchor) : outfitPose(sun, pose).headAnchor;
  const off = spec.offset ?? [0, 0];
  return [head[0] + off[0]!, head[1] + off[1]!];
}

/** Which side of the body's centre line the charm floats on: -1 left, 1 right. */
export function charmSide(sun: PilotSign, pose: SpritePose): -1 | 1 {
  const lay = wearLayout(sun, pose, sun);
  const a = charmAnchor(sun, pose);
  return a[0] + lay.body.x < lay.foot[0] ? -1 : 1;
}

/* ---------- Chin shadow (pure pixel maths) ---------- */

function blur1d(src: Float32Array, w: number, h: number, sigma: number, horizontal: boolean): Float32Array {
  const out = new Float32Array(src.length);
  const r = Math.max(1, Math.ceil(sigma * 3));
  const kern = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let i = -r; i <= r; i += 1) { kern[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); sum += kern[i + r]!; }
  for (let i = 0; i < kern.length; i += 1) kern[i]! /= sum;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let acc = 0;
      for (let i = -r; i <= r; i += 1) {
        const xx = horizontal ? x + i : x, yy = horizontal ? y : y + i;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        acc += src[yy * w + xx]! * kern[i + r]!;
      }
      out[y * w + x] = acc;
    }
  }
  return out;
}

/**
 * The chin shadow's alpha (0 to 255) on a w x h composite: the head's alpha moved by the offset, Gaussian blurred,
 * scaled by the opacity, then multiplied by the body's alpha, so the shadow never lands outside the outfit.
 * headAlpha and bodyAlpha are one byte per pixel (the A channel already pulled out).
 */
export function chinShadowAlpha(headAlpha: Uint8ClampedArray | Uint8Array, bodyAlpha: Uint8ClampedArray | Uint8Array, w: number, h: number, spec: { offset: Pt; blur: number; opacity: number } = CHIN_SHADOW): Uint8ClampedArray {
  const moved = new Float32Array(w * h);
  const [dx, dy] = spec.offset;
  for (let y = 0; y < h; y += 1) {
    const sy = y - dy;
    if (sy < 0 || sy >= h) continue;
    for (let x = 0; x < w; x += 1) {
      const sx = x - dx;
      if (sx < 0 || sx >= w) continue;
      moved[y * w + x] = headAlpha[sy * w + sx]! / 255;
    }
  }
  const blurred = spec.blur > 0 ? blur1d(blur1d(moved, w, h, spec.blur, true), w, h, spec.blur, false) : moved;
  const out = new Uint8ClampedArray(w * h);
  for (let i = 0; i < out.length; i += 1) out[i] = Math.round(blurred[i]! * spec.opacity * bodyAlpha[i]!);
  return out;
}

/* ---------- Neck cover (pure pixel maths) ---------- */

/**
 * Where the neck cover looks, around the head's neck point, in composite pixels. The collar tips are searched for within
 * halfWidth columns of the neck point and from up px above it to down px below it. reach is how far above (for the head)
 * and below (for the cloth) a gap pixel may look. solid is the alpha that counts as drawn. shade darkens the fill.
 */
export const NECK_COVER = { halfWidth: 34, up: 14, down: 40, reach: 18, solid: 200, shade: 0.5 } as const;

/**
 * An open collar (Virgo, Libra, Scorpio, Capricorn, Aquarius and Pisces, depending on the pose and the head) can leave a
 * see-through notch between the chin and the V of the collar, which showed the room wall as a bare beige patch at the front
 * of the neck. This returns a w x h RGBA layer that fills only that notch, to be drawn on the body under the head and collar,
 * or null when there is nothing to fill. body is the RGBA of the body with its collar already drawn and headAlpha is the head's
 * alpha (one byte per pixel) on the same composite. The notch is the see-through pixels between the two collar tips that have the
 * head above them and cloth below them. Each column is one flat colour running from the left tip to the right tip, darkened like
 * the inside of a collar, so it reads as a shaded neck and never as a streak. Pure, so tests can use it.
 */
export function neckCoverLayer(body: Uint8ClampedArray, headAlpha: Uint8ClampedArray | Uint8Array, w: number, h: number, neck: Pt, spec: { halfWidth: number; up: number; down: number; reach: number; solid: number; shade: number } = NECK_COVER): Uint8ClampedArray | null {
  const cx = Math.round(neck[0]), cy = Math.round(neck[1]);
  const x0 = Math.max(0, cx - spec.halfWidth), x1 = Math.min(w - 1, cx + spec.halfWidth);
  const y0 = Math.max(0, cy - spec.up), y1 = Math.min(h - 1, cy + spec.down);
  const cloth = (x: number, y: number): boolean => body[(y * w + x) * 4 + 3]! >= spec.solid;
  // The topmost cloth pixel on each side of the neck point is that side's collar tip.
  const tip = (from: number, to: number): [number, number] | null => {
    let best: [number, number] | null = null;
    for (let x = from; x <= to; x += 1) for (let y = y0; y <= y1; y += 1) if (cloth(x, y)) { if (!best || y < best[1]) best = [x, y]; break; }
    return best;
  };
  const left = tip(x0, cx - 1), right = tip(cx, x1);
  if (!left || !right || right[0] <= left[0]) return null;
  const lc = (left[1] * w + left[0]) * 4, rc = (right[1] * w + right[0]) * 4;
  const out = new Uint8ClampedArray(w * h * 4);
  let filled = 0;
  for (let x = left[0]; x <= right[0]; x += 1) {
    const t = (x - left[0]) / (right[0] - left[0]);
    for (let y = y0; y <= y1; y += 1) {
      if (cloth(x, y)) continue;
      let head = false, below = false;
      for (let k = 1; k <= spec.reach && !head; k += 1) if (y - k >= 0 && headAlpha[(y - k) * w + x]! >= 128) head = true;
      for (let k = 1; k <= spec.reach && !below; k += 1) if (y + k < h && cloth(x, y + k)) below = true;
      if (!head || !below) continue;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1) out[o + c] = Math.round((body[lc + c]! * (1 - t) + body[rc + c]! * t) * spec.shade);
      out[o + 3] = 255;
      filled += 1;
    }
  }
  return filled > 0 ? out : null;
}
