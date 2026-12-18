import dailyPackJson from "./data/starborn-daily-texts-and-gossip-pack.json";
import marsPackJson from "./data/starborn-12-mars-goals-and-props.json";
import propArtJson from "./data/goal-prop-art.json";
import museLinesJson from "./data/museLines.json";

/**
 * Facts a later companion voice can take. Phase 1 writes the text itself
 * from this same object. A chat phase can hand it to a model. Nothing here
 * calls a network, and there is no key to configure.
 *
 * Other phase seams, kept as data rather than unused screens:
 * - `src/storage.ts` is the only save path. Accounts can replace that module.
 * - A companion stores the birth instant and place, which a visit scene can
 *   compare once synastry exists. The chart engine is pure and has no UI.
 * - Decor, the life goal, status, the last three diary lines, relationships,
 *   and milestone progress are on the brief for a later chat voice.
 * - Shop, 3D, and family mode are not started. Visiting other players' islands
 *   is not started; gossip here is only among companions on this device.
 */
export type SkyFacts = {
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
  /** Natal Mars sign, lower case. Picks the Mars goal prop from the content pack. */
  marsSign?: string;
  /** Today's trigger-locked line from the daily texts pack, or null when no pack trigger fires. */
  packDaily?: PackDaily | null;
};

export type VoiceBrief = SkyFacts & {
  status: string;
  recentDiary: { date: string; text: string }[];
  relationships: { withName: string; tags: string[] }[];
  milestone: {
    goal: string;
    step: number;
    stepCount: number;
    stepLabel: string;
    completedGoal: string | null;
  };
  /** The Mars-sign goal prop overlay for this step, from the 12 Mars goals pack. */
  goalProp?: PackMarsStep | null;
};

export function createVoiceBrief(facts: VoiceBrief): VoiceBrief {
  const required: (keyof SkyFacts | "status")[] = [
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
    "status",
  ];
  for (const key of required) {
    const value = facts[key];
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`Voice brief missing ${key}`);
    }
  }
  if (facts.milestone.goal.trim() === "" || facts.milestone.stepLabel.trim() === "") {
    throw new Error("Voice brief missing milestone");
  }
  return facts;
}

/* ---------- Content packs (Return Handover, 18/12/2026) ----------
 * src/data/starborn-daily-texts-and-gossip-pack.json and src/data/starborn-12-mars-goals-and-props.json.
 * Mood title, text and "why they reached out" always come from the same trigger entry and the same index,
 * so the copy and its sky reason can never disagree.
 */

type PackTrigger = { planet: string; sign?: string; aspect?: string; target?: string };
type PackMood = { id: string; trigger: PackTrigger; moodTitle: string; texts: string[]; whyReachedOut: string[] };
type PackRetro = { id: string; normalIntent: string; scrambledText: string; whyReachedOut: string };
type DailyPack = {
  locale: { language: string; dateFormat: string };
  dailyMoods: PackMood[];
  mercuryRetrograde: PackRetro[];
  islandGossip: { compatibleCharts: string[]; clashingCharts: string[]; retrogradeSky: string[] };
};
type MarsGoal = {
  marsSign: string;
  goalId: string;
  goalTitle: string;
  propId: string;
  propLabel: string;
  stageAssets: string[];
  steps: { step: number; roomCopy: string; milestone: string }[];
};
type MarsPack = { locale: { language: string; dateFormat: string }; marsGoalsBySign: MarsGoal[] };

export const DAILY_PACK = dailyPackJson as DailyPack;
export const MARS_PACK = marsPackJson as MarsPack;

export type PackDaily = { id: string; moodTitle: string; text: string; whyReachedOut: string; scrambled: boolean };
export type PackMarsStep = {
  goalId: string;
  goalTitle: string;
  propId: string;
  propLabel: string;
  step: number;
  stepCount: number;
  roomCopy: string;
  milestone: string;
  /** Art path for this stage, or null while its .webp is not committed: the room then keeps its existing art and shows roomCopy. */
  stageAsset: string | null;
  /** The pack's planned path for this stage, present or not. */
  plannedAsset: string;
};

/** Stage art paths that really exist under public/ (src/data/goal-prop-art.json). */
export const GOAL_PROP_ART: ReadonlySet<string> = new Set((propArtJson as { available: string[] }).available);

/** One transit aspect to a natal point, as the pack names them: planet "venus", aspect "trine", target "natal_moon". */
export type PackAspect = { planet: string; aspect: string; target: string };
/** planetSigns: today's sign per transit planet, lowercase ("venus" -> "taurus"), for the Muse planet-in-sign sets. */
export type PackSky = { moonSignToday: string; mercuryRetrograde: boolean; aspects: readonly PackAspect[]; planetSigns?: Readonly<Record<string, string>> };

/** The Muse planet-in-sign mood sets (museLines.json). Trigger-locked like the daily pack. */
export const MUSE_MOODS = (museLinesJson as { dailyMoods: PackMood[] }).dailyMoods;

/** The transit planets and natal targets any pack trigger names, so the caller only measures those. */
export const PACK_ASPECT_TRIGGERS: readonly PackAspect[] = DAILY_PACK.dailyMoods
  .filter((mood) => mood.trigger.aspect && mood.trigger.target)
  .map((mood) => ({ planet: mood.trigger.planet, aspect: mood.trigger.aspect!, target: mood.trigger.target! }));

/** A stable, non-negative integer for a seed string (FNV-1a), so a day always picks the same line. */
export function packSeed(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length]!;
}

/**
 * Today's pack line. Mercury retrograde wins (the scrambled text), then a transit-to-natal aspect trigger,
 * then a Moon-sign trigger. Null when nothing in the pack matches today's sky.
 */
export function packDailyLine(sky: PackSky, seed: number): PackDaily | null {
  if (sky.mercuryRetrograde && DAILY_PACK.mercuryRetrograde.length) {
    const retro = pick(DAILY_PACK.mercuryRetrograde, seed);
    return { id: retro.id, moodTitle: "Signal drift", text: retro.scrambledText, whyReachedOut: retro.whyReachedOut, scrambled: true };
  }
  const hasAspect = (trigger: PackTrigger) =>
    sky.aspects.some((hit) => hit.planet === trigger.planet && hit.aspect === trigger.aspect && hit.target === trigger.target);
  const moon = sky.moonSignToday.toLowerCase();
  const aspectMood = DAILY_PACK.dailyMoods.find((entry) => entry.trigger.aspect && hasAspect(entry.trigger));
  // A planet-in-sign set lasts weeks, so it only takes over on about one day in three; the Moon-sign set has the rest.
  const museMood = MUSE_MOODS.find((entry) => entry.trigger.sign && sky.planetSigns?.[entry.trigger.planet] === entry.trigger.sign);
  const mood =
    aspectMood ??
    (museMood && seed % 3 === 0 ? museMood : undefined) ??
    DAILY_PACK.dailyMoods.find((entry) => entry.trigger.planet === "moon" && entry.trigger.sign === moon) ??
    museMood;
  if (!mood) return null;
  const index = seed % Math.min(mood.texts.length, mood.whyReachedOut.length);
  return { id: mood.id, moodTitle: mood.moodTitle, text: mood.texts[index]!, whyReachedOut: mood.whyReachedOut[index]!, scrambled: false };
}

/** The Mars-sign goal and its prop at a step (0 to 3, as the goal card counts). Null for an unknown sign. */
export function packMarsStep(marsSign: string, step: number): PackMarsStep | null {
  const goal = MARS_PACK.marsGoalsBySign.find((entry) => entry.marsSign === marsSign.toLowerCase());
  if (!goal) return null;
  const at = Math.max(0, Math.min(goal.steps.length - 1, Math.floor(step)));
  const stage = goal.steps[at]!;
  return {
    goalId: goal.goalId,
    goalTitle: goal.goalTitle,
    propId: goal.propId,
    propLabel: goal.propLabel,
    step: stage.step,
    stepCount: goal.steps.length,
    roomCopy: stage.roomCopy,
    milestone: stage.milestone,
    stageAsset: GOAL_PROP_ART.has(goal.stageAssets[at] ?? "") ? goal.stageAssets[at]! : null,
    plannedAsset: goal.stageAssets[at] ?? "",
  };
}

export type PackGossipKind = "compatibleCharts" | "clashingCharts" | "retrogradeSky";

/** A two-companion island gossip line with both names filled in. */
export function packGossipLine(kind: PackGossipKind, a: string, b: string, seed: number): string {
  return pick(DAILY_PACK.islandGossip[kind], seed).replaceAll("{A}", a).replaceAll("{B}", b);
}
