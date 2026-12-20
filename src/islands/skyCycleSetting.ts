/**
 * Time of day and weather for the 3D walks (20/12/2026). Kept free of three.js so Phone > Settings can show the
 * choices without pulling the 3D chunk into the main bundle. The look itself is in skyCycle.ts.
 *
 * - Time of day: "clock" (default) follows the device's local time; "cycle" drifts through all four moods every
 *   few minutes; or the player pins one mood.
 * - Weather: "auto" (default) picks a cosy mood for each three-hour block of the day, the same for everyone on that
 *   device that day; or the player pins one. Shooting stars only fall in auto mode once it is twilight or night.
 */
export const SKY_CYCLE_KEY = "starborn.skyCycle.v1";

export const PHASES = ["morning", "golden", "twilight", "night"] as const;
export type Phase = (typeof PHASES)[number];
export const PHASE_LABEL: Record<Phase, string> = { morning: "Morning", golden: "Golden Hour", twilight: "Twilight", night: "Starry Night" };

export const WEATHERS = ["clear", "drizzle", "stars"] as const;
export type Weather = (typeof WEATHERS)[number];
export const WEATHER_LABEL: Record<Weather, string> = { clear: "Clear Breeze", drizzle: "Soft Drizzle", stars: "Shooting Star Shower" };

export type TimeChoice = "clock" | "cycle" | Phase;
export type WeatherChoice = "auto" | Weather;
export interface SkyPrefs { time: TimeChoice; weather: WeatherChoice }
export const SKY_DEFAULT: SkyPrefs = { time: "clock", weather: "auto" };

function store(): Storage | undefined {
  try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; }
}

export function loadSky(): SkyPrefs {
  try {
    const raw = JSON.parse(store()?.getItem(SKY_CYCLE_KEY) ?? "null") as Partial<SkyPrefs> | null;
    const time = raw?.time === "clock" || raw?.time === "cycle" || PHASES.includes(raw?.time as Phase) ? raw!.time! : SKY_DEFAULT.time;
    const weather = raw?.weather === "auto" || WEATHERS.includes(raw?.weather as Weather) ? raw!.weather! : SKY_DEFAULT.weather;
    return { time, weather };
  } catch { return { ...SKY_DEFAULT }; }
}

export function saveSky(prefs: SkyPrefs): void {
  try { store()?.setItem(SKY_CYCLE_KEY, JSON.stringify(prefs)); } catch { /* private mode: keep the default */ }
}

/** Mood keyframes on the clock (hours). Between two keyframes the look blends smoothly. */
export const KEYFRAMES: readonly [number, Phase][] = [
  [5, "night"], [7.5, "morning"], [15.5, "morning"], [17.5, "golden"], [19.25, "twilight"], [21, "night"],
];

/** Where the clock sits between two moods: blend `k` (0..1) from `from` to `to`. */
export interface Blend { from: Phase; to: Phase; k: number }

/** The blend for an hour of the day (0..24, fractional). Night wraps round midnight. */
export function blendAt(hour: number): Blend {
  const h = ((hour % 24) + 24) % 24;
  const frames = [...KEYFRAMES, [KEYFRAMES[0][0] + 24, KEYFRAMES[0][1]] as [number, Phase]];
  const at = h < frames[0][0] ? h + 24 : h;
  for (let i = 0; i < frames.length - 1; i++) {
    const [a, pa] = frames[i], [b, pb] = frames[i + 1];
    if (at >= a && at < b) {
      const t = (at - a) / (b - a);
      return { from: pa, to: pb, k: pa === pb ? 0 : t * t * (3 - 2 * t) };
    }
  }
  return { from: "night", to: "night", k: 0 };
}

/** One full day in this many minutes when the player picks "cycle". */
export const CYCLE_MINUTES = 8;

/** The hour the walk should show right now, for a time choice. Pinned moods sit on their keyframe. */
export function hourFor(choice: TimeChoice, now: Date = new Date()): number {
  if (choice === "clock") return now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  if (choice === "cycle") return ((now.getTime() / 60000) % CYCLE_MINUTES) / CYCLE_MINUTES * 24;
  return { morning: 11, golden: 17.5, twilight: 19.25, night: 23 }[choice];
}

/** The mood the walk mostly shows (the nearer side of the blend). */
export function phaseOf(b: Blend): Phase {
  return b.k < .5 ? b.from : b.to;
}

/** Auto weather: mostly clear, a drizzle now and then, and shooting stars on some evenings. Same for a whole three-hour block. */
export function autoWeather(now: Date = new Date()): Weather {
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5);
  const block = Math.floor(now.getHours() / 3);
  const roll = Math.abs(Math.sin(day * 12.9898 + block * 78.233) * 43758.5453) % 1;
  const dark = now.getHours() >= 18 || now.getHours() < 5;
  if (roll < .25) return "drizzle";
  if (dark && roll > .7) return "stars";
  return "clear";
}

export function weatherFor(choice: WeatherChoice, now: Date = new Date()): Weather {
  return choice === "auto" ? autoWeather(now) : choice;
}
