/**
 * Painted art for island keepsakes: one 512px WebP with alpha per keepsake id, in public/art/keepsakes/.
 * Pure data and URL maths, no DOM and no network. A keepsake with no entry here has no painted art yet and is
 * simply left out of the strip, so an island can ship with one, two or no pictures.
 */
import { ART_BASE } from "../room/pilot";
import type { Find } from "./islandConfig";

export const KEEPSAKES_BASE = ART_BASE + "keepsakes/";
export const KEEPSAKE_ART_PX = 512;

/** Keepsake ids that have a painted sprite, in zodiac order. The two Pisces keepsakes keep their existing art for now. */
export const KEEPSAKE_ART_IDS: readonly string[] = [
  "aries-backpack",
  "aries-chest",
  "taurus-anzac-biscuits",
  "taurus-greenhouse-seed-cabinet",
  "gemini-ladybug-coin",
  "gemini-palm-tree-coin",
  "cancer-listening-shell",
  "cancer-cosmic-paintbrush",
  "leo-rhinestone-sun-crown",
  "leo-gilded-tarot-deck",
  "virgo-pressed-flower-grimoire",
  "virgo-starverse-encyclopaedia",
  "libra-pocket-saxophone",
  "libra-rose-quartz-music-box",
  "scorpio-black-opal-skeleton-key",
  "scorpio-velvet-batwing-choker",
  "sagittarius-neon-mirror",
  "sagittarius-infinite-atlas",
  "capricorn-ruby-moth-lantern",
  "capricorn-solstice-compass",
  "aquarius-star-static-prism",
  "aquarius-hologram-orrery",
];

const WITH_ART = new Set(KEEPSAKE_ART_IDS);

export function hasKeepsakeArt(id: string): boolean {
  return WITH_ART.has(id);
}

/** The sprite URL for a keepsake id, or null when it has no painted art. */
export function keepsakeArtUrl(id: string, base: string = KEEPSAKES_BASE): string | null {
  return WITH_ART.has(id) ? base + id + ".webp" : null;
}

/** An island's keepsakes that have painted art, with their URLs, in the island's own order. */
export function keepsakeArtFor(keepsakes: readonly Find[], base: string = KEEPSAKES_BASE): { id: string; name: string; url: string }[] {
  const out: { id: string; name: string; url: string }[] = [];
  for (const keepsake of keepsakes) {
    const url = keepsakeArtUrl(keepsake.id, base);
    if (url) out.push({ id: keepsake.id, name: keepsake.name, url });
  }
  return out;
}
