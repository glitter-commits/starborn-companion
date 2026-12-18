import { describe, expect, it } from "vitest";
import { emptyGarden, plant } from "../src/islands/garden";
import { availableSeedPackets, purchaseProduct } from "../src/islands/bazaar";
import { BAZAAR_KEY, emptyBazaar, loadBazaar, saveBazaar, walletWithBazaar } from "../src/islands/bazaarStore";

function memoryStore() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe("Jojo's Bazaar", () => {
  it("rejects purchases without enough star-shards and prevents duplicate unique items", () => {
    const empty = emptyBazaar();
    expect(purchaseProduct(empty, "seed-carrot", "raven", "2026-12-19", 2)).toEqual({ ok: false, reason: "funds" });

    const first = purchaseProduct(empty, "postcard-gemini", "raven", "2026-12-19", 2);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(purchaseProduct(first.save, "postcard-gemini", "raven", "2026-12-20", 2)).toEqual({ ok: false, reason: "owned" });
  });

  it("starts with one packet per crop and consumes purchased seed stock when planting", () => {
    let bazaar = emptyBazaar();
    let garden = emptyGarden();
    expect(availableSeedPackets(bazaar, garden, "carrot")).toBe(1);

    const purchased = purchaseProduct(bazaar, "seed-carrot", "raven", "2026-12-19", 3);
    expect(purchased.ok).toBe(true);
    if (!purchased.ok) return;
    bazaar = purchased.save;
    expect(availableSeedPackets(bazaar, garden, "carrot")).toBe(2);

    garden = plant(garden, 0, "carrot", "2026-12-19", availableSeedPackets(bazaar, garden, "carrot"));
    expect(garden.seedUse.carrot).toBe(1);
    expect(availableSeedPackets(bazaar, garden, "carrot")).toBe(1);
  });

  it("persists its ledger and returns null for a malformed save", () => {
    const store = memoryStore();
    const purchase = purchaseProduct(emptyBazaar(), "seed-wheat", "raven", "2026-12-19", 3);
    expect(purchase.ok).toBe(true);
    if (!purchase.ok) return;
    expect(saveBazaar(store, purchase.save)).toBe(true);
    expect(loadBazaar(store)).toEqual(purchase.save);

    store.setItem(BAZAAR_KEY, "{broken");
    expect(loadBazaar(store)).toBeNull();
  });

  it("charges only the selected companion and adds the actual purchase receipt", () => {
    const raven = purchaseProduct(emptyBazaar(), "postcard-gemini", "raven", "2026-12-19", 2);
    expect(raven.ok).toBe(true);
    if (!raven.ok) return;
    const other = purchaseProduct(raven.save, "seed-carrot", "other", "2026-12-19", 3);
    expect(other.ok).toBe(true);
    if (!other.ok) return;

    const wallet = walletWithBazaar(
      { balance: 20, receipts: [{ id: "earn", date: "2026-12-19", item: "Daily earnings", shards: 20, reason: "Earned" }] },
      other.save,
      "raven",
    );
    expect(wallet.balance).toBe(18);
    expect(wallet.receipts).toHaveLength(2);
    expect(wallet.receipts[1]).toMatchObject({
      id: "bazaar|purchase-1",
      item: "postcard-gemini",
      shards: -2,
    });
  });
});
