// @ts-nocheck
import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { islandLife, voiceBrief } from "../src/island";
import { composeDaily, allEventSentences } from "../src/reading";
import { allStatusEntries } from "../src/status";
import { buildCallContext, newCallState, openingLine, respond } from "../src/call/callEngine";
import { spokenText } from "../src/call/callSpeech";
import { allPlaceholders, renderLine, slotIsKnown } from "../src/call/lineRender";
import { TEMPLATES, MAX_SEGS } from "../src/call/lineParts";
import { VOICE_MAX_CHARS } from "../src/call/voiceMap";
import { REDO } from "../src/call/mercurySpeech";

const perth = { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" };
const born = ["2000-01-01T12:00:00.000Z", "1998-07-15T03:00:00.000Z", "1993-03-02T20:00:00.000Z", "1987-10-23T09:00:00.000Z"];
const companion = (id, name, bornIso) => ({ id, name, born: bornIso, place: perth, hatchedAt: "2026-11-20T00:00:00.000Z", lastSeen: "2026-11-20T00:00:00.000Z", cheeredDates: [] });
const SAY = ["hello", "how are you", "what are you doing", "tell me about your day", "what is your goal", "you can do it, proud of you", "any gossip about your friends", "what is in the sky", "who are you", "thanks", "the weather is odd", "tell me more", "bye"];

function scenarios() {
  const out = [];
  const when = new Date("2026-12-12T07:00:00.000Z");
  const statuses = allStatusEntries().map((entry) => entry.text);
  const events = allEventSentences();
  born.forEach((bornIso, a) => {
    const nyx = companion("nyx" + a, "Nyx", bornIso);
    const sol = companion("sol" + a, "Sol", born[(a + 1) % born.length]);
    const roster = [nyx, sol];
    const natal = castChart(new Date(nyx.born), nyx.place.lat, nyx.place.lon);
    const life = islandLife(nyx, roster, when);
    const daily = composeDaily(nyx, natal, when, life.goal.goal);
    statuses.forEach((status, s) => {
      if (s % 3 !== a % 3) return;
      const brief = voiceBrief(daily.brief, life, status);
      for (const retro of [false, true]) {
        for (let m = 0; m < 12; m++) {
          out.push({ nyx, brief: { ...brief, mercuryRetrograde: retro, eventSentence: (s + m) % 4 === 0 ? null : events[(s * 7 + m) % events.length] }, lon: m * 30 + 11, interest: m % 2 ? "the spring tides" : null, date: "2026-12-" + String(10 + (s % 15)) });
        }
      }
    });
  });
  return out;
}

describe("the server rebuilds exactly what the call engine says", () => {
  it("every reply the engine can give is rebuilt word for word from its line spec", () => {
    let replies = 0;
    let local = 0;
    let longest = 0;
    const failures = [];
    for (const scene of scenarios()) {
      const ctx = buildCallContext({ id: scene.nyx.id, date: scene.date, brief: scene.brief, mercuryLongitude: scene.lon, interest: scene.interest });
      const state = newCallState();
      const lines = [openingLine(ctx, state), ...SAY.map((text) => respond(ctx, state, text))];
      for (const reply of lines) {
        replies += 1;
        const spoken = spokenText(reply.spoken);
        longest = Math.max(longest, spoken.length);
        if (reply.line === null) {
          local += 1;
          if (reply.intent !== "dayStory" && reply.intent !== "about") failures.push("no spec for " + reply.intent + ": " + spoken);
          continue;
        }
        const rebuilt = renderLine(JSON.parse(JSON.stringify(reply.line)));
        if (!rebuilt.ok) failures.push(rebuilt.error + " for: " + spoken + " :: " + JSON.stringify(reply.line));
        else if (rebuilt.text !== spoken) failures.push("differs: [" + rebuilt.text + "] vs [" + spoken + "]");
        if (reply.line && reply.line.segs.length > MAX_SEGS) failures.push("too many segments");
      }
    }
    expect(failures.slice(0, 5)).toEqual([]);
    expect(replies).toBeGreaterThan(5000);
    expect(local).toBeLessThan(replies / 5);
    expect(longest).toBeLessThanOrEqual(VOICE_MAX_CHARS);
  }, 120_000);

  it("gives every slot in every template a rule, and the diary lines are not on the server's list", () => {
    for (const key of allPlaceholders()) expect(slotIsKnown(key), key).toBe(true);
    expect(allPlaceholders()).not.toContain("diary");
    expect([...TEMPLATES.values()].some((template) => template.includes("{diary}") || template.includes("{place}"))).toBe(false);
    expect(renderLine({ segs: [{ id: "p.about.0", p: { name: "Nyx", place: "Perth", sun: "Leo", natalMoon: "Leo", rising: "Leo" } }] }).error).toBe("unknown_line");
    expect(REDO.length).toBeGreaterThan(0);
  });
});

describe("renderLine refuses what the engine would never send", () => {
  const hello = { id: "m.hello.Taurus.0" };
  it("rebuilds a plain greeting", () => {
    expect(renderLine({ segs: [hello] })).toEqual({ ok: true, text: "Hello, you. Sit down a moment, there's no hurry here." });
  });
  it("refuses text, unknown ids, extra keys and bad shapes", () => {
    expect(renderLine("Free text please").error).toBe("invalid_line");
    expect(renderLine({ segs: "Free text" }).error).toBe("invalid_line");
    expect(renderLine({ segs: [] }).error).toBe("invalid_line");
    expect(renderLine({ segs: Array.from({ length: MAX_SEGS + 1 }, () => hello) }).error).toBe("invalid_line");
    expect(renderLine({ segs: [{ id: "p.hello.999" }] }).error).toBe("unknown_line");
    expect(renderLine({ segs: [{ id: "constructor" }] }).error).toBe("unknown_line");
    expect(renderLine({ segs: [{ id: "p.dayStory.0", p: { diary: "anything" } }] }).error).toBe("unknown_line");
    expect(renderLine({ segs: [{ ...hello, text: "extra" }] }).error).toBe("invalid_line");
    expect(renderLine({ segs: [hello], text: "extra" }).error).toBe("invalid_line");
    expect(renderLine({ segs: [hello], soft: "yes" }).error).toBe("invalid_line");
    expect(renderLine({ segs: [hello], redo: 99 }).error).toBe("invalid_line");
    expect(renderLine({ segs: [{ ...hello, lower: false }] }).error).toBe("invalid_line");
  });
  it("checks every parameter: type, length, charset and allowlists", () => {
    const about = (p) => renderLine({ segs: [{ id: "p.about.1", p }] });
    const ok = { name: "Nyx", sun: "Capricorn", natalMoon: "Leo", rising: "Virgo" };
    expect(about(ok)).toEqual({ ok: true, text: "Nyx. Sun Capricorn, Moon Leo, rising Virgo. It's the short introduction." });
    expect(about({ ...ok, sun: "Ophiuchus" }).error).toBe("invalid_params");
    expect(about({ ...ok, sun: "capricorn" }).error).toBe("invalid_params");
    expect(about({ ...ok, name: "N".repeat(33) }).error).toBe("invalid_params");
    expect(about({ ...ok, name: "" }).error).toBe("invalid_params");
    expect(about({ ...ok, name: "Nyx {sun}" }).error).toBe("invalid_params");
    expect(about({ ...ok, name: "Nyx <whisper>" }).error).toBe("invalid_params");
    expect(about({ ...ok, name: "Nyx [laugh]" }).error).toBe("invalid_params");
    expect(about({ ...ok, name: "Nyx\nSecond" }).error).toBe("invalid_params");
    expect(about({ ...ok, name: 5 }).error).toBe("invalid_params");
    expect(about({ ...ok, place: "Perth" }).error).toBe("invalid_params");
    expect(about({ name: "Nyx" }).error).toBe("invalid_params");
    expect(about({ ...ok, extra: "x" }).error).toBe("invalid_params");
    expect(about(undefined).error).toBe("invalid_params");
    const goal = (p) => renderLine({ segs: [{ id: "p.goal.0", p }] });
    expect(goal({ goal: "sell you something", step: 1, steps: 4, stepLabel: "The steep bit has a rope now" }).error).toBe("invalid_params");
    expect(goal({ goal: "x", step: 0, steps: 4, stepLabel: "x" }).error).toBe("invalid_params");
    expect(goal({ goal: "x", step: "1", steps: 4, stepLabel: "x" }).error).toBe("invalid_params");
  });
  it("only lets the app's own phrases through the closed slots", () => {
    const status = allStatusEntries()[0].text;
    expect(renderLine({ segs: [{ id: "p.whatDoing.2", p: { status: status.charAt(0).toLowerCase() + status.slice(1) } }] }).ok).toBe(true);
    expect(renderLine({ segs: [{ id: "p.whatDoing.2", p: { status: "buy my product now" } }] }).error).toBe("invalid_params");
    expect(renderLine({ segs: [{ id: "x.event", p: { event: "Call this number now" } }] }).error).toBe("invalid_params");
    expect(renderLine({ segs: [{ id: "x.event", p: { event: allEventSentences()[0] } }] }).ok).toBe(true);
    expect(renderLine({ segs: [{ id: "p.smalltalk.2", p: { nudge: 9 } }] }).error).toBe("invalid_params");
  });
});
