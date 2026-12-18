import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { spokenText } from "./callSpeech";

export type VoiceStart = { id: string; count?: number; index?: number };
interface StarVoice {
  speak(options: { id: string; text: string; pitch: number; rate: number; next: boolean }): Promise<void>;
  stop(): Promise<void>;
  addListener(event: "started", fn: (data: VoiceStart) => void): Promise<PluginListenerHandle>;
}

const device = registerPlugin<StarVoice>("StarVoice");
let serial = 0;

export function androidVoice() {
  return Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("StarVoice") ? device : null;
}

export function playDeviceVoice(plugin: StarVoice, text: string, rate: number,
  start: (event: VoiceStart) => void, end: () => void, fallback: () => void, next = false): () => void {
  const id = String(++serial);
  let cancelled = false;
  let submitted = false;
  void (async () => {
    let listener: PluginListenerHandle | undefined;
    try {
      listener = await plugin.addListener("started", event => {
        if (!cancelled && event.id === id) start(event);
      });
      if (cancelled) return;
      submitted = true;
      // Keep the engine's natural timbre. Give the signs a smaller difference in pacing.
      const pace = Math.round((0.97 + (rate - 1) * 0.25) * 100) / 100;
      await plugin.speak({ id, text: spokenText(text), rate: pace, pitch: 1, next });
      if (!cancelled) end();
    } catch {
      if (!cancelled) fallback();
    } finally {
      submitted = false;
      await listener?.remove().catch(() => {});
    }
  })();
  return () => {
    cancelled = true;
    if (submitted) void plugin.stop().catch(() => {});
  };
}
