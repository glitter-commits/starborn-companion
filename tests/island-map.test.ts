// @ts-nocheck
/**
 * @vitest-environment happy-dom
 */
/** Phase 6.4: the island map with every island undiscovered. Model, drawing, copy, and the Room never showing a visit. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ISLANDS } from "../src/islands/islandConfig";
import { islandMapModel, islandShapePath, pinPosition, renderIslandMap } from "../src/islands/islandMap";
import { ISLAND_MAP_COPY, MAP_TAB } from "../src/islands/islandMapCopy";
import { roomScene } from "../src/room/roomData";
import { castChart } from "../src/chart";

const read = (file) => readFileSync(path.resolve(file), "utf8");
const MAP_BANNED = /\block(ed|s)?\b|\bunlock|you haven't|you have not|missing out|miss out|\bonly\b|\bhurry\b|last chance|limited-time|\bbehind\b|\bmissed\b|\bmiss\b|\bwaiting\b|catch up|neglect|\bstuck\b|\bcan't\b|\bcannot\b|\bmust\b/i;
const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const EMOJI = /\p{Extended_Pictographic}|\uFE0F/u;

function draw() {
  const stage = document.createElement("div");
  const side = document.createElement("div");
  renderIslandMap(stage, side, islandMapModel());
  return { stage, side };
}

function allRenderedText() {
  const { stage, side } = draw();
  const texts = [stage.textContent, side.textContent];
  for (const node of [...stage.querySelectorAll("[aria-label]"), ...side.querySelectorAll("[aria-label]")]) texts.push(node.getAttribute("aria-label"));
  return texts.join("\n");
}

describe("island map model", () => {
  it("shows all twelve islands in zodiac order, every one undiscovered and unnamed", () => {
    const model = islandMapModel();
    expect(model.pins.map((pin) => pin.id)).toEqual(ISLANDS.map((island) => island.id));
    for (const pin of model.pins) {
      expect(pin.state).toBe("undiscovered");
      expect(pin.name).toBe("Undiscovered");
      expect(pin.stateText).toBe("Not charted yet");
      expect(pin.label).toBe("Undiscovered island, not charted yet.");
    }
  });

  it("keeps the island data in code, with its names, for later", () => {
    expect(ISLANDS).toHaveLength(12);
    for (const island of ISLANDS) expect(island.name.length).toBeGreaterThan(0);
  });

  it("draws twelve different closed outlines and places them on a ring inside the map", () => {
    const shapes = new Set(ISLANDS.map((island) => islandShapePath(island.index)));
    expect(shapes.size).toBe(12);
    for (const island of ISLANDS) {
      expect(islandShapePath(island.index)).toMatch(/^M[\d. ]+( Q[\d. ]+)+ Z$/);
      const spot = pinPosition(island.index);
      expect(spot.x).toBeGreaterThanOrEqual(8);
      expect(spot.x).toBeLessThanOrEqual(92);
      expect(spot.y).toBeGreaterThanOrEqual(8);
      expect(spot.y).toBeLessThanOrEqual(92);
    }
    expect(pinPosition(0)).toEqual({ x: 50, y: 12 });
  });
});

describe("island map drawing", () => {
  it("is a labelled group of twelve undiscovered tiles, each with an accessible name", () => {
    const { stage, side } = draw();
    const group = stage.querySelector(".isl-map");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe("Map of the twelve zodiac islands");
    const tiles = [...stage.querySelectorAll(".isl-pin")];
    expect(tiles).toHaveLength(12);
    for (const tile of tiles) {
      expect(tile.getAttribute("aria-label")).toBe("Undiscovered island, not charted yet.");
      expect(tile.dataset.state).toBe("undiscovered");
      expect(tile.textContent).toBe("UndiscoveredNot charted yet");
    }
    for (const art of stage.querySelectorAll("svg")) expect(art.getAttribute("aria-hidden")).toBe("true");
    expect(side.querySelector(".isl-title").textContent).toBe("The twelve islands");
  });

  it("has nothing to tap: no buttons, links, or panel for a chosen island", () => {
    const { stage, side } = draw();
    expect(stage.querySelectorAll("button, a, [tabindex]")).toHaveLength(0);
    expect(side.querySelectorAll("button, a, .isl-detail, .isl-choose, .isl-choice-line")).toHaveLength(0);
  });

  it("never shows an island's name, a sign, or how an island opens", () => {
    const text = allRenderedText();
    for (const island of ISLANDS) expect(text).not.toContain(island.name);
    expect(text).not.toMatch(/Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces/);
    expect(text).not.toMatch(/visiting|Back to the island map|opens when/i);
  });
});

describe("the Room never shows a visit", () => {
  it("the source has no visiting line, back button or island room in the room view", () => {
    const view = read("src/room/roomView.ts");
    const ui = read("src/room/roomUi.ts");
    expect(view).not.toMatch(/is visiting|Back to the island map|paintIslandRoom|islandVisit/);
    expect(ui).not.toMatch(/islandRoom|islandVisit|backToMap|onEnter: \(id: IslandId\)/);
    expect(read("src/islands/islandMapCopy.ts")).not.toMatch(/visiting|Back to the island map/);
  });

  it("a Starling's room is their own Venus room unless an island room is asked for in code", () => {
    const natal = castChart(new Date("1990-06-15T10:30:00Z"), -31.95, 115.86);
    const input = { name: "Test", natal, band: "day", statusElement: "fire", status: "", moodNote: "", goal: "x", goalStep: 0, gossipToday: false, pilotControls: false };
    const own = roomScene(input).pilot.room;
    const other = own === "leo" ? "virgo" : "leo";
    expect(roomScene({ ...input, islandRoom: other }).pilot.room).toBe(other);
    expect(roomScene(input).pilot.room).toBe(own);
  });
});

describe("island map copy", () => {
  it("never uses lock words, guilt or pressure wording, or emoji", () => {
    const texts = [...ISLAND_MAP_COPY, allRenderedText()];
    for (const text of texts) {
      expect(text).not.toMatch(MAP_BANNED);
      expect(text).not.toMatch(BANNED);
      expect(text).not.toMatch(EMOJI);
    }
  });

  it("the source files carry no lock wording or emoji either", () => {
    for (const file of ["src/islands/islandMap.ts", "src/islands/islandMapCopy.ts", "src/islands/islandMap.css"]) {
      const source = read(file);
      expect(source).not.toMatch(/\block(ed)?\b|\bunlock/i);
      expect(source).not.toMatch(EMOJI);
    }
  });

  it("the copy carries no island names", () => {
    for (const island of ISLANDS) expect(ISLAND_MAP_COPY.join(" ")).not.toContain(island.name);
  });

  it("the Islands tab in Sky & Room uses the map's tab label", () => {
    const html = read("index.html");
    expect(html).toContain('data-home-view="islands" id="islandsTab" aria-pressed="false">' + MAP_TAB + "</button>");
  });
});
