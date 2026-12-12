// @ts-nocheck
import { describe, expect, it } from "vitest";
import { companionRoute, pilotControlsEnabled } from "../src/room/pilotGate";
import { roomScene } from "../src/room/roomData";
import { castChart } from "../src/chart";

describe("painted room pilot: dev controls gate", () => {
  it("is off for production players on starborn-companion.pages.dev without ?dev=1", () => {
    expect(pilotControlsEnabled("", "starborn-companion.pages.dev")).toBe(false);
    expect(pilotControlsEnabled("?dev=0", "starborn-companion.pages.dev")).toBe(false);
    expect(pilotControlsEnabled("", "starborn.example.com")).toBe(false);
  });

  it("is on with ?dev=1, and on local and preview hosts", () => {
    expect(pilotControlsEnabled("?dev=1", "starborn-companion.pages.dev")).toBe(true);
    expect(pilotControlsEnabled("", "localhost")).toBe(true);
    expect(pilotControlsEnabled("", "127.0.0.1")).toBe(true);
    expect(pilotControlsEnabled("", "abc123.starborn-companion.pages.dev")).toBe(true);
    expect(pilotControlsEnabled("", "feat-x.starborn-companion.pages.dev")).toBe(true);
    expect(pilotControlsEnabled("", "example.com", true)).toBe(true);
  });
});

describe("painted room pilot: pose routing", () => {
  it("uses 3D only when standing with WebGL", () => {
    expect(companionRoute("standing", { present: true, webgl: true })).toBe("3d");
    expect(companionRoute("standing", { present: true, webgl: false })).toBe("sprite");
  });

  it("uses the matching 2.5D sprite for asleep, late and busy", () => {
    for (const pose of ["asleep", "late", "busy"]) {
      expect(companionRoute(pose, { present: true, webgl: true }), pose).toBe("sprite");
      expect(companionRoute(pose, { present: true, webgl: false }), pose).toBe("sprite");
    }
  });

  it("hides the companion when away", () => {
    for (const pose of ["standing", "asleep", "late", "busy"]) expect(companionRoute(pose, { present: false, webgl: true })).toBe("hidden");
  });
});

describe("painted room pilot: production ignores saved dev toggles", () => {
  const natal = castChart(new Date("1999-04-20T07:30:00Z"), -37.8, 145);
  const base = { name: "Nyx", natal, band: "afternoon", statusElement: "earth", status: "Reading the night's notes out loud.", moodNote: "", goal: "g", goalStep: 0, gossipToday: false };

  it("keeps a forced room or head only when the controls are enabled", () => {
    const forced = { ...base, pilotRoom: "pisces", pilotHead: "pisces" };
    expect(roomScene({ ...forced, pilotControls: true }).pilot).toMatchObject({ room: "pisces", head: "pisces" });
    expect(roomScene({ ...forced, pilotControls: false }).pilot.room).toBe(roomScene({ ...base, pilotRoom: "auto" }).pilot.room);
    expect(roomScene({ ...forced, pilotControls: false }).pilot.head).toBe(roomScene({ ...base, pilotRoom: "auto" }).pilot.room);
  });
});
