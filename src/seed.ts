/** Stable 32-bit mix. Same id and local date always pick the same story. */
export function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function pickIndex(seedKey: string, length: number): number {
  if (length <= 0) return 0;
  return hashString(seedKey) % length;
}

/** Whole days since 1970-01-01 for a civil date like "2026-04-01". Consecutive dates differ by exactly 1. */
export function dayNumber(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return 0;
  return Math.round(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000);
}

/** The shortest family that can guarantee no repeat inside a 7-day window. */
export const NO_REPEAT_DAYS = 7;

/**
 * Pick a template for a day so that no template repeats inside any 7-day window.
 * Each key gets its own fixed shuffle of the templates, and consecutive days walk
 * through that shuffle. Two days fewer than `length` apart never share an index,
 * so a family of 7 or more is safe for every 7-day window. The pick depends only
 * on the key and the date, never on where a replay started, so the same day always
 * reads the same.
 */
export function rotatingIndex(seedKey: string, date: string, length: number): number {
  if (length <= 0) return 0;
  const order = Array.from({ length }, (_, index) => index);
  for (let at = length - 1; at > 0; at -= 1) {
    const other = hashString(`${seedKey}|shuffle|${at}`) % (at + 1);
    const held = order[at] ?? 0;
    order[at] = order[other] ?? 0;
    order[other] = held;
  }
  const slot = ((dayNumber(date) % length) + length) % length;
  return order[slot] ?? 0;
}
