import { describe, expect, it } from "vitest";
import { zonedToUtc } from "../src/time";

function clock(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

describe("civil time to UTC", () => {
  it("applies standard time and daylight time", () => {
    expect(zonedToUtc(2024, 1, 15, 12, 0, "America/New_York").toISOString()).toBe("2024-01-15T17:00:00.000Z");
    expect(zonedToUtc(2024, 7, 15, 12, 0, "America/New_York").toISOString()).toBe("2024-07-15T16:00:00.000Z");
    expect(zonedToUtc(2024, 6, 1, 18, 0, "Australia/Perth").toISOString()).toBe("2024-06-01T10:00:00.000Z");
    expect(zonedToUtc(2024, 6, 1, 12, 0, "Australia/Adelaide").toISOString()).toBe("2024-06-01T02:30:00.000Z");
    expect(zonedToUtc(2024, 1, 15, 12, 0, "Australia/Adelaide").toISOString()).toBe("2024-01-15T01:30:00.000Z");
    expect(zonedToUtc(1994, 3, 28, 4, 0, "Asia/Hong_Kong").toISOString()).toBe("1994-03-27T20:00:00.000Z");
    expect(zonedToUtc(1994, 4, 12, 7, 42, "Asia/Singapore").toISOString()).toBe("1994-04-11T23:42:00.000Z");
    expect(zonedToUtc(1991, 11, 20, 11, 41, "Australia/Melbourne").toISOString()).toBe("1991-11-20T00:41:00.000Z");
  });

  it("rejects a spring-forward gap and accepts a repeated fall-back hour", () => {
    expect(() => zonedToUtc(2024, 3, 10, 2, 30, "America/New_York")).toThrow(RangeError);
    const fallen = zonedToUtc(2024, 11, 3, 1, 30, "America/New_York");
    expect(clock(fallen.toISOString(), "America/New_York")).toContain("01:30");
  });
});
