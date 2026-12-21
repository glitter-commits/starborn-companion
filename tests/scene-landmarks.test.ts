import { readFileSync, statSync } from "node:fs";
import { expect, it } from "vitest";
import { CREDIT_BAZAAR, CREDIT_GARDEN } from "../src/islands/islandActivityCopy";
import { BAMBOO_MODEL, BAMBOO_NEAR_Z, WINDMILL_CLIP, WINDMILL_MODEL, WINDMILL_NEAR_Z, WINDMILL_X } from "../src/islands/sceneLandmarks";
import { shoreOpen } from "../src/islands/shorePath";

it("keeps the bamboo grove and the windmill off the walk", () => {
  expect(BAMBOO_NEAR_Z).toBeLessThan(-7.2);
  expect(shoreOpen("garden", 0, BAMBOO_NEAR_Z)).toBe(false);
  expect(WINDMILL_NEAR_Z).toBeLessThan(-6.9);
  expect(shoreOpen("bazaar", WINDMILL_X, WINDMILL_NEAR_Z)).toBe(false);
  expect(WINDMILL_CLIP).toBe("Take 001");
});

it("names both artists under CC-BY-4.0 and ships the models inside the scene budget", () => {
  const credits = readFileSync("public/models/CREDITS.md", "utf8");
  expect(credits).toContain("\"Sagano Bamboo Forest\" by Asadawut.Kaewma (https://sketchfab.com/3d-models/sagano-bamboo-forest-bb3928c27f73482cab8810f21e821a6c), licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).");
  expect(credits).toContain("\"little house (game ready)\" by XiaolingPan (Célinepan) (https://sketchfab.com/3d-models/little-house-game-ready-4911387d1ca74fce83e05722cb52129e), licensed under CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/).");
  expect(CREDIT_GARDEN).toContain("Asadawut.Kaewma");
  expect(CREDIT_BAZAAR).toContain("XiaolingPan");
  expect(CREDIT_BAZAAR).toContain("CC BY 4.0");
  for (const file of [BAMBOO_MODEL, WINDMILL_MODEL]) {
    expect(statSync("public/" + file).size, file).toBeLessThan(650_000);
  }
  const walk = readFileSync("src/islands/shoreWalk.ts", "utf8");
  expect(walk).toContain("placeBambooGrove");
  expect(walk).toContain("placeWindmillHouse");
  expect(walk).toContain("sails.update");
});
