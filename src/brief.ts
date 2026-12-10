/**
 * Facts a later companion voice can take. Phase 1 writes the text itself
 * from this same object. A chat phase can hand it to a model. Nothing here
 * calls a network, and there is no key to configure.
 *
 * Other phase seams, kept as data rather than unused screens:
 * - `src/storage.ts` is the only save path. Accounts can replace that module.
 * - A companion stores the birth instant and place, which a visit scene can
 *   compare once synastry exists. The chart engine is pure and has no UI.
 * - Decor and the life goal are already on the brief, for a later room.
 * - Shop, 3D, and family mode are not started.
 */
export type VoiceBrief = {
  name: string;
  bornIso: string;
  placeLabel: string;
  sunSign: string;
  moonSign: string;
  risingSign: string;
  core: string;
  moods: string;
  vibe: string;
  texting: string;
  decor: string;
  goal: string;
  skyIso: string;
  moonSignToday: string;
  mood: string;
  moodReason: string;
  mercuryRetrograde: boolean;
  eventSentence: string | null;
  why: string;
  characterLine: string;
};

export function createVoiceBrief(facts: VoiceBrief): VoiceBrief {
  const required: (keyof VoiceBrief)[] = [
    "name",
    "bornIso",
    "placeLabel",
    "sunSign",
    "moonSign",
    "risingSign",
    "core",
    "moods",
    "vibe",
    "texting",
    "decor",
    "goal",
    "skyIso",
    "moonSignToday",
    "mood",
    "moodReason",
    "why",
    "characterLine",
  ];
  for (const key of required) {
    const value = facts[key];
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`Voice brief missing ${key}`);
    }
  }
  return facts;
}
