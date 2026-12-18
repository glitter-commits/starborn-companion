import type { KeyValueStore } from "../storage";
import type { MicChoice } from "./callMic";

/**
 * Phase 3C's own save. It is a separate key on purpose: `starborn.companions.v2` and
 * `starborn.phone.v1` are never read for writing here, so older saves and older builds keep working
 * and removing this key undoes the whole feature's data. Only short summaries are kept, never audio
 * and never the full transcript.
 */
export const CALL_KEY = "starborn.call.v1";
export const CALLS_PER_COMPANION = 20;

export const RESUME_TOPICS = {
  sky: "Back to the sky",
  goal: "How’s your goal going?",
  dayStory: "More from your diary",
  gossip: "Any more gossip?",
} as const;
export type ResumeTopic = keyof typeof RESUME_TOPICS;
export type CallEntry = { id: string; date: string; startedAt: string; endedAt: string; summary: string; turns: number; topic?: ResumeTopic };

export type CallSettings = { mic: MicChoice; voice: boolean };

export type CallSave = {
  openings?: Record<string, number>;
  version: 1;
  settings: CallSettings;
  calls: Record<string, CallEntry[]>;
};

export function emptyCallSave(): CallSave {
  return { version: 1, settings: { mic: "ask", voice: true }, calls: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isEntry(value: unknown): value is CallEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.date) &&
    typeof value.startedAt === "string" &&
    typeof value.endedAt === "string" &&
    typeof value.summary === "string" &&
    typeof value.turns === "number"
  );
}

export function loadCall(store: KeyValueStore): CallSave {
  try {
    const raw = store.getItem(CALL_KEY);
    if (!raw) return emptyCallSave();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1) return emptyCallSave();
    const save = emptyCallSave();
    if (isRecord(parsed.openings)) {
      save.openings = Object.fromEntries(Object.entries(parsed.openings).filter(
        (entry): entry is [string, number] => {
          const n = entry[1];
          return typeof n === "number" && Number.isInteger(n) && n >= 0 && n < 12;
        },
      ));
    }
    if (isRecord(parsed.settings)) {
      const mic = parsed.settings.mic;
      if (mic === "ask" || mic === "mic" || mic === "type") save.settings.mic = mic;
      if (typeof parsed.settings.voice === "boolean") save.settings.voice = parsed.settings.voice;
    }
    if (isRecord(parsed.calls)) {
      for (const [id, list] of Object.entries(parsed.calls)) {
        if (Array.isArray(list)) save.calls[id] = list.filter(isEntry).slice(-CALLS_PER_COMPANION);
      }
    }
    return save;
  } catch {
    return emptyCallSave();
  }
}

export function saveCall(store: KeyValueStore, save: CallSave): boolean {
  try {
    store.setItem(CALL_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

export function addCall(save: CallSave, companionId: string, entry: CallEntry): CallSave {
  const list = [...(save.calls[companionId] ?? []), entry].slice(-CALLS_PER_COMPANION);
  return { ...save, calls: { ...save.calls, [companionId]: list } };
}

/** A companion that is let go takes their calls with them. The player's mic and voice choices stay. */
export function forgetCalls(save: CallSave, companionId: string): CallSave {
  const calls = { ...save.calls };
  delete calls[companionId];
  const openings = { ...save.openings };
  delete openings[companionId];
  return { ...save, calls, openings };
}

export function withSettings(save: CallSave, patch: Partial<CallSettings>): CallSave {
  return { ...save, settings: { ...save.settings, ...patch } };
}

/** Diary lines for the days someone phoned, in the companion's own voice. */
export function callDiaryNotes(save: CallSave, companionId: string): { date: string; text: string }[] {
  return (save.calls[companionId] ?? []).map((entry) => ({ date: entry.date, text: entry.summary }));
}
