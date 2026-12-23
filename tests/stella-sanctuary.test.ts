/** @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { stellaCatalogue, headsForSign, defaultStellaLook } from "../src/room/stellaCatalogue";
import { CHARMS } from "../src/room/bigThreeAvatar";
import { ROBE_THEMES } from "../src/islands/robes";
import { openSanctuaries, SANCTUARIES } from "../src/room/sanctuary";
import { validSanctuaryGlb } from "../src/room/sanctuary3d";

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
  });
});
function glb(json: object): ArrayBuffer {
  const body = new TextEncoder().encode(JSON.stringify(json));
  const buffer = new ArrayBuffer(20 + body.length);
  const view = new DataView(buffer);
  for (const [offset, value] of [[0,0x46546c67],[4,2],[8,buffer.byteLength],[12,body.length],[16,0x4e4f534a]]) view.setUint32(offset!, value!, true);
  new Uint8Array(buffer,20).set(body);
  return buffer;
}
describe("sanctuary safety", () => {
  it("rejects broken and external GLBs before the loader can request resources", () => {
    expect(validSanctuaryGlb(new ArrayBuffer(8))).toBe(false);
    expect(validSanctuaryGlb(glb({images:[{uri:"missing.webp"}]}))).toBe(false);
    expect(validSanctuaryGlb(glb({extensionsRequired:["KHR_draco_mesh_compression"]}))).toBe(false);
    expect(validSanctuaryGlb(glb({extensionsRequired:["EXT_texture_webp","KHR_mesh_quantization"], buffers:[{byteLength:4}]}))).toBe(true);
  });
  it("opens three painted fallbacks on entry and closes without leaving a modal", () => {
    openSanctuaries();
    const dialog = document.querySelector<HTMLDialogElement>(".sanctuary-dialog")!;
    for (const room of SANCTUARIES) {
      dialog.querySelector<HTMLButtonElement>(`[data-room="${room.id}"]`)!.click();
      expect(dialog.querySelector("h3")?.textContent).toBe(room.name);
      expect(dialog.querySelector("img")?.getAttribute("src")).toContain(room.art);
    }
    dialog.close();
    // Happy DOM dispatches close asynchronously on some versions.
    dialog.dispatchEvent(new Event("close"));
    expect(document.querySelector(".sanctuary-dialog")).toBeNull();
  });
});
