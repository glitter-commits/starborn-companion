// @ts-nocheck
/**
 * @vitest-environment happy-dom
 */
/** The island map: twelve painted coins, unnamed, nothing to tap. Model, drawing, art, copy, and the Room never showing a visit. */
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ISLANDS } from "../src/islands/islandConfig";
import { ISLAND_BOARD_URL, islandCoinUrl, islandClusters, islandMapModel, renderIslandMap } from "../src/islands/islandMap";
import { ISLAND_MAP_COPY, MAP_TAB } from "../src/islands/islandMapCopy";
import { OPENING_SOON_ISLANDS, RELEASED_ISLANDS, isIslandComingNext, isIslandReleased } from "../src/islands/islandRelease";
import { roomScene } from "../src/room/roomData";
import { castChart } from "../src/chart";

const read = (file) => readFileSync(path.resolve(file), "utf8");
const OPEN = new Set(RELEASED_ISLANDS.map((n) => n - 1));
const SOON = new Set(OPENING_SOON_ISLANDS.map((n) => n - 1).filter((i) => !OPEN.has(i)));
const stateOf = (index) => (OPEN.has(index) ? "Open" : SOON.has(index) ? "Opening soon" : "Not open yet");
const labelOf = (index) => ISLANDS[index].name + (OPEN.has(index) ? ", open" : SOON.has(index) ? ", opening soon" : ", not open yet");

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
  for (const img of stage.querySelectorAll("img")) texts.push(img.getAttribute("alt"));
  return texts.join("\n");
}

describe("island map model", () => {
  it("shows all twelve islands in zodiac order, the released ones open and the rest not open yet", () => {
    const model = islandMapModel();
    expect(model.pins.map((pin) => pin.id)).toEqual(ISLANDS.map((island) => island.id));
    model.pins.forEach((pin, index) => {
      expect(pin.name).toBe(ISLANDS[index].name);
      expect(pin.label).toBe(labelOf(index));
      expect(pin.stateText).toBe(stateOf(index));
      expect(Object.keys(pin).sort()).toEqual(["id", "index", "label", "name", "released", "soon", "stateText"]);
    });
  });

  it("keeps the island data in code, with its names, for later", () => {
    expect(ISLANDS).toHaveLength(12);
    for (const island of ISLANDS) expect(island.name.length).toBeGreaterThan(0);
  });

  it("groups the twelve shores into the four realms, three each, Fire, Earth, Air, Water", () => {
    const clusters = islandClusters();
    expect(clusters.map((cluster) => cluster.element)).toEqual(["fire", "earth", "air", "water"]);
    expect(clusters.map((cluster) => cluster.indices)).toEqual([[0, 4, 8], [1, 5, 9], [2, 6, 10], [3, 7, 11]]);
    expect(clusters[0].name).toBe("Volcanic Ridge & Dragon Spine");
    expect(new Set(clusters.flatMap((cluster) => cluster.indices)).size).toBe(12);
  });

  it("draws one card per realm and places each coin in its realm, keeping the coins in zodiac order", () => {
    const stage = document.createElement("div");
    const side = document.createElement("div");
    renderIslandMap(stage, side, islandMapModel());
    expect(stage.querySelectorAll(".isl-cluster")).toHaveLength(4);
    const names = [...stage.querySelectorAll(".isl-cluster-name")].map((node) => node.textContent);
    expect(names[0]).toContain("Volcanic Ridge");
    expect(names[3]).toContain("Enchanted Waterfall Canopy");
    const pins = [...stage.querySelectorAll<HTMLElement>(".isl-pin")];
    expect(pins.map((pin) => pin.dataset.island)).toEqual(ISLANDS.map((island) => island.id));
    const place = (pin: HTMLElement) => [pin.parentElement!.style.getPropertyValue("--c"), pin.parentElement!.style.getPropertyValue("--k")];
    expect(place(pins[0])).toEqual(["0", "0"]); // Aries: Fire, first
    expect(place(pins[3])).toEqual(["3", "0"]); // Cancer: Water, first
    expect(place(pins[8])).toEqual(["0", "2"]); // Sagittarius: Fire, third
    expect(place(pins[10])).toEqual(["2", "2"]); // Aquarius: Air, third
  });
});

describe("island release list", () => {
  const releasedOf = (root) => [...root.querySelectorAll(".isl-pin")].map((tile) => tile.dataset.released);

  it("rolls out Aries, Taurus and Gemini (19/12/2026), and nothing else until it is added to the list", () => {
    expect(RELEASED_ISLANDS).toEqual([1, 2, 3, 4]);
    for (let index = 0; index < 12; index += 1) expect(isIslandReleased(index)).toBe(index < 4);
    expect(isIslandReleased(0, [1])).toBe(true);
    expect(isIslandReleased(1, [1])).toBe(false);
  });

  it("with an empty list, all twelve coins are pewter, named, and say they are not open yet", () => {
    const model = islandMapModel([], []);
    expect(model.pins.map((pin) => pin.released)).toEqual(Array(12).fill(false));
    expect(model.pins.map((pin) => pin.stateText)).toEqual(Array(12).fill("Not open yet"));
    const stage = document.createElement("div");
    const side = document.createElement("div");
    renderIslandMap(stage, side, model);
    expect(releasedOf(stage)).toEqual(Array(12).fill("false"));
    const buttons = [...stage.querySelectorAll("button.isl-pin")];
    expect(buttons).toHaveLength(12);
    buttons.forEach((button, index) => {
      expect(button.getAttribute("aria-label")).toBe(ISLANDS[index].name + ", not open yet");
      expect(button.querySelector(".isl-name").textContent).toBe(ISLANDS[index].name);
      expect(button.querySelector(".isl-state").textContent).toBe("Not open yet");
    });
  });

  it("adding an island to the list marks just that coin open, and it keeps its canonical name", () => {
    const stage = document.createElement("div");
    const side = document.createElement("div");
    renderIslandMap(stage, side, islandMapModel([5]));
    expect(releasedOf(stage)).toEqual(["false", "false", "false", "false", "true", "false", "false", "false", "false", "false", "false", "false"]);
    const open = stage.querySelectorAll(".isl-pin")[4];
    expect(open.querySelector(".isl-state").textContent).toBe("Open");
    expect(open.getAttribute("aria-label")).toBe(ISLANDS[4].name + ", open");
    expect(open.querySelector(".isl-name").textContent).toBe(ISLANDS[4].name);
    const two = document.createElement("div");
    renderIslandMap(two, document.createElement("div"), islandMapModel([1, 12]));
    expect(releasedOf(two).filter((value) => value === "true")).toHaveLength(2);
    expect(releasedOf(two)[0]).toBe("true");
    expect(releasedOf(two)[11]).toBe("true");
  });

  it("no per-save state decides the tab: the map reads no save and takes no season", () => {
    expect(islandMapModel.length).toBe(0);
    const ui = read("src/room/roomUi.ts");
    expect(ui).toContain("islandMapModel()");
    expect(ui).not.toMatch(/islandSave|isIslandOpen|syncedIslands|openAtHatch/);
    expect(read("src/islands/islandMap.ts")).not.toMatch(/isIslandOpen|loadIslandSave/);
    const css = read("src/islands/islandMap.css");
    expect(css).toMatch(/\.isl-pin\[data-released="false"\] \.isl-coin \{[^}]*grayscale\(1\)/);
  });
});

describe("island map art", () => {
  const files = ISLANDS.map((island) => path.resolve("public/art/islands/coin-" + String(island.index + 1).padStart(2, "0") + ".webp"));
  const board = path.resolve("public/art/islands/board.webp");

  it("has one numbered painted coin per island, in zodiac order, plus the board", () => {
    ISLANDS.forEach((island, index) => expect(islandCoinUrl(index)).toBe("./art/islands/coin-" + String(index + 1).padStart(2, "0") + ".webp"));
    expect(ISLAND_BOARD_URL).toBe("./art/islands/board.webp");
    for (const file of [...files, board]) expect(existsSync(file)).toBe(true);
  });

  it("keeps the added art light: WebP only, well under a megabyte in all", () => {
    let total = 0;
    for (const file of files) {
      const size = statSync(file).size;
      expect(size).toBeLessThan(40_000);
      total += size;
    }
    expect(statSync(board).size).toBeLessThan(200_000);
    total += statSync(board).size;
    expect(total).toBeLessThan(1_000_000);
    for (const file of [...files, board]) expect(readFileSync(file).subarray(8, 12).toString("latin1")).toBe("WEBP");
  });

  it("is not fetched until the map is drawn: nothing outside the map names the art", () => {
    for (const file of ["index.html", "src/style.css", "src/main.ts", "src/app.ts"]) expect(read(file)).not.toContain("art/islands");
    expect(read("src/islands/islandMap.css")).not.toMatch(/url\((?!"\/icons\/phone\/)/);
    const stage = document.createElement("div");
    expect(stage.querySelectorAll("img")).toHaveLength(0);
    renderIslandMap(stage, document.createElement("div"), islandMapModel());
    expect(stage.querySelectorAll("img.isl-coin, img.isl-board")).toHaveLength(13);
    for (const img of stage.querySelectorAll("img")) expect(img.getAttribute("loading")).toBe("lazy");
  });
});

describe("island map drawing", () => {
  it("is a labelled group of twelve coins, each a button with its canonical name and state", () => {
    const { stage, side } = draw();
    const group = stage.querySelector(".isl-map");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe("Map of the twelve zodiac islands");
    const tiles = [...stage.querySelectorAll(".isl-pin")];
    expect(tiles).toHaveLength(12);
    tiles.forEach((tile, index) => {
      const coin = tile.querySelector("img.isl-coin");
      expect(tile.tagName).toBe("BUTTON");
      expect(tile.getAttribute("aria-label")).toBe(labelOf(index));
      expect(tile.querySelector(".isl-name").textContent).toBe(ISLANDS[index].name);
      expect(coin.getAttribute("alt")).toBe("");
      expect(coin.getAttribute("src")).toBe(islandCoinUrl(index));
      expect(coin.getAttribute("loading")).toBe("lazy");
    });
    const board = stage.querySelector("img.isl-board");
    expect(board.getAttribute("alt")).toBe("");
    expect(board.getAttribute("aria-hidden")).toBe("true");
    expect(stage.querySelectorAll("svg")).toHaveLength(0);
    expect(side.querySelector(".isl-title").textContent).toBe("The twelve islands");
  });

  it("a tap repeats the island's name and state, and does not offer a visit or a goal choice", () => {
    const { stage, side } = draw();
    const button = stage.querySelectorAll("button.isl-pin")[5];
    button.click();
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(side.querySelector(".isl-detail-name").textContent).toBe(ISLANDS[5].name);
    expect(side.querySelector(".isl-activity")).toBeNull();
    expect(side.querySelector(".isl-detail-state").textContent).toBe("Not open yet");
    expect(side.querySelectorAll(".isl-choose, .isl-choice-line, a")).toHaveLength(0);
    expect(side.textContent).not.toMatch(/visiting|Back to the island map|Sun, Moon|finished goal/);
  });

  it("shows every canonical name, wraps names on spaces, and does not say a chart opens an island", () => {
    const { stage, side } = draw();
    const sanctuary = side.querySelector("#sanctuarySpaces")?.textContent ?? "";
    const text = [stage.textContent, side.textContent?.replace(sanctuary, ""), ...[...stage.querySelectorAll("[aria-label]"), ...side.querySelectorAll("[aria-label]")].map((node) => node.getAttribute("aria-label"))].join("\n");
    for (const island of ISLANDS) expect(text).toContain(island.name);
    expect(text).not.toMatch(/Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces/);
    expect(text).not.toMatch(/visiting|Back to the island map|opens when|Sun, Moon or Rising/);
    const css = read("src/islands/islandMap.css");
    expect(css).toMatch(/\.isl-name[^{]*\{[^}]*overflow-wrap: normal/);
    expect(css).toMatch(/\.isl-name[^{]*\{[^}]*word-break: normal/);
    expect(css).toMatch(/\.isl-name[^{]*\{[^}]*hyphens: none/);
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

describe("opening soon", () => {
  it("Castle Freyjania wears a big OPENING SOON ribbon and stays closed", () => {
    expect(isIslandComingNext(4)).toBe(true);
    expect(isIslandComingNext(4, [5])).toBe(false);
    const { stage, side } = draw();
    const castle = stage.querySelectorAll(".isl-pin")[4];
    expect(castle.dataset.released).toBe("false");
    expect(castle.dataset.soon).toBe("true");
    expect(castle.querySelector(".isl-soon-ribbon").textContent).toBe("OPENING SOON");
    expect(stage.querySelectorAll(".isl-soon-ribbon")).toHaveLength(1);
    castle.click();
    expect(side.querySelector(".isl-soon-banner").textContent).toBe("OPENING SOON");
  });
});
