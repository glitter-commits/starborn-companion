/**
 * Phase 1 keeps companions on this device only.
 * A later accounts phase can replace this module. Callers use loadRoster and saveRoster.
 */

export const ROSTER_KEY = "starborn.companions.v1";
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
  born: string;
  place: BirthPlace;
};

export type Roster = {
  list: Companion[];
  currentId: string | null;
};

export type KeyValueStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

function isCompanion(value: unknown): value is Companion {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const place = record.place;
  if (!place || typeof place !== "object") return false;
  const spot = place as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    record.id.length > 0 &&
    typeof record.name === "string" &&
    record.name.length > 0 &&
    typeof record.born === "string" &&
    !Number.isNaN(Date.parse(record.born)) &&
    typeof spot.label === "string" &&
    typeof spot.lat === "number" &&
    Number.isFinite(spot.lat) &&
    typeof spot.lon === "number" &&
    Number.isFinite(spot.lon) &&
    typeof spot.tz === "string" &&
    spot.tz.length > 0
  );
}

export function emptyRoster(): Roster {
  return { list: [], currentId: null };
}

export function loadRoster(store: KeyValueStore): Roster {
  try {
    const raw = store.getItem(ROSTER_KEY);
    if (!raw) return emptyRoster();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return emptyRoster();
    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.list)) return emptyRoster();
    const list = record.list.filter(isCompanion);
    const requested = typeof record.currentId === "string" ? record.currentId : null;
    const currentId = list.some((companion) => companion.id === requested) ? requested : (list[list.length - 1]?.id ?? null);
    return { list, currentId };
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
