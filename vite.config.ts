import { execSync } from "node:child_process";
import { existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

/**
 * three's DRACOLoader names its own decoder files with new URL(..., import.meta.url), so Vite would copy about 1.4 MB of
 * decoders into dist/assets that nothing loads: the pilot points the loader at the copy in public/draco instead
 * (same origin, works offline, no CDN). Drop the unused extra copies from the build output.
 */
const dropUnusedDracoCopies = {
  name: "drop-unused-draco-copies",
  generateBundle(_options: unknown, bundle: Record<string, unknown>) {
    for (const name of Object.keys(bundle)) if (/^assets\/draco_(decoder|wasm_wrapper)-/.test(name)) delete bundle[name];
  },
};

/**
 * Release guardrails. Vite copies all of public/ into dist/, so these source files would otherwise ship to the site and,
 * through `npx cap sync`, into the APK. They stay in the repository and are only left out of the built output:
 * - public/admin/ (the Cloudflare Access admin page). Set STARBORN_INCLUDE_ADMIN=1 for a build that keeps it.
 * - the PNG pyjama tiles, which have WebP copies beside them.
 * - nested archives and cordova.js stubs, should any reach public/.
 * scripts/check-bundle.mjs then fails the build if any of them, a world.json sample or a LaRobotica name is still there.
 */
const includeAdmin = process.env.STARBORN_INCLUDE_ADMIN === "1";
const keepOutOfBuilds = {
  name: "keep-out-of-builds",
  apply: "build" as const,
  closeBundle() {
    const outDir = resolve(rootDir, "dist");
    if (!existsSync(outDir)) return;
    if (!includeAdmin) rmSync(join(outDir, "admin"), { recursive: true, force: true });
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) {
          walk(full);
          continue;
        }
        const archive = /\.(zip|apk|aab|jar|7z|rar|tar|gz|tgz)$/i.test(name);
        const cordova = name.toLowerCase() === "cordova.js";
        const pjPng = /[\\/]art[\\/]companions[\\/]pj-tiles$/.test(dir) && name.endsWith(".png") && existsSync(join(dir, name.replace(/\.png$/, ".webp")));
        if (archive || cordova || pjPng) rmSync(full, { force: true });
      }
    };
    walk(outDir);
  },
};

/** The commit this build came from: Cloudflare Pages sets CF_PAGES_COMMIT_SHA, a local build asks git. Shown in bug reports only. */
function appCommit(): string {
  const fromPages = process.env.CF_PAGES_COMMIT_SHA;
  if (fromPages && /^[0-9a-f]{7,40}$/i.test(fromPages)) return fromPages.slice(0, 7);
  try {
    return execSync("git rev-parse --short=7 HEAD", { cwd: rootDir, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "unknown";
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  define: { __APP_COMMIT__: JSON.stringify(appCommit()) },
  base: "./",
  plugins: [dropUnusedDracoCopies, keepOutOfBuilds],
  build: {
    rollupOptions: {
      input: {
        main: resolve(rootDir, "index.html"),
        changelog: resolve(rootDir, "changelog.html"),
      },
    },
    // The lazy three.js chunk (Phase 3B) is about 650 kB raw / 165 kB gzip by design (it now also holds GLTFLoader, DRACOLoader and the pilot companion) and loads only on demand.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
