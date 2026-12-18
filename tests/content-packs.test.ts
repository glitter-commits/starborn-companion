import { describe, expect, it } from "vitest";
import livePack from "../src/data/starborn-live-content-pack.json";
import museLines from "../src/data/museLines.json";
import { DAILY_PACK, GOAL_PROP_ART, MARS_PACK, packDailyLine, packGossipLine, packMarsStep } from "../src/brief";

const BANNED = /kimba|chaos|bongs|cherry blossom|larobotica|townlink/i;

describe("handover content packs", () => {
  it("are en-AU and follow the content rules", () => {
    expect(DAILY_PACK.locale.language).toBe("en-AU");
    expect(MARS_PACK.locale.dateFormat).toBe("DD/MM/YYYY");
    expect(JSON.stringify(DAILY_PACK) + JSON.stringify(MARS_PACK) + JSON.stringify(livePack) + JSON.stringify(museLines)).not.toMatch(BANNED);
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
    expect(packGossipLine("clashingCharts", "Orbit", "Nova", 0)).toMatch(/^Orbit .*Nova/);
  });
});

describe("Mars goal prop art", () => {
  it("uses the four installed Aries stages in order", () => {
    for (let index = 0; index < 4; index++) {
      const step = packMarsStep("aries", index)!;
      expect(step.stageAsset).toBe(`art/props/goals/aries-brazier-${index + 1}.webp`);
      expect(step.plannedAsset).toBe(step.stageAsset);
      expect(step.roomCopy).toContain(`step ${index + 1} of 4`);
    }
  });

  it("only uses registered images and keeps the room copy when a stage is missing", () => {
    for (const goal of MARS_PACK.marsGoalsBySign) {
      goal.stageAssets.forEach((path, index) => {
        const step = packMarsStep(goal.marsSign, index)!;
        expect(step.plannedAsset).toBe(path);
        expect(step.stageAsset).toBe(GOAL_PROP_ART.has(path) ? path : null);
        expect(step.roomCopy).toBe(goal.steps[index].roomCopy);
      });
    }
  });

  it("keeps the prop art registry in sync with shipped files", async () => {
    const { existsSync } = await import("node:fs");
    const planned = MARS_PACK.marsGoalsBySign.flatMap((goal) => goal.stageAssets);
    const available = planned.filter((path) => existsSync(`public/${path}`));
    const missing = planned.filter((path) => !existsSync(`public/${path}`));
    if (missing.length) console.info(`Mars goal prop art still missing (${missing.length}/${planned.length}):\n  ${missing.join("\n  ")}`);
    expect([...GOAL_PROP_ART].sort()).toEqual(available.sort());
  });
});

describe("live content pack wiring (18/12/2026)", () => {
  it("gives a Starling the variant B wording for its sign", async () => {
    const { coreLine, VARIANT_B } = await import("../src/copy");
    expect(coreLine(15, 1)).toBe(VARIANT_B.core![0]);
    expect(coreLine(15, 1)).not.toBe(coreLine(15, 0));
  });

  it("uses a Muse planet-in-sign set when no aspect fires and the day's seed picks it", async () => {
    const { packDailyLine } = await import("../src/brief");
    const sky = { moonSignToday: "Aries", mercuryRetrograde: false, aspects: [], planetSigns: { venus: "taurus" } };
    expect(packDailyLine(sky, 3)?.id).toBe("venus_taurus");
    expect(packDailyLine(sky, 4)?.id).toBe("moon_aries");
  });
});
