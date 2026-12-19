/**
 * Crystals and gems scattered along the Mount Basquiat walk (Aries).
 *
 * Each day five of the ten hiding spots hold a gem, picked by the date so the hunt moves around.
 * Walk up to a gem and pick it up: it is gone for the rest of the day and back the next.
 * Found gems go to the Inventory and can be traded for star-shards at Pearl's Tidepool Trade.
 * Gentle by design: nothing expires, nothing is lost, there is no timer. Pure logic plus a small save.
 */
import type { KeyValueStore } from "../storage";

export const GEMS_KEY = "starborn.gems.v1";
/** How many spots hold a gem each day. */
export const GEMS_PER_DAY = 5;

export type Gem = { id: string; name: string; model: string; price: number; glow: number };

/** Prices are in star-shards at the Tidepool Trade. Rarer stones fetch a little more. */
export const GEMS: readonly Gem[] = [
  { id: "gem-amethyst", name: "Amethyst", model: "models/camp/gems/amethyst.glb", price: 2, glow: 0xb68cff },
  { id: "gem-turquoise", name: "Turquoise", model: "models/camp/gems/turquoise.glb", price: 2, glow: 0x4fd8d0 },
  { id: "gem-green-jade", name: "Green jade", model: "models/camp/gems/green-jade.glb", price: 2, glow: 0x6fd68a },
  { id: "gem-banded-agate", name: "Banded agate", model: "models/camp/gems/banded-agate.glb", price: 2, glow: 0xe8a868 },
  { id: "gem-black-obsidian", name: "Black obsidian", model: "models/camp/gems/black-obsidian.glb", price: 2, glow: 0x9a8cff },
  { id: "gem-malachite", name: "Malachite", model: "models/camp/gems/malachite.glb", price: 3, glow: 0x3fc27a },
  { id: "gem-rhodochrosite", name: "Rhodochrosite", model: "models/camp/gems/rhodochrosite.glb", price: 3, glow: 0xff8fb4 },
  { id: "gem-labradorite", name: "Labradorite", model: "models/camp/gems/labradorite.glb", price: 3, glow: 0x7fb6ff },
  { id: "gem-rainbow-obsidian", name: "Rainbow obsidian", model: "models/camp/gems/rainbow-obsidian.glb", price: 4, glow: 0xffd36b },
  { id: "gem-opal", name: "Opal", model: "models/camp/gems/opal.glb", price: 4, glow: 0xe6d6ff },
];

/** Hiding spots on the walkable trail, clear of the activity stops and the crater lookout. */
export const GEM_SPOTS: readonly { id: string; x: number; z: number }[] = [
  { id: "ledge-west", x: -2.2, z: 3.4 },
  { id: "fire-side", x: -2.3, z: 2.3 },
  { id: "tent-path", x: 1.3, z: 2.0 },
  { id: "ledge-east", x: 3.4, z: 3.6 },
  { id: "trail-foot", x: 3.9, z: 0.9 },
  { id: "glow-stones", x: 4.2, z: -0.3 },
  { id: "mid-climb", x: 3.85, z: -2.85 },
  { id: "rim-east", x: 6.3, z: -4.6 },
  { id: "rim-west", x: 1.0, z: -5.5 },
  { id: "rim-far", x: 6.9, z: -8.6 },
];

export type GemSave = {
  v: 1;
  /** The day `picked` belongs to. Spots picked on an earlier day are back. */
  day: string | null;
  picked: string[];
  /** Every gem ever found, by gem id. Only selling at the stall takes them out (as recorded sales). */
  found: Record<string, number>;
};

export function emptyGems(): GemSave {
  return { v: 1, day: null, picked: [], found: {} };
}

function dayNumber(date: string): number {
  return Math.floor(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86400000);
}

/** A small seeded shuffle so every player sees the same spots and gems on the same day. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = (seed * 2654435761) >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export type GemDrop = { spot: string; x: number; z: number; gem: Gem };

/** Today's gems: GEMS_PER_DAY spots, each with a gem. The same all day for everyone. */
export function gemsToday(date: string): GemDrop[] {
  const n = Math.abs(dayNumber(date));
  const spots = shuffled(GEM_SPOTS, n).slice(0, GEMS_PER_DAY);
  const gems = shuffled(GEMS, n + 7);
  return spots.map((spot, i) => ({ spot: spot.id, x: spot.x, z: spot.z, gem: gems[i % gems.length]! }));
}

export function pickedToday(save: GemSave, today: string): string[] {
  return save.day === today ? save.picked : [];
}

/** Today's gems not picked up yet. */
export function gemsWaiting(save: GemSave, today: string): GemDrop[] {
  const picked = new Set(pickedToday(save, today));
  return gemsToday(today).filter((drop) => !picked.has(drop.spot));
}

/** Picks up the gem at a spot, once a day. A spot with no gem today, or already picked, changes nothing. */
export function pickGem(save: GemSave, spot: string, today: string): { save: GemSave; gem: Gem | null } {
  const drop = gemsWaiting(save, today).find((entry) => entry.spot === spot);
  if (!drop) return { save, gem: null };
  return {
    gem: drop.gem,
    save: {
      v: 1,
      day: today,
      picked: [...pickedToday(save, today), spot],
      found: { ...save.found, [drop.gem.id]: (save.found[drop.gem.id] ?? 0) + 1 },
    },
  };
}

export function gemFor(id: string): Gem | undefined {
  return GEMS.find((gem) => gem.id === id);
}

export function loadGems(store: KeyValueStore | null): GemSave {
  if (!store) return emptyGems();
  try {
    const raw = JSON.parse(store.getItem(GEMS_KEY) ?? "null") as Record<string, unknown> | null;
    if (!raw || raw.v !== 1) return emptyGems();
    const day = typeof raw.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.day) ? raw.day : null;
    const spots = new Set(GEM_SPOTS.map((spot) => spot.id));
    const picked = day && Array.isArray(raw.picked) ? [...new Set(raw.picked.filter((id): id is string => typeof id === "string" && spots.has(id)))] : [];
    const found: Record<string, number> = {};
    const rawFound = raw.found && typeof raw.found === "object" ? raw.found as Record<string, unknown> : {};
    for (const gem of GEMS) {
      const count = rawFound[gem.id];
      if (typeof count === "number" && count > 0) found[gem.id] = Math.trunc(count);
    }
    return { v: 1, day, picked, found };
  } catch {
    return emptyGems();
  }
}

export function saveGems(store: KeyValueStore | null, save: GemSave): void {
  if (!store) return;
  try {
    store.setItem(GEMS_KEY, JSON.stringify(save));
  } catch {
    /* Storage full or blocked: the gems still show for this visit. */
  }
}
