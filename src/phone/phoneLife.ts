import { castChart, isRetrograde, tropicalLongitude, type BodyName, type NatalChart } from "../chart";
import { elementOf, signOf, type ElementName } from "../format";
import { DAY_FLOOR, MAX_DAY_CREDIT, GOAL_SPAN, REPLAY_CAP, dayCredit, favourableTightness } from "../goals";
import type { IslandLife } from "../island";
import { pickSkyAspect } from "../reading";
import { dayNumber, pickIndex, rotatingIndex } from "../seed";
import type { Companion } from "../storage";
import { civilDateInput, noonInZone, parseCivilDate, skyInstant } from "../time";
import {
  DIARY_BOOKMARK,
  DIARY_INTEREST,
  EARN_EARLY,
  EARN_LINE,
  EARN_MILESTONE,
  EARN_NOON,
  EARN_NOON_REASON,
  EARN_REASON,
  FEED_AUTHORS,
  fill,
  MESSAGE_BOOKMARK,
  MESSAGE_INTEREST,
  NOTE_DONE,
  NOTE_REMINDERS,
  NOTE_THOUGHTS,
  NOTE_TODO,
  PHOTO_CAPTIONS,
  PLANNED_SOLO,
  PLANNED_WITH,
  TOPIC_BY_ELEMENT,
  TOPIC_IDS,
  TOPICS,
  type TopicId,
} from "./phoneCopy";


/** First day (YYYY-MM-DD) paid by the Bible v2 earning rules (docs/EARNING-RULES.md). */
export const EARNING_RULES_FROM = "2026-12-20";
/** Bible v2: a daily noon sky check-in is worth 3 star-shards. */
export const NOON_CHECK_IN = 3;

/**
 * Bible v2: each step of a Starling's 4-step chart goal pays +5 to +8. Step 1 pays 5 and the step that finishes the
 * goal pays 8. `point` is the whole progress point just reached (1 = first step of the first goal).
 */
export function goalStepShards(point: number): number {
  const step = ((point - 1) % GOAL_SPAN + GOAL_SPAN) % GOAL_SPAN;
  return 5 + step;
}
export type PhoneNote = { id: string; date: string; text: string; state: "open" | "half" | "done"; link: "diary" | "goal" | null };
export type CalendarItem = { id: string; date: string; kind: "transit" | "retrograde" | "milestone" | "goal-done" | "planned"; title: string; approx: boolean; withName?: string };
export type PhotoCard = { id: string; date: string; scene: "horizon" | "still-life" | "pair" | "night-sky"; moonSign: string; element: ElementName; caption: string; diaryDate: string | null };
export type Receipt = { id: string; date: string; item: string; shards: number; reason: string };
export type FeedItem = { id: string; date: string; topic: TopicId; author: string; text: string; bookmarked: boolean };
export type Interest = { topic: TopicId; label: string; score: number; discoveredOn: string | null };
export type PhoneNotification = { id: string; date: string; source: "diary" | "gossip" | "goal" | "feed"; text: string };
export type DiaryFeedNote = { date: string; text: string };

export type PhoneLife = {
  today: string;
  notes: PhoneNote[];
  calendar: CalendarItem[];
  photos: PhotoCard[];
  wallet: { balance: number; receipts: Receipt[] };
  feed: { items: FeedItem[]; bookmarks: FeedItem[]; interests: Interest[] };
  notifications: PhoneNotification[];
  /** Feed notes for diary days, kept parallel to `IslandLife.entries` so island.ts stays untouched. */
  diaryNotes: DiaryFeedNote[];
  /** At most one extra sentence for today's text (D3: scrambled in retrograde by the caller). */
  messageLine: string | null;
};

/** A topic is "discovered" once its score passes this. Bookmarks count three times. */
export const INTEREST_THRESHOLD = 18;
export const CALENDAR_DAYS = 30;
const FEED_SHOWN_DAYS = 3;
const RECENT_DAYS = 7;

function addDays(date: string, amount: number): string {
  const base = dayNumber(date) + amount;
  return new Date(base * 86400000).toISOString().slice(0, 10);
}

function datesBetween(start: string, end: string): string[] {
  const out: string[] = [];
  for (let day = dayNumber(start), last = dayNumber(end); day <= last && out.length < 4000; day += 1) {
    out.push(new Date(day * 86400000).toISOString().slice(0, 10));
  }
  return out;
}

function noonOf(date: string, timeZone: string): Date {
  const parsed = parseCivilDate(date);
  if (!parsed) return new Date(Date.parse(`${date}T12:00:00Z`));
  return noonInZone(parsed.year, parsed.month, parsed.day, timeZone);
}

const SCAN_BODIES: readonly BodyName[] = ["Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
const STATION_BODIES: readonly BodyName[] = ["Mercury", "Venus", "Mars"];

export function phoneLife(companion: Companion, roster: readonly Companion[], life: IslandLife, now: Date, natalChart?: NatalChart): PhoneLife {
  const timeZone = companion.place.tz;
  const natal = natalChart ?? castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
  const id = companion.id;
  const today = civilDateInput(skyInstant(now, timeZone), timeZone);
  const hatched = civilDateInput(skyInstant(new Date(companion.hatchedAt), timeZone), timeZone);
  const all = hatched <= today ? datesBetween(hatched, today) : [today];
  const older = all.length > REPLAY_CAP ? all.length - REPLAY_CAP : 0;
  const dates = all.slice(older);
  const element = elementOf(natal.planets.Sun.lon);
  const leaning = new Set<TopicId>([...TOPIC_BY_ELEMENT[elementOf(natal.planets.Venus.lon)], TOPIC_BY_ELEMENT[elementOf(natal.planets.Moon.lon)][0]]);
  const partners = life.relationships.map((relation) => relation.withName);
  const rosterNames = new Set(roster.filter((person) => person.id !== id).map((person) => person.name));
  const milestoneDays = new Set(life.memory.filter((note) => /milestone|finishing the goal/.test(note.line)).map((note) => note.date));
  const entryByDate = new Map(life.entries.map((entry) => [entry.date, entry]));

  // StarFeed, interests and wallet walk every replayed day so they stay stable per date.
  const scores = new Map<TopicId, number>(TOPIC_IDS.map((topic) => [topic, 0]));
  const discovered = new Map<TopicId, string>();
  const items: FeedItem[] = [];
  const bookmarks: FeedItem[] = [];
  const receipts: Receipt[] = [];
  let balance = 0;
  if (older > 0) {
    const early = older * 3;
    receipts.push({ id: `${id}|early`, date: dates[0] ?? today, item: EARN_EARLY, shards: early, reason: `${older} days on the island before this record.` });
    balance += early;
  }
  // Wallet milestones come from a replay with no cheers, so cheering never changes the balance.
  let calmProgress = older * MAX_DAY_CREDIT;
  const freshByDate = new Map<string, { discovered: TopicId | null; bookmark: FeedItem | null }>();
  const recentStart = addDays(today, -(RECENT_DAYS - 1));

  for (const date of dates) {
    const seed = `${id}|${date}`;
    const count = 3 + pickIndex(`${seed}|feed|count`, 3);
    let saved = 0;
    let firstBookmark: FeedItem | null = null;
    let newTopic: TopicId | null = null;
    for (let slot = 0; slot < count; slot += 1) {
      const lean = [...leaning];
      const topic: TopicId = pickIndex(`${seed}|feed|lean|${slot}`, 2) === 0
        ? lean[pickIndex(`${seed}|feed|which|${slot}`, lean.length)] ?? "tides"
        : TOPIC_IDS[pickIndex(`${seed}|feed|topic|${slot}`, TOPIC_IDS.length)] ?? "tides";
      const posts = TOPICS[topic].posts;
      const text = posts[rotatingIndex(`${id}|feed|${topic}|${slot}`, date, posts.length)] ?? posts[0] ?? "";
      const usePartner = partners.length > 0 && pickIndex(`${seed}|feed|author|${slot}`, 4) === 0;
      const author = usePartner
        ? partners[pickIndex(`${seed}|feed|partner|${slot}`, partners.length)] ?? FEED_AUTHORS[0]
        : FEED_AUTHORS[pickIndex(`${seed}|feed|voice|${slot}`, FEED_AUTHORS.length)] ?? FEED_AUTHORS[0];
      const wants = leaning.has(topic) ? pickIndex(`${seed}|feed|save|${slot}`, 3) === 0 : pickIndex(`${seed}|feed|save|${slot}`, 7) === 0;
      const bookmarked = wants && saved < 2;
      if (bookmarked) saved += 1;
      const item: FeedItem = { id: `${seed}|feed|${slot}`, date, topic, author, text, bookmarked };
      scores.set(topic, (scores.get(topic) ?? 0) + (bookmarked ? 3 : 1));
      if (!discovered.has(topic) && (scores.get(topic) ?? 0) >= INTEREST_THRESHOLD) {
        discovered.set(topic, date);
        newTopic = newTopic ?? topic;
      }
      if (bookmarked) {
        bookmarks.push(item);
        firstBookmark = firstBookmark ?? item;
      }
      if (date > addDays(today, -FEED_SHOWN_DAYS)) items.push(item);
    }
    if (date >= recentStart) freshByDate.set(date, { discovered: newTopic, bookmark: firstBookmark });

    // Bible v2 rules from EARNING_RULES_FROM: a +3 noon sky check-in. Older days keep their old 2 to 4 earn so no
    // saved balance changes. The id stays "|wallet|earn" so the Celestial Transit Charm still boosts it.
    const bible = date >= EARNING_RULES_FROM;
    const earn = bible ? NOON_CHECK_IN : 2 + pickIndex(`${seed}|wallet|earn`, 3);
    receipts.push(bible
      ? { id: `${seed}|wallet|earn`, date, item: EARN_NOON, shards: earn, reason: EARN_NOON_REASON }
      : { id: `${seed}|wallet|earn`, date, item: EARN_LINE, shards: earn, reason: EARN_REASON });
    balance += earn;
    const at = noonOf(date, timeZone);
    const sky = { Sun: tropicalLongitude("Sun", at), Mars: tropicalLongitude("Mars", at), Jupiter: tropicalLongitude("Jupiter", at) } as Record<BodyName, number>;
    const calmBefore = calmProgress;
    calmProgress += dayCredit(favourableTightness(sky, natal), false);
    if (Math.floor(calmProgress) > Math.floor(calmBefore)) {
      const bonus = bible ? goalStepShards(Math.floor(calmProgress)) : 10;
      receipts.push({ id: `${seed}|wallet|bonus`, date, item: EARN_MILESTONE, shards: bonus, reason: NOTE_DONE });
      balance += bonus;
    }
  }

  const interests: Interest[] = TOPIC_IDS.map((topic) => ({ topic, label: TOPICS[topic].label, score: scores.get(topic) ?? 0, discoveredOn: discovered.get(topic) ?? null }));

  // Diary feed notes and the one message sentence.
  const diaryNotes: DiaryFeedNote[] = [];
  for (const [date, fresh] of freshByDate) {
    if (!entryByDate.has(date)) continue;
    if (fresh.discovered) diaryNotes.push({ date, text: fill(DIARY_INTEREST, { topic: TOPICS[fresh.discovered].label.toLowerCase() }) });
    else if (fresh.bookmark && pickIndex(`${id}|${date}|feed|diary`, 4) === 0) diaryNotes.push({ date, text: fill(DIARY_BOOKMARK, { clipping: TOPICS[fresh.bookmark.topic].clipping }) });
  }
  const todayFresh = freshByDate.get(today);
  let messageLine: string | null = null;
  if (todayFresh?.discovered) {
    const topic = TOPICS[todayFresh.discovered];
    messageLine = fill(MESSAGE_INTEREST, { topic: topic.label.toLowerCase(), clipping: topic.clipping });
  } else if (todayFresh?.bookmark) {
    messageLine = fill(MESSAGE_BOOKMARK, { clipping: TOPICS[todayFresh.bookmark.topic].clipping });
  }

  // Notes: the last week, newest first.
  const notes: PhoneNote[] = [];
  for (const date of datesBetween(recentStart > hatched ? recentStart : hatched, today).reverse()) {
    const seed = `${id}|${date}|notes`;
    if (date === today) notes.push({ id: `${seed}|todo`, date, text: fill(NOTE_TODO, { step: life.goal.stepLabel.toLowerCase() }), state: "open", link: "goal" });
    if (milestoneDays.has(date)) notes.push({ id: `${seed}|done`, date, text: NOTE_DONE, state: "done", link: "goal" });
    const entry = entryByDate.get(date);
    if (entry) {
      const template = NOTE_THOUGHTS[rotatingIndex(`${id}|notes|thought`, date, NOTE_THOUGHTS.length)] ?? NOTE_THOUGHTS[0];
      notes.push({ id: `${seed}|half`, date, text: fill(template, { line: entry.text }), state: "half", link: "diary" });
    }
    if (pickIndex(`${seed}|reminder`, 2) === 0 || !entry) {
      const list = NOTE_REMINDERS[element];
      notes.push({ id: `${seed}|reminder`, date, text: list[rotatingIndex(`${id}|notes|reminder`, date, list.length)] ?? list[0] ?? "", state: date === today ? "open" : "done", link: null });
    }
  }

  // Photos: the last week, 1 a day, 2 on gossip days.
  const photos: PhotoCard[] = [];
  for (const date of datesBetween(recentStart > hatched ? recentStart : hatched, today).reverse()) {
    const moon = tropicalLongitude("Moon", noonOf(date, timeZone));
    const moonSign = signOf(moon);
    const entry = entryByDate.get(date) ?? null;
    const scene = entry?.goalNote ? "still-life" : pickIndex(`${id}|${date}|photo|scene`, 3) === 0 ? "night-sky" : "horizon";
    const caption = entry ? entry.text : fill(PHOTO_CAPTIONS[scene], { sign: moonSign });
    photos.push({ id: `${id}|${date}|photo|1`, date, scene, moonSign, element: elementOf(moon), caption, diaryDate: entry ? date : null });
    if (entry?.gossip) {
      const name = [...rosterNames].find((person) => entry.gossip?.includes(person)) ?? partners[0] ?? "";
      photos.push({ id: `${id}|${date}|photo|2`, date, scene: "pair", moonSign, element: elementOf(moon), caption: fill(PHOTO_CAPTIONS.pair, { name }), diaryDate: date });
    }
  }

  const calendar = calendarFor(companion, natal, life, today, dates);

  // Notifications: newest first, from diary days and saved clippings.
  const notifications: PhoneNotification[] = [];
  for (const entry of [...life.entries].reverse()) {
    notifications.push({ id: `${id}|${entry.date}|n|diary`, date: entry.date, source: "diary", text: entry.text });
    if (entry.goalNote) notifications.push({ id: `${id}|${entry.date}|n|goal`, date: entry.date, source: "goal", text: entry.goalNote });
    if (entry.gossip) notifications.push({ id: `${id}|${entry.date}|n|gossip`, date: entry.date, source: "gossip", text: entry.gossip });
    const fresh = freshByDate.get(entry.date)?.bookmark;
    if (fresh) notifications.push({ id: `${id}|${entry.date}|n|feed`, date: entry.date, source: "feed", text: fill(DIARY_BOOKMARK, { clipping: TOPICS[fresh.topic].clipping }) });
  }

  return {
    today,
    notes,
    calendar,
    photos,
    wallet: { balance, receipts },
    feed: { items: items.reverse(), bookmarks: bookmarks.slice(-20).reverse(), interests },
    notifications,
    diaryNotes,
    messageLine,
  };
}

function calendarFor(companion: Companion, natal: NatalChart, life: IslandLife, today: string, replayed: readonly string[]): CalendarItem[] {
  const id = companion.id;
  const timeZone = companion.place.tz;
  const out: CalendarItem[] = [];
  const replayStart = replayed[0] ?? today;
  for (const note of life.memory) {
    if (note.date < replayStart) continue;
    if (note.line.startsWith("finishing the goal")) out.push({ id: `${id}|${note.date}|cal|done`, date: note.date, kind: "goal-done", title: `Finished: ${note.line.replace("finishing the goal to ", "")}`, approx: false });
    else if (note.line.startsWith("a milestone")) out.push({ id: `${id}|${note.date}|cal|milestone`, date: note.date, kind: "milestone", title: "Milestone reached", approx: false });
    else if (note.line.startsWith("the Mercury retrograde")) out.push({ id: `${id}|${note.date}|cal|retro`, date: note.date, kind: "retrograde", title: "Mercury turned retrograde", approx: false });
  }

  // Forward scan: noon each day for the next 30 days.
  const natalPoints = { Sun: natal.planets.Sun.lon, Moon: natal.planets.Moon.lon, Ascendant: natal.ascendant };
  let run: { key: string; best: number; date: string; title: string } | null = null;
  const prevRetro = new Map<BodyName, boolean>();
  for (let offset = 0; offset <= CALENDAR_DAYS; offset += 1) {
    const date = addDays(today, offset);
    const at = noonOf(date, timeZone);
    const longitudes = {} as Record<BodyName, number>;
    for (const body of SCAN_BODIES) longitudes[body] = tropicalLongitude(body, at);
    longitudes.Moon = natalPoints.Moon;
    const hit = pickSkyAspect(longitudes, natalPoints);
    const key = hit ? `${hit.planet}|${hit.aspect}|${hit.point}` : "";
    if (run && run.key !== key) {
      if (run.date !== today) out.push({ id: `${id}|${run.date}|cal|${run.key}`, date: run.date, kind: "transit", title: run.title, approx: false });
      run = null;
    }
    if (hit) {
      const title = `${hit.planet} ${hit.aspect} the natal ${hit.point === "Ascendant" ? "rising sign" : hit.point}`;
      if (!run) run = { key, best: hit.orb, date, title };
      else if (hit.orb < run.best) {
        run.best = hit.orb;
        run.date = date;
      }
    }
    for (const body of STATION_BODIES) {
      const retro = isRetrograde(body, at);
      const before = prevRetro.get(body);
      if (before !== undefined && before !== retro && offset > 0) {
        out.push({ id: `${id}|${date}|cal|station|${body}`, date, kind: "retrograde", title: `${body} turns ${retro ? "retrograde" : "direct"}`, approx: false });
      }
      prevRetro.set(body, retro);
    }
  }
  if (run && run.date !== today && run.date !== addDays(today, CALENDAR_DAYS)) out.push({ id: `${id}|${run.date}|cal|${run.key}`, date: run.date, kind: "transit", title: run.title, approx: false });

  // Projected next milestone, at the daily floor credit only.
  if (!life.goal.done) {
    const target = Math.floor(life.progress) + 1;
    const days = Math.max(1, Math.ceil((target - life.progress) / DAY_FLOOR));
    const next = life.goal.step < 3 ? life.goal.milestones[life.goal.step + 1] : null;
    out.push({ id: `${id}|cal|projected`, date: addDays(today, days), kind: "milestone", title: next ? `About now: ${next.toLowerCase()}` : "About now: the goal is finished", approx: true });
  }

  // One planned thing per week, sometimes with a gossip partner.
  const firstWeek = Math.floor(dayNumber(today) / 7);
  for (let week = firstWeek; week <= firstWeek + 4; week += 1) {
    const date = new Date((week * 7 + pickIndex(`${id}|plan|${week}|day`, 7)) * 86400000).toISOString().slice(0, 10);
    if (date <= today || date > addDays(today, CALENDAR_DAYS)) continue;
    const partner = life.relationships.length > 0 && pickIndex(`${id}|plan|${week}|with`, 2) === 0
      ? life.relationships[pickIndex(`${id}|plan|${week}|who`, life.relationships.length)]
      : undefined;
    if (partner) {
      const title = fill(PLANNED_WITH[pickIndex(`${id}|plan|${week}|what`, PLANNED_WITH.length)] ?? PLANNED_WITH[0], { name: partner.withName });
      out.push({ id: `${id}|${date}|cal|plan`, date, kind: "planned", title, approx: false, withName: partner.withName });
    } else {
      out.push({ id: `${id}|${date}|cal|plan`, date, kind: "planned", title: PLANNED_SOLO[pickIndex(`${id}|plan|${week}|what`, PLANNED_SOLO.length)] ?? PLANNED_SOLO[0], approx: false });
    }
  }
  return out.sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
}

/** What the lock screen counts: items dated after the day the phone was last opened. */
export function newSince(notifications: readonly PhoneNotification[], openedAt: string | null, timeZone: string): { firstTime: boolean; fresh: PhoneNotification[] } {
  if (!openedAt) return { firstTime: true, fresh: [] };
  const openedDay = civilDateInput(new Date(openedAt), timeZone);
  return { firstTime: false, fresh: notifications.filter((item) => item.date > openedDay) };
}
