# 3D model wishlist (for Tripo, when there are credits)

19/12/2026. Nothing here has been generated. Ranked: Starlings first, then shop keepers, then props.

## How a Starling model plugs in
- The walks use the painted sprite today. A simple 3D figure is in the repo behind a switch: `WALKER_3D` in `src/islands/walker3d.ts` (or set localStorage `starborn.walker3d` to `1` on one device to preview).
- For each sculpted Starling: generate, rig, and add a walk and an idle animation in Tripo. Export GLB.
- Shrink it: `npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 512 --simplify-ratio 0.4`. Aim under 400 KB each.
- Save as `public/models/starlings/<sign>.glb`. It should stand on y 0, face +z, and be about 1.1 units tall.
- Code still to write: in `buildWalker`, load the GLB for the Starling's Moon sign (the head sign the sprite uses) with `loadPart`, play "walk" while moving and "idle" when still with an AnimationMixer, and keep the shape figure as the fallback while it loads. Then set `WALKER_3D = true`.

## Shared style line (start every prompt with this)
> Cute chibi fantasy creature character, stylised hand-painted low-poly game model, big head and small body, soft rounded shapes, velvet plum and gold celestial palette with warm rim light, friendly face, standing in a neutral A-pose, full body, single character, plain background, no text.

## 1. The twelve Starlings
| # | Sign | Prompt (add after the style line) |
|---|------|-----------------------------------|
| 1 | Aries | A fluffy ram Starling with curled horns, floppy ears and an oval muzzle, wearing an armoured tunic with big angled shoulder pads, a belt and a gold chevron. Ember orange and gold. |
| 2 | Taurus | A sturdy bull Starling with wide upward horns, wearing a broad heavy coat with wide shoulders. Meadow green and gold, a gold coin charm. |
| 3 | Gemini | A twin Starling with a head split down the middle in two tones and two small hovering stars, wearing a split tunic with twin panels and a short capelet. Lilac and pale gold. |
| 4 | Cancer | A cute crab Starling with a shell cap, tiny eye stalks and little cheek pincers, wearing a rounded shell cloak. Moonlit silver, soft pink and pearl. |
| 5 | Leo | A lion Starling with a sun-ray mane, wearing a regal cape with a high collar and a gold clasp. Sun gold and warm amber. |
| 6 | Virgo | A maiden Starling with a hood, braided side tufts and a wreath of wheat and blossom, wearing a neat belted robe. Sage green and cream. |
| 7 | Libra | A serene celestial Starling with tiny wing ears and a gold brow band, wearing a symmetrical draped robe with wide sleeves and a sash. Rose quartz pink and gold. |
| 8 | Scorpio | A scorpion Starling with a curled stinger tail and small pincers, wearing a dark hooded cloak. Deep amethyst and black with a violet glow. |
| 9 | Sagittarius | An archer Starling with pointed ears, wearing a travel cloak with a diagonal sash and a quiver of arrows. Indigo and comet gold. |
| 10 | Capricorn | A sea-goat Starling with tall ridged horns swept back, a goatee tuft and little fin ears, wearing a structured long coat with a button line. Slate grey and waratah red. |
| 11 | Aquarius | A star-bearer Starling with a hood, a glowing wave visor and floating droplet ears, wearing a layered tunic with two wave hem bands. Teal and neon aqua. |
| 12 | Pisces | A fish Starling with soft fin ears and a flowing tail fin, wearing a shimmering scale robe with bubbles. Opal, lagoon blue and pearl. |

Start with the signs Ruby plays most, then the rest.

## 2. Shop keepers (Jojo's Bazaar)
Same style line, but "friendly human shopkeeper" in place of "creature".
1. **Penny Lane** (The Mint): emerald and brass vest over a rolled-sleeve shirt, dark trousers, a jeweller's loupe on her collar, a velvet coin satchel, flipping a star coin.
2. **Sage** (Vines by Sage): cream linen tunic, soil-dusted canvas apron, leather sandals, hair braided with herbs and ivy, a small brass plant mister.
3. **Scout** (Send it with Scout): navy utility jacket with rolled cuffs, cargo shorts, canvas mailbag full of envelopes, aviator goggles, a pen behind one ear.
4. **Pearl** (Tidepool Trade): seafoam wrap top, mother-of-pearl and sea-glass necklaces, cuffed sailor trousers, a bandana, a pearl ring.

They would replace the flat keeper signs in `src/islands/shoreWalk.ts`. An idle animation is enough.

## 3. Props
1. The four hanging shop signs (wooden, one per shop).
2. Twelve island coins as chunky 3D tokens (the 2D art is in `public/art/coins/`).
3. Mystery Tidepool Crate (sealed driftwood crate) and its furniture, rug and wall art.
4. 12-Slot Wall Coin Case (walnut frame, velvet lined).
5. Castle Freyjania pieces for the Leo island (golden domes, palace cat, throne).

Props cap: under 250 KB each after shrinking. Add every model to `public/models/CREDITS.md`.
