/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { stellaCatalogue, headsForSign, defaultStellaLook } from "../src/room/stellaCatalogue";
import { CHARMS, ELEMENT_SHADES, SIGN_ELEMENT } from "../src/room/bigThreeAvatar";
import { SANCTUARY_ROOMS, sanctuaryAvailable } from "../src/sanctuary/rooms";
import { ROBE_THEMES } from "../src/islands/robes";

describe("Stella catalogue parity", () => {
  it("uses all 48 head IDs, 36 charm IDs and 12 robe IDs without duplicates", () => {
    expect(stellaCatalogue.heads.map(r => r.VariantID)).toEqual(Array.from({length: 48}, (_, i) => "Stella_" + String(i + 1).padStart(2, "0")));
    expect(new Set(stellaCatalogue.charms.map(r => r.CharmID)).size).toBe(36);
    expect(new Set(ROBE_THEMES.map(r => r.sign)).size).toBe(12);
    expect(stellaCatalogue.charms.map(r => r.DisplayName)).toEqual(CHARMS.flat());
  });
  it("keeps each sign's four heads and chooses separate Moon, Sun and Rising slots", () => {
    expect(headsForSign(7).map(r => r.VariantID)).toEqual(["Stella_29", "Stella_30", "Stella_31", "Stella_32"]);
    expect(defaultStellaLook(1, 7, 3)).toEqual({head:"Stella_29", robe:"taurus", charm:"3.0"});
    expect(defaultStellaLook(1, 7, null).charm).toBeNull();
    expect(headsForSign(-1)).toEqual([]);
    expect(headsForSign(12)).toEqual([]);
    expect(headsForSign(1.5)).toEqual([]);
    expect(stellaCatalogue.robes.map(r => r.defaultSunColour)).toEqual(SIGN_ELEMENT.map(element => ELEMENT_SHADES[element][0].hex));
  });
});

it("gates the actual sanctuary model paths before requesting them", () => {
  for (const room of SANCTUARY_ROOMS) {
    expect(sanctuaryAvailable(room, [])).toBe(false);
    expect(sanctuaryAvailable(room, [room.file])).toBe(true);
  }
});
