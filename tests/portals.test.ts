import { describe, expect, it } from "vitest";
import { emptyBazaar } from "../src/islands/bazaarStore";
import { portalPasses } from "../src/islands/portals";

const withCoins = (...signs: string[]) => ({
  ...emptyBazaar(),
  purchases: signs.map((sign, i) => ({ id: "purchase-" + (i + 1), companionId: "raven", productId: "token-" + sign, date: "2026-12-19", shards: 16 })),
});

describe("Outer Shore Portal Pass", () => {
  it("lists only the shores that are not open yet", () => {
    const passes = portalPasses(emptyBazaar(), [1, 2, 3, 4]);
    expect(passes.map((pass) => pass.sign)).toEqual(["leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"]);
    expect(passes.every((pass) => !pass.attuned)).toBe(true);
    expect(passes[0].island).toBe("Castle Freyjania");
  });

  it("attunes a locked shore when its coin is owned, and ignores coins for open shores", () => {
    const passes = portalPasses(withCoins("leo", "aries", "pisces"), [1, 2, 3, 4]);
    expect(passes.filter((pass) => pass.attuned).map((pass) => pass.sign)).toEqual(["leo", "pisces"]);
    expect(passes[0].postcardId).toBe("postcard-leo");
    expect(passes[0].glimpse).toContain("golden domes");
  });

  it("drops a shore from the list once it is released", () => {
    expect(portalPasses(withCoins("leo"), [1, 2, 3, 4, 5]).some((pass) => pass.sign === "leo")).toBe(false);
  });
});
