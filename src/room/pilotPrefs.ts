/**
 * Painted-room pilot preferences. Tiny and free of art data on purpose: avatarStore.ts (main bundle) imports this,
 * while pilot.ts (anchors, sockets, lights) stays in the lazy room chunk.
 */
export type PilotSign = "taurus" | "pisces";
export const PILOT_SIGNS: readonly PilotSign[] = ["taurus", "pisces"];
/** Sign index (0 Aries .. 11 Pisces) of each pilot sign. */
export const PILOT_SIGN_INDEX: Record<PilotSign, number> = { taurus: 1, pisces: 11 };

/** auto: the painted room appears for Venus in Taurus or Pisces. taurus / pisces: force it for any companion. classic: the old block room. */
export type PilotRoomPref = "auto" | "taurus" | "pisces" | "classic";
/** auto: the head that matches the room. taurus / pisces: force that head on any companion. */
export type PilotHeadPref = "auto" | "taurus" | "pisces";
export const DEFAULT_PILOT_ROOM: PilotRoomPref = "auto";
export const DEFAULT_PILOT_HEAD: PilotHeadPref = "auto";

const HEX = /^#[0-9a-fA-F]{6}$/;
export function isHexColour(value: unknown): value is string {
  return typeof value === "string" && HEX.test(value);
}

export const PILOT_ROOMS: readonly PilotRoomPref[] = ["auto", "taurus", "pisces", "classic"];
export const PILOT_HEADS: readonly PilotHeadPref[] = ["auto", "taurus", "pisces"];
