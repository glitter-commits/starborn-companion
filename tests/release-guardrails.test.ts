import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function check(files: Record<string, string>, extra: string[] = []): { ok: boolean; output: string } {
  const dir = mkdtempSync(join(tmpdir(), "starborn-bundle-"));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), body);
  }
  try {
    const output = execFileSync(process.execPath, ["scripts/check-bundle.mjs", dir, ...extra], { encoding: "utf8", stdio: "pipe" });
    return { ok: true, output };
  } catch (error) {
    const failed = error as { stdout?: string; stderr?: string };
    return { ok: false, output: `${failed.stdout ?? ""}${failed.stderr ?? ""}` };
  }
}

describe("release bundle guardrails", () => {
  it("reports an external directory link without reading the target", () => {
    const root = mkdtempSync(join(tmpdir(), "starborn-link-"));
    const bundle = join(root, "bundle");
    const outside = join(root, "outside");
    mkdirSync(bundle);
    mkdirSync(outside);
    writeFileSync(join(outside, "sample.txt"), "TownLink");
    symlinkSync(outside, join(bundle, "linked"), "junction");
    const scan = spawnSync(process.execPath, ["scripts/check-bundle.mjs", bundle], { encoding: "utf8" });
    expect(scan.status).toBe(1);
    expect(scan.stderr).toContain("linked: symlink");
    expect(scan.stderr).not.toContain("TownLink");
  });
  it("passes a clean bundle", () => {
    expect(check({ "index.html": "<html></html>", "art/companions/pj-tiles/leo.webp": "x" }).ok).toBe(true);
  });

  it("rejects the admin page unless the admin build asks for it", () => {
    expect(check({ "admin/index.html": "<html></html>" }).ok).toBe(false);
    expect(check({ "admin/index.html": "<html></html>" }, ["--allow-admin"]).ok).toBe(true);
  });

  it("rejects nested zips, cordova.js stubs, world.json and one-resident samples", () => {
    expect(check({ "bundle.zip": "PK" }).output).toContain("nested archive");
    expect(check({ "cordova.js": "" }).output).toContain("cordova.js stub (0 bytes)");
    expect(check({ "data/world.json": "{}" }).output).toContain("world.json sample");
    expect(check({ "data/sample.json": JSON.stringify({ town: { residents: [{ name: "One" }] } }) }).output).toContain("one-resident");
  });

  it("rejects anything from LaRobotica", () => {
    expect(check({ "assets/a.js": "const link = 'TownLink';" }).output).toContain("LaRobotica or TownLink");
  });

  it("rejects PNG pyjama tiles", () => {
    expect(check({ "art/companions/pj-tiles/leo.png": "x" }).output).toContain("PNG pyjama tile");
  });

  it("ships a WebP for every pyjama tile and points the code at it", () => {
    const tiles = readdirSync("public/art/companions/pj-tiles");
    const png = tiles.filter((name) => name.endsWith(".png")).map((name) => name.replace(/\.png$/, ""));
    const webp = tiles.filter((name) => name.endsWith(".webp")).map((name) => name.replace(/\.webp$/, ""));
    expect(webp.length).toBe(12);
    expect(webp).toEqual(expect.arrayContaining(png));
    expect(readFileSync("src/room/pilot.ts", "utf8")).toContain('sun + ".webp"');
  });

  it("runs the guardrails as part of npm run build and the Android sync", () => {
    const scripts = (JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> }).scripts;
    expect(scripts.build).toContain("check-bundle.mjs dist");
    expect(scripts["android:sync"]).toContain("npm run cap:sync");
    expect(scripts["cap:sync"]).toContain("check-bundle.mjs android/app/src/main/assets/public");
    expect(readFileSync("vite.config.ts", "utf8")).toContain('rmSync(join(outDir, "admin")');
  });
});
