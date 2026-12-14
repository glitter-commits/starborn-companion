// @ts-nocheck
/** Wearable Starlings: Sun-sign outfits for standing, busy and late, Moon heads, front collars, chin shadow, asleep PJs. */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PILOT_SIGNS, SPRITE_POSES, roomAnchors } from "../src/room/pilot";
import { CHIN_SHADOW, charmAnchor, charmSide, WEAR_POSES, chinShadowAlpha, collarFrontUrl, headData, headRotDeg, headUrl, outfitPose, wearBox, wearFiles, wearLayout, wearOutfitUrl } from "../src/room/wearable";
import { AVATAR_KEY, loadAvatarPrefs } from "../src/room/avatarStore";
import wearableJson from "../src/room/art/wearable.json";

const pub = (url: string) => path.resolve("public", url.replace(/^\.\//, ""));
function webpSize(file: string): [number, number] {
  const b = readFileSync(file);
  const kind = b.toString("ascii", 12, 16);
  if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === "VP8L") { const bits = b.readUInt32LE(21); return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe("wearable Starling art pack", () => {
  it("ships 36 outfits, 36 same-canvas collar strips and 24 heads, matching the manifest sizes", () => {
    expect(readdirSync(path.resolve("public/art/items/outfits")).length).toBe(36);
    expect(readdirSync(path.resolve("public/art/items/collars")).length).toBe(36);
    expect(readdirSync(path.resolve("public/art/items/heads")).length).toBe(24);
    for (const sun of PILOT_SIGNS) for (const pose of WEAR_POSES) {
      const o = outfitPose(sun, pose);
      expect(webpSize(pub(wearOutfitUrl(sun, pose))), sun + " " + pose).toEqual([...o.size]);
      expect(webpSize(pub(collarFrontUrl(sun, pose))), sun + " " + pose + " collar").toEqual([...o.size]);
      expect(o.headAnchor[0]).toBeGreaterThan(0);
      expect(o.headAnchor[0]).toBeLessThan(o.size[0]);
      expect(o.footAnchor[1]).toBeGreaterThan(o.size[1] * 0.85);
    }
    for (const moon of PILOT_SIGNS) {
      const h = headData(moon);
      expect(webpSize(pub(headUrl(moon, false))), moon).toEqual([...h.size]);
      expect(webpSize(pub(headUrl(moon, true))), moon + " asleep").toEqual([...h.size]);
      expect(h.scale).toBe(1);
    }
    expect(existsSync(pub("./art/items/pj-body/body-asleep.webp"))).toBe(true);
    expect(webpSize(pub("./art/items/pj-body/body-asleep-mask.webp"))).toEqual(webpSize(pub("./art/items/pj-body/body-asleep.webp")));
  });

  it("pairs every outfit pose with its own collar strip, and asleep with none", () => {
    expect(collarFrontUrl("gemini", "standing")).toBe("./art/items/collars/collar-front-gemini.webp");
    expect(collarFrontUrl("gemini", "busy")).toBe("./art/items/collars/collar-front-gemini-busy.webp");
    expect(collarFrontUrl("gemini", "late")).toBe("./art/items/collars/collar-front-gemini-late.webp");
    expect(wearFiles("leo", "asleep", "aries").collar).toBeNull();
    expect(wearFiles("leo", "asleep", "aries").head).toBe("./art/items/heads/head-leo-asleep.webp");
  });

  it("uses the agreed head tilt per pose and the chin shadow spec", () => {
    expect(SPRITE_POSES.map(headRotDeg)).toEqual([0, -5, 6, -10]);
    expect(CHIN_SHADOW).toEqual({ color: "#150c1f", opacity: 0.42, offset: [0, 4], blur: 5 });
    expect(wearableJson.drawOrder).toEqual(["outfit", "chinShadow", "head", "collarFront"]);
  });

  it("lays out all 12 x 12 Moon x Sun combos in all 4 poses without cropping, feet on the room's foot point", () => {
    for (const moon of PILOT_SIGNS) for (const sun of PILOT_SIGNS) {
      const ref = wearBox(moon, "standing", sun, "leo");
      for (const pose of SPRITE_POSES) {
        const lay = wearLayout(moon, pose, sun);
        expect(lay.body.x).toBeGreaterThanOrEqual(0);
        expect(lay.body.y).toBeGreaterThanOrEqual(0);
        expect(lay.body.x + lay.body.w).toBeLessThanOrEqual(lay.w);
        expect(lay.body.y + lay.body.h).toBeLessThanOrEqual(lay.h);
        // The neck point sits inside the body, near its top, so the head is seated on the collar.
        expect(lay.neck[1] - lay.body.y).toBeLessThan(lay.body.h * 0.3);
        expect(lay.neck[0]).toBeGreaterThan(lay.body.x);
        expect(lay.neck[0]).toBeLessThan(lay.body.x + lay.body.w);
        const box = wearBox(moon, pose, sun, "leo");
        expect(box.k, moon + sun + pose).toBeCloseTo(ref.k, 9);
        expect(box.y + lay.foot[1] * box.k).toBeCloseTo(roomAnchors("leo").foot.y + 4, 6);
        expect(box.x + lay.foot[0] * box.k).toBeCloseTo(roomAnchors("leo").foot.x, 6);
      }
      // The standing composite is exactly the room's companion height from head top to boots.
      expect(wearLayout(moon, "standing", sun).foot[1] * ref.k).toBeCloseTo(280, 6);
    }
  });

  it("keeps the chin shadow inside the outfit's alpha", () => {
    const w = 40, h = 40;
    const head = new Uint8ClampedArray(w * h), body = new Uint8ClampedArray(w * h);
    for (let y = 0; y < 22; y += 1) for (let x = 8; x < 32; x += 1) head[y * w + x] = 255;
    for (let y = 18; y < 40; y += 1) for (let x = 12; x < 28; x += 1) body[y * w + x] = 255;
    const s = chinShadowAlpha(head, body, w, h);
    let inside = 0;
    for (let i = 0; i < s.length; i += 1) {
      if (body[i] === 0) expect(s[i]).toBe(0);
      else inside = Math.max(inside, s[i]);
    }
    expect(inside).toBeGreaterThan(40);
    expect(inside).toBeLessThanOrEqual(Math.round(255 * 0.42) + 1);
    // Offset (0, 4): just under the head's bottom edge it is still shaded.
    expect(s[24 * w + 20]).toBeGreaterThan(0);
  });
});

describe("wearable Starlings in the room and saved prefs", () => {
  it("wears the Sun outfit for every saved body choice and old saves still load", () => {
    const store = new Map<string, string>();
    const ls = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
    store.set(AVATAR_KEY, JSON.stringify({ version: 1, shades: {}, charms: {}, bodyMode: "minimal", headMode: "animal" }));
    expect(loadAvatarPrefs(ls).bodyMode).toBe("minimal");
    store.set(AVATAR_KEY, "{not json");
    expect(loadAvatarPrefs(ls).bodyMode).toBe("outfit");
    const room = readFileSync(path.resolve("src/room/pilotRoom.ts"), "utf8");
    expect(room).toContain("wearableSprite(moonSign, pose, sun)");
    expect(room).not.toMatch(/dressedSprite|spriteBox|bodyMode !== "minimal"/);
    const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");
    expect(view).toContain("wearableSprite(headSignOf(liveLook()), previewPose, bodyIndex())");
  });
});

describe("per-pose Rising charm anchors", () => {
  it("has one charm anchor per pose in wearable.json", () => {
    expect(Object.keys(wearableJson.charmAnchors).sort()).toEqual(["asleep", "busy", "late", "standing"]);
    expect(wearableJson.charmAnchors.standing).toEqual({ from: "outfit", point: [210, 24] });
    expect(wearableJson.charmAnchors.late.from).toBe("head");
    expect(wearableJson.charmAnchors.late.offset[0]).toBeLessThan(0);
    expect(wearableJson.charmAnchors.late.offset).toEqual([-190, 40]);
  });

  it("floats the late charm by the shoulder opposite the lantern, on the left of the body, for every Sun outfit", () => {
    for (const sun of PILOT_SIGNS) {
      const late = charmAnchor(sun, "late");
      const o = outfitPose(sun, "late");
      expect(charmSide(sun, "late"), sun).toBe(-1);
      expect(late[0], sun).toBeLessThan(o.headAnchor[0] - 120);
      // The lantern hangs from the raised hand on the right, well to the right of the head anchor.
      expect(late[0], sun).toBeLessThan(o.footAnchor[0]);
      for (const pose of ["standing", "busy"] as const) expect(charmSide(sun, pose), sun + " " + pose).toBe(1);
      expect(charmAnchor(sun, "busy")[0]).toBeGreaterThan(outfitPose(sun, "busy").headAnchor[0]);
    }
  });

  it("keeps the standing charm on the raised palm and puts every anchor inside the room", () => {
    for (const sun of PILOT_SIGNS) expect(charmAnchor(sun, "standing")).toEqual([210, 24]);
    for (const sun of PILOT_SIGNS) for (const pose of SPRITE_POSES) {
      const a = charmAnchor(sun, pose);
      expect(Number.isFinite(a[0]) && Number.isFinite(a[1]), sun + " " + pose).toBe(true);
    }
    const room = readFileSync(path.resolve("src/room/pilotRoom.ts"), "utf8");
    expect(room).toContain("charmAnchor(sunName, pose)");
    expect(room).not.toContain("box.w * 0.92");
  });
});

  it("keeps the late charm at shoulder height, level with the collar and just outside the left sleeve", () => {
    for (const sun of PILOT_SIGNS) {
      const late = charmAnchor(sun, "late");
      const o = outfitPose(sun, "late");
      // Shoulder / collar level: well above the old hip-height anchor (offset y 88), a little below the head anchor.
      const dy = late[1] - o.headAnchor[1];
      expect(dy, sun).toBeGreaterThanOrEqual(30);
      expect(dy, sun).toBeLessThanOrEqual(50);
      // Just outside the left sleeve: left of the head anchor by more than a shoulder's width, inside the outfit canvas.
      expect(o.headAnchor[0] - late[0], sun).toBeGreaterThanOrEqual(170);
      expect(late[0], sun).toBeGreaterThan(-110);
    }
    // The charm glow is one CSS rule on the painted charm, shared by every pose, so late gets the same soft gold glow.
    const css = readFileSync(path.resolve("src/style.css"), "utf8");
    expect(css).toContain("img.pr-charm-painted { display: block; width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 0 0.5cqw rgba(255, 214, 140, 0.55)); }");
    expect(css).not.toMatch(/data-pose="late"[^{]*\.pr-(sprite-charm|charm-painted)/);
  });

describe("head and body alignment", () => {
  // Each head's neckAnchor x is the middle of that head's chin, so the chin sits on the outfit's collar centre.
  const NECK_X = { aries: 118, taurus: 122, gemini: 100, cancer: 118, leo: 120, virgo: 124, libra: 120, scorpio: 123, sagittarius: 112, capricorn: 128, aquarius: 117, pisces: 122 };
  // Standing headAnchor x is the centre of that outfit's collar opening.
  const STANDING_X = { aries: 104, taurus: 104, gemini: 104, cancer: 101, leo: 91, virgo: 99, libra: 106, scorpio: 102, sagittarius: 94, capricorn: 108, aquarius: 110, pisces: 128 };

  it("keeps each head's neck point on the middle of its chin", () => {
    for (const sign of PILOT_SIGNS) expect(headData(sign).neckAnchor[0], sign).toBe(NECK_X[sign]);
    // The Sagittarius horse sits a little lower on the collar: neckAnchor y 222 instead of 229.
    expect(headData("sagittarius").neckAnchor).toEqual([112, 222]);
  });

  it("keeps each standing outfit's head point on the centre of its collar, including Aquarius and Pisces", () => {
    for (const sign of PILOT_SIGNS) expect(outfitPose(sign, "standing").headAnchor[0], sign).toBe(STANDING_X[sign]);
  });

  it("puts every head's neck point on every body's head point, in every pose", () => {
    for (const head of PILOT_SIGNS) for (const body of PILOT_SIGNS) for (const pose of SPRITE_POSES) {
      const lay = wearLayout(head, pose, body);
      // The head is drawn so its neckAnchor lands on lay.neck, which is the body's head anchor.
      const anchor = pose === "asleep" ? wearableJson.asleepBody.headAnchor : [outfitPose(body, pose).headAnchor[0] + outfitPose(body, pose).nudge[0], outfitPose(body, pose).headAnchor[1] + outfitPose(body, pose).nudge[1]];
      expect(lay.neck[0] - lay.body.x, head + "/" + body + " " + pose).toBe(anchor[0]);
      expect(lay.neck[1] - lay.body.y, head + "/" + body + " " + pose).toBe(anchor[1]);
      // Where the head's chin middle ends up, relative to the body's head point, is zero for every combination.
      const chinShift = headData(head).neckAnchor[0] - lay.neckAnchor[0];
      expect(chinShift, head + "/" + body + " " + pose).toBe(0);
    }
  });
});
