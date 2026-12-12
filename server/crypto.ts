/** Tokens, ids, invite codes and hashes for Phase 4A (PHASE-4-SPEC.md section 4.3). */

function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

export function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

/** Random 128-bit id, hex (32 characters). */
export const newId = (): string => randomHex(16);
/** Random 256-bit token, hex (64 characters). */
export const newToken = (): string => randomHex(32);

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return toHex(new Uint8Array(digest));
}

/** Constant-time compare of two hex hashes. */
export function constantTimeEqual(a: string, b: string): boolean {
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i += 1) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** No look-alike characters: no 0/O, 1/I/L. 31 characters, 8 per code, about 40 bits. */
export const INVITE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newInviteCode(): string {
  const chars: string[] = [];
  const limit = 256 - (256 % INVITE_ALPHABET.length);
  while (chars.length < 8) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte < limit && chars.length < 8) chars.push(INVITE_ALPHABET[byte % INVITE_ALPHABET.length]);
    }
  }
  return "STAR-" + chars.slice(0, 4).join("") + "-" + chars.slice(4).join("");
}

/** Accepts "star xxxx xxxx", "STAR-XXXX-XXXX" and similar; null when it cannot be a code. */
export function normaliseInviteCode(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 40) return null;
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = compact.startsWith("STAR") ? compact.slice(4) : compact;
  if (body.length !== 8) return null;
  for (const ch of body) if (!INVITE_ALPHABET.includes(ch)) return null;
  return "STAR-" + body.slice(0, 4) + "-" + body.slice(4);
}

export const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
export const isToken = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
