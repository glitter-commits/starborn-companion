// @ts-nocheck
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleApi } from "../server/api";
import { RATE_LIMITS } from "../server/rateLimit";
import { cleanVoiceText, synthesiseLine, validateVoiceRequest, XAI_TTS_URL } from "../server/voice";
import { resetServerVoice, speakLine, stopLine, VOICE_REST_MS } from "../src/call/callVoice";
import { ALLOWED_VOICES, DEFAULT_VOICE, ELEMENT_VOICE, voiceForElement, VOICE_MAX_CHARS } from "../src/call/voiceMap";
import { createTestD1 } from "./helpers/d1";

const KEY = "xai-test-key-0123456789-abcdef";
const ORIGIN = "https://starborn-companion.pages.dev";
const NOW = new Date("2026-12-14T10:00:00Z");
const MP3 = new Uint8Array([0xff, 0xfb, 0x90, 0x64, 1, 2, 3, 4]);

let env;
let ipCounter = 0;

function post(body, { origin = ORIGIN, method = "POST", ip } = {}) {
  const headers = { "Content-Type": "application/json", "CF-Connecting-IP": ip ?? "198.51.100." + (ipCounter++ % 250) };
  if (origin) headers.Origin = origin;
  return handleApi(new Request(ORIGIN + "/api/v1/voice", { method, headers, body: method === "GET" ? undefined : JSON.stringify(body) }), env, NOW);
}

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

describe("voice route: validation", () => {
  it("accepts a known voice and a normal line", () => {
    expect(validateVoiceRequest({ text: "Hello, you.", voice: "ara", speed: 0.93 })).toEqual({ ok: true, value: { text: "Hello, you.", voice: "ara", speed: 0.93 } });
    expect(validateVoiceRequest({ text: "Hi", voice: "luna" }).value.speed).toBe(1);
  });

  it("refuses unknown voices, empty or oversized text, bad speeds and extra fields", () => {
    expect(validateVoiceRequest({ text: "Hi", voice: "zagan" }).error).toBe("invalid_voice");
    expect(validateVoiceRequest({ text: "Hi", voice: "ARA" }).error).toBe("invalid_voice");
    expect(validateVoiceRequest({ text: "Hi" }).error).toBe("invalid_voice");
    expect(validateVoiceRequest({ text: "   ", voice: "ara" }).error).toBe("invalid_text");
    expect(validateVoiceRequest({ text: "[pause]", voice: "ara" }).error).toBe("invalid_text");
    expect(validateVoiceRequest({ text: 5, voice: "ara" }).error).toBe("invalid_text");
    expect(validateVoiceRequest({ text: "a".repeat(VOICE_MAX_CHARS + 1), voice: "ara" }).error).toBe("text_too_long");
    expect(validateVoiceRequest({ text: "a".repeat(VOICE_MAX_CHARS), voice: "ara" }).ok).toBe(true);
    expect(validateVoiceRequest({ text: "Hi", voice: "ara", speed: 2 }).error).toBe("invalid_speed");
    expect(validateVoiceRequest({ text: "Hi", voice: "ara", speed: "fast" }).error).toBe("invalid_speed");
    expect(validateVoiceRequest({ text: "Hi", voice: "ara", language: "fr" }).error).toBe("invalid_body");
    expect(validateVoiceRequest([]).error).toBe("invalid_body");
    expect(validateVoiceRequest(null).error).toBe("invalid_body");
  });

  it("strips speech tags and markup instead of passing them to xAI", () => {
    expect(cleanVoiceText("Hello [laugh] there <whisper>quietly</whisper>.")).toBe("Hello there quietly .");
    expect(validateVoiceRequest({ text: "Hi <soft>there</soft>", voice: "ara" }).value.text).toBe("Hi there");
  });
});

describe("voice route: the key stays on the server", () => {
  it("sends the key to xAI only, and returns audio with no trace of it", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    const res = await post({ text: "Hello, you.", voice: "ursa", speed: 0.92 });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(MP3);
    expect(JSON.stringify([...res.headers.entries()])).not.toContain(KEY);
    expect(upstream).toHaveBeenCalledTimes(1);
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe(XAI_TTS_URL);
    expect(init.headers.Authorization).toBe("Bearer " + KEY);
    expect(JSON.parse(init.body)).toEqual({ text: "Hello, you.", voice_id: "ursa", language: "en", speed: 0.92, output_format: { codec: "mp3", sample_rate: 24000, bit_rate: 64000 } });
  });

  it("never echoes the key or the line in any error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream says " + KEY, { status: 500 })));
    const failed = await post({ text: "Secret line", voice: "ara" });
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ error: "voice_failed" });
    const bad = await post({ text: "Secret line", voice: "nope" });
    const text = await bad.text();
    expect(bad.status).toBe(400);
    expect(text).not.toContain(KEY);
    expect(text).not.toContain("Secret line");
  });

  it("reports unavailable, and spends nothing, when the secret is not set", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    delete env.XAI_API_KEY;
    const res = await post({ text: "Hi", voice: "ara" });
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "voice_unavailable" });
    env.XAI_API_KEY = "   ";
    expect((await post({ text: "Hi", voice: "ara" })).status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("is POST only, browser only, and same-origin only", async () => {
    const upstream = audioFetch();
    vi.stubGlobal("fetch", upstream);
    expect((await post({}, { method: "GET" })).status).toBe(404);
    expect((await post({ text: "Hi", voice: "ara" }, { origin: null })).status).toBe(403);
    expect((await post({ text: "Hi", voice: "ara" }, { origin: "https://example.com" })).status).toBe(403);
    expect((await post({ text: "Hi", voice: "ara" }, { origin: "https://abc123.starborn-companion.pages.dev" })).status).toBe(200);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("rate limits each address", async () => {
    vi.stubGlobal("fetch", audioFetch());
    for (let i = 0; i < RATE_LIMITS.voice; i++) expect((await post({ text: "Line " + i, voice: "ara" }, { ip: "203.0.113.9" })).status).toBe(200);
    expect((await post({ text: "One more", voice: "ara" }, { ip: "203.0.113.9" })).status).toBe(429);
    expect((await post({ text: "Another person", voice: "ara" }, { ip: "203.0.113.10" })).status).toBe(200);
  });

  it("turns upstream trouble into safe codes", async () => {
    const request = { text: "Hi", voice: "ara", speed: 1 };
    const fail = (fn) => synthesiseLine(request, env, { fetch: fn, cache: null }).catch((error) => [error.status, error.code]);
    expect(await fail(async () => new Response("", { status: 429 }))).toEqual([429, "voice_busy"]);
    expect(await fail(async () => new Response("", { status: 503 }))).toEqual([502, "voice_failed"]);
    expect(await fail(async () => new Response(new Uint8Array(0), { status: 200 }))).toEqual([502, "voice_failed"]);
    expect(await fail(async () => { throw new Error("network"); })).toEqual([504, "voice_timeout"]);
  });

  it("serves a repeated line from the cache without paying for it again", async () => {
    const store = new Map();
    const cache = { match: async (req) => store.get(req.url)?.clone(), put: async (req, res) => void store.set(req.url, res) };
    const upstream = audioFetch();
    const request = { text: "Hello, you.", voice: "ara", speed: 1 };
    await synthesiseLine(request, env, { fetch: upstream, cache });
    const again = await synthesiseLine(request, env, { fetch: upstream, cache });
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(new Uint8Array(await again.arrayBuffer())).toEqual(MP3);
    await synthesiseLine({ ...request, voice: "luna" }, env, { fetch: upstream, cache });
    expect(upstream).toHaveBeenCalledTimes(2);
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

const OPTIONS = { rate: 0.94, pitch: 1, muted: false, voice: "ursa" };
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("call voice: server audio with the browser as the safety net", () => {
  it("plays the server audio and leaves the browser voice alone", async () => {
    const { env, spoken } = browserEnv();
    const { deps, plays } = fakeDeps();
    let ended = 0;
    expect(speakLine(env, "Hello, you. *soft* (aside)", OPTIONS, () => ended++, deps)).toBe(true);
    await settle();
    const [, init] = deps.fetch.mock.calls[0];
    expect(deps.fetch.mock.calls[0][0]).toBe("/api/v1/voice");
    expect(JSON.parse(init.body)).toEqual({ text: "Hello, you.", voice: "ursa", speed: 0.94 });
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

  it("uses the browser voice when there is no server voice, the line is too long, or the player muted it", async () => {
    const { env, spoken } = browserEnv();
    const { deps } = fakeDeps();
    let ended = 0;
    expect(speakLine(env, "No server here.", OPTIONS, () => ended++, null)).toBe(true);
    expect(speakLine(env, "Word ".repeat(VOICE_MAX_CHARS), OPTIONS, () => ended++, deps)).toBe(true);
    expect(deps.fetch).not.toHaveBeenCalled();
    expect(speakLine(env, "Quiet please.", { ...OPTIONS, muted: true }, () => ended++, deps)).toBe(false);
    expect(spoken).toHaveLength(2);
    expect(ended).toBe(3);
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
