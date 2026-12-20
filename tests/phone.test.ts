// @ts-nocheck
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { REPLAY_CAP } from "../src/goals";
import { islandLife } from "../src/island";
import {
  allPhoneLines,
  HUB_LABELS,
  LOCK_NOTHING_NEW,
  newCountLine,
  PHONE_LABEL,
  withPhoneLine,
} from "../src/phone/phoneCopy";
import { CALENDAR_DAYS, newSince, phoneLife } from "../src/phone/phoneLife";
import { emptyPhoneSave, forgetCompanion, loadPhone, markOpened, PHONE_KEY, savePhone } from "../src/phone/phoneStore";
import { presentMessage, scramble } from "../src/reading";
import { loadRoster, ROSTER_KEY, saveRoster, type Companion } from "../src/storage";
import { civilDateInput, zonedToUtc } from "../src/time";

// Same BANNED regex as tests/island.test.ts, plus the phone's locked "never missed items" words.
const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PHONE_BANNED = /\bmissed\b|\bmiss\b|\bunread\b|\boverdue\b|waiting for you|\bwaiting\b|you haven't|you have not|\bbehind\b|catch up|\bignored\b|neglect/i;
const ILANDS = /Where Worlds Meet|World We Share/i;

function memoryStore() {
  const map = new Map<string, string>();
  return { map, getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
}

function person(id: string, hatched: Date, seen: Date, name = id, born = "2000-01-01T12:00:00.000Z"): Companion {
  return {
    id,
    name,
    born,
    place: { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" },
    hatchedAt: hatched.toISOString(),
    lastSeen: seen.toISOString(),
    cheeredDates: [],
  };
}

function lifeOf(companion: Companion, roster: Companion[], at: Date) {
  const life = islandLife(companion, roster, at);
  return phoneLife(companion, roster, life, at);
}

const hatched = new Date("2026-03-01T04:00:00.000Z");
const seen = new Date("2026-03-12T04:00:00.000Z");
const today = new Date("2026-03-20T04:00:00.000Z");

describe("phone life (3A)", () => {
  it("is deterministic for the same companion, roster and date", () => {
    const nyx = person("nyx", hatched, seen, "Nyx");
    const io = person("io", hatched, seen, "Io", "2001-06-15T03:00:00.000Z");
    expect(JSON.stringify(lifeOf(nyx, [nyx, io], today))).toBe(JSON.stringify(lifeOf(nyx, [nyx, io], today)));
  });

  it("changes the phone day across midnight in Perth", () => {
    const late = zonedToUtc(2024, 6, 15, 23, 30, "Australia/Perth");
    const early = zonedToUtc(2024, 6, 16, 0, 30, "Australia/Perth");
    const nyx = person("nyx", zonedToUtc(2024, 6, 10, 12, 0, "Australia/Perth"), late, "Nyx");
    expect(lifeOf(nyx, [nyx], late).today).toBe("2024-06-15");
    expect(lifeOf(nyx, [nyx], early).today).toBe("2024-06-16");
    expect(lifeOf(nyx, [nyx], early).notes[0].date).toBe("2024-06-16");
  });

  it("caps the replay and stays inside the time budget for 120 days x 3 companions", () => {
    const start = new Date("2025-01-01T04:00:00.000Z");
    const at = new Date("2026-03-01T04:00:00.000Z");
    const roster = [person("a", start, start, "A"), person("b", start, start, "B", "1995-05-05T05:00:00.000Z"), person("c", start, start, "C", "1988-09-09T09:00:00.000Z")];
    const lives = roster.map((one) => islandLife(one, roster, at));
    const began = performance.now();
    const phones = roster.map((one, index) => phoneLife(one, roster, lives[index], at));
    const spent = performance.now() - began;
    expect(spent).toBeLessThan(500);
    // Receipts: one early-days line, then at most REPLAY_CAP earning days.
    const earnings = phones[0].wallet.receipts.filter((receipt) => receipt.item === "A day's work on the goal");
    expect(earnings.length).toBe(REPLAY_CAP);
    expect(phones[0].wallet.receipts[0].item).toBe("Shards from the early days");
  });

  it("wallet balance is never negative and receipts sum to the balance", () => {
    const start = new Date("2026-01-01T04:00:00.000Z");
    const nyx = person("nyx", start, start, "Nyx");
    for (const day of [3, 30, 90, 160]) {
      const at = new Date(start.getTime() + day * 86400000);
      const phone = lifeOf(nyx, [nyx], at);
      let running = 0;
      for (const receipt of phone.wallet.receipts) {
        running += receipt.shards;
        expect(running).toBeGreaterThanOrEqual(0);
      }
      expect(phone.wallet.receipts.every((receipt) => receipt.shards > 0)).toBe(true);
      expect(running).toBe(phone.wallet.balance);
      expect(phone.wallet.balance).toBeGreaterThanOrEqual(0);
    }
  });

  it("cheering never adds star-shards (no reward loop)", () => {
    const start = new Date("2026-01-01T04:00:00.000Z");
    const at = new Date("2026-04-20T04:00:00.000Z");
    const plain = person("nyx", start, start, "Nyx");
    const cheered = { ...plain, cheeredDates: [] as string[] };
    for (let day = 0; day < 110; day += 1) cheered.cheeredDates.push(civilDateInput(new Date(start.getTime() + day * 86400000), "Australia/Perth"));
    const lifePlain = islandLife(plain, [plain], at);
    const lifeCheered = islandLife(cheered, [cheered], at);
    expect(lifeCheered.progress).toBeGreaterThan(lifePlain.progress);
    const walletPlain = phoneLife(plain, [plain], lifePlain, at).wallet;
    const walletCheered = phoneLife(cheered, [cheered], lifeCheered, at).wallet;
    expect(walletCheered.balance).toBe(walletPlain.balance);
    expect(JSON.stringify(walletCheered.receipts)).toBe(JSON.stringify(walletPlain.receipts));
  });

  it("interests only grow or stay flat, and discoveredOn is set once", () => {
    const start = new Date("2026-01-01T04:00:00.000Z");
    const nyx = person("nyx", start, start, "Nyx");
    let previous = null;
    let found = 0;
    for (let day = 1; day < 60; day += 1) {
      const phone = lifeOf(nyx, [nyx], new Date(start.getTime() + day * 86400000));
      if (previous) {
        for (const interest of phone.feed.interests) {
          const before = previous.find((item) => item.topic === interest.topic);
          expect(interest.score).toBeGreaterThanOrEqual(before.score);
          if (before.discoveredOn) expect(interest.discoveredOn).toBe(before.discoveredOn);
        }
      }
      previous = phone.feed.interests;
      found = previous.filter((item) => item.discoveredOn).length;
    }
    expect(found).toBeGreaterThan(0);
  });

  it("fills all five apps from the Phase 2 engine", () => {
    const nyx = person("nyx", hatched, seen, "Nyx");
    const io = person("io", hatched, seen, "Io", "2001-06-15T03:00:00.000Z");
    const island = islandLife(nyx, [nyx, io], today);
    const phone = phoneLife(nyx, [nyx, io], island, today);
    // Notes: a to-do on the current milestone and a half thought from a diary line.
    expect(phone.notes.some((note) => note.link === "goal" && note.text.includes(island.goal.stepLabel.toLowerCase()))).toBe(true);
    expect(phone.notes.some((note) => note.state === "half" && island.entries.some((entry) => note.text.includes(entry.text)))).toBe(true);
    // Calendar: everything forward stays inside 30 days, and the projection is labelled "about".
    const last = new Date(Date.UTC(2026, 2, 20 + CALENDAR_DAYS)).toISOString().slice(0, 10);
    expect(phone.calendar.filter((item) => item.date > phone.today && !item.approx).every((item) => item.date <= last)).toBe(true);
    expect(phone.calendar.some((item) => item.kind === "planned")).toBe(true);
    expect(phone.calendar.some((item) => item.approx && item.title.startsWith("About"))).toBe(true);
    // Photos: one most days, at most two a day.
    const perDay = new Map();
    for (const photo of phone.photos) perDay.set(photo.date, (perDay.get(photo.date) ?? 0) + 1);
    expect([...perDay.values()].every((count) => count >= 1 && count <= 2)).toBe(true);
    // Wallet and feed.
    expect(phone.wallet.receipts.length).toBeGreaterThan(0);
    const byDay = new Map();
    for (const item of phone.feed.items) byDay.set(item.date, [...(byDay.get(item.date) ?? []), item]);
    for (const items of byDay.values()) {
      expect(items.length).toBeGreaterThanOrEqual(3);
      expect(items.length).toBeLessThanOrEqual(5);
      expect(items.filter((item) => item.bookmarked).length).toBeLessThanOrEqual(2);
    }
    // Notifications come from the diary days.
    expect(phone.notifications.length).toBeGreaterThan(0);
    expect(phone.diaryNotes.every((note) => island.entries.some((entry) => entry.date === note.date))).toBe(true);
  });
});

describe("lock screen wording (locked: since you last looked)", () => {
  it("frames the count as since you last looked, and shows no count the first time", () => {
    expect(newCountLine(2, false)).toBe("2 new since you last looked");
    expect(newCountLine(1, false)).toBe("1 new since you last looked");
    expect(newCountLine(0, false)).toBe(LOCK_NOTHING_NEW);
    expect(LOCK_NOTHING_NEW).toBe("Nothing new since you last looked");
    expect(newCountLine(5, true)).toBeNull();
    for (let count = 0; count < 40; count += 1) {
      const line = newCountLine(count, false);
      expect(line).toMatch(/since you last looked$/);
      expect(line).not.toMatch(BANNED);
      expect(line).not.toMatch(PHONE_BANNED);
    }
  });

  it("counts only items dated after the day the phone was last opened", () => {
    const items = [
      { id: "1", date: "2026-03-20", source: "diary", text: "a" },
      { id: "2", date: "2026-03-19", source: "gossip", text: "b" },
      { id: "3", date: "2026-03-17", source: "diary", text: "c" },
    ];
    expect(newSince(items, null, "Australia/Perth")).toEqual({ firstTime: true, fresh: [] });
    expect(newSince(items, "2026-03-18T04:00:00.000Z", "Australia/Perth").fresh.map((item) => item.id)).toEqual(["1", "2"]);
  });

  it("every phone copy line passes the BANNED regex and the no-missed-items check", () => {
    const lines = allPhoneLines();
    expect(lines.length).toBeGreaterThan(150);
    for (const line of lines) {
      expect(line, line).not.toMatch(BANNED);
      expect(line, line).not.toMatch(PHONE_BANNED);
    }
  });

  it("generated phone text passes the BANNED regex", () => {
    const nyx = person("nyx", hatched, seen, "Nyx");
    const io = person("io", hatched, seen, "Io", "2001-06-15T03:00:00.000Z");
    const text = JSON.stringify(lifeOf(nyx, [nyx, io], today));
    expect(text).not.toMatch(BANNED);
    expect(text).not.toMatch(PHONE_BANNED);
  });

  it("the phone UI uses the locked wording helpers and no guilt words", () => {
    const source = readFileSync(path.resolve("src/phone/phoneUi.ts"), "utf8");
    expect(source).toContain("newCountLine(");
    const strings = source.match(/"[^"\n]*"|`[^`\n]*`/g) ?? [];
    for (const literal of strings) expect(literal, literal).not.toMatch(PHONE_BANNED);
  });
});

describe("D3: interest line in the text", () => {
  it("adds the sentence plainly outside retrograde", () => {
    expect(withPhoneLine("Hello there.", "I saved a clipping about the spring tides.", false)).toBe("Hello there. I saved a clipping about the spring tides.");
    expect(withPhoneLine("Hello there.", null, true)).toBe("Hello there.");
  });

  it("scrambles the sentence during Mercury retrograde, before the spelling note", () => {
    const line = "I saved a clipping about the old lighthouse songs.";
    const message = presentMessage("Quiet morning on the island today.", true);
    const joined = withPhoneLine(message, line, true);
    expect(joined).toContain(scramble(line));
    expect(scramble(line)).not.toBe(line);
    expect(joined.endsWith("Spelling slipped. Mercury is walking backwards.")).toBe(true);
    expect(joined).not.toContain(line);
  });
});

describe("phone storage (one new key)", () => {
  it("round-trips, gives defaults for broken JSON, and forgets a let-go companion", () => {
    const store = memoryStore();
    expect(loadPhone(store)).toEqual(emptyPhoneSave());
    store.setItem(PHONE_KEY, "{not json");
    expect(loadPhone(store)).toEqual(emptyPhoneSave());
    store.setItem(PHONE_KEY, JSON.stringify({ version: 7 }));
    expect(loadPhone(store)).toEqual(emptyPhoneSave());
    let save = markOpened(emptyPhoneSave(), "nyx", new Date("2026-03-20T04:00:00.000Z"));
    save = markOpened(save, "io", new Date("2026-03-21T04:00:00.000Z"));
    save.calls.nyx = [{ id: "c", startedAt: "x", endedAt: "y", summary: "s", turns: 1 }];
    save.hiddenFeedIds.nyx = ["f"];
    expect(savePhone(store, save)).toBe(true);
    expect(loadPhone(store)).toEqual(save);
    const after = forgetCompanion(loadPhone(store), "nyx");
    expect(after.openedAt.nyx).toBeUndefined();
    expect(after.calls.nyx).toBeUndefined();
    expect(after.hiddenFeedIds.nyx).toBeUndefined();
    expect(after.openedAt.io).toBe("2026-03-21T04:00:00.000Z");
  });

  it("never throws when the store refuses", () => {
    const broken = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    expect(loadPhone(broken)).toEqual(emptyPhoneSave());
    expect(savePhone(broken, emptyPhoneSave())).toBe(false);
  });

  it("opening the phone leaves the companion save byte-identical", () => {
    const store = memoryStore();
    const nyx = person("nyx", hatched, seen, "Nyx");
    saveRoster(store, { list: [nyx], currentId: "nyx" });
    const before = store.getItem(ROSTER_KEY);
    const keysBefore = [...store.map.keys()].sort();
    // What mountPhone's open() does: build the phone, count what is new, mark opened, save.
    const save = loadPhone(store);
    const phone = lifeOf(nyx, [nyx], today);
    newSince(phone.notifications, save.openedAt.nyx ?? null, nyx.place.tz);
    savePhone(store, markOpened(save, "nyx", today));
    expect(store.getItem(ROSTER_KEY)).toBe(before);
    expect([...store.map.keys()].sort()).toEqual([...keysBefore, PHONE_KEY].sort());
    expect(loadRoster(store, today).list[0]).toEqual(nyx);
  });

  it("the phone modules never write the roster key", () => {
    for (const file of readdirSync(path.resolve("src/phone"))) {
      const source = readFileSync(path.resolve("src/phone", file), "utf8");
      expect(source, file).not.toMatch(/ROSTER_KEY|saveRoster|starborn\.companions/);
    }
  });
});

describe("page wiring and locked design decisions", () => {
  const html = readFileSync(path.resolve("index.html"), "utf8");
  const css = readFileSync(path.resolve("src/style.css"), "utf8");

  it("D4: hub labels are the app's own names, with no iLands wording anywhere", () => {
    expect([...HUB_LABELS]).toEqual(["The goal", "From the chart", "Natal chart"]);
    expect(PHONE_LABEL).toBe("Their Phone");
    for (const label of ["The goal", "From the chart", "Natal chart"]) expect(html).toContain(label);
    const sources = [html, css, ...readdirSync(path.resolve("src")).filter((name) => name.endsWith(".ts")).map((name) => readFileSync(path.resolve("src", name), "utf8")), ...readdirSync(path.resolve("src/phone")).map((name) => readFileSync(path.resolve("src/phone", name), "utf8"))];
    for (const source of sources) expect(source).not.toMatch(ILANDS);
  });

  it("opens the phone from one floating dock pill, with a labelled dialog", () => {
    // Option B: no plain "Their phone" button in the Who card or the Sky & Room hub.
    expect(html).not.toContain('id="hubPhone"');
    expect(html.match(/id="phoneBtn"/g)?.length).toBe(1);
    const companion = html.slice(html.indexOf('id="companion"'), html.indexOf('id="comingSoon"'));
    expect(companion).toMatch(/class="phone-dock-pill" id="phoneBtn"[^>]*aria-haspopup="dialog"[^>]*aria-controls="phoneDialog"/);
    expect(companion).toContain('id="phoneDockLabel"');
    // 19/12/2026: the button is drawn as a little phone (speaker, glowing screen with the time, home button).
    expect(companion).toContain('class="phone-mini-screen"');
    expect(companion).toContain('id="phoneMiniTime"');
    expect(companion).toContain('class="phone-mini-home"');
    expect(companion).toMatch(/id="phoneNew"[^>]*hidden/);
    const pill = css.slice(css.indexOf(".phone-dock-pill {"), css.indexOf("}", css.indexOf(".phone-dock-pill {")));
    expect(pill).toContain("position: fixed");
    expect(pill).toContain("env(safe-area-inset-bottom");
    expect(pill).toContain("border: 2px solid var(--gold)");
    expect(pill).toContain("border-radius: 20px");
    expect(pill).toContain("flex-direction: column");
    expect(html).toMatch(/<dialog id="phoneDialog"[^>]*aria-labelledby="phoneTitle"/);
    expect(html).toMatch(/id="phoneClose"[^>]*aria-label="Close their phone"/);
  });

  it("D2: the phone frame has 28px corners, and no shadows were added", () => {
    const frame = css.slice(css.indexOf(".phone-frame {"), css.indexOf("}", css.indexOf(".phone-frame {")));
    expect(frame).toContain("border-radius: 28px");
    expect(css.match(/border-radius: 28px/g)?.length).toBe(1);
    expect(css).not.toMatch(/box-shadow/);
    expect(css).not.toMatch(/:hover/);
  });

  it("keeps phone buttons at 44px or taller", () => {
    for (const selector of [".phone-day {", ".phone-app {"]) {
      const block = css.slice(css.indexOf(selector), css.indexOf("}", css.indexOf(selector)));
      expect(block).toMatch(/min-height: (4[4-9]|[5-9]\d)px/);
    }
  });
});
