# 3D asset pipeline (Draco + KTX2)

Every `.glb` the app ships lives in `public/models/`. Raw downloads (Sketchfab, Tripo, Blender exports) never go there directly.

## Add a model

1. Drop the raw `.glb` in `assets-raw/`, in the sub-folder it should end up in:
   - `assets-raw/garden/well.glb` becomes `public/models/garden/well.glb`
   - Characters and rigs go in `assets-raw/heroes/` (bigger texture cap and size budget).
   `assets-raw/` is git-ignored, so raw files never get committed.
2. Run the one command:

   ```
   npm run optimize:models
   ```

3. Check the table it prints (before, after, budget), then commit only the new file in `public/models/` and credit the artist in `public/models/CREDITS.md`.

Re-running skips models that are already up to date. Add `--force` to redo them, or name files: `npm run optimize:models -- assets-raw/camp/tent.glb`.

## What it does

- **Geometry:** dedup, weld, prune, then Draco compression (rigs, skins and animations are kept).
- **Textures:** resized to a power of two, max **1024 px for heroes**, **512 px for props and scenes**, then encoded as KTX2/Basis GPU textures: **ETC1S** for colour (base colour, emissive) and **UASTC** for data maps (normal, metal/rough, occlusion). KTX2 textures stay compressed in GPU memory, so they use about a quarter to an eighth of the VRAM of PNG/WebP.
- **Budget:** fails if a model is over its cap in `scripts/model-budget.json` (props/scenes 650 KB, heroes 1.2 MB). Still too big? Try `-- --simplify 0.5` (keeps about half the triangles), or split the model.

### Needs

- The KTX-Software `ktx` tool (v4.3+) on PATH, or `KTX_BIN=/path/to/ktx`: https://github.com/KhronosGroup/KTX-Software/releases. Without it, `npm run optimize:models -- --no-ktx2` keeps WebP textures (still resized and Draco-compressed).
- Everything else comes with `npm ci` (`@gltf-transform/*`, `draco3dgltf`, `meshoptimizer`, `sharp`).

## In the app

`src/room/gltfParts.ts` holds the only `GLTFLoader`, with `DRACOLoader`, `KTX2Loader` and the meshopt decoder. Decoders are served from the site, so nothing comes from a CDN and it works offline and in the APK: Draco from `public/draco/`, and the KTX2/Basis transcoder from three's own `basis_transcoder.js/.wasm`, which Vite bundles into `assets/` (so it always matches the three version). Every place that makes a `WebGLRenderer` calls `useRenderer(renderer)` so the KTX2 transcoder picks the right GPU format for the phone (ASTC, ETC2, BC...). Load models with `loadPart(url)`.

## Guardrails

`tests/model-budget.test.ts` (part of `npm test`) fails if any `.glb` under `public/` has meshes without Draco/meshopt, carries PNG/JPEG textures, or is over budget. Models shipped before this pipeline are listed under `legacy` in `scripts/model-budget.json` and left byte-for-byte as they were; the list can only shrink.
