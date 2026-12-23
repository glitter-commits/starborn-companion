# Stella and sanctuary integration · 24/12/2026

## Sanctuary preservation

Reconciled with main ac71fc7, which already includes PR #198. Retained its three original models, Island Spaces switcher, progress indicator, shared stock GLTFLoader, orbit/walk and touch controls, painted fallback, credits and tests. No duplicate sanctuary entry/viewer. Added a build-time presence gate so missing files fall back without issuing a request. A failed hosting request or malformed file still requires runtime fallback; actual device performance and browser screenshots require verification.

Existing published assets are at public/models/sanctuary/:
- gothic_library.glb and library.glb: meshopt + WebP, optimised by PR #198 under the hosting limit. This differs from the initial stock-only export request; not re-encoded here.
- greenhouse_park.glb: WebP + mesh quantisation. Credits list CC BY-NC 4.0. Keep the existing asset and credits; commercial/patron distribution needs separate permission or a lawfully licensed replacement. No new external asset added.

## Shared catalogue

- Canonical source: `src/room/stellaCatalogue.json`; 48 head and 36 charm IDs/labels from draft PR #194; 12 original robe records, with default elemental Sun colour separately recorded.
- `node scripts/export-stella-catalogue.mjs path/to/fresh/output` writes the three UE DataTable CSVs without overwriting existing files. Head and charm outputs match the original PR #194 CSVs byte-for-byte.
- Default Moon head (first sign's Daybreak ID), Sun body with elemental clothing (owned robes can override), Rising charm variant 0 (none if unknown). 48 × 12 × 36 = 20,736 combinations, not 20,736 assets. Existing web source overrides and save keys remain unchanged.
- Wardrobe head tab lists the four planned variants of the selected sign. Actual separate rigged heads are not supplied; the existing painted head remains the preview. No fake head geometry or unlocks.
- UE follow-up: PR #200 targets draft #194, not main. Independent robe table and preview/equip; source only, UE 5.8 compilation, neck seams, morphs, extra bones and spring physics require engine validation.
- Parity gaps: web painted/procedural vs Unreal skeletal/static; custom shades, aura visuals, head/body source overrides and equipment persistence transfer are not synchronised.

## Verification and render optimisation

The viewer renders on changes rather than continuously at rest, starts drawing after the model arrives, and disposes resources even if the modal closes while streaming. For desktop/mobile browser proof, use `npm run build`, start `npm run preview` and run `CHROME_PATH=/path/to/chrome node scripts/verify-sanctuary-ui.mjs`. It records actual room readiness, pre-entry GLB requests and console/network errors at 1280×800 and 360×800. Improved ambient lighting, reduced fog and widened the portrait entry camera to preserve readability while staying dark. Build passed; full suite on this environment: 1,097 passed, 46 failed in nine browser files (including Chromium page crashes). A physical GPU/mobile test is still recommended.

Targeted screenshot run: all three rooms ready at both 1280×800 and 360×800; zero console errors, zero failed requests, and no pre-entry GLB requests or horizontal overflow. Mobile wardrobe Close remains visible when the panel scrolls. The eight PNGs and test logs are provided separately. The existing assets are scene models rather than fully modelled individual interiors.
