// @ts-nocheck
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("production bundle", () => {
  it("leaves the preview clock out of the built script", () => {
    execFileSync("npx", ["vite", "build", "--mode", "production"], {
      stdio: "pipe",
      env: { ...process.env, NODE_ENV: "production" },
    });
    const assets = readdirSync(path.resolve("dist/assets")).filter((name) => name.endsWith(".js"));
    const source = assets.map((name) => readFileSync(path.resolve("dist/assets", name), "utf8")).join("\n");
    expect(source).not.toContain("Preview clock");
    expect(source).not.toContain("starborn.devNow");
    expect(source).not.toContain("Use this clock");
  }, 60_000);
});
