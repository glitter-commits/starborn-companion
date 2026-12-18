import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { spokenText } from "./callSpeech";

interface StarVoice {
  speak(options: { id: string; text: string; pitch: number; rate: number }): Promise<void>;
  stop(): Promise<void>;
  addListener(event: "started", fn: (data: { id: string }) => void): Promise<PluginListenerHandle>;
}

const device = registerPlugin<StarVoice>("StarVoice");
let serial = 0;

export function androidVoice() {
  return Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("StarVoice") ? device : null;
}

export function playDeviceVoice(plugin: StarVoice, text: string, rate: number, pitch: number,
  start: () => void, end: () => void, fallback: () => void): () => void {
  const id = String(++serial);
  let cancelled = false;
  let submitted = false;
  void (async () => {
    let listener: PluginListenerHandle | undefined;
    try {
      listener = await plugin.addListener("started", event => {
        if (!cancelled && event.id === id) start();
      });
      if (cancelled) return;
      submitted = true;
      await plugin.speak({ id, text: spokenText(text), rate, pitch });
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
