# Starborn Companion: Phase 4C Spec (Crescent-moon centrepiece)

| | |
| --- | --- |
| **Status** | **Draft for Kimi's review.** This PR changes only this document and no app code. It opens as a **draft PR**, and only Kimi merges. Decisions **C1 to C4** (section 6) are **locked as (a)** by Kimi on 12 December 2026. |
| **Baseline** | `main` at `e3e593c` (includes PRs #18 to #21), Phase 4B live. **357/357 tests** pass. |
| **Depends on** | Draft PR #15 (Painted Room 3D pilot), **rebased onto current `main` and re-tested first**. #15 adds the lazy `GLTFLoader` + `DRACOLoader` (`src/room/companion3d.ts`, decoder self-hosted in `public/draco/`). 4C reuses that loader instead of adding a second one (decision C2). Note: #15 as it stands is based on an old `main`, and its diff against `fce9e3c` deletes the Phase 4A and 4B server, client and tests. It must not be merged without the rebase. |
| **Design reference** | `DESIGN.md`, `PHASE-3-SPEC.md` (Sky & Room, 2D fallback rules), `PHASE-4-SPEC.md`. |

Every existing file and function named below was checked against `fce9e3c`. Anything marked **(new)** does not exist yet.

---

## 1. Purpose

Kimi's twisted gold-and-midnight-blue crescent-moon sculpture becomes the centrepiece of the **Shared Sky** view: the globe of birth places sits cradled in the curve of the crescent, so the friends feature has a signature look.

It is **decoration only**. It carries no data, no names and no positions, and it changes nothing about what is shared (the Phase 4 privacy contract is untouched).

There is no separate "Circle scene" in the app today. Shared Sky is the globe tab in `src/room/roomView.ts` (tabs: Room, Shared Sky, Flat view), drawn by `src/room/scene3d.ts` in 3D and `globeSvg()` in `src/room/fallback2d.ts` in 2D. 4C adds the sculpture there rather than building a new screen (decision C1).

## 2. The asset

| | |
| --- | --- |
| Model | Web-ready Draco `.glb`, **367 KB**, **24,066 triangles**, compressed from a 53.5 MB source. Matte finish, sits on the ground, hanging four-point stars intact. |
| Backup | Two 2.5D storybook cutouts (already saved). |
| Location in repo **(new)** | `public/models/crescent-moon-draco.glb` and `public/models/crescent-moon-cutout.webp` (exact file names to be confirmed by the coding agent from Kimi's saved files). |
| Credit | Kimi's own sculpture. If it was generated or cleaned in a third-party tool whose terms ask for credit, add a line to `public/NOTICE.txt`. |

## 3. How it loads (size budget)

The entry bundle must not grow. Today it is **63.03 kB gzip** (main) plus the **9.39 kB** Friends chunk.

1. **Entry bundle unchanged.** No import of the model, the loader or three.js from the entry. Budget: main stays within **+0.5 kB gzip** of 63.03 kB (copy strings and one flag only).
2. **Fetched on demand.** The `.glb` is requested only when the player opens **Shared Sky in 3D mode**, never on app open, never in the Room tab, never in Flat view.
3. **Fetched once.** Cache the parsed model for the session, so switching tabs does not re-download it. The site's normal caching handles repeat visits.
4. **Hard limits:** model file **≤ 400 KB**, **≤ 25,000 triangles**, cutout image **≤ 120 KB**. A test fails the build if a committed file is over its limit.
5. **The globe shows first.** The globe and pins render immediately. The sculpture fades in when it has loaded. If it has not loaded within **8 seconds**, or the load fails, the cutout is used and nothing errors.
6. **Data saver:** if `navigator.connection.saveData` is true, skip the model and use the cutout.

## 4. Fallbacks (2.5D cutout)

The cutout is drawn behind the globe in the same place the model would be, using the same rules as the rest of Sky & Room (`chooseMode()` in `src/room/roomData.ts`):

| Situation | What shows |
| --- | --- |
| 3D, model loaded | The 3D crescent cradling the globe. |
| No WebGL, the 3D chunk failed, or the context was lost | Cutout behind the flat globe SVG. |
| Player chose **Flat view** | Cutout behind the flat globe SVG. |
| Model slow (over 8 s), failed, or data saver on | Cutout (in 3D: as a flat plane behind the globe; in 2D: behind the SVG). |
| `prefers-reduced-motion: reduce` | The 3D crescent still shows if it loads, but **completely still**: no idle sway, no fade, no star twinkle. (C3: or use the cutout instead.) |

## 5. Look and behaviour

- The globe sits in the inner curve of the crescent. The sculpture never covers a pin, a pin label or the drag area: pins stay tappable everywhere they are today.
- The sculpture does **not** rotate with the globe when the player drags it. It stays fixed, like a stand.
- Idle motion (only without reduced motion): the hanging stars sway gently, at most a few degrees, slow enough to be calm.
- Lighting matches the existing Shared Sky lights in `scene3d.ts`. No new light that changes how pins look.
- Works in light and dark themes. Pin colours are unchanged by 4C: the current companion in `--ember`, your other companions in `--gold`, and friends' companions in pale blue (`--friend-pin`, merged in PR #21).
- **Accessibility:** the sculpture is decorative: `aria-hidden` in 2D, and the globe's existing `GLOBE_ARIA` / `GLOBE_ARIA_FRIENDS` labels are unchanged. Nothing new needs to be announced.
- **No new copy is required.** If C4 adds a caption, it goes in `src/room/roomCopy.ts` and follows the "app's own names only" rule.

## 6. Decisions for Kimi

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| **C1** | Where does it sit? | (a) Shared Sky: the globe cradled in the crescent. (b) A new Circle tab showing the sculpture with circle members. | **Locked: (a)** (12 Dec 2026). **(a).** No new screen, and it works for players who have never shared. |
| **C2** | Which loader? | (a) Reuse #15's loader, so #15 is rebased and merged first. (b) 4C adds its own loader and does not wait for #15. | **Locked: (a)** (12 Dec 2026). **(a).** One loader and one Draco decoder in the app, not two. |
| **C3** | Reduced motion | (a) 3D but completely still. (b) Always the cutout. | **Locked: (a)** (12 Dec 2026). **(a).** Reduced motion is about movement, not 3D. |
| **C4** | Shown when? | (a) Always in Shared Sky. (b) Only when the companion is in a circle. | **Locked: (a)** (12 Dec 2026). **(a).** It is decoration with no data, so there is nothing to hide. |

## 7. Tests (Vitest, alongside the existing 353)

1. **Bundle:** the entry chunk contains no reference to `crescent-moon`, `GLTFLoader` or `DRACOLoader` (same style as `tests/phase4a-bundle.test.ts`).
2. **File limits:** the committed `.glb` is ≤ 400 KB and the cutout ≤ 120 KB.
3. **Mode choice:** a pure function **(new)**, for example `centrepieceMode({ mode, saveData, loaded, timedOut, reducedMotion })`, returns `model`, `model-still` or `cutout` for every row of the section 4 table.
4. **Timeout:** with a fake clock, a model that has not loaded after 8 s gives `cutout`, and a late load does not swap it back mid-view.
5. **2D:** `globeSvg()` output includes the cutout behind the globe, marked `aria-hidden`, and the pins and labels are unchanged.
6. **Pins:** with the sculpture present, every pin keeps its tap target (no regression in the existing globe tests).
7. **Live check before merge (manual):** Shared Sky on a phone with throttled network shows the globe first and the crescent within a few seconds; Flat view shows the cutout; reduced motion shows a still crescent.

## 8. Order of work

1. Done: Claude reviewed this spec, and Kimi locked C1 to C4 (all (a), 12 December 2026) and merged it.
2. Done: PR #15 rebased onto `main`, full suite re-run, reviewed and merged (C2 is (a)).
3. Phase 4C build as a draft PR: assets, loading, fallbacks, tests.
4. Claude reviews; Kimi merges and approves the deploy.
5. Roadmap PDF refreshed.
