import type { NatalChart } from "../chart";
import type { VoiceBrief } from "../brief";
import type { Companion, KeyValueStore } from "../storage";
import { addCall, callDiaryNotes, forgetCalls, loadCall, saveCall, withSettings, type CallSave } from "./callStore";

/**
 * The part of Phase 3C that lives in the main bundle: the Call buttons, the call save, and the diary
 * lines. The call screen, the reply engine and the Mercury voices sit in a lazy chunk (callUi.ts) that
 * loads the first time somebody taps Call.
 */

export type CallDeps = {
  current: () => Companion | null;
  now: () => Date;
  store: KeyValueStore;
  announce: (text: string) => void;
  /** Today's brief for a live call (real time, not the sky-day picker). */
  snapshot: (companion: Companion) => { brief: VoiceBrief; natal: NatalChart; interest: string | null } | null;
  /** Called after a call is saved, so the diary can show its line. */
  recorded: () => void;
};

export type CallHandle = {
  open(from?: HTMLElement | null): void;
  forget(companionId: string): void;
  diaryNotes(companion: Companion): { date: string; text: string }[];
};

export function mountCall(deps: CallDeps): CallHandle {
  let save: CallSave = loadCall(deps.store);
  let busy = false;
  let unsaved = false;

  function persist(): void {
    unsaved = !saveCall(deps.store, save);
    if (unsaved) deps.announce("This browser did not keep that. It will stay until you close the tab.");
  }

  async function open(from?: HTMLElement | null): Promise<void> {
    const companion = deps.current();
    if (!companion || busy) return;
    busy = true;
    try {
      const snapshot = deps.snapshot(companion);
      if (!snapshot) {
        deps.announce("The call could not start just now. Try again in a moment.");
        return;
      }
      const ui = await import("./callUi");
      if (!unsaved) save = loadCall(deps.store);
      ui.openCall({
        companion,
        snapshot,
        now: deps.now,
        settings: save.settings,
        previousTopic: save.calls[companion.id]?.at(-1)?.topic,
        nextOpening: () => {
          const current = save.openings?.[companion.id] ?? 0;
          save.openings = { ...save.openings, [companion.id]: (current + 1) % 12 };
          persist();
          return current;
        },
        setSettings: (patch) => {
          save = withSettings(save, patch);
          persist();
        },
        record: (entry) => {
          save = addCall(save, companion.id, entry);
          persist();
          deps.recorded();
        },
        announce: deps.announce,
        returnFocus: from ?? document.querySelector<HTMLElement>("#callBtn"),
      });
    } catch {
      deps.announce("The call screen did not load. Check your connection and try again.");
    } finally {
      busy = false;
    }
  }

  const button = document.querySelector<HTMLButtonElement>("#callBtn");
  button?.addEventListener("click", () => {
    void open(button);
  });

  return {
    open: (from) => {
      void open(from);
    },
    forget(companionId) {
      save = forgetCalls(save, companionId);
      persist();
    },
    diaryNotes: (companion) => callDiaryNotes(save, companion.id),
  };
}
