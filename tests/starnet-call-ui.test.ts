// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { it, expect, vi } from "vitest";
import { openCall } from "../src/call/callUi";
import { castChart } from "../src/chart";
import { islandLife, voiceBrief } from "../src/island";
import { composeDaily } from "../src/reading";

it("offers live choices and filters both typing and mic results before logging", async () => {
  vi.useFakeTimers();
  try {
    document.body.innerHTML = readFileSync("index.html", "utf8").match(/<dialog id="callDialog"[\s\S]*?<\/dialog>/)![0];
    const place = { label: "Perth", lat: -31.95, lon: 115.86, tz: "Australia/Perth" };
    const now = new Date("2026-12-12T07:00:00Z");
    const companion = { id: "nyx", name: "Nyx", born: "2000-01-01T12:00:00Z", place, hatchedAt: now.toISOString(), lastSeen: now.toISOString(), cheeredDates: [] };
    const natal = castChart(new Date(companion.born), place.lat, place.lon);
    const life = islandLife(companion, [companion], now);
    const brief = voiceBrief(composeDaily(companion, natal, now, life.goal.goal).brief, life, "At home.");
    let speak: () => void = () => { throw Error("Mic did not start"); };
    let attempts = 0;
    let lateEnd = () => {};
    class Recognition {
      onerror?: (e: unknown) => void;
      onend?: () => void;
      onresult?: (e: unknown) => void;
      start() {
        if (++attempts === 1) {
          lateEnd = () => this.onend?.();
          this.onerror?.({error: "network"});
          return;
        }
        speak = () => this.onresult?.({results: [{0: {transcript: "fuck"}, length: 1, isFinal: true}]});
      }
      stop() {}
    }
    const record = vi.fn();
    const spoken: string[] = [];
    class Utterance { constructor(public text: string) {} }
    const speechSynthesis = {
      cancel() {},
      speak(line: { text: string; onerror(): void; onend(): void }) {
        spoken.push(line.text);
        if (spoken.length === 1) line.onerror();
        else line.onend();
      },
    };
    openCall({ companion, previousTopic: "sky", snapshot: {brief, natal, interest: null}, now: () => now,
      settings: {mic: "mic", voice: true}, setSettings: vi.fn(), record, announce: vi.fn(), returnFocus: null,
      env: {SpeechRecognition: Recognition, speechSynthesis, SpeechSynthesisUtterance: Utterance} as unknown as NonNullable<Parameters<typeof openCall>[0]["env"]> });
    await vi.advanceTimersByTimeAsync(1600);
    const log = document.querySelector<HTMLElement>("#callLog")!;
    expect(log.hidden).toBe(true);
    const tap = (label: string) => Array.from(document.querySelectorAll("button")).find(b => b.textContent === label)!.click();
    const before = log.childElementCount;
    expect(document.querySelector(".call-choices")!.textContent).toContain("Back to the sky");
    expect(document.getElementById("callHint")!.textContent).toContain("Hear again");
    tap("Hear again");
    expect(spoken).toHaveLength(2);
    expect(spoken[1]).toBe(spoken[0]);
    expect(log.childElementCount).toBe(before);
    tap("Voice on");
    tap("Voice off");
    expect(spoken).toHaveLength(3);
    expect(document.getElementById("callHint")!.textContent).not.toContain("failed");
    tap("I had a rough day");
    await vi.advanceTimersByTimeAsync(600);
    expect(document.querySelector(".call-caption")!.textContent).toContain("story");
    tap("Tell me a story");
    await vi.advanceTimersByTimeAsync(600);
    const field = document.querySelector<HTMLInputElement>("#callInput")!;
    field.value = "sh!t";
    field.form!.requestSubmit();
    await vi.advanceTimersByTimeAsync(600);
    tap("Talk");
    const hint = document.getElementById("callHint")!;
    expect(hint.textContent).toContain("connect");
    field.value = "Hi";
    field.form!.requestSubmit();
    await vi.advanceTimersByTimeAsync(600);
    expect(hint.textContent).toBe("");
    tap("Talk");
    lateEnd();
    speak();
    await vi.advanceTimersByTimeAsync(600);
    tap("Transcript ▾");
    expect(log.hidden).toBe(false);
    expect(log.textContent?.match(/\[Filtered\]/g)).toHaveLength(2);
    expect(log.textContent).not.toMatch(/fuck|sh!t/);
    document.getElementById("callClose")!.click();
    expect(JSON.stringify(record.mock.calls)).not.toMatch(/fuck|sh!t/);
    expect(record.mock.calls[0]?.[0].topic).toBe("dayStory");
  } finally {
    vi.useRealTimers();
    document.body.replaceChildren();
  }
});
