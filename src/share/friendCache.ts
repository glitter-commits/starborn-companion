/**
 * Friends' birth places for the Shared Sky globe, held in memory for this page session only.
 * Filled by the lazy Friends panel after it reads a circle; empty for players who never share.
 * The cards themselves stay beside the pins so a visit can open offline, and disappear with them.
 */
export type FriendPin = { cardId: string; name: string; label: string; lat: number; lon: number; circle: string };

/** The shared card a circle read already returned. Session memory only: nothing new is saved. */
export type CachedFriendCard = {
  cardId: string;
  name: string;
  signs: Record<string, string>;
  chartPositions: Record<string, number>;
  chartVersion: number;
  birthPlace: { label: string; lat: number; lon: number };
  hatchedOn: string;
};

let pins: FriendPin[] = [];
let cards: CachedFriendCard[] = [];
const listeners = new Set<() => void>();

export function friendPins(): readonly FriendPin[] {
  return pins;
}

export function friendCards(): readonly CachedFriendCard[] {
  return cards;
}

export function friendCardById(cardId: string): CachedFriendCard | undefined {
  return cards.find((card) => card.cardId === cardId);
}

export function setFriendPins(next: FriendPin[], nextCards: readonly CachedFriendCard[] = []): void {
  pins = next;
  cards = nextCards.slice();
  for (const listener of listeners) listener();
}

export function onFriendPins(listener: () => void): void {
  listeners.add(listener);
}
