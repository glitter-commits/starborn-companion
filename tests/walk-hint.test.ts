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
