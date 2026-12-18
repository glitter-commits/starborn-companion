import { expect, it, vi } from "vitest";
import { playDeviceVoice } from "../src/call/deviceVoice";

it("starts the avatar with device playback and releases the listener", async () => {
  const remove = vi.fn(async () => {});
  let started!: (event: {id: string}) => void;
  const events: string[] = [];
  const plugin = {
    async addListener(_event: string, fn: typeof started) { started = fn; return {remove}; },
    async speak({id, text, rate, pitch, next}: {id: string; text: string; rate: number; pitch: number; next: boolean}) {
      expect(next).toBe(true);
      expect(text).toBe("Hello");
      expect(rate).toBeCloseTo(1, 1);
      expect(pitch).toBe(1);
      started({id: "old"});
      started({id});
    },
    async stop() {},
  };
  playDeviceVoice(plugin, "(softly) Hello", 1.1, () => events.push("start"), () => events.push("end"), () => events.push("fallback"), true);
  await vi.waitFor(() => expect(remove).toHaveBeenCalledOnce());
  expect(events).toEqual(["start", "end"]);
});

it("falls back when the engine fails but never after hangup", async () => {
  const fallback = vi.fn();
  const plugin = {
    async addListener() { return {async remove() {}}; },
    speak: vi.fn(async () => { throw Error("no voice"); }),
    async stop() {},
  };
  const play = () => playDeviceVoice(plugin, "Hello", 1, vi.fn(), vi.fn(), fallback);
  play();
  await vi.waitFor(() => expect(fallback).toHaveBeenCalledOnce());
  play()();
  await Promise.resolve();
  expect(plugin.speak).toHaveBeenCalledOnce();
});
