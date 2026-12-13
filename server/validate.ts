/**
 * Strict allow-list validation for Phase 4A request bodies (PHASE-4-SPEC.md sections 3.3, 4.5, 5.5).
 * Unknown fields are rejected, so born, born_utc, a birth time, diary or notes cannot slip through.
 */
import {
  CHART_KEYS_BY_VERSION,
  CHART_VERSION,
  CURRENT_WRITE_VERSION,
  hasAtMostOneDecimal,
  isSignStart,
  isWholeDegree,
  looksLikePreciseCoordinates,
  SIGN_ONLY_FROM_VERSION,
  SIGN_ONLY_KEYS,
  type ChartPositions,
} from "../src/share/chartCard";
import { COMPANION_NAME_MAX, PLACE_LABEL_MAX, checkSharedName, codePointLength, looksLikeLink, normaliseSingleLine } from "../src/share/names";

export type CardInput = {
  name: string;
  chartPositions: ChartPositions;
  chartVersion: number;
  placeLabel: string;
  lat: number;
  lon: number;
  hatchedOn: string;
  /** "Show in the Starborn gallery" (off by default). Undefined when the body leaves it out. */
  showcase?: boolean;
};

export type Invalid = { ok: false; error: string };
export type Valid<T> = { ok: true; value: T };

const CARD_FIELDS = ["name", "chartPositions", "chartVersion", "placeLabel", "lat", "lon", "hatchedOn"] as const;
/** The one optional card field: the gallery tickbox. Anything else is still rejected. */
const CARD_OPTIONAL_FIELDS = ["showcase"] as const;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}

/** Every key must be allowed and every required key present. */
export function onlyFields(body: unknown, allowed: readonly string[], required: readonly string[] = allowed): body is Record<string, unknown> {
  if (!isPlainObject(body)) return false;
  const keys = Object.keys(body);
  if (keys.some((key) => !allowed.includes(key))) return false;
  return required.every((key) => Object.prototype.hasOwnProperty.call(body, key));
}

export function validChartVersion(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= CHART_VERSION && Boolean(CHART_KEYS_BY_VERSION[value]);
}

export function validChartPositions(value: unknown, version: number): value is ChartPositions {
  const keys = CHART_KEYS_BY_VERSION[version];
  if (!keys || !onlyFields(value, keys)) return false;
  const record = value as Record<string, unknown>;
  return keys.every((key) => isWholeDegree(record[key])) && signOnlySatisfied(record, version);
}

/** chart_version 2+: ascendant and midheaven must be a sign's starting degree (multiple of 30), so a client bug cannot leak them. */
export function signOnlySatisfied(record: Record<string, unknown>, version: number): boolean {
  if (version < SIGN_ONLY_FROM_VERSION) return true;
  return SIGN_ONLY_KEYS.every((key) => isSignStart(record[key]));
}

export function validLat(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -89.5 && value <= 89.5 && hasAtMostOneDecimal(value);
}

export function validLon(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180 && hasAtMostOneDecimal(value);
}

/** YYYY-MM-DD, a real calendar date, not after tomorrow (UTC). */
export function validHatchedOn(value: unknown, now: Date): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  if (date.getUTCFullYear() < 2000) return false;
  return date.getTime() <= now.getTime() + 24 * 60 * 60 * 1000;
}

export function checkPlaceLabel(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const label = normaliseSingleLine(raw);
  const length = codePointLength(label);
  if (length < 1 || length > PLACE_LABEL_MAX) return null;
  if (looksLikePreciseCoordinates(label) || looksLikeLink(label)) return null;
  return label;
}

export function validateCard(body: unknown, now: Date): Valid<CardInput> | Invalid {
  if (!onlyFields(body, [...CARD_FIELDS, ...CARD_OPTIONAL_FIELDS], CARD_FIELDS)) return { ok: false, error: "invalid_fields" };
  if (body.showcase !== undefined && typeof body.showcase !== "boolean") return { ok: false, error: "invalid_fields" };
  const name = checkSharedName(body.name, COMPANION_NAME_MAX);
  if (!name.ok) return { ok: false, error: name.reason === "blocked" ? "name_not_allowed" : "invalid_name" };
  if (!validChartVersion(body.chartVersion)) return { ok: false, error: "invalid_chart_version" };
  // Only the current chart_version may be written, so whole-degree Rising/Midheaven can never be uploaded.
  if (body.chartVersion !== CURRENT_WRITE_VERSION) return { ok: false, error: "chart_version_unsupported" };
  if (!validChartPositions(body.chartPositions, body.chartVersion)) return { ok: false, error: "invalid_chart_positions" };
  const placeLabel = checkPlaceLabel(body.placeLabel);
  if (placeLabel === null) return { ok: false, error: "invalid_place" };
  if (!validLat(body.lat) || !validLon(body.lon)) return { ok: false, error: "invalid_place" };
  if (!validHatchedOn(body.hatchedOn, now)) return { ok: false, error: "invalid_hatched_on" };
  const keys = CHART_KEYS_BY_VERSION[body.chartVersion];
  const positions: ChartPositions = {};
  for (const key of keys) positions[key] = (body.chartPositions as ChartPositions)[key];
  return {
    ok: true,
    value: {
      name: name.name,
      chartPositions: positions,
      chartVersion: body.chartVersion,
      placeLabel,
      lat: Math.round(body.lat * 10) / 10,
      lon: Math.round(body.lon * 10) / 10,
      hatchedOn: body.hatchedOn,
      ...(typeof body.showcase === "boolean" ? { showcase: body.showcase } : {}),
    },
  };
}
