import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** 3D asset guardrails (docs/3d-asset-pipeline.md): every .glb shipped from public/ is compressed and inside its size budget. */
const budget = JSON.parse(readFileSync(path.resolve("scripts/model-budget.json"), "utf8")) as {
  heroFolder: string;
  heroMaxBytes: number;
  modelMaxBytes: number;
  compressedMeshExtensions: string[];
  sanctuaryMaxBytes: number;
  sanctuaryMeshExtensions: string[];
  sanctuary: string[];
  legacy: string[];
};
const legacy = new Set(budget.legacy);
const sanctuary = new Set(budget.sanctuary);
const publicDir = path.resolve("public");

function listGlb(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listGlb(full);
    return /\.gl(b|tf)$/i.test(entry.name) ? [full] : [];
  });
}

/** The JSON chunk of a binary glTF: header (12 bytes), then chunk length + "JSON" type. */
function glbJson(file: string): { extensionsUsed?: string[]; meshes?: unknown[]; images?: { mimeType?: string; uri?: string }[] } {
  const bytes = readFileSync(file);
  expect(bytes.toString("ascii", 0, 4), `${file} is not a binary .glb`).toBe("glTF");
  const length = bytes.readUInt32LE(12);
  expect(bytes.readUInt32LE(16)).toBe(0x4e4f534a);
  return JSON.parse(bytes.toString("utf8", 20, 20 + length));
}

const models = listGlb(publicDir).map((full) => ({ full, rel: path.relative(publicDir, full).split(path.sep).join("/") }));

describe("3D model budget", () => {
  it("finds the shipped models (PR 149-155 islands and the crescent)", () => {
    expect(models.length).toBeGreaterThan(50);
    expect(models.map((m) => m.rel)).toContain("models/crescent-moon-draco.glb");
  });

  it("ships no loose .gltf (raw models go through npm run optimize:models)", () => {
    expect(models.filter((m) => m.rel.endsWith(".gltf")).map((m) => m.rel)).toEqual([]);
  });

  it("ships no raw, uncompressed .glb: every model with meshes uses Draco or meshopt", () => {
    const raw = models
      .filter((m) => m.rel.endsWith(".glb") && !legacy.has(m.rel))
      .filter((m) => {
        const json = glbJson(m.full);
        const used = json.extensionsUsed ?? [];
        if (sanctuary.has(m.rel)) return (json.meshes?.length ?? 0) > 0 && !used.some((name) => budget.sanctuaryMeshExtensions.includes(name));
        return (json.meshes?.length ?? 0) > 0 && !used.some((name) => budget.compressedMeshExtensions.includes(name));
      })
      .map((m) => m.rel);
    expect(raw, "Run npm run optimize:models on these (docs/3d-asset-pipeline.md)").toEqual([]);
  });

  it("keeps PNG/JPEG textures out of shipped models (KTX2 or WebP only)", () => {
    const heavy = models
      .filter((m) => m.rel.endsWith(".glb") && !legacy.has(m.rel))
      .filter((m) => (glbJson(m.full).images ?? []).some((image) => /image\/(png|jpeg)/.test(image.mimeType ?? "") || /\.(png|jpe?g)$/i.test(image.uri ?? "")))
      .map((m) => m.rel);
    expect(heavy).toEqual([]);
  });

  it("only grandfathers older models that still exist (the legacy list can only shrink)", () => {
    const names = new Set(models.map((m) => m.rel));
    expect(budget.legacy.filter((rel) => !names.has(rel))).toEqual([]);
    expect(budget.legacy.length).toBeLessThanOrEqual(49);
  });

  it("keeps every model inside its size budget (heroes and props/scenes)", () => {
    const over = models
      .map((m) => ({ ...m, size: statSync(m.full).size, max: sanctuary.has(m.rel) ? budget.sanctuaryMaxBytes : m.rel.startsWith(budget.heroFolder) ? budget.heroMaxBytes : budget.modelMaxBytes }))
      .filter((m) => m.size > m.max)
      .map((m) => `${m.rel}: ${m.size} bytes > ${m.max}`);
    expect(over).toEqual([]);
  });

  it("serves the Draco and Basis decoders from the site itself (no CDN)", () => {
    for (const file of ["draco/draco_decoder.wasm", "draco/draco_wasm_wrapper.js"]) {
      expect(statSync(path.join(publicDir, file)).size, file).toBeGreaterThan(10_000);
    }
    // KTX2Loader with no transcoder path uses three's own basis_transcoder files, which Vite bundles into assets/.
    const ktx2 = readFileSync(path.resolve("node_modules/three/examples/jsm/loaders/KTX2Loader.js"), "utf8");
    expect(ktx2).toContain("new URL( '../libs/basis/basis_transcoder.wasm', import.meta.url )");
    const loader = readFileSync(path.resolve("src/room/gltfParts.ts"), "utf8");
    expect(loader).not.toMatch(/setTranscoderPath|https?:\/\//);
    expect(loader).toContain("setKTX2Loader");
    expect(loader).toContain("detectSupport");
    for (const file of ["src/room/scene3d.ts", "src/islands/modelPeek.ts", "src/islands/runWalk.ts"]) {
      expect(readFileSync(path.resolve(file), "utf8"), file).toContain("useRenderer(renderer)");
    }
  });
});
