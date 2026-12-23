/**
 * The volcano camp on Mount Basquiat (Aries), with the Camping Asset Collection model on black volcanic rock.
 *
 * - Lava-glow campfire: stoke it once a night. Its flame takes the colour of the Moon sign's element tonight.
 * - Toast marshmallows on the lava: pull one out at the right moment for golden, or leave it for charcoal (for laughs).
 * - Ember crystal hunt: a fire stoked one night cools into a lava crack by the next day. Open it for an ember crystal.
 *   Every third crack also holds an obsidian shard, kept as a rare Inventory find.
 * - Stargazing from the crater rim: tonight's real Moon phase and sign, and any planets in retrograde.
 *
 * Nothing is scored against the player, nothing is lost and there is no penalty. Pure logic plus a small save.
 */
import { isRetrograde, tropicalLongitude, type BodyName } from "../chart";
import type { KeyValueStore } from "../storage";
import { lunarPhase } from "./skyCalendar";

export const CAMP_MODEL = "models/camp/camp.glb";
export const CRYSTAL_MODEL = "models/camp/crystals.glb";
/** Banded agate keepsake centrepiece beside the camp crystal pack. */
export const AGATE_MODEL = "models/camp/crystal_banded_agate.glb";
/** Six crystal clusters (silver, gold, clear, blue, purple, green) that line the climb and the lava plain. */
export const CLIMB_CRYSTALS = "models/camp/climb-crystals.glb";
export const VOLCANO_ART = "art/islands/aries-volcano.webp";
/** The night sky behind the stargazing block (from Jungle Jim's deep space skybox, CC BY 4.0). */
export const CRATER_SKY = "art/islands/crater-sky.webp";
export const CAMP_KEY = "starborn.camp.v1";
/** Every third ember crystal crack also holds an obsidian shard. */
export const OBSIDIAN_EVERY = 3;
/** Material names in camp.glb for the flame, tinted to tonight's colour. */
export const FLAME_MATERIALS: readonly string[] = ["mat12", "mat14"];

export type CampSave = {
  v: 1;
  /** The night the fire was last stoked. */
  stokedDay: string | null;
  /** A stoked night whose crack has not been opened yet. It is ready the day after. */
  pendingCrack: string | null;
  crystals: number;
  obsidian: number;
  cracks: number;
  golden: number;
  charcoal: number;
};

export function emptyCamp(): CampSave {
  return { v: 1, stokedDay: null, pendingCrack: null, crystals: 0, obsidian: 0, cracks: 0, golden: 0, charcoal: 0 };
}

export function stokedTonight(save: CampSave, today: string): boolean {
  return save.stokedDay === today;
}

export function stoke(save: CampSave, today: string): CampSave {
  if (stokedTonight(save, today)) return save;
  return { ...save, stokedDay: today, pendingCrack: save.pendingCrack ?? today };
}

export function crackReady(save: CampSave, today: string): boolean {
  return save.pendingCrack !== null && save.pendingCrack < today;
}

/** Opens a ready crack: one ember crystal, and an obsidian shard on every third. */
export function openCrack(save: CampSave, today: string): { save: CampSave; obsidian: boolean } {
  if (!crackReady(save, today)) return { save, obsidian: false };
  const cracks = save.cracks + 1;
  const obsidian = cracks % OBSIDIAN_EVERY === 0;
  return { save: { ...save, pendingCrack: null, cracks, crystals: save.crystals + 1, obsidian: save.obsidian + (obsidian ? 1 : 0) }, obsidian };
}

export type Toast = "pale" | "golden" | "charcoal";

/** How long a marshmallow takes to go from raw to charcoal over the lava, in milliseconds. */
export const TOAST_MS = 3200;
/** progress runs from 0 (just in) to 1 (charcoal). The golden window sits in between. */
export function toastResult(progress: number): Toast {
  if (progress < 0.55) return "pale";
  if (progress <= 0.82) return "golden";
  return "charcoal";
}

export function recordToast(save: CampSave, toast: Toast): CampSave {
  if (toast === "golden") return { ...save, golden: save.golden + 1 };
  if (toast === "charcoal") return { ...save, charcoal: save.charcoal + 1 };
  return save;
}

const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const ELEMENTS = ["fire", "earth", "air", "water"] as const;
export type Element = (typeof ELEMENTS)[number];

/** Flame colours by the Moon sign's element. */
export const FLAME: Record<Element, { colour: string; name: string }> = {
  fire: { colour: "#ff7a2f", name: "ember orange" },
  earth: { colour: "#e8b04a", name: "copper gold" },
  air: { colour: "#b79cff", name: "pale violet" },
  water: { colour: "#3fc6c0", name: "sea-glass teal" },
};

export type CampSky = { moonSign: string; element: Element; phase: string; retrograde: string[] };

const RETRO_BODIES: readonly BodyName[] = ["Mercury", "Venus", "Mars", "Jupiter", "Saturn"];

/** Tonight's sky from the real ephemeris. `longitude` and `retro` are for tests. */
export function campSky(
  at: Date,
  longitude: (body: BodyName, date: Date) => number = tropicalLongitude,
  retro: (body: BodyName, date: Date) => boolean = isRetrograde,
): CampSky {
  const moon = longitude("Moon", at);
  const sign = Math.floor((((moon % 360) + 360) % 360) / 30);
  return {
    moonSign: SIGNS[sign]!,
    element: ELEMENTS[sign % 4]!,
    phase: lunarPhase(longitude("Sun", at), moon).name,
    retrograde: RETRO_BODIES.filter((body) => retro(body, at)),
  };
}

export function loadCamp(store: KeyValueStore): CampSave {
  try {
    const raw = JSON.parse(store.getItem(CAMP_KEY) ?? "null") as Record<string, unknown> | null;
    if (!raw || raw.v !== 1) return emptyCamp();
    const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const n = (v: unknown) => (typeof v === "number" && v > 0 ? Math.trunc(v) : 0);
    // Saves from the first camp (a nightly checklist) carry only crystals: they read as a fresh fire with the crystals kept.
    return {
      v: 1,
      stokedDay: day(raw.stokedDay),
      pendingCrack: day(raw.pendingCrack),
      crystals: n(raw.crystals),
      obsidian: n(raw.obsidian),
      cracks: n(raw.cracks),
      golden: n(raw.golden),
      charcoal: n(raw.charcoal),
    };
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
