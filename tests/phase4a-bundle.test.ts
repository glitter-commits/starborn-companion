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
  it("no app code imports the server; only src/share/api.ts talks to /api/v1 (Phase 4B)", () => {
    for (const file of filesUnder(path.resolve("src")).filter((name) => /\.ts$/.test(name))) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/from\s+["'][./]*\.\.\/server/);
      if (!file.endsWith(path.join("share", "api.ts"))) expect(source, file).not.toMatch(/\/api\/v1|fetch\(\s*["'`]\/api/);
    }
  });

});
