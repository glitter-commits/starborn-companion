/**
 * Turn a civil clock time in an IANA zone into a UTC instant.
 * The zone's daylight-saving rules for that date are the ones Intl already knows.
 * A spring-forward gap has no such minute and throws. A fall-back hour is ambiguous;
 * the result is one of the two real instants, and it formats back to the clock time typed.
 */

export type CivilClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

export const TIME_ZONES = [
  "Pacific/Honolulu",
  "America/Anchorage",
  "America/Los_Angeles",
  "America/Phoenix",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Toronto",
  "America/Vancouver",
  "America/Mexico_City",
  "America/Bogota",
  "America/Lima",
  "America/Santiago",
  "America/Sao_Paulo",
  "America/Argentina/Buenos_Aires",
  "UTC",
  "Atlantic/Reykjavik",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Lisbon",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Brussels",
  "Europe/Amsterdam",
  "Europe/Berlin",
  "Europe/Rome",
  "Europe/Zurich",
  "Europe/Vienna",
  "Europe/Prague",
  "Europe/Warsaw",
  "Europe/Athens",
  "Europe/Istanbul",
  "Europe/Moscow",
  "Africa/Cairo",
  "Africa/Lagos",
  "Africa/Johannesburg",
  "Africa/Nairobi",
  "Asia/Jerusalem",
  "Asia/Riyadh",
  "Asia/Tehran",
  "Asia/Dubai",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Kathmandu",
  "Asia/Dhaka",
  "Asia/Bangkok",
  "Asia/Jakarta",
  "Asia/Singapore",
  "Asia/Hong_Kong",
  "Asia/Shanghai",
  "Asia/Taipei",
  "Asia/Manila",
  "Asia/Seoul",
  "Asia/Tokyo",
  "Australia/Perth",
  "Australia/Adelaide",
  "Australia/Darwin",
  "Australia/Brisbane",
  "Australia/Sydney",
  "Australia/Melbourne",
  "Australia/Hobart",
  "Pacific/Auckland",
  "Pacific/Fiji",
] as const;

export function zonedClock(date: Date, timeZone: string): CivilClock {
  return partsInZone(date, timeZone);
}

function partsInZone(date: Date, timeZone: string): CivilClock {
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    });
  } catch {
    throw new RangeError("That timezone is not one this browser knows.");
  }
  const bag: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") bag[part.type] = Number(part.value);
  }
  return {
    year: bag.year ?? 0,
    month: bag.month ?? 0,
    day: bag.day ?? 0,
    hour: (bag.hour ?? 0) % 24,
    minute: bag.minute ?? 0,
  };
}

function sameClock(clock: CivilClock, year: number, month: number, day: number, hour: number, minute: number): boolean {
  return clock.year === year && clock.month === month && clock.day === day && clock.hour === hour && clock.minute === minute;
}

export function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new RangeError("Choose a real date and time.");
  }
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  let utc = wanted;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const seen = partsInZone(new Date(utc), timeZone);
    const seenAsUtc = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute);
    const delta = wanted - seenAsUtc;
    if (delta === 0 && sameClock(seen, year, month, day, hour, minute)) return new Date(utc);
    utc += delta;
  }
  const landed = partsInZone(new Date(utc), timeZone);
  if (sameClock(landed, year, month, day, hour, minute)) return new Date(utc);
  throw new RangeError("That clock time does not happen in this timezone. Try a minute on the other side of the change.");
}

export function parseCivilDate(value: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function civilDateInput(when: Date, timeZone: string): string {
  const civil = partsInZone(when, timeZone);
  const month = String(civil.month).padStart(2, "0");
  const day = String(civil.day).padStart(2, "0");
  return `${civil.year}-${month}-${day}`;
}

/** Noon on a civil date, in that timezone. */
export function noonInZone(year: number, month: number, day: number, timeZone: string): Date {
  return zonedToUtc(year, month, day, 12, 0, timeZone);
}

/**
 * The sky for a selected day is local noon in the companion's zone.
 * A morning instant on that civil day is moved to noon, not left as morning
 * and not read as midnight UTC.
 */
export function skyInstant(when: Date, timeZone: string): Date {
  const civil = partsInZone(when, timeZone);
  return noonInZone(civil.year, civil.month, civil.day, timeZone);
}

export function shiftCivilDay(when: Date, amount: number, timeZone: string): Date {
  const civil = partsInZone(when, timeZone);
  const shifted = new Date(Date.UTC(civil.year, civil.month - 1, civil.day + amount));
  return noonInZone(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate(), timeZone);
}
