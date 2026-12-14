/**
 * POST /api/v1/voice: turns one Starling call line into spoken audio with xAI text to speech.
 * The xAI key lives only in the Pages secret XAI_API_KEY, is read here on the server and is never
 * sent to the browser. Only a known list of voices is accepted, the text is capped, the line is
 * cleaned of speech tags, and repeat lines come from the edge cache instead of a new paid request.
 * Errors are { error: "code" } and never echo what was sent.
 */
import { isAllowedVoice, VOICE_MAX_CHARS, VOICE_SPEED_MAX, VOICE_SPEED_MIN, type VoiceId } from "../src/call/voiceMap";
import { sha256Hex } from "./crypto";
import type { Env } from "./env";

export const XAI_TTS_URL = "https://api.x.ai/v1/tts";
export const VOICE_UPSTREAM_TIMEOUT_MS = 8000;
export const VOICE_MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const CACHE_ORIGIN = "https://voice-cache.starborn.invalid/";

export type VoiceRequest = { text: string; voice: VoiceId; speed: number };
export type VoiceParse = { ok: true; value: VoiceRequest } | { ok: false; error: string };

export class VoiceError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

/** Speech tags and markup are the caller's to avoid, not the player's: they are stripped, never passed on. */
export function cleanVoiceText(text: string): string {
  return text.replace(/<[^>]*>/g, " ").replace(/\[[^\]]*\]/g, " ").replace(/[<>\[\]]/g, " ").replace(/\s+/g, " ").trim();
}

export function validateVoiceRequest(body: unknown): VoiceParse {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { ok: false, error: "invalid_body" };
  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key !== "text" && key !== "voice" && key !== "speed") return { ok: false, error: "invalid_body" };
  }
  if (typeof record.text !== "string") return { ok: false, error: "invalid_text" };
  const text = cleanVoiceText(record.text);
  if (text.length === 0 || !/[\p{L}\p{N}]/u.test(text)) return { ok: false, error: "invalid_text" };
  if (text.length > VOICE_MAX_CHARS) return { ok: false, error: "text_too_long" };
  if (!isAllowedVoice(record.voice)) return { ok: false, error: "invalid_voice" };
  let speed = 1;
  if (record.speed !== undefined) {
    if (typeof record.speed !== "number" || !Number.isFinite(record.speed) || record.speed < VOICE_SPEED_MIN || record.speed > VOICE_SPEED_MAX) {
      return { ok: false, error: "invalid_speed" };
    }
    speed = Math.round(record.speed * 100) / 100;
  }
  return { ok: true, value: { text, voice: record.voice, speed } };
}

type CacheLike = { match(request: Request): Promise<Response | undefined>; put(request: Request, response: Response): Promise<void> };

export type VoiceDeps = {
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  cache?: CacheLike | null;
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
    if (error instanceof VoiceError) throw error;
    throw new VoiceError(504, "voice_timeout");
  } finally {
    clearTimeout(timer);
  }
  if (bytes.byteLength === 0 || bytes.byteLength > VOICE_MAX_AUDIO_BYTES) throw new VoiceError(502, "voice_failed");
  if (cache) {
    try {
      await cache.put(cacheKey, new Response(bytes.slice(0), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=604800" } }));
    } catch {
      // not cached this time
    }
  }
  return audioResponse(bytes);
}
