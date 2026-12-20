import { describe, expect, it } from "vitest";
import { GEM_STEPS, GEM_STREAK_MS, SOUND_DEFAULT, SOUND_KEY, ambientStart, ambientStop, loadSound, nextGemStep, saveSound, sfxCoin, sfxGem, sfxStep, sfxTap, sfxWhoosh } from "../src/sfx";

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe("sound settings", () => {
  it("defaults to on at 60% and round-trips", () => {
    const store = memory();
    expect(loadSound(store)).toEqual(SOUND_DEFAULT);
    saveSound({ on: false, volume: 0.25 }, store);
    expect(loadSound(store)).toEqual({ on: false, volume: 0.25 });
  });
  it("survives junk and clamps the volume", () => {
    const store = memory();
    store.setItem(SOUND_KEY, "not json");
    expect(loadSound(store)).toEqual(SOUND_DEFAULT);
    store.setItem(SOUND_KEY, JSON.stringify({ on: true, volume: 7 }));
    expect(loadSound(store).volume).toBe(1);
  });
});

describe("gem chime", () => {
  it("climbs on quick pick-ups, tops out, and resets after a pause", () => {
    let step = 0;
    for (let i = 0; i < 20; i++) step = nextGemStep(step, 500);
    expect(step).toBe(GEM_STEPS.length - 1);
    expect(nextGemStep(step, GEM_STREAK_MS + 1)).toBe(0);
    expect(nextGemStep(0, 1000)).toBe(1);
  });
});

describe("without Web Audio (headless)", () => {
  it("every sound is a quiet no-op", () => {
    expect(() => { sfxTap(); sfxGem(); sfxCoin(); sfxStep(); sfxWhoosh(); ambientStart(); ambientStop(); }).not.toThrow();
  });
});
