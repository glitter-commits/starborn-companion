/**
 * Painted-room preferences. Tiny and free of art data on purpose: avatarStore.ts (main bundle) imports this,
 * while pilot.ts (anchors, sockets, lights) stays in the lazy room chunk.
 */
import { SIGNS } from "../format";

export type PilotSign = "aries" | "taurus" | "gemini" | "cancer" | "leo" | "virgo" | "libra" | "scorpio" | "sagittarius" | "capricorn" | "aquarius" | "pisces";
/** Every sign has a painted room and a 2.5D head sprite, in zodiac order (index 0 Aries .. 11 Pisces). Reuses the main bundle's sign names, so the player bundle carries no second list. */
export const PILOT_SIGNS: readonly PilotSign[] = SIGNS.map((sign) => sign.toLowerCase() as PilotSign);
/** Only these two signs have a sculpted 3D head (.glb). Every other sign shows its 2.5D painted head sprite. */
export type SculptedSign = "taurus" | "pisces";

/** auto: the painted room of the companion's Venus sign. A sign name forces that room for any companion. classic: the old block room. */
export type PilotRoomPref = "auto" | PilotSign | "classic";
/** auto: the head that matches the room. A sign name forces that head on any companion (3D only for Taurus and Pisces). */
export type PilotHeadPref = "auto" | PilotSign;
export const DEFAULT_PILOT_ROOM: PilotRoomPref = "auto";
export const DEFAULT_PILOT_HEAD: PilotHeadPref = "auto";

const HEX = /^#[0-9a-fA-F]{6}$/;
export function isHexColour(value: unknown): value is string {
  return typeof value === "string" && HEX.test(value);
}

export const PILOT_ROOMS: readonly PilotRoomPref[] = ["auto", ...PILOT_SIGNS, "classic"];
export const PILOT_HEADS: readonly PilotHeadPref[] = ["auto", ...PILOT_SIGNS];
