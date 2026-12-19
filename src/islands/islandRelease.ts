/**
 * The island release list.
 *
 * Islands open only when they are rolled out, one release at a time. They do not open from a Starling's Sun, Moon or
 * Rising, from the season, or from a goal choice. An island is open on the Islands tab only if its number is in this list.
 *
 * How to roll an island out: add its number to the list below, then commit, review and publish as usual.
 *   1 Aries, 2 Taurus, 3 Gemini, 4 Cancer, 5 Leo, 6 Virgo,
 *   7 Libra, 8 Scorpio, 9 Sagittarius, 10 Capricorn, 11 Aquarius, 12 Pisces.
 *   For example, to roll out the first two islands: export const RELEASED_ISLANDS: readonly number[] = [1, 2];
 * A released island's coin shows in full colour. Every other coin is dimmed. Nothing is named or tappable yet.
 *
 * 19/12/2026: Gemini (Jojo's Bazaar, trading keepsakes, seeds and postcards) joins Aries and Taurus.
 */
export const RELEASED_ISLANDS: readonly number[] = [1, 2, 3, 4];

/**
 * Islands teased as next, by number. Their coin stays closed but wears a big "Opening soon" ribbon on the map.
 * 19/12/2026: Leo (Castle Freyjania) is next.
 */
export const OPENING_SOON_ISLANDS: readonly number[] = [5];

/** True when the island with this zodiac index is teased as opening soon and is not open yet. */
export function isIslandComingNext(index: number, released: readonly number[] = RELEASED_ISLANDS, soon: readonly number[] = OPENING_SOON_ISLANDS): boolean {
  return soon.includes(index + 1) && !released.includes(index + 1);
}

/** True when the island with this zodiac index (0 Aries to 11 Pisces) is on the release list. */
export function isIslandReleased(index: number, released: readonly number[] = RELEASED_ISLANDS): boolean {
  return released.includes(index + 1);
}
