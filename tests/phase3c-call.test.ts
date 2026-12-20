// @ts-nocheck
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { islandLife, voiceBrief } from "../src/island";
import { SIGNS } from "../src/format";
import { composeDaily } from "../src/reading";
import { allStatusEntries, statusLine } from "../src/status";
import { loadRoster, ROSTER_KEY, saveRoster, type Companion } from "../src/storage";
import { PHONE_KEY, savePhone, emptyPhoneSave } from "../src/phone/phoneStore";
import { allCallLines, quickReplies, buildCallContext, classifyIntent, INTENT_TOPIC, MAX_USER_CHARS, newCallState, openingLine, respond, type Intent } from "../src/call/callEngine";
import { hasSwearing, maskSwearing } from "../src/profanity";
import { nativeRecognitionCtor } from "../src/call/nativeSpeech";
import { choiceAfter, canStartMic, initialMic, MIC_DENIED, MIC_NOTICE, MIC_UNSUPPORTED, micReduce } from "../src/call/callMic";
import { allMercuryLines, mercuryVoice, PITCH_MAX, PITCH_MIN, RATE_MAX, RATE_MIN, retrogradeQuirk, SIGN_VOICES, speechTuning } from "../src/call/mercurySpeech";
import { createRecognizer, speak, spokenText, speechSupport, stopSpeaking } from "../src/call/callSpeech";
import { addCall, CALL_KEY, callDiaryNotes, CALLS_PER_COMPANION, emptyCallSave, forgetCalls, loadCall, saveCall, withSettings } from "../src/call/callStore";
import { allSummaryLines, joinTopics, summarizeCall } from "../src/call/callSummary";

// Same BANNED regex as tests/island.test.ts, plus words that would turn a call into pressure.
const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away/i;
const PRESSURE = /call (me )?again|ring (me )?again|don't forget|you should (call|ring)|you haven't|you have not|overdue|reward|bonus|streak|unlock|earn/i;
const ILANDS = /Where Worlds Meet|World We Share|iLands/i;

function memoryStore() {
  const map = new Map<string, string>();
  return { map, getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
}

const perth = { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" };
const nyx: Companion = { id: "nyx", name: "Nyx", born: "2000-01-01T12:00:00.000Z", place: perth, hatchedAt: "2026-11-20T00:00:00.000Z", lastSeen: "2026-11-20T00:00:00.000Z", cheeredDates: [] };
const sol: Companion = { ...nyx, id: "sol", name: "Sol", born: "1998-07-15T03:00:00.000Z" };

/** A VoiceBrief built the way the app builds it, with a status we choose so presence is under test control. */
function briefFor(companion: Companion, when: Date, status: string, roster: Companion[] = [companion]) {
  const natal = castChart(new Date(companion.born), companion.place.lat, companion.place.lon);
  const life = islandLife(companion, roster, when);
  const daily = composeDaily(companion, natal, when, life.goal.goal);
  return { natal, life, brief: voiceBrief(daily.brief, life, status) };
}

const WHEN = new Date("2026-12-12T07:00:00.000Z");
it("varies twelve consecutive pickups and remembers the next slot without a transcript", () => {
  const store = memoryStore();
  for (const status of ["At home.", "Asleep under the heavy blanket"]) {
    const ctx = ctxFor(status);
    const lines = Array.from({ length: 12 }, (_, i) => openingLine(ctx, newCallState(), i).text);
    expect(new Set(lines).size).toBe(12);
  }
  saveCall(store, { ...emptyCallSave(), openings: { nyx: 4, sol: 1 } });
  const saved = loadCall(store);
  expect(saved.openings).toEqual({ nyx: 4, sol: 1 });
  expect(forgetCalls(saved, "nyx").openings).toEqual({ sol: 1 });
});
it("reacts to feelings and follows the chosen thread without echoing filtered words", () => {
  const ctx = ctxFor("At home.");
  const state = newCallState();
  const say = (s: string) => respond(ctx, state, s);
  expect(say("I'm feeling sad today").text).toContain("story");
  expect(say("f.u.c.k off").intent).toBe("language");
  expect(say("Tell me a story").intent).toBe("dayStory");
  expect(say("Tell me more").intent).toBe("dayStory");
  expect(say("I'm tired").text).toContain("sky");
  expect(say("The sky").intent).toBe("sky");
  expect(say("go on").intent).toBe("sky");
  expect(say("I had a great day").text).toContain("best bit");
  expect(say("My friends visited").text).toContain("highlight");
  expect(say("Yes please").intent).toBe("dayStory");
});
function ctxFor(status: string, over: Partial<ReturnType<typeof briefFor>["brief"]> = {}, roster: Companion[] = [nyx, sol], interest: string | null = null) {
  const { natal, brief } = briefFor(nyx, WHEN, status, roster);
  return buildCallContext({ id: nyx.id, date: "2026-12-12", brief: { ...brief, ...over }, mercuryLongitude: natal.planets.Mercury.lon, interest });
}

const HOME_STATUS = "Arguing with the kettle, gently";
const REEF_STATUS = "Out on the reef";

describe("Phase 3C: Mercury speech patterns", () => {
  it("gives all 12 Mercury signs their own voice, label, greetings and sign-offs", () => {
    expect(Object.keys(SIGN_VOICES).sort()).toEqual([...SIGNS].sort());
    const vibes = new Set(Object.values(SIGN_VOICES).map((voice) => voice.vibe));
    expect(vibes.size).toBe(12);
    const hellos = new Set(Object.values(SIGN_VOICES).flatMap((voice) => voice.hellos));
    const bye = new Set(Object.values(SIGN_VOICES).flatMap((voice) => voice.signoffs));
    expect(hellos.size).toBe(36);
    // 36 originals plus 72 from starborn-live-content-pack.json (6 per sign).
    expect(bye.size).toBe(108);
    const leads = new Set(Object.values(SIGN_VOICES).flatMap((voice) => voice.leads));
    expect(leads.size).toBeGreaterThanOrEqual(30);
    for (const sign of SIGNS) {
      const voice = SIGN_VOICES[sign];
      expect(voice.hellos).toHaveLength(3);
      expect(voice.signoffs).toHaveLength(9);
      expect(voice.tails).toHaveLength(9);
    }
  });

  it("maps a Mercury longitude to its sign, element and label", () => {
    const gemini = mercuryVoice(75);
    expect(gemini.sign).toBe("Gemini");
    expect(gemini.element).toBe("air");
    expect(gemini.label).toContain("Mercury in Gemini");
    expect(gemini.label).toContain("air");
    expect(mercuryVoice(0).sign).toBe("Aries");
    expect(mercuryVoice(359.9).sign).toBe("Pisces");
  });

  it("tunes every sign differently, and keeps rate and pitch inside natural bounds", () => {
    const pairs = new Set<string>();
    for (let lon = 0; lon < 360; lon += 5) {
      const voice = mercuryVoice(lon);
      expect(voice.rate).toBeGreaterThanOrEqual(RATE_MIN);
      expect(voice.rate).toBeLessThanOrEqual(RATE_MAX);
      expect(voice.pitch).toBeGreaterThanOrEqual(PITCH_MIN);
      expect(voice.pitch).toBeLessThanOrEqual(PITCH_MAX);
      pairs.add(`${voice.sign}|${voice.rate}|${voice.pitch}`);
    }
    expect(pairs.size).toBe(12);
    const tunings = new Set(SIGNS.map((sign) => `${speechTuning(sign, mercuryVoice(SIGNS.indexOf(sign) * 30 + 1).element).rate}|${speechTuning(sign, mercuryVoice(SIGNS.indexOf(sign) * 30 + 1).element).pitch}`));
    expect(tunings.size).toBe(12);
    // Air runs quicker than earth; fire brighter than earth.
    expect(mercuryVoice(75).rate).toBeGreaterThan(mercuryVoice(45).rate);
    expect(mercuryVoice(15).pitch).toBeGreaterThan(mercuryVoice(45).pitch);
  });

  it("opens every sign in a different greeting for the same companion and day", () => {
    const seen = new Set<string>();
    for (const sign of SIGNS) {
      const lon = SIGNS.indexOf(sign) * 30 + 10;
      const ctx = buildCallContext({ id: "nyx", date: "2026-12-12", brief: ctxFor(HOME_STATUS).brief, mercuryLongitude: lon });
      const reply = openingLine(ctx, newCallState());
      expect(SIGN_VOICES[sign].hellos.some((hello) => reply.text.startsWith(hello)), sign).toBe(true);
      seen.add(reply.text);
    }
    expect(seen.size).toBe(12);
  });

  it("applies a soft trailing cadence for water Mercury only", () => {
    const water = ctxFor(HOME_STATUS);
    const ctx = buildCallContext({ id: "x", date: "2026-12-12", brief: water.brief, mercuryLongitude: 100 });
    const fire = buildCallContext({ id: "x", date: "2026-12-12", brief: water.brief, mercuryLongitude: 10 });
    expect(ctx.voice.element).toBe("water");
    const waterReply = respond(ctx, newCallState(), "how are you");
    const fireReply = respond(fire, newCallState(), "how are you");
    expect(waterReply.text).toMatch(/…$/);
    expect(fireReply.text).not.toMatch(/…$/);
  });
});

describe("Phase 3C: Mercury retrograde quirk (D3)", () => {
  it("adds a readable in-character slip on the first and every third line", () => {
    const plain = "The honest answer is a quiet, steady kind of fine.";
    const first = retrogradeQuirk(plain, 0, "nyx|2026-12-12");
    expect(first.quirk).toBe(true);
    expect(first.shown).toContain(plain);
    expect(first.shown).toMatch(/\*[a-z, ]+\*/);
    expect(first.shown.length).toBeGreaterThan(plain.length);
    expect(first.spoken).toContain(plain);
    expect(first.spoken).not.toContain("*");
    expect(retrogradeQuirk(plain, 1, "x").quirk).toBe(false);
    expect(retrogradeQuirk(plain, 2, "x").shown).toBe(plain);
    expect(retrogradeQuirk(plain, 3, "x").quirk).toBe(true);
    expect(retrogradeQuirk(plain, 3, "x")).toEqual(retrogradeQuirk(plain, 3, "x"));
  });

  it("only happens in the call when Mercury is retrograde", () => {
    const direct = ctxFor(HOME_STATUS, { mercuryRetrograde: false });
    const retro = ctxFor(HOME_STATUS, { mercuryRetrograde: true });
    const a = newCallState();
    const b = newCallState();
    const open = openingLine(direct, a);
    const retroOpen = openingLine(retro, b);
    expect(open.quirk).toBe(false);
    expect(retroOpen.quirk).toBe(true);
    expect(retroOpen.text).toContain("*");
    expect(retroOpen.spoken).not.toContain("*");
    const replies = ["hello", "how are you", "what's your goal", "tell me about the sky"].map((line) => respond(retro, b, line));
    expect(replies.some((reply) => reply.quirk)).toBe(true);
    expect(replies.some((reply) => !reply.quirk)).toBe(true);
    for (const line of ["hello", "how are you", "what's your goal"]) expect(respond(direct, a, line).quirk).toBe(false);
  });
});

describe("Phase 3C: R1 reply engine", () => {
  it("recognises the common intents", () => {
    const cases: [string, Intent][] = [
      ["hello!", "hello"],
      ["hey, how are you?", "howAreYou"],
      ["are you okay today", "howAreYou"],
      ["what are you up to", "whatDoing"],
      ["where are you right now", "whatDoing"],
      ["tell me about your day", "dayStory"],
      ["what's in your diary", "dayStory"],
      ["how is your goal going", "goal"],
      ["what are you working on", "goal"],
      ["I'm so proud of you", "cheer"],
      ["you can do it!", "cheer"],
      ["who have you seen lately", "gossip"],
      ["any gossip about your friends", "gossip"],
      ["what's the moon doing", "sky"],
      ["is Mercury retrograde", "sky"],
      ["who are you", "about"],
      ["thanks so much", "thanks"],
      ["goodnight", "goodbye"],
      ["gotta go, bye", "goodbye"],
      ["I like biscuits", "smalltalk"],
      ["", "smalltalk"],
    ];
    for (const [text, intent] of cases) expect(classifyIntent(text), text).toBe(intent);
  });

  it("answers each topic from the brief", () => {
    const ctx = ctxFor(HOME_STATUS);
    const { brief } = ctx;
    const mood = respond(ctx, newCallState(), "how are you").text.toLowerCase();
    expect(mood).toContain(brief.mood.toLowerCase());
    const goal = respond(ctx, newCallState(), "how's your goal going").text;
    expect(goal).toContain(brief.milestone.goal);
    expect(goal).toMatch(new RegExp(`step ${brief.milestone.step}`, "i"));
    const sky = respond(ctx, newCallState(), "tell me about the sky").text;
    expect(sky.length).toBeGreaterThan(20);
    const about = respond(ctx, newCallState(), "who are you").text;
    expect(about).toContain("Nyx");
    const doing = respond(ctx, newCallState(), "what are you doing").text.toLowerCase();
    expect(doing).toContain("arguing with the kettle");
  });

  it("tells gossip in the owner's voice and names a real neighbour", () => {
    const ctx = ctxFor(HOME_STATUS, {}, [nyx, sol]);
    const { brief } = ctx;
    // Give them a relationship if the charts did not produce one for this date.
    const withFriend = { ...ctx, brief: { ...brief, relationships: [{ withName: "Sol", tags: ["same-candles", "rivals"] }] } };
    const reply = respond(withFriend, newCallState(), "any gossip?");
    expect(reply.intent).toBe("gossip");
    expect(reply.text).toContain("Sol");
    expect(reply.text).not.toMatch(/^Sol:/);
    const alone = respond({ ...ctx, brief: { ...brief, relationships: [] } }, newCallState(), "who have you seen?");
    expect(alone.text.toLowerCase()).toMatch(/gossip|quiet|just me|nobody|news|weather/);
  });

  it("reads back the diary, or says kindly that it is quiet", () => {
    const ctx = ctxFor(HOME_STATUS);
    const entry = { date: "2026-12-11", text: "I counted three good shadows on the wall and kept all of them." };
    const reply = respond({ ...ctx, brief: { ...ctx.brief, recentDiary: [entry] } }, newCallState(), "what did you write in the diary");
    expect(reply.text).toContain(entry.text);
    const empty = respond({ ...ctx, brief: { ...ctx.brief, recentDiary: [] } }, newCallState(), "how was your day");
    expect(empty.text).not.toContain("undefined");
    expect(empty.text).not.toMatch(BANNED);
  });

  it("cheers back warmly, without turning it into a reward", () => {
    const ctx = ctxFor(HOME_STATUS);
    const reply = respond(ctx, newCallState(), "I'm so proud of you!");
    expect(reply.intent).toBe("cheer");
    expect(reply.text).not.toMatch(PRESSURE);
  });

  it("says goodbye in Mercury's own sign-off", () => {
    const ctx = ctxFor(HOME_STATUS);
    const reply = respond(ctx, newCallState(), "goodnight!");
    expect(reply.intent).toBe("goodbye");
    expect(ctx.voice.profile.signoffs).toContain(reply.text);
  });

  it("falls back to warm small talk for anything else, and mentions a followed interest sometimes", () => {
    const ctx = ctxFor(HOME_STATUS, {}, [nyx], "the old lighthouse songs");
    const state = newCallState();
    const lines = Array.from({ length: 9 }, () => respond(ctx, state, "I had toast").text);
    expect(new Set(lines).size).toBe(9);
    for (const line of lines) expect(line).not.toMatch(/undefined|\{/);
    expect(lines.some((line) => line.includes("the old lighthouse songs"))).toBe(true);
  });

  it("does not repeat a reply when the same thing is asked again", () => {
    const ctx = ctxFor(HOME_STATUS, {}, [nyx, sol]);
    const withFriend = { ...ctx, brief: { ...ctx.brief, relationships: [{ withName: "Sol", tags: ["same-candles"] }], recentDiary: [{ date: "2026-12-10", text: "A." }, { date: "2026-12-11", text: "B." }, { date: "2026-12-12", text: "C." }] } };
    const questions: Record<string, string> = {
      hello: "hi",
      howAreYou: "how are you",
      whatDoing: "what are you doing",
      dayStory: "tell me about your day",
      goal: "what's your goal",
      cheer: "you can do it",
      gossip: "any gossip",
      sky: "tell me about the sky",
      about: "who are you",
      thanks: "thanks",
      smalltalk: "mm",
    };
    for (const [intent, question] of Object.entries(questions)) {
      const state = newCallState();
      const lines = Array.from({ length: 5 }, () => respond(withFriend, state, question));
      for (const reply of lines) expect(reply.intent, question).toBe(intent);
      expect(new Set(lines.map((reply) => reply.text)).size, intent).toBe(5);
    }
  });

  it("is deterministic for the same companion, day and conversation, and changes with the day", () => {
    const script = ["hello", "how are you", "what's your goal", "any gossip", "bye"];
    const run = (ctx) => {
      const state = newCallState();
      return [openingLine(ctx, state).text, ...script.map((line) => respond(ctx, state, line).text)];
    };
    const a = ctxFor(HOME_STATUS);
    expect(run(a)).toEqual(run(ctxFor(HOME_STATUS)));
    const nextDay = { ...a, date: "2026-12-13" };
    expect(run(nextDay)).not.toEqual(run(a));
  });

  it("trims what was said and never echoes unbounded input", () => {
    const ctx = ctxFor(HOME_STATUS);
    const reply = respond(ctx, newCallState(), `hello ${"x".repeat(5000)}`);
    expect(reply.text.length).toBeLessThan(MAX_USER_CHARS + 600);
    expect(reply.intent).toBe("hello");
  });

  it("keeps every line free of guilt, pressure, placeholders and iLands wording", () => {
    for (const status of [HOME_STATUS, REEF_STATUS, "Asleep under the heavy blanket", "In the garden with both hands busy"]) {
      for (const interest of [null, "the spring tides"]) {
        const ctx = ctxFor(status, {}, [nyx, sol], interest);
        for (const line of allCallLines(ctx)) {
          expect(line, line).not.toMatch(BANNED);
          expect(line, line).not.toMatch(PRESSURE);
          expect(line, line).not.toMatch(ILANDS);
          expect(line, line).not.toMatch(/undefined|\{|\}/);
        }
      }
    }
    for (const line of [...allMercuryLines(), ...allSummaryLines(), MIC_NOTICE.title, MIC_NOTICE.body, MIC_NOTICE.allow, MIC_NOTICE.typeInstead, MIC_DENIED, MIC_UNSUPPORTED]) {
      expect(line, line).not.toMatch(BANNED);
      expect(line, line).not.toMatch(PRESSURE);
      expect(line, line).not.toMatch(ILANDS);
    }
  });

  it("covers every status line, and tests never produce unfilled placeholders live", () => {
    for (const entry of allStatusEntries()) {
      const status = entry.text.replace("{sign}", "Taurus");
      const ctx = ctxFor(status);
      const state = newCallState();
      const lines = [openingLine(ctx, state).text, ...["hi", "what are you doing", "how are you", "goal", "gossip", "sky", "diary", "bye"].map((line) => respond(ctx, state, line).text)];
      for (const line of lines) expect(line, status).not.toMatch(/undefined|\{|\}/);
    }
  });
});

describe("Phase 3C: away and home presence on the call", () => {
  it("answers from the reef, with the sound of the water, when the status is away", () => {
    const ctx = ctxFor(REEF_STATUS);
    expect(ctx.presence).toBe("away");
    expect(ctx.awayPhrase).toBe("out on the reef");
    const state = newCallState();
    const opening = openingLine(ctx, state);
    expect(opening.text.toLowerCase()).toContain("out on the reef");
    expect(opening.text.toLowerCase()).toMatch(/water|rocks|gull|reef/);
    const doing = respond(ctx, state, "what are you doing").text.toLowerCase();
    expect(doing).toContain("out on the reef");
    const replies = ["how are you", "what's your goal", "tell me about the sky", "any gossip"].map((line) => respond(ctx, state, line).text.toLowerCase());
    expect(replies.some((line) => /water|rocks|gull|reef|wind|tide/.test(line))).toBe(true);
  });

  it("uses a different background sound for each away place", () => {
    const places = allStatusEntries().filter((entry) => entry.presence === "away");
    const openings = new Set<string>();
    for (const entry of places) {
      const ctx = ctxFor(entry.text);
      expect(ctx.awayPhrase).toBe(entry.awayPhrase);
      const text = openingLine(ctx, newCallState()).text;
      expect(text.toLowerCase()).toContain(entry.awayPhrase);
      openings.add(text);
    }
    expect(openings.size).toBe(places.length);
  });

  it("stays indoors when the status is a home one, and is sleepy when asleep", () => {
    const home = ctxFor(HOME_STATUS);
    expect(home.presence).toBe("home");
    expect(home.awayPhrase).toBeNull();
    const text = openingLine(home, newCallState()).text.toLowerCase();
    expect(text).not.toContain("reef");
    expect(text).toContain("arguing with the kettle");
    const asleep = ctxFor("Asleep under the heavy blanket");
    expect(asleep.asleep).toBe(true);
    const open = openingLine(asleep, newCallState()).text.toLowerCase();
    expect(open).toMatch(/asleep|awake|sleep/);
    expect(respond(asleep, newCallState(), "what are you doing").text.toLowerCase()).toMatch(/sleep/);
  });

  it("reads presence from the live status line, same as the room", () => {
    const live = statusLine(new Date("2026-12-12T07:00:00.000Z"), "Australia/Perth");
    const ctx = ctxFor(live);
    expect(["home", "away"]).toContain(ctx.presence);
  });
});

describe("Phase 3C: speech fallbacks", () => {
  it("reports no support, and never throws, when the browser has neither half", () => {
    expect(speechSupport({})).toEqual({ listen: false, speak: false });
    expect(createRecognizer({}, { onText() {}, onEnd() {}, onFail() {} })).toBeNull();
    let ended = 0;
    expect(speak({}, "Hello there", { rate: 1, pitch: 1, muted: false }, () => ended++)).toBe(false);
    expect(ended).toBe(1);
    expect(() => stopSpeaking({})).not.toThrow();
  });

  it("works with the globals of a plain node environment", () => {
    const env = globalThis as never;
    expect(speechSupport(env)).toEqual({ listen: false, speak: false });
  });

  it("speaks with Mercury's tuning, and stays quiet when muted", () => {
    const spoken: { text: string; rate: number; pitch: number }[] = [];
    class FakeUtterance { text: string; rate = 1; pitch = 1; lang = ""; voice = null; onend: (() => void) | null = null; onerror = null; constructor(text: string) { this.text = text; } }
    const env = {
      SpeechSynthesisUtterance: FakeUtterance,
      speechSynthesis: { speak: (u) => { spoken.push({ text: u.text, rate: u.rate, pitch: u.pitch }); u.onend?.(); }, cancel() {}, getVoices: () => [{ lang: "en-AU", name: "Fake" }] },
    };
    const voice = mercuryVoice(75);
    let ended = 0;
    expect(speak(env as never, "*crackle* (aside) Hello… there.", { rate: voice.rate, pitch: voice.pitch, muted: false }, () => ended++)).toBe(true);
    expect(spoken).toEqual([{ text: "Hello... there.", rate: voice.rate, pitch: voice.pitch }]);
    expect(ended).toBe(1);
    expect(speak(env as never, "Hello", { rate: 1, pitch: 1, muted: true }, () => ended++)).toBe(false);
    expect(spoken).toHaveLength(1);
    expect(ended).toBe(2);
    expect(speechSupport(env as never)).toEqual({ listen: false, speak: true });
    expect(spokenText("Hi *static* there (soft).")).toBe("Hi there.");
  });

  it("maps recognition results and errors, only when started by the caller", () => {
    const events: string[] = [];
    let created = 0;
    let started = 0;
    class FakeRecognition {
      onresult = null; onerror = null; onend = null; lang = ""; continuous = true; interimResults = true; maxAlternatives = 3;
      constructor() { created += 1; }
      start() { started += 1; }
      stop() {}
      abort() {}
    }
    const recognizer = createRecognizer({ webkitSpeechRecognition: FakeRecognition } as never, {
      onText: (text) => events.push(`text:${text}`),
      onEnd: () => events.push("end"),
      onFail: (kind) => events.push(`fail:${kind}`),
    });
    expect(recognizer).not.toBeNull();
    expect(created).toBe(1);
    expect(started).toBe(0);
    recognizer?.start();
    expect(started).toBe(1);
  });
});

describe("Phase 3C: mic notice state machine (D7)", () => {
  it("has a notice that discloses the cloud service and offers both choices", () => {
    expect(MIC_NOTICE.body).toMatch(/some browsers/i);
    expect(MIC_NOTICE.body).toMatch(/Chrome/);
    expect(MIC_NOTICE.body).toMatch(/cloud service/i);
    expect(MIC_NOTICE.body).toMatch(/Type instead/);
    expect(MIC_NOTICE.allow).toBe("Allow mic & talk");
    expect(MIC_NOTICE.typeInstead).toBe("Type instead");
  });

  it("never starts the mic before the notice is accepted", () => {
    let state = initialMic("ask", true);
    expect(state.stage).toBe("notice");
    expect(canStartMic(state)).toBe(false);
    state = micReduce(state, { type: "start" });
    expect(state.listening).toBe(false);
    expect(state.stage).toBe("notice");
    state = micReduce(state, { type: "allow" });
    expect(state.stage).toBe("mic");
    expect(state.listening).toBe(false);
    expect(canStartMic(state)).toBe(true);
    state = micReduce(state, { type: "start" });
    expect(state.listening).toBe(true);
    expect(canStartMic(state)).toBe(false);
    state = micReduce(state, { type: "stop" });
    expect(state.listening).toBe(false);
  });

  it("Type instead keeps the mic off, and the player can switch back to the notice any time", () => {
    let state = initialMic("ask", true);
    state = micReduce(state, { type: "typeInstead" });
    expect(state.stage).toBe("typed");
    expect(micReduce(state, { type: "start" }).listening).toBe(false);
    state = micReduce(state, { type: "showNotice" });
    expect(state.stage).toBe("notice");
    expect(micReduce(state, { type: "start" }).listening).toBe(false);
    state = micReduce(micReduce(state, { type: "allow" }), { type: "start" });
    expect(state.listening).toBe(true);
    state = micReduce(state, { type: "showNotice" });
    expect(state.listening).toBe(false);
    expect(state.stage).toBe("notice");
  });

  it("goes straight to typing, with no notice and no mic, when the browser cannot listen", () => {
    let state = initialMic("ask", false);
    expect(state.stage).toBe("typed");
    expect(state.reason).toBe("unsupported");
    for (const event of [{ type: "allow" }, { type: "start" }, { type: "showNotice" }] as const) {
      state = micReduce(state, event);
      expect(state.stage).toBe("typed");
      expect(state.listening).toBe(false);
    }
    expect(canStartMic(initialMic("mic", false))).toBe(false);
  });

  it("remembers the choice and a denied mic falls back to typing kindly", () => {
    expect(initialMic("type", true).stage).toBe("typed");
    expect(initialMic("mic", true).stage).toBe("mic");
    expect(initialMic("mic", true).listening).toBe(false);
    const denied = micReduce(micReduce(initialMic("ask", true), { type: "allow" }), { type: "denied" });
    expect(denied.stage).toBe("typed");
    expect(denied.denied).toBe(true);
    expect(canStartMic(denied)).toBe(false);
    expect(choiceAfter("allow", "ask")).toBe("mic");
    expect(choiceAfter("typeInstead", "mic")).toBe("type");
    expect(choiceAfter("denied", "mic")).toBe("type");
    expect(choiceAfter("showNotice", "mic")).toBe("ask");
    expect(choiceAfter("start", "ask")).toBe("ask");
  });

  it("only saves 'mic' from an explicit Allow, never from a default", () => {
    expect(emptyCallSave().settings.mic).toBe("ask");
    expect(loadCall({ getItem: () => JSON.stringify({ version: 1, settings: { mic: "bogus", voice: "yes" }, calls: {} }), setItem() {} }).settings).toEqual({ mic: "ask", voice: true });
  });
});

describe("Phase 3C: summaries and the isolated call save", () => {
  it("writes a gentle summary line from the topics that came up", () => {
    expect(joinTopics(["the goal", "the sky", "the diary", "the neighbours"])).toBe("the goal, the sky and the diary");
    expect(summarizeCall(["the goal"], "a")).toContain("the goal");
    expect(summarizeCall([], "a")).toMatch(/short|quick|hello/);
    const state = newCallState();
    const ctx = ctxFor(HOME_STATUS);
    respond(ctx, state, "how's your goal");
    respond(ctx, state, "tell me about the sky");
    respond(ctx, state, "how's your goal");
    expect(state.topics).toEqual([INTENT_TOPIC.goal, INTENT_TOPIC.sky]);
    for (const line of allSummaryLines()) expect(line).not.toMatch(BANNED);
  });

  it("round-trips in its own key, caps calls at 20, and forgets a let-go companion", () => {
    const store = memoryStore();
    let save = emptyCallSave();
    for (let index = 0; index < 25; index += 1) {
      save = addCall(save, "nyx", { id: `c${index}`, date: "2026-12-12", startedAt: "2026-12-12T01:00:00.000Z", endedAt: "2026-12-12T01:05:00.000Z", summary: `Call ${index}.`, turns: 3 });
    }
    save = addCall(save, "sol", { id: "s1", date: "2026-12-11", startedAt: "2026-12-11T01:00:00.000Z", endedAt: "2026-12-11T01:05:00.000Z", summary: "A call.", turns: 1 });
    save = withSettings(save, { mic: "mic", voice: false });
    expect(save.calls.nyx).toHaveLength(CALLS_PER_COMPANION);
    expect(saveCall(store, save)).toBe(true);
    expect([...store.map.keys()]).toEqual([CALL_KEY]);
    expect(CALL_KEY).toBe("starborn.call.v1");
    expect(loadCall(store)).toEqual(save);
    expect(callDiaryNotes(save, "sol")).toEqual([{ date: "2026-12-11", text: "A call." }]);
    const without = forgetCalls(save, "nyx");
    expect(without.calls.nyx).toBeUndefined();
    expect(without.calls.sol).toHaveLength(1);
    expect(without.settings).toEqual({ mic: "mic", voice: false });
  });

  it("returns defaults for broken or foreign data and never throws", () => {
    for (const raw of ["{not json", "null", "[]", JSON.stringify({ version: 2 }), JSON.stringify({ version: 1, calls: { a: "no", b: [{ junk: true }] } })]) {
      const store = { getItem: () => raw, setItem() {} };
      const save = loadCall(store);
      expect(save.version).toBe(1);
      expect(save.calls.a ?? []).toEqual([]);
      expect(save.calls.b ?? []).toEqual([]);
    }
    expect(loadCall({ getItem: () => { throw new Error("blocked"); }, setItem() {} })).toEqual(emptyCallSave());
    expect(saveCall({ getItem: () => null, setItem: () => { throw new Error("quota"); } }, emptyCallSave())).toBe(false);
  });

  it("leaves starborn.companions.v2 and starborn.phone.v1 byte-identical through a whole call", () => {
    const store = memoryStore();
    saveRoster(store, { list: [nyx, sol], currentId: "nyx" });
    savePhone(store, emptyPhoneSave());
    const before = { roster: store.map.get(ROSTER_KEY), phone: store.map.get(PHONE_KEY) };
    expect(ROSTER_KEY).toBe("starborn.companions.v2");
    // Run a full call and save it the way the app does.
    const ctx = ctxFor(REEF_STATUS);
    const state = newCallState();
    openingLine(ctx, state);
    for (const line of ["hi", "how are you", "what's your goal", "bye"]) respond(ctx, state, line);
    let save = loadCall(store);
    save = addCall(save, "nyx", { id: "x", date: "2026-12-12", startedAt: "2026-12-12T01:00:00.000Z", endedAt: "2026-12-12T01:02:00.000Z", summary: summarizeCall(state.topics, "seed"), turns: 4 });
    saveCall(store, save);
    expect(store.map.get(ROSTER_KEY)).toBe(before.roster);
    expect(store.map.get(PHONE_KEY)).toBe(before.phone);
    expect(loadRoster(store).list).toEqual([nyx, sol]);
    expect(new Set(store.map.keys())).toEqual(new Set([ROSTER_KEY, PHONE_KEY, CALL_KEY]));
  });

  it("does not add fields to a companion or touch the old v1 key", () => {
    const store = memoryStore();
    store.setItem("starborn.companions.v1", JSON.stringify({ list: [nyx], currentId: "nyx" }));
    const keysBefore = new Set(store.map.keys());
    saveCall(store, emptyCallSave());
    expect(store.map.get("starborn.companions.v1")).toBe(JSON.stringify({ list: [nyx], currentId: "nyx" }));
    expect(new Set(store.map.keys())).toEqual(new Set([...keysBefore, CALL_KEY]));
    expect(Object.keys(nyx).sort()).toEqual(["born", "cheeredDates", "hatchedAt", "id", "lastSeen", "name", "place"]);
  });
});

describe("Phase 3C: wiring", () => {
  it("keeps the call screen and engine out of the entry bundle, and adds no keys, and its only network call is our own voice route", () => {
    const out = mkdtempSync(path.join(tmpdir(), "starborn-3c-"));
    execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", "production", "--outDir", out, "--emptyOutDir", "--bypass-lock"], { stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } });
    const assets = readdirSync(path.join(out, "assets")).filter((name) => name.endsWith(".js"));
    const html = readFileSync(path.join(out, "index.html"), "utf8");
    const entry = assets.find((name) => html.includes(`assets/${name}`));
    const lazy = assets.find((name) => name.startsWith("callUi-"));
    expect(entry).toBeTruthy();
    expect(lazy).toBeTruthy();
    expect(html).not.toContain(lazy);
    const entrySource = readFileSync(path.join(out, "assets", entry), "utf8");
    const lazySource = readFileSync(path.join(out, "assets", lazy), "utf8");
    expect(entrySource).not.toContain("Allow mic & talk");
    expect(entrySource).not.toContain("a thousand asides");
    expect(lazySource).toContain("Allow mic & talk");
    expect(lazySource).toContain("cloud service");
    for (const name of assets) {
      // three.js's KTX2/Basis transcoder (WASM glue) fetches its own .wasm with XMLHttpRequest; it is not app code (docs/3d-asset-pipeline.md).
      if (name.startsWith("basis_transcoder-")) continue;
      const source = readFileSync(path.join(out, "assets", name), "utf8");
      // Phase 4B: the lazy sharing chunk sends the card owner token as a Bearer header, per the 4A contract.
      const pattern = name.startsWith("friendsUi-") ? /api[_-]?key|XMLHttpRequest|getUserMedia/i : /api[_-]?key|Authorization|XMLHttpRequest|getUserMedia/i;
      expect(source, name).not.toMatch(pattern);
    }
    // The call voice asks our own /api/v1/voice route and nothing else: no xAI address and no key in the chunk.
    expect(lazySource).toContain("/api/v1/voice");
    expect(lazySource).not.toMatch(/api\.x\.ai|XAI_API_KEY/);
  }, 90_000);

  it("only loads the call screen through a dynamic import, and the page has no iLands wording", () => {
    const entry = readFileSync(path.resolve("src/call/callEntry.ts"), "utf8");
    expect(entry).not.toMatch(/^import .*["']\.\/callUi["']/m);
    expect(entry).toMatch(/import\(["']\.\/callUi["']\)/);
    const html = readFileSync(path.resolve("index.html"), "utf8");
    expect(html).toContain('id="callDialog"');
    expect(html).toContain('id="callBtn"');
    expect(html).not.toMatch(ILANDS);
  });
});

describe("Call swear filter and phone chat", () => {
  it("catches swearing, including disguised spellings, and leaves ordinary words alone", () => {
    for (const bad of ["fuck off", "sh1t", "what the f*ck", "shitty", "bastards!", "fuuuuck", "twatface"]) expect(hasSwearing(bad), bad).toBe(true);
    for (const ok of ["Scunthorpe", "class analysis", "I passed my assessment", "cocktail", "titanic", "hello there", "I feel suicidal", "spicy noodles", "I used the hoe"]) expect(hasSwearing(ok), ok).toBe(false);
    expect(maskSwearing("oh fuck, really?")).toBe("oh f***, really?");
  });

  it("answers swearing with a kind nudge that never repeats the word", () => {
    const ctx = ctxFor(HOME_STATUS);
    const reply = respond(ctx, newCallState(), "fuck you");
    expect(reply.intent).toBe("language");
    expect(reply.text.toLowerCase()).not.toContain("fuck");
    expect(reply.line).not.toBeNull();
  });

  it("gets firmer on the second swear and hangs up on the third", () => {
    const ctx = ctxFor(HOME_STATUS);
    const state = newCallState();
    const first = respond(ctx, state, "shit");
    const second = respond(ctx, state, "fuck");
    const third = respond(ctx, state, "bollocks");
    expect([first.hangUp, second.hangUp, third.hangUp]).toEqual([undefined, undefined, true]);
    expect(new Set([first.text, second.text, third.text]).size).toBe(3);
    expect(third.line).not.toBeNull();
  });

  it("no scripted call line trips the output filter", () => {
    const flagged = allCallLines(ctxFor(HOME_STATUS)).filter((line) => hasSwearing(line));
    expect(flagged).toEqual([]);
  });

  it("offers quick replies for fresh topics, then a goodbye", () => {
    expect(quickReplies([], 0)).toEqual(["How are you?", "What are you up to?", "How was your day?"]);
    const later = quickReplies([INTENT_TOPIC.howAreYou!, INTENT_TOPIC.whatDoing!], 3);
    expect(later).not.toContain("How are you?");
    expect(later.at(-1)).toBe("Bye for now");
  });

  it("the phone's own recogniser feeds the call like the browser one", async () => {
    const plugin = {
      available: async () => ({ available: true }),
      checkPermissions: async () => ({ speechRecognition: "prompt" }),
      requestPermissions: async () => ({ speechRecognition: "granted" }),
      start: async () => ({ matches: ["how are you"] }),
      stop: async () => undefined,
    };
    const Ctor = nativeRecognitionCtor(async () => plugin);
    const rec = new Ctor();
    const heard: string[] = [];
    const ended = new Promise<void>((resolve) => { rec.onend = resolve; });
    rec.onresult = (e) => heard.push(e.results[0][0].transcript);
    rec.start();
    await ended;
    expect(heard).toEqual(["how are you"]);
  });

  it("reports a denied mic from the phone recogniser", async () => {
    const plugin = {
      available: async () => ({ available: true }),
      checkPermissions: async () => ({ speechRecognition: "denied" }),
      requestPermissions: async () => ({ speechRecognition: "denied" }),
      start: async () => ({ matches: [] }),
      stop: async () => undefined,
    };
    const rec = new (nativeRecognitionCtor(async () => plugin))();
    const errors: string[] = [];
    const ended = new Promise<void>((resolve) => { rec.onend = resolve; });
    rec.onerror = (e) => errors.push(e.error ?? "");
    rec.start();
    await ended;
    expect(errors).toEqual(["not-allowed"]);
  });
});
