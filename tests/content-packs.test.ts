import { describe, expect, it } from "vitest";
import { DAILY_PACK, MARS_PACK, packDailyLine, packGossipLine, packMarsStep } from "../src/brief";

const BANNED = /kimba|bongs|cherry blossom|larobotica|townlink/i;

describe("handover content packs", () => {
  it("are en-AU and follow the content rules", () => {
    expect(DAILY_PACK.locale.language).toBe("en-AU");
    expect(MARS_PACK.locale.dateFormat).toBe("DD/MM/YYYY");
    expect(JSON.stringify(DAILY_PACK) + JSON.stringify(MARS_PACK)).not.toMatch(BANNED);
  });

  it("has all 12 Mars signs with 4 steps and 4 stage assets each", () => {
    expect(MARS_PACK.marsGoalsBySign).toHaveLength(12);
    for (const goal of MARS_PACK.marsGoalsBySign) {
      expect(goal.steps.map((s) => s.step)).toEqual([1, 2, 3, 4]);
      expect(goal.stageAssets).toHaveLength(4);
      goal.steps.forEach((s) => expect(s.roomCopy).toContain(goal.propLabel.split(" ").pop()!));
    }
  });

  it("locks text and reason to the same trigger", () => {
    const line = packDailyLine({ moonSignToday: "Aquarius", mercuryRetrograde: false, aspects: [] }, 1)!;
    const mood = DAILY_PACK.dailyMoods.find((m) => m.id === "moon_aquarius")!;
    expect(line.id).toBe("moon_aquarius");
    expect(mood.texts.indexOf(line.text)).toBe(mood.whyReachedOut.indexOf(line.whyReachedOut));
  });

  it("puts Mercury retrograde first, then aspects, then Moon sign", () => {
    expect(packDailyLine({ moonSignToday: "Taurus", mercuryRetrograde: true, aspects: [] }, 0)!.scrambled).toBe(true);
    const aspect = packDailyLine({ moonSignToday: "Taurus", mercuryRetrograde: false, aspects: [{ planet: "venus", aspect: "trine", target: "natal_moon" }] }, 0)!;
    expect(aspect.id).toBe("venus_trine_natal_moon");
    expect(packDailyLine({ moonSignToday: "Leo", mercuryRetrograde: false, aspects: [] }, 0)!.id).toBe("moon_leo");
    for (const sign of ["Aries", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Pisces"]) {
      const mood = DAILY_PACK.dailyMoods.find((m) => m.id === `moon_${sign.toLowerCase()}`)!;
      expect(mood.texts.length).toBeGreaterThanOrEqual(2);
      expect(mood.whyReachedOut).toHaveLength(mood.texts.length);
      expect(packDailyLine({ moonSignToday: sign, mercuryRetrograde: false, aspects: [] }, 1)!.text).toBe(mood.texts[1]);
    }
  });

  it("gives the Mars prop for a step and fills gossip names", () => {
    expect(packMarsStep("Scorpio", 2)!.roomCopy).toContain("step 3 of 4");
    expect(packMarsStep("nope", 0)).toBeNull();
    expect(packGossipLine("clashingCharts", "Chaos", "Nova", 0)).toMatch(/^Chaos .*Nova/);
  });
});

describe("Mars goal prop art", () => {
  it("falls back to the room's existing art and the pack roomCopy while a stage image is missing", () => {
    const step = packMarsStep("aries", 0)!;
    expect(step.stageAsset).toBeNull();
    expect(step.plannedAsset).toBe("art/props/goals/aries-brazier-1.webp");
    expect(step.roomCopy).toContain("step 1 of 4");
  });

  it("lists missing prop images without failing, and never claims art that is not there", async () => {
    const { existsSync } = await import("node:fs");
    const { GOAL_PROP_ART } = await import("../src/brief");
    const planned = MARS_PACK.marsGoalsBySign.flatMap((goal) => goal.stageAssets);
    const missing = planned.filter((path) => !existsSync(`public/${path}`));
    if (missing.length) console.info(`Mars goal prop art still missing (${missing.length}/${planned.length}):\n  ${missing.join("\n  ")}`);
    for (const path of GOAL_PROP_ART) expect(existsSync(`public/${path}`), path).toBe(true);
  });
});
