/**
 * @vitest-environment happy-dom
 */
// @ts-nocheck
// Phone restyle (Retro Gloss, Pink and Teal): spec section 7, tests 1 to 7. Test 8 is tests/phone.test.ts, left unchanged.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { islandLife } from "../src/island";
import { emptyPhoneSave, loadPhone, PHONE_KEY } from "../src/phone/phoneStore";
import { DEFAULT_PHONE_THEME, loadPhoneTheme, PHONE_THEME_KEY, savePhoneTheme } from "../src/phone/phoneTheme";
import { mountPhone } from "../src/phone/phoneUi";

const html = readFileSync(path.resolve("index.html"), "utf8");
const phoneCss = readFileSync(path.resolve("src/phone/phone.css"), "utf8");
const phoneHtml = html.slice(html.indexOf('<dialog id="phoneDialog"'), html.indexOf('<dialog id="callDialog"'));
const EMOJI = /\p{Extended_Pictographic}|\uFE0F/u;
const MAKER = /slide to unlock|\bapple\b|\bi-?os\b|\biphone\b|\bipod\b|\bandroid\b|\bsamsung\b|\bgalaxy\b|\bpixel\b|\bnokia\b|\bmotorola\b|\bblackberry\b|\bhtc\b|\bsony\b|\bericsson\b|\bhuawei\b|\bxiaomi\b|\boneplus\b|\bpalm\b|windows phone|\bsymbian\b|\bgoogle\b/i;

function memoryStore() {
  const map = new Map();
  return { map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) };
}
const throwing = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };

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

function setup(store = memoryStore()) {
  document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>")).replace(/<script[\s\S]*?<\/script>/g, "");
  const deps = {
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
  };
  const handle = mountPhone(deps);
  const dialog = document.querySelector("#phoneDialog");
  const open = () => document.querySelector("#phoneBtn").click();
  const wake = () => document.querySelector("#phoneGlide").click();
  const app = (id) => document.querySelector('#phoneScreen [data-app="' + id + '"]');
  return { deps, handle, dialog, store, open, wake, app };
}

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("1. phoneTheme load and save", () => {
  it("falls back to pink for missing, broken JSON, unknown themes and other versions", () => {
    const store = memoryStore();
    expect(DEFAULT_PHONE_THEME).toBe("pink");
    expect(loadPhoneTheme(store)).toBe("pink");
    for (const raw of ["{not json", "null", "[]", '"teal"', JSON.stringify({ version: 1, theme: "green" }), JSON.stringify({ version: 2, theme: "teal" }), JSON.stringify({ version: 1 })]) {
      store.setItem(PHONE_THEME_KEY, raw);
      expect(loadPhoneTheme(store), raw).toBe("pink");
    }
  });

  it("round-trips both themes in its own key", () => {
    const store = memoryStore();
    for (const theme of ["teal", "pink"]) {
      expect(savePhoneTheme(store, theme)).toBe(true);
      expect(JSON.parse(store.getItem(PHONE_THEME_KEY))).toEqual({ version: 1, theme });
      expect(loadPhoneTheme(store)).toBe(theme);
    }
    expect(PHONE_THEME_KEY).toBe("starborn.phoneTheme.v1");
    expect(store.getItem(PHONE_KEY)).toBeNull();
  });

  it("a throwing store never crashes loading, saving or mountPhone", () => {
    expect(loadPhoneTheme(throwing)).toBe("pink");
    expect(savePhoneTheme(throwing, "teal")).toBe(false);
    let phone;
    expect(() => { phone = setup(throwing); }).not.toThrow();
    expect(phone.dialog.dataset.phoneTheme).toBe("pink");
    expect(() => { phone.open(); phone.wake(); phone.app("settings").click(); }).not.toThrow();
    const teal = document.querySelector('input[name="phoneTheme"][value="teal"]');
    teal.checked = true;
    teal.dispatchEvent(new Event("change", { bubbles: true }));
    expect(phone.dialog.dataset.phoneTheme).toBe("teal");
    expect(phone.deps.announce).toHaveBeenCalledWith("Phone theme: Teal");
    expect(phone.deps.announce).toHaveBeenCalledWith("This browser did not keep that. It will stay until you close the tab.");
  });
});

describe("2. data-phone-theme and Settings", () => {
  it("sets data-phone-theme from the save, before the phone is first opened", () => {
    const store = memoryStore();
    savePhoneTheme(store, "teal");
    expect(setup(store).dialog.dataset.phoneTheme).toBe("teal");
    expect(setup(memoryStore()).dialog.dataset.phoneTheme).toBe("pink");
  });

  it("Settings is a fieldset of real radios; changing it repaints, announces and saves", () => {
    const phone = setup();
    phone.open();
    phone.wake();
    phone.app("settings").click();
    const fieldset = document.querySelector("#phoneScreen fieldset");
    expect(fieldset.querySelector("legend").textContent).toBe("Phone theme");
    const radios = [...fieldset.querySelectorAll('input[type="radio"][name="phoneTheme"]')];
    expect(radios.map((radio) => radio.value)).toEqual(["pink", "teal"]);
    expect(radios.map((radio) => radio.closest("label").textContent.trim())).toEqual(["Dark Pink", "Teal"]);
    expect(radios[0].checked).toBe(true);
    radios[1].checked = true;
    radios[1].dispatchEvent(new Event("change", { bubbles: true }));
    expect(phone.dialog.dataset.phoneTheme).toBe("teal");
    expect(phone.deps.announce).toHaveBeenLastCalledWith("Phone theme: Teal");
    expect(loadPhoneTheme(phone.store)).toBe("teal");
    radios[0].checked = true;
    radios[0].dispatchEvent(new Event("change", { bubbles: true }));
    expect(phone.dialog.dataset.phoneTheme).toBe("pink");
    expect(phone.deps.announce).toHaveBeenLastCalledWith("Phone theme: Dark Pink");
    expect(loadPhoneTheme(phone.store)).toBe("pink");
  });
});

describe("3. Lock: glide to wake", () => {
  it("is a real button with data-autofocus, gets focus on open, and a click shows the home grid", () => {
    const phone = setup();
    phone.open();
    const glide = document.querySelector("#phoneGlide");
    expect(glide.tagName).toBe("BUTTON");
    expect(glide.type).toBe("button");
    expect(glide.dataset.autofocus).toBe("true");
    expect(glide.textContent).toContain("glide to wake");
    expect(document.activeElement).toBe(glide);
    expect(document.querySelector(".phone-apps")).toBeNull();
    glide.click();
    expect(document.querySelector("#phoneScreen").dataset.screen).toBe("home");
    expect(document.querySelector(".phone-apps")).not.toBeNull();
  });

  it("wakes from the keyboard too: Enter and Space on a native button fire click (checked in a real browser in phone-restyle.browser.test.ts)", () => {
    const phone = setup();
    phone.open();
    const glide = document.querySelector("#phoneGlide");
    // No keydown handler stands between the key and the button's own activation.
    expect(glide.getAttribute("role")).toBeNull();
    expect(glide.hasAttribute("tabindex")).toBe(false);
    expect(glide.disabled).toBe(false);
  });

  it("the padlock shows on lock and the status time on other screens; the close button moves rows", () => {
    const phone = setup();
    phone.open();
    expect(phone.dialog.dataset.screen).toBe("lock");
    expect(document.querySelector("#phoneClose").parentElement.id).toBe("phoneStatusBar");
    phone.wake();
    phone.app("notes").click();
    expect(phone.dialog.dataset.screen).toBe("notes");
    expect(document.querySelector("#phoneClose").parentElement.id).toBe("phoneBar");
    expect(document.querySelector("#phoneStatusTime").textContent).toMatch(/^\d\d:\d\d$/);
    expect(document.querySelector("#phoneBarLabel").textContent).toBe("Notes");
    expect(document.querySelector("#phoneBack").hidden).toBe(false);
    expect(document.querySelector("#phoneHome").hidden).toBe(false);
    document.querySelector("#phoneBack").click();
    expect(document.querySelector("#phoneBack").hidden).toBe(true);
    expect(document.querySelector("#phoneHome").hidden).toBe(true);
  });
});

describe("4. Home: icons, dock and badges", () => {
  it("every grid and dock item is a labelled button", () => {
    const phone = setup();
    phone.open();
    phone.wake();
    const grid = [...document.querySelectorAll(".phone-apps > li > *")];
    const dock = [...document.querySelectorAll(".phone-dock > li > *")];
    expect(grid.map((item) => item.dataset.app)).toEqual(["calendar", "photos", "wallet", "diary", "goal", "sky", "settings"]);
    expect(dock.map((item) => item.dataset.app)).toEqual(["call", "notes", "feed"]);
    for (const item of [...grid, ...dock]) {
      expect(item.tagName).toBe("BUTTON");
      expect(item.type).toBe("button");
      expect(item.getAttribute("aria-label")).toMatch(/^[A-Z][A-Za-z]+/);
    }
    // P3: no Island or Clock apps, no Photos tab bar.
    expect(document.querySelector('[data-app="island"], [data-app="clock"]')).toBeNull();
  });

  it("badges are hidden at zero and their counts are in the aria-label", () => {
    // First open ever: nothing is "new" on StarFeed, so no badge.
    const phone = setup();
    phone.open();
    phone.wake();
    expect(phone.app("feed").querySelector(".phone-badge")).toBeNull();
    expect(phone.app("feed").getAttribute("aria-label")).toBe("StarFeed");
    const life = phone.handle.lifeFor(nyx);
    const open = life.notes.filter((note) => note.state === "open").length;
    const notes = phone.app("notes");
    if (open > 0) {
      expect(notes.querySelector(".phone-badge").textContent).toBe(String(open));
      expect(notes.getAttribute("aria-label")).toBe("Notes, " + open + " open");
    } else expect(notes.querySelector(".phone-badge")).toBeNull();
    for (const id of ["calendar", "photos", "wallet", "diary", "goal", "sky", "settings", "call"]) expect(phone.app(id).querySelector(".phone-badge"), id).toBeNull();
  });

  it("the StarFeed badge counts feed items since the phone was last opened", () => {
    const store = memoryStore();
    store.setItem(PHONE_KEY, JSON.stringify({ version: 1, openedAt: { nyx: "2026-03-16T04:00:00.000Z" }, hiddenFeedIds: {}, calls: {} }));
    const phone = setup(store);
    phone.open();
    phone.wake();
    const fresh = phone.handle.lifeFor(nyx).feed.items.filter((item) => item.date > "2026-03-16").length;
    expect(fresh).toBeGreaterThan(0);
    expect(phone.app("feed").querySelector(".phone-badge").textContent).toBe(String(fresh));
    expect(phone.app("feed").getAttribute("aria-label")).toBe("StarFeed, " + fresh + " new");
  });

  it("keeps the orbit under the home screen, and the Today card is solid", () => {
    expect(phoneCss).toMatch(/#phoneDialog \.phone-wallpaper \{[^}]*z-index: 0/);
    expect(phoneCss).toMatch(/#phoneDialog \.phone-home[^{]*\{[^}]*z-index: 1/);
    expect(phoneCss).toMatch(/#phoneDialog \.phone-today[^{]*\{[^}]*var\(--ph-panel\)/);
    const phone = setup();
    phone.open();
    phone.wake();
    const today = document.querySelector("#phoneToday");
    expect(today.classList.contains("phone-glass")).toBe(true);
    const wall = document.querySelector(".phone-wallpaper");
    expect(wall.getAttribute("aria-hidden")).toBe("true");
    expect(phone.dialog.querySelector(".phone-home").compareDocumentPosition(wall) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(0);
  });

  it("Diary, Goal and Sky open inside the phone with their page card; Back steps back; Call closes and calls its dep", () => {
    for (const [id, card] of [["diary", "#diary"], ["goal", "#goalCard"], ["sky", "#homeCard"]]) {
      const phone = setup();
      phone.open();
      phone.wake();
      const home = document.querySelector(card).parentElement;
      phone.app(id).click();
      expect(phone.dialog.open, id).toBe(true);
      expect(phone.dialog.dataset.screen, id).toBe(id);
      expect(document.querySelector("#phoneScreen " + card), id).not.toBeNull();
      document.querySelector("#phoneHome").click();
      expect(phone.dialog.dataset.screen, id).toBe("home");
      expect(document.querySelector(card).parentElement, id).toBe(home);
    }
    const phone = setup();
    phone.open();
    phone.wake();
    phone.app("call").click();
    expect(phone.dialog.open).toBe(false);
    expect(phone.deps.openCall).toHaveBeenCalledTimes(1);
  });

  it("has no Lock icon on the dock", () => {
    const phone = setup();
    phone.open();
    phone.wake();
    expect(document.querySelector('[data-app="lock"]')).toBeNull();
  });
});

describe("5. Calendar", () => {
  it("still renders a table; past diary days are buttons calling showSkyDay; today has data-today", () => {
    const phone = setup();
    phone.open();
    phone.wake();
    phone.app("calendar").click();
    const table = document.querySelector("#phoneScreen table.phone-month");
    expect(table).not.toBeNull();
    expect(table.querySelectorAll("thead th").length).toBe(7);
    const today = table.querySelector('td[data-today="true"]');
    expect(today.textContent).toBe("20");
    const days = [...table.querySelectorAll("button.phone-day")];
    expect(days.length).toBeGreaterThan(0);
    for (const day of days) {
      expect(Number(day.textContent)).toBeLessThanOrEqual(20);
      expect(day.getAttribute("aria-label")).toMatch(/on the calendar\. Show this day's sky\.$/);
    }
    days[0].click();
    expect(phone.deps.showSkyDay).toHaveBeenCalledWith("2026-03-" + days[0].textContent.padStart(2, "0"));
    expect(phone.dialog.open).toBe(false);
  });
});

describe("6. The call dialog is unchanged", () => {
  it("keeps the #callDialog markup and classes byte for byte", () => {
    const call = html.slice(html.indexOf('  <dialog id="callDialog"'), html.indexOf("</dialog>", html.indexOf('<dialog id="callDialog"')) + 9);
    expect(call).toBe("  <dialog id=\"callDialog\" class=\"phone call\" aria-labelledby=\"callTitle\">\n    <div class=\"phone-frame\">\n      <div class=\"phone-bar\">\n        <h2 id=\"callTitle\" class=\"phone-title\">Call</h2>\n        <button type=\"button\" class=\"icon-button\" id=\"callClose\" aria-label=\"End the call and close\">✕</button>\n      </div>\n      <div id=\"callScreen\" class=\"phone-screen call-screen\"></div>\n      <div id=\"callDock\" class=\"call-dock\"></div>\n    </div>\n  </dialog>");
  });

  it("every phone restyle rule is scoped to #phoneDialog or the daily text, so nothing reaches the call dialog", () => {
    const withoutComments = phoneCss.replace(/\/\*[\s\S]*?\*\//g, "");
    const preludes = [...withoutComments.matchAll(/([^{}]+)\{/g)].map((match) => match[1].trim()).filter((prelude) => !prelude.startsWith("@") && !/^(from|to|\d+%)$/.test(prelude));
    expect(preludes.length).toBeGreaterThan(50);
    for (const prelude of preludes) for (const selector of prelude.split(",")) expect(selector.trim(), selector).toMatch(/^(#phoneDialog|\.text-phone-device)\b/);
    expect(withoutComments).not.toMatch(/callDialog|\.call\b|\.call-/);
  });
});

describe("7. No emoji and no maker words", () => {
  it("no emoji anywhere in the phone markup, on every screen and in both themes", () => {
    expect(phoneHtml).not.toMatch(EMOJI);
    const phone = setup();
    phone.open();
    const seen = [document.querySelector("#phoneDialog").outerHTML];
    phone.wake();
    seen.push(document.querySelector("#phoneDialog").outerHTML);
    for (const id of ["calendar", "photos", "wallet", "settings", "notes", "feed"]) {
      document.querySelector("#phoneHome").click();
      phone.app(id).click();
      seen.push(document.querySelector("#phoneDialog").outerHTML);
    }
    for (const markup of seen) expect(markup).not.toMatch(EMOJI);
  });

  it("no maker words in src/phone or the phone part of index.html", () => {
    expect(phoneHtml).toContain("STARNET");
    expect(phoneHtml).not.toMatch(MAKER);
    for (const file of readdirSync(path.resolve("src/phone"))) expect(readFileSync(path.resolve("src/phone", file), "utf8"), file).not.toMatch(MAKER);
  });
});

describe("old starborn.phone.v1 saves", () => {
  it("a 3A-era save (no calls field) and a 3C save both load with no migration and keep their shape after opening", () => {
    const threeA = { version: 1, openedAt: { nyx: "2026-03-16T04:00:00.000Z" }, hiddenFeedIds: { nyx: ["a"] } };
    const threeC = { ...threeA, calls: { nyx: [{ id: "c1", startedAt: "2026-03-18T04:00:00.000Z", endedAt: "2026-03-18T04:05:00.000Z", summary: "A short call.", turns: 3 }] } };
    for (const old of [threeA, threeC]) {
      const store = memoryStore();
      store.setItem(PHONE_KEY, JSON.stringify(old));
      expect(loadPhone(store)).toEqual({ ...emptyPhoneSave(), ...old, calls: old.calls ?? {} });
      const phone = setup(store);
      phone.open();
      expect(document.querySelector("#phoneCount").textContent).toMatch(/since you last looked$/);
      phone.wake();
      phone.app("settings").click();
      const teal = document.querySelector('input[value="teal"]');
      teal.checked = true;
      teal.dispatchEvent(new Event("change", { bubbles: true }));
      const after = JSON.parse(store.getItem(PHONE_KEY));
      expect(Object.keys(after).sort()).toEqual(["calls", "hiddenFeedIds", "openedAt", "version"]);
      expect(after.hiddenFeedIds).toEqual(old.hiddenFeedIds);
      expect(after.calls).toEqual(old.calls ?? {});
      expect(after.openedAt.nyx).toBe(now.toISOString());
      expect(JSON.stringify(after)).not.toMatch(/theme/);
      expect(JSON.parse(store.getItem(PHONE_THEME_KEY))).toEqual({ version: 1, theme: "teal" });
    }
  });

  it("letting a companion go does not touch the phone theme", () => {
    const store = memoryStore();
    savePhoneTheme(store, "teal");
    const phone = setup(store);
    phone.handle.forget("nyx");
    expect(loadPhoneTheme(store)).toBe("teal");
  });
});

describe("theme tokens and top bar contrast", () => {
  const block = (theme) => new RegExp('#phoneDialog\\[data-phone-theme="' + theme + '"\\][^{]*\\{([^}]*)\\}').exec(phoneCss)?.[1] ?? "";
  const token = (theme, name) => new RegExp("--" + name + ": (#[0-9a-f]{6});").exec(block(theme))?.[1];
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");

  it("uses the spec's token values exactly", () => {
    const spec = {
      pink: { "ph-bg": "#14040e", "ph-field": "#1c0614", "ph-panel": "#2a0a1e", "ph-panel-2": "#33102a", "ph-bubble-1": "#4a1236", "ph-bubble-2": "#260a1c", "ph-glow": "#8e1660", "ph-glow-2": "#5a0f3e", "ph-line": "#7a2a5c", "ph-divider": "#3d1530", "ph-bar-1": "#e0469b", "ph-bar-2": "#be2380", "ph-bar-3": "#9c1a69", "ph-bar-4": "#7a1352", "ph-btn-1": "#c22f85", "ph-btn-2": "#7a1352", "ph-btn-3": "#5a0d3c", "ph-btn-edge": "#2a0418", "ph-status-1": "#3a1430", "ph-status-2": "#0a0207", "ph-dim": "#d4b3c6", "ph-ok": "#ffb3dc", "ph-accent": "#ff6fb8", "ph-accent-2": "#be2380" },
      teal: { "ph-bg": "#021616", "ph-field": "#031d1d", "ph-panel": "#062a2a", "ph-panel-2": "#083333", "ph-bubble-1": "#0b4545", "ph-bubble-2": "#052626", "ph-glow": "#006a6a", "ph-glow-2": "#004444", "ph-line": "#2a7a7a", "ph-divider": "#134040", "ph-bar-1": "#2bb5b5", "ph-bar-2": "#008080", "ph-bar-3": "#006a6a", "ph-bar-4": "#005555", "ph-btn-1": "#129393", "ph-btn-2": "#005555", "ph-btn-3": "#004040", "ph-btn-edge": "#002222", "ph-status-1": "#123a3a", "ph-status-2": "#010808", "ph-dim": "#a8cccc", "ph-ok": "#7fe8dc", "ph-accent": "#40e0d0", "ph-accent-2": "#008080" },
    };
    for (const theme of ["pink", "teal"]) for (const [name, value] of Object.entries(spec[theme])) expect(token(theme, name), theme + " " + name).toBe(value);
    expect(token("pink", "ph-bar-2")).toBe("#be2380");
    expect(token("teal", "ph-bar-2")).toBe("#008080");
  });

  it("the 19px bold title (large text) passes 3:1 wherever its glyphs sit, and the 14px back label passes 4.5:1", () => {
    // Top bar: 48px; the 19px title's line box starts at least 12px down (measured in phone-restyle.browser.test.ts), and its glyphs lower still.
    // Back pill: 32px; the 14px label's line box starts at least 7px down (measured there too). Gradients interpolate in sRGB, like the browser.
    for (const theme of ["pink", "teal"]) {
      const [b1, b2, b3, b4] = [1, 2, 3, 4].map((n) => token(theme, "ph-bar-" + n));
      const bar = [];
      for (let y = 12; y <= 36; y += 1) bar.push(y < 24 ? mix(b1, b2, y / 24) : mix(b3, b4, (y - 24.48) / 23.52));
      for (const bg of bar) expect(ratio("#ffffff", bg), theme + " title on " + bg).toBeGreaterThanOrEqual(3);
      const [p1, p2, p3] = [1, 2, 3].map((n) => token(theme, "ph-btn-" + n));
      for (let y = 7; y <= 25; y += 1) {
        const bg = y < 16 ? mix(p1, p2, y / 16) : mix(p2, p3, (y - 16) / 16);
        expect(ratio("#ffffff", bg), theme + " back label on " + bg).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("pins the phone to its own dark device in both app modes (P2), with only dark colour-scheme", () => {
    const root = /#phoneDialog,\s*\.text-phone-device \{([^}]*)\}/.exec(phoneCss)[1];
    for (const line of ["color-scheme: only dark;", "--ink: #f8effa;", "--gold: #ecc472;", "--ember: #ff8a4c;"]) expect(root).toContain(line);
  });

  it("forced colours drop the gloss, and reduced motion stops the shimmer and the tilt", () => {
    expect(phoneCss).toMatch(/@media \(forced-colors: active\) \{[\s\S]*background-image: none !important; box-shadow: none !important;/);
    expect(phoneCss).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.phone-glide-text[^{]*\{ animation: none;[\s\S]*\.phone-photo[^{]*\{ transform: none; \}/);
  });
});

describe("Option B dock pill", () => {
  it("names the pill for the Starling and badges only what is new since the last open", () => {
    const first = setup();
    first.handle.refresh();
    const pill = document.querySelector("#phoneBtn");
    expect(document.querySelector("#phoneDockLabel").textContent).toBe("Nyx's Phone");
    expect(pill.getAttribute("aria-label")).toBe("Nyx's Phone");
    // First open ever: no badge, same as the old marker.
    expect(document.querySelector("#phoneNew").hidden).toBe(true);

    const store = memoryStore();
    store.setItem(PHONE_KEY, JSON.stringify({ version: 1, openedAt: { nyx: "2026-03-16T04:00:00.000Z" }, hiddenFeedIds: {}, calls: {} }));
    const later = setup(store);
    later.handle.refresh();
    const badge = document.querySelector("#phoneNew");
    expect(badge.hidden).toBe(false);
    expect(Number(badge.textContent)).toBeGreaterThan(0);
    expect(document.querySelector("#phoneBtn").getAttribute("aria-label")).toBe(`Nyx's Phone, ${badge.textContent} new`);
    // Opening the phone clears the badge, as before.
    later.open();
    expect(document.querySelector("#phoneNew").hidden).toBe(true);
  });
});
