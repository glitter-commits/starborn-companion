/**
 * Friends' birth places for the Shared Sky globe, held in memory for this page session only.
 * Filled by the lazy Friends panel after it reads a circle; empty for players who never share.
 */
export type FriendPin = { cardId: string; name: string; label: string; lat: number; lon: number; circle: string };

let pins: FriendPin[] = [];
const listeners = new Set<() => void>();

export function friendPins(): readonly FriendPin[] {
  return pins;
}

export function setFriendPins(next: FriendPin[]): void {
  pins = next;
  for (const listener of listeners) listener();
}

export function onFriendPins(listener: () => void): void {
  listeners.add(listener);
}
