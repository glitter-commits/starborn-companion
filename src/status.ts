import { tropicalLongitude } from "./chart";
import { elementOf, signOf, type ElementName } from "./format";
import { zonedClock } from "./time";

export type DayBand = "night" | "morning" | "afternoon" | "evening";

/** Where the companion is while this status line is showing. The room hides the avatar when "away". */
export type Presence = "home" | "away";

/** What the avatar is doing in the room. */
export type StatusPose = "asleep" | "late" | "standing" | "busy";
/**
 * What the avatar holds. Each is only drawn when a line says so: the notebook (painted into the busy sprites), and
 * Kojima's painted mug, lantern and star-phone in the standing companion's lowered hand.
 */
export type StatusHeld = "notebook" | "mug" | "lantern" | "star-phone" | null;

/**
 * Every status line, with where it puts the companion and how the avatar looks while it shows.
 * The line drives presence, pose AND held, so the status text and the room always agree.
 * `away` lines also carry the phrase that follows "{name} is" in the room,
 * e.g. "out on the reef" -> "Nyx is out on the reef." Away entries still carry a valid pose
 * (the avatar is hidden while away).
 */
export type StatusEntry = { text: string; presence: Presence; pose: StatusPose; held: StatusHeld; awayPhrase?: string; earlier?: readonly string[] };

/** earlier: the line's older wording, so a status written before a reword still finds its entry (old saves keep working). */
const home = (text: string, pose: StatusPose, held: StatusHeld = null, earlier?: readonly string[]): StatusEntry => ({ text, presence: "home", pose, held, ...(earlier ? { earlier } : {}) });
const away = (text: string, awayPhrase: string, pose: StatusPose = "standing"): StatusEntry => ({ text, presence: "away", pose, held: null, awayPhrase });

const LINES: Record<DayBand, Record<ElementName, StatusEntry>> = {
  night: {
    fire: home("Asleep with the lamp still warm", "asleep"),
    earth: home("Asleep under the heavy blanket", "asleep"),
    air: home("Up too late, rearranging one sentence", "late"),
    water: home("Asleep, the Moon's in {sign}", "asleep"),
  },
  morning: {
    fire: away("Out on the path before the cove is", "out on the path"),
    earth: home("Arguing with the kettle, gently", "busy"),
    air: home("Reading the night's notes out loud", "busy", "notebook"),
    water: home("On the step with a warm mug, watching the tide come in", "standing", "mug", ["On the step, watching the tide come in"]),
  },
  afternoon: {
    fire: away("Out on the reef", "out on the reef"),
    earth: home("Writing at the window, pausing for the gulls", "busy", "notebook"),
    air: home("Mending something small at the table", "busy"),
    water: away("Down at the water, following a song", "down at the water"),
  },
  evening: {
    fire: home("Lighting the room like it is a stage", "standing"),
    earth: home("Bread in the oven, boots by the door", "busy"),
    air: home("Telling the day to a friend on the star-phone", "standing", "star-phone", ["Telling the day back to the window"]),
    water: home("Lantern low, listening to the weather", "standing", "lantern", ["Lamp low, listening to the weather"]),
  },
};

/** The four status entries for a day band, in element order (fire, earth, air, water). */
export function statusPool(band: DayBand): StatusEntry[] {
  return [LINES[band].fire, LINES[band].earth, LINES[band].air, LINES[band].water];
}

/**
 * Roster-wide status lines that do not repeat. Each Starling keeps its own line (by its local time and today's Moon)
 * unless an earlier Starling in the roster already took that line. Then it takes the next free line in the same
 * day band's pool, in element order, wrapping round. Deterministic for the same roster and moment.
 * With five or more Starlings in one band, lines repeat only after all four are taken.
 */
export function rosterStatuses(list: readonly { id: string; place: { tz: string } }[], when: Date): Map<string, { line: string; presence: Presence; awayPhrase: string | null }> {
  const out = new Map<string, { line: string; presence: Presence; awayPhrase: string | null }>();
  const taken = new Set<string>();
  for (const companion of list) {
    const clock = zonedClock(when, companion.place.tz);
    const band = dayBand(clock.hour);
    const moon = tropicalLongitude("Moon", when);
    const sign = signOf(moon);
    const pool = statusPool(band);
    const own = LINES[band][elementOf(moon)];
    const start = pool.indexOf(own);
    let chosen = own;
    for (let step = 0; step < pool.length; step += 1) {
      const candidate = pool[(start + step) % pool.length]!;
      if (!taken.has(candidate.text)) {
        chosen = candidate;
        break;
      }
    }
    taken.add(chosen.text);
    out.set(companion.id, {
      line: chosen.text.replaceAll("{sign}", sign),
      presence: chosen.presence,
      awayPhrase: chosen.presence === "away" ? (chosen.awayPhrase ?? null) : null,
    });
  }
  return out;
}

/** One Starling's roster-wide status, or its own line when it is not in the roster. */
export function rosterStatusFor(list: readonly { id: string; place: { tz: string } }[], id: string, when: Date, timeZone: string): { line: string; presence: Presence; awayPhrase: string | null } {
  return rosterStatuses(list, when).get(id) ?? statusNow(when, timeZone);
}

export function dayBand(hour: number): DayBand {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

function entryFor(when: Date, timeZone: string): { entry: StatusEntry; sign: string } {
  const clock = zonedClock(when, timeZone);
  const moon = tropicalLongitude("Moon", when);
  return { entry: LINES[dayBand(clock.hour)][elementOf(moon)], sign: signOf(moon) };
}

export function statusLine(when: Date, timeZone: string): string {
  const { entry, sign } = entryFor(when, timeZone);
  return entry.text.replaceAll("{sign}", sign);
}

/** The status line plus its presence. The room reads this so the 3D and flat views agree. */
export function statusNow(when: Date, timeZone: string): { line: string; presence: Presence; awayPhrase: string | null } {
  const { entry, sign } = entryFor(when, timeZone);
  return {
    line: entry.text.replaceAll("{sign}", sign),
    presence: entry.presence,
    awayPhrase: entry.presence === "away" ? (entry.awayPhrase ?? null) : null,
  };
}

/**
 * Presence of a status line that has already been written out. Matches the template, so the
 * Moon-sign line matches any sign. Unknown lines count as home.
 */
export function presenceOfLine(line: string): Presence {
  return statusEntryOfLine(line)?.presence ?? "home";
}

/** The status entry behind a written status line, or null when the line is unknown. */
export function statusEntryOfLine(line: string): StatusEntry | null {
  const trimmed = line.trim().replace(/\.$/, "");
  for (const entry of allStatusEntries()) {
    for (const text of [entry.text, ...(entry.earlier ?? [])]) {
      const pattern = new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("\\{sign\\}", ".+")}$`);
      if (pattern.test(trimmed)) return entry;
    }
  }
  return null;
}

/** Status entries grouped by day band, for checks that every band keeps the companion home often enough. */
export function statusEntriesByBand(): Record<DayBand, StatusEntry[]> {
  return {
    night: Object.values(LINES.night),
    morning: Object.values(LINES.morning),
    afternoon: Object.values(LINES.afternoon),
    evening: Object.values(LINES.evening),
  };
}

/** The phrase that follows "{name} is" for an away status line that has been written out, or null at home. */
export function awayPhraseOfLine(line: string): string | null {
  const trimmed = line.trim().replace(/\.$/, "");
  for (const entry of allStatusEntries()) {
    if (entry.presence === "away" && entry.text === trimmed) return entry.awayPhrase ?? null;
  }
  return null;
}

/** Room wording for an away status: "{name} is out on the reef." Falls back to the plain status line. */
export function awayLineFor(line: string, name: string): string {
  const trimmed = line.trim().replace(/\.$/, "");
  for (const entry of allStatusEntries()) {
    if (entry.presence !== "away" || !entry.awayPhrase) continue;
    if (entry.text === trimmed) return `${name} is ${entry.awayPhrase}.`;
  }
  const phrase = trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  return `${name} is ${phrase}.`;
}

export function allStatusEntries(): StatusEntry[] {
  const entries: StatusEntry[] = [];
  for (const band of Object.values(LINES)) {
    for (const entry of Object.values(band)) entries.push(entry);
  }
  return entries;
}

export function allStatusLines(): string[] {
  return allStatusEntries().map((entry) => entry.text);
}
