import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allCharmRefs, charmKey } from "../src/room/bigThreeAvatar";
import { PILOT_SIGNS, ROOM_H, ROOM_W, roomAnchors } from "../src/room/pilot";
import { STANDING_HAND, wearBox, wearPoint } from "../src/room/wearable";
import {
  charmBalance, charmBoxAt, charmIconUrl, charmSpriteUrl, HELD_KEYS, HELD_SHARE, heldBoxAt, heldLayer, heldUrl, LAYERED_HELD, outfitAnchors, outfitUrl,
} from "../src/room/paintedItems";
import { allStatusEntries, statusEntryOfLine } from "../src/status";
import { poseLineFor } from "../src/room/roomData";
import { HELD_STANDING_LINES } from "../src/room/roomCopy";

const pub = (url: string) => path.resolve("public", url.replace(/^\.\//, ""));
const webpSize = (file: string): [number, number] => {
  // VP8L (lossless) header: 14 bits width-1, 14 bits height-1, after the 0x2f signature byte at offset 20.
  const b = readFileSync(file);
  expect(b.toString("ascii", 12, 16), file).toBe("VP8L");
  const bits = b.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
};

describe("Painted storybook items: 36 Rising charms and picker icons", () => {
  it("ships a 256px sprite and a 96px icon for every charmKey(), with a balance point", () => {
    const refs = allCharmRefs();
    expect(refs).toHaveLength(36);
    for (const ref of refs) {
      expect(webpSize(pub(charmSpriteUrl(ref))), charmKey(ref)).toEqual([256, 256]);
      expect(webpSize(pub(charmIconUrl(ref))), charmKey(ref)).toEqual([96, 96]);
      const [bx, by] = charmBalance(ref);
      expect(bx).toBeGreaterThan(90);
      expect(bx).toBeLessThan(170);
      expect(by).toBeGreaterThan(90);
      expect(by).toBeLessThan(170);
    }
    expect(charmSpriteUrl({ sign: 7, variant: 1 })).toBe("./art/items/charms/charm-7.1.webp");
  });

  it("puts the charm's balance point exactly on the charm point", () => {
    for (const ref of allCharmRefs()) {
      const box = charmBoxAt(ref, 500, 300, 66);
      const [bx, by] = charmBalance(ref);
      expect(box.x + (bx * 66) / 256).toBeCloseTo(500, 6);
      expect(box.y + (by * 66) / 256).toBeCloseTo(300, 6);
      expect(box.w).toBe(66);
    }
  });

  it("keeps the flat SVG charm as a fallback in the room and the picker", () => {
    const icons = readFileSync(path.resolve("src/room/paintedIcons.ts"), "utf8");
    expect(icons).toContain("charmIconSvg(ref, look)");
    expect(icons).toContain('img.loading = "lazy"');
    const room = readFileSync(path.resolve("src/room/pilotRoom.ts"), "utf8");
    expect(room).toContain("paintCharmSprite(charmSlot");
    expect(readFileSync(path.resolve("src/room/roomView.ts"), "utf8")).toContain("paintCharmIcon(slot, ref, look)");
  });
});

describe("Painted storybook items: held notebook, mug, lantern and star-phone", () => {
  it("ships all four 384px held items", () => {
    for (const key of HELD_KEYS) expect(webpSize(pub(heldUrl(key))), key).toEqual([384, 384]);
  });

  it("draws the new three only in the standing pose; the busy sprites already paint the notebook", () => {
    expect(LAYERED_HELD).toEqual(["mug", "lantern", "star-phone"]);
    expect(heldLayer("notebook", "busy")).toBe(false);
    expect(heldLayer("notebook", "standing")).toBe(false);
    expect(heldLayer(null, "standing")).toBe(false);
    for (const key of LAYERED_HELD) {
      expect(heldLayer(key, "standing")).toBe(true);
      for (const pose of ["busy", "late", "asleep"] as const) expect(heldLayer(key, pose)).toBe(false);
    }
  });

  it("puts each item in the lowered hand, inside the room and on the sprite's left side", () => {
    for (const moon of PILOT_SIGNS) for (const room of PILOT_SIGNS) for (const key of LAYERED_HELD) {
      const sun = PILOT_SIGNS[(PILOT_SIGNS.indexOf(moon) + 5) % 12]!;
      const sprite = wearBox(moon, "standing", sun, room);
      const box = heldBoxAt(key, ...wearPoint(moon, "standing", sun, room, STANDING_HAND), roomAnchors(room).height * HELD_SHARE);
      const gx = box.x + box.w / 2, gy = box.y + box.h / 2;
      expect(gx, moon + "/" + room).toBeGreaterThan(sprite.x - box.w * 0.2);
      expect(gx).toBeLessThan(sprite.x + sprite.w * 0.3);
      expect(gy).toBeGreaterThan(sprite.y + sprite.h * 0.55);
      expect(gy).toBeLessThan(sprite.y + sprite.h * 0.85);
      expect(box.x).toBeGreaterThan(-box.w);
      expect(box.y + box.h).toBeLessThan(ROOM_H + 1);
      expect(box.x).toBeLessThan(ROOM_W);
    }
  });

  it("gives the mug, lantern and star-phone a status line that says so, and old wording still finds them", () => {
    const by = (held: string) => allStatusEntries().filter((e) => e.held === held);
    expect(by("mug").map((e) => e.text)).toEqual(["On the step with a warm mug, watching the tide come in"]);
    expect(by("lantern").map((e) => e.text)).toEqual(["Lantern low, listening to the weather"]);
    expect(by("star-phone").map((e) => e.text)).toEqual(["Telling the day to a friend on the star-phone"]);
    expect(statusEntryOfLine("On the step, watching the tide come in.")?.held).toBe("mug");
    expect(statusEntryOfLine("Lamp low, listening to the weather")?.held).toBe("lantern");
    expect(statusEntryOfLine("Telling the day back to the window")?.held).toBe("star-phone");
    expect(statusEntryOfLine("Telling the day to a friend on the star-phone")?.presence).toBe("home");
  });

  it("says what is in their hand", () => {
    const line = (held: "mug" | "lantern" | "star-phone") => poseLineFor("Nyx", { pose: "standing", posture: "relaxed", idleSpeed: 1, held });
    expect(line("mug")).toContain("with a warm mug");
    expect(line("lantern")).toContain("a lantern in hand");
    expect(line("star-phone")).toContain("star-phone in hand");
    expect(Object.keys(HELD_STANDING_LINES).sort()).toEqual(["lantern", "mug", "star-phone"]);
  });
});

describe("Painted storybook items: 12 Sun-sign standing outfits", () => {
  it("ships all twelve 265x281 outfits with the wave 1 anchors", () => {
    for (const sun of PILOT_SIGNS) {
      expect(webpSize(pub(outfitUrl(sun))), sun).toEqual([265, 281]);
      const a = outfitAnchors(sun);
      expect(a.headAnchor[1]).toBe(48);
      expect(a.footAnchor).toEqual([87, 275]);
      expect(a.charmAnchor).toEqual([210, 24]);
      expect(a.headScale).toBe(1);
      expect(a.headAnchor[0]).toBeGreaterThanOrEqual(91);
      expect(a.headAnchor[0]).toBeLessThanOrEqual(112.5);
    }
    expect(outfitAnchors("leo").headAnchor[0]).toBe(91);
    expect(outfitAnchors("capricorn").headAnchor[0]).toBe(108);
    expect(outfitAnchors("aquarius").headOffsetY).toBe(8);
    expect(outfitAnchors("aries").headOffsetY).toBe(0);
  });

  it("wears the layered Starling as the room companion and loads items lazily", () => {
    const room = readFileSync(path.resolve("src/room/pilotRoom.ts"), "utf8");
    expect(room).toContain("wearableSprite(moonSign, pose, sun)");
    expect(room).not.toContain("dressedSprite");
    expect(room).not.toContain("outfitUrl");
    for (const file of ["src/app.ts", "src/main.ts"]) expect(readFileSync(path.resolve(file), "utf8")).not.toMatch(/paintedItems|paintedIcons|items\.json/);
    expect(existsSync(path.resolve("public/art/items/outfits/outfit-leo-standing.webp"))).toBe(true);
    expect(statSync(path.resolve("src/room/art/items.json")).size).toBeLessThan(12_000);
  });
});
