/**
 * @vitest-environment happy-dom
 */
// @ts-nocheck
// Painted phone icons: every home-screen and dock app, including Wallet, Settings, Call and Notes.
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { islandLife } from "../src/island";
import { phoneLife } from "../src/phone/phoneLife";
import { mountPhone } from "../src/phone/phoneUi";

const html = readFileSync(path.resolve("index.html"), "utf8");
const MAPPING = {
  photos: "star-swirl",
  sky: "star-moon",
  calendar: "moon-ribbons",
  feed: "s-swirl",
  goal: "star-orb",
  diary: "chick",
  wallet: "wallet",
  settings: "settings",
  call: "call",
  notes: "notes",
};
const RETIRED_SHAPES = ["M5 13h22", "M16 5v4M16 23v4", "M10 6l4 5", "M12 11h8M12 15h8M12 19h5"];

const now = new Date("2026-03-20T04:00:00.000Z");
const nyx = {
  id: "nyx",
  name: "Nyx",
  born: "2000-01-01T12:00:00.000Z",
  place: { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" },
  hatchedAt: "2026-02-20T04:00:00.000Z",
  lastSeen: "2026-03-12T04:00:00.000Z",
  cheeredDates: [],
};

function setup() {
  document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>")).replace(/<script[\s\S]*?<\/script>/g, "");
  const store = { map: new Map(), getItem(key) { return this.map.get(key) ?? null; }, setItem(key, value) { this.map.set(key, value); } };
  mountPhone({
    current: () => nyx,
    roster: () => [nyx],
    lifeFor: (companion) => islandLife(companion, [nyx], now),
    now: () => now,
    store,
    announce: vi.fn(),
    showSkyDay: vi.fn(),
    openDiary: vi.fn(),
    openGoal: vi.fn(),
    openCall: vi.fn(),
    openSky: vi.fn(),
  });
  document.querySelector("#phoneBtn").click();
  document.querySelector("#phoneGlide").click();
}

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("painted phone icons", () => {
  it("shows a painted icon on every home-screen and dock app", () => {
    setup();
    for (const [app, art] of Object.entries(MAPPING)) {
      const tile = document.querySelector(`#phoneScreen .phone-icon[data-icon="${app}"]`);
      expect(tile, app).not.toBeNull();
      expect(tile.dataset.painted, app).toBe("true");
      const img = tile.querySelector("img.phone-icon-art");
      expect(img, app).not.toBeNull();
      expect(img.getAttribute("src"), app).toBe(`./icons/phone/${art}-128.webp`);
      expect(tile.querySelector("svg"), app).toBeNull();
      // Decorative inside an aria-hidden tile; the button's aria-label names the app.
      expect(img.getAttribute("alt"), app).toBe("");
      expect(tile.getAttribute("aria-hidden"), app).toBe("true");
      const button = tile.closest("button");
      expect(button.getAttribute("aria-label"), app).toMatch(/^[A-Z]/);
    }
  });

  it("no longer draws the flat Wallet, Settings, Call and Notes shapes", () => {
    setup();
    const ui = readFileSync(path.resolve("src/phone/phoneUi.ts"), "utf8");
    for (const shape of RETIRED_SHAPES) expect(ui, shape).not.toContain(shape);
    document.querySelector("#phoneDialog").close();
    document.querySelector("#phoneBtn").click();
    const gossip = document.querySelector('.phone-bubble-icon[data-source="gossip"]');
    if (gossip) {
      expect(gossip.dataset.painted).toBe("true");
      expect(gossip.querySelector("img.phone-icon-art")?.getAttribute("src")).toBe("./icons/phone/call-128.webp");
      expect(gossip.querySelector("svg")).toBeNull();
    }
    for (const tile of document.querySelectorAll("#phoneScreen .phone-icon, #phoneScreen .phone-bubble-icon")) {
      expect(tile.querySelector("svg"), tile.getAttribute("data-icon") || tile.getAttribute("data-source")).toBeNull();
    }
  });

  it("keeps every tile the same size and the labels unchanged", () => {
    setup();
    const labels = [...document.querySelectorAll("#phoneScreen .phone-app")].map((b) => `${b.dataset.app}:${b.querySelector(".phone-icon-label").textContent}`);
    expect(labels).toEqual(["calendar:Calendar", "photos:Photos", "wallet:Wallet", "diary:Diary", "goal:Goal", "sky:Sky", "settings:Settings", "call:Call", "notes:Notes", "feed:StarFeed"]);
    const css = readFileSync(path.resolve("src/phone/phone.css"), "utf8");
    expect(css).toMatch(/#phoneDialog \.phone-icon, \.text-phone-device \.phone-icon\{[^}]*width: 60px;[^}]*height: 60px;/);
  });

  it("shows today's weekday and day over the painted Calendar icon, and on no other tile", () => {
    setup();
    const tile = document.querySelector('#phoneScreen .phone-icon[data-icon="calendar"]');
    const plate = tile.querySelector(".phone-icon-date");
    expect(plate).not.toBeNull();
    // life.today is the companion's local day; compare with the same UTC-noon reading the phone uses.
    const life = phoneLife(nyx, [nyx], islandLife(nyx, [nyx], now), now);
    const day = new Date(`${life.today}T12:00:00Z`);
    expect(plate.querySelector(".phone-icon-weekday").textContent).toBe(new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(day));
    expect(plate.querySelector(".phone-icon-day").textContent).toBe(String(day.getUTCDate()));
    expect(document.querySelectorAll("#phoneScreen .phone-icon-date").length).toBe(1);
    // The date plate sits inside the aria-hidden tile, so the button label still names the app.
    expect(tile.getAttribute("aria-hidden")).toBe("true");
    expect(tile.closest("button").getAttribute("aria-label")).toBe("Calendar");
  });

  it("gives the Calendar date a soft dark plate with light text, readable over the art in both themes", () => {
    const css = readFileSync(path.resolve("src/phone/phone.css"), "utf8");
    expect(css).toMatch(/#phoneDialog \.phone-icon-date \{[^}]*background: rgba\(8, 2, 16, 0\.66\);/);
    expect(css).toMatch(/#phoneDialog \.phone-icon-date \.phone-icon-day[^{]*\{[^}]*color: #ffffff;/);
    expect(css).not.toMatch(/data-theme="light"\][^{]*\.phone-icon-date/);
  });

  it("ships each painted icon as a small 128px WebP", () => {
    for (const art of Object.values(MAPPING)) {
      const file = path.resolve(`public/icons/phone/${art}-128.webp`);
      expect(existsSync(file), art).toBe(true);
      const bytes = readFileSync(file);
      expect(bytes.subarray(0, 4).toString("ascii"), art).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("ascii"), art).toBe("WEBP");
      expect(statSync(file).size, art).toBeLessThan(8 * 1024);
    }
  });
});
