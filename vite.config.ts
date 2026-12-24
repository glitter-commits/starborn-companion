import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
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
    leaveOutUnplacedModels(outDir);
    // Include lazy chunks, room models and local artwork on the very first online visit.
    const worker = resolve(outDir, "sw.js");
    if (existsSync(worker)) {
      const files = readdirSync(outDir, {recursive:true,encoding:"utf8"})
        .map(file => file.replaceAll("\\", "/"))
        .filter(file => /^(assets|art|icons|draco|models)\//.test(file) || /^(privacy.html|theme-init.js|sw-register.js|camp-night.mp3|favicon.svg)$/.test(file))
        .filter(file => statSync(resolve(outDir,file)).isFile());
      writeFileSync(worker, readFileSync(worker,"utf8").replace("/* offline files */", JSON.stringify(files)));
    }
  },
};

/**
 * Build trims (20/12/2026). Each file stays in public/ in the repo; it is only left out of the site and the APK:
 * - a .glb under models/ that no built code names (the spare models from Ruby's 3D dumps that no scene places yet). The
 *   check reads the built JS and HTML, so a model ships again by itself as soon as code loads it.
 * - draco/draco_decoder.js, the pure-JS Draco fallback that three only fetches when WebAssembly is missing. Every browser
 *   and Android WebView Starborn supports has WebAssembly, so the wasm decoder beside it is the one that loads.
 */
function leaveOutUnplacedModels(outDir: string): void {
  const files: string[] = [];
  const list = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) list(full);
      else files.push(full);
    }
  };
  list(outDir);
  const code = files.filter((f) => /\.(js|html)$/.test(f)).map((f) => readFileSync(f, "utf8")).join("\n");
  for (const f of files) {
    const rel = f.slice(outDir.length + 1).split("\\").join("/");
    if (/^models\/.+\.glb$/.test(rel) && !code.includes(basename(rel))) rmSync(f, { force: true });
  }
  rmSync(join(outDir, "draco", "draco_decoder.js"), { force: true });
}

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
  define: {
    __APP_COMMIT__: JSON.stringify(appCommit()),
    // Only files present at build time can be requested by the sanctuary viewer.
    __SANCTUARY_FILES__: JSON.stringify(["greenhouse_park.glb", "gothic_library.glb", "library.glb"]
      .map(name => "models/sanctuary/" + name)
      .filter(file => existsSync(resolve(rootDir, "public", file)))),
  },
  base: "./",
  plugins: [{
    name: "dark-app-palette",
    enforce: "pre",
    // Older saves retain data-theme for compatibility. Only the dark palette ships active.
    transform(code,id) {
      if (id.endsWith(".css")) return code.replaceAll('[data-theme="light"]', '[data-palette="light"]');
    },
  }, dropUnusedDracoCopies, keepOutOfBuilds],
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
