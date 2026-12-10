import { tropicalLongitude } from "./chart";
import { elementOf, signOf, type ElementName } from "./format";
import { zonedClock } from "./time";

export type DayBand = "night" | "morning" | "afternoon" | "evening";

const LINES: Record<DayBand, Record<ElementName, string>> = {
  night: {
    fire: "Asleep with the lamp still warm",
    earth: "Asleep under the heavy blanket",
    air: "Up too late, rearranging one sentence",
    water: "Asleep, the Moon's in {sign}",
  },
  morning: {
    fire: "Out on the path before the cove is",
    earth: "Arguing with the kettle, gently",
    air: "Reading the night's notes out loud",
    water: "On the step, watching the tide come in",
  },
  afternoon: {
    fire: "Out on the reef",
    earth: "In the garden with both hands busy",
    air: "Halfway through a conversation with the pier",
    water: "Down at the water, following a song",
  },
  evening: {
    fire: "Lighting the room like it is a stage",
    earth: "Bread in the oven, boots by the door",
    air: "Telling the day back to the window",
    water: "Lamp low, listening to the weather",
  },
};

export function dayBand(hour: number): DayBand {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

export function statusLine(when: Date, timeZone: string): string {
  const clock = zonedClock(when, timeZone);
  const moon = tropicalLongitude("Moon", when);
  const line = LINES[dayBand(clock.hour)][elementOf(moon)];
  return line.replaceAll("{sign}", signOf(moon));
}

export function allStatusLines(): string[] {
  const lines: string[] = [];
  for (const band of Object.values(LINES)) {
    for (const line of Object.values(band)) lines.push(line);
  }
  return lines;
}
