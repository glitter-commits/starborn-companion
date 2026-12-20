import { describe, expect, it } from "vitest";
import { INVENTORY_FILTERS, inventoryDetail, type InventoryItem } from "../src/islands/inventory";

const item = (id: string, kind: InventoryItem["kind"], name = id): InventoryItem => ({ id, name, kind, count: 1, icon: null });

describe("Inventory look (20/12/2026 mock-up restyle)", () => {
  it("has one filter pill per kind, in grid order", () => {
    expect(INVENTORY_FILTERS.map((f) => f.kind)).toEqual(["keepsake", "postcard", "seed", "produce", "find"]);
  });

  it("describes real items only, with where they came from", () => {
    expect(inventoryDetail(item("aries-backpack", "keepsake", "Backpack")).meta).toBe("Keepsake · Mount Basquiat");
    expect(inventoryDetail(item("ember-crystal", "find")).text).toContain("Jojo's Bazaar");
    expect(inventoryDetail(item("seed-carrot", "seed")).meta).toBe("Seed packet · Vines by Sage");
    for (const kind of ["keepsake", "postcard", "seed", "produce", "find"] as const) {
      const { meta, text } = inventoryDetail(item("x", kind));
      expect(meta + text).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
});
