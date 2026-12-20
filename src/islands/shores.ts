/**
 * The Twelve Shores: the map entry for each island (starborn-twelve-shores-map.json) and the four elemental zones of the
 * archipelago they sit in (starborn-elemental-archipelago.json). Pure data and checks: no DOM, no storage, no network.
 * The release list (islandRelease.ts) still decides what is open. The shore's own status is checked against it in tests.
 */
import shoresJson from "../data/starborn-twelve-shores-map.json";
import archipelagoJson from "../data/starborn-elemental-archipelago.json";
import type { Island } from "./islandConfig";

export type Shore = {
  slot: number;
  id: string;
  name: string;
  sign: string;
  element: string;
  coinAsset: string;
  status: string;
  statusLabel?: string;
  feature: string;
  archipelagoZone?: string;
  description: string;
};

export type Zone = {
  id: string;
  name: string;
  element: string;
  signs: string[];
  role: string;
  activities: string[];
};

/** What an open island offers on its card. Islands with none show their name and description. */
export type IslandActivity = "garden" | "camp" | "bazaar" | "cove";

export const SHORES: readonly Shore[] = (shoresJson as { shores: Shore[] }).shores;
export const ZONES: readonly Zone[] = (archipelagoJson as { archipelago: { zones: Zone[] } }).archipelago.zones;
export const ARCHIPELAGO_NAME: string = (archipelagoJson as { archipelago: { name: string } }).archipelago.name;

/** Taurus hosts the garden. Camping sits by the volcano on Aries. */
export const ISLAND_ACTIVITY: Readonly<Record<string, IslandActivity>> = { taurus: "garden", aries: "camp", gemini: "bazaar", cancer: "cove" };

/** The shore for a zodiac index, 0 Aries to 11 Pisces. */
export function shoreFor(index: number): Shore | undefined {
  return SHORES.find((shore) => shore.slot === index + 1);
}

/** The archipelago zone a shore sits in, if the shore names one. */
export function zoneFor(shore: Shore): Zone | undefined {
  return shore.archipelagoZone ? ZONES.find((zone) => zone.id === shore.archipelagoZone) : undefined;
}

export function activityFor(island: Pick<Island, "id">): IslandActivity | undefined {
  return ISLAND_ACTIVITY[island.id];
}

/** Every problem in the shores data against the island registry, as plain sentences. Empty means sound. */
export function validateShores(islands: readonly Island[], released: readonly number[]): string[] {
  const problems: string[] = [];
  if (SHORES.length !== 12) problems.push(`Expected 12 shores, found ${SHORES.length}.`);
  islands.forEach((island) => {
    const shore = shoreFor(island.index);
    if (!shore) {
      problems.push(`Island ${island.index + 1} has no shore.`);
      return;
    }
    if (shore.sign !== island.id) problems.push(`Shore ${shore.slot} sign "${shore.sign}" should be "${island.id}".`);
    if (shore.name !== island.name) problems.push(`Shore ${shore.slot} name "${shore.name}" should match the island name "${island.name}".`);
    if (shore.element !== island.element) problems.push(`Shore ${shore.slot} element should be ${island.element}.`);
    if (shore.archipelagoZone && !zoneFor(shore)) problems.push(`Shore ${shore.slot} names zone "${shore.archipelagoZone}", which is not in the archipelago.`);
    const open = released.includes(island.index + 1);
    if (open !== (shore.status === "unlocked")) problems.push(`Shore ${shore.slot} status "${shore.status}" does not match the release list.`);
  });
  return problems;
}
