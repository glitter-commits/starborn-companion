import { describe, expect, it } from "vitest";
import { LISTENING } from "../src/call/lineParts";
import { renderLine } from "../src/call/lineRender";
import { validateVoiceRequest } from "../server/voice";
import { spokenText } from "../src/call/callSpeech";

describe("listening lines use the server voice", () => {
  it("every listening line is a template the server can rebuild word for word", () => {
    Object.values(LISTENING).forEach((line, index) => {
      const spec = { segs: [{ id: "p.listening." + index }] };
      expect(renderLine(spec)).toEqual({ ok: true, text: spokenText(line) });
      expect(validateVoiceRequest({ voice: "ara", line: spec }).ok).toBe(true);
    });
  });

  it("an unknown listening id is still refused", () => {
    expect(renderLine({ segs: [{ id: "p.listening.99" }] })).toEqual({ ok: false, error: "unknown_line" });
  });
});
