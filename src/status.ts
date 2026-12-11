import { tropicalLongitude } from "./chart";
import { elementOf, signOf, type ElementName } from "./format";
import { zonedClock } from "./time";

export type DayBand = "night" | "morning" | "afternoon" | "evening";

/** Where the companion is while this status line is showing. The room hides the avatar when "away". */
export type Presence = "home" | "away";

/**
 * Every status line, with where it puts the companion. `away` lines also carry the phrase that
 * follows "{name} is" in the room, e.g. "out on the reef" -> "Nyx is out on the reef."
 */
export type StatusEntry = { text: string; presence: Presence; awayPhrase?: string };

const home = (text: string): StatusEntry => ({ text, presence: "home" });
const away = (text: string, awayPhrase: string): StatusEntry => ({ text, presence: "away", awayPhrase });

const LINES: Record<DayBand, Record<ElementName, StatusEntry>> = {
  night: {
    fire: home("Asleep with the lamp still warm"),
    earth: home("Asleep under the heavy blanket"),
    air: home("Up too late, rearranging one sentence"),
    water: home("Asleep, the Moon's in {sign}"),
  },
  morning: {
    fire: away("Out on the path before the cove is", "out on the path"),
    earth: home("Arguing with the kettle, gently"),
    air: home("Reading the night's notes out loud"),
    water: home("On the step, watching the tide come in"),
  },
  afternoon: {
    fire: away("Out on the reef", "out on the reef"),
    earth: away("In the garden with both hands busy", "in the garden"),
    air: away("Halfway through a conversation with the pier", "out at the pier"),
    water: away("Down at the water, following a song", "down at the water"),
  },
  evening: {
    fire: home("Lighting the room like it is a stage"),
    earth: home("Bread in the oven, boots by the door"),
    air: home("Telling the day back to the window"),
    water: home("Lamp low, listening to the weather"),
  },
};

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
  const trimmed = line.trim().replace(/\.$/, "");
  for (const entry of allStatusEntries()) {
    const pattern = new RegExp(`^${entry.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace("\\{sign\\}", ".+")}$`);
    if (pattern.test(trimmed)) return entry.presence;
  }
  return "home";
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
