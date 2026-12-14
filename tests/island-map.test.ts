// @ts-nocheck
/**
 * @vitest-environment happy-dom
 */
/** Phase 6.4: the line-work island map. Model, drawing, keyboard and labels, and the map copy. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ISLANDS } from "../src/islands/islandConfig";
import { islandMapModel, islandShapePath, pinPosition, renderIslandMap } from "../src/islands/islandMap";
import { ISLAND_MAP_COPY, MAP_TAB, fillMap } from "../src/islands/islandMapCopy";
import { chooseIsland, emptyIslandSave, openAtHatch, recordFinishedGoals } from "../src/islands/islandSave";
import { roomScene } from "../src/room/roomData";
import { castChart } from "../src/chart";

const read = (file) => readFileSync(path.resolve(file), "utf8");
const MAP_BANNED = /\block(ed|s)?\b|\bunlock|you haven't|you have not|missing out|miss out|\bonly\b|\bhurry\b|last chance|limited-time|\bbehind\b|\bmissed\b|\bmiss\b|\bwaiting\b|catch up|neglect|\bstuck\b|\bcan't\b|\bcannot\b|\bmust\b/i;
const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const EMOJI = /\p{Extended_Pictographic}|\uFE0F/u;
const AT = "2026-12-14T12:00:00.000Z";
// Sun Aries, Moon Cancer, Rising Libra.
const save = () => openAtHatch(emptyIslandSave(), { id: "a", sun: 0, moon: 3, rising: 6 }, AT);

function allRenderedText(model) {
  const stage = document.createElement("div");
  const side = document.createElement("div");
  renderIslandMap(stage, side, model, { onEnter: () => {}, onChoose: () => {} });
  const texts = [stage.textContent, side.textContent];
  for (const node of [...stage.querySelectorAll("[aria-label]"), ...side.querySelectorAll("[aria-label]")]) texts.push(node.getAttribute("aria-label"));
  for (const pin of model.pins) if (pin.how) texts.push(pin.how);
  if (model.choiceLine) texts.push(model.choiceLine);
  return texts.join("\n");
}

describe("island map model", () => {
  it("shows all twelve islands in zodiac order with their names", () => {
    const model = islandMapModel(save(), "capricorn");
    expect(model.pins.map((pin) => pin.id)).toEqual(ISLANDS.map((island) => island.id));
    expect(model.pins.map((pin) => pin.name)).toEqual(ISLANDS.map((island) => island.name));
  });

  it("marks hatch islands open, the season island open for its season, and the rest not open yet", () => {
    const model = islandMapModel(save(), "capricorn");
    const by = Object.fromEntries(model.pins.map((pin) => [pin.id, pin]));
    expect(by.aries.state).toBe("open");
    expect(by.cancer.state).toBe("open");
    expect(by.libra.state).toBe("open");
    expect(by.capricorn.state).toBe("season");
    expect(by.capricorn.stateText).toBe("Open for Capricorn season");
    expect(by.leo.state).toBe("closed");
    expect(by.leo.stateText).toBe("Not open yet");
    expect(by.leo.how).toBe(fillMap(ISLAND_MAP_COPY[10], { island: by.leo.name, sign: "Leo" }));
    expect(by.aries.how).toBeNull();
    expect(model.pins.filter((pin) => pin.state === "closed")).toHaveLength(8);
  });

  it("a kept island that is also in season reads as plain open", () => {
    expect(islandMapModel(save(), "aries").pins[0].state).toBe("open");
  });

  it("names the goal choices only when there are some", () => {
    expect(islandMapModel(save(), null).choiceLine).toBeNull();
    expect(islandMapModel(recordFinishedGoals(save(), { a: 1 }), null).choiceLine).toBe("A finished goal has given you one island of your choice.");
    expect(islandMapModel(recordFinishedGoals(save(), { a: 3 }), null).choiceLine).toBe("Finished goals have given you 3 islands of your choice.");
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
  it("is a labelled group of twelve real buttons, each with an accessible name", () => {
    const stage = document.createElement("div");
    const side = document.createElement("div");
    renderIslandMap(stage, side, islandMapModel(save(), "capricorn"), { onEnter: () => {}, onChoose: () => {} });
    const group = stage.querySelector(".isl-map");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe("Map of the twelve zodiac islands");
    const buttons = [...stage.querySelectorAll("button.isl-pin")];
    expect(buttons).toHaveLength(12);
    for (const button of buttons) {
      expect(button.getAttribute("type")).toBe("button");
      expect(button.getAttribute("aria-label")).toMatch(/\.$/);
    }
    expect(stage.querySelector("[data-island=aries]").getAttribute("aria-label")).toBe(ISLANDS[0].name + ", open. Enter its room.");
    for (const art of stage.querySelectorAll("svg")) expect(art.getAttribute("aria-hidden")).toBe("true");
    expect(side.querySelector("[aria-live=polite]")).not.toBeNull();
  });

  it("an open island enters its room; a closed one shows how it opens in the panel", () => {
    const stage = document.createElement("div");
    const side = document.createElement("div");
    const onEnter = vi.fn();
    renderIslandMap(stage, side, islandMapModel(save(), "capricorn"), { onEnter, onChoose: () => {} });
    stage.querySelector("[data-island=cancer]").click();
    expect(onEnter).toHaveBeenCalledWith("cancer");
    stage.querySelector("[data-island=capricorn]").click();
    expect(onEnter).toHaveBeenCalledWith("capricorn");
    const leo = stage.querySelector("[data-island=leo]");
    expect(leo.getAttribute("aria-expanded")).toBe("false");
    leo.click();
    expect(onEnter).toHaveBeenCalledTimes(2);
    expect(leo.getAttribute("aria-expanded")).toBe("true");
    expect(leo.getAttribute("aria-controls")).toBe("islandDetail");
    expect(side.querySelector(".isl-how").textContent).toContain("Leo season comes round each year");
    expect(side.querySelector(".isl-choose")).toBeNull();
  });

  it("with a goal choice, a closed island offers to open it", () => {
    const stage = document.createElement("div");
    const side = document.createElement("div");
    const onChoose = vi.fn();
    renderIslandMap(stage, side, islandMapModel(recordFinishedGoals(save(), { a: 1 }), null), { onEnter: () => {}, onChoose });
    stage.querySelector("[data-island=virgo]").click();
    const choose = side.querySelector(".isl-choose");
    expect(choose.textContent).toBe("Open " + ISLANDS[5].name);
    choose.click();
    expect(onChoose).toHaveBeenCalledWith("virgo");
  });

  it("after a choice the island reads open and its button takes focus", () => {
    const chosen = chooseIsland(recordFinishedGoals(save(), { a: 1 }), "virgo", AT).save;
    const stage = document.createElement("div");
    const side = document.createElement("div");
    document.body.replaceChildren(stage, side);
    renderIslandMap(stage, side, islandMapModel(chosen, null), { onEnter: () => {}, onChoose: () => {} }, { focus: "virgo", notice: "Virgo notice" });
    expect(stage.querySelector("[data-island=virgo]").dataset.state).toBe("open");
    expect(document.activeElement).toBe(stage.querySelector("[data-island=virgo]"));
    expect(side.querySelector(".isl-notice").textContent).toBe("Virgo notice");
  });
});

describe("entering an island room", () => {
  it("the island's painted room replaces the Starling's own Venus room", () => {
    const natal = castChart(new Date("1990-06-15T10:30:00Z"), -31.95, 115.86);
    const input = { name: "Test", natal, band: "day", statusElement: "fire", status: "", moodNote: "", goal: "x", goalStep: 0, gossipToday: false };
    const own = roomScene(input).pilot.room;
    const other = own === "leo" ? "virgo" : "leo";
    expect(roomScene({ ...input, islandRoom: other }).pilot.room).toBe(other);
    // Even with dev controls off, the island room wins.
    expect(roomScene({ ...input, islandRoom: other, pilotControls: false }).pilot.room).toBe(other);
  });
});

describe("island map copy", () => {
  it("never uses lock words, guilt or pressure wording, or emoji", () => {
    const models = [islandMapModel(save(), "capricorn"), islandMapModel(recordFinishedGoals(emptyIslandSave(), { a: 2 }), "leo")];
    const texts = [...ISLAND_MAP_COPY, ...models.map(allRenderedText)];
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

  it("says Starling, never another spelling", () => {
    expect(ISLAND_MAP_COPY.join(" ")).toContain("Starling");
    expect(ISLAND_MAP_COPY.join(" ")).not.toMatch(/Star-ling|Starborn Companion app/i);
  });

  it("the Islands tab in Sky & Room uses the map's tab label", () => {
    const html = read("index.html");
    expect(html).toContain('data-home-view="islands" id="islandsTab" aria-pressed="false">' + MAP_TAB + "</button>");
  });
});
