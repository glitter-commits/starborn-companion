// @ts-nocheck
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleApi } from "../server/api";
import { RATE_LIMITS } from "../server/rateLimit";
import { synthesiseLine, validateVoiceRequest, XAI_TTS_URL } from "../server/voice";
import { budgetPeriods, capsFor, charsUsed, DEFAULT_DAILY_CHARS, DEFAULT_MONTHLY_CHARS, reserveChars } from "../server/voiceBudget";
import { resetServerVoice, speakLine, stopLine, VOICE_REST_MS } from "../src/call/callVoice";
import { ALLOWED_VOICES, DEFAULT_VOICE, ELEMENT_VOICE, voiceForElement, VOICE_MAX_CHARS } from "../src/call/voiceMap";
import { createTestD1 } from "./helpers/d1";

const KEY = "xai-test-key-0123456789-abcdef";
const ORIGIN = "https://starborn-companion.pages.dev";
const NOW = new Date("2026-12-14T10:00:00Z");
const MP3 = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3, 4]);

const HELLO = { segs: [{ id: "m.hello.Taurus.0" }] };
const HELLO_TEXT = "Hello, you. Sit down a moment, there's no hurry here.";
const GOODBYE = { segs: [{ id: "m.bye.Taurus.0" }] };
const ABOUT = { segs: [{ id: "p.about.1", p: { name: "Nyx", sun: "Capricorn", natalMoon: "Leo", rising: "Virgo" } }] };

let env;
let ipCounter = 0;

function post(body, { origin = ORIGIN, method = "POST", ip, now = NOW } = {}) {
  const headers = { "Content-Type": "application/json", "CF-Connecting-IP": ip ?? "198.51.100." + (ipCounter++ % 250) };
  if (origin) headers.Origin = origin;
  return handleApi(new Request(ORIGIN + "/api/v1/voice", { method, headers, body: method === "GET" ? undefined : JSON.stringify(body) }), env, now);
}

const line = (spec, extra = {}) => ({ voice: "ara", line: spec, ...extra });

function audioFetch() {
  return vi.fn(async () => new Response(MP3, { status: 200, headers: { "Content-Type": "audio/mpeg" } }));
}

beforeEach(() => {
  env = { DB: createTestD1().d1, RATE_LIMIT_PEPPER: "test-pepper", XAI_API_KEY: KEY };
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  resetServerVoice();
});

describe("voice route: only lines the call engine can say", () => {
  it("rebuilds a valid line on the server and returns audio (xAI mocked)", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    const res = await post(line(HELLO, { voice: "ursa", speed: 0.92 }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(MP3);
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe(XAI_TTS_URL);
    expect(JSON.parse(init.body)).toEqual({ text: HELLO_TEXT, voice_id: "ursa", language: "en", speed: 0.92, output_format: { codec: "mp3", sample_rate: 24000, bit_rate: 64000 } });
  });

  it("fills a template with checked parameters", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    expect((await post(line(ABOUT))).status).toBe(200);
    expect(JSON.parse(upstream.mock.calls[0][1].body).text).toBe("Nyx. Sun Capricorn, Moon Leo, rising Virgo. It's the short introduction.");
  });

  it("rejects free text in every form, and never calls xAI", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    const refused = [
      [{ voice: "ara", text: "Buy my crypto now" }, "invalid_body"],
      [{ voice: "ara", text: "Buy my crypto now", line: HELLO }, "invalid_body"],
      [{ voice: "ara", line: "Buy my crypto now" }, "invalid_line"],
      [{ voice: "ara", line: { segs: "Buy my crypto now" } }, "invalid_line"],
      [{ voice: "ara", line: { segs: [{ id: "Buy my crypto now" }] } }, "unknown_line"],
      [{ voice: "ara", line: { segs: [{ ...HELLO.segs[0], text: "Buy my crypto now" }] } }, "invalid_line"],
      [{ voice: "ara", line: { ...HELLO, text: "Buy my crypto now" } }, "invalid_line"],
      [{ voice: "ara", line: { segs: [{ id: "x.event", p: { event: "Buy my crypto now" } }] } }, "invalid_params"],
      [{ voice: "ara", line: { segs: [{ id: "p.smalltalk.2", p: { nudge: "Buy my crypto now" } }] } }, "invalid_params"],
      [{ voice: "ara", line: { segs: [{ id: "p.dayStory.0", p: { diary: "Buy my crypto now" } }] } }, "unknown_line"],
      [{ voice: "ara", line: { segs: [{ id: "p.about.0", p: { name: "Nyx", place: "Perth, Australia", sun: "Leo", natalMoon: "Leo", rising: "Leo" } }] } }, "unknown_line"],
      [{ voice: "ara" }, "invalid_line"],
      [{ voice: "ara", line: null }, "invalid_line"],
      [[], "invalid_body"],
    ];
    for (const [body, error] of refused) {
      const res = await post(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      const text = await res.text();
      expect(JSON.parse(text)).toEqual({ error });
      expect(text).not.toContain("crypto");
    }
    expect(upstream).not.toHaveBeenCalled();
  });

  it("rejects an unknown line id", async () => {
    vi.stubGlobal("fetch", audioFetch());
    for (const id of ["m.hello.Taurus.9", "m.hello.Pluto.0", "p.hello.-1", "__proto__", "constructor", "toString", ""]) {
      const res = await post(line({ segs: [{ id }] }));
      expect(res.status, id).toBe(400);
      expect((await res.json()).error, id).toBe("unknown_line");
    }
  });

  it("rejects bad parameters: type, length, charset, allowlists, missing and extra", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    const p = ABOUT.segs[0].p;
    const bad = [
      { ...p, sun: "Ophiuchus" },
      { ...p, rising: "virgo" },
      { ...p, name: "N".repeat(33) },
      { ...p, name: "" },
      { ...p, name: 7 },
      { ...p, name: "Nyx {sun}" },
      { ...p, name: "Nyx <whisper>hi</whisper>" },
      { ...p, name: "Nyx [laugh]" },
      { ...p, name: "line one\nline two" },
      { ...p, place: "Perth" },
      { name: "Nyx" },
      { ...p, extra: "x" },
      null,
    ];
    for (const params of bad) {
      const res = await post(line({ segs: [{ id: "p.about.1", p: params }] }));
      expect(res.status, JSON.stringify(params)).toBe(400);
      expect((await res.json()).error).toBe("invalid_params");
    }
    const tooMany = await post(line({ segs: Array.from({ length: 9 }, () => HELLO.segs[0]) }));
    expect(tooMany.status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("keeps the voice allowlist and the speed range", async () => {
    vi.stubGlobal("fetch", audioFetch());
    expect((await post({ voice: "zagan", line: HELLO })).status).toBe(400);
    expect((await post({ voice: "ARA", line: HELLO })).status).toBe(400);
    expect((await post({ line: HELLO })).status).toBe(400);
    expect((await post({ voice: "ara", line: HELLO, speed: 2 })).status).toBe(400);
    expect((await post({ voice: "ara", line: HELLO, speed: "fast" })).status).toBe(400);
    expect(validateVoiceRequest({ voice: "luna", line: HELLO }).value.speed).toBe(1);
    expect(VOICE_MAX_CHARS).toBeLessThanOrEqual(400);
  });
});

describe("voice route: the key stays on the server", () => {
  it("sends the key to xAI only and never returns it", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    const res = await post(line(HELLO));
    expect(JSON.stringify([...res.headers.entries()])).not.toContain(KEY);
    expect(upstream.mock.calls[0][1].headers.Authorization).toBe("Bearer " + KEY);
  });

  it("never echoes the key in an error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream says " + KEY, { status: 500 })));
    const failed = await post(line(HELLO));
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ error: "voice_failed" });
  });

  it("reports unavailable, and spends nothing, when the secret is not set", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    delete env.XAI_API_KEY;
    const res = await post(line(HELLO));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "voice_unavailable" });
    expect(upstream).not.toHaveBeenCalled();
    expect(await charsUsed(env.DB, NOW)).toEqual({ day: 0, month: 0 });
  });

  it("is POST only, browser only, and same-origin only", async () => {
    vi.stubGlobal("fetch", audioFetch());
    expect((await post({}, { method: "GET" })).status).toBe(404);
    expect((await post(line(HELLO), { origin: null })).status).toBe(403);
    expect((await post(line(HELLO), { origin: "https://example.com" })).status).toBe(403);
    expect((await post(line(HELLO), { origin: "https://abc123.starborn-companion.pages.dev" })).status).toBe(200);
  });

  it("rate limits each address", async () => {
    vi.stubGlobal("fetch", audioFetch());
    for (let i = 0; i < RATE_LIMITS.voice; i++) expect((await post(line(HELLO), { ip: "203.0.113.9" })).status).toBe(200);
    expect((await post(line(HELLO), { ip: "203.0.113.9" })).status).toBe(429);
    expect((await post(line(HELLO), { ip: "203.0.113.10" })).status).toBe(200);
  });

  it("keeps the key and the xAI address out of client code and public files", () => {
    const hits = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|js|html|css|json)$/.test(name)) {
          const text = readFileSync(full, "utf8");
          if (/XAI_API_KEY|api\.x\.ai|xai-[A-Za-z0-9]{20,}/.test(text)) hits.push(full);
        }
      }
    };
    walk(path.resolve("src"));
    walk(path.resolve("public"));
    expect(hits).toEqual([]);
    expect(readFileSync(path.resolve("wrangler.toml"), "utf8")).not.toMatch(/XAI_API_KEY/);
  });
});

describe("voice route: the character budget", () => {
  const request = (text) => ({ text, voice: "ara", speed: 1 });
  const memoryCache = () => {
    const store = new Map();
    return { store, match: async (req) => store.get(req.url)?.clone(), put: async (req, res) => void store.set(req.url, res) };
  };

  it("has sensible defaults and reads overrides from the environment", () => {
    expect(capsFor({})).toEqual({ daily: DEFAULT_DAILY_CHARS, monthly: DEFAULT_MONTHLY_CHARS });
    expect(DEFAULT_DAILY_CHARS).toBe(30000);
    expect(DEFAULT_MONTHLY_CHARS).toBe(300000);
    expect(capsFor({ VOICE_DAILY_CHARS: "500", VOICE_MONTHLY_CHARS: "9000" })).toEqual({ daily: 500, monthly: 9000 });
    expect(capsFor({ VOICE_DAILY_CHARS: "lots", VOICE_MONTHLY_CHARS: "-5" })).toEqual({ daily: DEFAULT_DAILY_CHARS, monthly: DEFAULT_MONTHLY_CHARS });
  });

  it("counts the characters of each paid request", async () => {
    vi.stubGlobal("fetch", audioFetch());
    expect((await post(line(HELLO))).status).toBe(200);
    expect(await charsUsed(env.DB, NOW)).toEqual({ day: HELLO_TEXT.length, month: HELLO_TEXT.length });
    expect((await post(line(GOODBYE))).status).toBe(200);
    const total = HELLO_TEXT.length + "Go gently. There's bread here whenever you want it.".length;
    expect((await charsUsed(env.DB, NOW)).day).toBe(total);
  });

  it("returns 503 voice_unavailable once the daily cap is reached, without calling xAI", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    env.VOICE_DAILY_CHARS = String(HELLO_TEXT.length + 10);
    expect((await post(line(HELLO))).status).toBe(200);
    const over = await post(line(GOODBYE));
    expect(over.status).toBe(503);
    expect(await over.json()).toEqual({ error: "voice_unavailable" });
    expect(upstream).toHaveBeenCalledTimes(1);
    expect((await charsUsed(env.DB, NOW)).day).toBe(HELLO_TEXT.length);
  });

  it("returns 503 once the monthly cap is reached, and a new day cannot get past it", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    env.VOICE_MONTHLY_CHARS = String(HELLO_TEXT.length * 2 + 5);
    expect((await post(line(HELLO))).status).toBe(200);
    expect((await post(line(HELLO, { voice: "ursa" }), { now: new Date("2026-12-15T10:00:00Z") })).status).toBe(200);
    const third = await post(line(HELLO, { voice: "luna" }), { now: new Date("2026-12-16T10:00:00Z") });
    expect(third.status).toBe(503);
    expect(upstream).toHaveBeenCalledTimes(2);
    expect((await post(line(HELLO, { voice: "iris" }), { now: new Date("2027-01-02T10:00:00Z") })).status).toBe(200);
  });

  it("a cache hit does not count, and still works when the budget is spent", async () => {
    const cache = memoryCache();
    const upstream = audioFetch();
    const caps = { VOICE_DAILY_CHARS: String(HELLO_TEXT.length) };
    const e = { ...env, ...caps };
    await synthesiseLine(request(HELLO_TEXT), e, { fetch: upstream, cache, db: env.DB, now: NOW });
    expect(await charsUsed(env.DB, NOW)).toEqual({ day: HELLO_TEXT.length, month: HELLO_TEXT.length });
    for (let i = 0; i < 3; i++) {
      const again = await synthesiseLine(request(HELLO_TEXT), e, { fetch: upstream, cache, db: env.DB, now: NOW });
      expect(new Uint8Array(await again.arrayBuffer())).toEqual(MP3);
    }
    expect(upstream).toHaveBeenCalledTimes(1);
    expect((await charsUsed(env.DB, NOW)).day).toBe(HELLO_TEXT.length);
    await expect(synthesiseLine(request("A different line."), e, { fetch: upstream, cache, db: env.DB, now: NOW })).rejects.toMatchObject({ status: 503, code: "voice_unavailable" });
  });

  it("gives the characters back when xAI fails", async () => {
    const fail = async () => new Response("", { status: 500 });
    await expect(synthesiseLine(request(HELLO_TEXT), env, { fetch: fail, cache: null, db: env.DB, now: NOW })).rejects.toMatchObject({ code: "voice_failed" });
    expect(await charsUsed(env.DB, NOW)).toEqual({ day: 0, month: 0 });
    const hang = async () => { throw new Error("network"); };
    await expect(synthesiseLine(request(HELLO_TEXT), env, { fetch: hang, cache: null, db: env.DB, now: NOW })).rejects.toMatchObject({ code: "voice_timeout" });
    expect((await charsUsed(env.DB, NOW)).day).toBe(0);
  });

  it("fails closed when the budget cannot be checked", async () => {
    const upstream = audioFetch();
    const broken = { prepare: () => { throw new Error("D1 down"); } };
    await expect(synthesiseLine(request(HELLO_TEXT), env, { fetch: upstream, cache: null, db: broken, now: NOW })).rejects.toMatchObject({ status: 503, code: "voice_unavailable" });
    await expect(synthesiseLine(request(HELLO_TEXT), env, { fetch: upstream, cache: null, now: NOW })).rejects.toMatchObject({ status: 503, code: "voice_unavailable" });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("never reserves past a cap, even for many requests at once", async () => {
    const caps = { daily: 100, monthly: 1000 };
    const results = await Promise.all(Array.from({ length: 12 }, () => reserveChars(env.DB, 30, caps, NOW)));
    expect(results.filter(Boolean)).toHaveLength(3);
    expect((await charsUsed(env.DB, NOW)).day).toBe(90);
    expect(budgetPeriods(NOW)).toEqual({ day: "2026-12-14", month: "2026-12" });
  });

  it("turns upstream trouble into safe codes", async () => {
    const fail = (fn) => synthesiseLine(request(HELLO_TEXT), env, { fetch: fn, cache: null, db: env.DB, now: NOW }).catch((error) => [error.status, error.code]);
    expect(await fail(async () => new Response("", { status: 429 }))).toEqual([429, "voice_busy"]);
    expect(await fail(async () => new Response("", { status: 503 }))).toEqual([502, "voice_failed"]);
    expect(await fail(async () => new Response(new Uint8Array(0), { status: 200 }))).toEqual([502, "voice_failed"]);
    expect(await fail(async () => { throw new Error("network"); })).toEqual([504, "voice_timeout"]);
  });
});

describe("voice map", () => {
  it("gives every element an allowed voice, and falls back to the default", () => {
    for (const element of ["fire", "earth", "air", "water"]) {
      expect(ALLOWED_VOICES).toContain(ELEMENT_VOICE[element]);
      expect(voiceForElement(element)).toBe(ELEMENT_VOICE[element]);
    }
    expect(voiceForElement("water", { water: "zagan" })).toBe(DEFAULT_VOICE);
    expect(voiceForElement("fire", {})).toBe(DEFAULT_VOICE);
  });
});

// ---- the call screen's side ----

class FakeUtterance {
  constructor(text) { this.text = text; this.rate = 1; this.pitch = 1; this.lang = ""; this.voice = null; this.onend = null; this.onerror = null; }
}

function browserEnv() {
  const spoken = [];
  const env = {
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis: { speak: (u) => { spoken.push(u.text); u.onend?.(); }, cancel() { env.cancelled = (env.cancelled ?? 0) + 1; }, getVoices: () => [{ lang: "en-AU", name: "Fake" }] },
  };
  return { env, spoken };
}

function fakeDeps(overrides = {}) {
  const plays = [];
  const deps = {
    fetch: vi.fn(async () => ({ ok: true, headers: { get: () => "audio/mpeg" }, blob: async () => "BLOB" })),
    play: vi.fn((blob, handlers) => {
      const handle = { blob, handlers, stopped: false, stop() { handle.stopped = true; } };
      plays.push(handle);
      return handle;
    }),
    now: () => 1000,
    ...overrides,
  };
  return { deps, plays };
}

const OPTIONS = { rate: 0.94, pitch: 1, muted: false, voice: "ursa", line: HELLO };
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("call voice: server audio with the browser as the safety net", () => {
  it("sends the line recipe, never the words, and plays the server audio", async () => {
    const { env, spoken } = browserEnv();
    const { deps, plays } = fakeDeps();
    let ended = 0;
    expect(speakLine(env, "Hello, you. *soft* (aside)", OPTIONS, () => ended++, deps)).toBe(true);
    await settle();
    const [url, init] = deps.fetch.mock.calls[0];
    expect(url).toBe("/api/v1/voice");
    expect(JSON.parse(init.body)).toEqual({ voice: "ursa", speed: 0.94, line: HELLO });
    expect(init.body).not.toContain("Hello, you");
    expect(plays).toHaveLength(1);
    expect(ended).toBe(0);
    plays[0].handlers.onEnd();
    expect(ended).toBe(1);
    expect(spoken).toEqual([]);
  });

  it.each([
    ["the route is missing", { fetch: async () => ({ ok: false, headers: { get: () => "application/json" }, blob: async () => "" }) }],
    ["the network fails", { fetch: async () => { throw new Error("offline"); } }],
    ["the reply is not audio", { fetch: async () => ({ ok: true, headers: { get: () => "text/html" }, blob: async () => "" }) }],
  ])("says the line with the browser voice when %s", async (_name, patch) => {
    const { env, spoken } = browserEnv();
    const { deps } = fakeDeps(patch);
    let ended = 0;
    speakLine(env, "Hello, you.", OPTIONS, () => ended++, deps);
    await settle();
    expect(spoken).toEqual(["Hello, you."]);
    expect(ended).toBe(1);
  });

  it("falls back to the browser voice when the server says the budget is spent (503)", async () => {
    const { env, spoken } = browserEnv();
    const { deps } = fakeDeps({ fetch: vi.fn(async () => ({ ok: false, headers: { get: () => "application/json" }, blob: async () => "" })) });
    speakLine(env, "Hello, you.", OPTIONS, () => {}, deps);
    await settle();
    speakLine(env, "Second line.", OPTIONS, () => {}, deps);
    expect(deps.fetch).toHaveBeenCalledTimes(1);
    expect(spoken).toEqual(["Hello, you.", "Second line."]);
  });

  it("falls back when the audio will not play", async () => {
    const { env, spoken } = browserEnv();
    const { deps, plays } = fakeDeps();
    let ended = 0;
    speakLine(env, "Hello, you.", OPTIONS, () => ended++, deps);
    await settle();
    plays[0].handlers.onFail();
    expect(spoken).toEqual(["Hello, you."]);
    expect(ended).toBe(1);
  });

  it("falls back when the server is too slow", async () => {
    vi.useFakeTimers();
    const { env, spoken } = browserEnv();
    const { deps } = fakeDeps({
      timeoutMs: 500,
      fetch: (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted")))),
    });
    let ended = 0;
    speakLine(env, "Hello, you.", OPTIONS, () => ended++, deps);
    expect(spoken).toEqual([]);
    await vi.advanceTimersByTimeAsync(600);
    expect(spoken).toEqual(["Hello, you."]);
    expect(ended).toBe(1);
  });

  it("rests the server voice after a failure, then tries it again", async () => {
    const { env, spoken } = browserEnv();
    let clock = 1000;
    const { deps } = fakeDeps({ now: () => clock, fetch: vi.fn(async () => { throw new Error("offline"); }) });
    speakLine(env, "First.", OPTIONS, () => {}, deps);
    await settle();
    speakLine(env, "Second.", OPTIONS, () => {}, deps);
    expect(deps.fetch).toHaveBeenCalledTimes(1);
    expect(spoken).toEqual(["First.", "Second."]);
    clock += VOICE_REST_MS + 1;
    speakLine(env, "Third.", OPTIONS, () => {}, deps);
    expect(deps.fetch).toHaveBeenCalledTimes(2);
    await settle();
  });

  it("uses the browser voice when there is no server voice, no line recipe, the line is too long, or the player muted it", async () => {
    const { env, spoken } = browserEnv();
    const { deps } = fakeDeps();
    let ended = 0;
    expect(speakLine(env, "No server here.", OPTIONS, () => ended++, null)).toBe(true);
    expect(speakLine(env, "Diary words, local only.", { ...OPTIONS, line: null }, () => ended++, deps)).toBe(true);
    expect(speakLine(env, "Word ".repeat(VOICE_MAX_CHARS), OPTIONS, () => ended++, deps)).toBe(true);
    expect(deps.fetch).not.toHaveBeenCalled();
    expect(speakLine(env, "Quiet please.", { ...OPTIONS, muted: true }, () => ended++, deps)).toBe(false);
    expect(spoken).toHaveLength(3);
    expect(ended).toBe(4);
  });

  it("plays the server voice before the phone's own voice, and uses the phone's voice only when the server fails", async () => {
    const { env, spoken } = browserEnv();
    const phone = [];
    const fallback = vi.fn((done) => { phone.push("phone"); done(); });
    const { deps, plays } = fakeDeps();
    let ended = 0;
    speakLine(env, "Hello, you.", { ...OPTIONS, fallback }, () => ended++, deps);
    await settle();
    expect(plays).toHaveLength(1);
    plays[0].handlers.onEnd();
    expect(fallback).not.toHaveBeenCalled();
    expect(ended).toBe(1);

    resetServerVoice(); // forget the cached audio for HELLO so the failing server is really asked
    const failing = fakeDeps({ fetch: vi.fn(async () => { throw new Error("offline"); }) });
    speakLine(env, "Second line.", { ...OPTIONS, fallback }, () => ended++, failing.deps);
    await settle();
    expect(phone).toEqual(["phone"]);
    expect(spoken).toEqual([]);
    expect(ended).toBe(2);
  });

  it("goes straight to the phone's own voice when there is no server voice or no line recipe", () => {
    const { env, spoken } = browserEnv();
    const fallback = vi.fn((done) => done());
    let ended = 0;
    expect(speakLine(env, "No server here.", { ...OPTIONS, fallback }, () => ended++, null)).toBe(true);
    expect(speakLine(env, "Diary words.", { ...OPTIONS, line: null, fallback }, () => ended++, fakeDeps().deps)).toBe(true);
    expect(fallback).toHaveBeenCalledTimes(2);
    expect(spoken).toEqual([]);
    expect(ended).toBe(2);
  });

  it("stops cleanly mid-line without a late browser voice", async () => {
    const { env, spoken } = browserEnv();
    const { deps, plays } = fakeDeps();
    let ended = 0;
    speakLine(env, "Hello, you.", OPTIONS, () => ended++, deps);
    await settle();
    stopLine(env);
    expect(plays[0].stopped).toBe(true);
    expect(ended).toBe(1);
    plays[0].handlers.onEnd();
    expect(ended).toBe(1);
    expect(spoken).toEqual([]);
    expect(env.cancelled).toBe(1);
  });

  it("stops a line that is still being fetched, so it never plays late", async () => {
    const { env, spoken } = browserEnv();
    let release;
    const { deps, plays } = fakeDeps({ fetch: () => new Promise((resolve) => { release = () => resolve({ ok: true, headers: { get: () => "audio/mpeg" }, blob: async () => "BLOB" }); }) });
    let ended = 0;
    speakLine(env, "Hello, you.", OPTIONS, () => ended++, deps);
    stopLine(env);
    release();
    await settle();
    expect(plays).toHaveLength(0);
    expect(spoken).toEqual([]);
    expect(ended).toBe(1);
  });

  it("replays a repeated line from memory without asking the server again", async () => {
    const { env } = browserEnv();
    const { deps, plays } = fakeDeps();
    speakLine(env, "Hello, you.", OPTIONS, () => {}, deps);
    await settle();
    plays[0].handlers.onEnd();
    speakLine(env, "Hello, you.", OPTIONS, () => {}, deps);
    expect(deps.fetch).toHaveBeenCalledTimes(1);
    expect(plays).toHaveLength(2);
  });
});
