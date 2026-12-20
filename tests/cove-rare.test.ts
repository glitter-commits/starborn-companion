import { describe, expect, it } from "vitest";
import { sellGood, stallPrice, stallStock, STALL_GOODS } from "../src/islands/bazaar";
import { emptyBazaar } from "../src/islands/bazaarStore";
import { emptyGarden } from "../src/islands/garden";
import { coveKey, landRare, RARE_FISH, rareToday, rareWaiting, readCove } from "../src/islands/cove";

const memory = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};

describe("Cherry Cove rare catch of the day", () => {
  it("names one rare fish a day and changes it day to day", () => {
    expect(RARE_FISH).toContain(rareToday("2026-12-19"));
    expect(rareToday("2026-12-19")).toBe(rareToday("2026-12-19"));
    expect(rareToday("2026-12-19")).not.toBe(rareToday("2026-12-20"));
    const week = new Set(Array.from({ length: 7 }, (_, i) => rareToday(`2026-12-${String(14 + i).padStart(2, "0")}`)));
    expect(week.size).toBe(RARE_FISH.length);
  });

  it("can be landed once a day", () => {
    const start = { rare: [] as string[] };
    const landed = landRare(start, "2026-12-19");
    expect(landed.rare).toEqual(["2026-12-19"]);
    expect(rareWaiting(landed, "2026-12-19")).toBe(false);
    expect(landRare(landed, "2026-12-19")).toBe(landed);
    expect(rareWaiting(landed, "2026-12-20")).toBe(true);
  });

  it("loads old cove saves without rare catches, and drops bad dates", () => {
    const store = memory();
    store.setItem(coveKey, JSON.stringify({ shells: [0], catches: [1, 0, 0], chest: false }));
    expect(readCove(store)?.rare).toEqual([]);
    store.setItem(coveKey, JSON.stringify({ shells: [], catches: [0, 0, 0], chest: false, rare: ["2026-12-19", "2026-12-19", "x", 4] }));
    expect(readCove(store)?.rare).toEqual(["2026-12-19"]);
  });

  it("sells at Pearl's stall for more than a crop", () => {
    const rare = STALL_GOODS.find((good) => good.id === "rare-catch")!;
    expect(rare.price).toBeGreaterThan(6);
    const cove = { rare: ["2026-12-18", "2026-12-19"] };
    const camp = { crystals: 0, obsidian: 0 };
    expect(stallStock(emptyBazaar(), emptyGarden(), camp, "rare-catch", cove)).toBe(2);
    expect(stallStock(emptyBazaar(), emptyGarden(), camp, "rare-catch")).toBe(0);
    const sold = sellGood(emptyBazaar(), "rare-catch", "raven", "2026-12-19", emptyGarden(), camp, cove);
    expect(sold.ok && sold.shards).toBe(stallPrice(rare, "2026-12-19"));
    if (sold.ok) expect(stallStock(sold.save, emptyGarden(), camp, "rare-catch", cove)).toBe(1);
  });
});
