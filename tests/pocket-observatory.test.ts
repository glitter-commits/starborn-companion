import { describe, expect, it } from "vitest";
import { natalMoonComfort, natalMarsDrive } from "../src/copy";
import { MUSE_MOODS, packDailyLine } from "../src/brief";
import { TOPICS } from "../src/phone/phoneCopy";
import { PICK_UP, templateId, TEMPLATES } from "../src/call/lineParts";
import { COVE_LINES, coveLine } from "../src/islands/cove";
import { WATERED_LINES, wateredLine } from "../src/islands/islandActivityCopy";

describe("Pocket Observatory additions", () => {
  it("uses the twelve distinct natal Moon and Mars voices, independently", () => {
    const moon = Array.from({length:12}, (_,i) => natalMoonComfort(i*30+15));
    const mars = Array.from({length:12}, (_,i) => natalMarsDrive(i*30+15));
    expect(new Set([...moon,...mars]).size).toBe(24);
    expect(moon[11]).toContain("soft song");
    expect(mars[0]).toContain("hands moving");
  });
  it("uses new planet lines only on their matching sign", () => {
    for (const mood of MUSE_MOODS) {
      const sky = {moonSignToday:"Aries",mercuryRetrograde:false,aspects:[],planetSigns:{[mood.trigger.planet]:mood.trigger.sign!}};
      expect(packDailyLine(sky,3)?.text).toBe(mood.texts[1]);
      expect(packDailyLine({...sky,planetSigns:{}},3)?.id).toBe("moon_aries");
    }
  });
  it("expands each feed category and registers new call pickups for voice", () => {
    for (const {posts} of Object.values(TOPICS)) expect(posts).toHaveLength(9);
    for (const pool of Object.values(PICK_UP)) for (const line of pool) expect(TEMPLATES.get(templateId(line))).toBe(line);
    expect(PICK_UP.away.every(line=>line.includes("{away}"))).toBe(true);
  });
  it("reaches new Cove and water dialogue through the existing pickers", () => {
    expect(coveLine("jetty",.999)).toBe(COVE_LINES.jetty.at(-1));
    const lines = new Set(Array.from({length:100},(_,i)=>wateredLine("2026-12-"+i)));
    expect(lines.has(WATERED_LINES.at(-1)!)).toBe(true);
  });
});
