import { apiUrl } from "../apiBase";
import { spokenText, speak, stopSpeaking, type SpeakOptions, type SpeechEnv } from "./callSpeech";
import type { LineSpec } from "./lineParts";
import { VOICE_MAX_CHARS, VOICE_SPEED_MAX, VOICE_SPEED_MIN, type VoiceId } from "./voiceMap";

/**
 * Starling call voices from the server (POST /api/v1/voice), with the browser voice as the safety net.
 * Whatever goes wrong with the server voice (route missing, secret not set, slow, offline, audio that
 * will not play, autoplay blocked) the same line is then said by the browser voice in callSpeech.ts,
 * so a call never goes silent. After a failure the server voice rests for a couple of minutes so the
 * next lines do not each wait on a route that is not there.
 */

export const VOICE_ROUTE = "/api/v1/voice";
export const VOICE_TIMEOUT_MS = 6000;
export const VOICE_REST_MS = 2 * 60 * 1000;
const CACHE_LINES = 16;

export type VoiceResponseLike = {
  ok: boolean;
  headers: { get(name: string): string | null };
  blob(): Promise<unknown>;
};

export type PlayHandle = { stop(): void };

/** Everything the server voice needs from the browser, so tests can pass fakes. */
export type VoiceDeps = {
  fetch(url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }): Promise<VoiceResponseLike>;
  /** Starts playing audio. Calls onEnd when it finishes, onFail if it cannot play. Never both. */
  play(blob: unknown, handlers: { onEnd(): void; onFail(): void; onStart?(): void }): PlayHandle;
  now(): number;
  timeoutMs?: number;
};

export function browserVoiceDeps(scope: typeof globalThis = globalThis): VoiceDeps | null {
  if (typeof scope.fetch !== "function" || typeof scope.Audio !== "function" || typeof scope.URL?.createObjectURL !== "function") return null;
  return {
    fetch: (url, init) => scope.fetch(url, init),
    play(blob, handlers) {
      const url = scope.URL.createObjectURL(blob as Blob);
      const audio = new scope.Audio(url);
      let over = false;
      const release = (): void => {
        scope.URL.revokeObjectURL(url);
      };
      const end = (kind: "end" | "fail"): void => {
        if (over) return;
        over = true;
        release();
        if (kind === "end") handlers.onEnd();
        else handlers.onFail();
      };
      audio.onended = () => end("end");
      audio.onplaying = () => { if (!over) handlers.onStart?.(); };
      audio.onerror = () => end("fail");
      try {
        const started = audio.play();
        if (started && typeof started.catch === "function") started.catch(() => end("fail"));
      } catch {
        end("fail");
      }
      return {
        stop() {
          if (over) return;
          over = true;
          try {
            audio.pause();
          } catch {
            // already stopped
          }
          release();
        },
      };
    },
    now: () => Date.now(),
  };
}

/** line is the engine recipe for the words (template ids and parameters). The server rebuilds the line from it; no text is sent. */
export type LineOptions = SpeakOptions & {
  voice: VoiceId;
  line: LineSpec | null;
  /** Says the line another way when the server voice cannot (the Android app passes the phone's own voice). Defaults to the browser voice. */
  fallback?: (onEnd: () => void) => void;
};

let restUntil = 0;
let current: { cancel(): void } | null = null;
const lineCache = new Map<string, unknown>();

/** Forget the rest period and cached audio. Tests call this between cases. */
export function resetServerVoice(): void {
  restUntil = 0;
  current = null;
  lineCache.clear();
}

export function serverVoiceResting(now: number): boolean {
  return now < restUntil;
}

function clampSpeed(rate: number): number {
  return Math.round(Math.min(VOICE_SPEED_MAX, Math.max(VOICE_SPEED_MIN, rate)) * 100) / 100;
}

/**
 * Says one call line. Tries the server voice, and on any failure says the same line with the browser
 * voice. Always calls onEnd exactly once. Returns false only when nothing at all will be heard.
 */
export function speakLine(env: SpeechEnv, text: string, options: LineOptions, onEnd: () => void, deps: VoiceDeps | null): boolean {
  const line = spokenText(text);
  if (options.muted || line === "") {
    onEnd();
    return false;
  }
  const recipe = options.line;
  const sayOtherwise = (done: () => void): boolean => {
    if (!options.fallback) return speak(env, text, options, done);
    options.fallback(done);
    return true;
  };
  if (!deps || !recipe || line.length > VOICE_MAX_CHARS || serverVoiceResting(deps.now())) return sayOtherwise(onEnd);

  current?.cancel();
  let finished = false;
  let cancelled = false;
  let playing: PlayHandle | null = null;
  const controller = new AbortController();
  const finish = (): void => {
    if (finished) return;
    finished = true;
    if (current === job) current = null;
    onEnd();
  };
  const job = {
    cancel(): void {
      if (finished) return;
      cancelled = true;
      controller.abort();
      playing?.stop();
      finish();
    },
  };
  current = job;
  const fallBack = (): void => {
    if (cancelled || finished) return;
    restUntil = deps.now() + VOICE_REST_MS;
    playing = null;
    sayOtherwise(finish);
  };

  const speed = clampSpeed(options.rate);
  const key = `${options.voice}|${speed}|${JSON.stringify(recipe)}`;
  const play = (blob: unknown): void => {
    if (cancelled || finished) return;
    playing = deps.play(blob, { onEnd: finish, onFail: fallBack, onStart: options.onStart });
  };

  const cached = lineCache.get(key);
  if (cached !== undefined) {
    play(cached);
    return true;
  }
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? VOICE_TIMEOUT_MS);
  deps
    .fetch(apiUrl(VOICE_ROUTE), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voice: options.voice, speed, line: recipe }),
      signal: controller.signal,
    })
    .then(async (response) => {
      const type = response.headers.get("Content-Type") ?? "";
      if (!response.ok || !/^audio\//i.test(type)) throw new Error("no audio");
      const blob = await response.blob();
      clearTimeout(timer);
      if (cancelled) return;
      if (lineCache.size >= CACHE_LINES) lineCache.delete(lineCache.keys().next().value as string);
      lineCache.set(key, blob);
      play(blob);
    })
    .catch(() => {
      clearTimeout(timer);
      fallBack();
    });
  return true;
}

/** Stops the server voice and the browser voice, whichever is talking. */
export function stopLine(env: SpeechEnv): void {
  current?.cancel();
  stopSpeaking(env);
}
