/**
 * Phase 4 shared chart card rules (PHASE-4-SPEC.md sections 1.2, 1.2b and 3.3).
 * Shared by the server (Phase 4A) and the client (Phase 4B). Pure, no DOM, no network.
 */

/** Current chart_version. Raise it when the set of shared placements changes. */
export const CHART_VERSION = 2;

const KEYS = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "ascendant", "midheaven"] as const;

/**
 * Shared placements per chart_version. Whole degrees 0..359.
 * From chart_version 2 (P6 note, 12 Dec 2026): ascendant and midheaven are sign only,
 * sent as the sign's starting degree (a multiple of 30).
 */
export const CHART_KEYS_BY_VERSION: Record<number, readonly string[]> = { 1: KEYS, 2: KEYS };

/** Placements that chart_version 2 and later share as a sign only. */
export const SIGN_ONLY_KEYS = ["ascendant", "midheaven"] as const;
export const SIGN_ONLY_FROM_VERSION = 2;

/** Floor a whole-degree longitude to the sign's starting degree (Taurus 30..59 becomes 30). */
export function signStartDegree(degree: number): number {
  return Math.floor((((degree % 360) + 360) % 360) / 30) * 30;
}

/** True for 0, 30, 60, ... 330. */
export function isSignStart(value: unknown): boolean {
  return isWholeDegree(value) && value % 30 === 0;
}

export type ChartPositions = Record<string, number>;

export const SIGN_NAMES = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
] as const;

export function isWholeDegree(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 359;
}

/** Sign of a whole-degree longitude. */
export function signOfDegree(degree: number): (typeof SIGN_NAMES)[number] {
  return SIGN_NAMES[Math.floor((((degree % 360) + 360) % 360) / 30)];
}

/** Round an exact longitude to a whole degree in 0..359 (359.6 becomes 0). */
export function toWholeDegree(longitude: number): number {
  return ((Math.round(longitude) % 360) + 360) % 360;
}

/** True when a number has at most one decimal place (checked on the parsed number). */
export function hasAtMostOneDecimal(value: number): boolean {
  return Number.isFinite(value) && Math.abs(Math.round(value * 10) - value * 10) < 1e-6;
}

/** A label that looks like raw coordinates with 2 or more decimals, e.g. "31.95° S". */
export function looksLikePreciseCoordinates(label: string): boolean {
  return /\d+[.,]\d{2,}/.test(label);
}
