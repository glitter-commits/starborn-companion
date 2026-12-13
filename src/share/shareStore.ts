/**
 * Local share state, starborn.share.v1 (PHASE-4-SPEC.md section 2.4). Validated on load the same way
 * loadRoster validates; a broken value falls back to an empty save. Removing the key removes all
 * local sharing state. Tokens here never leave the device except as Authorization headers.
 */
import type { KeyValueStore } from "../storage";

export const SHARE_KEY = "starborn.share.v1";

export type SharedCircle = { circleId: string; name: string };
export type ShareEntry = {
  cardId: string;
  ownerToken: string;
  shared: boolean;
  chartVersion: number;
  circles: SharedCircle[];
  pendingDelete?: boolean;
  /** "Show in the Starborn gallery" as last sent to the server. Missing means off. */
  showcase?: boolean;
};
export type ShareSave = {
  version: 1;
  cards: Record<string, ShareEntry>;
  createdCircles: Record<string, { creatorToken: string; inviteCode: string }>;
  joinedCircles: SharedCircle[];
  blocked: string[];
};

const HEX32 = /^[0-9a-f]{32}$/;
const HEX64 = /^[0-9a-f]{64}$/;

export function emptyShareSave(): ShareSave {
  return { version: 1, cards: {}, createdCircles: {}, joinedCircles: [], blocked: [] };
}

function isCircle(value: unknown): value is SharedCircle {
  const v = value as Record<string, unknown>;
  return Boolean(v) && typeof v === "object" && typeof v.circleId === "string" && HEX32.test(v.circleId) && typeof v.name === "string";
}

function isEntry(value: unknown): value is ShareEntry {
  const v = value as Record<string, unknown>;
  return (
    Boolean(v) && typeof v === "object" &&
    typeof v.cardId === "string" && HEX32.test(v.cardId) &&
    typeof v.ownerToken === "string" && HEX64.test(v.ownerToken) &&
    typeof v.shared === "boolean" &&
    typeof v.chartVersion === "number" && Number.isInteger(v.chartVersion) && v.chartVersion >= 1 &&
    Array.isArray(v.circles) && v.circles.every(isCircle) &&
    (v.pendingDelete === undefined || typeof v.pendingDelete === "boolean") &&
    (v.showcase === undefined || typeof v.showcase === "boolean")
  );
}

export function parseShareSave(raw: string | null): ShareSave {
  if (!raw) return emptyShareSave();
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (!value || value.version !== 1) return emptyShareSave();
    const save = emptyShareSave();
    if (value.cards && typeof value.cards === "object") {
      for (const [id, entry] of Object.entries(value.cards as Record<string, unknown>)) if (isEntry(entry)) save.cards[id] = entry;
    }
    if (value.createdCircles && typeof value.createdCircles === "object") {
      for (const [id, entry] of Object.entries(value.createdCircles as Record<string, unknown>)) {
        const e = entry as Record<string, unknown>;
        if (HEX32.test(id) && e && typeof e.creatorToken === "string" && HEX64.test(e.creatorToken) && typeof e.inviteCode === "string") {
          save.createdCircles[id] = { creatorToken: e.creatorToken, inviteCode: e.inviteCode };
        }
      }
    }
    if (Array.isArray(value.joinedCircles)) save.joinedCircles = value.joinedCircles.filter(isCircle);
    if (Array.isArray(value.blocked)) save.blocked = value.blocked.filter((id): id is string => typeof id === "string" && HEX32.test(id));
    return save;
  } catch {
    return emptyShareSave();
  }
}

export function loadShareSave(store: KeyValueStore): ShareSave {
  try {
    return parseShareSave(store.getItem(SHARE_KEY));
  } catch {
    return emptyShareSave();
  }
}

export function saveShareSave(store: KeyValueStore, save: ShareSave): boolean {
  try {
    store.setItem(SHARE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/** True when a page load has share work to do (pending deletes, or a card to refresh). */
export function needsMaintenance(save: ShareSave, chartVersion: number): boolean {
  return Object.values(save.cards).some((entry) => entry.pendingDelete || (entry.shared && entry.chartVersion < chartVersion));
}

