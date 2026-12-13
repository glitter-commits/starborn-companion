import { describe, expect, it } from "vitest";
import { rosterStatuses, statusLine, statusNow } from "../src/status";
import { rosterLiveStatus } from "../src/room/starlingInfo";
import type { Companion } from "../src/storage";

const place = (tz: string) => ({ label: tz, lat: 0, lon: 0, tz });
const who = (id: string, tz: string): Companion => ({ id, name: id, born: "1999-08-04T10:30:00.000Z", place: place(tz), hatchedAt: "2026-12-01T00:00:00.000Z", lastSeen: "2026-12-01T00:00:00.000Z", cheeredDates: [] });

describe("roster status lines do not repeat", () => {
  // 13 Dec 2026, 21:10 in Perth: night for Vesper (Perth) and Lumi (Tokyo), both on the same air-Moon line.
  const when = new Date("2026-12-13T13:10:00Z");

  it("gives the second Starling on the same line the next option in that band", () => {
    const vesper = who("v", "Australia/Perth");
    const lumi = who("l", "Asia/Tokyo");
    const own = statusLine(when, "Australia/Perth");
    expect(own).toBe(statusLine(when, "Asia/Tokyo"));
    const lines = rosterStatuses([vesper, lumi], when);
    expect(lines.get("v")?.line).toBe(own);
    expect(lines.get("l")?.line).not.toBe(own);
    expect(lines.get("l")?.line.length).toBeGreaterThan(0);
  });

  it("keeps four Starlings in one band all different, deterministically", () => {
    const list = [who("a", "Australia/Perth"), who("b", "Australia/Perth"), who("c", "Australia/Perth"), who("d", "Australia/Perth")];
    const first = [...rosterStatuses(list, when).values()].map((s) => s.line);
    expect(new Set(first).size).toBe(4);
    const again = [...rosterStatuses(list, when).values()].map((s) => s.line);
    expect(again).toEqual(first);
  });

  it("carries presence with the chosen line, and leaves a lone Starling on its own line", () => {
    const solo = who("s", "Australia/Perth");
    expect(rosterStatuses([solo], when).get("s")).toEqual(statusNow(when, "Australia/Perth"));
    const list = [who("a", "Australia/Perth"), who("b", "Australia/Perth")];
    const second = rosterLiveStatus(list, list[1]!, when);
    const entryLine = rosterStatuses(list, when).get("b")!;
    expect(second.line).toBe(entryLine.line);
    expect(second.presence).toBe(entryLine.presence);
  });
});
