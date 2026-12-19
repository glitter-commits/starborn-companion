import { aspectFamily } from "./aspects";
import { createVoiceBrief, packMarsStep, type SkyFacts, type VoiceBrief } from "./brief";
import { castChart, isRetrograde, tropicalLongitude, BODIES, type BodyName, type NatalChart } from "./chart";
import { eventLine, fillerLine, goalNoteLine, stretchLine, tendLine } from "./diaryCopy";
import type { TendKind } from "./tended";
import { signOf } from "./format";
import {
  MAX_DAY_CREDIT,
  REPLAY_CAP,
  clampGoalHandover,
  dayCredit,
  favourableTightness,
  goalSlotStart,
  goalView,
  type GoalView,
} from "./goals";
import { pickSkyAspect, type SkyAspect } from "./reading";
import { pickIndex } from "./seed";
import type { Companion } from "./storage";
import { gossipDay, gossipLine, gossipTextLine, synastryTags } from "./synastry";
import { civilDateInput, noonInZone, parseCivilDate, shiftCivilDay, skyInstant } from "./time";

export type DiaryEntry = {
  date: string;
  text: string;
  goalNote: string | null;
  /** Their thank-you for an island chore you did that day, or null. */
  careNote: string | null;
  gossip: string | null;
};

export type MemoryNote = {
  date: string;
  line: string;
};

export type Relationship = {
  withId: string;
  withName: string;
  tags: string[];
};

type Sky = {
  at: Date;
  longitudes: Record<BodyName, number>;
  mercuryRetrograde: boolean;
};

export type IslandLife = {
  entries: DiaryEntry[];
  folded: string | null;
  progress: number;
  goal: GoalView;
  memory: MemoryNote[];
  relationships: Relationship[];
  memoryLine: string | null;
  olderDays: number;
  /** Today's gossip as the daily text tells it. Same partner as today's diary gossip, different line. */
  textGossip: string | null;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function monthName(date: string): string {
  const parsed = parseCivilDate(date);
  if (!parsed) return date;
  return MONTHS[parsed.month - 1] ?? date;
}

function datesFrom(start: string, end: string, timeZone: string): string[] {
  const dates: string[] = [];
  let cursor = start;
  for (let guard = 0; guard < 4000 && cursor <= end; guard += 1) {
    dates.push(cursor);
    const parsed = parseCivilDate(cursor);
    if (!parsed) break;
    const next = shiftCivilDay(noonInZone(parsed.year, parsed.month, parsed.day, timeZone), 1, timeZone);
    const nextDate = civilDateInput(next, timeZone);
    if (nextDate <= cursor) break;
    cursor = nextDate;
  }
  return dates;
}

function skyAt(at: Date, cache: Map<string, Sky>): Sky {
  const key = at.toISOString();
  const cached = cache.get(key);
  if (cached) return cached;
  const longitudes = {} as Record<BodyName, number>;
  for (const body of BODIES) longitudes[body] = tropicalLongitude(body, at);
  const sky: Sky = { at, longitudes, mercuryRetrograde: isRetrograde("Mercury", at) };
  cache.set(key, sky);
  return sky;
}

function relationshipsFor(companion: Companion, natal: NatalChart, roster: readonly Companion[], charts: Map<string, NatalChart>): Relationship[] {
  const rows: Relationship[] = [];
  for (const other of roster) {
    if (other.id === companion.id) continue;
    const otherChart = charts.get(other.id);
    if (!otherChart) continue;
    const tags = synastryTags(natal, otherChart);
    if (tags.length === 0) continue;
    rows.push({ withId: other.id, withName: other.name, tags });
  }
  return rows;
}

export function islandLife(companion: Companion, roster: readonly Companion[], now: Date, cache = new Map<string, Sky>()): IslandLife {
  const timeZone = companion.place.tz;
  const natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
  const charts = new Map<string, NatalChart>();
  for (const person of roster) {
    charts.set(person.id, person.id === companion.id ? natal : castChart(new Date(person.born), person.place.lat, person.place.lon));
  }
  const relationships = relationshipsFor(companion, natal, roster, charts);
  const today = civilDateInput(skyInstant(now, timeZone), timeZone);
  const hatched = civilDateInput(skyInstant(new Date(companion.hatchedAt), timeZone), timeZone);
  const seen = civilDateInput(skyInstant(new Date(companion.lastSeen), timeZone), timeZone);
  const allDates = datesFrom(hatched, today, timeZone);
  const olderDates = allDates.length > REPLAY_CAP ? allDates.slice(0, allDates.length - REPLAY_CAP) : [];
  const exactDates = allDates.length > REPLAY_CAP ? allDates.slice(allDates.length - REPLAY_CAP) : allDates;

  let progress = olderDates.length * MAX_DAY_CREDIT;
  const memory: MemoryNote[] = [];
  const diaryDays: DiaryEntry[] = [];
  let previousRetro = false;
  let justFinished: { date: string; goal: string } | null = null;
  const seenGossip = new Set<string>();
  let textGossip: string | null = null;

  for (const date of exactDates) {
    const parsed = parseCivilDate(date);
    if (!parsed) continue;
    const at = noonInZone(parsed.year, parsed.month, parsed.day, timeZone);
    const sky = skyAt(at, cache);
    const natalPoints = {
      Sun: natal.planets.Sun.lon,
      Moon: natal.planets.Moon.lon,
      Ascendant: natal.ascendant,
    };
    const hit = pickSkyAspect(sky.longitudes, natalPoints);
    const tightness = favourableTightness(sky.longitudes, natal);
    const cheered = companion.cheeredDates.includes(date);
    const tended = companion.tendedDates?.[date] ?? null;
    const credit = dayCredit(tightness, cheered, tended !== null);
    const before = progress;
    progress += credit;
    const beforeSlot = Math.floor(before / 4);
    const afterSlot = Math.floor(progress / 4);
    // The finishing day's leftover credit does not carry into the new goal.
    progress = clampGoalHandover(natal, before, progress);
    if (afterSlot > beforeSlot) {
      const finished = goalView(natal, before, null);
      justFinished = { date, goal: finished.goal };
      memory.push({ date, line: `finishing the goal to ${finished.goal}` });
      const next = goalView(natal, progress, null);
      if (next.goal !== finished.goal) memory.push({ date, line: `starting on the goal to ${next.goal}` });
    } else if (Math.floor(progress) > Math.floor(before)) {
      memory.push({ date, line: `a milestone on the goal to ${goalView(natal, progress, null).goal}` });
    }

    if (sky.mercuryRetrograde && !previousRetro) {
      memory.push({ date, line: `the Mercury retrograde in ${monthName(date)}` });
    }
    previousRetro = sky.mercuryRetrograde;
    noteExact(memory, date, sky, natal);

    const partner = gossipPartner(companion, relationships, date, seenGossip);
    if (date === today) textGossip = partner ? partner.textLine : null;
    const inDiary = date >= seen && date <= today;
    if (inDiary) {
      diaryDays.push(entryFor(companion, date, hit, sky, tightness, before, progress, partner, tended));
    }
  }

  const shown = diaryDays.slice(-7);
  const hidden = diaryDays.length - shown.length;
  const showFold = hidden > 0 || olderDates.length > 0;
  const folded = showFold ? stretchLine(companion.id, today) : null;

  const memoryLine = memory.length > 0 && pickIndex(`${companion.id}|memory|${today}`, 5) === 0
    ? memory[pickIndex(`${companion.id}|which|${today}`, memory.length)]?.line ?? null
    : null;

  // While "That's done" is showing, the new goal is presented as it starts: at the beginning of
  // its slot, milestone 1, nothing ticked. `progress` itself keeps the replayed value, so nothing
  // that reads it (such as the phone) sees the days since the finish disappear. Once the player
  // has looked, the next view shows the goal wherever those days have taken it.
  const celebrated = justFinished && justFinished.date >= seen ? justFinished.goal : null;
  const finishedNow = celebrated !== null && goalView(natal, progress, null).goal !== celebrated;
  const goalProgress = finishedNow ? goalSlotStart(natal, progress) : progress;

  return {
    entries: shown,
    folded: showFold ? folded : null,
    progress,
    goal: goalView(natal, goalProgress, celebrated),
    memory,
    relationships,
    memoryLine,
    olderDays: olderDates.length,
    textGossip,
  };
}

function noteExact(memory: MemoryNote[], date: string, sky: Sky, natal: NatalChart): void {
  for (const planet of ["Jupiter", "Saturn"] as const) {
    for (const [point, longitude] of [["Sun", natal.planets.Sun.lon], ["Moon", natal.planets.Moon.lon]] as const) {
      const separation = Math.abs(sky.longitudes[planet] - longitude);
      const arc = separation > 180 ? 360 - separation : separation;
      const targets = [0, 60, 90, 120, 180];
      if (targets.some((angle) => Math.abs(arc - angle) <= 0.5)) {
        memory.push({ date, line: `${planet} exact on the natal ${point} in ${monthName(date)}` });
        return;
      }
    }
  }
}

function gossipPartner(companion: Companion, relationships: Relationship[], date: string, seen: Set<string>): { name: string; line: string; textLine: string } | null {
  for (const relation of relationships) {
    if (!gossipDay(companion.id, relation.withId, date)) continue;
    const tag = relation.tags[pickIndex(`${companion.id}|${relation.withId}|${date}`, relation.tags.length)] ?? relation.tags[0];
    if (!tag) continue;
    if (!seen.has(tag)) seen.add(tag);
    return {
      name: relation.withName,
      line: gossipLine(tag, companion.id, date, relation.withName),
      textLine: gossipTextLine(tag, companion.id, date, relation.withName),
    };
  }
  return null;
}

function entryFor(
  companion: Companion,
  date: string,
  hit: SkyAspect | null,
  sky: Sky,
  tightness: number,
  before: number,
  after: number,
  partner: { name: string; line: string } | null,
  tended: TendKind | null = null,
): DiaryEntry {
  const text = hit
    ? eventLine(eventPlanet(hit), aspectFamily(hit.aspect), companion.id, date)
    : fillerLine(signOf(sky.longitudes.Moon), companion.id, date);
  const moved = tightness > 0 || Math.floor(after) > Math.floor(before);
  return {
    date,
    text,
    goalNote: moved ? goalNoteLine(companion.id, date) : null,
    gossip: partner ? partner.line : null,
    careNote: tended ? tendLine(tended, companion.id, date) : null,
  };
}

function eventPlanet(hit: SkyAspect): Exclude<BodyName, "Moon"> {
  switch (hit.planet) {
    case "Moon":
      return "Sun";
    case "Sun":
    case "Mercury":
    case "Venus":
    case "Mars":
    case "Jupiter":
    case "Saturn":
      return hit.planet;
    default: {
      const unexpected: never = hit.planet;
      throw new Error(`Unknown planet ${String(unexpected)}`);
    }
  }
}

export function voiceBrief(facts: SkyFacts, life: IslandLife, status: string): VoiceBrief {
  return createVoiceBrief({
    ...facts,
    status,
    recentDiary: life.entries.slice(-3).map((entry) => ({ date: entry.date, text: entry.text })),
    relationships: life.relationships.map((relation) => ({ withName: relation.withName, tags: relation.tags })),
    milestone: {
      goal: life.goal.goal,
      step: life.goal.step + 1,
      stepCount: 4,
      stepLabel: life.goal.stepLabel,
      completedGoal: life.goal.completedGoal,
    },
    goalProp: facts.marsSign ? packMarsStep(facts.marsSign, life.goal.step) : null,
  });
}

export function replayRoster(companions: readonly Companion[], now: Date): IslandLife[] {
  const cache = new Map<string, Sky>();
  return companions.map((companion) => islandLife(companion, companions, now, cache));
}
