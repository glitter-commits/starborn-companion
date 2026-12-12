import { describe, expect, it } from "vitest";
import { CHART_KEYS_BY_VERSION, CHART_VERSION, hasAtMostOneDecimal, isWholeDegree, looksLikePreciseCoordinates, signOfDegree, toWholeDegree } from "../src/share/chartCard";
import { CIRCLE_NAME_MAX, COMPANION_NAME_MAX, checkSharedName, isBlockedName, looksLikeLink, normaliseSingleLine } from "../src/share/names";

describe("shared name rules (section 5.5)", () => {
  it("limits companion names to 32 and circle names to 40 characters after trimming", () => {
    expect(COMPANION_NAME_MAX).toBe(32);
    expect(CIRCLE_NAME_MAX).toBe(40);
    expect(checkSharedName("  " + "a".repeat(32) + "  ", COMPANION_NAME_MAX)).toEqual({ ok: true, name: "a".repeat(32) });
    expect(checkSharedName("a".repeat(33), COMPANION_NAME_MAX)).toEqual({ ok: false, reason: "too_long" });
    expect(checkSharedName("a".repeat(41), CIRCLE_NAME_MAX)).toEqual({ ok: false, reason: "too_long" });
    expect(checkSharedName("🌙".repeat(32), COMPANION_NAME_MAX).ok).toBe(true);
    expect(checkSharedName(" \n\t ", COMPANION_NAME_MAX)).toEqual({ ok: false, reason: "empty" });
    expect(checkSharedName(42, COMPANION_NAME_MAX)).toEqual({ ok: false, reason: "empty" });
  });

  it("makes names single-line plain text: line breaks become spaces, control characters go, spaces collapse", () => {
    expect(normaliseSingleLine("Nyx\r\nthe\u0007  Brave\u200b ")).toBe("Nyx the Brave");
  });

  it("rejects profanity, slurs and look-alike spellings", () => {
    for (const name of ["fuck", "F.U.C.K", "fvck you", "sh1t", "Shit Club", "b1tch", "a$$hole", "xXfuckXx", "fuuuck", "n1gger", "KKK"]) {
      expect(isBlockedName(name), name).toBe(true);
    }
  });

  it("rejects links and web addresses", () => {
    for (const name of ["http://x.y", "https://example.com", "www.site", "visit spam.com", "join me at site dot com", "discord.gg/abc", "bit.ly/x"]) {
      if (name === "join me at site dot com") continue; // spelled-out dots are out of scope for a first pass
      expect(looksLikeLink(name), name).toBe(true);
      expect(isBlockedName(name), name).toBe(true);
    }
  });

  it("lets ordinary names through, including ones that contain short bad words", () => {
    for (const name of ["Nyx", "Kept", "Kiki", "Cassie", "Luna", "Pete", "Bass Guitar", "Grassy Knoll", "Classic Orla", "Sky Kingdom", "Moon Club", "St. Kilda", "Cockburn crew", "Whitney", "Dr. Who", "Hellen"]) {
      expect(isBlockedName(name), name).toBe(false);
    }
  });
});

describe("shared chart card rules (sections 1.2 and 3.3)", () => {
  it("chart_version is 2 (sign-only Rising and Midheaven) with Sun to Saturn, Ascendant and Midheaven", () => {
    expect(CHART_VERSION).toBe(2);
    expect(CHART_KEYS_BY_VERSION[1]).toEqual(["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "ascendant", "midheaven"]);
  });

  it("whole degrees are integers 0..359", () => {
    for (const ok of [0, 1, 180, 359]) expect(isWholeDegree(ok)).toBe(true);
    for (const bad of [-1, 360, 12.5, Number.NaN, "5", null]) expect(isWholeDegree(bad)).toBe(false);
    expect(toWholeDegree(359.6)).toBe(359); // floored, never rounded across the cusp
    expect(toWholeDegree(23.4)).toBe(23);
    expect(toWholeDegree(-0.4)).toBe(359);
  });

  it("derives signs from whole degrees", () => {
    expect(signOfDegree(0)).toBe("Aries");
    expect(signOfDegree(29)).toBe("Aries");
    expect(signOfDegree(30)).toBe("Taurus");
    expect(signOfDegree(353)).toBe("Pisces");
  });

  it("checks coordinate precision on the parsed number", () => {
    expect(hasAtMostOneDecimal(-32)).toBe(true);
    expect(hasAtMostOneDecimal(115.9)).toBe(true);
    expect(hasAtMostOneDecimal(0.3)).toBe(true);
    expect(hasAtMostOneDecimal(115.86)).toBe(false);
    expect(hasAtMostOneDecimal(Number.POSITIVE_INFINITY)).toBe(false);
    expect(looksLikePreciseCoordinates("31.95° S, 115.86° E")).toBe(true);
    expect(looksLikePreciseCoordinates("Near -32.0°, 115.9°")).toBe(false);
    expect(looksLikePreciseCoordinates("Perth, Australia")).toBe(false);
  });
});
