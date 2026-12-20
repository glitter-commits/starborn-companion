import { describe, expect, it } from "vitest";
import { cheerStreak, cheerToast, milestoneHint } from "../src/goals";

describe("goal card polish", () => {
  it("counts cheers in a row back from today", () => {
    expect(cheerStreak([], "2026-12-20")).toBe(0);
    expect(cheerStreak(["2026-12-20"], "2026-12-20")).toBe(1);
    expect(cheerStreak(["2026-12-18", "2026-12-19", "2026-12-20"], "2026-12-20")).toBe(3);
    expect(cheerStreak(["2026-12-17", "2026-12-19", "2026-12-20"], "2026-12-20")).toBe(2);
    expect(cheerStreak(["2026-11-30", "2026-12-01"], "2026-12-01")).toBe(2);
    expect(cheerStreak(["2026-12-19"], "2026-12-20")).toBe(0);
  });

  it("words the toast for a first cheer, a streak and a repeat tap", () => {
    expect(cheerToast(1, false)).toBe("+1 Cheer");
    expect(cheerToast(3, false)).toBe("+1 Cheer · 3 days in a row");
    expect(cheerToast(3, true)).toMatch(/Already cheered/);
  });

  it("gives every milestone state its own hint", () => {
    expect(milestoneHint("done", 0, "Nyx")).toContain("Nyx");
    expect(milestoneHint("now", 1, "Nyx")).toMatch(/working on now/);
    expect(milestoneHint("ahead", 3, "Nyx")).toBe("Locked for now. It opens once step 3 is done.");
  });
});
