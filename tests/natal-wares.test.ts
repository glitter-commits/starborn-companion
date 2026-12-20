import { describe, expect, it } from "vitest";
import { isUnlocked, needLabel, productFor, purchaseProduct } from "../src/islands/bazaar";
import { emptyBazaar, walletWithBazaar } from "../src/islands/bazaarStore";

const buy = (save: ReturnType<typeof emptyBazaar>, id: string, date = "2026-12-19") => ({
  ...save,
  purchases: [...save.purchases, { id: "purchase-" + (save.purchases.length + 1), companionId: "raven", productId: id, date, shards: 16 }],
});
// A Leo Sun (4) with Pisces Rising (11).
const natal = { sun: 4, rising: 11 };

describe("Celestial Transit Charm and Luminous Rising Pin", () => {
  it("the charm needs the Starling's own Sun sign coin", () => {
    const charm = productFor("mint-transit-charm")!;
    expect(charm.price).toBe(12);
    expect(isUnlocked(buy(emptyBazaar(), "token-aries"), charm, natal)).toBe(false);
    expect(isUnlocked(buy(emptyBazaar(), "token-leo"), charm, natal)).toBe(true);
    expect(isUnlocked(buy(emptyBazaar(), "token-leo"), charm)).toBe(false);
    expect(needLabel(charm, natal)).toBe("the Castle Freyjania coin (your Starling's Sun sign)");
    expect(purchaseProduct(emptyBazaar(), "mint-transit-charm", "raven", "2026-12-19", 50, natal)).toEqual({ ok: false, reason: "locked" });
    expect(purchaseProduct(buy(emptyBazaar(), "token-leo"), "mint-transit-charm", "raven", "2026-12-19", 50, natal).ok).toBe(true);
  });

  it("the pin needs the Rising sign coin and costs 8", () => {
    const pin = productFor("pearl-rising-pin")!;
    expect(pin.price).toBe(8);
    expect(isUnlocked(buy(emptyBazaar(), "token-leo"), pin, natal)).toBe(false);
    expect(isUnlocked(buy(emptyBazaar(), "token-pisces"), pin, natal)).toBe(true);
    expect(needLabel(pin, natal)).toContain("Silverfin Lagoon coin");
  });

  it("the charm adds 1 shard to each daily goal reward from the day it was bought", () => {
    const base = { balance: 30, receipts: [
      { id: "a|wallet|earn", date: "2026-12-18", item: "goal", shards: 5, reason: "" },
      { id: "b|wallet|earn", date: "2026-12-19", item: "goal", shards: 5, reason: "" },
      { id: "c|wallet|earn", date: "2026-12-20", item: "goal", shards: 5, reason: "" },
      { id: "c|wallet|bonus", date: "2026-12-20", item: "milestone", shards: 10, reason: "" },
    ] };
    const save = buy(emptyBazaar(), "mint-transit-charm", "2026-12-19");
    const wallet = walletWithBazaar(base, save, "raven");
    expect(wallet.balance).toBe(30 - 16 + 2);
    expect(wallet.receipts.filter((r) => r.id.endsWith("|charm")).map((r) => r.date)).toEqual(["2026-12-19", "2026-12-20"]);
    expect(walletWithBazaar(base, save, "someone-else").balance).toBe(30);
  });
});
