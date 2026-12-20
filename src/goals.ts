import { findAspect } from "./aspects";
import type { BodyName, NatalChart } from "./chart";
import { goalLine } from "./copy";
import { sentenceCase, signIndex, signOf } from "./format";

type GoalPlanet = "Mars" | "Sun" | "Venus" | "Mercury" | "Moon" | "Jupiter" | "Saturn";

/** First goal is Mars, as before. The next goals follow the other planets in this order. */
export const GOAL_PLANETS: readonly GoalPlanet[] = ["Mars", "Sun", "Venus", "Mercury", "Moon", "Jupiter", "Saturn"];

export const MILESTONES: readonly (readonly [string, string, string, string])[] = [
  ["The first stretch of the path is marked", "The steep bit has a rope now", "The point is a habit, not a dare", "They beat the tide and know the path by heart"],
  ["A bed is dug and the salt is argued with", "The first stubborn green shows", "The garden feeds a week", "The garden outlasts a storm and still looks like theirs"],
  ["The first note is nailed to the pier", "An issue actually leaves the house", "People ask for the next one", "The newsletter has a name and a second reader"],
  ["A lamp is in the window", "A stray stays for soup", "The shelter has a roof that means it", "The lamp is lit and the strays know the way"],
  ["A song is practised for the gulls", "The night market gives them a corner", "The corner fills", "They headline, and the applause is earned"],
  ["The first tray of shells is labelled", "The odd ones get a drawer", "The catalogue has a system", "Every shell has a name, including the difficult ones"],
  ["The table is set for an argument", "One cove agrees to come", "The other cove agrees too", "Both rival coves sit down and stay through pudding"],
  ["The locked question is written down", "The first clue is kept, not shown", "The lighthouse gives up a secret", "They know what the old light was hiding"],
  ["A blank map gets its first line", "The near reef has names", "The far reef is no longer a rumour", "The unmapped reef is a map someone else can follow"],
  ["A price is written in the ledger", "The door opens for a day", "A regular comes back", "The shop is still open, and the ledger agrees"],
  ["A sketch of the tide-reader exists", "The first reading is almost right", "The cove checks it before the boats go", "The tide-reader works, and it is not only theirs"],
  ["One forgotten line is written down", "A second song returns", "Someone else remembers the chorus", "The island's songs are on paper and still sound like themselves"],
];

export const DAY_FLOOR = 0.037;
export const TRANSIT_BONUS = 0.045;
export const CHEER_BONUS = 0.02;
/** A day you did an island chore for them (src/tended.ts). Stacks with a cheer. */
export const TEND_BONUS = 0.02;
export const MAX_DAY_CREDIT = DAY_FLOOR + TRANSIT_BONUS + CHEER_BONUS;
export const REPLAY_CAP = 120;

const FAVOURABLE = ["Sun", "Mars", "Jupiter"] as const;

export function favourableTightness(sky: Record<BodyName, number>, natal: NatalChart): number {
  let best = 0;
  const targets = [natal.planets.Sun.lon, natal.planets.Mars.lon];
  for (const planet of FAVOURABLE) {
    const allowance = planet === "Jupiter" ? 1.5 : 3;
    for (const target of targets) {
      const found = findAspect(sky[planet], target, allowance);
      if (!found || (found.name !== "sextile" && found.name !== "trine")) continue;
      const tightness = 1 - found.orb / allowance;
      if (tightness > best) best = tightness;
    }
  }
  return best;
}

export function dayCredit(tightness: number, cheered: boolean, tended = false): number {
  const transit = tightness > 0 ? TRANSIT_BONUS * tightness : 0;
  return DAY_FLOOR + transit + (cheered ? CHEER_BONUS : 0) + (tended ? TEND_BONUS : 0);
}

export type GoalView = {
  planet: GoalPlanet;
  goal: string;
  milestones: readonly [string, string, string, string];
  step: number;
  stepLabel: string;
  completedGoal: string | null;
  done: boolean;
};

/** How many progress points one goal takes: one per milestone. */
export const GOAL_SPAN = 4;

function goalSequence(natal: NatalChart): { planet: GoalPlanet; longitude: number }[] {
  const sequence: { planet: GoalPlanet; longitude: number }[] = [];
  const seen = new Set<number>();
  for (const planet of GOAL_PLANETS) {
    const longitude = natal.planets[planet].lon;
    const index = signIndex(longitude);
    if (seen.has(index)) continue;
    seen.add(index);
    sequence.push({ planet, longitude });
  }
  return sequence.length > 0 ? sequence : [{ planet: "Mars", longitude: natal.planets.Mars.lon }];
}

/**
 * Drop the leftover credit from the day a goal is finished. If `before` and `after` sit in
 * different goals, the result is exactly where the new goal begins, so the new goal opens at
 * milestone 1 with nothing ticked. Otherwise `after` is returned unchanged.
 */
export function clampGoalHandover(natal: NatalChart, before: number, after: number): number {
  const boundaries = goalSequence(natal).map((_, slot) => slot * GOAL_SPAN);
  const crossed = boundaries.filter((boundary) => boundary > before && boundary <= after);
  const last = crossed[crossed.length - 1];
  return last === undefined ? after : last;
}

/** The progress where the goal showing at `progress` began. */
export function goalSlotStart(natal: NatalChart, progress: number): number {
  const sequence = goalSequence(natal);
  const slot = Math.min(sequence.length - 1, Math.floor(Math.max(0, progress) / GOAL_SPAN));
  return slot * GOAL_SPAN;
}

/**
 * How many of a Starling's goals are finished at `progress`. Each goal is GOAL_SPAN points and the count stops at the
 * last goal, so it only ever grows as progress grows. Phase 6.3 turns each finished goal into one island choice.
 */
export function finishedGoalCount(natal: NatalChart, progress: number): number {
  if (!Number.isFinite(progress) || progress <= 0) return 0;
  return Math.min(goalSequence(natal).length, Math.floor(progress / GOAL_SPAN));
}

export function goalView(natal: NatalChart, progress: number, justFinished: string | null): GoalView {
  const sequence = goalSequence(natal);
  const slot = Math.min(sequence.length - 1, Math.floor(Math.max(0, progress) / 4));
  const chosen = sequence[slot] ?? sequence[0];
  const milestones = MILESTONES[signIndex(chosen?.longitude ?? 0)] ?? MILESTONES[0];
  // Measure from the start of the goal that is showing, so a new goal always opens at
  // milestone 1 and, once the last goal is reached, the step stays where it is.
  const within = Math.max(0, progress - slot * 4);
  const step = Math.min(3, Math.floor(within));
  return {
    planet: chosen?.planet ?? "Mars",
    goal: goalLine(chosen?.longitude ?? 0),
    milestones,
    step,
    stepLabel: milestones[step] ?? milestones[0],
    completedGoal: justFinished,
    done: progress >= 4 * sequence.length,
  };
}

export type MilestoneState = "done" | "now" | "ahead";

/** Which milestones are ticked. A goal that just started has nothing ticked and milestone 1 as "now". */
export function milestoneStates(goal: Pick<GoalView, "step">): MilestoneState[] {
  return [0, 1, 2, 3].map((index) => (index < goal.step ? "done" : index === goal.step ? "now" : "ahead"));
}

/** The goal as it reads on the goal card: the first letter is a capital, nothing else is changed. */
export function goalCardTitle(goal: Pick<GoalView, "goal">): string {
  return sentenceCase(goal.goal);
}

/** The "Goal" row under "From the chart". It follows the goal showing now, not the first goal. */
export function goalChartRow(goal: GoalView, natal: NatalChart): [label: string, text: string, source: string] {
  return ["Goal", goalCardTitle(goal), `${goal.planet} in ${signOf(natal.planets[goal.planet].lon)}`];
}

export function milestoneSignIndex(natal: NatalChart, progress: number): number {
  const slot = Math.min(GOAL_PLANETS.length - 1, Math.floor(Math.max(0, progress) / 4));
  const planet = GOAL_PLANETS[slot] ?? "Mars";
  return signIndex(natal.planets[planet].lon);
}

export function allMilestoneLines(): string[] {
  return MILESTONES.flatMap((row) => [...row]);
}

/** Days in a row with a cheer, counting back from `today` (YYYY-MM-DD). A gap of a day ends the run. */
export function cheerStreak(dates: readonly string[], today: string): number {
  const seen = new Set(dates);
  const day = new Date(`${today}T12:00:00Z`);
  if (Number.isNaN(day.getTime())) return 0;
  let run = 0;
  while (seen.has(day.toISOString().slice(0, 10))) {
    run += 1;
    day.setUTCDate(day.getUTCDate() - 1);
  }
  return run;
}

/** The short line that unfolds under a milestone on the goal card. */
export function milestoneHint(state: MilestoneState, index: number, name: string): string {
  if (state === "done") return `Ticked off. ${name} still grins about this one.`;
  if (state === "now") return `This is what ${name} is working on now. A cheer a day and a kind sky move it along.`;
  return `Locked for now. It opens once step ${index} is done.`;
}

/** What the little toast says after a cheer. */
export function cheerToast(streak: number, already: boolean): string {
  if (already) return "Already cheered today. They heard you!";
  return streak > 1 ? `+1 Cheer · ${streak} days in a row` : "+1 Cheer";
}
