import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { emptyGarden, plant } from "../src/islands/garden";
import { BAZAAR_PRODUCTS, STALL_GOODS, WANTED_BONUS, availableSeedPackets, purchaseProduct, sellGood, stallPrice, stallStock, wantedToday } from "../src/islands/bazaar";
import { inventoryItems, emptyInventory } from "../src/islands/inventory";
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

  it("gives each keepsake its own line and does not price everything the same", () => {
    const keepsakes = BAZAAR_PRODUCTS.filter((product) => product.category === "keepsakes" && !product.retired);
    expect(new Set(keepsakes.map((product) => product.description)).size).toBe(keepsakes.length);
    const seeds = BAZAAR_PRODUCTS.filter((product) => product.category === "seeds");
    expect(new Set(seeds.map((product) => product.price)).size).toBeGreaterThan(1);
  });

  it("sells produce and camp finds from the stall, pays the wallet, and takes them out of the Inventory", () => {
    const garden = { ...emptyGarden(), basket: { carrot: 2 } };
    const camp = { crystals: 1, obsidian: 0 };
    const day = "2026-12-19";
    const first = sellGood(emptyBazaar(), "carrot", "raven", day, garden, camp);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const carrot = STALL_GOODS.find((good) => good.id === "carrot")!;
    expect(first.shards).toBe(stallPrice(carrot, day));
    expect(stallStock(first.save, garden, camp, "carrot")).toBe(1);
    expect(sellGood(first.save, "obsidian-shard", "raven", day, garden, camp)).toEqual({ ok: false, reason: "stock" });

    const wallet = walletWithBazaar({ balance: 10, receipts: [] }, first.save, "raven");
    expect(wallet.balance).toBe(10 + first.shards);
    expect(wallet.receipts.at(-1)?.reason).toBe("Sold at your Bazaar stall.");

    const items = inventoryItems(emptyInventory(), garden, { ...camp, v: 1, stokedDay: null, pendingCrack: null } as never, first.save);
    expect(items.find((item) => item.id === "carrot")?.count).toBe(1);
  });

  it("wants one good a day and pays a bonus for it", () => {
    const { good } = wantedToday("2026-12-19");
    expect(stallPrice(good, "2026-12-19")).toBe(good.price + WANTED_BONUS);
    expect(wantedToday("2026-12-19").good.id).toBe(good.id);
  });

  it("keeps sales when buying and loads ledgers saved before the stall", () => {
    const sold = sellGood(emptyBazaar(), "carrot", "raven", "2026-12-19", { ...emptyGarden(), basket: { carrot: 1 } }, { crystals: 0, obsidian: 0 });
    if (!sold.ok) throw new Error("sale failed");
    const bought = purchaseProduct(sold.save, "postcard-gemini", "raven", "2026-12-19", 5);
    expect(bought.ok && bought.save.sales?.length).toBe(1);
    const store = memoryStore();
    store.setItem(BAZAAR_KEY, JSON.stringify({ v: 1, purchases: [] }));
    expect(loadBazaar(store)).toEqual({ v: 1, purchases: [] });
    store.setItem(BAZAAR_KEY, JSON.stringify({ v: 1, purchases: [], sales: [{ id: "x" }] }));
    expect(loadBazaar(store)).toBeNull();
  });
});
it("offers twelve distinct collectible postcards without reusing the map coins", () => {
  const cards = BAZAAR_PRODUCTS.filter(product => product.id.startsWith("postcard-"));
  expect(new Set(cards.map(card => card.id)).size).toBe(12);
  for (const card of cards) {
    expect(card.image).toBe("art/islands/postcards.webp");
    expect(card.repeatable).toBe(false);
  }
});

it("sells the twelve island coins as keepsakes, each with its own picture", () => {
  const coins = BAZAAR_PRODUCTS.filter(product => product.id.startsWith("token-"));
  expect(coins).toHaveLength(12);
  for (const coin of coins) {
    expect(coin.category).toBe("keepsakes");
    expect(coin.repeatable).toBe(false);
    expect(existsSync(path.join("public", coin.image!))).toBe(true);
  }
});

import { SHOPS, keeperLine } from "../src/islands/shops";
import { BAZAAR_PRODUCTS as ALL_WARES, purchaseProduct as buyWare } from "../src/islands/bazaar";
import { emptyBazaar as freshLedger } from "../src/islands/bazaarStore";

describe("island shops and shopkeepers", () => {
  it("gives every shop a keeper and its v2 wares", () => {
    expect(Object.values(SHOPS).map((s) => s.keeper)).toEqual(["Penny Lane", "Sage", "Scout", "Pearl"]);
    const open = ALL_WARES.filter((p) => !p.retired && /^(mint|sage|scout|pearl)-/.test(p.id));
    expect(open.map((p) => p.id)).toHaveLength(11); // 9 v2 wares + Transit Charm + Rising Pin
    expect(ALL_WARES.filter((p) => p.id.startsWith("token-")).every((p) => p.price === 16)).toBe(true);
  });
  it("welcomes first, then chats", () => {
    expect(keeperLine(SHOPS.seeds, false)).toBe(SHOPS.seeds.welcome);
    expect(keeperLine(SHOPS.seeds, true)).toBe(SHOPS.seeds.idle);
  });
  it("locks coin-gated wares until the matching coin is minted", () => {
    expect(buyWare(freshLedger(), "sage-sakura-bonsai", "star-1", "2026-12-19", 50)).toEqual({ ok: false, reason: "locked" });
    const coin = buyWare(freshLedger(), "token-cancer", "star-1", "2026-12-19", 50);
    expect(coin.ok).toBe(true);
    if (coin.ok) expect(buyWare(coin.save, "sage-sakura-bonsai", "star-1", "2026-12-19", 50).ok).toBe(true);
    expect(buyWare(freshLedger(), "pearl-conch-shell", "star-1", "2026-12-19", 50)).toEqual({ ok: false, reason: "missing" });
  });
});
