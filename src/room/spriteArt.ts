import { PILOT_SIGNS, PJ_TINT, ROBE_LUM_REF, ROBE_TINT, elementOfSignIndex, pjTileUrl, spriteFiles, type PilotSign, type SpritePose } from "./pilot";

/**
 * Live Sun-sign dressing of the full-body sprites (Canvas 2D, no three.js).
 *  - standing, busy, late: the robe inside {pose}/{moon}-mask.webp takes the Sun element's colour. Each masked pixel's
 *    luminance against the base robe scales the target colour, so folds, shadows and highlights survive.
 *  - asleep: the plain pyjamas take the SUN sign's colour (Option A) and its repeating motif tile, both masked strictly
 *    to the pyjama cloth, and the motif is shaded by the same fold luminance so it sits in the fabric.
 * Results are cached per "<moon>_<pose>_<sun>", so switching back never redraws or flickers. Images load on first use only.
 */

export const LUM = [0.2126, 0.7152, 0.0722] as const;
const MAX_CACHE = 12;
const images = new Map<string, Promise<HTMLImageElement>>();
const dressed = new Map<string, Promise<HTMLCanvasElement>>();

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
  if (count === 0) return ROBE_LUM_REF;
  let seen = 0;
  for (let b = 0; b < 256; b += 1) {
    seen += bins[b]!;
    if (seen * 2 >= count) return Math.max(0.05, b / 255);
  }
  return ROBE_LUM_REF;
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

/** The URLs one dressed sprite needs: the Moon's pose and mask, plus the Sun's pyjama tile only when asleep. */
export function dressedUrls(moon: number, pose: SpritePose, sun: number): string[] {
  const files = spriteFiles(pose, PILOT_SIGNS[moon]!);
  const tinted = pose === "asleep" || ROBE_TINT[elementOfSignIndex(sun)] !== null;
  return [files.sprite, ...(tinted ? [files.mask] : []), ...(pose === "asleep" ? [pjTileUrl(PILOT_SIGNS[sun]!)] : [])];
}

async function build(moon: PilotSign, pose: SpritePose, sun: number): Promise<HTMLCanvasElement> {
  const files = spriteFiles(pose, moon);
  const element = elementOfSignIndex(sun);
  const asleep = pose === "asleep";
  const robe = ROBE_TINT[element];
  if (!asleep && robe === null) {
    // Earth Sun: the painted forest-sage robe is already right. No mask is fetched.
    const img = await loadImage(files.sprite);
    return pixels(img, img.naturalWidth, img.naturalHeight).canvas;
  }
  const [img, maskImg, tileImg] = await Promise.all([
    loadImage(files.sprite),
    loadImage(files.mask),
    asleep ? loadImage(pjTileUrl(PILOT_SIGNS[sun]!)) : Promise.resolve(null),
  ]);
  const w = img.naturalWidth, h = img.naturalHeight;
  const sprite = pixels(img, w, h);
  const mask = pixels(maskImg, w, h).data.data;
  const p = sprite.data.data;
  if (asleep) {
    const tile = tileImg ? pixels(tileImg, tileImg.naturalWidth, tileImg.naturalWidth).data.data : undefined;
    dressPixels(p, mask, w, PJ_TINT[element], maskedMedianLum(p, mask), tile && tileImg ? { data: tile, size: tileImg.naturalWidth } : undefined, 1.35);
  } else {
    dressPixels(p, mask, w, robe!, ROBE_LUM_REF);
  }
  sprite.ctx.putImageData(sprite.data, 0, 0);
  return sprite.canvas;
}

/** The Moon sign's sprite for a pose, dressed for the Sun sign. Cached per moon, pose and sun. */
export function dressedSprite(moon: number, pose: SpritePose, sun: number): Promise<HTMLCanvasElement> {
  const key = moon + "_" + pose + "_" + sun;
  let found = dressed.get(key);
  if (found) {
    dressed.delete(key);
    dressed.set(key, found);
    return found;
  }
  found = build(PILOT_SIGNS[moon]!, pose, sun);
  found.catch(() => dressed.delete(key));
  dressed.set(key, found);
  while (dressed.size > MAX_CACHE) dressed.delete(dressed.keys().next().value!);
  return found;
}

/** For tests and the PR checks: which dressed sprites are cached. */
export const dressedKeys = (): string[] => [...dressed.keys()];
