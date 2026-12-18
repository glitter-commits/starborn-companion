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
 * 18/12/2026: Aries (Mount Basquiat, camping by the volcano) and Taurus (Prosperity Gardens, the garden) are rolled out.
 */
export const RELEASED_ISLANDS: readonly number[] = [1, 2];

/** True when the island with this zodiac index (0 Aries to 11 Pisces) is on the release list. */
export function isIslandReleased(index: number, released: readonly number[] = RELEASED_ISLANDS): boolean {
  return released.includes(index + 1);
}
