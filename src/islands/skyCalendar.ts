/**
 * The real sky as an island calendar: which zodiac season it is and what the Moon is doing.
 * The maths is pure and takes longitudes, so tests can feed exact angles. skyCalendarAt reads the real sky through
 * the same astronomy-engine wrapper the natal chart uses (src/chart.ts). No network, no API.
 */
import { tropicalLongitude, wrap360, type BodyName } from "../chart";
import { islandFor, type Island } from "./islandConfig";

export const MOON_PHASES = [
  "New Moon",
  "Waxing Crescent",
  "First Quarter",
  "Waxing Gibbous",
  "Full Moon",
  "Waning Gibbous",
  "Last Quarter",
  "Waning Crescent",
] as const;
export type MoonPhaseName = (typeof MOON_PHASES)[number];

/** How close (in degrees of Moon-Sun elongation) counts as the night of a new or full Moon. The Moon gains about 12.2 degrees a day. */
export const MOON_EVENT_ORB = 6;

export type ZodiacSeason = {
  /** The island whose season it is: the Sun's tropical sign. */
  island: Island;
  /** Degrees the Sun has travelled into the sign, 0 up to 30. */
  degree: number;
  /** 0 at the start of the season, up to 1 at its end. */
  progress: number;
};

export type LunarPhase = {
  name: MoonPhaseName;
  /** 0 New .. 7 Waning Crescent. */
  index: number;
  /** Moon minus Sun, 0 up to 360. */
  elongation: number;
  /** Lit fraction of the disc, 0 to 1, from the elongation alone. */
  illumination: number;
  waxing: boolean;
  /** "new" or "full" within MOON_EVENT_ORB of the exact moment, otherwise null. */
  event: "new" | "full" | null;
};

export type SkyCalendar = { at: Date; season: ZodiacSeason; moon: LunarPhase };

export function zodiacSeason(sunLongitude: number): ZodiacSeason {
  const lon = wrap360(sunLongitude);
  const index = Math.floor(lon / 30) % 12;
  const degree = lon - index * 30;
  return { island: islandFor(index), degree, progress: degree / 30 };
}

export function lunarPhase(sunLongitude: number, moonLongitude: number): LunarPhase {
  const elongation = wrap360(moonLongitude - sunLongitude);
  // Each named phase spans 45 degrees, centred on 0, 45, 90 ... so New Moon covers 337.5 up to 22.5.
  const index = Math.floor(wrap360(elongation + 22.5) / 45) % 8;
  const illumination = (1 - Math.cos((elongation * Math.PI) / 180)) / 2;
  const fromNew = Math.min(elongation, 360 - elongation);
  const fromFull = Math.abs(elongation - 180);
  const event = fromNew <= MOON_EVENT_ORB ? "new" : fromFull <= MOON_EVENT_ORB ? "full" : null;
  return { name: MOON_PHASES[index]!, index, elongation, illumination, waxing: elongation < 180, event };
}

/** The island calendar for a moment. `longitude` defaults to the real sky; tests can pass fixed angles. */
export function skyCalendarAt(at: Date, longitude: (body: BodyName, date: Date) => number = tropicalLongitude): SkyCalendar {
  const sun = longitude("Sun", at);
  const moon = longitude("Moon", at);
  return { at, season: zodiacSeason(sun), moon: lunarPhase(sun, moon) };
}
