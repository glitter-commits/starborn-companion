/**
 * Zodiac Starling Robe, from the Shop & Economy Bible v2. Bought at Tidepool Trade with any island coin in the collection.
 * The Starling who bought it wears its robe in the colours of one owned island coin: the lower half of the painted
 * sprite (the robe) takes that island's tint. The pick (or "off") is kept on the device under ROBE_KEY, per Starling.
 */
import type { KeyValueStore } from "../storage";
import { loadBazaar, type BazaarSave } from "./bazaarStore";

export const ROBE_ID = "pearl-zodiac-robe";
export const ROBE_KEY = "starborn.robe.v1";

/** One robe theme per island coin, in zodiac order. Colours follow each coin's art. */
export const ROBE_THEMES: readonly { sign: string; island: string; colour: string; line: string }[] = [
  { sign: "aries", island: "Mount Basquiat", colour: "#e8552b", line: "Lava-orange silk with ember stitching." },
  { sign: "taurus", island: "Prosperity Gardens", colour: "#6fae4f", line: "Garden green, embroidered with ladybugs." },
  { sign: "gemini", island: "Jojo's Bazaar", colour: "#f2b84b", line: "Lantern amber with two-village trim." },
  { sign: "cancer", island: "Cherry Cove", colour: "#d9577f", line: "Cherry blossom pink under a crescent hem." },
  { sign: "leo", island: "Castle Freyjania", colour: "#f5c542", line: "Royal gold that catches the light indoors." },
  { sign: "virgo", island: "Karri Tall Timbers", colour: "#8a9a5b", line: "Karri leaf green with acorn buttons." },
  { sign: "libra", island: "Diemond Valley", colour: "#e7a9c9", line: "Rose-quartz shimmer that shifts as you turn." },
  { sign: "scorpio", island: "Blackwood Abyss", colour: "#8e5bc9", line: "Deep amethyst, best worn after midnight." },
  { sign: "sagittarius", island: "Sienna's Comet", colour: "#5b8fe8", line: "Comet blue with a streak of starlight." },
  { sign: "capricorn", island: "Waratah Summit", colour: "#c8243b", line: "Waratah scarlet with snowy cuffs." },
  { sign: "aquarius", island: "Nova Atoll", colour: "#2fd3c8", line: "Neon tide teal from the glass city." },
  { sign: "pisces", island: "Silverfin Lagoon", colour: "#bfe3f0", line: "Opal and pearl, soft as the lagoon." },
];

/** Whether this Starling has bought the robe. */
export function ownsRobe(save: BazaarSave, companionId: string): boolean {
  return save.purchases.some((purchase) => purchase.companionId === companionId && purchase.productId === ROBE_ID);
}

/** The robe themes this Starling can wear: one per owned island coin, or none without the robe. */
export function robeThemes(save: BazaarSave, companionId: string): typeof ROBE_THEMES[number][] {
  if (!ownsRobe(save, companionId)) return [];
  const have = new Set(save.purchases.map((purchase) => purchase.productId));
  return ROBE_THEMES.filter((theme) => have.has("token-" + theme.sign));
}

function readChoices(store: KeyValueStore | null | undefined): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(store?.getItem(ROBE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, string> : {};
  } catch { return {}; }
}

/** The robe theme being worn: the one picked if it is still owned, otherwise the first owned. "off" wears none. */
export function wornRobe(store: KeyValueStore | null | undefined, companionId: string): typeof ROBE_THEMES[number] | null {
  const save = loadBazaar(store ?? null);
  if (!save) return null;
  const themes = robeThemes(save, companionId);
  const choice = readChoices(store)[companionId];
  if (choice === "off") return null;
  return themes.find((theme) => theme.sign === choice) ?? themes[0] ?? null;
}

export function chooseRobe(store: KeyValueStore | null | undefined, companionId: string, choice: string): void {
  try { store?.setItem(ROBE_KEY, JSON.stringify({ ...readChoices(store), [companionId]: choice })); } catch { /* storage blocked: the pick just won't stick */ }
}

/** Robe share of the sprite: everything below this fraction of its height takes the tint. */
export const ROBE_TOP = 0.5;

/** Tints the robe (lower half) of a drawn sprite. source-atop keeps the tint on painted pixels only, never the background. */
export function tintRobe(ctx: Pick<CanvasRenderingContext2D, "save" | "restore" | "fillRect" | "globalCompositeOperation" | "globalAlpha" | "fillStyle">, width: number, height: number, colour: string): void {
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = colour;
  const top = Math.round(height * ROBE_TOP);
  ctx.fillRect(0, top, width, height - top);
  ctx.restore();
}

type SpriteCanvas = { width: number; height: number; getContext(kind: "2d"): CanvasRenderingContext2D | null };

/**
 * The walks' copy of a painted sprite, wearing the robe. The sprite cache shares one canvas between the room and every
 * walk, so this never tints the cached canvas: it draws a fresh copy and tints that. No colour, or no 2D context: the
 * original comes back unchanged.
 */
export function robedSprite<C extends SpriteCanvas>(art: C, colour: string | null | undefined, make: () => C = () => document.createElement("canvas") as unknown as C): C {
  if (!colour) return art;
  const copy = make();
  copy.width = art.width;
  copy.height = art.height;
  const ctx = copy.getContext("2d");
  if (!ctx) return art;
  ctx.drawImage(art as unknown as CanvasImageSource, 0, 0);
  tintRobe(ctx, art.width, art.height, colour);
  return copy;
}
