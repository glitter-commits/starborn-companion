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

  it("keeps three.js (Phase 3B) out of the entry bundle, in a lazy chunk only; reuses the build above out of the main bundle (lazy chunk only)", () => {
    const html = readFileSync(path.resolve("dist/index.html"), "utf8");
    const assets = readdirSync(path.resolve("dist/assets")).filter((name) => name.endsWith(".js"));
    const entry = assets.find((name) => html.includes(`assets/${name}`));
    const lazy = assets.find((name) => name.startsWith("scene3d-"));
    expect(entry).toBeTruthy();
    expect(lazy).toBeTruthy();
    expect(html).not.toContain(lazy);
    expect(html).not.toContain("roomView-");
    const entrySource = readFileSync(path.resolve("dist/assets", entry), "utf8");
    expect(entrySource).not.toContain("WebGLRenderer");
    expect(entrySource).not.toContain("THREE");
    expect(readFileSync(path.resolve("dist/assets", lazy), "utf8")).toMatch(/WebGL/);
    // Built-in geometry only: no model, texture or CDN fetches in any chunk.
    for (const name of assets) expect(readFileSync(path.resolve("dist/assets", name), "utf8")).not.toMatch(/\.(glb|gltf|hdr|ktx2)["'`]|cdn\.jsdelivr|unpkg\.com/);
  }, 60_000);

  it("Phase 4A: reuses the build above; no API, server, token or invite-code code reaches the player bundle", () => {
    const files = readdirSync(path.resolve("dist/assets")).filter((name) => name.endsWith(".js"));
    const source = [readFileSync(path.resolve("dist/index.html"), "utf8"), ...files.map((name) => readFileSync(path.resolve("dist/assets", name), "utf8"))].join("\n");
    for (const needle of ["/api/v1", "owner_token_hash", "creator_token", "invite_code_hash", "STAR-", "rate_salts", "CF-Connecting-IP", "starborn.share.v1"]) {
      expect(source).not.toContain(needle);
    }
  });
});
