/**
 * Companions stay on this device only.
 * A later accounts phase can replace this module. Callers use loadRoster and saveRoster.
 *
 * v2 keeps the real hatch time separate from the birth moment, plus lastSeen
 * and the dates the player chose to cheer. v1 saves migrate on first load.
 */

import { cleanTended, type TendKind } from "./tended";

export const ROSTER_KEY_V1 = "starborn.companions.v1";
export const ROSTER_KEY = "starborn.companions.v2";
export const THEME_KEY = "starborn.theme";

export type BirthPlace = {
  label: string;
  lat: number;
  lon: number;
  tz: string;
};

export type Companion = {
  id: string;
  name: string;
  /** Natal instant. May be years before the player hatched them. */
  born: string;
  place: BirthPlace;
  /** When the player pressed Hatch. Replay starts here, not at born. */
  hatchedAt: string;
  lastSeen: string;
  /** Local dates (YYYY-MM-DD in the companion's zone) the player cheered. */
  cheeredDates: string[];
  /** Local dates an island chore was done for them, and which chore (the first of the day). See src/tended.ts. */
  tendedDates?: Record<string, TendKind>;
};

export type Roster = {
  list: Companion[];
  currentId: string | null;
};

export type KeyValueStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

function isPlace(value: unknown): value is BirthPlace {
  if (!value || typeof value !== "object") return false;
  const spot = value as Record<string, unknown>;
  return (
    typeof spot.label === "string" &&
    typeof spot.lat === "number" &&
    Number.isFinite(spot.lat) &&
    typeof spot.lon === "number" &&
    Number.isFinite(spot.lon) &&
    typeof spot.tz === "string" &&
    spot.tz.length > 0
  );
}

function isIso(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isCompanion(value: unknown, migratedAt: string): value is Companion {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || record.id.length === 0) return false;
  if (typeof record.name !== "string" || record.name.length === 0) return false;
  if (!isIso(record.born) || !isPlace(record.place)) return false;
  if (!isIso(record.hatchedAt)) record.hatchedAt = migratedAt;
  if (!isIso(record.lastSeen)) record.lastSeen = migratedAt;
  const dates: unknown[] = Array.isArray(record.cheeredDates) ? record.cheeredDates : [];
  record.cheeredDates = dates.filter((date): date is string => typeof date === "string" && DATE_KEY.test(date));
  if (record.tendedDates !== undefined) record.tendedDates = cleanTended(record.tendedDates);
  return true;
}

export function emptyRoster(): Roster {
  return { list: [], currentId: null };
}

function readList(raw: string | null, migratedAt: string): Roster | null {
  if (!raw) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.list)) return null;
  const list = record.list.filter((item) => isCompanion(item, migratedAt));
  const requested = typeof record.currentId === "string" ? record.currentId : null;
  const currentId = list.some((companion) => companion.id === requested) ? requested : (list[list.length - 1]?.id ?? null);
  return { list, currentId };
}

export function loadRoster(store: KeyValueStore, migratedAt = new Date()): Roster {
  const stamp = migratedAt.toISOString();
  try {
    const current = readList(store.getItem(ROSTER_KEY), stamp);
    if (current) return current;
    const legacy = readList(store.getItem(ROSTER_KEY_V1), stamp);
    if (!legacy) return emptyRoster();
    saveRoster(store, legacy);
    return legacy;
  } catch {
    return emptyRoster();
  }
}

export function saveRoster(store: KeyValueStore, roster: Roster): boolean {
  try {
    store.setItem(ROSTER_KEY, JSON.stringify(roster));
    return true;
  } catch {
    return false;
  }
}
