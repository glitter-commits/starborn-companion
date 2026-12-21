// @ts-nocheck
/**
 * @vitest-environment happy-dom
 */
/** Phase 6.2, "Tonight's sky": the line's wording, the drawn Moon, the DOM in Sky & Room, both themes and reduced motion, and the locked Phase 6 decisions. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ISLANDS } from "../src/islands/islandConfig";
import { MOON_PHASES, skyCalendarAt } from "../src/islands/skyCalendar";
import { MOON_EVENT_NOTES, TONIGHTS_SKY_LABEL, isSouthernTimeZone, moonLabel, moonLitPath, renderTonightsSky, signLabel, tonightsSky } from "../src/islands/tonightsSky";

const read = (file) => readFileSync(path.resolve(file), "utf8");
const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PHONE_BANNED = /\bmissed\b|\bmiss\b|\bunread\b|\boverdue\b|waiting for you|\bwaiting\b|you haven't|you have not|\bbehind\b|catch up|\bignored\b|neglect|hurry|limited-time|last chance/i;
const EMOJI = /\p{Extended_Pictographic}|\uFE0F/u;
const AT = new Date("2026-12-13T14:00:00Z");

/** A sky with the Sun and Moon at fixed longitudes, so each phase is exact. */
const sky = (sun, moon) => skyCalendarAt(AT, (body) => (body === "Sun" ? sun : moon));

describe("Tonight's sky wording", () => {
  it("writes an ordinary night as the Moon, then the season and its island, with no extra note", () => {
    const line = tonightsSky(sky(255, 300));
    expect(line.label).toBe("Tonight's sky");
    expect(line.moon).toBe("Waxing Crescent Moon.");
    expect(line.season).toBe("It's Sagittarius season.");
    expect(line.note).toBeNull();
    expect(line.event).toBeNull();
    expect(line.summary).toBe("Tonight's sky. Waxing Crescent Moon. It's Sagittarius season.");
  });

  it("adds a warm note on a New Moon night", () => {
    const line = tonightsSky(sky(255, 257));
    expect(line.event).toBe("new");
    expect(line.moon).toBe("New Moon.");
    expect(line.note).toBe("I drew a circle round the dark part of the sky. That’s where we begin.");
    expect(line.summary).toBe("Tonight's sky. New Moon. It's Sagittarius season. I drew a circle round the dark part of the sky. That’s where we begin.");
  });

  it("adds a warm note on a Full Moon night", () => {
    const line = tonightsSky(sky(255, 75));
    expect(line.event).toBe("full");
    expect(line.moon).toBe("Full Moon.");
    expect(line.note).toBe("The moonlight’s drawn a second window on the floor.");
  });

  it("names every phase with the word Moon exactly once", () => {
    for (let i = 0; i < 8; i++) {
      const line = tonightsSky(sky(0, i * 45));
      expect(line.moon, MOON_PHASES[i]).toBe(`${moonLabel(MOON_PHASES[i])}.`);
      expect(line.moon.match(/Moon/g)).toHaveLength(1);
    }
    expect(moonLabel("First Quarter")).toBe("First Quarter Moon");
    expect(moonLabel("Last Quarter")).toBe("Last Quarter Moon");
  });

  it("looks up the season island for all twelve signs", () => {
    ISLANDS.forEach((island, index) => {
      const line = tonightsSky(sky(index * 30 + 12, 100));
      expect(line.season).toBe(`It's ${signLabel(island.id)} season.`);
      // The islands are undiscovered, so the line never names one.
      expect(line.summary).not.toContain(island.name);
    });
  });

  it("reads the real sky: on 13 December 2026 it is Sagittarius season with a waxing Moon", () => {
    const real = skyCalendarAt(AT);
    expect(real.season.island.id).toBe("sagittarius");
    expect(real.moon.waxing).toBe(true);
    expect(tonightsSky(real).season).toBe("It's Sagittarius season.");
  });

  it("is warm and plain: no emoji, no guilt wording, no pressure, no personal names", () => {
    const all = [TONIGHTS_SKY_LABEL, ...Object.values(MOON_EVENT_NOTES)];
    for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) all.push(tonightsSky(sky(i * 30 + 5, j * 45)).summary);
    for (const text of all) {
      expect(text).not.toMatch(EMOJI);
      expect(text).not.toMatch(BANNED);
      expect(text).not.toMatch(PHONE_BANNED);
      expect(text).not.toMatch(/\bKimi\b|\bKojima\b|\bClaude\b|Star-Born/);
    }
  });
});

describe("the drawn Moon", () => {
  it("has no lit area at New Moon and the whole disc at Full Moon", () => {
    // New Moon: the terminator retraces the limb (same side, same width), so the shape has no area.
    expect(moonLitPath(0, true)).toBe("M12 2 A10 10 0 0 1 12 22 A10.00 10 0 0 0 12 2 Z");
    expect(moonLitPath(0, false)).toBe("M12 2 A10 10 0 0 0 12 22 A10.00 10 0 0 1 12 2 Z");
    // Full Moon: the terminator swings out to the far side, so the two arcs make the whole circle.
    expect(moonLitPath(1, true)).toBe("M12 2 A10 10 0 0 1 12 22 A10.00 10 0 0 1 12 2 Z");
    expect(moonLitPath(1, false)).toBe("M12 2 A10 10 0 0 0 12 22 A10.00 10 0 0 0 12 2 Z");
  });

  it("lights the right side when waxing and the left side when waning", () => {
    expect(moonLitPath(0.5, true)).toMatch(/^M12 2 A10 10 0 0 1 12 22 /);
    expect(moonLitPath(0.5, false)).toMatch(/^M12 2 A10 10 0 0 0 12 22 /);
    // A crescent bulges toward the lit limb, a gibbous Moon away from it.
    expect(moonLitPath(0.2, true)).toContain("0 0 0 12 2");
    expect(moonLitPath(0.8, true)).toContain("0 0 1 12 2");
    expect(moonLitPath(0.2, false)).toContain("0 0 1 12 2");
    expect(moonLitPath(0.8, false)).toContain("0 0 0 12 2");
  });

  it("keeps the terminator width in step with the lit fraction", () => {
    expect(moonLitPath(0.25, true)).toContain("A5.00 10");
    expect(moonLitPath(0.75, true)).toContain("A5.00 10");
    expect(moonLitPath(5, true)).toEqual(moonLitPath(1, true));
    expect(moonLitPath(-1, true)).toEqual(moonLitPath(0, true));
  });
});

describe("Tonight's sky Moon and the hemisphere", () => {
  it("knows southern time zones and treats everything else as northern", () => {
    for (const zone of ["Australia/Perth", "Australia/Sydney", "Antarctica/Casey", "Pacific/Auckland", "Pacific/Chatham", "America/Argentina/Buenos_Aires", "America/Santiago", "America/Sao_Paulo", "Africa/Johannesburg"]) {
      expect(isSouthernTimeZone(zone), zone).toBe(true);
    }
    for (const zone of ["Europe/London", "America/New_York", "Asia/Tokyo", "Pacific/Honolulu", "", undefined, null]) {
      expect(isSouthernTimeZone(zone), String(zone)).toBe(false);
    }
  });

  it("lights the waxing Moon on the right in the north and on the left in the south", () => {
    expect(moonLitPath(0.2, true)).toMatch(/^M12 2 A10 10 0 0 1 12 22 /);
    expect(moonLitPath(0.2, true, 10, 12, true)).toMatch(/^M12 2 A10 10 0 0 0 12 22 /);
    expect(moonLitPath(0.2, true, 10, 12, true)).toBe(moonLitPath(0.2, false));
  });

  it("lights the waning Moon on the left in the north and on the right in the south", () => {
    expect(moonLitPath(0.2, false)).toMatch(/^M12 2 A10 10 0 0 0 12 22 /);
    expect(moonLitPath(0.2, false, 10, 12, true)).toMatch(/^M12 2 A10 10 0 0 1 12 22 /);
    expect(moonLitPath(0.8, false, 10, 12, true)).toBe(moonLitPath(0.8, true));
  });

  it("draws the same full and new Moon in both hemispheres", () => {
    expect(moonLitPath(1, true, 10, 12, true)).toBe(moonLitPath(1, false));
    expect(moonLitPath(0, true, 10, 12, true)).toBe(moonLitPath(0, false));
  });

  it("renders the drawn Moon for the hemisphere it is given, waxing and waning", () => {
    const host = document.createElement("div");
    const d = () => host.querySelector(".ts-lit").getAttribute("d");
    renderTonightsSky(host, sky(255, 300), false);
    expect(host.dataset.hemisphere).toBe("north");
    expect(d()).toMatch(/^M12 2 A10 10 0 0 1 12 22 /);
    renderTonightsSky(host, sky(255, 300), true);
    expect(host.dataset.hemisphere).toBe("south");
    expect(d()).toMatch(/^M12 2 A10 10 0 0 0 12 22 /);
    renderTonightsSky(host, sky(255, 200), false);
    expect(d()).toMatch(/^M12 2 A10 10 0 0 0 12 22 /);
    renderTonightsSky(host, sky(255, 200), true);
    expect(d()).toMatch(/^M12 2 A10 10 0 0 1 12 22 /);
  });
});

describe("Tonight's sky in Sky & Room (DOM)", () => {
  const html = read("index.html");

  it("has one line in the compact navigation above the roster, hidden until it is painted", () => {
    expect(html.match(/id="tonightsSky"/g)).toHaveLength(1);
    const card = html.slice(html.indexOf('id="homeNav"'), html.indexOf('id="roster"'));
    const at = card.indexOf('id="tonightsSky"');
    expect(at).toBeGreaterThan(-1);
    expect(html.indexOf('id="homeNav"')).toBeLessThan(html.indexOf('id="roster"'));
    expect(at).toBeLessThan(card.indexOf('class="home-tabs"'));
    expect(card).toMatch(/<div class="tonights-sky" id="tonightsSky" hidden><\/div>/);
  });

  it("renders the label, Moon, season and a drawn Moon with the lit path", () => {
    const host = document.createElement("div");
    host.hidden = true;
    const line = renderTonightsSky(host, sky(255, 300), false);
    expect(host.hidden).toBe(false);
    expect(host.getAttribute("role")).toBe("group");
    expect(host.getAttribute("aria-label")).toBe("Tonight's sky");
    expect(host.querySelector(".ts-label").textContent).toBe("Tonight's sky");
    expect(host.querySelector(".ts-moon").textContent).toBe("Waxing Crescent Moon.");
    expect(host.querySelector(".ts-season").textContent).toBe("It's Sagittarius season.");
    expect(host.querySelector(".ts-note")).toBeNull();
    expect(host.dataset.event).toBeUndefined();
    const svg = host.querySelector("svg.ts-moon-art");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.querySelector(".ts-lit").getAttribute("d")).toBe(moonLitPath(line.illumination, true));
    expect(host.textContent.replace(/\s+/g, " ").trim()).toBe(line.summary.replace("Tonight's sky.", "Tonight's sky"));
  });

  it("marks New and Full Moon nights with a note and data-event, and clears them the next night", () => {
    const host = document.createElement("div");
    renderTonightsSky(host, sky(255, 75));
    expect(host.dataset.event).toBe("full");
    expect(host.querySelector(".ts-note").textContent).toBe(MOON_EVENT_NOTES.full);
    renderTonightsSky(host, sky(255, 257));
    expect(host.dataset.event).toBe("new");
    expect(host.querySelectorAll(".ts-note")).toHaveLength(1);
    expect(host.querySelector(".ts-note").textContent).toBe(MOON_EVENT_NOTES.new);
    renderTonightsSky(host, sky(255, 330));
    expect(host.dataset.event).toBeUndefined();
    expect(host.querySelector(".ts-note")).toBeNull();
    expect(host.querySelectorAll(".ts-moon-art")).toHaveLength(1);
  });

  it("builds text with textContent only, so island names are never parsed as HTML", () => {
    const host = document.createElement("div");
    renderTonightsSky(host, sky(255, 300), false);
    expect(host.querySelectorAll("script")).toHaveLength(0);
    // The only images are the season island's painted keepsakes, built as nodes with our own file paths.
    expect(host.querySelectorAll("img:not(.ts-keepsake)")).toHaveLength(0);
    expect(read("src/islands/tonightsSky.ts")).not.toMatch(/innerHTML|insertAdjacentHTML/);
  });

  it("is wired into the Sky & Room hub and repainted on refresh", () => {
    const ui = read("src/room/roomUi.ts");
    expect(ui).toContain('import "../islands/tonightsSky.css"');
    expect(ui).toContain("renderTonightsSky(host, skyCalendarAt(deps.now()))");
    expect(ui).toMatch(/function paint\(\): void \{\n    paintSky\(\);/);
  });
});

describe("Tonight's sky styling", () => {
  const css = read("src/islands/tonightsSky.css");

  it("uses the theme variables in Velvet Plum & Gold, so it follows the dark palette", () => {
    for (const token of ["var(--panel-soft)", "var(--line)", "var(--gold)", "var(--ink)", "var(--dim)"]) expect(css).toContain(token);
    expect(read("src/style.css")).toContain("--gold: #ecc472");
    expect(read("src/style.css")).toContain("--bg: #150c1f");
    expect(css).not.toMatch(/#ecc472|#150c1f/);
  });

  it("has a Moonlit Pearl look with the rose and berry accents of the Your Starlings strip", () => {
    expect(read("src/style.css")).toContain("--bg: #f3effa");
    expect(read("src/style.css")).toContain("--gold: #9a6f1d");
    expect(css).toContain(':root[data-theme="light"] .tonights-sky');
    for (const hex of ["#b83276", "#fce8f2", "#e8a8c7", "#9a6f1d"]) expect(css).toContain(hex);
  });

  it("stops the Moon halo under reduced motion", () => {
    expect(css).toMatch(/@keyframes ts-glow/);
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toMatch(/\.tonights-sky\[data-event\] \.ts-art \{ animation: none; \}/);
    expect(css.match(/animation:/g)).toHaveLength(2);
  });

  it("has no emoji in code, markup, styles or tests", () => {
    for (const file of ["src/islands/tonightsSky.ts", "src/islands/tonightsSky.css", "src/room/roomUi.ts", "index.html", "tests/tonights-sky.test.ts"]) expect(read(file), file).not.toMatch(EMOJI);
  });
});

describe("Phase 6 decisions and Coming Soon card VI", () => {
  const roadmap = read("PHASE-6-ROADMAP.md");
  const section4 = roadmap.slice(roadmap.indexOf("## 4. Decisions for Kimi"), roadmap.indexOf("## 5. Pull requests"));
  const row = (id) => section4.split("\n").find((line) => line.startsWith(`| **${id}**`));

  it("locks I1 to I5 and I7 as recommended", () => {
    expect(row("I1")).toContain("**(b)**");
    expect(row("I1")).toContain("Sun, Moon and Rising islands open at hatch");
    expect(row("I1")).toContain("stays open");
    expect(row("I2")).toContain("**(a)**");
    expect(row("I2")).toContain("never used up");
    expect(row("I3")).toContain("kept forever");
    expect(row("I4")).toContain("Nothing ever falls");
    expect(row("I5")).toContain("additive stages");
    expect(row("I7")).toContain("line-work SVG map");
    for (const id of ["I1", "I2", "I3", "I4", "I5", "I7"]) expect(row(id), id).toMatch(/\*\*LOCKED\*\*\s*\|$/);
  });

  it("locks I6 with the final island names, both keepsakes and the system each island unlocks", () => {
    expect(row("I6")).toContain("**LOCKED.**");
    expect(row("I6")).not.toContain("OPEN");
    const names = [
      ["aries", "Mount Basquiat", "Backpack", "Chest", "Inventory"],
      ["taurus", "Prosperity Gardens", "Anzac Biscuits", "Greenhouse Seed Cabinet", "Gardening"],
      ["gemini", "Jojo's Bazaar", "Ladybug coin", "Palm tree Coin", "Trading"],
      ["cancer", "Cherry Cove", "Listening shell", "Cosmic Paintbrush", "Decorating"],
      ["leo", "Castle Freyjania", "Rhinestone Sun Crown", "Gilded Tarot Deck", "Wardrobe & dress-up"],
      ["virgo", "Karri Tall Timbers", "Pressed-Flower Grimoire", "Starverse Encyclopaedia", "Collections album"],
      ["libra", "Diemond Valley", "Pocket saxophone", "Rose-Quartz Music Box", "Events"],
      ["scorpio", "Blackwood Abyss", "Black-Opal Skeleton Key", "Velvet Batwing Choker", "Secrets & hidden areas"],
      ["sagittarius", "Sienna's Comet", "Neon Mirror", "Infinite Atlas", "Expeditions & map"],
      ["capricorn", "Waratah Summit", "Ruby Moth Lantern", "Solstice compass", "Upgrades & building"],
      ["aquarius", "Nova Atoll", "Star-static prism", "Hologram Orrery", "Pets"],
      ["pisces", "Silverfin Lagoon", "Pirate ship alarm clock", "Strobe Mask", "Music & dreams"],
    ];
    const json = JSON.parse(read("src/islands/islands.json"));
    expect(json.islands.map((island) => [island.id, island.name, island.keepsakes[0].name, island.keepsakes[1].name, island.unlocks])).toEqual(names);
    for (const [, island, first, second] of names) {
      expect(section4).toContain(island);
      expect(section4).toContain(first);
      expect(section4).toContain(second);
    }
    expect(section4).toContain("| # | Sign | Island | Keepsake | 2nd keepsake | Unlocks |");
    for (const old of ["Kindle Rock", "Vinehollow", "Twinbreeze Cay", "Driftdream Shoals", "Farshot Reach", "First Spark lantern", "Dream net", "Atlas Castle", "Ruby Record Player", "Golden bee charm", "7th Ward Ember", "Ladybug Bazaar"]) {
      expect(read("src/islands/islands.json")).not.toContain(old);
    }
  });


  it("rewords Coming Soon card VI to seasonal room items, with no limited-time wording left", () => {
    const html = read("index.html");
    expect(html).toContain("that drop seasonal room items.");
    expect(html).not.toMatch(/limited-time/i);
    expect(read("src/room/art/almanac.json")).not.toMatch(/limited-time/i);
  });
});
