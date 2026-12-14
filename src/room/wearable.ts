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
 * Where the neck cover looks, around the head's neck point, in composite pixels. The collar is searched within halfWidth
 * columns of the neck point, from up px above it to down px below it. reach is how far above a gap pixel may look for the head.
 * solid is the alpha that counts as drawn. feather is how many rows the top of the cover fades in over. shade is how much of the
 * local collar colour the cover keeps (about 0.7, a darker shade of the fabric beside the V). inset is how far inside the collar
 * edges the fabric is sampled, and sample is how many pixels deep that sample band is.
 */
export const NECK_COVER = { halfWidth: 56, up: 14, down: 40, reach: 18, solid: 200, feather: 3, shade: 0.7, inset: 2, sample: 4 } as const;
export type NeckCoverSpec = { halfWidth: number; up: number; down: number; reach: number; solid: number; feather: number; shade: number; inset: number; sample: number };

const lumOf = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const median = (v: number[]): number => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };

/** One row of the collar opening: the inner edge of the left collar, the inner edge of the right collar, and whether the right edge was mirrored. */
type Opening = { y: number; li: number; ri: number; mirrored: boolean };

/**
 * Finds the collar's V row by row. The opening is the see-through gap between the left collar and the right collar. A row with only
 * a left collar (or only a right collar) has its missing edge mirrored around the neck centre, so the V stays symmetric; the head or
 * beard drawn above then covers whatever reaches past the real opening. Rows where the cloth runs across the neck, or where the
 * gap is not next to the neck centre, are not part of the V.
 */
function collarOpenings(body: Uint8ClampedArray, w: number, cx: number, x0: number, x1: number, y0: number, y1: number, solid: number): Opening[] {
  const cloth = (x: number, y: number): boolean => body[(y * w + x) * 4 + 3]! >= solid;
  const out: Opening[] = [];
  // The centre of the neck: the neck point, unless it sits on cloth while the row has an opening, in which case the middle of
  // the opening nearest the neck point. Used to mirror a missing edge.
  for (let y = y0; y <= y1; y += 1) {
    const runs: [number, number][] = [];
    let start = -1;
    for (let x = x0; x <= x1 + 1; x += 1) {
      const on = x <= x1 && cloth(x, y);
      if (on && start < 0) start = x;
      if (!on && start >= 0) { runs.push([start, x - 1]); start = -1; }
    }
    if (!runs.length) continue;
    // Gaps between runs.
    const gaps: [number, number][] = [];
    for (let i = 0; i + 1 < runs.length; i += 1) if (runs[i + 1]![0] - runs[i]![1] >= 3) gaps.push([runs[i]![1], runs[i + 1]![0]]);
    if (gaps.length) {
      let best = gaps[0]!;
      const dist = (g: [number, number]) => (cx < g[0] ? g[0] - cx : cx > g[1] ? cx - g[1] : 0);
      for (const g of gaps) if (dist(g) < dist(best)) best = g;
      if (dist(best) > 0 && Math.min(Math.abs(best[0] - cx), Math.abs(best[1] - cx)) > 24) continue;
      out.push({ y, li: best[0], ri: best[1], mirrored: false });
      continue;
    }
    if (runs.length > 1) continue;
    const [a, b] = runs[0]!;
    // One run. A closed collar runs across the neck and on past it to both sides of the body.
    const spansLeft = a < cx - 8, spansRight = b > cx + 8;
    if (a <= cx && cx <= b && spansLeft && spansRight) continue;
    // Open on the right: the cloth ends at or left of the neck area and nothing is drawn to its right.
    if (b < x1 - 2 && b <= cx + 20 && a < cx) {
      const centre = neckCentre(out, cx);
      const ri = Math.round(2 * centre - b);
      if (ri - b >= 2 && ri <= x1 + spec0) out.push({ y, li: b, ri, mirrored: true });
      continue;
    }
    // Open on the left: the cloth starts at or right of the neck area and nothing is drawn to its left.
    if (a > x0 + 2 && a >= cx - 20 && b > cx) {
      const centre = neckCentre(out, cx);
      const li = Math.round(2 * centre - a);
      if (a - li >= 2) out.push({ y, li, ri: a, mirrored: true });
    }
  }
  return out;
}
const spec0 = 34;

/** The neck centre for mirroring: the median middle of the openings seen so far on rows that had both collars, else the neck point. */
function neckCentre(seen: Opening[], cx: number): number {
  const mids = seen.filter((o) => !o.mirrored).map((o) => (o.li + o.ri) / 2);
  return mids.length ? median(mids) : cx;
}

/**
 * An open collar (Virgo, Libra, Scorpio, Capricorn, Aquarius and Pisces, depending on the pose and the head) can leave a
 * see-through notch between the chin and the V of the collar, which showed the room wall as a bare beige patch at the front
 * of the neck. This returns a w x h RGBA layer that fills only that notch, to be drawn on the body under the head and collar,
 * or null when there is nothing to fill. body is the RGBA of the body with its collar already drawn and headAlpha is the head's
 * alpha (one byte per pixel) on the same composite.
 * The notch is clipped to the collar's V: on each row the cover runs from the inner edge of the left collar to the inner edge of
 * the right collar, so it never ends in a straight vertical edge. Where a row has no collar on one side, that edge is the other
 * edge mirrored around the neck centre, and the head or beard drawn above covers it. A pixel is filled when it is see-through,
 * lies between those edges, and has the head above it. The top of the cover fades in over feather rows.
 * The tint is taken from the outfit right beside the V, a few px inside the collar edges: shade (about 0.7) times the median
 * colour of those pixels, never brighter than that median. Pure, so tests can use it.
 */
export function neckCoverLayer(body: Uint8ClampedArray, headAlpha: Uint8ClampedArray | Uint8Array, w: number, h: number, neck: Pt, spec: NeckCoverSpec = NECK_COVER): Uint8ClampedArray | null {
  const cx = Math.round(neck[0]), cy = Math.round(neck[1]);
  const x0 = Math.max(0, cx - spec.halfWidth), x1 = Math.min(w - 1, cx + spec.halfWidth);
  const y0 = Math.max(0, cy - spec.up), y1 = Math.min(h - 1, cy + spec.down);
  const cloth = (x: number, y: number): boolean => body[(y * w + x) * 4 + 3]! >= spec.solid;
  const openings = collarOpenings(body, w, cx, x0, x1, y0, y1, spec.solid);
  if (!openings.length) return null;
  const filledAt = new Uint8Array(w * h);
  let filled = 0;
  for (const { y, li, ri } of openings) {
    for (let x = Math.max(0, li + 1); x < Math.min(w, ri); x += 1) {
      if (cloth(x, y)) continue;
      let head = false;
      for (let k = 1; k <= spec.reach && !head; k += 1) if (y - k >= 0 && headAlpha[(y - k) * w + x]! >= 128) head = true;
      if (!head) continue;
      filledAt[y * w + x] = 1;
      filled += 1;
    }
    // Where the mirrored edge stops short of the head or beard beside the opening, carry the cover on to it, across a short
    // stretch of see-through pixels only, so no bare strip is left between the cover and the head.
    const row = openings.find((o) => o.y === y)!;
    if (row.mirrored) {
      for (const dir of [1, -1]) {
        let edge = -1;
        if (dir === 1) { for (let x = Math.min(w - 1, row.ri - 1); x > row.li; x -= 1) if (filledAt[y * w + x]) { edge = x; break; } }
        else { for (let x = Math.max(0, row.li + 1); x < row.ri; x += 1) if (filledAt[y * w + x]) { edge = x; break; } }
        if (edge < 0) continue;
        const gap: number[] = [];
        let x = edge + dir, met = false;
        while (x >= 0 && x < w && gap.length < 12) {
          if (headAlpha[y * w + x]! >= 128 || cloth(x, y)) { met = true; break; }
          gap.push(x);
          x += dir;
        }
        if (met && gap.length) for (const gx of gap) { if (!filledAt[y * w + gx]) { filledAt[y * w + gx] = 1; filled += 1; } }
      }
    }
  }
  if (!filled) return null;
  // Local tint: fabric a few px inside the collar edges, on the rows of the V.
  const samples: number[][] = [[], [], []];
  for (const { y, li, ri, mirrored } of openings) {
    for (let k = spec.inset; k < spec.inset + spec.sample; k += 1) {
      const lx = li - k;
      if (lx >= 0 && cloth(lx, y)) for (let c = 0; c < 3; c += 1) samples[c]!.push(body[(y * w + lx) * 4 + c]!);
      const rx = ri + k;
      if (!mirrored && rx < w && cloth(rx, y)) for (let c = 0; c < 3; c += 1) samples[c]!.push(body[(y * w + rx) * 4 + c]!);
    }
  }
  if (!samples[0]!.length) return null;
  const local = [0, 1, 2].map((c) => median(samples[c]!)) as [number, number, number];
  const colour = local.map((v) => v * Math.min(1, spec.shade)) as [number, number, number];
  // Never brighter than the surrounding fabric.
  const ll = lumOf(local[0], local[1], local[2]), cl = lumOf(colour[0], colour[1], colour[2]);
  if (cl > ll && cl > 0) for (let c = 0; c < 3; c += 1) colour[c] = colour[c]! * (ll / cl);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!filledAt[y * w + x]) continue;
      // Feather: count how many filled rows sit directly above this pixel, up to feather rows.
      let above = 0;
      while (above < spec.feather && y - above - 1 >= 0 && filledAt[(y - above - 1) * w + x]) above += 1;
const alpha = Math.round(255 * Math.min(1, (above + 1) / (spec.feather + 1)));
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1) out[o + c] = Math.round(colour[c]!);
      out[o + 3] = alpha;
    }
  }
  return out;
}
