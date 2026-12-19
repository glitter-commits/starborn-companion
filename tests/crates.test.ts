import { describe, expect, it } from "vitest";
import { purchaseProduct } from "../src/islands/bazaar";
import { emptyBazaar } from "../src/islands/bazaarStore";
import { CRATE_FINDS, CRATE_ID, crateFind, crateFinds } from "../src/islands/crates";

describe("Mystery Tidepool Crate contents", () => {
  it("has twelve finds: four furniture, four rugs, four wall art, all named differently", () => {
    expect(CRATE_FINDS).toHaveLength(12);
    expect(new Set(CRATE_FINDS.map((f) => f.id)).size).toBe(12);
    for (const kind of ["furniture", "rug", "wall art"]) expect(CRATE_FINDS.filter((f) => f.kind === kind)).toHaveLength(4);
  });

  it("a crate always holds the same find, and different crates vary", () => {
    let save = emptyBazaar();
    for (let i = 0; i < 30; i++) {
      const result = purchaseProduct(save, CRATE_ID, "raven", "2026-12-19", 100);
      if (!result.ok) throw new Error("crate should be repeatable");
      save = result.save;
    }
    const first = save.purchases[0];
    expect(crateFind(first)).toBe(crateFind({ ...first }));
    expect(new Set(save.purchases.map((p) => crateFind(p).id)).size).toBeGreaterThan(4);
  });

  it("lists one Starling's finds with counts and ignores other purchases", () => {
    const crate = (id: string, companionId: string) => ({ id, companionId, productId: CRATE_ID, date: "2026-12-19", shards: 10 });
    const save = { ...emptyBazaar(), purchases: [crate("purchase-1", "raven"), crate("purchase-1", "raven"), crate("purchase-2", "wren"),
      { id: "purchase-3", companionId: "raven", productId: "token-leo", date: "2026-12-19", shards: 16 }] };
    const finds = crateFinds(save, "raven");
    expect(finds).toHaveLength(1);
    expect(finds[0].count).toBe(2);
    expect(crateFinds(save, "nobody")).toEqual([]);
  });
});
