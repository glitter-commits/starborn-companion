// @ts-nocheck
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("production bundle", () => {
  it("leaves the preview clock out of the built script", () => {
    execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", "production", "--bypass-lock"], {
      stdio: "pipe",
      env: { ...process.env, NODE_ENV: "production" },
    });
    const assets = readdirSync(path.resolve("dist/assets")).filter((name) => name.endsWith(".js"));
    const source = assets.map((name) => readFileSync(path.resolve("dist/assets", name), "utf8")).join("\n");
    expect(source).not.toContain("Preview clock");
    expect(source).not.toContain("starborn.devNow");
    expect(source).not.toContain("Use this clock");
    const changelog = readFileSync(path.resolve("dist/changelog.html"), "utf8");
    expect(changelog).toContain("Visits");
    expect(changelog).toContain("changelog-");
    expect(changelog).not.toContain("/src/changelog.ts");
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
    // three.js may sit in a chunk shared by scene3d and the island model peek; either way it is never the entry.
    expect(assets.filter((name) => name !== entry).some((name) => /WebGLRenderer|WebGL/.test(readFileSync(path.resolve("dist/assets", name), "utf8")))).toBe(true);
    // No texture, HDR or CDN fetches in any chunk. The models are the Shared Sky crescent and the island garden and camp models (public/models).
    for (const name of assets) {
      const source = readFileSync(path.resolve("dist/assets", name), "utf8")
        .replace(/models\/camp\/gems\/[a-z-]+\.glb/g, "") // Mount Basquiat gem pick-ups
        .replace(/crescent-moon-draco\.glb/g, "")
        .replace(/(?:models\/[a-z0-9_/-]+\/)?(?:gothic_library|library|greenhouse_park)\.glb/g, "") // Sanctuary models, loaded only on entry
        .replace(/models\/(garden\/[a-z0-9_-]+|camp\/(camp|crystals|climb-crystals|crystal_banded_agate)|bazaar\/(village|balloons|windmill-timber-house|medieval_house)|trails\/(nature|rowboat|sagano-bamboo-forest)|deep_space_skybox)\.glb/g, "");
      expect(source, name).not.toMatch(/\.(glb|gltf|hdr|ktx2)["'\`]|cdn\.jsdelivr|unpkg\.com/);
    }
  }, 60_000);

  it("Phase 4A/4B: server code never reaches the player bundle; the sharing client stays out of the entry chunk", () => {
    const html = readFileSync(path.resolve("dist/index.html"), "utf8");
    const files = readdirSync(path.resolve("dist/assets")).filter((name) => name.endsWith(".js"));
    const entry = files.find((name) => html.includes("assets/" + name));
    const all = files.map((name) => readFileSync(path.resolve("dist/assets", name), "utf8")).join("\n");
    for (const needle of ["owner_token_hash", "creator_token_hash", "invite_code_hash", "rate_salts", "CF-Connecting-IP", "RATE_LIMIT_PEPPER"]) {
      expect(all).not.toContain(needle);
    }
    const entrySource = readFileSync(path.resolve("dist/assets", entry), "utf8");
    for (const needle of ["/api/v1", "STAR-XXXX", "SBR1-", "Delete everything I've shared"]) expect(entrySource).not.toContain(needle);
    const lazy = files.find((name) => name.startsWith("friendsUi-"));
    expect(lazy).toBeTruthy();
    expect(html).not.toContain(lazy);
    expect(readFileSync(path.resolve("dist/assets", lazy), "utf8")).toContain("/api/v1");
  });
});
