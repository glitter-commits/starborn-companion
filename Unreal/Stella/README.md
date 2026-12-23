# Stella wardrobe for Unreal Engine 5.8

This is an isolated C++ project. Open Stella.uproject on Windows with UE 5.8 and its C++ build tools. The web client, APK, existing saves and launch maps are unchanged. The sample starts on the engine Entry map with an inspection camera and a Wardrobe panel. The Pocket Observatory environment, audio, animation clips and production character assets are external inputs.

## First run

1. Close Unreal Editor. In PowerShell from this directory run `./Tools/Setup.ps1 -CatalogueOnly`. Supply `-UE 'D:\Epic\UE_5.8'` for a custom install. This builds StellaEditor and creates BP_Stella, DT_StellaVariants and material assets under /Game/Characters/Stella. The first run needs a working shader compiler. Review Saved/Logs for errors. Generators skip assets that already exist. Inspect any partial assets after errors before retrying.
2. Prepare one bound body named SK_Stella_Body and 48 separately bound heads named SK_Stella_Head_01 to SK_Stella_Head_48. Use one .glb, .vrm or unpacked .fbx per name, with a single root, the complete body hierarchy, identical bind transforms, scale and origin. Keep all sleeve bones in the exported armature. Add accessory branches only below shared parents. Export separate parts from the same rest pose. Full avatars require a split in Blender first.
3. Prepare the open neck boundary as described below. Run `blender -b --factory-startup --python-exit-code 1 -P Tools/prepare.py -- D:/Stella/Source D:/Stella/Batch01` into a fresh folder. Check audit.json for failed files, extra bones and facial names. The converter reads glTF skin and shapes from VRM. Recreate VRM spring definitions, expressions and materials separately. A Tripo static surface cannot supply these. Avoid changing normals or welding the two meshes independently.
4. Import the body FBX manually as /Game/Characters/Stella/SK_Stella_Body with a new skeleton named SKEL_Stella in the same folder. Import normals and tangents. Import a looping breathing animation as Animation/A_Stella_Idle against that skeleton. Save and close the editor.
5. Run `./Tools/Setup.ps1 -FbxFolder D:/Stella/Batch01`. The importer uses FbxImportUI. If Interchange ignores the factory options, use the legacy FBX importer for this batch or import the prepared heads manually. Select SKEL_Stella, import morphs and tangents, disable automatic physics creation, retain missing skin bones and confirm unique names in Heads/. For manual imports run Setup.ps1 again without -FbxFolder. The setup commandlet creates the animation graphs.
6. Complete the physics and material assignments below. Run the Unreal Automation tests under Starborn.Stella in Session Frontend. The Assets check deliberately fails if character assets are incomplete. Play the Entry map, then test in the actual room. The wardrobe requires a loaded table and a valid body. The native game mode only starts the inspection scene. In an existing game place BP_Stella and create a StellaWardrobe widget in Sky & Room, calling ShowInventory with that actor’s Appearance component.

## Neck check in Blender

Use a welded, smoothly shaded reference. Transfer the reference's custom split normals to both parts with Blender’s Data Transfer modifier (Face Corner Data → Custom Normals, identical topology where possible). Apply the transfer before exporting, preserve the normals, and keep the neck vertices fixed in all head shape keys. Export each part in the same world transform. This tool checks the imported geometry without modifying it.

The body can have a single open loop, or you can select the intended loop by putting `neck-anchor.json` in the source folder. For a body with several open boundaries supply the world coordinates of one neck vertex as a JSON array, for example `[0.0, 0.06, 1.42]`. Use the real coordinates after importing into Blender with the same settings as prepare.py. Select a single vertex in Edit Mode, return to Object Mode, and run this in the Blender console to print the array.

```python
o = bpy.context.object
print(list(o.matrix_world @ next(v.co for v in o.data.vertices if v.select)))
```

Each ring must be a closed cycle of boundary edges on one mesh object. Capped necks and disconnected partial rings need correction before conversion. The check accounts for coincident UV splits. It compares edge connectivity, positions within 0.00001 scene units, split normals within 0.25 degrees and normalised weights within 0.0001. Shape keys that move the seam beyond the position tolerance fail. Inspect each error in audit.json. The UE batch importer requires a passing neck result for every input. This check precedes FBX conversion. Inspect the final UE normals and LOD transitions separately.

Run `blender -b --factory-startup --python-exit-code 1 -P Tests/blender_neck.py` for synthetic positive and negative tests.

## Animation and fit

- The leader graph runs the idle, DefaultSlot and one component-space Rigid Body node. Assign a Physics Asset to the body. Make torso and hip capsules kinematic. Leave only the two sleeve chains simulated, lock translations, limit swing/twist, give angular drives a spring and damping, and enable cloth-to-torso/hip contacts. Keep neighbouring sleeve links from colliding. Tune radii and rest offsets on the actual mesh. This uses Rigid Body for capsule contacts in place of AnimDynamics/KawaiiPhysics. Do not also apply a second sleeve solver. Insert the project's neck look-at between the slot and simulation after identifying the actual neck axis and target. Montages use DefaultSlot.
- Identical rigs use Leader Pose. A head with additional bones instead runs ABP_Stella_CopyPose using the attached body, then ABP_Stella_HeadPhysics with the incoming pose and Rigid Body. Assign that head a separate Physics Asset with kinematic anchors and only its accessory chains simulated. The body always evaluates first. A matching skeleton pointer alone is insufficient. The runtime checks the hierarchy and local rest transforms before committing.
- Standardise shape names in Blender, including blink left/right, smile and the visemes in your speech driver. Drive Appearance.Face(name, weight) using the existing blink/expression/lip-sync events. Send zero when released. The component retains current weights across swaps. Missing shapes are ignored. It does not derive visemes from audio or automatically remap VRM presets.
- Match seam vertices, split normals, tangent orientation, bone weights, UV edges, texture colour and skin masks on each LOD. Transfer normals and skin weights from one welded reference before splitting. Keep the border fixed during decimation. Bind the same M_Stella_Master skin instance and SSP_Stella profile to both neck slots. Set SkinAlbedo, MicroDetail (seamless greyscale), SkinTint and TilesPerCm on the shared instance. The white defaults leave detail neutral. World-space detail can slide in motion, so test a turning character. Keep DetailStrength subtle. Inspect both neck sides in buffer visualisations for normals, base colour and roughness.
- Assign M_Stella_Robe, Trim, Glow, Hair and Eyes parents to corresponding opaque material slots via instances with their original Albedo. Keep any special hair cards/eye shading and expose the same tint parameter on those parents. PatternTexture defaults off. Channel 1 is reserved for the movable rim. Both meshes also accept channel 0. Adjust rim position for actual height. It illuminates eligible direct-light surfaces and is not a hair transparency solution.

## Inventory and editorial choices

The CSV is a starting catalogue with 12 signs × 4 proposed looks. Each row points to a different head. Primary colours are linear conversions from src/islands/robes.ts. PR #132 covers room layout. The trim, glow, names, neutral hair/eye multipliers and unlock distribution are editable. Generation from the repo requires a new output path, e.g. `python Tools/catalogue.py revised.csv`. Use the DataTable reimport workflow for intentional edits.

Provide InitialInventory and InitialVariant before spawning, or call SetInventory and ShowInventory on updates. Supply bOwnsZodiacRobe from this Starling's pearl-zodiac-robe purchase and OwnedProductIDs from the collection. Market silk requires token-{sign} as well. Moon veil uses natal Sun sign. Emberlight uses 1–4 completed Mars milestones, three signs per milestone. Use completed progress, not the label of the current step. Daybreak is available by default. OnEquipped is the hook for the host’s per-Starling save. The sample keeps selections in memory. No browser storage is read. Revert cancels the active request and restores the worn item. Call Revert when dismissing the host panel without confirming.

## Performance and acceptance

High, Epic (Ultra) and Cinematic request hardware Lumen. Low and Medium explicitly retain software Lumen with distance fields, overriding the stock quality policy. Test DX12/SM6 and both reflection and GI settings after applying scalability. Start on High for the 5070 Ti and Medium for the 3060. No GPU detection, measured frame-rate target or memory guarantee is implied. Head and optional pattern requests stream together. Material creation, shader warm-up, GPU upload and skeleton initialisation can still cost a frame. Profile cold and repeated swaps using Unreal Insights and stat GPU. Prewarm only measured hot choices and shader pipelines.

Test rapid 01 → 48 → 02 selections, revert during loading, a missing pattern, changed inventory during loading, and one accessory head followed by a standard head. Confirm the body animation instance stays identical and montage time keeps advancing, blink and visemes persist, no old pattern shows, and the rim misses the room. Check each LOD in both Lumen modes. Run `python -m unittest discover -s Tests` from this directory for the offline catalogue and configuration tests.

No engine or licensed art is redistributed. The available Tripo FBX was inspected in Blender and contained one static mesh with 949,376 vertices, zero bones and zero shape keys. The separate rig, head exports, animations, material textures, physics fitting and host integration are still required.

## Independent charms (36)

The Charms tab uses the original 12 × 3 names and saved keys, e.g. Scorpio's Crystal shard is `7.1`. DataTable row names are UE-safe (`Charm_07_1`); CharmID remains the original key. All 36 are selectable as in the existing appearance picker. No extra Bazaar purchase requirement is introduced. The host supplies RisingSign (0–11, or -1 if unknown) and InitialCharm from the existing pick for that Rising sign. No known Rising or saved choice means no automatic charm. OnEquipped is the separate save hook. Switching tabs preserves previews, and Revert on each tab restores only that part; revert both when closing without saving.

Only one movable UStaticMeshComponent is active. Its anchor has an editable transform beside the right hand; attach the anchor to an appropriate socket after fitting the body. Small bob and spin run only while visible, at no skeletal animation cost. An already loaded mesh swaps immediately; cold loads are asynchronous. The equipped mesh stays resident during preview. No head or body calls occur during charm changes.

Generate all 36 static-mesh FBXs using the web avatar’s existing procedural geometry. From the repository root (after npm ci):

```powershell
npx --no-install rolldown Unreal/Stella/Tools/export_charms.ts --platform node --format esm --file "$env:TEMP/starborn-charms.mjs"
node "$env:TEMP/starborn-charms.mjs" D:/Stella/CharmGLB
blender -b --factory-startup --python-exit-code 1 -P Unreal/Stella/Tools/charm_fbx.py -- D:/Stella/CharmGLB D:/Stella/CharmFBX
cd Unreal/Stella
./Tools/Setup.ps1 -CatalogueOnly -CharmFbxFolder D:/Stella/CharmFBX
```

Use fresh output folders. The generated geometry uses the existing web designs and the item's native zodiac element's default colours; live per-Starling shade overrides and painted detailed replacements are future integration work. Check material import (including emissive), sizing and the orbit anchor in UE. Enforce the legacy static FBX import options if necessary. The scripts skip existing UE assets. The 36 source exports were generated and converted successfully in Blender, but engine-level import and material checks remain pending. Run Starborn.Stella.Charms in Editor once those assets exist.

## Supplied Stella_fixed_v4 full rig (21/12/2026)

Ruby's Stella_Rigged_UE58.zip contains SK_Stella_Rigged.fbx and SK_Stella_Rigged.glb. Use the supplied FBX for Unreal import. Extract it outside the repository, then from the Unreal/Stella directory in PowerShell:

```powershell
./Tools/Setup.ps1 -CatalogueOnly -RiggedFbx D:/Stella/SK_Stella_Rigged.fbx -CharmFbxFolder D:/Stella/CharmFBX
```

Omit -CharmFbxFolder if the charm assets are already imported. The script creates the full mesh and reuses SKEL_Stella if present, with morphs, normals, imported textures and a generated physics asset. Check the legacy FBX importer settings, skeleton name and texture/material import manually if automated import differs. The source retains the existing artist materials rather than replacing the baked robe/skin/hair atlas. In particular, inspect Stella_FaceFX translucency or masking and texture assignments. The generated physics asset is a starting point, not a fitted spring simulation.

Open the project and play the inspection map. With no separate SK_Stella_Body the actor loads SK_Stella_Rigged, hides the child head, and displays eight facial diagnostic buttons (and neutral) in Looks. Charms work independently. The full rig stays in its imported rest pose unless an artist supplies and assigns an animation. No fake heads, room, voice or physics playback have been introduced. When the separate body is imported the original modular route is restored. You can explicitly assign the full mesh on BP_Stella to return to diagnostic mode. Run Starborn.Stella.FullRig in the editor after import.

Blender 4.3.2 verified both files: 99 bones, 40,950 triangles, 35,719 FBX vertices / 36,711 GLB vertices (different importer splits), no unweighted vertices, max four influences, three embedded images, eight moving facial morphs, finite evaluated coordinates in a small diagnostic arm pose. There are no animation clips. Both inputs remain unchanged. To reproduce:

```powershell
blender -b --factory-startup --python-exit-code 1 -P Tools/audit_full_rig.py -- D:/Stella/SK_Stella_Rigged.fbx D:/Stella/rig-audit.json
```

The full character has a fused major mesh component, including hair and robe. A head/hair weight-based cut at thresholds 0.2–0.8 yields multiple boundaries through hair/torso and cannot establish a simple neck ring. The artist must isolate/remesh the head with all hair and ears, create a matching clean neck opening on the torso, transfer custom normals and weights from a common reference, and supply the 48 independently rigged heads. Do not slice by height or duplicate the full body 48 times. The imported full rig is the rig reference, not one of the 48 head assets.

Rig-specific physics fitting: kinematic hips/spine/chest/upperChest/upper and lower arms and legs/head capsules; sleeve chains SleeveL0_1..3 through SleeveR3_1..3 (eight chains, 24 bones), skirt Skirt0/1/2/3/7_1..3 (15 bones), tail1..4 (4 bones); head physics HairInner/Outer L/R 1..4 (16 bones). Terminal _end bones have no influence and are chain guides. Use one body solver for sleeves/skirt/tail; keep hair simulation in the full body for a future full-rig animation or in the modular head's independent solver (never both). Actual capsules, constraints, look-at, material separation and LODs remain UE/artist work.

### Shared Starborn catalogue (24/12/2026)

The companion web branch and this dependent draft use identical `src/room/stellaCatalogue.json` data. Run `node scripts/export-stella-catalogue.mjs <fresh-output-directory>` from repository root, compare the generated tables, and import only after review. DT_StellaRobes has 12 independent presets; setup creates it without overwriting existing assets. Supply both SunSign and MoonSign in InitialInventory (existing Zodiac unlock rules still use SunSign for backwards compatibility). Moon picks the default head, Sun picks the default elemental outfit, Rising picks charm variant 0. The Robes tab previews and equips only purchased robe + matching coin overrides, or the default Sun outfit. Head swaps do not reassign body colours. This is source-only: UE 5.8 compilation, actual materials, modular rig, neck seams, facial physics and authored aura are not verified. The painted web preview is not a 3D render match; custom shades and save synchronisation remain pending.
