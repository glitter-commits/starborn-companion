import { describe, expect, it } from "vitest";
import { walkHow } from "../src/islands/walkHint";

describe("walkHow", () => {
  it("drops WASD on touch screens", () => {
    expect(walkHow(true)).toBe("Drag to walk");
    expect(walkHow(true)).not.toMatch(/WASD/);
  });
  it("keeps WASD for keyboards", () => {
    expect(walkHow(false)).toBe("Drag or WASD");
  });
});

import { BADGE_BOTTOM, BADGE_SIDE, BADGE_TOP, badgeSpot } from "../src/islands/runWalk";
describe("floating pick-up badge (390x844)", () => {
  it("follows the Starling in the middle of the screen", () => {
    expect(badgeSpot(0, 0.1, 390, 844)).toEqual({ left: 195, top: 380 });
  });
  it("stays out of the top bar and the joystick / Look up thumb zones", () => {
    expect(badgeSpot(-1, -1, 390, 844)).toEqual({ left: BADGE_SIDE, top: 844 - BADGE_BOTTOM });
    expect(badgeSpot(1, 1, 390, 844)).toEqual({ left: 390 - BADGE_SIDE, top: BADGE_TOP });
  });
});
