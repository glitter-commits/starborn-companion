import { islandFor } from "./islandConfig";
import { keepsakeArtUrl } from "./keepsakeArt";
import { CROPS, type CropId, type GardenSave } from "./garden";
import type { BazaarSave } from "./bazaarStore";

export type BazaarCategory = "keepsakes" | "seeds" | "postcards";
export type BazaarProduct = {
  id: string;
  name: string;
  category: BazaarCategory;
  price: number;
  description: string;
  image: string | null;
  cropId?: CropId;
  repeatable: boolean;
};

const gemini = islandFor("gemini");
const keepsakes: BazaarProduct[] = gemini.keepsakes.map((item, index) => ({
  id: item.id,
  name: item.name,
  category: "keepsakes",
  price: index === 0 ? 12 : 14,
  description: "A hand-finished keepsake from Jojo's twin villages.",
  image: keepsakeArtUrl(item.id, "art/keepsakes/"),
  repeatable: false,
}));

const seeds: BazaarProduct[] = CROPS.map((crop) => ({
  id: `seed-${crop.id}`,
  name: `${crop.name} seed packet`,
  category: "seeds",
  price: 3,
  description: `One packet for planting ${crop.name} in Prosperity Gardens.`,
  image: crop.produceIcon,
  cropId: crop.id,
  repeatable: true,
}));

const postcards: BazaarProduct[] = [
  { id: "postcard-aries", name: "Mount Basquiat postcard", category: "postcards", price: 2, description: "A little card from the volcano shore.", image: "art/islands/coin-01.webp", repeatable: false },
  { id: "postcard-taurus", name: "Prosperity Gardens postcard", category: "postcards", price: 2, description: "A little card from the garden shore.", image: "art/islands/coin-02.webp", repeatable: false },
  { id: "postcard-gemini", name: "Jojo's Bazaar postcard", category: "postcards", price: 2, description: "A little card from the lantern-lit market.", image: "art/islands/coin-03.webp", repeatable: false },
];

export const BAZAAR_CATEGORIES: readonly { id: BazaarCategory; label: string }[] = [
  { id: "keepsakes", label: "Keepsakes" },
  { id: "seeds", label: "Seed packets" },
  { id: "postcards", label: "Postcards" },
];

export const BAZAAR_PRODUCTS: readonly BazaarProduct[] = [...keepsakes, ...seeds, ...postcards];

export function productFor(id: string): BazaarProduct | undefined {
  return BAZAAR_PRODUCTS.find((product) => product.id === id);
}

export function isProductOwned(save: BazaarSave, product: BazaarProduct): boolean {
  return !product.repeatable && save.purchases.some((purchase) => purchase.productId === product.id);
}

export function availableSeedPackets(save: BazaarSave, garden: GardenSave, cropId: CropId): number {
  const bought = save.purchases.filter((purchase) => purchase.productId === `seed-${cropId}`).length;
  return Math.max(0, 1 + bought - (garden.seedUse[cropId] ?? 0));
}

export type PurchaseResult =
  | { ok: true; save: BazaarSave }
  | { ok: false; reason: "missing" | "owned" | "funds" | "invalid" };

export function purchaseProduct(
  save: BazaarSave,
  productId: string,
  companionId: string,
  date: string,
  balance: number,
): PurchaseResult {
  const product = productFor(productId);
  if (!product || !/^[\w-]{1,120}$/.test(companionId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isSafeInteger(balance) || balance < 0) {
    return { ok: false, reason: "invalid" };
  }
  if (isProductOwned(save, product)) return { ok: false, reason: "owned" };
  if (balance < product.price) return { ok: false, reason: "funds" };
  const purchaseId = `purchase-${save.purchases.length + 1}`;
  return {
    ok: true,
    save: {
      v: 1,
      purchases: [...save.purchases, { id: purchaseId, companionId, productId, date, shards: product.price }],
    },
  };
}
