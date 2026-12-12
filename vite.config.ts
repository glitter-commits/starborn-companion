import { defineConfig } from "vitest/config";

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

export default defineConfig({
  base: "./",
  plugins: [dropUnusedDracoCopies],
  build: {
    // The lazy three.js chunk (Phase 3B) is about 650 kB raw / 165 kB gzip by design (it now also holds GLTFLoader, DRACOLoader and the pilot companion) and loads only on demand.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
