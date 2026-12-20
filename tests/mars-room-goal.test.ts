// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { MARS_PACK, packMarsStep } from "../src/brief";
import { goalFact } from "../src/room/roomView";
import type { RoomInput } from "../src/room/roomData";

const base = { goal: "Light the way", goalStep: 0 } as RoomInput;

describe("Mars-sign goal in the room", () => {
  it("uses Ruby's 20/12/2026 copy for all twelve signs", () => {
    expect(packMarsStep("aries", 0)!.roomCopy).toBe("The cold brass signal brazier waits unlit on the hearth (step 1 of 4).");
    expect(packMarsStep("virgo", 3)!.milestone).toBe("Lower the glass-topped lid on a quiet, orderly coastal archive.");
    expect(packMarsStep("libra", 0)!.roomCopy).toBe("A single smoothed driftwood bar hangs from the hanging sea-glass mobile (step 1 of 4).");
    expect(packMarsStep("libra", 3)!.milestone).toBe("Hook it beside the open casement to catch the afternoon Fremantle doctor.");
    expect(packMarsStep("scorpio", 1)!.roomCopy).toBe("Decoded star-glyph sheets surround the obsidian ink stand (step 2 of 4).");
    expect(packMarsStep("pisces", 3)!.milestone).toBe("Brush on a protective beeswax sheen and sign the corner with a tiny star.");
    expect(MARS_PACK.marsGoalsBySign.map((g) => g.marsSign)).toEqual(["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"]);
  });

  it("reads the Mars prop copy and shows stage art only where it exists", () => {
    const aries = goalFact({ ...base, goalProp: packMarsStep("aries", 2) }, 3);
    expect(aries.textContent).toBe("A steady amber coal breathes warmth inside the brass signal brazier (step 3 of 4).");
    expect(aries.dataset.prop).toBe("brass-brazier");
    expect(aries.querySelector("img")!.getAttribute("src")).toBe("./art/props/goals/aries-brazier-3.webp");
    const leo = goalFact({ ...base, goalProp: packMarsStep("leo", 1) }, 2);
    expect(leo.textContent).toContain("gilded tabletop orrery (step 2 of 4)");
    expect(leo.querySelector("img")).toBeNull();
  });

  it("keeps the old planter line when no Mars goal is showing", () => {
    expect(goalFact(base, 1).textContent).toBe("The goal: light the way. The planter shows step 1 of 4.");
  });
});
