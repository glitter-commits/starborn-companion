/**
 * The Prosperity Gardens plots on Taurus (starborn-garden-crops.json, CozyHarvest crops).
 *
 * Care is guilt-free. A crop never dies and nothing is ever taken away. A crop left dry for a few days shows its withered
 * model as a gentle visual nudge; one water brings it straight back at the same growth stage. Ready crops wait as long as
 * they like. Watering on a new day grows a crop one stage. Pure logic plus a small save: no DOM, no network.
 */
import cropsJson from "../data/starborn-garden-crops.json";
import type { KeyValueStore } from "../storage";

export type CropId = "cabbage" | "carrot" | "pumpkin" | "tomato" | "wheat";
export type Crop = {
  id: CropId;
  name: string;
  elementAffinity: string;
  zodiacNotes: string;
  produceIcon: string;
  witheredModel: string;
  stages: string[];
  captions: { planted: string; growing: string; withered: string; harvestReady: string };
};

type CropsFile = { careRules: { guiltFreeCare: boolean; noCropDeathOrPenalty: boolean }; models: { planted: string; soilPlot: string; mushrooms: string; backdrop: string; well: string; cottage: string; cookies: string; inside: string; cake: string }; crops: Crop[] };
const FILE = cropsJson as CropsFile;

export const CROPS: readonly Crop[] = FILE.crops;
export const PLANTED_MODEL = FILE.models.planted;
export const SOIL_MODEL = FILE.models.soilPlot;
/** The meadow behind the plots, and the mushroom patch that sits in an empty bed. */
export const BACKDROP_MODEL = FILE.models.backdrop;
export const MUSHROOM_MODEL = FILE.models.mushrooms;
/** The stone well the watering can fills from, the cottage, and a plate of tea treats. */
export const WELL_MODEL = FILE.models.well;
export const COTTAGE_MODEL = FILE.models.cottage;
export const COOKIE_MODEL = FILE.models.cookies;
export const INSIDE_MODEL = FILE.models.inside;
export const CAKE_MODEL = FILE.models.cake;
export const CARE_RULES = FILE.careRules;

export const GARDEN_KEY = "starborn.garden.v1";
/** Old saves with four plots load with an empty fifth. */
export const PLOT_COUNT = 5;
/** Stage 0 is freshly planted; stage 5 is ready to harvest. */
export const READY_STAGE = 5;
/** Days without water before the withered look shows. Visual only. */
export const DRY_DAYS = 3;

export type Plot = { crop: CropId | null; stage: number; plantedDay: string | null; wateredDay: string | null };
export type GardenSave = { v: 1; plots: Plot[]; basket: Partial<Record<CropId, number>>; seedUse: Partial<Record<CropId, number>> };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function emptyPlot(): Plot {
  return { crop: null, stage: 0, plantedDay: null, wateredDay: null };
}

export function emptyGarden(): GardenSave {
  return { v: 1, plots: Array.from({ length: PLOT_COUNT }, emptyPlot), basket: {}, seedUse: {} };
}

export function cropFor(id: string | null): Crop | undefined {
  return CROPS.find((crop) => crop.id === id);
}

/** The local calendar day, YYYY-MM-DD. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map((day) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)));
  return Math.round((b! - a!) / 86_400_000);
}

export type PlotState = "empty" | "planted" | "growing" | "withered" | "ready";

export function plotState(plot: Plot, today: string): PlotState {
  if (!plot.crop) return "empty";
  if (plot.stage >= READY_STAGE) return "ready";
  const last = plot.wateredDay ?? plot.plantedDay;
  if (last && daysBetween(last, today) >= DRY_DAYS) return "withered";
  return plot.stage === 0 ? "planted" : "growing";
}

export type PlotView = {
  state: PlotState;
  crop?: Crop;
  /** The model to show: the stage, the withered look, the freshly planted mound, or the empty soil plot. */
  model: string;
  caption: string;
  canWater: boolean;
  canHarvest: boolean;
};

export function plotView(plot: Plot, today: string): PlotView {
  const state = plotState(plot, today);
  const crop = cropFor(plot.crop);
  if (state === "empty" || !crop) return { state: "empty", model: MUSHROOM_MODEL, caption: "", canWater: false, canHarvest: false };
  const model = state === "withered" ? crop.witheredModel : plot.stage === 0 ? PLANTED_MODEL : crop.stages[plot.stage - 1]!;
  const caption = state === "withered" ? crop.captions.withered : state === "ready" ? crop.captions.harvestReady : state === "planted" ? crop.captions.planted : crop.captions.growing;
  return { state, crop, model, caption, canWater: state !== "ready" && plot.wateredDay !== today, canHarvest: state === "ready" };
}

function withPlot(save: GardenSave, index: number, plot: Plot): GardenSave {
  return { ...save, plots: save.plots.map((old, i) => (i === index ? plot : old)) };
}

export function plant(save: GardenSave, index: number, crop: CropId, today: string, availableSeeds: number): GardenSave {
  const plot = save.plots[index];
  if (!plot || plot.crop || !cropFor(crop) || !Number.isSafeInteger(availableSeeds) || availableSeeds < 1) return save;
  return {
    ...withPlot(save, index, { crop, stage: 0, plantedDay: today, wateredDay: null }),
    seedUse: { ...save.seedUse, [crop]: (save.seedUse[crop] ?? 0) + 1 },
  };
}

/** One water a day. A withered crop is revived at the stage it was at; otherwise the crop grows one stage. */
export function water(save: GardenSave, index: number, today: string): GardenSave {
  const plot = save.plots[index];
  if (!plot) return save;
  const view = plotView(plot, today);
  if (!view.canWater) return save;
  const stage = view.state === "withered" ? plot.stage : Math.min(READY_STAGE, plot.stage + 1);
  return withPlot(save, index, { ...plot, stage, wateredDay: today });
}

export function harvest(save: GardenSave, index: number, today: string): GardenSave {
  const plot = save.plots[index];
  if (!plot || !plot.crop || !plotView(plot, today).canHarvest) return save;
  const basket = { ...save.basket, [plot.crop]: (save.basket[plot.crop] ?? 0) + 1 };
  return { ...withPlot(save, index, emptyPlot()), basket };
}

function cleanPlot(value: unknown): Plot {
  if (!value || typeof value !== "object") return emptyPlot();
  const raw = value as Record<string, unknown>;
  const crop = typeof raw.crop === "string" && cropFor(raw.crop) ? (raw.crop as CropId) : null;
  if (!crop) return emptyPlot();
  const stage = typeof raw.stage === "number" ? Math.max(0, Math.min(READY_STAGE, Math.trunc(raw.stage))) : 0;
  const day = (v: unknown) => (typeof v === "string" && DAY.test(v) ? v : null);
  return { crop, stage, plantedDay: day(raw.plantedDay), wateredDay: day(raw.wateredDay) };
}

export function loadGarden(store: KeyValueStore): GardenSave {
  try {
    const raw = JSON.parse(store.getItem(GARDEN_KEY) ?? "null") as { v?: number; plots?: unknown[]; basket?: Record<string, unknown>; seedUse?: Record<string, unknown> } | null;
    if (!raw || raw.v !== 1) return emptyGarden();
    const plots = Array.from({ length: PLOT_COUNT }, (_, i) => cleanPlot(raw.plots?.[i]));
    const basket: GardenSave["basket"] = {};
    for (const crop of CROPS) {
      const n = raw.basket?.[crop.id];
      if (typeof n === "number" && n > 0) basket[crop.id] = Math.trunc(n);
    }
    const seedUse: GardenSave["seedUse"] = {};
    for (const crop of CROPS) {
      const n = raw.seedUse?.[crop.id];
      if (typeof n === "number" && Number.isSafeInteger(n) && n > 0) seedUse[crop.id] = n;
    }
    return { v: 1, plots, basket, seedUse };
  } catch {
    return emptyGarden();
  }
}

export function saveGarden(store: KeyValueStore, save: GardenSave): boolean {
  try {
    store.setItem(GARDEN_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}
