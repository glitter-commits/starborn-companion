import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { APP_LOCALE, formatBirth, formatDateAU } from "../src/format";

const read = (path: string) => readFileSync(path, "utf8");

describe("Australian dates", () => {
  it("uses en-AU and shows civil dates as DD/MM/YYYY", () => {
    expect(APP_LOCALE).toBe("en-AU");
    expect(formatDateAU("2026-12-18")).toBe("18/12/2026");
    expect(formatDateAU("2027-01-05")).toBe("05/01/2027");
    expect(formatDateAU("not a date")).toBe("not a date");
    expect(formatBirth("2026-12-18T04:30:00Z", "Australia/Perth")).toMatch(/^18 Dec 2026/);
  });

  it("no display formatter in src uses another English locale", () => {
    for (const file of ["src/app.ts", "src/format.ts", "src/phone/phoneUi.ts"]) expect(read(file)).not.toMatch(/"en-GB"|"en-US"/);
  });
});

describe("service worker in the native shell", () => {
  it("does not register sw.js under Capacitor and clears old workers and caches", () => {
    const script = read("public/sw-register.js");
    expect(script).toContain("cap.isNativePlatform()");
    expect(script).toContain("reg.unregister()");
    expect(script).toContain("caches.delete(key)");
  });
});

describe("pj-tiles", () => {
  it("the room loads the WebP tiles and every sign has one", () => {
    expect(read("src/room/pilot.ts")).toContain('"companions/pj-tiles/" + sun + ".webp"');
    const webp = readdirSync("public/art/companions/pj-tiles").filter((name) => name.endsWith(".webp"));
    expect(webp).toHaveLength(12);
  });
});

describe("Android release setup", () => {
  it("minifies, reads signing from keystore.properties or env, and never tracks the keystore", () => {
    const gradle = read("android/app/build.gradle");
    expect(gradle).toContain("minifyEnabled true");
    expect(gradle).toContain("keystore.properties");
    expect(gradle).toContain("STARBORN_KEYSTORE_PASSWORD");
    const ignore = read("android/.gitignore");
    for (const line of ["keystore.properties", "*.jks", "*.keystore"]) expect(ignore).toContain(line);
  });
});

describe("bundle guardrail", () => {
  const run = (args: string[]) => {
    try {
      execFileSync("node", ["scripts/check-bundle.mjs", ...args], { stdio: "pipe" });
      return true;
    } catch {
      return false;
    }
  };

  it("rejects admin in mobile builds, zips, empty cordova.js and world.json", () => {
    const clean = mkdtempSync(join(tmpdir(), "sb-clean-"));
    writeFileSync(join(clean, "index.html"), "<!doctype html>");
    expect(run(["--mobile", clean])).toBe(true);

    const admin = mkdtempSync(join(tmpdir(), "sb-admin-"));
    mkdirSync(join(admin, "admin"));
    writeFileSync(join(admin, "admin/index.html"), "x");
    expect(run([admin])).toBe(false);
    expect(run(["--allow-admin", admin])).toBe(true);
    expect(run(["--mobile", "--allow-admin", admin])).toBe(false);
    expect(run(["--mobile", admin])).toBe(false);

    for (const [name, body] of [["pack.zip", "x"], ["cordova.js", ""], ["world.json", "{}"]] as const) {
      const dir = mkdtempSync(join(tmpdir(), "sb-bad-"));
      writeFileSync(join(dir, name), body);
      expect(run([dir])).toBe(false);
    }
  });
});
