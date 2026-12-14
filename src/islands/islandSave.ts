/**
 * Phase 6.3: which zodiac islands are open, and the save that remembers it (starborn.islands.v1).
 *
 * The I1 rule (locked 13 December 2026):
 * - each Starling's Sun, Moon and Rising islands open at hatch;
 * - the current season's island is always open while that season lasts;
 * - each finished goal gives the player one island of their choice;
 * - once an island is opened (at hatch or by a goal choice) it stays open.
 *
 * Every rule function here is pure: it takes a save and returns a new one, with no DOM, storage or clock inside.
 * Only loadIslandSave and saveIslandSave touch a KeyValueStore, the same way storage.ts and avatarStore.ts do.
 * Islands only ever open: nothing in this module removes an island from a save.
 */
import type { KeyValueStore } from "../storage";
import { PILOT_SIGNS, type PilotSign } from "../room/pilotPrefs";

export const ISLANDS_KEY = "starborn.islands.v1";
export const ISLANDS_VERSION = 1;

export type IslandId = PilotSign;

/** How an island came to stay open for good. The season never appears here: a season island is open only while it lasts. */
export type OpenedBy = "hatch" | "goal";

export type OpenedIsland = { by: OpenedBy; at: string };

export type IslandSave = {
  version: 1;
  /** Islands that stay open for good, with the first way each one opened. */
  opened: Partial<Record<IslandId, OpenedIsland>>;
  /** Finished goals already turned into choices, per Starling id, so a goal is never counted twice. */
  goalsCounted: Record<string, number>;
  /** Island choices earned from finished goals and not spent yet. */
  choices: number;
};

/** A Starling's three islands, as sign indexes 0 Aries .. 11 Pisces. A Rising with no known birth time is skipped. */
export type StarlingSigns = { id: string; sun: number; moon: number; rising: number; risingKnown?: boolean };

export type ChooseResult =
  | { ok: true; save: IslandSave }
  | { ok: false; save: IslandSave; reason: "no-choice" | "already-open" | "unknown-island" };

export function emptyIslandSave(): IslandSave {
  return { version: 1, opened: {}, goalsCounted: {}, choices: 0 };
}

export function isIslandId(value: unknown): value is IslandId {
  return typeof value === "string" && (PILOT_SIGNS as readonly string[]).includes(value);
}

/** The island id for a sign index, wrapped into 0..11, or null when it is not a finite number. */
export function islandIdOfSign(sign: number): IslandId | null {
  if (!Number.isFinite(sign)) return null;
  return PILOT_SIGNS[((Math.trunc(sign) % 12) + 12) % 12]!;
}

function copySave(save: IslandSave): IslandSave {
  return { version: 1, opened: { ...save.opened }, goalsCounted: { ...save.goalsCounted }, choices: save.choices };
}

/** The islands a Starling opens at hatch: Sun, Moon and Rising, with repeats folded together. */
export function hatchIslands(starling: StarlingSigns): IslandId[] {
  const signs = [starling.sun, starling.moon];
  if (starling.risingKnown !== false) signs.push(starling.rising);
  const ids: IslandId[] = [];
  for (const sign of signs) {
    const id = islandIdOfSign(sign);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Opens a hatched Starling's Sun, Moon and Rising islands for good. Islands already open keep their first reason. */
export function openAtHatch(save: IslandSave, starling: StarlingSigns, at: string): IslandSave {
  const next = copySave(save);
  for (const id of hatchIslands(starling)) {
    if (!next.opened[id]) next.opened[id] = { by: "hatch", at };
  }
  return next;
}

/**
 * Turns finished goals into island choices. finishedGoals is each Starling's count of finished goals right now.
 * Only goals beyond the ones already counted add a choice, and a count that drops never takes a choice back.
 */
export function recordFinishedGoals(save: IslandSave, finishedGoals: Readonly<Record<string, number>>): IslandSave {
  const next = copySave(save);
  for (const [id, raw] of Object.entries(finishedGoals)) {
    if (!id || id === "__proto__" || !Number.isFinite(raw)) continue;
    const finished = Math.max(0, Math.floor(raw));
    const counted = next.goalsCounted[id] ?? 0;
    if (finished > counted) {
      next.choices += finished - counted;
      next.goalsCounted[id] = finished;
    }
  }
  return next;
}

/**
 * Brings a save up to date with the Starlings on this device: every Starling's hatch islands are open and every
 * finished goal has become a choice. Safe to run on every load; running it twice changes nothing.
 * This is also how saves from before islands existed catch up: their Starlings' islands open on first run.
 */
export function syncIslands(save: IslandSave, starlings: readonly StarlingSigns[], finishedGoals: Readonly<Record<string, number>>, at: string): IslandSave {
  let next = save;
  for (const starling of starlings) next = openAtHatch(next, starling, at);
  return recordFinishedGoals(next, finishedGoals);
}

/** Islands open for good, in zodiac order. */
export function keptOpenIslands(save: IslandSave): IslandId[] {
  return PILOT_SIGNS.filter((id) => Boolean(save.opened[id]));
}

/** Every island open right now: the ones kept open plus the current season's island. Zodiac order. */
export function openIslands(save: IslandSave, seasonIsland: IslandId | null): IslandId[] {
  return PILOT_SIGNS.filter((id) => Boolean(save.opened[id]) || id === seasonIsland);
}

export function isIslandOpen(save: IslandSave, id: IslandId, seasonIsland: IslandId | null): boolean {
  return Boolean(save.opened[id]) || id === seasonIsland;
}

/**
 * Islands a goal choice may open: every island not yet kept open. The current season's island is offered too,
 * because choosing it keeps it open after its season ends.
 */
export function choosableIslands(save: IslandSave): IslandId[] {
  return PILOT_SIGNS.filter((id) => !save.opened[id]);
}

/** Spends one goal choice on an island. Refuses, without changing anything, when there is no choice or the island is already kept open. */
export function chooseIsland(save: IslandSave, id: string, at: string): ChooseResult {
  if (!isIslandId(id)) return { ok: false, save, reason: "unknown-island" };
  if (save.opened[id]) return { ok: false, save, reason: "already-open" };
  if (save.choices < 1) return { ok: false, save, reason: "no-choice" };
  const next = copySave(save);
  next.opened[id] = { by: "goal", at };
  next.choices -= 1;
  return { ok: true, save: next };
}

/**
 * Joins this save with another copy (for example one another tab wrote) without closing anything: the union of
 * kept-open islands and the larger goal counts. Choices start from this save's own count, then add the choices
 * the other copy earned from goals this one has not counted, and take off the ones it spent on islands this one does not have.
 */
export function mergeIslandSaves(mine: IslandSave, other: IslandSave): IslandSave {
  const next = copySave(mine);
  let spentElsewhere = 0;
  for (const id of PILOT_SIGNS) {
    const theirs = other.opened[id];
    if (!theirs) continue;
    const own = next.opened[id];
    if (!own) {
      next.opened[id] = { ...theirs };
      if (theirs.by === "goal") spentElsewhere += 1;
    } else if (theirs.at < own.at) {
      next.opened[id] = { ...theirs };
    }
  }
  let earnedElsewhere = 0;
  for (const [id, count] of Object.entries(other.goalsCounted)) {
    const own = next.goalsCounted[id] ?? 0;
    if (count > own) {
      earnedElsewhere += count - own;
      next.goalsCounted[id] = count;
    }
  }
  next.choices = Math.max(0, mine.choices + earnedElsewhere - spentElsewhere);
  return next;
}

function cleanCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Reads whatever is stored into a sound save. Never throws. Bad entries are dropped one by one, and anything that
 * still names an island keeps it open: a bare list of ids or a newer version's "opened" field both count.
 */
export function parseIslandSave(raw: unknown, fallbackAt: string): IslandSave {
  const save = emptyIslandSave();
  if (!raw || typeof raw !== "object") return save;
  const record = raw as Record<string, unknown>;
  const opened = record.opened;
  if (Array.isArray(opened)) {
    for (const id of opened) if (isIslandId(id) && !save.opened[id]) save.opened[id] = { by: "hatch", at: fallbackAt };
  } else if (opened && typeof opened === "object") {
    for (const [id, value] of Object.entries(opened as Record<string, unknown>)) {
      if (!isIslandId(id)) continue;
      const entry = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
      const by: OpenedBy = entry.by === "goal" ? "goal" : "hatch";
      const at = typeof entry.at === "string" && !Number.isNaN(Date.parse(entry.at)) ? entry.at : fallbackAt;
      save.opened[id] = { by, at };
    }
  }
  const counted = record.goalsCounted;
  if (counted && typeof counted === "object" && !Array.isArray(counted)) {
    for (const [id, value] of Object.entries(counted as Record<string, unknown>)) {
      if (!id || id === "__proto__") continue;
      const count = cleanCount(value);
      if (count > 0) save.goalsCounted[id] = count;
    }
  }
  save.choices = cleanCount(record.choices);
  return save;
}

/** The islands save, or an empty one when it is missing, broken or the browser blocks storage. Never throws and never writes. */
export function loadIslandSave(store: KeyValueStore | null, now = new Date()): IslandSave {
  if (!store) return emptyIslandSave();
  try {
    const raw = store.getItem(ISLANDS_KEY);
    if (!raw) return emptyIslandSave();
    return parseIslandSave(JSON.parse(raw), now.toISOString());
  } catch {
    return emptyIslandSave();
  }
}

/**
 * Writes the save, first merging in whatever is stored so a stale copy can never close an island another tab opened.
 * Returns false when storage refuses.
 */
export function saveIslandSave(store: KeyValueStore | null, save: IslandSave, now = new Date()): boolean {
  if (!store) return false;
  try {
    const merged = mergeIslandSaves(parseIslandSave(save, now.toISOString()), loadIslandSave(store, now));
    store.setItem(ISLANDS_KEY, JSON.stringify(merged));
    return true;
  } catch {
    return false;
  }
}
