/**
 * Island chores your Starling notices. Doing one island activity on a day ("tending") gives that day a small goal
 * nudge (TEND_BONUS in goals.ts) and a line in that day's diary. One per day per Starling: the first chore of the day is kept.
 * The island screens announce a chore with a "starborn:tended" window event; app.ts records it on the Starling showing.
 */
export const TEND_KINDS = ["water", "stoke", "crack", "sell", "fish", "shell"] as const;
export type TendKind = (typeof TEND_KINDS)[number];
export const TEND_EVENT = "starborn:tended";
/** Days kept on the save. Older ones are long since counted into the goal at the old-day rate. */
export const TEND_KEEP = 400;

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isTendKind(value: unknown): value is TendKind {
  return typeof value === "string" && (TEND_KINDS as readonly string[]).includes(value);
}

/** Cleans a saved tendedDates map: good dates and kinds only, newest TEND_KEEP days. */
export function cleanTended(value: unknown): Record<string, TendKind> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const entries = Object.entries(value as Record<string, unknown>)
    .filter((entry): entry is [string, TendKind] => DATE_KEY.test(entry[0]) && isTendKind(entry[1]))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .slice(-TEND_KEEP);
  return Object.fromEntries(entries);
}

/** Adds today's chore unless the day already has one. Returns the same map when nothing changes. */
export function addTended(tended: Record<string, TendKind> | undefined, date: string, kind: TendKind): Record<string, TendKind> {
  const current = tended ?? {};
  if (!DATE_KEY.test(date) || !isTendKind(kind) || current[date]) return current;
  return cleanTended({ ...current, [date]: kind });
}

/** Called by the island screens after a chore is done. Safe where there is no window (tests, workers). */
export function announceTended(kind: TendKind): void {
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(TEND_EVENT, { detail: { kind } }));
  } catch {
    /* no window events here: nothing to tell */
  }
}
