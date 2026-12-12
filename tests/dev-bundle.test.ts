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
    // No texture, HDR or CDN fetches in any chunk. The only models are the painted-room pilot's own Draco parts (public/models/pilot).
    for (const name of assets) {
      const source = readFileSync(path.resolve("dist/assets", name), "utf8").replace(/[a-z-]+-draco\.glb/g, "");
      expect(source, name).not.toMatch(/\.(glb|gltf|hdr|ktx2)["'\`]|cdn\.jsdelivr|unpkg\.com/);
    }
  }, 60_000);
});
