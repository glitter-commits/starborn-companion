/**
 * Thin wrappers over the browser's Web Speech API. Everything takes the environment as an argument
 * so tests can pass a fake, or an empty object for a browser that has neither half. Nothing here
 * throws when speech is missing: it simply reports "no" and the call carries on typed and silent.
 */

type RecognitionResultLike = { 0: { transcript: string }; isFinal?: boolean; length: number };
export type RecognitionEventLike = { results: ArrayLike<RecognitionResultLike> };
export type RecognitionErrorLike = { error?: string };

export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEventLike) => void) | null;
  onerror: ((event: RecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export type RecognitionCtor = new () => RecognitionLike;

export interface UtteranceLike {
  onstart?: () => void;
  text: string;
  lang: string;
  rate: number;
  pitch: number;
  voice: unknown;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

export interface SynthesisLike {
  speak(utterance: UtteranceLike): void;
  cancel(): void;
  getVoices?(): { lang: string; name: string; default?: boolean }[];
}

export type SpeechEnv = {
  SpeechRecognition?: RecognitionCtor;
  webkitSpeechRecognition?: RecognitionCtor;
  speechSynthesis?: SynthesisLike;
  SpeechSynthesisUtterance?: new (text: string) => UtteranceLike;
};

export function browserSpeechEnv(): SpeechEnv {
  return (typeof globalThis === "undefined" ? {} : globalThis) as unknown as SpeechEnv;
}

export function recognitionCtor(env: SpeechEnv): RecognitionCtor | null {
  return env.SpeechRecognition ?? env.webkitSpeechRecognition ?? null;
}

export function speechSupport(env: SpeechEnv): { listen: boolean; speak: boolean } {
  return {
    listen: recognitionCtor(env) !== null,
    speak: Boolean(env.speechSynthesis && typeof env.SpeechSynthesisUtterance === "function"),
  };
}

export type ListenFailure = "denied" | "none" | "network" | "capture" | "unsupported" | "other";

export function listenFailure(code: string): ListenFailure {
  switch (code) {
    case "not-allowed": case "NotAllowedError": case "SecurityError": return "denied";
    case "no-speech": case "aborted": return "none";
    case "network": case "NetworkError": return "network";
    case "audio-capture": case "NotFoundError": case "NotReadableError": return "capture";
    case "service-not-allowed": case "language-not-supported": case "NotSupportedError": return "unsupported";
    default: return "other";
  }
}

export type Recognizer = { start(): void; stop(): void };

/** One spoken sentence at a time: tap Talk, say something, it ends by itself. Returns null if the browser cannot listen. */
export function createRecognizer(
  env: SpeechEnv,
  handlers: { onText(text: string): void; onEnd(): void; onFail(kind: ListenFailure): void },
  lang = "en",
): Recognizer | null {
  const Ctor = recognitionCtor(env);
  if (!Ctor) return null;
  let instance: RecognitionLike;
  try {
    instance = new Ctor();
  } catch {
    return null;
  }
  instance.lang = lang;
  instance.continuous = false;
  instance.interimResults = false;
  instance.maxAlternatives = 1;
  instance.onresult = (event) => {
    const last = event.results[event.results.length - 1];
    const text = last?.[0]?.transcript?.trim() ?? "";
    if (text) handlers.onText(text);
  };
  instance.onerror = (event) => {
    handlers.onFail(listenFailure(event.error ?? ""));
  };
  instance.onend = () => {
    handlers.onEnd();
  };
  return {
    start() {
      instance.start();
    },
    stop() {
      try {
        instance.abort();
      } catch {
        // already stopped
      }
    },
  };
}

/** Plain text for the voice: no markup, no stage directions, no screen-only brackets. */
export function spokenText(text: string): string {
  return text.replace(/\*[^*]*\*/g, " ").replace(/\([^)]*\)/g, " ").replace(/…/g, "...").replace(/\s+/g, " ").replace(/\s+([.,!?])/g, "$1").trim();
}

export type SpeakOptions = { rate: number; pitch: number; muted: boolean; lang?: string; onUnavailable?: () => void; onStart?: () => void };

/** Says a line out loud if the browser can and the player has the voice on. Always calls `onEnd` exactly once. */
export function speak(env: SpeechEnv, text: string, options: SpeakOptions, onEnd: () => void): boolean {
  const synth = env.speechSynthesis;
  const Utterance = env.SpeechSynthesisUtterance;
  const line = spokenText(text);
  if (options.muted || !synth || typeof Utterance !== "function" || line === "") {
    if (!options.muted && line) options.onUnavailable?.();
    onEnd();
    return false;
  }
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    onEnd();
  };
  try {
    const utterance = new Utterance(line);
    utterance.rate = options.rate;
    utterance.pitch = options.pitch;
    utterance.lang = options.lang ?? "en";
    const voices = synth.getVoices?.() ?? [];
    const pick = voices.find((voice) => voice.lang.toLowerCase().startsWith("en") && voice.default) ?? voices.find((voice) => voice.lang.toLowerCase().startsWith("en"));
    if (pick) utterance.voice = pick;
    utterance.onend = finish;
    utterance.onstart = options.onStart;
    utterance.onerror = () => {
      if (!done) options.onUnavailable?.();
      finish();
    };
    synth.speak(utterance);
    return true;
  } catch {
    if (!done) options.onUnavailable?.();
    finish();
    return false;
  }
}

export function stopSpeaking(env: SpeechEnv): void {
  try {
    env.speechSynthesis?.cancel();
  } catch {
    // nothing to stop
  }
}
