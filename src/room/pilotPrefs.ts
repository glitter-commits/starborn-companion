/**
 * Painted-room preferences. Tiny and free of art data on purpose: avatarStore.ts (main bundle) imports this,
 * while pilot.ts (room anchors, sprite boxes) stays in the lazy room chunk.
 */
import { SIGNS } from "../format";

export type PilotSign = "aries" | "taurus" | "gemini" | "cancer" | "leo" | "virgo" | "libra" | "scorpio" | "sagittarius" | "capricorn" | "aquarius" | "pisces";
/** Every sign has a bespoke layered Venus room and four full-body poses, in zodiac order (index 0 Aries .. 11 Pisces). Reuses the main bundle's sign names. */
export const PILOT_SIGNS: readonly PilotSign[] = SIGNS.map((sign) => sign.toLowerCase() as PilotSign);

/** auto: the room of the companion's Venus sign. A sign name forces that room for any companion (dev controls only). */
export type PilotRoomPref = "auto" | PilotSign;
export const DEFAULT_PILOT_ROOM: PilotRoomPref = "auto";
export const PILOT_ROOMS: readonly PilotRoomPref[] = ["auto", ...PILOT_SIGNS];
