// @ts-nocheck
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
  );
}

describe("Phase 4A leaves the player bundle alone", () => {
  it("no app code imports the server or calls /api/ (sharing is default off; 4A has no UI)", () => {
    for (const file of filesUnder(path.resolve("src")).filter((name) => /\.ts$/.test(name))) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/from\s+["'][./]*\.\.\/server|\/api\/v1|fetch\(\s*["'\x60]\/api/);
      if (!file.includes(path.join("src", "share"))) expect(source, file).not.toMatch(/from\s+["'][./]*share\//);
    }
  });

});
