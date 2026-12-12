/**
 * Builds the one basic chart card that may leave the browser (PHASE-4-SPEC.md sections 1.2, 2.2 and P6).
 * The pre-share summary and the upload both come from buildShareCard, so the preview cannot differ.
 * Never included: born, born_utc, a birth date or time, offset, time zone, typed coordinates,
 * the typed place label, diary, goals, phone, call data or the local companion id.
 */
import { castChart, type NatalChart } from "../chart";
import type { Companion } from "../storage";
import { civilDateInput } from "../time";
import { CHART_KEYS_BY_VERSION, CHART_VERSION, SIGN_NAMES, signOfDegree, signStartDegree, toWholeDegree, type ChartPositions } from "./chartCard";
import { COMPANION_NAME_MAX, checkSharedName } from "./names";
import { roundPlace } from "./roundPlace";

export type CardBody = {
  name: string;
  chartPositions: ChartPositions;
  chartVersion: number;
  placeLabel: string;
  lat: number;
  lon: number;
  hatchedOn: string;
};

export type BuiltCard = { ok: true; body: CardBody } | { ok: false; reason: "name_not_allowed" | "invalid_name" | "chart" };

const BODY_KEYS = { sun: "Sun", moon: "Moon", mercury: "Mercury", venus: "Venus", mars: "Mars", jupiter: "Jupiter", saturn: "Saturn" } as const;

export function buildShareCard(companion: Companion): BuiltCard {
  const name = checkSharedName(companion.name, COMPANION_NAME_MAX);
  if (!name.ok) return { ok: false, reason: name.reason === "blocked" ? "name_not_allowed" : "invalid_name" };
  const place = roundPlace(companion.place);
  let natal: NatalChart;
  try {
    // Exact local birth moment, city-rounded place (P1): Rising and Midheaven follow the rounded place.
    natal = castChart(new Date(companion.born), place.lat, place.lon);
  } catch {
    return { ok: false, reason: "chart" };
  }
  const chartPositions: ChartPositions = {};
  for (const key of CHART_KEYS_BY_VERSION[CHART_VERSION]) {
    const lon = key === "ascendant" ? natal.ascendant : key === "midheaven" ? natal.midheaven : natal.planets[BODY_KEYS[key as keyof typeof BODY_KEYS]].lon;
    const whole = toWholeDegree(lon);
    // chart_version 2: Rising and Midheaven leave as the sign's starting degree only.
    chartPositions[key] = key === "ascendant" || key === "midheaven" ? signStartDegree(whole) : whole;
  }
  // Only these seven fields, in this order. Nothing else is ever added.
  return {
    ok: true,
    body: {
      name: name.name,
      chartPositions,
      chartVersion: CHART_VERSION,
      placeLabel: place.label,
      lat: place.lat,
      lon: place.lon,
      hatchedOn: civilDateInput(new Date(companion.hatchedAt), companion.place.tz),
    },
  };
}

const LABELS: Record<string, string> = {
  sun: "Sun", moon: "Moon", ascendant: "Rising", mercury: "Mercury", venus: "Venus", mars: "Mars",
  jupiter: "Jupiter", saturn: "Saturn", midheaven: "Midheaven",
};
const ORDER = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "ascendant", "midheaven"];
const isSignOnly = (key: string) => key === "ascendant" || key === "midheaven";

/**
 * "Sun Pisces 23° · Moon Cancer 8° · … · Rising Libra · Midheaven Aquarius (sign only)".
 * Rising and Midheaven show the sign only, with no degree (chart_version 2).
 */
export function describePositions(positions: ChartPositions): string {
  const present = ORDER.filter((key) => typeof positions[key] === "number");
  const text = present
    .map((key) => LABELS[key] + " " + signOfDegree(positions[key]) + (isSignOnly(key) ? "" : " " + (positions[key] % 30) + "°"))
    .join(" · ");
  return present.some(isSignOnly) ? text + " (sign only)" : text;
}

/** "Sun Aries · Moon Gemini · Rising Taurus · Midheaven Aquarius (sign only)" for friends' cards. */
export function bigThreeSigns(positions: ChartPositions): string {
  const present = ["sun", "moon", "ascendant", "midheaven"].filter((key) => typeof positions[key] === "number");
  const text = present.map((key) => LABELS[key] + " " + signOfDegree(positions[key])).join(" · ");
  return present.includes("midheaven") || present.includes("ascendant") ? text + " (sign only)" : text;
}

/** "12 December 2026" from YYYY-MM-DD, without any time zone shift. */
export function longDate(isoDay: string): string {
  const [y, m, d] = isoDay.split("-").map(Number);
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return d + " " + months[m - 1] + " " + y;
}

/** A friend's chart from whole-degree positions, for local synastry and gossip only (never a birth moment). */
export function natalFromPositions(positions: ChartPositions): NatalChart {
  const planet = (key: string) => ({ lon: positions[key] ?? 0, retrograde: false });
  return {
    planets: {
      Sun: planet("sun"), Moon: planet("moon"), Mercury: planet("mercury"), Venus: planet("venus"),
      Mars: planet("mars"), Jupiter: planet("jupiter"), Saturn: planet("saturn"),
    },
    ascendant: positions.ascendant ?? 0,
    midheaven: positions.midheaven ?? 0,
  };
}

export { SIGN_NAMES };
