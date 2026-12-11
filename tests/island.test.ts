import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { allDiaryLines } from "../src/diaryCopy";
import { allMilestoneLines, REPLAY_CAP } from "../src/goals";
import { islandLife, replayRoster } from "../src/island";
import { allStatusLines } from "../src/status";
import type { Companion } from "../src/storage";
import { allGossipLines, gossipLine, gossipTagIds, synastryTags } from "../src/synastry";
import { civilDateInput, zonedToUtc } from "../src/time";

const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;

function person(id: string, hatched: Date, seen: Date, name = id): Companion {
  return {
    id,
    name,
    born: "2000-01-01T12:00:00.000Z",
    place: { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" },
    hatchedAt: hatched.toISOString(),
    lastSeen: seen.toISOString(),
    cheeredDates: [],
  };
}

describe("island life", () => {
  const hatched = new Date("2026-03-01T04:00:00.000Z");
  const seen = new Date("2026-03-10T04:00:00.000Z");
  const today = new Date("2026-03-20T04:00:00.000Z");

  it("is the same story every time for the same companion and date", () => {
    const nyx = person("nyx", hatched, seen, "Nyx");
    const first = islandLife(nyx, [nyx], today);
    const second = islandLife(nyx, [nyx], today);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.entries.length).toBeGreaterThan(0);
    expect(first.entries.length).toBeLessThanOrEqual(7);
  });

  it("changes the diary day across midnight in Perth", () => {
    const late = zonedToUtc(2024, 6, 15, 23, 30, "Australia/Perth");
    const early = zonedToUtc(2024, 6, 16, 0, 30, "Australia/Perth");
    expect(civilDateInput(late, "Australia/Perth")).toBe("2024-06-15");
    expect(civilDateInput(early, "Australia/Perth")).toBe("2024-06-16");
    const nyx = person("nyx", zonedToUtc(2024, 6, 10, 12, 0, "Australia/Perth"), late, "Nyx");
    const night = islandLife(nyx, [nyx], late);
    const morning = islandLife(nyx, [nyx], early);
    expect(night.entries.at(-1)?.date).toBe("2024-06-15");
    expect(morning.entries.at(-1)?.date).toBe("2024-06-16");
  });

  it("never lets progress go backwards, and caps the exact replay", () => {
    const start = new Date("2026-01-01T04:00:00.000Z");
    const nyx = person("nyx", start, start, "Nyx");
    let previous = 0;
    for (let day = 0; day < 30; day += 1) {
      const at = new Date(start.getTime() + day * 24 * 60 * 60 * 1000);
      const life = islandLife(nyx, [nyx], at);
      expect(life.progress).toBeGreaterThanOrEqual(previous);
      previous = life.progress;
    }
    const far = new Date(start.getTime() + 200 * 24 * 60 * 60 * 1000);
    const long = islandLife(nyx, [nyx], far);
    expect(long.olderDays).toBeGreaterThan(0);
    expect(long.entries.length).toBeLessThanOrEqual(7);
    expect(long.progress).toBeGreaterThan(previous);
    expect(REPLAY_CAP).toBe(120);
    const mid = islandLife(nyx, [nyx], new Date(start.getTime() + 18 * 24 * 60 * 60 * 1000));
    const late = islandLife(nyx, [nyx], new Date(start.getTime() + 110 * 24 * 60 * 60 * 1000));
    expect(mid.progress).toBeGreaterThan(0.3);
    expect(mid.progress).toBeLessThan(4);
    expect(late.progress).toBeGreaterThanOrEqual(4);
    expect(late.goal.completedGoal === null || late.goal.goal.length > 0).toBe(true);
  });

  it("replays 120 days for three companions in under 500ms", () => {
    const end = new Date("2026-06-01T04:00:00.000Z");
    const begin = new Date("2026-02-01T04:00:00.000Z");
    const roster = [0, 1, 2].map((index) => person(`c${index}`, begin, begin, `C${index}`));
    const started = performance.now();
    const lives = replayRoster(roster, end);
    expect(performance.now() - started).toBeLessThan(500);
    expect(lives).toHaveLength(3);
  });
});

describe("words and relationships", () => {
  it("keeps diary, status, gossip and milestones clear of guilt and cruelty", () => {
    const lines = [...allDiaryLines(), ...allStatusLines(), ...allGossipLines(), ...allMilestoneLines()];
    for (const line of lines) expect(line, line).not.toMatch(BANNED);
    for (const tag of gossipTagIds()) {
      for (const line of [gossipLine(tag, "a", "2026-04-01", "Sol"), gossipLine(tag, "b", "2026-04-02", "Sol"), gossipLine(tag, "c", "2026-04-03", "Sol")]) {
        expect(line, tag).not.toMatch(BANNED);
      }
    }
  });

  it("uses the same tags either way around, and can word them differently", () => {
    const when = new Date("2001-05-05T04:00:00.000Z");
    const place = { lat: -31.95, lon: 115.86 };
    const first = castChart(when, place.lat, place.lon);
    const second = castChart(new Date(when.getTime() + 60 * 1000), place.lat, place.lon);
    expect(synastryTags(first, second)).toEqual(synastryTags(second, first));
    let differed = false;
    for (let day = 1; day <= 40; day += 1) {
      const date = `2026-05-${String(day).padStart(2, "0")}`;
      if (gossipLine("rivals", "speaker-a", date, "Sol") !== gossipLine("rivals", "speaker-b", date, "Sol")) differed = true;
    }
    expect(differed).toBe(true);
  });
});
