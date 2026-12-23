/**
 * @vitest-environment happy-dom
 */
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SANCTUARY_ROOMS, roomById, roomUrl } from "../src/sanctuary/rooms";
import { renderSanctuarySwitcher } from "../src/sanctuary/sanctuaryEntry";
import { islandMapModel, renderIslandMap } from "../src/islands/islandMap";

const read = (file: string) => readFileSync(path.resolve(file), "utf8");

describe("sanctuary rooms", () => {
  it("names the three staged rooms and keeps their GLBs on disk", () => {
    expect(SANCTUARY_ROOMS.map((room) => room.id)).toEqual(["greenhouse", "gothic", "reading"]);
    expect(roomById("gothic")?.title).toBe("Goth Astro Library");
    expect(roomUrl(SANCTUARY_ROOMS[0])).toBe("models/sanctuary/greenhouse_park.glb");
    expect(SANCTUARY_ROOMS.every((room) => room.url === room.file)).toBe(true);
    for (const room of SANCTUARY_ROOMS) {
      const file = "public/" + room.file;
      expect(statSync(file).size, file).toBeGreaterThan(1_000_000);
    }
    const limit = 20 * 1024 * 1024;
    for (const file of ["greenhouse_park.glb", "gothic_library.glb", "library.glb"]) {
      expect(statSync("public/models/sanctuary/" + file).size, file).toBeLessThan(limit);
    }
    expect(statSync("public/models/sanctuary/greenhouse_park.glb").size).toBe(5564124);
  });

  it("draws the switcher on the Islands panel and keeps Three.js out of the entry", () => {
    const host = document.createElement("div");
    renderSanctuarySwitcher(host);
    expect(host.querySelector("#sanctuarySpaces")?.textContent).toContain("Sanctuary Spaces");
    expect([...host.querySelectorAll(".sanctuary-room")].map((node) => node.childNodes[0]?.textContent)).toEqual([
      "Greenhouse Conservatory",
      "Goth Astro Library",
      "Astrology Reading Library",
    ]);
    const stage = document.createElement("div");
    const side = document.createElement("div");
    renderIslandMap(stage, side, islandMapModel());
    expect(side.querySelector("#sanctuarySpaces")).toBeTruthy();
    expect(read("src/sanctuary/sanctuaryEntry.ts")).not.toMatch(/three|GLTFLoader|\.glb|rooms\.ts/);
    expect(read("src/sanctuary/sanctuaryView.ts")).toContain("loadPartProgress");
    expect(read("src/sanctuary/sanctuaryView.ts")).toContain("hasWebGL");
    expect(read("src/islands/islandMap.ts")).toContain("renderSanctuarySwitcher");
  });

  it("lazy-loads the viewer and falls back without naming a CDN", () => {
    const view = read("src/sanctuary/sanctuaryView.ts");
    expect(view).toContain('from "../room/gltfParts"');
    expect(view).toContain("sanctuary-load");
    expect(view).toContain("showFallback");
    expect(view).not.toMatch(/cdn\.jsdelivr|unpkg\.com|draco/);
    expect(read("src/sanctuary/sanctuaryEntry.ts")).toContain('import("./sanctuaryView")');
    const credits = read("public/models/CREDITS.md");
    expect(credits).toContain("greenhouse_park.glb");
    expect(credits).toContain("gothic_library.glb");
    expect(credits).toContain("library.glb");
  });
});
