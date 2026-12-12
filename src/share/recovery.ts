/** Recovery code (P4): the card id and owner token together, so a card can be deleted after browser data is cleared. */
export function recoveryCode(entry: { cardId: string; ownerToken: string }): string {
  return "SBR1-" + entry.cardId + "-" + entry.ownerToken;
}

export function parseRecoveryCode(raw: string): { cardId: string; ownerToken: string } | null {
  const compact = raw.trim().toLowerCase().replace(/\s+/g, "");
  const match = /^sbr1-([0-9a-f]{32})-([0-9a-f]{64})$/.exec(compact);
  return match ? { cardId: match[1], ownerToken: match[2] } : null;
}
