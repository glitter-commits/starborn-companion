import type { KeyValueStore } from "../storage";

/** The one new key for Phase 3A. The companion roster save is never touched by the phone. */
export const PHONE_KEY = "starborn.phone.v1";
export const CALLS_CAP = 20;

export type CallSummary = { id: string; startedAt: string; endedAt: string; summary: string; turns: number };

export type PhoneSave = {
  version: 1;
  /** ISO instant the phone was last opened, per companion id. Drives "new since you last looked". */
  openedAt: Record<string, string>;
  hiddenFeedIds: Record<string, string[]>;
  /** Phase 3C call summaries, per companion id. */
  calls: Record<string, CallSummary[]>;
};

export function emptyPhoneSave(): PhoneSave {
  return { version: 1, openedAt: {}, hiddenFeedIds: {}, calls: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function loadPhone(store: KeyValueStore): PhoneSave {
  let raw: string | null = null;
  try {
    raw = store.getItem(PHONE_KEY);
  } catch {
    return emptyPhoneSave();
  }
  if (!raw) return emptyPhoneSave();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1) return emptyPhoneSave();
    const save = emptyPhoneSave();
    if (isRecord(parsed.openedAt)) {
      for (const [id, iso] of Object.entries(parsed.openedAt)) {
        if (typeof iso === "string" && !Number.isNaN(Date.parse(iso))) save.openedAt[id] = iso;
      }
    }
    if (isRecord(parsed.hiddenFeedIds)) {
      for (const [id, list] of Object.entries(parsed.hiddenFeedIds)) {
        if (Array.isArray(list)) save.hiddenFeedIds[id] = list.filter((item): item is string => typeof item === "string");
      }
    }
    if (isRecord(parsed.calls)) {
      for (const [id, list] of Object.entries(parsed.calls)) {
        if (Array.isArray(list)) save.calls[id] = (list.filter(isRecord) as CallSummary[]).slice(-CALLS_CAP);
      }
    }
    return save;
  } catch {
    return emptyPhoneSave();
  }
}

export function savePhone(store: KeyValueStore, save: PhoneSave): boolean {
  try {
    store.setItem(PHONE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function markOpened(save: PhoneSave, companionId: string, at: Date): PhoneSave {
  return { ...save, openedAt: { ...save.openedAt, [companionId]: at.toISOString() } };
}

/** Used when a companion is let go: their phone data leaves with them. */
export function forgetCompanion(save: PhoneSave, companionId: string): PhoneSave {
  const openedAt = { ...save.openedAt };
  const hiddenFeedIds = { ...save.hiddenFeedIds };
  const calls = { ...save.calls };
  delete openedAt[companionId];
  delete hiddenFeedIds[companionId];
  delete calls[companionId];
  return { version: 1, openedAt, hiddenFeedIds, calls };
}
