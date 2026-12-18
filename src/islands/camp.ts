/**
 * The camp by the volcano on Mount Basquiat (Aries), with the Camping Asset Collection model.
 * A cosy evening routine: each step is a tap, in any order. It starts fresh each night with nothing lost, nothing scored
 * and no penalty. Pure logic plus a small save: no DOM, no network.
 */
import type { KeyValueStore } from "../storage";

export const CAMP_MODEL = "models/camp/camp.glb";
export const CAMP_KEY = "starborn.camp.v1";

export type CampStep = { id: string; label: string; done: string };

export const CAMP_STEPS: readonly CampStep[] = [
  { id: "tent", label: "Pitch the tent", done: "The tent is up on the warm black sand below the ridge." },
  { id: "wood", label: "Gather driftwood", done: "A neat pile of driftwood sits by the fire ring." },
  { id: "fire", label: "Light the campfire", done: "The campfire crackles, a small echo of the volcano's glow." },
  { id: "toast", label: "Toast marshmallows", done: "Golden marshmallows, a little crispy at the edges." },
  { id: "sky", label: "Watch the volcano glow", done: "The peak glows soft orange against the stars." },
];

export type CampSave = { v: 1; day: string | null; done: string[] };

export function emptyCamp(): CampSave {
  return { v: 1, day: null, done: [] };
}

/** Tonight's progress. A save from an earlier night reads as a fresh camp. */
export function campTonight(save: CampSave, today: string): string[] {
  return save.day === today ? save.done : [];
}

export function doStep(save: CampSave, id: string, today: string): CampSave {
  if (!CAMP_STEPS.some((step) => step.id === id)) return save;
  const done = campTonight(save, today);
  if (done.includes(id)) return save;
  return { v: 1, day: today, done: [...done, id] };
}

export function campCosy(save: CampSave, today: string): boolean {
  const done = campTonight(save, today);
  return CAMP_STEPS.every((step) => done.includes(step.id));
}

export function loadCamp(store: KeyValueStore): CampSave {
  try {
    const raw = JSON.parse(store.getItem(CAMP_KEY) ?? "null") as { v?: number; day?: unknown; done?: unknown } | null;
    if (!raw || raw.v !== 1 || typeof raw.day !== "string" || !Array.isArray(raw.done)) return emptyCamp();
    const ids = new Set(CAMP_STEPS.map((step) => step.id));
    return { v: 1, day: raw.day, done: raw.done.filter((id): id is string => typeof id === "string" && ids.has(id)) };
  } catch {
    return emptyCamp();
  }
}

export function saveCamp(store: KeyValueStore, save: CampSave): void {
  try {
    store.setItem(CAMP_KEY, JSON.stringify(save));
  } catch {
    /* Storage full or blocked: the camp still works for this visit. */
  }
}
