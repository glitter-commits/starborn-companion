/**
 * @vitest-environment happy-dom
 */
/** The room shows with no extra tap, the islands banner stays closed, and the main buttons share one treatment. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { islandLife } from "../src/island";
import { ISLANDS } from "../src/islands/islandConfig";
import { RELEASED_ISLANDS } from "../src/islands/islandRelease";
import { mountRoom } from "../src/room/roomUi";
import type { Companion } from "../src/storage";

const read = (file: string) => readFileSync(path.resolve(file), "utf8");
const EMOJI = /\p{Extended_Pictographic}/u;
const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PHONE_BANNED = /\bmissed\b|\bmiss\b|\bunread\b|\boverdue\b|waiting for you|\bwaiting\b|you haven't|you have not|\bbehind\b|catch up|\bignored\b|neglect/i;

const place = { label: "Perth, Australia", lat: -31.95, lon: 115.86, tz: "Australia/Perth" };
const vesper: Companion = {
  id: "v",
  name: "Vesper",
  born: "1999-08-04T10:30:00.000Z",
  place,
  hatchedAt: "2026-12-14T00:00:00.000Z",
  lastSeen: "2026-12-15T00:00:00.000Z",
  cheeredDates: [],
};
const now = new Date("2026-12-15T04:00:00.000Z");

function page(): void {
  document.body.innerHTML = `
    <p id="status"></p>
    <div id="tonightsSky" hidden></div>
    <button type="button" id="roomTab" data-home-view="room" aria-pressed="true">Room</button>
    <button type="button" id="galleryTab" data-home-view="gallery" aria-pressed="false">Gallery</button>
    <button type="button" id="globeTab" data-home-view="globe" aria-pressed="false">Shared Sky</button>
    <button type="button" id="islandsTab" data-home-view="islands" aria-pressed="false">Islands</button>
    <button type="button" id="homeFlat" hidden>Flat view</button>
    <div id="homeStage"></div>
    <div id="homeSide"></div>
    <button type="button" id="islandsTeaser" aria-pressed="false" aria-label="The islands, two shores open">The islands</button>
  `;
}

describe("the room shows without a click", () => {
  it("paints the Starling's room from refresh alone, with no show-home control", async () => {
    page();
    const html = read("index.html");
    expect(html).not.toContain("homeShow");
    expect(html).not.toContain("Show their home");
    expect(html).toContain('id="roomTab" aria-pressed="false"');
    const stage = document.querySelector<HTMLElement>("#homeStage")!;
    const room = mountRoom({
      current: () => vesper,
      roster: () => [vesper],
      lifeFor: (companion) => islandLife(companion, [companion], now),
      now: () => now,
      visit: () => undefined,
    });
    expect(room.view()).toBe("room");
    expect(document.querySelector("#homeShow")).toBeNull();
    room.refresh();
    await vi.waitFor(() => {
      expect(stage.dataset.view).toBe("room");
      expect(stage.querySelector(".pr-frame")).not.toBeNull();
    });
    expect(document.querySelector("#roomTab")?.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("the islands stay closed", () => {
  it("opens the map from the banner with only the rolled-out islands open", async () => {
    page();
    let islandWrites = 0;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "starborn.islands.v1") islandWrites += 1;
      return setItem.call(this, key, value);
    };
    const stage = document.querySelector<HTMLElement>("#homeStage")!;
    const room = mountRoom({
      current: () => vesper,
      roster: () => [vesper],
      lifeFor: (companion) => islandLife(companion, [companion], now),
      now: () => now,
      visit: () => undefined,
    });
    room.refresh();
    await vi.waitFor(() => expect(stage.dataset.view).toBe("room"));
    document.querySelector<HTMLButtonElement>("#islandsTeaser")!.click();
    await vi.waitFor(() => expect(stage.dataset.view).toBe("islands"));
    const pins = [...stage.querySelectorAll<HTMLButtonElement>(".isl-pin")];
    expect(pins).toHaveLength(12);
    expect(pins.map((pin) => pin.dataset.released)).toEqual(ISLANDS.map((_, i) => (i < 4 ? "true" : "false")));
    expect(pins.map((pin) => pin.querySelector(".isl-name")?.textContent)).toEqual(ISLANDS.map((island) => island.name));
    expect(RELEASED_ISLANDS).toEqual([1, 2, 3, 4]);
    expect(islandWrites).toBe(0);
    expect(room.view()).toBe("islands");
    expect(document.querySelector("#islandsTeaser")?.getAttribute("aria-pressed")).toBe("true");
    Storage.prototype.setItem = setItem;
  });

  it("keeps the release list to the first four islands and the banner wording free of pressure", () => {
    const html = read("index.html");
    const ui = read("src/room/roomUi.ts");
    const release = read("src/islands/islandRelease.ts");
    expect(release).toContain("export const RELEASED_ISLANDS: readonly number[] = [1, 2, 3, 4];");
    expect(ui).toContain('teaser?.addEventListener("click", () => open("islands"))');
    expect(ui).not.toMatch(/RELEASED_ISLANDS|wearable|islandSave/);
    const teaser = html.slice(html.indexOf('id="islandsTeaser"'), html.indexOf('class="home-hub"'));
    const hero = html.slice(html.indexOf('class="islands-teaser islands-hero"'), html.indexOf('class="coming-soon-head"'));
    const note = read("changelog.html").slice(read("changelog.html").indexOf("The room is already open"), read("changelog.html").indexOf("The natal chart sits below"));
    const noteMd = read("CHANGELOG.md").slice(read("CHANGELOG.md").indexOf("The room is already open"), read("CHANGELOG.md").indexOf("The natal chart sits below"));
    for (const text of [teaser, hero, note, noteMd]) {
      expect(text).not.toMatch(EMOJI);
      expect(text).not.toMatch(BANNED);
      expect(text).not.toMatch(PHONE_BANNED);
      expect(text).not.toMatch(/\bunlock|\block(ed)?\b/i);
    }
    expect(teaser).toContain("The islands");
    expect(teaser).toContain("Now open");
    expect(teaser).toContain("Four shores are open");
    expect(hero).toContain("The islands");
    expect(teaser).toContain("Jojo's Bazaar");
    for (const island of ISLANDS.slice(4)) {
      expect(teaser).not.toContain(island.name);
      expect(hero).not.toContain(island.name);
    }
  });
});

describe("main buttons", () => {
  it("gives outline and primary buttons hover, active, focus and disabled states, and quiets the islands motion", () => {
    const css = read("src/style.css");
    const chrome = read("src/chrome.css");
    expect(css).toMatch(/\.roster-button, \.button, \.icon-button \{[^}]*min-height: 44px;/);
    expect(css).toMatch(/\.button\.primary \{[^}]*background: var\(--gold\);[^}]*color: var\(--on-gold\);/);
    expect(css).toMatch(/\.button:disabled, \.icon-button:disabled \{/);
    expect(css).toMatch(/button:focus-visible/);
    expect(css).not.toMatch(/:hover/);
    expect(css).not.toMatch(/box-shadow/);
    expect(css).toMatch(/#companion:not\(\[hidden\]\) ~ #comingSoon \.islands-hero \{ display: none; \}/);
    expect(chrome).toMatch(/\.button:hover, \.icon-button:hover \{/);
    expect(chrome).toMatch(/\.button:active, \.icon-button:active \{/);
    expect(chrome).toMatch(/\.button\.primary:hover \{/);
    expect(chrome).toMatch(/\.button\.primary:active \{/);
    expect(chrome).toMatch(/@keyframes islands-glow/);
    expect(chrome).toMatch(/@keyframes islands-sheen/);
    expect(chrome).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.islands-teaser, \.islands-teaser::after, \.islands-teaser-sky \{ animation: none; \}/);
    expect(read("src/main.ts")).toContain('import "./chrome.css"');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{\s*animation: none !important;/);
  });
});
