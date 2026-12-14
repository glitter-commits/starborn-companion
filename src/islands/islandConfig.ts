/**
 * The zodiac island registry. Every island is one entry in islands.json, so a new island system (finds, gardens,
 * keepsakes, seasons) reads this table instead of growing a separate code path per sign.
 * Pure data and checks: no DOM, no storage, no network.
 */
import islandsJson from "./islands.json";
import type { BodyName } from "../chart";
import { PILOT_SIGNS, type PilotSign } from "../room/pilotPrefs";

export type IslandElement = "fire" | "earth" | "air" | "water";
export type IslandModality = "cardinal" | "fixed" | "mutable";
export type ActivityKind = "gather" | "garden" | "craft" | "minigame";

export type Activity = { id: string; name: string; kind: ActivityKind };
export type Find = { id: string; name: string };

/** A system an island's keepsakes open. One per island, in zodiac order. */
export const ISLAND_UNLOCKS = [
  "Inventory",
  "Gardening",
  "Trading",
  "Decorating",
  "Wardrobe & dress-up",
  "Collections album",
  "Events",
  "Secrets & hidden areas",
  "Expeditions & map",
  "Upgrades & building",
  "Pets",
  "Music & dreams",
] as const;
export type IslandUnlock = (typeof ISLAND_UNLOCKS)[number];

export type Island = {
  /** Lower-case sign name, the same key the painted rooms use. */
  id: PilotSign;
  /** 0 Aries .. 11 Pisces. */
  index: number;
  name: string;
  element: IslandElement;
  modality: IslandModality;
  /** Traditional ruler, so it is always a body the chart engine casts. */
  ruler: BodyName;
  /** Key into src/room/art/rooms.json. */
  room: PilotSign;
  finds: readonly Find[];
  activities: readonly Activity[];
  /** The two seasonal keepsakes for this sign's season: the main keepsake, then the second. */
  keepsakes: readonly [Find, Find];
  /** The main keepsake, the first of keepsakes. Kept for code that reads a single keepsake. */
  keepsake: Find;
  /** The system this island's keepsakes open. */
  unlocks: IslandUnlock;
};

const ELEMENT_ORDER: readonly IslandElement[] = ["fire", "earth", "air", "water"];
const MODALITY_ORDER: readonly IslandModality[] = ["cardinal", "fixed", "mutable"];
const TRADITIONAL_RULER: readonly BodyName[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const ACTIVITY_KINDS: readonly ActivityKind[] = ["gather", "garden", "craft", "minigame"];
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type RawActivity = { name: string; kind: string };
type RawIsland = {
  id: string;
  name: string;
  element: string;
  modality: string;
  ruler: string;
  room: string;
  finds: { id: string; name: string }[];
  activities: string[];
  keepsakes: { id: string; name: string }[];
  unlocks: string;
};
export type RawIslandConfig = { version: number; activities: Record<string, RawActivity>; islands: RawIsland[] };

/**
 * Every problem in a raw config, as plain sentences. An empty list means the config is sound.
 * `roomKeys` is the set of painted rooms that exist, so an island can never point at a room with no art.
 */
export function validateIslandConfig(raw: RawIslandConfig, roomKeys: readonly string[]): string[] {
  const problems: string[] = [];
  if (raw.version !== 1) problems.push(`Unknown config version ${raw.version}.`);

  for (const [id, activity] of Object.entries(raw.activities)) {
    if (!ID.test(id)) problems.push(`Activity id "${id}" is not lower-case-with-dashes.`);
    if (!activity.name.trim()) problems.push(`Activity "${id}" has no name.`);
    if (!ACTIVITY_KINDS.includes(activity.kind as ActivityKind)) problems.push(`Activity "${id}" has unknown kind "${activity.kind}".`);
  }

  if (raw.islands.length !== 12) problems.push(`Expected 12 islands, found ${raw.islands.length}.`);
  const seen = new Set<string>();
  raw.islands.forEach((island, index) => {
    const where = `Island ${index + 1} (${island.id})`;
    if (island.id !== PILOT_SIGNS[index]) problems.push(`${where} should be "${PILOT_SIGNS[index]}" to keep zodiac order.`);
    if (!island.name.trim()) problems.push(`${where} has no name.`);
    if (island.element !== ELEMENT_ORDER[index % 4]) problems.push(`${where} element should be ${ELEMENT_ORDER[index % 4]}.`);
    if (island.modality !== MODALITY_ORDER[index % 3]) problems.push(`${where} modality should be ${MODALITY_ORDER[index % 3]}.`);
    if (island.ruler !== TRADITIONAL_RULER[index]) problems.push(`${where} traditional ruler should be ${TRADITIONAL_RULER[index]}.`);
    if (!roomKeys.includes(island.room)) problems.push(`${where} points at room "${island.room}", which has no painted art.`);
    if (island.finds.length < 1) problems.push(`${where} has no finds.`);
    if (island.activities.length < 1) problems.push(`${where} has no activities.`);
    for (const activity of island.activities) {
      if (!(activity in raw.activities)) problems.push(`${where} lists activity "${activity}", which is not in the catalogue.`);
    }
    const keepsakes = Array.isArray(island.keepsakes) ? island.keepsakes : [];
    if (keepsakes.length !== 2) problems.push(where + " should have exactly 2 keepsakes, found " + keepsakes.length + ".");
    if (island.unlocks !== ISLAND_UNLOCKS[index]) problems.push(where + " unlocks should be \"" + ISLAND_UNLOCKS[index] + "\", found \"" + island.unlocks + "\".");
    for (const item of [...island.finds, ...keepsakes]) {
      if (!item || typeof item.id !== "string" || typeof item.name !== "string") {
        problems.push(where + " has a keepsake without an id and a name.");
        continue;
      }
      if (!ID.test(item.id)) problems.push(`${where} item id "${item.id}" is not lower-case-with-dashes.`);
      if (!item.name.trim()) problems.push(`${where} item "${item.id}" has no name.`);
      if (seen.has(item.id)) problems.push(`Item id "${item.id}" is used twice; ids must be unique across all islands.`);
      seen.add(item.id);
    }
  });
  return problems;
}

/** Turns a raw config into typed islands. Call validateIslandConfig first; this trusts its input. */
export function buildIslands(raw: RawIslandConfig): readonly Island[] {
  return raw.islands.map((island, index) => ({
    id: island.id as PilotSign,
    index,
    name: island.name,
    element: island.element as IslandElement,
    modality: island.modality as IslandModality,
    ruler: island.ruler as BodyName,
    room: island.room as PilotSign,
    finds: island.finds.map((find) => ({ id: find.id, name: find.name })),
    activities: island.activities.map((id) => ({ id, name: raw.activities[id]!.name, kind: raw.activities[id]!.kind as ActivityKind })),
    keepsakes: [
      { id: island.keepsakes[0]!.id, name: island.keepsakes[0]!.name },
      { id: island.keepsakes[1]!.id, name: island.keepsakes[1]!.name },
    ],
    keepsake: { id: island.keepsakes[0]!.id, name: island.keepsakes[0]!.name },
    unlocks: island.unlocks as IslandUnlock,
  }));
}

export const ISLAND_CONFIG = islandsJson as RawIslandConfig;
export const ISLANDS: readonly Island[] = buildIslands(ISLAND_CONFIG);

/** The island for a sign index (any integer, wrapped into 0..11) or a lower-case sign name. */
export function islandFor(sign: number | PilotSign): Island {
  const index = typeof sign === "number" ? ((Math.trunc(sign) % 12) + 12) % 12 : PILOT_SIGNS.indexOf(sign);
  return ISLANDS[index < 0 ? 0 : index]!;
}

/** Every island that offers an activity, in zodiac order. */
export function islandsWithActivity(activityId: string): readonly Island[] {
  return ISLANDS.filter((island) => island.activities.some((activity) => activity.id === activityId));
}
