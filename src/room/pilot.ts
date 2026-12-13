import roomsJson from "./art/rooms.json";
import spritesJson from "./art/sprites.json";
import { PILOT_SIGNS, type PilotRoomPref, type PilotSign } from "./pilotPrefs";

/**
 * Bespoke layered Venus rooms and full-body companion sprites. Pure data and maths, no DOM, so tests can use it.
 *  - Room: one 1024x768 grid per Venus sign: live sky (code) -> room-back.webp -> companion -> front-props.webp -> effects.
 *  - Companion: one full-body sprite per Moon sign and pose, cropped to its alpha box, plus a cloth-only mask of the same box.
 *    The robe (standing, busy, late) is tinted live in the Sun's element; asleep wears plain pyjamas that take the Sun
 *    sign's colour and motif tile live (spriteArt.ts).
 * Only one player's files are ever requested: their Venus room's two layers, their Moon sign's current pose and mask,
 * and their Sun sign's pyjama tile when asleep.
 */

export { DEFAULT_PILOT_ROOM, PILOT_ROOMS, PILOT_SIGNS } from "./pilotPrefs";
export type { PilotRoomPref, PilotSign } from "./pilotPrefs";

export const ROOM_W = roomsJson.roomSize[0] as number;
export const ROOM_H = roomsJson.roomSize[1] as number;
export const ART_BASE = "./art/";

/** The room a companion lives in: their Venus sign's, unless a dev control forces one. */
export function pilotRoomFor(venusSign: number, pref: PilotRoomPref = "auto"): PilotSign {
  if (pref !== "auto") return pref;
  return PILOT_SIGNS[((venusSign % 12) + 12) % 12]!;
}

export type RoomAnchors = { name: string; window: readonly [number, number, number, number]; foot: { x: number; y: number }; height: number };
/** Per-sign window opening (x, y, w, h in room px), foot point and companion height, from the layered room pack. */
export function roomAnchors(room: PilotSign): RoomAnchors {
  const r = (roomsJson.rooms as Record<PilotSign, { name: string; window: number[]; foot: { x: number; y: number }; height: number }>)[room];
  return { name: r.name, window: r.window as unknown as RoomAnchors["window"], foot: r.foot, height: r.height };
}

export type RoomLayers = { back: string; front: string };
/** The two painted layers of a Venus room. The companion stands between them. */
export function roomLayers(room: PilotSign, base: string = ART_BASE): RoomLayers {
  return { back: base + "rooms/" + room + "/room-back.webp", front: base + "rooms/" + room + "/front-props.webp" };
}

/** Room pixel to percent of the room box, for positioning layers that scale with it. */
export const pctX = (x: number): number => Math.round((x / ROOM_W) * 1e4) / 100;
export const pctY = (y: number): number => Math.round((y / ROOM_H) * 1e4) / 100;

/* ---------- Full-body sprites ---------- */

export type SpritePose = "standing" | "busy" | "asleep" | "late";
export const SPRITE_POSES: readonly SpritePose[] = ["standing", "busy", "late", "asleep"];
type SpriteData = { size: number[]; footX: number };

export type SpriteFiles = { sprite: string; mask: string };
/** A Moon sign's sprite and cloth mask for one pose. */
export function spriteFiles(pose: SpritePose, moon: PilotSign, base: string = ART_BASE): SpriteFiles {
  const dir = base + "companions/" + pose + "/" + moon;
  return { sprite: dir + ".webp", mask: dir + "-mask.webp" };
}
/** The Sun sign's pyjama motif tile (Option A), only fetched while asleep. */
export function pjTileUrl(sun: PilotSign, base: string = ART_BASE): string {
  return base + "companions/pj-tiles/" + sun + ".png";
}

export type SpriteBox = { x: number; y: number; w: number; h: number };
/** Where the sprite goes in room pixels: its feet centred on the room's foot point, scaled to the room's companion height. */
export function spriteBox(pose: SpritePose, moon: PilotSign, room: PilotSign): SpriteBox {
  const s = (spritesJson.poses as Record<SpritePose, Record<PilotSign, SpriteData>>)[pose][moon];
  const a = roomAnchors(room);
  const k = a.height / s.size[1]!;
  const w = s.size[0]! * k;
  return { x: a.foot.x - s.footX * k, y: a.foot.y - a.height + 4, w, h: a.height };
}

/* ---------- Live Sun-element robe and pyjama colours ---------- */

export type Element = "fire" | "earth" | "air" | "water";
export const ELEMENT_ORDER: readonly Element[] = ["fire", "earth", "air", "water"];
export const elementOfSignIndex = (sign: number): Element => ELEMENT_ORDER[((sign % 4) + 4) % 4]!;
/** Robe colour per Sun element (standing, busy, late). Earth keeps the painted forest-sage robe untouched. */
export const ROBE_TINT: Record<Element, string | null> = { fire: "#a63e36", earth: null, air: "#525698", water: "#327082" };
/** Pyjama colour per Sun element (asleep, Option A). The plain pyjamas are pale sage, so Earth is tinted too. */
export const PJ_TINT: Record<Element, string> = { fire: "#a63e36", earth: "#436649", air: "#525698", water: "#327082" };
/** Median luminance of the base robe across the twelve standing sprites (the teaser's reference). */
export const ROBE_LUM_REF = 0.42;
