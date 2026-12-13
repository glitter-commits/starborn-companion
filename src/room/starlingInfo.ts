import { castChart, type NatalChart } from "../chart";
import { elementOf, SIGN_GLYPH, signIndex, signOf, type ElementName } from "../format";
import { rosterStatusFor, statusEntryOfLine, type Presence, type StatusPose } from "../status";
import type { Companion } from "../storage";

/**
 * Small shared facts for the "Your Starlings" strip and the Gallery tab: Big Three signs, the live status
 * and a short status pill. Pure apart from castChart, so tests can use it. Never writes any save.
 */

export const SUN_GLYPH = "\u2609\uFE0E";
export const MOON_GLYPH = "\u263D\uFE0E";
export const RISING_GLYPH = "\u2191";

/** Short pill wording for each status line (keyed by the line template in status.ts). */
export const SHORT_STATUS: Readonly<Record<string, string>> = {
  "Asleep with the lamp still warm": "Asleep",
  "Asleep under the heavy blanket": "Asleep",
  "Up too late, rearranging one sentence": "Up late writing",
  "Asleep, the Moon's in {sign}": "Asleep",
  "Out on the path before the cove is": "Out on the path",
  "Arguing with the kettle, gently": "Brewing tea",
  "Reading the night's notes out loud": "Reading",
  "On the step with a warm mug, watching the tide come in": "Warm mug",
  "Out on the reef": "Out on the reef",
  "Writing at the window, pausing for the gulls": "Writing",
  "Mending something small at the table": "Mending",
  "Down at the water, following a song": "Down at the water",
  "Lighting the room like it is a stage": "Lighting lamps",
  "Bread in the oven, boots by the door": "Baking",
  "Telling the day to a friend on the star-phone": "On the star-phone",
  "Lantern low, listening to the weather": "Lantern low",
};

export type PillKind = "home" | "away" | "asleep";
export type LiveStatus = { line: string; short: string; presence: Presence; pose: StatusPose; kind: PillKind };

/** The Starling's line on its own. */
export function liveStatus(when: Date, timeZone: string): LiveStatus {
  return liveStatusIn([], "", when, timeZone);
}

/** The Starling's line as shown across the roster: no two saved Starlings share a line while a free one is left. */
export function rosterLiveStatus(roster: readonly Companion[], companion: Companion, when: Date): LiveStatus {
  return liveStatusIn(roster, companion.id, when, companion.place.tz);
}

function liveStatusIn(roster: readonly Companion[], id: string, when: Date, timeZone: string): LiveStatus {
  const now = rosterStatusFor(roster, id, when, timeZone);
  const entry = statusEntryOfLine(now.line);
  const pose: StatusPose = entry?.pose ?? "standing";
  const short = (entry && SHORT_STATUS[entry.text]) ?? (now.presence === "away" ? "Out" : "At home");
  const kind: PillKind = now.presence === "away" ? "away" : pose === "asleep" ? "asleep" : "home";
  return { line: now.line, short, presence: now.presence, pose, kind };
}

export type BigThree = { sun: number; moon: number; rising: number; venus: number; element: ElementName; label: string; glyphs: string };

export function bigThreeOf(natal: NatalChart): BigThree {
  const sun = signIndex(natal.planets.Sun.lon);
  const moon = signIndex(natal.planets.Moon.lon);
  const rising = signIndex(natal.ascendant);
  return {
    sun,
    moon,
    rising,
    venus: signIndex(natal.planets.Venus.lon),
    element: elementOf(natal.planets.Moon.lon),
    label: "Sun " + signOf(natal.planets.Sun.lon) + ", Moon " + signOf(natal.planets.Moon.lon) + ", Rising " + signOf(natal.ascendant),
    glyphs: SUN_GLYPH + " " + SIGN_GLYPH[sun] + " \u00B7 " + MOON_GLYPH + " " + SIGN_GLYPH[moon] + " \u00B7 " + RISING_GLYPH + " " + SIGN_GLYPH[rising],
  };
}

const charts = new Map<string, NatalChart | null>();

/** The natal chart for a saved Starling, cached by birth moment and place. Null when it cannot be cast. */
export function chartFor(companion: Companion): NatalChart | null {
  const key = companion.born + "|" + companion.place.lat + "|" + companion.place.lon;
  if (charts.has(key)) return charts.get(key) ?? null;
  let natal: NatalChart | null = null;
  try {
    natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
  } catch {
    natal = null;
  }
  charts.set(key, natal);
  return natal;
}

/** Head-and-shoulders crop of a full-body sprite (source rectangle, in sprite pixels). */
export function portraitCrop(width: number, height: number): { x: number; y: number; size: number } {
  const size = Math.min(width, Math.round(height * 0.66));
  const centre = width * 0.46;
  const x = Math.max(0, Math.min(width - size, Math.round(centre - size / 2)));
  return { x, y: 0, size };
}
