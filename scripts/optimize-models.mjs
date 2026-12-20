#!/usr/bin/env node
/*
 * npm run optimize:models
 * Turns raw .glb files dropped in assets-raw/ into small, phone-ready copies in public/models/ (same sub-folders).
 *   - Draco geometry compression (decoded in the app by public/draco).
 *   - Textures shrunk to a mobile cap: 1024 px for models in assets-raw/heroes/, 512 px for everything else.
 *   - Textures encoded to KTX2/Basis GPU textures (decoded by public/basis): ETC1S for colour (base colour, emissive),
 *     UASTC for data maps (normal, metal/rough, occlusion). Needs the KTX-Software `ktx` tool on PATH (or KTX_BIN).
 *     Without it, pass --no-ktx2 to keep WebP textures instead (still resized).
 * Then checks the size budget in scripts/model-budget.json and prints a before/after table.
 * A model still over budget can be thinned with --simplify 0.5 (keeps about half the triangles).
 * Usage: node scripts/optimize-models.mjs [file.glb ...] [--in assets-raw] [--out public/models] [--simplify 0.5] [--force] [--no-ktx2]
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { dedup, draco, getTextureColorSpace, prune, resample, simplify, textureCompress, weld } from "@gltf-transform/functions";
import draco3d from "draco3dgltf";
import { MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const budget = JSON.parse(readFileSync(new URL("./model-budget.json", import.meta.url), "utf8"));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
};
const inDir = resolve(option("--in", "assets-raw"));
const outDir = resolve(option("--out", "public/models"));
const force = flag("--force");
const useKtx2 = !flag("--no-ktx2");
const KTX = process.env.KTX_BIN || "ktx";
const ratio = Number(option("--simplify", "1"));
const named = args.filter((arg, i) => !arg.startsWith("--") && !["--in", "--out", "--simplify"].includes(args[i - 1]));

if (useKtx2 && spawnSync(KTX, ["--version"], { encoding: "utf8" }).status !== 0) {
  console.error("optimize:models: the KTX-Software `ktx` tool was not found (needed for KTX2 textures).");
  console.error("  Install it from https://github.com/KhronosGroup/KTX-Software/releases (v4.3 or newer), or set KTX_BIN.");
  console.error("  Or run with --no-ktx2 to keep WebP textures.");
  process.exit(2);
}

function listGlb(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return listGlb(full);
    return /\.glb$/i.test(entry.name) ? [full] : [];
  });
}

const inputs = named.length ? named.map((file) => resolve(file)) : listGlb(inDir);
if (!inputs.length) {
  console.log(`optimize:models: no .glb files in ${relative(process.cwd(), inDir) || "."}. Drop raw models there first (docs/3d-asset-pipeline.md).`);
  process.exit(0);
}

const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "draco3d.decoder": await draco3d.createDecoderModule(),
    "draco3d.encoder": await draco3d.createEncoderModule(),
    "meshopt.decoder": MeshoptDecoder,
  });

const floorPow2 = (n) => 2 ** Math.floor(Math.log2(Math.max(1, n)));

/** Resizes to a power of two within the cap, then encodes to KTX2 with the `ktx` tool. */
async function toKtx2(image, cap, colour, work) {
  const meta = await sharp(image).metadata();
  const width = Math.max(4, Math.min(cap, floorPow2(meta.width ?? cap)));
  const height = Math.max(4, Math.min(cap, floorPow2(meta.height ?? cap)));
  const png = join(work, "in.png");
  const out = join(work, "out.ktx2");
  await sharp(image).resize(width, height, { fit: "fill" }).ensureAlpha().png().toFile(png);
  const encode = colour
    ? ["--format", "R8G8B8A8_SRGB", "--encode", "basis-lz", "--qlevel", "160"]
    : ["--format", "R8G8B8A8_UNORM", "--encode", "uastc", "--uastc-quality", "2", "--zstd", "18"];
  const run = spawnSync(KTX, ["create", ...encode, "--generate-mipmap", png, out], { encoding: "utf8" });
  if (run.status !== 0) throw new Error(`ktx create failed: ${run.stderr || run.stdout}`);
  return { data: new Uint8Array(readFileSync(out)), width, height };
}

const rows = [];
let overBudget = 0;
for (const file of inputs) {
  const rel = relative(inDir, file);
  const target = rel.startsWith("..") ? join(outDir, file.split(sep).pop()) : join(outDir, rel);
  // Named as it sits under public/ (output defaults to public/models), which is how the budget file names folders.
  const outRel = "models/" + relative(outDir, target).split(sep).join("/");
  const hero = outRel.startsWith(budget.heroFolder);
  const cap = hero ? budget.heroTextureMax : budget.propTextureMax;
  const maxBytes = hero ? budget.heroMaxBytes : budget.modelMaxBytes;
  const before = statSync(file).size;
  if (!force && existsSync(target) && statSync(target).mtimeMs >= statSync(file).mtimeMs) {
    rows.push({ model: outRel, before, after: statSync(target).size, maxBytes, note: "up to date" });
    continue;
  }
  const doc = await io.read(file);
  // Geometry goes out as Draco: drop meshopt/quantisation that came in with the raw file.
  for (const ext of doc.getRoot().listExtensionsUsed()) {
    if (["EXT_meshopt_compression", "KHR_mesh_quantization"].includes(ext.extensionName)) ext.dispose();
  }
  await doc.transform(dedup(), prune(), weld(), resample());
  if (ratio > 0 && ratio < 1) {
    await MeshoptSimplifier.ready;
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 }));
  }
  let textures = 0;
  if (useKtx2) {
    const work = mkdtempSync(join(tmpdir(), "starborn-ktx-"));
    try {
      for (const texture of doc.getRoot().listTextures()) {
        const image = texture.getImage();
        if (!image || texture.getMimeType() === "image/ktx2") continue;
        const colour = getTextureColorSpace(texture) === "srgb";
        const { data } = await toKtx2(image, cap, colour, work);
        texture.setImage(data).setMimeType("image/ktx2");
        if (texture.getURI()) texture.setURI(texture.getURI().replace(/\.[a-z0-9]+$/i, ".ktx2"));
        textures++;
      }
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
    if (textures) doc.createExtension(KHRTextureBasisu).setRequired(true);
    for (const ext of doc.getRoot().listExtensionsUsed()) {
      if (["EXT_texture_webp", "EXT_texture_avif"].includes(ext.extensionName)) ext.dispose();
    }
  } else {
    await doc.transform(textureCompress({ encoder: sharp, targetFormat: "webp", resize: [cap, cap] }));
  }
  await doc.transform(prune(), draco({ method: "edgebreaker" }));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, await io.writeBinary(doc));
  const after = statSync(target).size;
  if (after > maxBytes) overBudget++;
  rows.push({ model: outRel, before, after, maxBytes, note: `${textures} KTX2 textures, cap ${cap}px` });
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
console.log("\nModel | before | after | saved | budget");
for (const row of rows) {
  const saved = row.before ? Math.round((1 - row.after / row.before) * 100) : 0;
  const flagText = row.after > row.maxBytes ? "OVER" : "ok";
  console.log(`${row.model} | ${kb(row.before)} | ${kb(row.after)} | ${saved}% | ${flagText} (${kb(row.maxBytes)}) ${row.note}`);
}
if (overBudget) {
  console.error(`\n${overBudget} model(s) are over budget. Simplify the mesh or split it before committing.`);
  process.exit(1);
}
