import type { KeyValueStore } from "../storage";
import type { Receipt } from "../phone/phoneLife";

export const BAZAAR_KEY = "starborn.bazaar.v1";
export const TRANSIT_CHARM = "mint-transit-charm";
export const RISING_PIN = "pearl-rising-pin";

export type BazaarPurchase = {
  id: string;
  companionId: string;
  productId: string;
  date: string;
  shards: number;
};

/** One good sold from your stall to a visiting Starling. */
export type BazaarSale = {
  id: string;
  companionId: string;
  goodId: string;
  date: string;
  shards: number;
};

/** sales is optional so ledgers saved before the stall opened still load. */
export type BazaarSave = { v: 1; purchases: BazaarPurchase[]; sales?: BazaarSale[] };
export type BazaarWallet = { balance: number; receipts: Receipt[] };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[\w-]{1,120}$/;

export function emptyBazaar(): BazaarSave {
  return { v: 1, purchases: [] };
}

function isPurchase(value: unknown): value is BazaarPurchase {
  if (!value || typeof value !== "object") return false;
  const purchase = value as Record<string, unknown>;
  return typeof purchase.id === "string" && ID.test(purchase.id)
    && typeof purchase.companionId === "string" && ID.test(purchase.companionId)
    && typeof purchase.productId === "string" && ID.test(purchase.productId)
    && typeof purchase.date === "string" && DAY.test(purchase.date)
    && typeof purchase.shards === "number" && Number.isSafeInteger(purchase.shards) && purchase.shards > 0;
}

function isSale(value: unknown): value is BazaarSale {
  if (!value || typeof value !== "object") return false;
  const sale = value as Record<string, unknown>;
  return typeof sale.id === "string" && ID.test(sale.id)
    && typeof sale.companionId === "string" && ID.test(sale.companionId)
    && typeof sale.goodId === "string" && ID.test(sale.goodId)
    && typeof sale.date === "string" && DAY.test(sale.date)
    && typeof sale.shards === "number" && Number.isSafeInteger(sale.shards) && sale.shards > 0;
}

/** A corrupt ledger is not treated as an empty one, so a failed read cannot silently erase purchases. */
export function loadBazaar(store: KeyValueStore | null): BazaarSave | null {
  if (!store) return null;
  try {
    const saved = store.getItem(BAZAAR_KEY);
    if (saved === null) return emptyBazaar();
    const raw = JSON.parse(saved) as { v?: unknown; purchases?: unknown; sales?: unknown };
    if (raw?.v !== 1 || !Array.isArray(raw.purchases) || !raw.purchases.every(isPurchase)) return null;
    if (raw.sales === undefined) return { v: 1, purchases: raw.purchases };
    if (!Array.isArray(raw.sales) || !raw.sales.every(isSale)) return null;
    return { v: 1, purchases: raw.purchases, sales: raw.sales };
  } catch {
    return null;
  }
}

export function saveBazaar(store: KeyValueStore | null, save: BazaarSave): boolean {
  if (!store) return false;
  try {
    store.setItem(BAZAAR_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function walletWithBazaar(wallet: BazaarWallet, save: BazaarSave, companionId: string): BazaarWallet {
  const purchases = save.purchases.filter((purchase) => purchase.companionId === companionId);
  const sales = (save.sales ?? []).filter((sale) => sale.companionId === companionId);
  // Celestial Transit Charm: 1 extra star-shard on every daily goal reward from the day it was bought.
  const charm = purchases.find((purchase) => purchase.productId === TRANSIT_CHARM);
  const boosts: Receipt[] = charm ? wallet.receipts
    .filter((receipt) => receipt.id.endsWith("|wallet|earn") && receipt.date >= charm.date)
    .map((receipt) => ({ id: receipt.id + "|charm", date: receipt.date, item: TRANSIT_CHARM, shards: 1, reason: "Celestial Transit Charm bonus." })) : [];
  const receipts: Receipt[] = [
    ...wallet.receipts,
    ...boosts,
    ...purchases.map((purchase): Receipt => ({
      id: `bazaar|${purchase.id}`,
      date: purchase.date,
      item: purchase.productId,
      shards: -purchase.shards,
      reason: "Bought at Jojo's Bazaar.",
    })),
    ...sales.map((sale): Receipt => ({
      id: `stall|${sale.id}`,
      date: sale.date,
      item: sale.goodId,
      shards: sale.shards,
      reason: "Sold at your Bazaar stall.",
    })),
  ].map((receipt, index) => ({ receipt, index }))
    .sort((a, b) => a.receipt.date.localeCompare(b.receipt.date) || a.index - b.index)
    .map(({ receipt }) => receipt);
  return {
    balance: wallet.balance - purchases.reduce((sum, purchase) => sum + purchase.shards, 0)
      + sales.reduce((sum, sale) => sum + sale.shards, 0) + boosts.length,
    receipts,
  };
}
