import { readFileSync, statSync } from "node:fs";
import { expect, it } from "vitest";
import { onTrail } from "../src/islands/campPath";
import { CREDIT_BAZAAR, CREDIT_CAMP, CREDIT_GARDEN } from "../src/islands/islandActivityCopy";
import {
  AGATE_MODEL,
  AGATE_SPOT,
  COTTAGE_LANDMARK_MODEL,
  COTTAGE_SPOT,
  CRYSTAL_PACK_MODEL,
  CRYSTAL_PACK_SPOT,
  FOLIAGE_MODEL,
  SKYBOX_MODEL,
  cottageOffWalk,
  foliageOffWalk,
} from "../src/islands/stagedWorld";

it("keeps the crystal pack, agate, foliage and cottage off the walks", () => {
  expect(onTrail(CRYSTAL_PACK_SPOT.x, CRYSTAL_PACK_SPOT.z)).toBe(false);
  expect(onTrail(AGATE_SPOT.x, AGATE_SPOT.z)).toBe(false);
  expect(foliageOffWalk()).toBe(true);
  expect(cottageOffWalk()).toBe(true);
  expect(Math.abs(COTTAGE_SPOT.x)).toBeGreaterThan(4.18);
  expect(COTTAGE_SPOT.z).toBeLessThan(-3.65);
});

it("ships the five staged models inside the scene budget and names their artists", () => {
  const credits = readFileSync("public/models/CREDITS.md", "utf8");
  expect(credits).toContain("camp/crystals.glb");
  expect(credits).toContain("sofyamakingart");
  expect(credits).toContain("deep_space_skybox.glb");
  expect(credits).toContain("Jungle Jim");
  expect(credits).toContain("stylized_foliage.glb");
  expect(credits).toContain("soidev");
  expect(credits).toContain("medieval_house.glb");
  expect(CREDIT_CAMP).toContain("sofyamakingart");
  expect(CREDIT_CAMP).toContain("Jungle Jim");
  expect(CREDIT_GARDEN).toContain("soidev");
  expect(CREDIT_BAZAAR).toContain("Jungle Jim");
  for (const file of [CRYSTAL_PACK_MODEL, AGATE_MODEL, SKYBOX_MODEL, FOLIAGE_MODEL, COTTAGE_LANDMARK_MODEL]) {
    expect(statSync("public/" + file).size, file).toBeGreaterThan(1000);
    expect(statSync("public/" + file).size, file).toBeLessThan(650_000);
  }
  expect(statSync("public/" + CRYSTAL_PACK_MODEL).size).toBeLessThan(250_000);
  const walk = readFileSync("src/islands/runWalk.ts", "utf8");
  expect(walk).toContain("placeSkybox");
  expect(readFileSync("src/islands/campWalk.ts", "utf8")).toContain("placeCrystalPack");
  expect(readFileSync("src/islands/campWalk.ts", "utf8")).toContain("placeBandedAgate");
  expect(readFileSync("src/islands/shoreWalk.ts", "utf8")).toContain("placeGardenFoliage");
  expect(readFileSync("src/islands/shoreWalk.ts", "utf8")).toContain("placeMedievalCottage");
});
