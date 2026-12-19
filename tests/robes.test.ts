import { describe, expect, it } from "vitest";
import { BAZAAR_KEY, emptyBazaar } from "../src/islands/bazaarStore";
import { ROBE_ID, ROBE_KEY, ROBE_THEMES, ROBE_TOP, chooseRobe, ownsRobe, robedSprite, robeThemes, tintRobe, wornRobe } from "../src/islands/robes";

const buy = (companionId: string, ...ids: string[]) => ids.map((productId, i) => ({ id: "purchase-" + companionId + "-" + (i + 1), companionId, productId, date: "2026-12-19", shards: 16 }));
const save = (...purchases: ReturnType<typeof buy>[]) => ({ ...emptyBazaar(), purchases: purchases.flat() });
const storeWith = (value: unknown) => {
  const items = new Map<string, string>([[BAZAAR_KEY, JSON.stringify(value)]]);
  return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k) };
};

describe("Zodiac Starling Robe", () => {
  it("has one theme per island coin, each with its own colour", () => {
    expect(ROBE_THEMES.map((t) => t.sign)).toEqual(["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"]);
    expect(new Set(ROBE_THEMES.map((t) => t.colour)).size).toBe(12);
    expect(ROBE_THEMES.every((t) => /^#[0-9a-f]{6}$/.test(t.colour))).toBe(true);
  });

  it("offers themes only to the Starling who bought the robe, one per owned coin", () => {
    const ledger = save(buy("raven", "token-cancer", "token-aries", ROBE_ID));
    expect(ownsRobe(ledger, "raven")).toBe(true);
    expect(ownsRobe(ledger, "wren")).toBe(false);
    expect(robeThemes(ledger, "raven").map((t) => t.sign)).toEqual(["aries", "cancer"]);
    expect(robeThemes(ledger, "wren")).toEqual([]);
  });

  it("wears the first owned theme until another is picked, per Starling, and can be taken off", () => {
    const store = storeWith(save(buy("raven", "token-cancer", "token-aries", ROBE_ID), buy("wren", ROBE_ID)));
    expect(wornRobe(store, "raven")?.sign).toBe("aries");
    chooseRobe(store, "raven", "cancer");
    expect(wornRobe(store, "raven")?.sign).toBe("cancer");
    expect(wornRobe(store, "wren")?.sign).toBe("aries");
    chooseRobe(store, "raven", "off");
    expect(wornRobe(store, "raven")).toBeNull();
    expect(wornRobe(store, "wren")?.sign).toBe("aries");
    expect(JSON.parse(store.getItem(ROBE_KEY)!)).toEqual({ raven: "off" });
  });

  it("never wears a theme whose coin is not owned, and copes with a bad saved pick", () => {
    const store = storeWith(save(buy("raven", "token-leo", ROBE_ID)));
    chooseRobe(store, "raven", "pisces");
    expect(wornRobe(store, "raven")?.sign).toBe("leo");
    store.setItem(ROBE_KEY, "not json");
    expect(wornRobe(store, "raven")?.sign).toBe("leo");
    expect(wornRobe(undefined, "raven")).toBeNull();
    expect(wornRobe(storeWith(save(buy("raven", "token-leo"))), "raven")).toBeNull();
  });

  it("tints only the robe half of the sprite, on painted pixels, and restores the canvas state", () => {
    const calls: string[] = [];
    const ctx = {
      globalCompositeOperation: "source-over", globalAlpha: 1, fillStyle: "#000",
      save: () => void calls.push("save"),
      restore: () => void calls.push("restore"),
      fillRect: (x: number, y: number, w: number, h: number) => void calls.push(["fill", x, y, w, h, ctx.globalCompositeOperation, ctx.fillStyle].join(" ")),
    };
    tintRobe(ctx as never, 200, 400, "#e8552b");
    expect(calls).toEqual(["save", "fill 0 " + 400 * ROBE_TOP + " 200 " + 400 * (1 - ROBE_TOP) + " source-atop #e8552b", "restore"]);
  });
});

describe("robe in the island walks", () => {
  const fakeCanvas = (width = 1, height = 1) => {
    const calls: string[] = [];
    const ctx = {
      globalCompositeOperation: "source-over", globalAlpha: 1, fillStyle: "#000",
      save: () => void calls.push("save"), restore: () => void calls.push("restore"),
      drawImage: () => void calls.push("draw"),
      fillRect: () => void calls.push("tint " + ctx.fillStyle),
    };
    return { width, height, calls, getContext: () => ctx as never };
  };

  it("hands back the shared sprite untouched when no robe is worn", () => {
    const art = fakeCanvas(64, 128);
    expect(robedSprite(art, null, () => fakeCanvas())).toBe(art);
    expect(robedSprite(art, undefined, () => fakeCanvas())).toBe(art);
  });

  it("tints a fresh copy, never the cached sprite", () => {
    const art = fakeCanvas(64, 128);
    const copy = fakeCanvas();
    const out = robedSprite(art, "#2fd3c8", () => copy);
    expect(out).toBe(copy);
    expect([copy.width, copy.height]).toEqual([64, 128]);
    expect(copy.calls).toEqual(["draw", "save", "tint #2fd3c8", "restore"]);
    expect(art.calls).toEqual([]);
  });
});
