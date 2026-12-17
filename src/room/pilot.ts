import roomsJson from "./art/rooms.json";
import { PILOT_SIGNS, type PilotRoomPref, type PilotSign } from "./pilotPrefs";

/**
 * Bespoke layered Venus rooms and full-body companion sprites. Pure data and maths, no DOM, so tests can use it.
 *  - Room: one 1024x768 grid per Venus sign: live sky (code) -> room-back.webp -> companion -> front-props.webp -> effects.
 *  - Companion: the wearable Starling (wearable.ts, spriteArt.ts): the Sun sign's painted outfit for the pose with the
 *    Moon sign's head and the front collar; asleep wears the plain PJ body in the Sun sign's colour and motif tile.
 * Only one player's files are ever requested: their Venus room's two layers, their Sun outfit and collar for the current
 * pose, their Moon head (the closed-eye one when asleep), and the PJ body and their Sun sign's pyjama tile when asleep.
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

/* ---------- Poses ---------- */

export type SpritePose = "standing" | "busy" | "asleep" | "late";
export const SPRITE_POSES: readonly SpritePose[] = ["standing", "busy", "late", "asleep"];

/** The Sun sign's pyjama motif tile (Option A), only fetched while asleep. */
export function pjTileUrl(sun: PilotSign, base: string = ART_BASE): string {
  return base + "companions/pj-tiles/" + sun + ".webp";
}

export type SpriteBox = { x: number; y: number; w: number; h: number };

/* ---------- Live Sun-element pyjama colours ---------- */

export type Element = "fire" | "earth" | "air" | "water";
export const ELEMENT_ORDER: readonly Element[] = ["fire", "earth", "air", "water"];
export const elementOfSignIndex = (sign: number): Element => ELEMENT_ORDER[((sign % 4) + 4) % 4]!;
/** Pyjama colour per Sun element (asleep, Option A). The plain pyjamas are pale sage, so Earth is tinted too. */
export const PJ_TINT: Record<Element, string> = { fire: "#a63e36", earth: "#436649", air: "#525698", water: "#327082" };
