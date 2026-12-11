import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { allDiaryLines, EVENT_LINES, GOAL_NOTES, MOON_FILLER, QUIET_STRETCH, eventLine, fillerLine, goalNoteLine, stretchLine } from "../src/diaryCopy";
import { sentenceCase } from "../src/format";
import { goalCardTitle, goalChartRow, milestoneStates, MILESTONES } from "../src/goals";
import { islandLife, voiceBrief, type IslandLife } from "../src/island";
import { composeDaily } from "../src/reading";
import { dayNumber, NO_REPEAT_DAYS, rotatingIndex } from "../src/seed";
import { statusLine } from "../src/status";
import type { Companion } from "../src/storage";
import { GOSSIP, fillGossip, gossipLine, synastryTags } from "../src/synastry";
import { civilDateInput, noonInZone } from "../src/time";
import appSource from "../src/app.ts?raw";
import cssSource from "../src/style.css?raw";
import htmlSource from "../index.html?raw";

const PERTH = { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" };
const DAY = 24 * 60 * 60 * 1000;

function person(id: string, name: string, born: string, hatchedAt: string): Companion {
  return { id, name, born, place: PERTH, hatchedAt, lastSeen: hatchedAt, cheeredDates: [] };
}

function datesFrom(start: string, count: number): string[] {
  const first = new Date(`${start}T00:00:00.000Z`).getTime();
  return Array.from({ length: count }, (_, index) => new Date(first + index * DAY).toISOString().slice(0, 10));
}

/** True when any two entries that sit inside the same 7-day window have the same text. */
function repeatsInsideWindow(days: { date: string; text: string }[]): string | null {
  for (let left = 0; left < days.length; left += 1) {
    for (let right = left + 1; right < days.length; right += 1) {
      const a = days[left];
      const b = days[right];
      if (!a || !b) continue;
      if (dayNumber(b.date) - dayNumber(a.date) < NO_REPEAT_DAYS && a.text === b.text) return `${a.date} and ${b.date}: ${a.text}`;
    }
  }
  return null;
}

describe("fix 1: diary variety", () => {
  it("gives every diary family at least 6 templates (7 here, so a 7-day window can never run out)", () => {
    const families: [string, readonly string[]][] = [
      ["stretch", QUIET_STRETCH],
      ["goal notes", GOAL_NOTES],
      ...Object.entries(EVENT_LINES).flatMap(([planet, byFamily]) =>
        Object.entries(byFamily).map(([family, lines]): [string, readonly string[]] => [`${planet}/${family}`, lines]),
      ),
      ...Object.entries(MOON_FILLER).map(([sign, lines]): [string, readonly string[]] => [`moon/${sign}`, lines]),
      ...Object.entries(GOSSIP).map(([tag, lines]): [string, readonly string[]] => [`gossip/${tag}`, lines]),
    ];
    expect(families.length).toBe(1 + 1 + 18 + 12 + 10);
    for (const [name, lines] of families) {
      expect(lines.length, name).toBeGreaterThanOrEqual(6);
      expect(lines.length, name).toBeGreaterThanOrEqual(NO_REPEAT_DAYS);
      expect(new Set(lines).size, `${name} has duplicates`).toBe(lines.length);
    }
  });

  it("never shares a line between two diary families", () => {
    const lines = allDiaryLines();
    expect(new Set(lines).size).toBe(lines.length);
  });

  it("never repeats a template inside any 7-day window, even when every day is the same family (30 days, several starts)", () => {
    for (const start of ["2026-02-10", "2026-12-20", "2027-02-20"]) {
      const dates = datesFrom(start, 30);
      for (const owner of ["nyx", "sol", "wren"]) {
        const checks: Record<string, (date: string) => string> = {
          event: (date) => eventLine("Mars", "hard", owner, date),
          filler: (date) => fillerLine("Pisces", owner, date),
          stretch: (date) => stretchLine(owner, date),
          goalNote: (date) => goalNoteLine(owner, date),
          gossip: (date) => gossipLine("rivals", owner, date, "Sol"),
        };
        for (const [name, pick] of Object.entries(checks)) {
          const days = dates.map((date) => ({ date, text: pick(date) }));
          expect(repeatsInsideWindow(days), `${name} ${owner} ${start}`).toBeNull();
        }
      }
    }
  });

  it("picks the same template for the same companion and date, wherever the replay began", () => {
    expect(rotatingIndex("nyx|x", "2026-05-05", 7)).toBe(rotatingIndex("nyx|x", "2026-05-05", 7));
    const seen = new Set(datesFrom("2026-05-01", 7).map((date) => rotatingIndex("nyx|x", date, 7)));
    expect(seen.size).toBe(7);
  });

  it("replays 30 consecutive days through islandLife with no repeated diary line, goal note, gossip or fold line in any 7-day window", { timeout: 60000 }, () => {
    const hatched = "2026-03-01T04:00:00.000Z";
    const roster = [
      person("nyx", "Nyx", "2000-01-01T12:00:00.000Z", hatched),
      person("sol", "Sol", "1999-06-15T03:00:00.000Z", hatched),
      person("wren", "Wren", "2001-09-30T21:00:00.000Z", hatched),
    ];
    const cache = new Map();
    for (const companion of roster) {
      const diary: { date: string; text: string }[] = [];
      const notes: { date: string; text: string }[] = [];
      const gossip: { date: string; text: string }[] = [];
      const folds: { date: string; text: string }[] = [];
      for (let day = 8; day < 38; day += 1) {
        const now = new Date(Date.parse(hatched) + day * DAY);
        const life = islandLife(companion, roster, now, cache);
        const today = life.entries[life.entries.length - 1];
        expect(today?.date).toBe(civilDateInput(now, PERTH.tz));
        if (!today) continue;
        diary.push({ date: today.date, text: today.text });
        if (today.goalNote) notes.push({ date: today.date, text: today.goalNote });
        if (today.gossip) gossip.push({ date: today.date, text: today.gossip });
        if (life.folded) folds.push({ date: today.date, text: life.folded });
      }
      expect(diary).toHaveLength(30);
      expect(repeatsInsideWindow(diary), `${companion.id} diary`).toBeNull();
      expect(repeatsInsideWindow(notes), `${companion.id} goal notes`).toBeNull();
      expect(repeatsInsideWindow(gossip), `${companion.id} gossip`).toBeNull();
      expect(repeatsInsideWindow(folds), `${companion.id} fold`).toBeNull();
    }
  });
});

describe("fix 2: gossip in the diary owner's voice", () => {
  const FIRST_PERSON = /\b(I|we|our|my|me|us|mine)\b/;
  const NAME_COLON = /^\s*[^.!?:]{1,40}:\s/;

  it("writes every template in first person, naming the other companion and never as 'Name: quote'", () => {
    for (const [tag, lines] of Object.entries(GOSSIP)) {
      for (const template of lines) {
        expect(template, `${tag}: ${template}`).toContain("{name}");
        expect(template, `${tag}: ${template}`).toMatch(FIRST_PERSON);
        expect(fillGossip(template, "Nyx"), template).not.toMatch(NAME_COLON);
        expect(template).not.toMatch(/\{name\}:/);
        expect(template).not.toMatch(/["“”]/);
      }
    }
    expect(fillGossip("{name} and I like the same candles.", "Nyx")).toBe("Nyx and I like the same candles.");
    expect(gossipLine("rivals", "sol", "2026-05-05", "Nyx")).toContain("Nyx");
  });

  it("shows real gossip entries in the diary owner's voice, with the partner's name and no 'Name:' prefix", { timeout: 60000 }, () => {
    const hatched = "2026-03-01T04:00:00.000Z";
    const roster = [
      person("nyx", "Nyx", "2000-01-01T12:00:00.000Z", hatched),
      person("sol", "Sol", "1999-06-15T03:00:00.000Z", hatched),
      person("wren", "Wren", "2001-09-30T21:00:00.000Z", hatched),
      person("ash", "Ash", "2000-03-03T03:00:00.000Z", hatched),
    ];
    const natal = new Map(roster.map((who) => [who.id, castChart(new Date(who.born), PERTH.lat, PERTH.lon)]));
    let related = 0;
    for (const a of roster) for (const b of roster) if (a.id !== b.id && synastryTags(natal.get(a.id)!, natal.get(b.id)!).length > 0) related += 1;
    expect(related).toBeGreaterThan(0);

    const cache = new Map();
    let seen = 0;
    for (const owner of roster) {
      const others = roster.filter((who) => who.id !== owner.id).map((who) => who.name);
      for (let day = 8; day < 68; day += 1) {
        const life = islandLife(owner, roster, new Date(Date.parse(hatched) + day * DAY), cache);
        for (const entry of life.entries) {
          if (!entry.gossip) continue;
          seen += 1;
          expect(entry.gossip, entry.gossip).toMatch(FIRST_PERSON);
          expect(entry.gossip, entry.gossip).not.toMatch(NAME_COLON);
          for (const name of [...others, owner.name]) expect(entry.gossip, entry.gossip).not.toContain(`${name}:`);
          expect(others.some((name) => entry.gossip?.includes(name)), entry.gossip).toBe(true);
          expect(entry.gossip).not.toContain("{name}");
        }
      }
    }
    expect(seen).toBeGreaterThan(10);
  });
});

describe("fix 3: goal handover", () => {
  const hatched = "2026-03-01T04:00:00.000Z";
  const nyx = person("nyx", "Nyx", "2000-01-01T12:00:00.000Z", hatched);

  function firstHandover(): { life: IslandLife; now: Date } {
    const cache = new Map();
    for (let day = 1; day < 119; day += 1) {
      const now = new Date(Date.parse(hatched) + day * DAY);
      const life = islandLife(nyx, [nyx], now, cache);
      if (life.goal.completedGoal) return { life, now };
    }
    throw new Error("no goal finished in 118 days");
  }

  it("moves the From the chart Goal row, daily text, VoiceBrief and memory onto the new goal, at milestone 1 with nothing ticked", { timeout: 60000 }, () => {
    const { life, now } = firstHandover();
    const natal = castChart(new Date(nyx.born), PERTH.lat, PERTH.lon);
    const finished = life.goal.completedGoal ?? "";
    const next = life.goal.goal;
    expect(finished.length).toBeGreaterThan(0);
    expect(next).not.toBe(finished);

    // The new goal starts at milestone 1 with nothing ticked.
    expect(life.goal.step).toBe(0);
    expect(life.goal.stepLabel).toBe(life.goal.milestones[0]);
    expect(milestoneStates(life.goal)).toEqual(["now", "ahead", "ahead", "ahead"]);
    expect(milestoneStates(life.goal).filter((state) => state === "done")).toHaveLength(0);
    expect(life.goal.milestones).not.toBe(MILESTONES[0]);

    // 1. "From the chart" Goal row.
    const [label, text, source] = goalChartRow(life.goal, natal);
    expect(label).toBe("Goal");
    expect(text).toBe(sentenceCase(next));
    expect(text.toLowerCase()).not.toContain(finished);
    expect(source.startsWith(`${life.goal.planet} in `)).toBe(true);
    expect(source.startsWith("Mars in ")).toBe(life.goal.planet === "Mars");

    // 2. Daily text.
    const skyDay = noonInZone(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate(), PERTH.tz);
    const daily = composeDaily(nyx, natal, skyDay, next);
    expect(daily.mercuryRetrograde).toBe(false);
    expect(daily.message).toContain(`Still working to ${next}.`);
    expect(daily.message).not.toContain(finished);
    expect(daily.brief.goal).toBe(next);

    // 3. VoiceBrief.
    const brief = voiceBrief(daily.brief, life, statusLine(now, PERTH.tz));
    expect(brief.goal).toBe(next);
    expect(brief.milestone.goal).toBe(next);
    expect(brief.milestone.step).toBe(1);
    expect(brief.milestone.stepLabel).toBe(life.goal.milestones[0]);
    expect(brief.milestone.completedGoal).toBe(finished);

    // 4. Memory: the finished goal is recorded once, the new goal is picked up on the same day,
    // and nothing noted afterwards talks about the old goal.
    const finishing = life.memory.findIndex((note) => note.line === `finishing the goal to ${finished}`);
    expect(finishing).toBeGreaterThanOrEqual(0);
    const handoverDate = life.memory[finishing]?.date ?? "";
    const starting = life.memory.filter((note) => note.line === `starting on the goal to ${next}`);
    expect(starting).toHaveLength(1);
    expect(starting[0]?.date).toBe(handoverDate);
    for (const note of life.memory.slice(finishing + 1)) {
      expect(note.line, note.line).not.toContain(finished);
    }
  });

  it("keeps using the new goal as it moves through milestones 2 to 4 and never reaches back to the old one", { timeout: 60000 }, () => {
    const natal = castChart(new Date(nyx.born), PERTH.lat, PERTH.lon);
    const cache = new Map();
    const finishedNow = firstHandover();
    const finished = finishedNow.life.goal.completedGoal ?? "";
    let lastStep = 0;
    // Look in on the finish day, then keep visiting daily, as a player would. While "That's done"
    // is showing the new goal is held at milestone 1 (see phase2-followups tests), so the walk
    // through milestones 2 to 4 is checked from the visit after the celebration has been seen.
    const lookedOnFinish = finishedNow.now.toISOString();
    const finishDay = Math.round((finishedNow.now.getTime() - Date.parse(hatched)) / DAY);
    for (let day = finishDay; day < 118; day += 1) {
      const now = new Date(Date.parse(hatched) + day * DAY);
      const previousVisit = new Date(now.getTime() - DAY).toISOString();
      const lastSeen = day === finishDay ? nyx.lastSeen : previousVisit > lookedOnFinish ? previousVisit : lookedOnFinish;
      const life = islandLife({ ...nyx, lastSeen }, [nyx], now, cache);
      if (life.goal.goal === finished) continue;
      expect(life.goal.step).toBeGreaterThanOrEqual(lastStep);
      lastStep = life.goal.step;
      expect(goalChartRow(life.goal, natal)[1]).toBe(sentenceCase(life.goal.goal));
      for (const note of life.memory.filter((entry) => entry.line.startsWith("a milestone on the goal to "))) {
        if (note.date > (life.memory.find((m) => m.line === `finishing the goal to ${finished}`)?.date ?? "9")) {
          expect(note.line).not.toContain(finished);
        }
      }
    }
    expect(lastStep).toBeGreaterThanOrEqual(1);
  });
});

describe("fix 4: sentence-case goal title", () => {
  it("capitalises only the first letter of the goal on the goal card", () => {
    expect(goalCardTitle({ goal: "race the path to the lighthouse before the tide turns" })).toBe("Race the path to the lighthouse before the tide turns");
    expect(goalCardTitle({ goal: "open a shop that is still open in ten winters" })).toBe("Open a shop that is still open in ten winters");
    expect(goalCardTitle({ goal: "" })).toBe("");
  });

  it("has no CSS that would upper-case, lower-case or title-case the goal title", () => {
    const css = cssSource;
    const html = htmlSource;
    expect(html).toContain('id="goalTitle"');
    const rules = css.split("}").filter((rule: string) => /goalTitle|goalCard/.test(rule.split("{")[0] ?? ""));
    for (const rule of rules) expect(rule).not.toMatch(/text-transform|font-variant/);
  });

  it("is used by app.ts for the goal card and the From the chart row", () => {
    const app = appSource;
    expect(app).toContain('#goalTitle").textContent = goalCardTitle(life.goal)');
    expect(app).toContain("goalChartRow(life.goal, natal)");
  });
});
