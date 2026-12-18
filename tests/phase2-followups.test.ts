import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { DAY_FLOOR, GOAL_SPAN, MAX_DAY_CREDIT, clampGoalHandover, goalSlotStart, milestoneStates } from "../src/goals";
import { islandLife, type IslandLife } from "../src/island";
import { dayNumber, NO_REPEAT_DAYS, rotatingIndex } from "../src/seed";
import type { Companion } from "../src/storage";
import { GOSSIP, gossipLine, gossipTextLine } from "../src/synastry";
import { civilDateInput } from "../src/time";
import appSource from "../src/app.ts?raw";

const PERTH = { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" };
const MELBOURNE = { label: "Melbourne, Australia", lat: -37.8136, lon: 144.9631, tz: "Australia/Melbourne" };
const DAY = 24 * 60 * 60 * 1000;

function person(id: string, name: string, born: string, hatchedAt: string, place = PERTH): Companion {
  return { id, name, born, place, hatchedAt, lastSeen: hatchedAt, cheeredDates: [] };
}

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

describe("follow-up 1: goal handover overflow", () => {
  // The refreshed goal-done screenshot: Nyx hatched in Melbourne on 1 Jan 2026 at 5:00 am,
  // looked at again on 1 May 2026 without a visit in between.
  const hatched = "2025-12-31T18:00:00.000Z";
  const nyx = person("nyx", "Nyx", hatched, hatched, MELBOURNE);
  const may1 = new Date("2026-04-30T18:00:00.000Z");

  it("drops the leftover credit of the finishing day, landing exactly on the new goal's start", () => {
    const natal = castChart(new Date(nyx.born), MELBOURNE.lat, MELBOURNE.lon);
    // A finishing day whose credit overshoots the boundary.
    expect(clampGoalHandover(natal, 3.999, 3.999 + 0.037)).toBe(4);
    expect(clampGoalHandover(natal, 3.95, 3.95 + MAX_DAY_CREDIT)).toBe(4);
    // Landing exactly on the boundary stays there.
    expect(clampGoalHandover(natal, 3.96, 4)).toBe(4);
    // Days that do not finish a goal are untouched.
    expect(clampGoalHandover(natal, 3.9, 3.99)).toBe(3.99);
    expect(clampGoalHandover(natal, 4, 4.08)).toBe(4.08);
    expect(goalSlotStart(natal, 5.131)).toBe(GOAL_SPAN);
  });

  it("shows the goal-done screenshot (Nyx, 1 May 2026) with That's done and the new goal at milestone 1, nothing ticked", { timeout: 60000 }, () => {
    const life = islandLife(nyx, [nyx], may1);
    expect(life.entries.at(-1)?.date).toBe("2026-05-01");
    expect(life.goal.completedGoal).toBe("open a shop that is still open in ten winters");
    expect(life.goal.goal).toBe("map the reef that nobody has named yet");
    expect(life.goal.step).toBe(0);
    expect(life.goal.stepLabel).toBe(life.goal.milestones[0]);
    expect(milestoneStates(life.goal)).toEqual(["now", "ahead", "ahead", "ahead"]);
  });

  it("starts the new goal at exactly milestone 1 on a finishing day whose credit would overshoot", { timeout: 120000 }, () => {
    const cache = new Map();
    const roster = [
      nyx,
      person("sol", "Sol", "1999-06-15T03:00:00.000Z", "2026-01-01T04:00:00.000Z"),
      person("wren", "Wren", "2001-09-30T21:00:00.000Z", "2026-01-01T04:00:00.000Z"),
      person("ash", "Ash", "2000-03-03T03:00:00.000Z", "2026-02-01T04:00:00.000Z"),
    ];
    let overshoots = 0;
    for (const companion of roster) {
      const start = Date.parse(companion.hatchedAt);
      // Visit every day. The first goal's finish is the first day "That's done" shows.
      let before: IslandLife | null = null;
      let finishDay = -1;
      for (let day = 1; day < 200 && finishDay < 0; day += 1) {
        const now = new Date(start + day * DAY);
        const life = islandLife({ ...companion, lastSeen: new Date(now.getTime() - DAY).toISOString() }, [companion], now, cache);
        if (life.goal.completedGoal) finishDay = day;
        else before = life;
      }
      expect(finishDay, companion.id).toBeGreaterThan(0);
      expect(before).not.toBeNull();
      if (!before) continue;
      const finishedAt = new Date(start + finishDay * DAY);
      const boundary = Math.ceil(before.progress / GOAL_SPAN) * GOAL_SPAN;
      expect(before.progress).toBeLessThan(boundary);
      // The finishing day earns at least DAY_FLOOR. When the day before sat closer to the
      // boundary than that, the finishing day's credit would have carried past it.
      if (boundary - before.progress < DAY_FLOOR) overshoots += 1;

      // Seen on the finishing day itself.
      const onFinish = islandLife({ ...companion, lastSeen: new Date(finishedAt.getTime() - DAY).toISOString() }, [companion], finishedAt, cache);
      expect(onFinish.goal.completedGoal).toBe(before.goal.goal);
      expect(onFinish.goal.goal).not.toBe(before.goal.goal);
      expect(onFinish.progress, companion.id).toBe(boundary);
      expect(onFinish.goal.step).toBe(0);
      expect(milestoneStates(onFinish.goal)).toEqual(["now", "ahead", "ahead", "ahead"]);

      // Not looked at for weeks after the finish: still "That's done", still milestone 1.
      const later = islandLife({ ...companion, lastSeen: new Date(finishedAt.getTime() - DAY).toISOString() }, [companion], new Date(finishedAt.getTime() + 20 * DAY), cache);
      expect(later.goal.completedGoal).toBe(before.goal.goal);
      expect(later.goal.step).toBe(0);
      expect(milestoneStates(later.goal)).toEqual(["now", "ahead", "ahead", "ahead"]);

      // Looked in after the celebration is over: the new goal carries on from its own start,
      // so it is only as far along as the days since the finish earned.
      const seenAfter = islandLife({ ...companion, lastSeen: new Date(finishedAt.getTime() + 2 * DAY).toISOString() }, [companion], new Date(finishedAt.getTime() + 3 * DAY), cache);
      expect(seenAfter.goal.completedGoal).toBeNull();
      expect(seenAfter.goal.goal).toBe(onFinish.goal.goal);
      expect(seenAfter.progress).toBeGreaterThanOrEqual(boundary);
      expect(seenAfter.progress).toBeLessThan(boundary + 4 * MAX_DAY_CREDIT);
      expect(seenAfter.goal.step).toBe(0);
    }
    expect(overshoots).toBeGreaterThan(0);
  });

  it("keeps That's done and milestone 1 together on every day the celebration is showing", { timeout: 120000 }, () => {
    const cache = new Map();
    let shown = 0;
    for (let day = 1; day < 200; day += 1) {
      const now = new Date(Date.parse(hatched) + day * DAY);
      const life = islandLife(nyx, [nyx], now, cache);
      if (!life.goal.completedGoal || life.goal.goal === life.goal.completedGoal) continue;
      shown += 1;
      expect(life.goal.step, civilDateInput(now, MELBOURNE.tz)).toBe(0);
      expect(milestoneStates(life.goal)).toEqual(["now", "ahead", "ahead", "ahead"]);
    }
    expect(shown).toBeGreaterThan(20);
  });

  it("carries on from the start of the new goal once the celebration has been seen", { timeout: 60000 }, () => {
    const cache = new Map();
    // Finished 6 April 2026 and looked at that day. The next day still says That's done, held at
    // milestone 1; from the day after, the celebration is over and the new goal moves on from 4.
    const finish = new Date(Date.parse(hatched) + 95 * DAY);
    const dayAfter = islandLife({ ...nyx, lastSeen: finish.toISOString() }, [nyx], new Date(finish.getTime() + DAY), cache);
    expect(dayAfter.goal.completedGoal).toBe("open a shop that is still open in ten winters");
    expect(dayAfter.goal.step).toBe(0);
    const later = islandLife({ ...nyx, lastSeen: new Date(finish.getTime() + DAY).toISOString() }, [nyx], new Date(finish.getTime() + 2 * DAY), cache);
    expect(later.goal.completedGoal).toBeNull();
    expect(later.goal.goal).toBe("map the reef that nobody has named yet");
    expect(later.progress).toBeGreaterThan(GOAL_SPAN);
    expect(later.progress).toBeLessThan(GOAL_SPAN + 3 * MAX_DAY_CREDIT);
    expect(later.goal.step).toBe(0);
  });
});

describe("follow-up 2: the daily text and the diary never share today's gossip line", () => {
  it("picks a different template for the text than for the diary on the same day, for every tag", () => {
    for (const tag of Object.keys(GOSSIP)) {
      for (const owner of ["nyx", "sol", "wren", "io"]) {
        for (let day = 0; day < 60; day += 1) {
          const date = new Date(Date.UTC(2026, 0, 1) + day * DAY).toISOString().slice(0, 10);
          const diary = gossipLine(tag, owner, date, "Nyx");
          const text = gossipTextLine(tag, owner, date, "Nyx");
          expect(text, `${tag} ${owner} ${date}`).not.toBe(diary);
          expect(text).toContain("Nyx");
          expect(GOSSIP[tag]?.some((template) => template.replace(/\{name\}/g, "Nyx") === text)).toBe(true);
        }
      }
    }
  });

  it("keeps the text's gossip from repeating inside any 7-day window", () => {
    for (const tag of Object.keys(GOSSIP)) {
      const days = Array.from({ length: 30 }, (_, day) => {
        const date = new Date(Date.UTC(2026, 4, 1) + day * DAY).toISOString().slice(0, 10);
        return { date, text: gossipTextLine(tag, "nyx", date, "Io") };
      });
      expect(repeatsInsideWindow(days), tag).toBeNull();
      const indices = new Set(days.slice(0, 7).map((day) => day.text));
      expect(indices.size).toBe(7);
    }
    expect(rotatingIndex("nyx|gossip|rivals", "2026-05-01", 7)).toBe(rotatingIndex("nyx|gossip|rivals", "2026-05-01", 7));
  });

  it("never shows the same gossip line in today's text and today's diary entry, across companions and days", { timeout: 120000 }, () => {
    const hatched = "2026-03-01T04:00:00.000Z";
    const roster = [
      person("nyx", "Nyx", "2000-01-01T12:00:00.000Z", hatched),
      person("sol", "Sol", "1999-06-15T03:00:00.000Z", hatched),
      person("wren", "Wren", "2001-09-30T21:00:00.000Z", hatched),
      person("ash", "Ash", "2000-03-03T03:00:00.000Z", hatched),
      person("io", "Io", "2002-06-01T06:00:00.000Z", hatched),
    ];
    const cache = new Map();
    let both = 0;
    let differed = 0;
    for (const owner of roster) {
      const textGossip: { date: string; text: string }[] = [];
      for (let day = 1; day < 91; day += 1) {
        const now = new Date(Date.parse(hatched) + day * DAY);
        const life = islandLife(owner, roster, now, cache);
        const today = life.entries.at(-1);
        expect(today?.date).toBe(civilDateInput(now, PERTH.tz));
        if (life.textGossip) textGossip.push({ date: today?.date ?? "", text: life.textGossip });
        if (!today?.gossip) {
          expect(life.textGossip, `${owner.id} ${today?.date}`).toBeNull();
          continue;
        }
        expect(life.textGossip, `${owner.id} ${today.date}`).not.toBeNull();
        both += 1;
        if (life.textGossip !== today.gossip) differed += 1;
        expect(life.textGossip, `${owner.id} ${today.date}: ${today.gossip}`).not.toBe(today.gossip);
        // Same partner: both lines name the same companion.
        const names = roster.filter((who) => who.id !== owner.id).map((who) => who.name);
        const diaryPartner = names.find((name) => today.gossip?.includes(name));
        expect(life.textGossip?.includes(diaryPartner ?? "?"), `${owner.id} ${today.date}`).toBe(true);
      }
      expect(repeatsInsideWindow(textGossip), `${owner.id} text gossip`).toBeNull();
    }
    expect(both).toBeGreaterThan(20);
    expect(differed).toBe(both);
  });

  // The inline daily text bubble was removed with the phone mock (PR 100), so only the old diary-gossip source stays banned.
  it("never feeds the diary's gossip line to a text bubble", () => {
    expect(appSource).not.toContain("return latest?.gossip ?? \"\";");
  });
});
