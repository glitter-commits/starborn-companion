/**
 * The Inventory on Mount Basquiat (Aries opens the Inventory, see ISLAND_UNLOCKS and the shores map).
 * It gathers what the open islands give: keepsakes, produce from the Prosperity Gardens basket, and ember crystals
 * and obsidian shards from the volcano camp's lava cracks. Only what you sell at your Bazaar stall leaves it. Pure logic plus a small save: no DOM, no network.
 */
import type { KeyValueStore } from "../storage";
import type { CampSave } from "./camp";
import type { GardenSave } from "./garden";
import { CROPS } from "./garden";
import { islandFor } from "./islandConfig";
import { keepsakeArtUrl } from "./keepsakeArt";
import { availableSeedPackets, BAZAAR_PRODUCTS, stallStock } from "./bazaar";
import { emptyBazaar, type BazaarSave } from "./bazaarStore";
import { emptyGems, GEMS, type GemSave } from "./gems";

export const INVENTORY_KEY = "starborn.inventory.v1";
export const EMBER_CRYSTAL = { id: "ember-crystal", name: "Ember crystal" } as const;
export const OBSIDIAN_SHARD = { id: "obsidian-shard", name: "Obsidian shard" } as const;

export const KEEPSAKE_FALLBACK_ICON = "icons/phone/star-orb-128.webp";

export type InventorySave = { v: 1; keepsakes: string[] };
export type InventoryKind = "keepsake" | "postcard" | "seed" | "produce" | "find";
export type InventoryItem = { id: string; name: string; kind: InventoryKind; count: number; icon: string | null };

/** Which island's keepsakes an activity gives the first time it is finished. */
export const KEEPSAKE_REWARDS = { harvest: "taurus", firstStoke: "aries" } as const;

export function emptyInventory(): InventorySave {
  return { v: 1, keepsakes: [] };
}

/** Adds an island's two keepsakes, once. */
export function grantKeepsakes(save: InventorySave, islandId: "aries" | "taurus" | "cancer"): InventorySave {
  const ids = islandFor(islandId).keepsakes.map((k) => k.id);
  if (ids.every((id) => save.keepsakes.includes(id))) return save;
  return { v: 1, keepsakes: [...save.keepsakes, ...ids.filter((id) => !save.keepsakes.includes(id))] };
}

function keepsakeName(id: string): string {
  for (const islandId of ["aries", "taurus", "cancer"] as const) {
    const found = islandFor(islandId).keepsakes.find((k) => k.id === id);
    if (found) return found.name;
  }
  return id;
}

/** Everything in the Inventory, keepsakes first, then produce, then finds. Paths are relative to the site root. */
export function inventoryItems(inv: InventorySave, garden: GardenSave, camp: CampSave, bazaar: BazaarSave | null = emptyBazaar(), gems: GemSave = emptyGems()): InventoryItem[] {
  const items: InventoryItem[] = inv.keepsakes.map((id) => ({
    id,
    name: keepsakeName(id),
    kind: "keepsake",
    count: 1,
    icon: keepsakeArtUrl(id, "art/keepsakes/") ?? KEEPSAKE_FALLBACK_ICON,
  }));
  const purchased = new Set((bazaar?.purchases ?? []).map((purchase) => purchase.productId));
  for (const product of BAZAAR_PRODUCTS) {
    if (!purchased.has(product.id) || product.category === "seeds") continue;
    items.push({
      id: product.id,
      name: product.name,
      kind: product.category === "postcards" ? "postcard" : "keepsake",
      count: 1,
      // Wares with no picture of their own (the robe, the charms) show the star orb, never a camp gem.
      icon: product.image ?? KEEPSAKE_FALLBACK_ICON,
    });
  }
  for (const crop of CROPS) {
    const count = bazaar ? availableSeedPackets(bazaar, garden, crop.id) : 0;
    if (count > 0) items.push({ id: `seed-${crop.id}`, name: `${crop.name} seed packet`, kind: "seed", count, icon: crop.produceIcon });
  }
  for (const crop of CROPS) {
    const count = bazaar ? stallStock(bazaar, garden, camp, crop.id) : garden.basket[crop.id] ?? 0;
    if (count > 0) items.push({ id: crop.id, name: crop.name, kind: "produce", count, icon: crop.produceIcon });
  }
  const crystals = bazaar ? stallStock(bazaar, garden, camp, EMBER_CRYSTAL.id) : camp.crystals;
  const obsidian = bazaar ? stallStock(bazaar, garden, camp, OBSIDIAN_SHARD.id) : camp.obsidian;
  if (crystals > 0) items.push({ ...EMBER_CRYSTAL, kind: "find", count: crystals, icon: null });
  if (obsidian > 0) items.push({ ...OBSIDIAN_SHARD, kind: "find", count: obsidian, icon: null });
  for (const gem of GEMS) {
    const count = bazaar ? stallStock(bazaar, garden, camp, gem.id, null, gems) : gems.found[gem.id] ?? 0;
    if (count > 0) items.push({ id: gem.id, name: gem.name, kind: "find", count, icon: null });
  }
  return items;
}

export function loadInventory(store: KeyValueStore): InventorySave {
  try {
    const raw = JSON.parse(store.getItem(INVENTORY_KEY) ?? "null") as { v?: number; keepsakes?: unknown } | null;
    if (!raw || raw.v !== 1 || !Array.isArray(raw.keepsakes)) return emptyInventory();
    const known = new Set(["aries", "taurus", "cancer"].flatMap((id) => islandFor(id as "aries").keepsakes.map((k) => k.id)));
    return { v: 1, keepsakes: [...new Set(raw.keepsakes.filter((id): id is string => typeof id === "string" && known.has(id)))] };
  } catch {
    return emptyInventory();
  }
}

export function saveInventory(store: KeyValueStore, save: InventorySave): void {
  try {
    store.setItem(INVENTORY_KEY, JSON.stringify(save));
  } catch {
    /* Storage full or blocked: the Inventory still shows for this visit. */
  }
}

/** The filter pills, in the order the grid shows the kinds. */
export const INVENTORY_FILTERS: readonly { kind: InventoryKind; label: string }[] = [
  { kind: "keepsake", label: "Keepsakes" },
  { kind: "postcard", label: "Postcards" },
  { kind: "seed", label: "Seeds" },
  { kind: "produce", label: "Produce" },
  { kind: "find", label: "Finds" },
];

/** The detail bar's lines for one item: what it is, where it came from, and what it is for. Real items only. */
export function inventoryDetail(item: InventoryItem): { meta: string; text: string } {
  if (item.kind === "seed") return { meta: "Seed packet · Vines by Sage", text: "Plant it in a garden bed at Prosperity Gardens on Taurus." };
  const product = item.kind === "keepsake" || item.kind === "postcard" ? BAZAAR_PRODUCTS.find((p) => p.id === item.id) : undefined;
  if (product) return { meta: (item.kind === "postcard" ? "Postcard" : "Keepsake") + " · Jojo's Bazaar", text: product.description };
  if (item.kind === "keepsake") {
    const island = (["aries", "taurus", "cancer"] as const).find((id) => islandFor(id).keepsakes.some((k) => k.id === item.id));
    const where = island === "aries" ? "Mount Basquiat" : island === "taurus" ? "Prosperity Gardens" : "Cherry Cove";
    return { meta: "Keepsake · " + where, text: "A keepsake for finishing your first visit to " + where + ". It stays in your Inventory for good." };
  }
  if (item.kind === "produce") return { meta: "Produce · Prosperity Gardens", text: "Picked from your garden. Sell it at your stall in Jojo's Bazaar." };
  if (item.id === EMBER_CRYSTAL.id || item.id === OBSIDIAN_SHARD.id) return { meta: "Camp find · Mount Basquiat", text: "Cracked from the lava rocks at the volcano camp. Sell it at your stall in Jojo's Bazaar." };
  return { meta: "Trail gem · Mount Basquiat", text: "Picked up along the Mount Basquiat trail. Trade it at Pearl's Tidepool Trade." };
}
