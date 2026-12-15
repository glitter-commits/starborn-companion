import type { ElementName } from "../format";

/**
 * Which server voice each Starling uses on a call. Mercury's element picks the voice, so the same
 * Starling always sounds the same. To change a voice, edit ELEMENT_VOICE; to try another one, add
 * its id to ALLOWED_VOICES first (the server refuses any id that is not on that list).
 *
 * Values only, no imports of runtime code, so the Pages Function and the call screen share it.
 */

/** The only voices the server will ask for. All of them are the warm, friendly ones. */
export const ALLOWED_VOICES = ["ara", "ursa", "iris", "luna", "lumen", "celeste", "castor", "eve"] as const;

export type VoiceId = (typeof ALLOWED_VOICES)[number];

export const DEFAULT_VOICE: VoiceId = "ara";

export const ELEMENT_VOICE: Record<ElementName, VoiceId> = {
  fire: "iris",
  earth: "ursa",
  air: "ara",
  water: "luna",
};

export function isAllowedVoice(value: unknown): value is VoiceId {
  return typeof value === "string" && (ALLOWED_VOICES as readonly string[]).includes(value);
}

export function voiceForElement(element: ElementName, map: Partial<Record<ElementName, VoiceId>> = ELEMENT_VOICE): VoiceId {
  const pick = map[element];
  return isAllowedVoice(pick) ? pick : DEFAULT_VOICE;
}

/** Longest line the server will voice. Longer lines stay with the browser voice instead of being cut. */
export const VOICE_MAX_CHARS = 320;
/** The speech speed the server accepts (xAI allows 0.7 to 1.5; calls stay in a narrower, natural band). */
export const VOICE_SPEED_MIN = 0.7;
export const VOICE_SPEED_MAX = 1.5;
