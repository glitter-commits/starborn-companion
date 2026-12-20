/**
 * Outer Shore Portal Pass, from the Shop & Economy Bible v2 (Scout's free pass). Owning the coin of a shore that is
 * not open yet attunes the portal to it. A shore still only opens when it is on the release list (islandRelease.ts);
 * until then an attuned shore gives a glimpse through the portal at Send it with Scout.
 */
import { islandCoins, postcards } from "./bazaar";
import type { BazaarSave } from "./bazaarStore";
import { RELEASED_ISLANDS } from "./islandRelease";

export type PortalPass = { sign: string; island: string; attuned: boolean; glimpse: string; postcardId: string };

/** One entry per shore that is not released yet, in zodiac order. */
export function portalPasses(save: BazaarSave, released: readonly number[] = RELEASED_ISLANDS): PortalPass[] {
  const have = new Set(save.purchases.map((purchase) => purchase.productId));
  return islandCoins.flatMap((coin, index) => released.includes(index + 1) ? [] : [{
    sign: coin.id.slice("token-".length),
    island: coin.name.replace(/ coin$/, ""),
    attuned: have.has(coin.id),
    glimpse: postcards[index].description,
    postcardId: postcards[index].id,
  }]);
}
