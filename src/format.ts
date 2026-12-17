import { BODIES, wrap360, type BodyName, type NatalChart } from "./chart";

export const SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
] as const;

export type SignName = (typeof SIGNS)[number];

export const ELEMENTS = ["fire", "earth", "air", "water"] as const;
export type ElementName = (typeof ELEMENTS)[number];

const TEXT_STYLE = "\uFE0E";

export const SIGN_GLYPH = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"].map(
  (glyph) => glyph + TEXT_STYLE,
);

export const PLANET_GLYPH: Record<BodyName, string> = {
  Sun: `☉${TEXT_STYLE}`,
  Moon: `☽${TEXT_STYLE}`,
  Mercury: `☿${TEXT_STYLE}`,
  Venus: `♀${TEXT_STYLE}`,
  Mars: `♂${TEXT_STYLE}`,
  Jupiter: `♃${TEXT_STYLE}`,
  Saturn: `♄${TEXT_STYLE}`,
};

export function signIndex(longitude: number): number {
  return Math.floor(wrap360(longitude) / 30) % 12;
}

export function signOf(longitude: number): SignName {
  return SIGNS[signIndex(longitude)] ?? "Aries";
}

export function elementOf(longitude: number): ElementName {
  return ELEMENTS[signIndex(longitude) % 4] ?? "fire";
}

export function formatLongitude(longitude: number): string {
  let sign = signIndex(longitude);
  const within = wrap360(longitude) - sign * 30;
  let degrees = Math.floor(within + 1e-8);
  let minutes = Math.round((within - degrees) * 60);
  if (minutes === 60) {
    minutes = 0;
    degrees += 1;
  }
  if (degrees >= 30) {
    degrees = 0;
    sign = (sign + 1) % 12;
  }
  const name = SIGNS[sign] ?? "Aries";
  return `${degrees}°${String(minutes).padStart(2, "0")}′ ${name}`;
}

export function formatCoords(latitude: number, longitude: number): string {
  const north = latitude >= 0 ? "N" : "S";
  const east = longitude >= 0 ? "E" : "W";
  return `${Math.abs(latitude).toFixed(2)}° ${north}, ${Math.abs(longitude).toFixed(2)}° ${east}`;
}

export function cleanName(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, 24);
}

/** Starborn shows Australian dates everywhere (DD/MM/YYYY, en-AU). Use this locale for every date shown to a person. */
export const APP_LOCALE = "en-AU";

/** A civil YYYY-MM-DD date as DD/MM/YYYY. Returns the input unchanged when it is not a civil date. */
export function formatDateAU(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  return new Intl.DateTimeFormat(APP_LOCALE, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))),
  );
}

export function formatBirth(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h12",
    timeZone,
  }).format(new Date(iso));
}

export function describeChart(chart: NatalChart): string {
  const parts = BODIES.map((body) => {
    const placement = chart.planets[body];
    const retrograde = placement.retrograde ? " Rx" : "";
    return `${body} ${formatLongitude(placement.lon)}${retrograde}`;
  });
  parts.push(`Rising ${formatLongitude(chart.ascendant)}`);
  parts.push(`Midheaven ${formatLongitude(chart.midheaven)}`);
  return parts.join(" · ");
}

export function sentenceCase(value: string): string {
  if (value.length === 0) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}
