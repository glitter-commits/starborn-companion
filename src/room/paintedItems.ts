import itemsJson from "./art/items.json";
import spritesJson from "./art/sprites.json";
import { ART_BASE, spriteBox, type PilotSign, type SpriteBox, type SpritePose } from "./pilot";
import { charmKey, type CharmRef } from "./bigThreeAvatar";

/**
 * Kojima's painted storybook items (13 Dec 2026), as pure data and maths so tests can use it.
 *  - 36 Rising charms: a 256px painted sprite for the room and a 96px icon for the Colours picker, one per charmKey().
 *    Each sprite is placed so its alpha-weighted balance point sits on the room's charm point.
 *  - Held items: notebook, mug, lantern and star-phone. The busy full-body sprites already paint the notebook in
 *    their hands, so only the new three are drawn as a separate layer, in the lowered hand of the standing sprite.
 *  - 12 painted Sun-sign standing outfits with their wave 1 anchors. The live room draws PR #28's full-body sprites
 *    (head and hooded robe painted together), so the outfits show in the wardrobe preview, not on the room sprite.
 * Nothing here is fetched until a room or picker asks for that one file.
 */

export const ITEMS_BASE = ART_BASE + "items/";
export const CHARM_SPRITE_PX = itemsJson.charmSpriteSize;
export const CHARM_ICON_PX = itemsJson.charmIconSize;

export function charmSpriteUrl(ref: CharmRef, base: string = ITEMS_BASE): string {
  return base + "charms/charm-" + charmKey(ref) + ".webp";
}

export function charmIconUrl(ref: CharmRef, base: string = ITEMS_BASE): string {
  return base + "charms/icons/charm-" + charmKey(ref) + ".webp";
}

/** Alpha-weighted centre of a charm sprite, in 256px sprite pixels. Falls back to the canvas centre. */
export function charmBalance(ref: CharmRef): readonly [number, number] {
  const point = (itemsJson.charms as Record<string, number[]>)[charmKey(ref)];
  return point && point.length === 2 ? [point[0]!, point[1]!] : [CHARM_SPRITE_PX / 2, CHARM_SPRITE_PX / 2];
}

/**
 * Room-pixel box for a painted charm of the given size, so its balance point lands on (x, y).
 * The charm used to be a square box with its centre at the same point, so the charm keeps floating at the raised palm.
 */
export function charmBoxAt(ref: CharmRef, x: number, y: number, sizePx: number): SpriteBox {
  const [bx, by] = charmBalance(ref);
  const k = sizePx / CHARM_SPRITE_PX;
  return { x: x - bx * k, y: y - by * k, w: sizePx, h: sizePx };
}

/* ---------- Held items ---------- */

export type HeldKey = "notebook" | "mug" | "lantern" | "star-phone";
export const HELD_KEYS: readonly HeldKey[] = ["notebook", "mug", "lantern", "star-phone"];
/** Held items drawn as their own layer. The notebook is already painted into every busy sprite. */
export const LAYERED_HELD: readonly HeldKey[] = ["mug", "lantern", "star-phone"];
export const HELD_PX = 384;

export function heldUrl(key: HeldKey, base: string = ITEMS_BASE): string {
  return base + "held/held-" + key + ".webp";
}

/** Whether a held item gets its own painted layer in this pose. Only the standing pose has a free hand for it. */
export function heldLayer(key: HeldKey | null, pose: SpritePose): key is "mug" | "lantern" | "star-phone" {
  return key !== null && pose === "standing" && (LAYERED_HELD as readonly string[]).includes(key);
}

/** Held item size, as a share of the companion's height in the room. */
export const HELD_SHARE = 0.26;

/** The lowered hand of a standing sprite, in sprite pixels. */
export function standingHand(moon: PilotSign): readonly [number, number] {
  const point = (itemsJson.standingHands as Record<string, number[]>)[moon]!;
  return [point[0]!, point[1]!];
}

/** Room-pixel box for a held item: its grip point (the sprite centre) on the standing sprite's lowered hand. */
export function heldBox(key: HeldKey, moon: PilotSign, room: PilotSign): SpriteBox {
  const box = spriteBox("standing", moon, room);
  const [hx, hy] = standingHand(moon);
  // spriteBox scales the whole sprite to the room's companion height, so sprite px -> room px is box.h / sprite height.
  const k = box.h / standingSize(moon)[1]!;
  const size = box.h * HELD_SHARE;
  const grip = (itemsJson.held as Record<string, { handAnchor: number[] }>)[key]?.handAnchor ?? [HELD_PX / 2, HELD_PX / 2];
  const g = size / HELD_PX;
  return { x: box.x + hx * k - grip[0]! * g, y: box.y + hy * k - grip[1]! * g, w: size, h: size };
}

function standingSize(moon: PilotSign): number[] {
  return (spritesJson.poses.standing as Record<string, { size: number[] }>)[moon]!.size;
}

/* ---------- Painted Sun-sign outfits (wardrobe preview) ---------- */

export type OutfitAnchors = { headAnchor: readonly [number, number]; footAnchor: readonly [number, number]; charmAnchor: readonly [number, number]; headScale: number; headOffsetY: number };
export const OUTFIT_CANVAS = itemsJson.outfitCanvas as [number, number];

export function outfitUrl(sun: PilotSign, base: string = ITEMS_BASE): string {
  return base + "outfits/outfit-" + sun + "-standing.webp";
}

/** Wave 1 anchors for a Sun sign's painted outfit: per-outfit head x (wide sleeves), Aquarius head sits 8px lower. */
export function outfitAnchors(sun: PilotSign): OutfitAnchors {
  const o = (itemsJson.outfits as Record<string, { headAnchor: number[]; footAnchor: number[]; charmAnchor: number[]; headScale: number; headOffsetY?: number }>)[sun]!;
  return {
    headAnchor: [o.headAnchor[0]!, o.headAnchor[1]!],
    footAnchor: [o.footAnchor[0]!, o.footAnchor[1]!],
    charmAnchor: [o.charmAnchor[0]!, o.charmAnchor[1]!],
    headScale: o.headScale,
    headOffsetY: o.headOffsetY ?? 0,
  };
}
