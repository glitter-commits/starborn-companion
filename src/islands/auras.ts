/**
 * Elemental Room Auras, from the Shop & Economy Bible v2. Collect the three island coins of one element at The Mint
 * and your Starling's room can glow in that element. Nothing is bought: the coins are the key.
 * The choice of which earned aura to wear (or none) is kept on the device under AURA_KEY.
 */
import type { KeyValueStore } from "../storage";
import { loadBazaar, type BazaarSave } from "./bazaarStore";

export type Element = "fire" | "earth" | "air" | "water";
export const AURA_KEY = "starborn.aura.v1";

export const AURAS: readonly { id: Element; name: string; signs: readonly [string, string, string]; line: string }[] = [
  { id: "fire", name: "Fire", signs: ["aries", "leo", "sagittarius"], line: "Warm embers drift up around the room." },
  { id: "earth", name: "Earth", signs: ["taurus", "virgo", "capricorn"], line: "Soft green light and floating leaves settle in." },
  { id: "air", name: "Air", signs: ["gemini", "libra", "aquarius"], line: "A pale breeze of sparkles circles the room." },
  { id: "water", name: "Water", signs: ["cancer", "scorpio", "pisces"], line: "Blue ripples of light wash over the walls." },
];

/** How many of each element's three coins are owned, in AURAS order. */
export function auraProgress(save: BazaarSave): { id: Element; name: string; line: string; owned: number; earned: boolean }[] {
  const have = new Set(save.purchases.map((purchase) => purchase.productId));
  return AURAS.map(({ id, name, line, signs }) => {
    const owned = signs.filter((sign) => have.has("token-" + sign)).length;
    return { id, name, line, owned, earned: owned === 3 };
  });
}

export function earnedAuras(save: BazaarSave): Element[] {
  return auraProgress(save).filter((aura) => aura.earned).map((aura) => aura.id);
}

/** The aura showing in the room: the one chosen if it is still earned, otherwise the first earned. "off" wears none. */
export function wornAura(store: KeyValueStore | null | undefined): Element | null {
  const save = loadBazaar(store ?? null);
  if (!save) return null;
  const earned = earnedAuras(save);
  let choice: string | null = null;
  try { choice = store?.getItem(AURA_KEY) ?? null; } catch { /* storage blocked: fall back to the first earned */ }
  if (choice === "off") return null;
  return earned.find((id) => id === choice) ?? earned[0] ?? null;
}

export function chooseAura(store: KeyValueStore | null | undefined, choice: Element | "off"): void {
  try { store?.setItem(AURA_KEY, choice); } catch { /* storage blocked: the choice just won't stick */ }
}
