/**
 * "Save my Starling": a word-code backup of everything Starborn keeps in this browser.
 *
 * The four-word code never leaves the device. From it we work out two things (PBKDF2, 200,000 rounds):
 * a lookup id the server files the backup under, and a lock key that scrambles the backup (AES-GCM)
 * before it is sent. The server only ever holds the id and the scrambled bytes, so nobody there can read it.
 * Lose the code and the backup cannot be opened, by anyone.
 */
import { apiUrl } from "../apiBase";
import type { KeyValueStore } from "../storage";

export const BACKUP_CODE_KEY = "starborn.backupCode.v1";
/** Keys never copied into a backup: a developer clock and the code itself. */
const SKIP_KEYS = new Set([BACKUP_CODE_KEY]);
/** The developer preview clock key starts with this (spelled out in full it would land in the production bundle). */
const DEV_PREFIX = "starborn.dev";
/** Plain backups above this are refused before sending (the server caps the scrambled size too). */
export const BACKUP_MAX_BYTES = 150_000;
const ROUNDS = 200_000;
const SALT = "starborn-backup-v1";

export type Snapshot = { version: 1; savedAt: string; items: Record<string, string> };

export type ListableStore = KeyValueStore & { length: number; key(index: number): string | null };

/** Every Starborn key in this browser (Starlings, rooms, islands, inventory, phone, friends). */
export function takeSnapshot(store: ListableStore, now: Date): Snapshot {
  const items: Record<string, string> = {};
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (!key || !key.startsWith("starborn.") || key.startsWith(DEV_PREFIX) || SKIP_KEYS.has(key)) continue;
    const value = store.getItem(key);
    if (value !== null) items[key] = value;
  }
  return { version: 1, savedAt: now.toISOString(), items };
}

export function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record.version !== 1 || typeof record.savedAt !== "string") return false;
  if (!record.items || typeof record.items !== "object") return false;
  return Object.entries(record.items).every(([key, item]) => key.startsWith("starborn.") && !key.startsWith(DEV_PREFIX) && !SKIP_KEYS.has(key) && typeof item === "string");
}

/** Put a backup back. Keys the backup has replace this browser's; nothing else is touched. */
export function applySnapshot(store: KeyValueStore, snapshot: Snapshot): number {
  let count = 0;
  for (const [key, value] of Object.entries(snapshot.items)) {
    store.setItem(key, value);
    count += 1;
  }
  return count;
}

export function countStarlings(snapshot: Snapshot): number {
  try {
    const roster = JSON.parse(snapshot.items["starborn.companions.v2"] ?? snapshot.items["starborn.companions.v1"] ?? "null") as { list?: unknown[] } | null;
    return Array.isArray(roster?.list) ? roster.list.length : 0;
  } catch {
    return 0;
  }
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

function fromBase64(text: string): Uint8Array {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** The lookup id (64 hex) and the lock key, both worked out from the tidy code. */
export async function deriveFromCode(code: string): Promise<{ id: string; key: CryptoKey }> {
  const enc = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(SALT), iterations: ROUNDS, hash: "SHA-256" }, base, 512));
  const key = await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]);
  return { id: toHex(bits.slice(32)), key };
}

export async function lock(snapshot: Snapshot, key: CryptoKey): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(snapshot));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
  const out = new Uint8Array(iv.length + sealed.length);
  out.set(iv);
  out.set(sealed, iv.length);
  return toBase64(out);
}

export async function unlock(blob: string, key: CryptoKey): Promise<Snapshot | null> {
  try {
    const bytes = fromBase64(blob);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(plain));
    return isSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;
export type SaveResult = "saved" | "too_big" | "busy" | "failed";
export type RestoreResult = { ok: true; snapshot: Snapshot } | { ok: false; reason: "not_found" | "busy" | "failed" };

export async function saveBackup(code: string, snapshot: Snapshot, doFetch: Fetcher): Promise<SaveResult> {
  if (new TextEncoder().encode(JSON.stringify(snapshot)).length > BACKUP_MAX_BYTES) return "too_big";
  try {
    const { id, key } = await deriveFromCode(code);
    const data = await lock(snapshot, key);
    const response = await doFetch(apiUrl("/api/v1/backup"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, data }),
    });
    if (response.ok) return "saved";
    if (response.status === 413) return "too_big";
    return response.status === 429 || response.status === 503 ? "busy" : "failed";
  } catch {
    return "failed";
  }
}

export async function fetchBackup(code: string, doFetch: Fetcher): Promise<RestoreResult> {
  try {
    const { id, key } = await deriveFromCode(code);
    const response = await doFetch(apiUrl("/api/v1/backup/restore"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (response.status === 404) return { ok: false, reason: "not_found" };
    if (!response.ok) return { ok: false, reason: response.status === 429 || response.status === 503 ? "busy" : "failed" };
    const body = (await response.json()) as { data?: unknown };
    const snapshot = typeof body.data === "string" ? await unlock(body.data, key) : null;
    return snapshot ? { ok: true, snapshot } : { ok: false, reason: "not_found" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
