import { isNativeApp } from "../apiBase";
import type { RecognitionCtor, RecognitionLike, SpeechEnv } from "./callSpeech";

/**
 * The Android app runs in a WebView, which has no Web Speech recognition, so Talk never showed on the
 * phone and the call was typing only. Inside the Capacitor shell this hands the Talk button the
 * phone's own speech recogniser (@capacitor-community/speech-recognition), shaped like the browser
 * API so the call code doesn't change. The plugin loads lazily, so the website never downloads it.
 */
type Plugin = {
  available(): Promise<{ available: boolean }>;
  checkPermissions(): Promise<{ speechRecognition: string }>;
  requestPermissions(): Promise<{ speechRecognition: string }>;
  start(options: { language?: string; maxResults?: number; partialResults?: boolean; popup?: boolean }): Promise<{ matches?: string[] }>;
  stop(): Promise<void>;
};

let pluginPromise: Promise<Plugin> | null = null;
function loadPlugin(): Promise<Plugin> {
  pluginPromise ??= import("@capacitor-community/speech-recognition").then((m) => m.SpeechRecognition as unknown as Plugin);
  return pluginPromise;
}

/** Android speaks "en-AU"; the browser recogniser was given a short tag. */
function androidLang(lang: string): string {
  return /^en$/i.test(lang) ? "en-AU" : lang;
}

export function nativeRecognitionCtor(load: () => Promise<Plugin> = loadPlugin): RecognitionCtor {
  return class NativeRecognition implements RecognitionLike {
    lang = "en";
    continuous = false;
    interimResults = false;
    maxAlternatives = 1;
    onresult: RecognitionLike["onresult"] = null;
    onerror: RecognitionLike["onerror"] = null;
    onend: RecognitionLike["onend"] = null;
    private live = false;

    start(): void {
      this.live = true;
      void this.run();
    }

    private async run(): Promise<void> {
      try {
        const plugin = await load();
        if (!(await plugin.available()).available) return this.fail("service-not-allowed");
        let perm = (await plugin.checkPermissions()).speechRecognition;
        if (perm !== "granted") perm = (await plugin.requestPermissions()).speechRecognition;
        if (perm !== "granted") return this.fail("not-allowed");
        if (!this.live) return this.end();
        const result = await plugin.start({ language: androidLang(this.lang), maxResults: this.maxAlternatives, partialResults: false, popup: false });
        if (!this.live) return this.end();
        const text = result.matches?.[0]?.trim() ?? "";
        if (text) this.onresult?.({ results: [{ 0: { transcript: text }, isFinal: true, length: 1 }] });
        else this.onerror?.({ error: "no-speech" });
        this.end();
      } catch (error) {
        // The plugin rejects with "No match" or similar when nothing was heard.
        this.fail(/match|speech|timeout/i.test(String(error)) ? "no-speech" : "network");
      }
    }

    private fail(code: string): void {
      if (this.live) this.onerror?.({ error: code });
      this.end();
    }

    private end(): void {
      if (!this.live) return;
      this.live = false;
      this.onend?.();
    }

    stop(): void {
      this.abort();
    }

    abort(): void {
      if (!this.live) return;
      void loadPlugin().then((p) => p.stop()).catch(() => undefined);
      this.end();
    }
  };
}

/** Adds the phone's recogniser to the speech environment inside the app, when the WebView has none. */
export function withNativeSpeech(env: SpeechEnv, scope: typeof globalThis = globalThis): SpeechEnv {
  if (!isNativeApp(scope) || env.SpeechRecognition || env.webkitSpeechRecognition) return env;
  return { speechSynthesis: env.speechSynthesis, SpeechSynthesisUtterance: env.SpeechSynthesisUtterance, SpeechRecognition: nativeRecognitionCtor() };
}
