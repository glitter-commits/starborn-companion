/**
 * POST /api/v1/voice: turns one Starling call line into spoken audio with xAI text to speech.
 * The xAI key lives only in the Pages secret XAI_API_KEY, is read here on the server and is never
 * sent to the browser. Only a known list of voices is accepted, the text is capped, the line is
 * cleaned of speech tags, and repeat lines come from the edge cache instead of a new paid request.
 * Errors are { error: "code" } and never echo what was sent.
 */
import { renderLine } from "../src/call/lineRender";
import { isAllowedVoice, VOICE_MAX_CHARS, VOICE_SPEED_MAX, VOICE_SPEED_MIN, type VoiceId } from "../src/call/voiceMap";
import { sha256Hex } from "./crypto";
import type { D1Database, Env } from "./env";
import { capsFor, refundChars, reserveChars } from "./voiceBudget";

export const XAI_TTS_URL = "https://api.x.ai/v1/tts";
export const VOICE_UPSTREAM_TIMEOUT_MS = 8000;
export const VOICE_MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const CACHE_ORIGIN = "https://voice-cache.starborn.invalid/";

/** text is the line rebuilt on the server from template ids; it is never taken from the request. */
export type VoiceRequest = { text: string; voice: VoiceId; speed: number };
export type VoiceParse = { ok: true; value: VoiceRequest } | { ok: false; error: string };

export class VoiceError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

/**
 * The body is { voice, speed?, line } and nothing else. line names templates the call engine owns
 * (src/call/lineParts.ts) plus their checked parameters. Free text, a "text" field or any unknown
 * field is refused, and the audio is made from the rebuilt line only.
 */
export function validateVoiceRequest(body: unknown): VoiceParse {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "invalid_body" };
  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key !== "line" && key !== "voice" && key !== "speed") return { ok: false, error: "invalid_body" };
  }
  if (!isAllowedVoice(record.voice)) return { ok: false, error: "invalid_voice" };
  let speed = 1;
  if (record.speed !== undefined) {
    if (typeof record.speed !== "number" || !Number.isFinite(record.speed) || record.speed < VOICE_SPEED_MIN || record.speed > VOICE_SPEED_MAX) {
      return { ok: false, error: "invalid_speed" };
    }
    speed = Math.round(record.speed * 100) / 100;
  }
  const rebuilt = renderLine(record.line);
  if (!rebuilt.ok) return { ok: false, error: rebuilt.error };
  if (rebuilt.text.length === 0 || !/[\p{L}\p{N}]/u.test(rebuilt.text)) return { ok: false, error: "invalid_line" };
  if (rebuilt.text.length > VOICE_MAX_CHARS) return { ok: false, error: "text_too_long" };
  return { ok: true, value: { text: rebuilt.text, voice: record.voice, speed } };
}

type CacheLike = { match(request: Request): Promise<Response | undefined>; put(request: Request, response: Response): Promise<void> };

export type VoiceDeps = {
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  cache?: CacheLike | null;
  /** The starborn-friends database, for the character budget. Without it the voice is unavailable. */
  db?: D1Database;
  now?: Date;
};

function edgeCache(): CacheLike | null {
  const scope = globalThis as unknown as { caches?: { default?: CacheLike } };
  return scope.caches?.default ?? null;
}

function audioResponse(bytes: ArrayBuffer): Response {
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** True when the Pages secret is set to something real. */
export function voiceConfigured(env: Env): env is Env & { XAI_API_KEY: string } {
  return typeof env.XAI_API_KEY === "string" && env.XAI_API_KEY.trim().length > 0;
}

/** Calls xAI (or the cache) for one validated line. Throws VoiceError with a safe code on any failure. */
export async function synthesiseLine(request: VoiceRequest, env: Env, deps: VoiceDeps = {}): Promise<Response> {
  if (!voiceConfigured(env)) throw new VoiceError(503, "voice_unavailable");
  const cache = deps.cache === undefined ? edgeCache() : deps.cache;
  const cacheKey = new Request(CACHE_ORIGIN + (await sha256Hex(`${request.voice}|${request.speed}|${request.text}`)));
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return audioResponse(await hit.arrayBuffer());
    } catch {
      // a cache hiccup only costs one new request
    }
  }
  // A cache hit above cost nothing. From here on the request is paid for, so the characters are
  // reserved first; when either cap is reached (or the budget cannot be checked) the browser voice speaks.
  const db = deps.db;
  const now = deps.now ?? new Date();
  const chars = request.text.length;
  let reserved = false;
  try {
    reserved = db ? await reserveChars(db, chars, capsFor(env), now) : false;
  } catch {
    reserved = false;
  }
  if (!db || !reserved) throw new VoiceError(503, "voice_unavailable");
  const refund = async (): Promise<void> => {
    try {
      await refundChars(db, chars, now);
    } catch {
      // the budget stays a little pessimistic, which is the safe side
    }
  };
  const send = deps.fetch ?? ((url: string, init: RequestInit) => fetch(url, init));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VOICE_UPSTREAM_TIMEOUT_MS);
  let bytes: ArrayBuffer;
  try {
    const upstream = await send(XAI_TTS_URL, {
      method: "POST",
      headers: { Authorization: "Bearer " + env.XAI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: request.text,
        voice_id: request.voice,
        language: "en",
        speed: request.speed,
        output_format: { codec: "mp3", sample_rate: 24000, bit_rate: 64000 },
      }),
      signal: controller.signal,
    });
    if (!upstream.ok) throw new VoiceError(upstream.status === 429 ? 429 : 502, upstream.status === 429 ? "voice_busy" : "voice_failed");
    bytes = await upstream.arrayBuffer();
  } catch (error) {
    await refund();
    if (error instanceof VoiceError) throw error;
    throw new VoiceError(504, "voice_timeout");
  } finally {
    clearTimeout(timer);
  }
  if (bytes.byteLength === 0 || bytes.byteLength > VOICE_MAX_AUDIO_BYTES) {
    await refund();
    throw new VoiceError(502, "voice_failed");
  }
  if (cache) {
    try {
      await cache.put(cacheKey, new Response(bytes.slice(0), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=604800" } }));
    } catch {
      // not cached this time
    }
  }
  return audioResponse(bytes);
}
