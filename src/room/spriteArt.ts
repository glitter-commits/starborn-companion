import { CHIN_SHADOW, chinShadowAlpha, neckCoverLayer, wearFiles, wearLayout } from "./wearable";
import { PILOT_SIGNS, PJ_TINT, elementOfSignIndex, pjTileUrl, type PilotSign, type SpritePose } from "./pilot";

/**
 * Wearable Starlings in Canvas 2D (no three.js). One canvas per Moon, pose and Sun:
 *  - standing, busy, late: Sun outfit -> chin shadow (head alpha, blurred, clipped to the outfit alpha) -> Moon head
 *    (rotated about its neck point) -> front collar strip at (0, 0) on the outfit. A neck cover fills the see-through notch
 *    of an open collar under the chin, below the head and collar.
 *  - asleep: the plain PJ body takes the Sun sign's colour and its repeating motif tile, both masked strictly to the
 *    pyjama cloth and shaded by the fold luminance, then the chin shadow and the Moon sign's closed-eye head.
 * Results are cached, so switching back never redraws or flickers. Images load on first use only.
 */

export const LUM = [0.2126, 0.7152, 0.0722] as const;
const MAX_CACHE = 12;
const images = new Map<string, Promise<HTMLImageElement>>();
/** Fallback fold reference when a mask is empty. */
const LUM_REF_FALLBACK = 0.42;

function loadImage(url: string): Promise<HTMLImageElement> {
  let found = images.get(url);
  if (!found) {
    found = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Could not load " + url));
      img.src = url;
    });
    found.catch(() => images.delete(url));
    images.set(url, found);
  }
  return found;
}

function pixels(img: HTMLImageElement, w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; data: ImageData } {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No 2D canvas");
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, ctx, data: ctx.getImageData(0, 0, w, h) };
}

const rgb01 = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Median luminance of the masked cloth (a 256-bin histogram), the reference the fold shading is measured against. */
export function maskedMedianLum(p: Uint8ClampedArray, m: Uint8ClampedArray): number {
  const bins = new Uint32Array(256);
  let count = 0;
  for (let i = 0; i < p.length; i += 4) {
    if (m[i]! < 128) continue;
    bins[Math.round(LUM[0] * p[i]! + LUM[1] * p[i + 1]! + LUM[2] * p[i + 2]!)]! += 1;
    count += 1;
  }
  if (count === 0) return LUM_REF_FALLBACK;
  let seen = 0;
  for (let b = 0; b < 256; b += 1) {
    seen += bins[b]!;
    if (seen * 2 >= count) return Math.max(0.05, b / 255);
  }
  return LUM_REF_FALLBACK;
}

/**
 * Recolour the masked cloth in place. tile (optional) is the pyjama motif, repeated from the sprite's top-left corner.
 * Same maths as the approved previews: k = lum / lumRef (highlights eased by 0.8), target colour x k, blended by the mask.
 */
export function dressPixels(p: Uint8ClampedArray, m: Uint8ClampedArray, width: number, target: string, lumRef: number, tile?: { data: Uint8ClampedArray; size: number }, maskBoost = 1): void {
  const [tr, tg, tb] = rgb01(target);
  for (let i = 0, px = 0; i < p.length; i += 4, px += 1) {
    const w = Math.min(1, (m[i]! / 255) * maskBoost);
    if (w < 0.004) continue;
    const r = p[i]! / 255, g = p[i + 1]! / 255, b = p[i + 2]! / 255;
    let k = (LUM[0] * r + LUM[1] * g + LUM[2] * b) / lumRef;
    const shade = Math.min(1.25, Math.max(0.35, k));
    if (k > 1) k = 1 + (k - 1) * 0.8;
    let or = r + (Math.min(1, tr * k) - r) * w;
    let og = g + (Math.min(1, tg * k) - g) * w;
    let ob = b + (Math.min(1, tb * k) - b) * w;
    if (tile) {
      const x = px % width, y = (px - x) / width;
      const t = ((y % tile.size) * tile.size + (x % tile.size)) * 4;
      const a = (tile.data[t + 3]! / 255) * w;
      if (a > 0.004) {
        or += (Math.min(1, (tile.data[t]! / 255) * shade) - or) * a;
        og += (Math.min(1, (tile.data[t + 1]! / 255) * shade) - og) * a;
        ob += (Math.min(1, (tile.data[t + 2]! / 255) * shade) - ob) * a;
      }
    }
    p[i] = or * 255 + 0.5;
    p[i + 1] = og * 255 + 0.5;
    p[i + 2] = ob * 255 + 0.5;
  }
}

/* ---------- Wearable Starlings (layered composite) ---------- */

/** The PJ motif tile is drawn at this size on the small PJ body, so the motif reads at the same scale as before. */
export const PJ_TILE_PX = 44;
/** The URLs one wearable Starling needs, in fetch order (the PJ tile only when asleep). */
export function wearableUrls(moon: number, pose: SpritePose, sun: number): string[] {
  const f = wearFiles(PILOT_SIGNS[moon]!, pose, PILOT_SIGNS[sun]!);
  return [f.body, f.head, ...(f.collar ? [f.collar] : []), ...(f.mask ? [f.mask, pjTileUrl(PILOT_SIGNS[sun]!)] : [])];
}

const wearCache = new Map<string, Promise<HTMLCanvasElement>>();

function alphaOf(ctx: CanvasRenderingContext2D, w: number, h: number): Uint8ClampedArray {
  const d = ctx.getImageData(0, 0, w, h).data;
  const a = new Uint8ClampedArray(w * h);
  for (let i = 0; i < a.length; i += 1) a[i] = d[i * 4 + 3]!;
  return a;
}

function blank(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("No 2D canvas");
  return { canvas, ctx };
}

async function buildWear(moon: PilotSign, pose: SpritePose, sun: number): Promise<HTMLCanvasElement> {
  const sunName = PILOT_SIGNS[sun]!;
  const files = wearFiles(moon, pose, sunName);
  const lay = wearLayout(moon, pose, sunName);
  const asleep = pose === "asleep";
  const [bodyImg, headImg, collarImg, maskImg, tileImg] = await Promise.all([
    loadImage(files.body),
    loadImage(files.head),
    files.collar ? loadImage(files.collar) : Promise.resolve(null),
    files.mask ? loadImage(files.mask) : Promise.resolve(null),
    asleep ? loadImage(pjTileUrl(sunName)) : Promise.resolve(null),
  ]);
  const { w, h } = lay;
  // 1. Body: the Sun outfit as painted, or the PJ body dressed in the Sun's colour and motif.
  let body: CanvasImageSource = bodyImg;
  if (asleep && maskImg) {
    const bw = bodyImg.naturalWidth, bh = bodyImg.naturalHeight;
    const px = pixels(bodyImg, bw, bh);
    const mask = pixels(maskImg, bw, bh).data.data;
    let tile: { data: Uint8ClampedArray; size: number } | undefined;
    if (tileImg) tile = { data: pixels(tileImg, PJ_TILE_PX, PJ_TILE_PX).data.data, size: PJ_TILE_PX };
    dressPixels(px.data.data, mask, bw, PJ_TINT[elementOfSignIndex(sun)], maskedMedianLum(px.data.data, mask), tile, 1.2);
    px.ctx.putImageData(px.data, 0, 0);
    body = px.canvas;
  }
  const out = blank(w, h);
  out.ctx.drawImage(body, lay.body.x, lay.body.y, lay.body.w, lay.body.h);
  // The head, drawn on its own layer so its alpha can make the chin shadow.
  const head = blank(w, h);
  head.ctx.translate(lay.neck[0], lay.neck[1]);
  head.ctx.rotate((lay.rot * Math.PI) / 180);
  head.ctx.scale(lay.headScale, lay.headScale);
  head.ctx.drawImage(headImg, -lay.neckAnchor[0], -lay.neckAnchor[1], lay.headSize[0], lay.headSize[1]);
  // Neck cover: an open collar can leave a see-through notch between the chin and the collar's V. Fill it on the body, under
  // the shadow, head and collar, so the room wall never shows through as a bare patch. Tinted with a darker shade of the outfit beside the collar's V.
  if (collarImg) {
    const probe = blank(w, h);
    probe.ctx.drawImage(body, lay.body.x, lay.body.y, lay.body.w, lay.body.h);
    probe.ctx.drawImage(collarImg, lay.body.x, lay.body.y, lay.body.w, lay.body.h);
    const cover = neckCoverLayer(probe.ctx.getImageData(0, 0, w, h).data, alphaOf(head.ctx, w, h), w, h, lay.neck);
    if (cover) {
      const fill = blank(w, h);
      const fillData = fill.ctx.createImageData(w, h);
      fillData.data.set(cover);
      fill.ctx.putImageData(fillData, 0, 0);
      out.ctx.drawImage(fill.canvas, 0, 0);
    }
  }
  // 2. Chin shadow: head alpha, moved down, blurred, clipped to the body's alpha.
  const bodyAlpha = alphaOf(out.ctx, w, h);
  const shadowA = chinShadowAlpha(alphaOf(head.ctx, w, h), bodyAlpha, w, h);
  const [sr, sg, sb] = [1, 3, 5].map((i) => parseInt(CHIN_SHADOW.color.slice(i, i + 2), 16));
  const shadow = blank(w, h);
  const sd = shadow.ctx.createImageData(w, h);
  for (let i = 0; i < shadowA.length; i += 1) {
    sd.data[i * 4] = sr!;
    sd.data[i * 4 + 1] = sg!;
    sd.data[i * 4 + 2] = sb!;
    sd.data[i * 4 + 3] = shadowA[i]!;
  }
  shadow.ctx.putImageData(sd, 0, 0);
  out.ctx.drawImage(shadow.canvas, 0, 0);
  // 3. Head.  4. Front collar, at (0, 0) on the outfit, tucking the chin in.
  out.ctx.drawImage(head.canvas, 0, 0);
  if (collarImg) out.ctx.drawImage(collarImg, lay.body.x, lay.body.y, lay.body.w, lay.body.h);
  return out.canvas;
}

/**
 * A wearable Starling: the Moon head on the Sun outfit for a pose (or the Sun PJs when asleep). Cached per moon,
 * pose and sun. Rejects if any of its files fail to load.
 */
export function wearableSprite(moon: number, pose: SpritePose, sun: number): Promise<HTMLCanvasElement> {
  const key = moon + "_" + pose + "_" + sun;
  let found = wearCache.get(key);
  if (found) {
    wearCache.delete(key);
    wearCache.set(key, found);
    return found;
  }
  found = buildWear(PILOT_SIGNS[moon]!, pose, sun);
  found.catch(() => wearCache.delete(key));
  wearCache.set(key, found);
  while (wearCache.size > MAX_CACHE) wearCache.delete(wearCache.keys().next().value!);
  return found;
}

/** For tests and the PR checks: which wearable Starlings are cached. */
export const wearableKeys = (): string[] => [...wearCache.keys()];
