import { execSync } from "node:child_process";
import { resolve } from "node:path";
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
  plugins: [dropUnusedDracoCopies],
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
