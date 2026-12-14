import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AVATAR_KEY, loadAvatarPrefs } from "../src/room/avatarStore";
import { PILOT_SIGNS } from "../src/room/pilot";
import { SHADE_HINT, SHADE_ROLE } from "../src/room/roomCopy";

describe("Follow-up: the dead Rising shade option is gone, outfits and saved shades stay", () => {
  it("offers shade swatches for Sun and Moon only, with no Aura and charm label", () => {
    const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");
    expect(view).not.toContain('{ role: "rising", sign: scene.look.rising }');
    // The rows follow the chosen Body and Head signs (see shadeGroups.ts), not always the Sun and Moon.
    expect(view).toContain("shadeGroupsFor(liveLook())");
    expect(view).not.toContain('{ role: "sun", sign: scene.look.sun }');
    expect(Object.keys(SHADE_ROLE)).toEqual(["sun", "moon"]);
    expect(SHADE_HINT).not.toContain("each element");
  });

  it("still loads an old save whose shades include the Rising element's shade", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    store.set(AVATAR_KEY, JSON.stringify({ version: 1, shades: { fire: 1, earth: 2, air: 1, water: 2 }, charms: { 10: "7.1" }, risingShade: 2 }));
    expect(() => loadAvatarPrefs(storage as unknown as Storage)).not.toThrow();
    expect(loadAvatarPrefs(storage as unknown as Storage).shades).toEqual({ fire: 1, earth: 2, air: 1, water: 2 });
    expect(loadAvatarPrefs(storage as unknown as Storage).charms[10]).toBe("7.1");
  });

  it("keeps all 12 painted Sun-sign outfits and the wardrobe preview under Body", () => {
    for (const sun of PILOT_SIGNS) expect(existsSync(path.resolve("public/art/items/outfits/outfit-" + sun + "-standing.webp")), sun).toBe(true);
    const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");
    expect(view).toContain('el("figure", "outfit-preview")');
    expect(view).toContain("outfitUrl(PILOT_SIGNS[bodyIndex()]!)");
  });
});
