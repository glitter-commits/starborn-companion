import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  build: {
    // The lazy three.js chunk (Phase 3B) is about 550 kB raw / 140 kB gzip by design and loads only on demand.
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
