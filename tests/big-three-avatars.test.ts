// @ts-nocheck
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { castChart } from "../src/chart";
import { AVATAR_KEY, DEFAULT_SHADES, emptyPrefs, loadAvatarPrefs, loadAvatarShades, saveAvatarPrefs, saveAvatarShades } from "../src/room/avatarStore";
import {
  allCharmRefs, allParts, AVATAR_FIXED, avatarParts, avatarSignature, CHARM_AT, CHARM_COUNT, charmKey, charmName, CHARMS, charmOf,
  ELEMENT_SHADES, elementOfSign, parseCharmKey, roleHex, SIGN_ELEMENT,
} from "../src/room/bigThreeAvatar";
import { Box3, Group } from "three";
import { addParts } from "../src/room/avatarMesh";
import { avatarFlat, charmIconSvg, roomSvg } from "../src/room/fallback2d";
import { partHex, SIGN_NAMES } from "../src/room/bigThreeAvatar";
import { allRoomLines } from "../src/room/roomCopy";
import { roomScene } from "../src/room/roomData";
import { ROSTER_KEY, saveRoster } from "../src/storage";
import { CALL_KEY } from "../src/call/callStore";
import { PHONE_KEY } from "../src/phone/phoneStore";

const perth = { label: "Perth, Australia", lat: -31.9505, lon: 115.8605, tz: "Australia/Perth" };
const natal = castChart(new Date("2001-06-15T03:00:00.000Z"), perth.lat, perth.lon);
const SIGIL = '<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="40"/></svg>';
const BANNED = /miss you|missed you|\bsad\b|come back|don't leave|do not leave|\bstreak\b|\bdecay\b|abandoned|\blonely\b|\bugly\b|\bfat\b|\bskinny\b|\bstupid\b|\bhate\b|\bworthless\b|\bpathetic\b|you were gone|while you were away|\bmissed\b|\bunread\b|\boverdue\b|waiting for you|catch up/i;
const ILANDS = /Where Worlds Meet|World We Share/i;
const HEX = /^#[0-9a-f]{6}$/;

function input(overrides = {}) {
  return { name: "Nyx", natal, band: "morning", statusElement: "earth", status: "Arguing with the kettle, gently", moodNote: "", goal: "Grow a garden", goalStep: 1, gossipToday: false, ...overrides };
}
const memory = () => {
  const map = new Map();
  return { map, store: { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => void map.set(key, value) } };
};
const look = (sun, moon, rising, shades = DEFAULT_SHADES) => ({ sun, moon, rising, shades: { ...shades } });

describe("Big Three avatar: 12 signs each", () => {
  it("gives every Sun, Moon and Rising sign its own part list", () => {
    const bodies = new Set();
    const crests = new Set();
    const charms = new Set();
    for (let sign = 0; sign < 12; sign += 1) {
      const parts = avatarParts(look(sign, sign, sign));
      expect(parts.body.length, "body " + sign).toBeGreaterThan(0);
      expect(parts.crest.length, "crest " + sign).toBeGreaterThan(0);
      expect(parts.charm.length, "charm " + sign).toBeGreaterThan(0);
      bodies.add(JSON.stringify(parts.body));
      crests.add(JSON.stringify(parts.crest));
      charms.add(JSON.stringify(parts.charm));
    }
    expect(bodies.size).toBe(12);
    expect(crests.size).toBe(12);
    expect(charms.size).toBe(12);
  });

  it("gives the four element auras a shoulder halo and a ground ring each", () => {
    const halos = new Set();
    const grounds = new Set();
    for (let sign = 0; sign < 12; sign += 1) {
      const parts = avatarParts(look(0, 0, sign));
      expect(parts.halo.length).toBeGreaterThan(0);
      expect(parts.ground.length).toBeGreaterThan(0);
      halos.add(JSON.stringify(parts.halo));
      grounds.add(JSON.stringify(parts.ground));
      // Same element, same aura.
      const twin = avatarParts(look(0, 0, (sign + 4) % 12));
      expect(JSON.stringify(twin.halo)).toBe(JSON.stringify(parts.halo));
      expect(JSON.stringify(twin.ground)).toBe(JSON.stringify(parts.ground));
    }
    expect(halos.size).toBe(4);
    expect(grounds.size).toBe(4);
  });

  it("makes all 1,728 Sun x Moon x Rising companions different", () => {
    const seen = new Set();
    for (let sun = 0; sun < 12; sun += 1) for (let moon = 0; moon < 12; moon += 1) for (let rising = 0; rising < 12; rising += 1) seen.add(avatarSignature(look(sun, moon, rising)));
    expect(seen.size).toBe(1728);
  });

  it("only uses built-in shapes with finite numbers, and a sensible triangle budget", () => {
    const shapes = new Set(["box", "cyl", "sphere", "cone", "torus", "ico"]);
    for (let sign = 0; sign < 12; sign += 1) {
      const parts = allParts(avatarParts(look(sign, (sign + 5) % 12, (sign + 7) % 12)));
      expect(parts.length).toBeLessThan(120);
      for (const part of parts) {
        expect(shapes.has(part.shape)).toBe(true);
        for (const n of [...part.size, ...part.scale, ...part.pos, ...part.quat, part.emit, part.seg]) expect(Number.isFinite(n)).toBe(true);
        expect(Math.hypot(...part.quat)).toBeCloseTo(1, 4);
        expect(["sun", "moon", "rising", "gold", "goldLight", "ink", "line", "eye", "nose", "water"]).toContain(part.role);
        // The avatar stays in a sane box: nothing floats off to the side or underground.
        expect(Math.abs(part.pos[0])).toBeLessThan(1.1);
        expect(part.pos[1]).toBeGreaterThan(-0.05);
        expect(part.pos[1]).toBeLessThan(2.1);
        expect(Math.abs(part.pos[2])).toBeLessThan(1.1);
      }
    }
  });

  it("keeps the A+B Hybrid proportions: mid height, glossy dark eyes with a white catchlight", () => {
    const core = avatarParts(look(0, 0, 0)).core;
    const head = core.find((part) => part.shape === "sphere" && part.size[0] > 0.2);
    expect(head.pos[1]).toBeCloseTo(1.44, 2);
    const eyes = core.filter((part) => part.role === "eye");
    const lights = core.filter((part) => part.role === "ink");
    expect(eyes).toHaveLength(2);
    expect(lights).toHaveLength(2);
    for (const light of lights) expect(light.emit).toBeGreaterThan(0);
    // Eyes sit on the front of the face (+z in the app's axes).
    for (const eye of eyes) expect(eye.pos[2]).toBeGreaterThan(0.2);
  });

  it("puts the halo behind the shoulders, the ground ring at the feet and the charm beside the right hand", () => {
    const parts = avatarParts(look(0, 0, 0));
    for (const part of parts.halo) expect(part.pos[2]).toBeLessThan(0);
    for (const part of parts.ground) expect(part.pos[1]).toBeLessThan(0.4);
    for (const part of parts.charm) {
      expect(part.pos[0]).toBeGreaterThan(0.4);
      expect(part.pos[1]).toBeGreaterThan(0.5);
    }
  });
});

describe("Big Three avatar: colours and the 3-shade picker", () => {
  it("has exactly 3 valid shades per element, with the locked defaults first", () => {
    for (const element of ["fire", "earth", "air", "water"]) {
      expect(ELEMENT_SHADES[element]).toHaveLength(3);
      for (const shade of ELEMENT_SHADES[element]) expect(shade.hex).toMatch(HEX);
      expect(new Set(ELEMENT_SHADES[element].map((s) => s.hex)).size).toBe(3);
    }
    expect(ELEMENT_SHADES.fire.map((s) => [s.name, s.hex])).toEqual([["Coral", "#e86a58"], ["Pink", "#f26ca7"], ["Peach", "#f59b8e"]]);
    expect(ELEMENT_SHADES.air.map((s) => [s.name, s.hex])).toEqual([["Periwinkle", "#9fa8ff"], ["Purple", "#a978ff"], ["Lilac", "#c9b8ff"]]);
    expect(ELEMENT_SHADES.water.map((s) => [s.name, s.hex])).toEqual([["Aqua", "#38b6e6"], ["Blue", "#3fa7f5"], ["Sky", "#7fd4f5"]]);
    expect(ELEMENT_SHADES.earth.map((s) => [s.name, s.hex])).toEqual([["Jade", "#3db88c"], ["Green", "#3dd18a"], ["Mint", "#7dd8b8"]]);
    expect(AVATAR_FIXED.gold).toBe("#f2cb72");
    expect(AVATAR_FIXED.goldLight).toBe("#f7df9c");
    expect(AVATAR_FIXED.ink).toBe("#f4f6ff");
    expect(DEFAULT_SHADES).toEqual({ fire: 0, earth: 0, air: 0, water: 0 });
  });

  it("maps signs to elements in zodiac order", () => {
    expect(SIGN_ELEMENT).toEqual(["fire", "earth", "air", "water", "fire", "earth", "air", "water", "fire", "earth", "air", "water"]);
    expect(elementOfSign(0)).toBe("fire");
    expect(elementOfSign(11)).toBe("water");
  });

  it("colours the body by Sun, the crest and scarf by Moon, and the aura and charm by Rising", () => {
    // Aries Sun (fire), Cancer Moon (water), Libra Rising (air).
    const l = look(0, 3, 6, { fire: 1, water: 2, air: 0, earth: 0 });
    expect(roleHex("sun", l)).toBe("#f26ca7");
    expect(roleHex("moon", l)).toBe("#7fd4f5");
    expect(roleHex("rising", l)).toBe("#9fa8ff");
    expect(roleHex("gold", l)).toBe("#f2cb72");
    expect(avatarSignature(l)).not.toBe(avatarSignature(look(0, 3, 6)));
    // The same companion in a different shade has the same shapes, only colours change.
    expect(JSON.stringify(avatarParts(l))).toBe(JSON.stringify(avatarParts(look(0, 3, 6))));
  });

  it("saves and restores shade picks in starborn.avatar.v1 without touching any other save", () => {
    const { map, store } = memory();
    saveRoster(store, { list: [], currentId: null });
    map.set(PHONE_KEY, '{"x":1}');
    map.set(CALL_KEY, '{"y":2}');
    const others = new Map(map);
    expect(loadAvatarShades(store)).toEqual(DEFAULT_SHADES);
    expect(saveAvatarShades(store, { fire: 2, earth: 1, air: 0, water: 2 })).toBe(true);
    expect(AVATAR_KEY).toBe("starborn.avatar.v1");
    expect(loadAvatarShades(store)).toEqual({ fire: 2, earth: 1, air: 0, water: 2 });
    for (const [key, value] of others) expect(map.get(key), key).toBe(value);
    expect([...map.keys()].sort()).toEqual([AVATAR_KEY, CALL_KEY, PHONE_KEY, ROSTER_KEY].sort());
    expect(map.get(ROSTER_KEY)).toBe(others.get(ROSTER_KEY));
  });

  it("falls back to defaults for broken, unknown or out-of-range saves", () => {
    const { map, store } = memory();
    for (const raw of ["not json", "null", "[]", '{"version":2,"shades":{"fire":1}}', '{"version":1}', '{"version":1,"shades":5}']) {
      map.set(AVATAR_KEY, raw);
      expect(loadAvatarShades(store), raw).toEqual(DEFAULT_SHADES);
    }
    map.set(AVATAR_KEY, '{"version":1,"shades":{"fire":7,"earth":1,"air":"x","water":-1}}');
    expect(loadAvatarShades(store)).toEqual({ fire: 0, earth: 1, air: 0, water: 0 });
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(loadAvatarShades(blocked)).toEqual(DEFAULT_SHADES);
    expect(saveAvatarShades(blocked, DEFAULT_SHADES)).toBe(false);
  });

  it("hands the chosen shades to the room scene, and defaults when none are given", () => {
    expect(roomScene(input()).look.shades).toEqual(DEFAULT_SHADES);
    const picked = { fire: 1, earth: 2, air: 1, water: 2 };
    const scene = roomScene(input({ shades: picked }));
    expect(scene.look.shades).toEqual(picked);
    expect(scene.look.sun).toBeGreaterThanOrEqual(0);
    expect(scene.look.sun).toBeLessThan(12);
  });
});

describe("Big Three avatar: room behaviour is kept", () => {
  const flat = (status, extra = {}) => roomSvg(roomScene(input({ status, ...extra })), SIGIL);

  it("hides the avatar completely in the flat view when the status is away", () => {
    const svg = flat("Out on the reef");
    expect(svg).toContain('data-avatar="away"');
    expect(svg).not.toContain("avatar-figure");
    expect(svg).not.toContain("avatar-aura");
    expect(svg).not.toContain("held-prop");
    expect(svg).not.toContain('<circle cx="60"');
  });

  it("draws the Big Three companion in the flat view when home, in every pose", () => {
    for (const [status, pose] of [["Arguing with the kettle, gently", "busy"], ["Asleep under the heavy blanket", "asleep"], ["Up too late, rearranging one sentence", "late"], ["Lighting the room like it is a stage", "standing"]]) {
      const scene = roomScene(input({ status }));
      const svg = roomSvg(scene, SIGIL);
      if (scene.avatarVisible) {
        expect(svg).toContain("avatar-figure");
        expect(svg).toContain("avatar-aura");
        expect(svg).toContain('<circle cx="60"');
        expect(svg).toContain(roleHex("sun", scene.look));
        expect(svg).not.toMatch(/NaN|undefined|https?:/);
      }
    }
  });

  it("shows the chosen shade in the flat view straight away", () => {
    const base = roomScene(input({ status: "Lighting the room like it is a stage" }));
    expect(base.avatarVisible).toBe(true);
    const element = elementOfSign(base.look.sun);
    const shades = { ...DEFAULT_SHADES, [element]: 1 };
    const picked = roomSvg(roomScene(input({ status: "Lighting the room like it is a stage", shades })), SIGIL);
    expect(picked).toContain(ELEMENT_SHADES[element][1].hex);
    expect(roomSvg(base, SIGIL)).not.toContain(ELEMENT_SHADES[element][1].hex);
  });

  it("keeps busy + notebook, and busy without one, in the flat view", () => {
    const writing = roomScene(input({ status: "Writing at the window, pausing for the gulls" }));
    expect(writing.avatar).toMatchObject({ pose: "busy", held: "notebook" });
    expect(roomSvg(writing, SIGIL)).toContain('data-held="notebook"');
    const kettle = roomScene(input({ status: "Arguing with the kettle, gently" }));
    expect(kettle.avatar).toMatchObject({ pose: "busy", held: null });
    expect(roomSvg(kettle, SIGIL)).not.toContain("held-prop");
  });

  it("keeps the 3D hooks: away hides figure and aura, notebook is built from the status line, 2D and 3D use one part list", () => {
    const source = readFileSync(path.resolve("src/room/scene3d.ts"), "utf8");
    expect(source).toContain("if (room.avatarVisible) scene.add(figure)");
    expect(source).toContain("if (room.avatarVisible) scene.add(ground)");
    expect(source).toContain("if (room.avatarVisible) scene.add(bed, cover)");
    expect(source).toContain("figure.visible = room.avatarVisible");
    expect(source).toContain('room.avatar.held === "notebook"');
    expect(source).toContain('"held-notebook"');
    expect(source).toContain("avatarParts(look)");
    expect(readFileSync(path.resolve("src/room/fallback2d.ts"), "utf8")).toContain("avatarParts(look)");
    // Built-in geometry only.
    expect(source).not.toMatch(/GLTFLoader|TextureLoader|RGBELoader|\.glb|\.hdr/);
  });

  it("keeps all four poses available through the status lines", () => {
    const poses = new Set();
    for (const status of ["Asleep under the heavy blanket", "Up too late, rearranging one sentence", "Lighting the room like it is a stage", "Arguing with the kettle, gently"]) poses.add(roomScene(input({ status })).avatar.pose);
    expect([...poses].sort()).toEqual(["asleep", "busy", "late", "standing"]);
  });
});

describe("Big Three avatar: wording and saves", () => {
  it("keeps the picker wording free of guilt, missed-item and iLands words", () => {
    for (const line of allRoomLines()) {
      expect(line).not.toMatch(BANNED);
      expect(line).not.toMatch(ILANDS);
    }
    expect(allRoomLines()).toContain("Dress them: colours and charms");
  });

  it("keeps the avatar geometry out of the entry bundle (roomUi imports only the tiny store)", () => {
    const ui = readFileSync(path.resolve("src/room/roomUi.ts"), "utf8");
    expect(ui).toContain('from "./avatarStore"');
    expect(ui).not.toContain("bigThreeAvatar");
    expect(ui).not.toContain("three");
    const store = readFileSync(path.resolve("src/room/avatarStore.ts"), "utf8");
    expect(store).not.toMatch(/from "three"|bigThreeAvatar/);
  });

  it("never writes companion, phone or call saves from the room code", () => {
    for (const file of ["avatarStore.ts", "bigThreeAvatar.ts", "roomView.ts", "roomUi.ts", "scene3d.ts", "fallback2d.ts"]) {
      const text = readFileSync(path.resolve("src/room", file), "utf8");
      expect(text, file).not.toMatch(/saveRoster|ROSTER_KEY|savePhone|PHONE_KEY|saveCall|CALL_KEY/);
    }
  });
});

describe("Big Three avatar: 36 choosable Rising charms", () => {
  const KIMI_LIST = [
    ["Torch spear", "Flame orb", "Spark dagger"], ["Gold coin", "Cut gemstone", "Warm tea mug"], ["Paired orbs", "Twin masks", "Mini paper star"],
    ["Crescent shell", "Glowing pearl", "Moon lantern"], ["Sun disc", "Mini crown", "Star wand"], ["Wheat sheaf", "Herb jar", "Quill and tiny scroll"],
    ["Tiny scales", "Hand mirror", "Blossom charm"], ["Stinger dagger", "Crystal shard", "Potion vial"], ["Arrow", "Compass star", "Mini bow"],
    ["Mountain peak", "Hourglass", "Skeleton key"], ["Water jug", "Lightning bolt", "Mini ringed planet"], ["Two circling fish", "Glowing bubbles", "Tide glass"],
  ];
  const charmOnly = (ref) => avatarParts({ sun: 0, moon: 0, rising: ref.sign, charm: ref }).charm;

  it("lists exactly Kimi's 36 charms, default first", () => {
    expect(CHARM_COUNT).toBe(36);
    expect(CHARMS.map((row) => [...row])).toEqual(KIMI_LIST);
    expect(allCharmRefs()).toHaveLength(36);
    expect(new Set(CHARMS.flat()).size).toBe(36);
  });

  it("resolves all 36 charms to finite, built-in parts beside the right hand", () => {
    const shapes = new Set(["box", "cyl", "sphere", "cone", "torus", "ico"]);
    for (const ref of allCharmRefs()) {
      const parts = charmOnly(ref);
      expect(parts.length, charmName(ref)).toBeGreaterThan(0);
      expect(parts.length, charmName(ref)).toBeLessThan(25);
      for (const part of parts) {
        expect(shapes.has(part.shape)).toBe(true);
        for (const n of [...part.size, ...part.scale, ...part.pos, ...part.quat, part.emit, part.seg]) expect(Number.isFinite(n), charmName(ref)).toBe(true);
        expect(Math.hypot(part.pos[0] - CHARM_AT[0], part.pos[1] - CHARM_AT[1], part.pos[2] - CHARM_AT[2]), charmName(ref)).toBeLessThan(0.6);
      }
    }
  });

  it("gives every charm its own 3D geometry and its own flat icon", () => {
    const geometry = new Set();
    const icons = new Set();
    const l = look(0, 0, 0);
    for (const ref of allCharmRefs()) {
      geometry.add(JSON.stringify(charmOnly(ref)));
      const icon = charmIconSvg(ref, l);
      expect(icon).toContain("<polygon");
      expect(icon).not.toMatch(/NaN|undefined|https?:/);
      icons.add(icon);
    }
    expect(geometry.size).toBe(36);
    expect(icons.size).toBe(36);
  });

  it("defaults every Rising sign to its own first charm", () => {
    for (let rising = 0; rising < 12; rising += 1) {
      expect(charmOf({ rising })).toEqual({ sign: rising, variant: 0 });
      const scene = roomScene(input({ natal: { ...natal, ascendant: rising * 30 + 5 } }));
      expect(scene.look.rising).toBe(rising);
      expect(scene.look.charm).toBeUndefined();
      expect(JSON.stringify(avatarParts(scene.look).charm)).toBe(JSON.stringify(charmOnly({ sign: rising, variant: 0 })));
    }
  });

  it("wears a picked charm and shows it in the flat view, for any of the 36", () => {
    const rising = roomScene(input()).look.rising;
    const base = roomScene(input({ status: "Lighting the room like it is a stage" }));
    for (const ref of allCharmRefs()) {
      const scene = roomScene(input({ status: "Lighting the room like it is a stage", charms: { [rising]: charmKey(ref) } }));
      expect(scene.look.charm).toEqual(ref);
      expect(JSON.stringify(avatarParts(scene.look).charm)).toBe(JSON.stringify(charmOnly(ref)));
      if (ref.sign !== rising || ref.variant !== 0) expect(roomSvg(scene, SIGIL)).not.toBe(roomSvg(base, SIGIL));
    }
    // 36 charms on one companion are 36 different companions.
    const l = (ref) => ({ ...roomScene(input()).look, charm: ref });
    expect(new Set(allCharmRefs().map((ref) => avatarSignature(l(ref)))).size).toBe(36);
  });

  it("saves and restores the charm pick next to the shades in starborn.avatar.v1", () => {
    const { map, store } = memory();
    saveRoster(store, { list: [], currentId: null });
    const roster = map.get(ROSTER_KEY);
    const prefs = emptyPrefs();
    prefs.shades.fire = 1;
    prefs.charms[7] = "7.1";
    prefs.charms[0] = "11.2";
    expect(saveAvatarPrefs(store, prefs)).toBe(true);
    expect(loadAvatarPrefs(store)).toMatchObject({ shades: { fire: 1, earth: 0, air: 0, water: 0 }, charms: { 0: "11.2", 7: "7.1" } });
    expect(loadAvatarShades(store).fire).toBe(1);
    // Saving shades alone keeps the charm picks, and the other saves are untouched.
    saveAvatarShades(store, { fire: 2, earth: 2, air: 2, water: 2 });
    expect(loadAvatarPrefs(store).charms).toEqual({ 0: "11.2", 7: "7.1" });
    expect(map.get(ROSTER_KEY)).toBe(roster);
    expect([...map.keys()].sort()).toEqual([AVATAR_KEY, ROSTER_KEY].sort());
    // Round trip into the scene.
    const restored = loadAvatarPrefs(store);
    const scene = roomScene(input({ shades: restored.shades, charms: restored.charms, natal: { ...natal, ascendant: 7 * 30 + 3 } }));
    expect(scene.look.charm).toEqual({ sign: 7, variant: 1 });
  });

  it("ignores broken or out-of-range charm entries", () => {
    const { map, store } = memory();
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, shades: {}, charms: { 0: "0.3", 1: "12.0", 2: 5, 3: "3.2", 4: "x", 13: "0.0", 5: "5.0" } }));
    expect(loadAvatarPrefs(store).charms).toEqual({ 3: "3.2", 5: "5.0" });
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, charms: [] }));
    expect(loadAvatarPrefs(store).charms).toEqual({});
    expect(parseCharmKey("11.2")).toEqual({ sign: 11, variant: 2 });
    for (const bad of ["12.0", "0.3", "-1.0", "1", "", null, 3, "01.0", "1.0x"]) expect(parseCharmKey(bad), String(bad)).toBeNull();
  });

  it("keeps the charm wording and picker hooks clean", () => {
    for (const line of [...allRoomLines(), ...CHARMS.flat()]) {
      expect(line).not.toMatch(BANNED);
      expect(line).not.toMatch(ILANDS);
    }
    expect(allRoomLines()).toContain("All 36 charms");
    const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");
    expect(view).toContain("CHARM_ALL");
    expect(view).toContain("charm-choice");
  });
});

describe("Big Three avatar: Moon head mode (crest or animal) and Sun body mode (outfit or element colour)", () => {
  const modes = (headMode, bodyMode) => ({ headMode, bodyMode });
  const parts = (sun, moon, rising, mode = {}) => avatarParts({ sun, moon, rising, ...mode });

  it("defaults to the crest and the sign outfit, and the toggles change only the head or the body", () => {
    const base = parts(3, 4, 5);
    expect(JSON.stringify(parts(3, 4, 5, modes("crest", "outfit")))).toBe(JSON.stringify(base));
    const animal = parts(3, 4, 5, modes("animal", "outfit"));
    expect(JSON.stringify(animal.crest)).not.toBe(JSON.stringify(base.crest));
    for (const key of ["core", "body", "halo", "ground", "charm"]) expect(JSON.stringify(animal[key]), key).toBe(JSON.stringify(base[key]));
    const minimal = parts(3, 4, 5, modes("crest", "minimal"));
    expect(JSON.stringify(minimal.body)).not.toBe(JSON.stringify(base.body));
    for (const key of ["core", "crest", "halo", "ground", "charm"]) expect(JSON.stringify(minimal[key]), key).toBe(JSON.stringify(base[key]));
  });

  it("has 12 different literal animal heads, each unlike its crest", () => {
    const animals = new Set();
    for (let sign = 0; sign < 12; sign += 1) {
      const head = parts(0, sign, 0, modes("animal", "outfit")).crest;
      const crest = parts(0, sign, 0).crest;
      expect(head.length, SIGN_NAMES[sign]).toBeGreaterThan(2);
      expect(head.length, SIGN_NAMES[sign]).toBeLessThan(45);
      expect(JSON.stringify(head), SIGN_NAMES[sign]).not.toBe(JSON.stringify(crest));
      animals.add(JSON.stringify(head));
    }
    expect(animals.size).toBe(12);
  });

  it("has 12 different sign outfits, and one clean Element Colour cloak in the Sun shade", () => {
    const outfits = new Set();
    for (let sign = 0; sign < 12; sign += 1) outfits.add(JSON.stringify(parts(sign, 0, 0).body));
    expect(outfits.size).toBe(12);
    const minimalA = JSON.stringify(parts(0, 0, 0, modes("crest", "minimal")).body);
    for (let sign = 1; sign < 12; sign += 1) expect(JSON.stringify(parts(sign, 0, 0, modes("crest", "minimal")).body)).toBe(minimalA);
    const cloak = parts(0, 0, 0, modes("crest", "minimal")).body;
    expect(cloak.length).toBeLessThanOrEqual(3);
    for (const part of cloak) expect(part.role).toBe("sun");
    // It takes the colour of the player's chosen Sun shade.
    const pink = { sun: 0, moon: 0, rising: 0, shades: { ...DEFAULT_SHADES, fire: 1 } };
    expect(partHex(cloak[0], pink)).toBe("#f26ca7");
    expect(partHex(cloak[0], look(0, 0, 0))).toBe("#e86a58");
    expect(partHex(cloak[0], look(1, 0, 0))).toBe("#3db88c");
  });

  it("keeps every companion different in the modes where the sign still shows", () => {
    const outfitAnimal = new Set();
    const outfitCrest = new Set();
    const minimalAnimal = new Set();
    for (let sun = 0; sun < 12; sun += 1) for (let moon = 0; moon < 12; moon += 1) for (let rising = 0; rising < 12; rising += 1) {
      outfitAnimal.add(avatarSignature({ ...look(sun, moon, rising), ...modes("animal", "outfit") }));
      outfitCrest.add(avatarSignature({ ...look(sun, moon, rising), ...modes("crest", "outfit") }));
      minimalAnimal.add(avatarSignature({ ...look(sun, moon, rising), ...modes("animal", "minimal") }));
    }
    expect(outfitAnimal.size).toBe(1728);
    expect(outfitCrest.size).toBe(1728);
    // Element Colour keeps only the Sun's element: 4 x 12 x 12.
    expect(minimalAnimal.size).toBe(576);
  });

  it("builds all 12 animal heads, 12 crests, 12 outfits and the clean cloak as finite 3D meshes", () => {
    const look3 = look(0, 0, 0);
    const check = (list, label) => {
      const group = new Group();
      addParts(group, list, look3);
      expect(group.children.length, label).toBe(list.length);
      const box = new Box3().setFromObject(group);
      for (const n of [...box.min.toArray(), ...box.max.toArray()]) expect(Number.isFinite(n), label).toBe(true);
      // Stays near the figure: not underground, not far off to the side or way above the head.
      expect(box.min.y, label).toBeGreaterThan(-0.1);
      expect(box.max.y, label).toBeLessThan(2.3);
      expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)), label).toBeLessThan(1.1);
      expect(Math.max(Math.abs(box.min.z), Math.abs(box.max.z)), label).toBeLessThan(1.1);
      for (const mesh of group.children) {
        const position = mesh.geometry.getAttribute("position");
        expect(position.count, label).toBeGreaterThan(0);
        for (let i = 0; i < position.array.length; i += 1) if (!Number.isFinite(position.array[i])) throw new Error(label + ": NaN vertex");
      }
    };
    for (let sign = 0; sign < 12; sign += 1) {
      check(parts(sign, sign, sign, modes("animal", "outfit")).crest, "animal head " + SIGN_NAMES[sign]);
      check(parts(sign, sign, sign).crest, "crest " + SIGN_NAMES[sign]);
      check(parts(sign, sign, sign).body, "outfit " + SIGN_NAMES[sign]);
    }
    check(parts(0, 0, 0, modes("crest", "minimal")).body, "element colour cloak");
  });

  it("draws every head mode and body mode in the flat view without NaN, and the view changes with the toggles", () => {
    for (let sign = 0; sign < 12; sign += 1) {
      for (const [headMode, bodyMode] of [["crest", "outfit"], ["animal", "outfit"], ["crest", "minimal"], ["animal", "minimal"]]) {
        const natalSign = { ...natal, ascendant: sign * 30 + 5, planets: { ...natal.planets, Sun: { ...natal.planets.Sun, lon: sign * 30 + 4 }, Moon: { ...natal.planets.Moon, lon: sign * 30 + 6 } } };
        const scene = roomScene(input({ natal: natalSign, status: "Lighting the room like it is a stage", headMode, bodyMode }));
        expect(scene.look).toMatchObject({ sun: sign, moon: sign, headMode, bodyMode });
        const flat = avatarFlat(scene, SIGIL);
        expect(flat.figure + flat.ground, SIGN_NAMES[sign] + headMode + bodyMode).not.toMatch(/NaN|undefined|Infinity/);
        expect(roomSvg(scene, SIGIL)).not.toMatch(/NaN|undefined|https?:/);
      }
    }
    const asScene = (headMode, bodyMode) => roomScene(input({ status: "Lighting the room like it is a stage", headMode, bodyMode }));
    const svgs = new Set([["crest", "outfit"], ["animal", "outfit"], ["crest", "minimal"], ["animal", "minimal"]].map(([h, b]) => roomSvg(asScene(h, b), SIGIL)));
    expect(svgs.size).toBe(4);
  });

  it("keeps away, notebook and poses working with the animal head and the clean body", () => {
    const away = roomScene(input({ status: "Out on the reef", headMode: "animal", bodyMode: "minimal" }));
    expect(away.avatarVisible).toBe(false);
    expect(roomSvg(away, SIGIL)).toContain('data-avatar="away"');
    expect(roomSvg(away, SIGIL)).not.toContain("avatar-figure");
    const writing = roomScene(input({ status: "Writing at the window, pausing for the gulls", headMode: "animal", bodyMode: "minimal" }));
    expect(writing.avatar).toMatchObject({ pose: "busy", held: "notebook" });
    expect(roomSvg(writing, SIGIL)).toContain('data-held="notebook"');
  });

  it("saves and restores both modes in starborn.avatar.v1 next to shades and charms", () => {
    const { map, store } = memory();
    saveRoster(store, { list: [], currentId: null });
    const roster = map.get(ROSTER_KEY);
    expect(loadAvatarPrefs(store)).toMatchObject({ headMode: "crest", bodyMode: "outfit" });
    const prefs = emptyPrefs();
    prefs.headMode = "animal";
    prefs.bodyMode = "minimal";
    prefs.shades.water = 2;
    prefs.charms[3] = "9.2";
    expect(saveAvatarPrefs(store, prefs)).toBe(true);
    expect(loadAvatarPrefs(store)).toEqual({ shades: { fire: 0, earth: 0, air: 0, water: 2 }, charms: { 3: "9.2" }, headMode: "animal", bodyMode: "minimal", headSource: "moon", bodySource: "sun", sourcesByStarling: {}, pilotRoom: "auto" });
    // Saving shades alone keeps the modes and the charm.
    saveAvatarShades(store, { fire: 1, earth: 1, air: 1, water: 1 });
    expect(loadAvatarPrefs(store)).toMatchObject({ headMode: "animal", bodyMode: "minimal", charms: { 3: "9.2" } });
    expect(map.get(ROSTER_KEY)).toBe(roster);
    expect([...map.keys()].sort()).toEqual([AVATAR_KEY, ROSTER_KEY].sort());
    const restored = loadAvatarPrefs(store);
    const scene = roomScene(input({ ...restored }));
    expect(scene.look).toMatchObject({ headMode: "animal", bodyMode: "minimal" });
  });

  it("falls back to crest and outfit for unknown mode values", () => {
    const { map, store } = memory();
    for (const raw of [{ headMode: "dragon", bodyMode: 3 }, { headMode: null, bodyMode: "naked" }, { headMode: "Animal" }]) {
      map.set(AVATAR_KEY, JSON.stringify({ version: 1, ...raw }));
      expect(loadAvatarPrefs(store)).toMatchObject({ headMode: "crest", bodyMode: "outfit" });
    }
    map.set(AVATAR_KEY, JSON.stringify({ version: 1, headMode: "animal", bodyMode: "bad" }));
    expect(loadAvatarPrefs(store)).toMatchObject({ headMode: "animal", bodyMode: "outfit" });
  });

  it("offers both toggles in the picker with plain wording", () => {
    const lines = allRoomLines();
    for (const line of ["Head", "Crest", "Animal", "Body", "Sign outfit", "Element colour"]) expect(lines).toContain(line);
    for (const line of lines) {
      expect(line).not.toMatch(BANNED);
      expect(line).not.toMatch(ILANDS);
    }
    const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");
    expect(view).toContain("mode-choice");
    expect(view).toContain("headMode");
  });
});

describe("Big Three avatar polish: close-up, sticky room, Sagittarius horse and Gemini twins", () => {
  const animal = (moon) => avatarParts({ sun: 0, moon, rising: 4, shades: { ...DEFAULT_SHADES }, headMode: "animal" }).crest;

  it("frames the close-up camera on the avatar, nearer than the room camera, from the same direction", async () => {
    const { closeUpView, ROOM_CAMERA, CLOSE_UP } = await import("../src/room/scene3d");
    const roomDist = Math.hypot(...ROOM_CAMERA.pos.map((v, i) => v - ROOM_CAMERA.target[i]));
    for (const aspect of [1.25, 0.8]) {
      const view = closeUpView(false, aspect);
      const dist = Math.hypot(...view.pos.map((v, i) => v - view.target[i]));
      expect(dist).toBeLessThan(roomDist * 0.6);
      expect(view.target).toEqual([...CLOSE_UP.standing]);
      const a = view.pos.map((v, i) => v - view.target[i]);
      const b = ROOM_CAMERA.pos.map((v, i) => v - ROOM_CAMERA.target[i]);
      const cross = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      expect(Math.hypot(...cross)).toBeLessThan(1e-6);
    }
    expect(closeUpView(true, 1.25).target).toEqual([...CLOSE_UP.asleep]);
    expect(Math.hypot(...closeUpView(false, 0.8).pos.map((v, i) => v - closeUpView(false, 0.8).target[i]))).toBeGreaterThan(Math.hypot(...closeUpView(false, 1.25).pos.map((v, i) => v - closeUpView(false, 1.25).target[i])));
  });

  it("wires the close-up to the Colours picker opening and closing, in 3D and flat view", () => {
    const view = readFileSync(path.resolve("src/room/roomView.ts"), "utf8");
    expect(view).toContain('el("details", "shade-picker")');
    expect(view).toContain('addEventListener("toggle"');
    // The layered Venus room zooms by CSS (stage data-closeup) in both modes; the classic 3D scene keeps its own setCloseUp.
    expect(view).toContain('stage.dataset.closeup = on && scene.avatarVisible ? "true" : "false"');
    const scene = readFileSync(path.resolve("src/room/scene3d.ts"), "utf8");
    expect(scene).toContain("setCloseUp");
  });

  it("zooms the flat view on the avatar only when the picker is open and the companion is home", () => {
    const scene = roomScene(input({ status: "Lighting the room like it is a stage" }));
    const wide = roomSvg(scene, SIGIL);
    const close = roomSvg(scene, SIGIL, true);
    if (scene.avatarVisible) {
      expect(wide).toContain('data-closeup="false"');
      expect(close).toContain('data-closeup="true"');
      expect(close).toContain("scale(1.7)");
      expect(close).not.toContain("NaN");
    }
    expect(roomSvg(scene, SIGIL, false)).toBe(wide);
  });

  it("lets the desktop room scroll with the page, since its panel sits under it and a sticky room covered it", () => {
    const css = readFileSync(path.resolve("src/style.css"), "utf8");
    const block = css.slice(css.indexOf("@media (min-width: 900px) {\n  .home-card"));
    expect(block).not.toMatch(/\.home-stage \{ position: sticky/);
    expect(css).not.toMatch(/box-shadow/);
  });

  it("gives Sagittarius a horse head: long muzzle in front of the face, tall upright ears, mane and plume", () => {
    const head = animal(8);
    // The muzzle reaches well forward of the head (front is +z) and down toward the chin.
    const front = Math.max(...head.map((p) => p.pos[2]));
    expect(front).toBeGreaterThan(0.3);
    const low = head.filter((p) => p.pos[1] < 1.3 && p.pos[2] > 0.25);
    expect(low.length).toBeGreaterThan(0);
    // Tall ears rise above the head.
    expect(Math.max(...head.map((p) => p.pos[1]))).toBeGreaterThan(1.8);
    expect(head.some((p) => p.role === "gold")).toBe(true);
    for (const p of head) expect(p.pos.every(Number.isFinite)).toBe(true);
  });

  it("gives Gemini a two-tone split head with twin faces and twin stars", () => {
    const head = animal(2);
    const left = head.filter((p) => p.pos[0] < -0.05);
    const right = head.filter((p) => p.pos[0] > 0.05);
    expect(left.some((p) => p.role === "moon")).toBe(true);
    expect(right.some((p) => p.role === "gold")).toBe(true);
    // Twin stars hover above the head, one each side.
    const high = head.filter((p) => p.pos[1] > 1.8);
    expect(high.some((p) => p.pos[0] < 0)).toBe(true);
    expect(high.some((p) => p.pos[0] > 0)).toBe(true);
    // Two little faces on the brow.
    expect(head.filter((p) => p.role === "eye").length).toBeGreaterThanOrEqual(4);
  });

  it("draws the new Sagittarius and Gemini heads in the flat view", () => {
    for (const moon of [2, 8]) {
      const scene = roomScene(input({ status: "Lighting the room like it is a stage", headMode: "animal" }));
      const svg = roomSvg({ ...scene, look: { ...scene.look, moon, headMode: "animal" } }, SIGIL, true);
      expect(svg).not.toContain("NaN");
    }
  });
});
