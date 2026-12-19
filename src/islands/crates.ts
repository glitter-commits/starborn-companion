/**
 * What is inside a Mystery Tidepool Crate (Shop & Economy Bible v2: "a random piece of painted room furniture,
 * rug, or wall art"). Each crate's find is worked out from its own purchase record, so it never changes on reload
 * and needs no extra save data. There is no room art for these yet: they are collected by name for now.
 */
import type { BazaarPurchase, BazaarSave } from "./bazaarStore";

export const CRATE_ID = "pearl-mystery-crate";
export type CrateFind = { id: string; name: string; kind: "furniture" | "rug" | "wall art" };

export const CRATE_FINDS: readonly CrateFind[] = [
  { id: "driftwood-stool", name: "Driftwood Stool", kind: "furniture" },
  { id: "sea-glass-lamp", name: "Sea-Glass Lamp", kind: "furniture" },
  { id: "shell-inlay-side-table", name: "Shell-Inlay Side Table", kind: "furniture" },
  { id: "rope-hammock-chair", name: "Rope Hammock Chair", kind: "furniture" },
  { id: "tidepool-rug", name: "Tidepool Blue Rug", kind: "rug" },
  { id: "sunset-stripe-rug", name: "Sunset Stripe Rug", kind: "rug" },
  { id: "starfish-round-rug", name: "Starfish Round Rug", kind: "rug" },
  { id: "moonlit-wave-rug", name: "Moonlit Wave Rug", kind: "rug" },
  { id: "twelve-shores-chart", name: "Twelve Shores Sea Chart", kind: "wall art" },
  { id: "pressed-kelp-frame", name: "Pressed Kelp Frame", kind: "wall art" },
  { id: "lantern-bridge-painting", name: "Lantern Bridge Painting", kind: "wall art" },
  { id: "constellation-tapestry", name: "Constellation Tapestry", kind: "wall art" },
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The find inside one crate. The same purchase always holds the same thing. */
export function crateFind(purchase: BazaarPurchase): CrateFind {
  return CRATE_FINDS[hash(purchase.id + "|" + purchase.companionId + "|" + purchase.date) % CRATE_FINDS.length];
}

/** Everything this Starling has found in crates, oldest first, with how many of each. */
export function crateFinds(save: BazaarSave, companionId: string): { find: CrateFind; count: number }[] {
  const counts = new Map<CrateFind, number>();
  for (const purchase of save.purchases) {
    if (purchase.productId !== CRATE_ID || purchase.companionId !== companionId) continue;
    const find = crateFind(purchase);
    counts.set(find, (counts.get(find) ?? 0) + 1);
  }
  return [...counts].map(([find, count]) => ({ find, count }));
}
