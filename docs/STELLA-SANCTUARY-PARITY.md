# Stella and sanctuary integration · 24/12/2026

## Sanctuary asset gate

The three requested files are absent from main b91e827 and the supplied project archives. No substitute mesh is included. The three entry points use existing painted Starborn rooms with an explicit pending-model note. When the original GLBs are supplied, add each under the real models directory with its author, source and free-use licence in public/models/CREDITS.md. The Vite manifest includes only matching credited files present at build time. The two library originals exceed Cloudflare Pages' 25 MiB individual-file limit; supply an optimised version below that limit (preserving WebP and standard mesh quantisation) or agree on separately hosted assets. Do not rename substitute meshes to the expected filenames.

The three-dimensional viewer is lazy on entry, uses the existing stock GLTFLoader, has orbit/pinch and direction buttons, renders on change, caps pixel ratio, and frees GPU resources on departure. It provides a painted fallback when WebGL or parsing fails. Walk controls are free camera movement, not collision-aware navigation; the real models need visual alignment and performance checks after import. Existing room and island art remains unchanged.

## Shared catalogue

- Canonical source: `src/room/stellaCatalogue.json`. Head and charm IDs/labels are preserved from draft PR #194. The 12 robe records are the original web presets, with the default elemental Sun colour separately recorded.
- `node scripts/export-stella-catalogue.mjs path/to/fresh/output` writes the three UE DataTable CSVs and refuses to overwrite files. The first two outputs match the original PR #194 CSVs byte-for-byte.
- Default slots: Moon head (first sign's Daybreak ID), Sun body with elemental outfit (owned robes can override), Rising charm variant 0 (none if unknown); 48 × 12 × 36 = 20,736 catalogue combinations, not 20,736 assets. Existing web source overrides and save keys remain unchanged.
- The wardrobe head tab lists the four planned variants of the selected head sign; all still use the established painted head because individual head mesh exports are unavailable. The real heads, common neck seam, morphs, extra bones and UE animation/physics require an asset import and engine verification. The web catalogue is not a promise of identical rendered models.
- UE follow-up: separate dependent review against `codex/stella-ue58` (PR #194), not merged. It imports an independent robe table and separates head and robe preview. Actual shaders and rig assets require an Unreal 5.8 editor/device pass; no Unreal binaries are shipped here.
- Parity gaps: web is painted/procedural, Unreal is skeletal/static; custom colour shades, aura visuals, head/body source overrides and persisted equipment transfer across engines are not implemented. Existing web robes still follow their existing inventory rules and no new unlocks are granted.
