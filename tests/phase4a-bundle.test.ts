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
      // bugReport.ts posts to POST /api/v1/bug-report and stays out of the entry chunk.
      // backup/backup.ts posts word-code backups (already locked on the device) to /api/v1/backup; also lazy-loaded.
      const allowed = [path.join("share", "api.ts"), path.join("call", "callVoice.ts"), path.join("src", "bugReport.ts"), path.join("backup", "backup.ts")];
      if (!allowed.some((suffix) => file.endsWith(suffix))) expect(source, file).not.toMatch(/\/api\/v1|fetch\(\s*["'`]\/api/);
    }
  });

});
