/** Stable 32-bit mix. Same id and local date always pick the same story. */
export function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function pickIndex(seedKey: string, length: number): number {
  if (length <= 0) return 0;
  return hashString(seedKey) % length;
}
