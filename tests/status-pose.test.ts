// @ts-nocheck
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { castChart, tropicalLongitude } from "../src/chart";
import { elementOf } from "../src/format";
import { roomSvg } from "../src/room/fallback2d";
import { POSE_BUSY_EMPTY, POSE_LINES } from "../src/room/roomCopy";
import { roomScene } from "../src/room/roomData";
import { allStatusEntries, dayBand, statusEntriesByBand, statusEntryOfLine, statusNow } from "../src/status";
import { zonedClock } from "../src/time";

const perth = { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" };
const natal = castChart(new Date("2001-06-15T03:00:00.000Z"), perth.lat, perth.lon);
const SIGIL = '<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="40"/></svg>';
const POSES = ["asleep", "late", "standing", "busy"];

function input(overrides = {}) {
  return { name: "Nyx", natal, band: "morning", statusElement: "earth", status: "Arguing with the kettle, gently", moodNote: "", goal: "Grow a garden", goalStep: 1, gossipToday: false, ...overrides };
}

/** Walk an hour at a time for 60 days and collect each (band, element) the status line can use. */
function samples() {
  const found = new Map();
  const start = Date.parse("2026-01-01T00:00:00.000Z");
  for (let h = 0; h < 24 * 60; h += 1) {
    const when = new Date(start + h * 3600_000);
    const band = dayBand(zonedClock(when, perth.tz).hour);
    const element = elementOf(tropicalLongitude("Moon", when));
    found.set(`${band}|${element}`, { when, band, element });
  }
  return [...found.values()];
}

/** Room input built exactly the way normal play does it: from the time and the status line it picks. */
function normalScene({ when, band, element }) {
  const now = statusNow(when, perth.tz);
  return { now, scene: roomScene(input({ band, statusElement: element, status: now.line, presence: now.presence })) };
}

const byText = (text) => allStatusEntries().find((e) => e.text === text);

describe("PR #8 follow-up: the status line drives presence, pose and held", () => {
  it("gives every status entry a valid pose and held", () => {
    const entries = allStatusEntries();
    expect(entries).toHaveLength(16);
    for (const entry of entries) {
      expect(POSES, entry.text).toContain(entry.pose);
      expect([null, "notebook", "mug", "lantern", "star-phone"], entry.text).toContain(entry.held);
      if (entry.held === "notebook") expect(entry.pose, entry.text).toBe("busy");
      // Kojima's painted mug, lantern and star-phone sit in the standing sprite's lowered hand.
      if (entry.held && entry.held !== "notebook") expect(entry.pose, entry.text).toBe("standing");
      if (entry.presence === "away") expect(entry.held, entry.text).toBeNull();
    }
  });

  it("maps the example lines as asked", () => {
    expect(byText("Reading the night's notes out loud")).toMatchObject({ presence: "home", pose: "busy", held: "notebook" });
    expect(byText("Arguing with the kettle, gently")).toMatchObject({ presence: "home", pose: "busy", held: null });
    for (const text of ["Asleep with the lamp still warm", "Asleep under the heavy blanket", "Asleep, the Moon's in {sign}"]) {
      expect(byText(text), text).toMatchObject({ pose: "asleep", held: null });
    }
    expect(byText("Up too late, rearranging one sentence")).toMatchObject({ pose: "late", held: null });
    expect(statusEntryOfLine("Asleep, the Moon's in Pisces.")).toMatchObject({ pose: "asleep" });
  });

  it("keeps at least 2 home lines in every day band", () => {
    const bands = statusEntriesByBand();
    expect(Object.keys(bands).sort()).toEqual(["afternoon", "evening", "morning", "night"]);
    for (const [band, entries] of Object.entries(bands)) {
      expect(entries, band).toHaveLength(4);
      expect(entries.filter((e) => e.presence === "home").length, band).toBeGreaterThanOrEqual(2);
    }
    const afternoon = bands.afternoon;
    expect(afternoon.filter((e) => e.presence === "home").map((e) => e.text)).toEqual([
      "Writing at the window, pausing for the gulls",
      "Mending something small at the table",
    ]);
    expect(afternoon.filter((e) => e.presence === "away").map((e) => e.text)).toEqual([
      "Out on the reef",
      "Down at the water, following a song",
    ]);
  });

  it("uses the status line's pose in the room, not the time of day", () => {
    for (const sample of samples()) {
      const { now, scene } = normalScene(sample);
      const entry = statusEntryOfLine(now.line);
      expect(scene.avatar.pose, now.line).toBe(entry.pose);
      expect(scene.avatar.held, now.line).toBe(entry.held);
    }
    // Same afternoon band, different lines: the room follows the line.
    const writing = roomScene(input({ band: "afternoon", status: "Writing at the window, pausing for the gulls" }));
    expect(writing.avatar).toMatchObject({ pose: "busy", held: "notebook" });
    const away = roomScene(input({ band: "afternoon", status: "Out on the reef" }));
    expect(away.avatarVisible).toBe(false);
  });

  it("reaches busy with the notebook in normal play, in both views", () => {
    const hits = samples().map(normalScene).filter(({ scene }) => scene.avatarVisible && scene.avatar.pose === "busy" && scene.avatar.held === "notebook");
    expect(hits.length).toBeGreaterThan(0);
    const lines = hits.map(({ now }) => now.line);
    expect(lines).toContain("Reading the night's notes out loud");
    expect(lines).toContain("Writing at the window, pausing for the gulls");
    for (const { scene } of hits) {
      expect(scene.poseLine).toContain("a notebook in their hands");
      expect(roomSvg(scene, SIGIL)).toContain('data-held="notebook"');
    }
    const source = readFileSync(path.resolve("src/room/scene3d.ts"), "utf8");
    expect(source).toContain('if (room.avatar.held === "notebook")');
    expect(source).toContain('"held-notebook"');
  });

  it("says 'busy around the room' when busy with nothing held, and shows no notebook", () => {
    expect(POSE_BUSY_EMPTY).toBe("{name} is busy around the room.");
    expect(POSE_LINES.busy).toBe("{name} is busy with a notebook in their hands.");
    const busyEmpty = samples().map(normalScene).filter(({ scene }) => scene.avatarVisible && scene.avatar.pose === "busy" && scene.avatar.held === null);
    expect(busyEmpty.map(({ now }) => now.line).sort()).toEqual([
      "Arguing with the kettle, gently",
      "Bread in the oven, boots by the door",
      "Mending something small at the table",
    ]);
    for (const { scene } of busyEmpty) {
      expect(scene.poseLine).toMatch(/^Nyx is busy around the room\./);
      expect(scene.poseLine).not.toContain("notebook");
      expect(roomSvg(scene, SIGIL)).not.toContain("held-prop");
    }
  });
});
