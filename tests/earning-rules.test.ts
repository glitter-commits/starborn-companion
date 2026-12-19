// @ts-nocheck
import { describe, expect, it } from "vitest";
import { islandLife } from "../src/island";
import { EARNING_RULES_FROM, goalStepShards, NOON_CHECK_IN, phoneLife } from "../src/phone/phoneLife";
import { EARN_NOON } from "../src/phone/phoneCopy";

function person(id: string, hatched: string) {
  return {
    id, name: id, born: "2000-01-01T12:00:00.000Z",
    place: { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" },
    hatchedAt: hatched, lastSeen: hatched, cheeredDates: [],
  };
}

function wallet(id: string, hatched: string, at: string) {
  const one = person(id, hatched);
  const now = new Date(at);
  return phoneLife(one, [one], islandLife(one, [one], now), now).wallet;
}

describe("Bible v2 earning rules", () => {
  it("goal steps pay 5, 6, 7 then 8 for the step that finishes a goal", () => {
    expect([1, 2, 3, 4, 5, 8].map(goalStepShards)).toEqual([5, 6, 7, 8, 5, 8]);
  });

  it("pays a +3 noon check-in every day from the switch-over, and keeps older days as they were", () => {
    const before = wallet("nyx", "2026-11-15T04:00:00.000Z", "2026-12-19T04:00:00.000Z");
    const after = wallet("nyx", "2026-11-15T04:00:00.000Z", "2027-01-10T04:00:00.000Z");
    const old = after.receipts.filter((r) => r.date < EARNING_RULES_FROM);
    expect(JSON.stringify(old)).toBe(JSON.stringify(before.receipts));
    const noon = after.receipts.filter((r) => r.date >= EARNING_RULES_FROM && r.id.endsWith("|wallet|earn"));
    expect(noon.length).toBeGreaterThan(20);
    for (const r of noon) {
      expect(r.shards).toBe(NOON_CHECK_IN);
      expect(r.item).toBe(EARN_NOON);
    }
  });

  it("goal step bonuses after the switch-over pay 5 to 8, never the old 10", () => {
    const w = wallet("io", "2026-12-20T04:00:00.000Z", "2027-03-01T04:00:00.000Z");
    const bonuses = w.receipts.filter((r) => r.id.endsWith("|wallet|bonus"));
    expect(bonuses.length).toBeGreaterThan(1);
    for (const r of bonuses) expect(r.shards).toBeGreaterThanOrEqual(5), expect(r.shards).toBeLessThanOrEqual(8);
    expect(w.balance).toBe(w.receipts.reduce((sum, r) => sum + r.shards, 0));
  });
});
