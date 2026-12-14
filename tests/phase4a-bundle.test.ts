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
  it("no app code imports the server; only src/share/api.ts and the call voice talk to /api/v1", () => {
    for (const file of filesUnder(path.resolve("src")).filter((name) => /\.ts$/.test(name))) {
      const source = readFileSync(file, "utf8");
      expect(source, file).not.toMatch(/from\s+["'][./]*\.\.\/server/);
      // callVoice.ts is the one other caller: Starling call voices go through POST /api/v1/voice, never to xAI directly.
      if (!file.endsWith(path.join("share", "api.ts")) && !file.endsWith(path.join("call", "callVoice.ts"))) expect(source, file).not.toMatch(/\/api\/v1|fetch\(\s*["'`]\/api/);
    }
  });

});
