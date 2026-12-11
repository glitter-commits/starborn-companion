// @ts-nocheck
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { castChart, tropicalLongitude } from "../src/chart";
import { elementOf } from "../src/format";
import { roomSvg } from "../src/room/fallback2d";
import { POSE_LINES } from "../src/room/roomCopy";
import { arcPoints, latLonToVector, roomScene } from "../src/room/roomData";
import {
  allStatusEntries, allStatusLines, awayLineFor, dayBand, presenceOfLine, statusLine, statusNow,
} from "../src/status";
import { zonedClock } from "../src/time";

const perth = { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" };
const natal = castChart(new Date("2001-06-15T03:00:00.000Z"), perth.lat, perth.lon);
const SIGIL = '<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="40"/></svg>';

function input(overrides = {}) {
  return { name: "Nyx", natal, band: "afternoon", statusElement: "earth", status: "In the garden with both hands busy", moodNote: "", goal: "Grow a garden", goalStep: 1, gossipToday: false, ...overrides };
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

describe("PR #7 follow-up 1: status vs room", () => {
  it("marks every status line in status.ts explicitly as home or away", () => {
    const entries = allStatusEntries();
    expect(entries).toHaveLength(16);
    expect(allStatusLines()).toHaveLength(16);
    for (const entry of entries) {
      expect(["home", "away"], entry.text).toContain(entry.presence);
      if (entry.presence === "away") expect(entry.awayPhrase, entry.text).toBeTruthy();
    }
    expect(entries.filter((e) => e.presence === "away").map((e) => e.text).sort()).toEqual([
      "Down at the water, following a song",
      "Halfway through a conversation with the pier",
      "In the garden with both hands busy",
      "Out on the path before the cove is",
      "Out on the reef",
    ]);
  });

  it("statusNow agrees with the written status line for every band and Moon element", () => {
    const seen = samples();
    expect(seen).toHaveLength(16);
    for (const { when } of seen) {
      const now = statusNow(when, perth.tz);
      expect(now.line).toBe(statusLine(when, perth.tz));
      expect(presenceOfLine(now.line)).toBe(now.presence);
      expect(["home", "away"]).toContain(now.presence);
    }
  });

  it("writes the away phrasing as '{name} is …'", () => {
    expect(awayLineFor("Out on the reef", "Nyx")).toBe("Nyx is out on the reef.");
    expect(awayLineFor("Down at the water, following a song", "Nyx")).toBe("Nyx is down at the water.");
    expect(awayLineFor("Out on the path before the cove is", "Io")).toBe("Io is out on the path.");
    expect(awayLineFor("In the garden with both hands busy", "Io")).toBe("Io is in the garden.");
    expect(awayLineFor("Halfway through a conversation with the pier", "Ari")).toBe("Ari is out at the pier.");
  });

  it("hides the avatar in both views whenever the status is away, and keeps it when home", () => {
    for (const { when, band, element } of samples()) {
      const now = statusNow(when, perth.tz);
      const scene = roomScene(input({ band, statusElement: element, status: now.line, presence: now.presence }));
      // Same answer when presence is looked up from the status line alone.
      const looked = roomScene(input({ band, statusElement: element, status: now.line }));
      expect(looked.presence).toBe(scene.presence);
      const flat = roomSvg(scene, SIGIL);
      if (now.presence === "away") {
        expect(scene.avatarVisible).toBe(false);
        expect(scene.listLine).toBe(awayLineFor(now.line, "Nyx"));
        expect(scene.listLine).toMatch(/^Nyx is .+\.$/);
        expect(scene.poseLine).toBe("");
        expect(flat).toContain('data-avatar="away"');
        expect(flat).not.toContain("<circle cx=\"60\""); // sigil portrait not drawn
        expect(flat).not.toContain("held-prop");
      } else {
        expect(scene.avatarVisible).toBe(true);
        expect(scene.listLine).toBe(`Right now: ${now.line}.`);
        expect(scene.poseLine).toMatch(/^Nyx is /);
        expect(flat).toContain('data-avatar="home"');
        expect(flat).toContain("<circle cx=\"60\"");
      }
    }
  });

  it("uses roomData's avatarVisible in the 3D scene, so 3D and flat agree", () => {
    const source = readFileSync(path.resolve("src/room/scene3d.ts"), "utf8");
    expect(source).toContain("if (room.avatarVisible) scene.add(figure)");
    expect(source).toContain("if (room.avatarVisible) scene.add(bed, cover)");
  });

  it("gives the busy pose a held notebook, and the wording says so", () => {
    const scene = roomScene(input({ band: "afternoon", status: "Lighting the room like it is a stage", presence: "home" }));
    expect(scene.avatar.pose).toBe("busy");
    expect(scene.avatar.held).toBe("notebook");
    expect(scene.avatarVisible).toBe(true);
    expect(scene.poseLine).toContain("a notebook in their hands");
    expect(roomSvg(scene, SIGIL)).toContain('data-held="notebook"');
    const source = readFileSync(path.resolve("src/room/scene3d.ts"), "utf8");
    expect(source).toContain('room.avatar.held === "notebook"');
    expect(source).toContain('"held-notebook"');
    for (const line of Object.values(POSE_LINES)) expect(line).not.toContain("something in their hands");
    for (const band of ["night", "morning", "evening"]) {
      expect(roomScene(input({ band, statusElement: "earth" })).avatar.held).toBeNull();
    }
  });
});

describe("PR #7 follow-up 2: arcPoints near antipodal pins", () => {
  const finite = (points) => points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));

  it("returns finite points for antipodal pins", () => {
    const pairs = [
      [latLonToVector(0, 0), latLonToVector(0, 180)],
      [latLonToVector(-31.95, 115.86), latLonToVector(31.95, -64.14)],
      [latLonToVector(90, 0), latLonToVector(-90, 0)],
      [latLonToVector(10, 20), { x: -latLonToVector(10, 20).x + 1e-7, y: -latLonToVector(10, 20).y, z: -latLonToVector(10, 20).z }],
    ];
    for (const [a, b] of pairs) {
      const points = arcPoints(a, b);
      expect(points).toHaveLength(33);
      expect(finite(points)).toBe(true);
      expect(JSON.stringify(points)).not.toContain("null");
      // Starts at a and ends at b (on the lifted radius 1.02).
      const first = points[0];
      expect(Math.hypot(first.x - a.x * 1.02, first.y - a.y * 1.02, first.z - a.z * 1.02)).toBeLessThan(1e-6);
      const mid = points[16];
      expect(Math.hypot(mid.x, mid.y, mid.z)).toBeGreaterThan(1.1);
    }
  });

  it("is deterministic and leaves ordinary arcs unchanged", () => {
    const a = latLonToVector(-31.95, 115.86);
    const b = latLonToVector(31.95, -64.14);
    expect(JSON.stringify(arcPoints(a, b))).toBe(JSON.stringify(arcPoints(a, b)));
    const perthMel = arcPoints(latLonToVector(-31.9505, 115.8605), latLonToVector(-37.8136, 144.9631));
    expect(finite(perthMel)).toBe(true);
    expect(perthMel).toHaveLength(33);
    const same = arcPoints(a, a);
    expect(finite(same)).toBe(true);
  });
});
