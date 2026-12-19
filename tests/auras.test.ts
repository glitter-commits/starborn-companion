import { describe, expect, it } from "vitest";
import { AURA_KEY, auraProgress, chooseAura, earnedAuras, wornAura } from "../src/islands/auras";
import { BAZAAR_KEY, emptyBazaar } from "../src/islands/bazaarStore";

const withCoins = (...signs: string[]) => ({
  ...emptyBazaar(),
  purchases: signs.map((sign, i) => ({ id: "purchase-" + (i + 1), companionId: "raven", productId: "token-" + sign, date: "2026-12-19", shards: 16 })),
});
const storeWith = (save: unknown) => {
  const items = new Map<string, string>([[BAZAAR_KEY, JSON.stringify(save)]]);
  return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k) };
};

describe("Elemental room auras", () => {
  it("counts coins per element and earns an aura only with all three", () => {
    const save = withCoins("aries", "leo", "cancer");
    expect(auraProgress(save).map((a) => a.owned)).toEqual([2, 0, 0, 1]);
    expect(earnedAuras(save)).toEqual([]);
    expect(earnedAuras(withCoins("aries", "leo", "sagittarius"))).toEqual(["fire"]);
    expect(earnedAuras(withCoins("cancer", "scorpio", "pisces", "gemini", "libra", "aquarius"))).toEqual(["air", "water"]);
  });

  it("wears the first earned aura until another is chosen, and can be taken off", () => {
    const store = storeWith(withCoins("cancer", "scorpio", "pisces", "gemini", "libra", "aquarius"));
    expect(wornAura(store)).toBe("air");
    chooseAura(store, "water");
    expect(wornAura(store)).toBe("water");
    chooseAura(store, "off");
    expect(wornAura(store)).toBeNull();
    expect(store.getItem(AURA_KEY)).toBe("off");
  });

  it("never wears an aura that is not earned", () => {
    const store = storeWith(withCoins("aries", "leo"));
    chooseAura(store, "fire");
    expect(wornAura(store)).toBeNull();
    expect(wornAura(undefined)).toBeNull();
  });
});
