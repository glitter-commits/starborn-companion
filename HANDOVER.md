> **Any AI (Claude, GPT, Codex, Copilot, Gemini): read this file first, and update it at the end of your work.** Never put secret values here (token names only).

# Starborn handover (updated 23/12/2026)

Repo: glitter-commits/starborn-companion. Live site: starborn-companion.pages.dev (Cloudflare Pages builds main by itself after every merge).

## Note (20/12/2026)
PR 67 (https://github.com/glitter-commits/starborn-companion/pull/67) merged latest main into `feat/bug-report-read` and resolved the admin page conflicts, keeping mark-as-read and the Starlings tab plus name search. `0007` on main is backups, so the nullable `read_at` column is `migrations/0008_bug_report_status.sql`. `read_at` was not already on main. Not merged and not deployed; still waiting on Ruby's go.

## Start here: where things stand

**Live now:** main at 999c1a1 (PR 179, merged on Ruby's "Push PR that need merging", 16:50 AWST 20/12). Merges on 20/12 since the 08:45 AWST copy (times AWST):
- PR 162: handover covering PRs 134 to 161. PRs 163, 164: iPhone card preview link, never on Android. PR 165: bigger phone on big desktop screens. PR 166: Inventory pings over walks, bag button. 08:38 to 09:37.
- PRs 167 to 175, the 3D walk upgrade: storybook HUD (167), glow, wind, balloons, motes, shadows (168), Draco + KTX2 model pipeline (169), synthesised sounds (170), island biomes and sky dome (171), living shops and landmark beacons (172), Photo Mode and postcards (173), adaptive graphics quality and FPS watchdog (174), day/night and cosy weather (175). 11:00 to 12:03. (PR 176 closed unmerged.)
- PR 177: softer walk glow on phones, squashed walk buttons fixed. PR 178: picture icons (boat, bag, element-coloured signs). 12:23 to 12:53.
- PR 180: goal card polish (progress pill, glowing trail, fold-out hints, cheer chime). 13:23.
- PR 179: Mars-sign goal copy in the room for all twelve signs; only Aries has stage art. Tests on main + 179: 1,042 passed, 54 skipped (11 browser files need Chrome). 16:50.

Earlier merges (times UTC, 19/12 unless marked):
- PR 134 (Codex): compact Sky & Room top bar, Changelog in the footer. 16:26.
- PR 135: earning rules spec, docs/EARNING-RULES.md (docs only). 16:33. PR 137: daily check-in pays a fixed +3 shards. 17:18. (PR 136 closed unmerged.)
- PRs 138 to 140: tidier Starling page, picture cards for the hub, picture buttons for Call, Friends and the tabs. 19:22 to 19:33.
- PRs 141 to 148: touch walk hint and Phone pill that tucks away (141), island chores your Starling notices + Coming Soon card (142), Cherry Cove rare catch (143), Dress them panel starts folded (144), brighter Bazaar signs (145), browser vs phone note (146), desktop sidebar layout (147), Twelve Shores painted coins + Dress them picture buttons (148). 19:50 to 21:01.
- PRs 149 to 152: Aries walk terrain, night sky and climb crystals (149), daily gems to collect and trade with Pearl (150), phone-shaped Phone button + Inventory pop-up and pick-up pings (151), 4 models kept from Ruby's first 3D dump (152, files only). 22:13 to 22:18.
- PR 153: island lighting, shadows, fog, ocean and gem glow (src/islands/atmosphere.ts). 23:08.
- PR 154: "Look up" button and free look in every 3D walk. 23:03.
- PR 155: second and third 3D dumps sorted (5 Sketchfab models + 21 Starborn pieces, files only). PR 156: gem models credited to Ruby. 23:05 to 23:07.
- PR 157: Play release blockers: release signing required, signed step never runs on PRs, full privacy policy. 23:42.
- PR 158: Play support email (starborncompanion@gmail.com, OK to publish) and a speech disclosure (mic notice + Settings > Privacy). 23:59.
- PR 159: privacy page says Starborn is for 13 and over. 00:25 20/12.
- PR 161: iPhone Home Screen card in iPhone browser tabs, keeps saved data once added to the Home Screen. 00:34 20/12. (PR 160 closed, replaced by 161 after a HANDOVER.md clash.)

**Google Play release status:** code side is ready (PRs 157 to 159). Not done yet:
- Ruby: Play developer account. A personal account needs a closed test with 12 testers for 14 days first (Discord recruit post is drafted).
- Ruby: add the four GitHub secrets STARBORN_KEYSTORE_BASE64, STARBORN_KEYSTORE_PASSWORD, STARBORN_KEY_ALIAS, STARBORN_KEY_PASSWORD, then build the signed AAB with a manual run of the Android APK workflow. Do not push an app-v* tag: the repo is public and a tag publishes a debug APK.
- Play forms: content rating, Data Safety, target audience 13+ (decided), feature graphic and screenshots. Ruby's prep PDF says the graphics are in a starborn-play-graphics folder, which is not in project files yet.
- Code still to do: versionCode 1 / versionName 0.1.0 in android/app/build.gradle need a bump before upload; word-code backups can be deleted from the admin Starlings tab when a player emails their code (PR 184, merged), but there is still no in-app delete button; the old /api/v1/rant endpoint still accepts notes (disclosed in privacy.html).
- Decided by Ruby: no player report button (Block + admin hide only); keep the phone's own speech service and disclose it.

**iPhone:** works as a Home Screen web app now (PR 161). App Store not started: needs Ruby's Apple Developer membership (US$99 a year), @capacitor/ios and a macOS build.

**Open PRs, all waiting on Ruby's "go":**
- PR 67 (draft, admin: mark bug reports as read): brought up to date with main on 20/12/2026. Migration is `0008_bug_report_status.sql` (`0007_backups.sql` is already on main). Waiting on Ruby's go. Not merged, not deployed.

**Questions only Ruby can answer:**
1. PR 67 is up to date with main (migration 0008). Merge it, or close it?
2. Earning rules: pick the numbers for the three gaps in docs/EARNING-RULES.md (chart goals, mini-games, selling).
3. PR 129 was merged from Ruby's GitHub account at 13:08 UTC 19/12 with no "go" in the chat. Many PRs now build on it, so it stays unless Ruby says otherwise.

**Not tested on a real Android phone yet:**
- The 3D walks: touch, joystick, speed, free look (154), lighting and shadows (153), Aries terrain and gems (149, 150), and the 167 to 175 upgrade (sounds, weather, Photo Mode, graphics quality).
- Mars goal line in the room (179) and the goal card polish (180).
- Stella's voice by ear. Needs a fresh APK: every PR builds one (GitHub Actions > Android APK > artifact). APKs from 18/12 still have the old robotic voice order.
- Room-first layout, picture buttons, phone-shaped Phone button and Inventory pop-up (132 to 151).
- The iPhone Home Screen card on a real iPhone (161).

**Not built yet:** mini-games, room art for crate finds, the PR 152 and 155 models are files only (not placed in any scene), sculpted Starlings from Tripo (needs credits; see docs/3D-MODEL-WISHLIST.md).

**Known gaps:** no CI runs the test suite (only the Android build and the Cloudflare build). Run `npm test` yourself before asking to merge (last full run 20/12: 1,023 passed).

## Deploy (only when Ruby says "deploy")
Remote Control on Ruby's PC RUBYNOVA, clone C:\Users\kimij\ai-playground\starborn-companion (never touch la-robotica).
1. git pull on main, npm ci
2. Run the build:admin steps in bash (cmd.exe breaks its env var syntax)
3. wrangler pages deploy dist --project-name starborn-companion --branch main --commit-hash <SHA>
Token: CF_GREENXGLITTER_TOKEN (Windows system env var, never print it). CF account 213a9aa1c2de7e104cbb5ac6d2329152. No DNS/settings changes.

## Rules
- No merge or deploy without Ruby's explicit go/deploy. Starborn stays 100% separate from LaRobotica.
- en-AU dates DD/MM/YYYY. Pink cherry blossoms ARE allowed (18/12), pink crystal OK. Never "Chaos", "Kimba", real or kids' names. Keep existing witch-hat icon.
- Browser tests that need the Starling at home must pin the clock (page.clock) — presence is date based.
- Run vitest before merging any Muse/Copilot content PR.

## Assets (Ruby: "use all usable", sort them yourself)
Shrink with: npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 256-512 --simplify-ratio 0.3-0.5. Caps: props < 250 KB, scenes < 650 KB. Credit CC-BY artists on the card + public/models/CREDITS.md.

In app (see assets-in-app/CREDITS.md):
- Taurus: meadow backdrop (nico_hartl), mushroom empty beds (QumoDone), stone well on Water (Pigcraft), cottage (Jungle Jim), cottage inside (dasy444, Sketchfab Standard), biscuits (Bagel, Sketchfab Standard), cake (charalamboscharalambous8).
- Aries: ember crystals (sofyamakingart), crater night sky (Jungle Jim).

Saved for later islands (assets-saved-for-later/):
- Enchanted forest diorama (nico_hartl, CC-BY) — a future forest shore.
- Village buildings (jeebs, CC-BY) — Jojo's Bazaar.
- Alchemist's workshop (Azura_SQ, CC-BY) — a future potion island (original 149 MB in project files).
- Deep space skybox planets — the Observatory island later (Ruby: "that space for observatory").

Set aside (can't use): Mario Kart 8 Sweet Sweet Canyon (ripped Nintendo asset).

## Next ideas
Place the PR 152/155 models in the walks. Extend the daily gem hunt to the other walks if Ruby likes it.

## Log (oldest first)

### State as of 18/12/2026

Repo: glitter-commits/starborn-companion. Live site: starborn-companion.pages.dev.

- Merged to main: PR 89 (Aries + Taurus open), PR 90 (layout fix + Aries Inventory), PR 96 (volcano camp: lava-glow campfire, marshmallows, ember crystal hunt, crater stargazing, obsidian; Taurus meadow + mushrooms; ember crystals).
- Merged 18/12: PR 97 — Taurus stone well, cottage, cottage Inside tab, tea treats (biscuits + cake), deep-space night sky behind Aries stargazing.
- Merged 18/12 (7392ffa, not deployed yet): PR 100 — removes Rant at Ruby card + inline phone mock (Copilot work, saved from C:\Users\kimij\starborn-companion).
- Live (18/12 ~18:00 UTC): main cf02d81 (includes PRs 89, 90, 96, 97 and "Balance desktop companion layout"), with /admin.
- Merged and deployed 19/12 (main 66df82f live, https://07fd1199.starborn-companion.pages.dev): PR 108 + PR 109 - Jojo's Bazaar shops from Ruby's Shop & Shopkeeper Bible: The Mint (Penny Lane), Vines by Sage (Sage), Send it with Scout (Scout), Tidepool Trade (Pearl, beside your stall). Each has a sign, keeper lines, quest hook (hint only) and 4 wares (src/islands/shops.ts). The 3D Bazaar walk shows a sign and keeper at each stall; walking up opens that shop. Not done: PDF sign/character art, real quests.
- Merged and deployed 19/12 (main dcb0d24 live): PR 110 (deployed 19/12, https://8aa5cd75.starborn-companion.pages.dev) - big gold OPENING SOON ribbon over Castle Freyjania on the Islands map (OPENING_SOON_ISLANDS = [5] in src/islands/islandRelease.ts; drops off by itself once Leo is on RELEASED_ISLANDS).
- Merged 19/12 (main 853d71b, auto-deploys via Cloudflare Pages Git build): PR 111 - "Save my Starling" four-word backup code, no login (src/backup/*, server/backup.ts). D1 table `backups` (0007_backups.sql) was applied to starborn-friends by hand and recorded in d1_migrations. Never reorder src/backup/words.ts.

### 19/12/2026 update: walkable 3D islands (PR 104, merged and live 19/12)

- PR: https://github.com/glitter-commits/starborn-companion/pull/104 (branch claude/project-thread-qzdv1m). Needs Ruby's "go" to merge.
- Brings in the local mount-basquiat-walk build (9552a43 + 6269541): walkable Mount Basquiat, Prosperity Gardens, Jojo's Bazaar, twelve Gemini postcards.
- Added: walk-in tent on Mount Basquiat (Inventory at the back, flap to go out). Code: src/islands/campWalk.ts (tentRoom, TENT_ROOM), shared walker src/islands/runWalk.ts.
- Practice page: camp-demo.html (npx vite, then /camp-demo.html#camp, #garden, #market).
- The Eternal model (Meleagors, CC BY) only has a "GalaxyBuilding" animation, no walk cycle: not used as the walker. The Starling sprite walks.
- Next: test touch and speed on a real Android phone; then the archipelago map (deep-space sky suits Sienna's Comet).

### 19/12/2026 deploy

- Live = main at 9ad45d6 (PRs 104 walkable islands + tent, 105, 106 twelve island coins). Deployed by Cloudflare Pages' Git build of main (check run "Deployed successfully", deployment 43d5e1a3).
- Coin art: public/art/coins/token-<sign>.webp; products in islandCoins (src/islands/bazaar.ts).

### 19/12/2026 03:13 UTC: PR 107 merged and live

- Live = main 44497d8 (Cloudflare Pages Git build: success).
- All three open islands (Aries, Taurus, Gemini) open straight into the 3D walk when picked. The old panels sit under "Classic view (no 3D)". Code: walkFirst() in src/islands/islandActivityUi.ts.
- The home "Now open: The islands" teaser is a swirling portal with a warp animation (index.html, src/chrome.css, portalWarp() in src/room/roomUi.ts).

### 19/12/2026 07:00 UTC: Cherry Cove rescued (PR 112)

- GPT/Codex built it locally and ran out before writing a handover. Working copy: C:\Users\kimij\Documents\ChatGPT\STARBORN-COMPANION\islands, local branch bazaar-archipelago (commits c05be20 sea chart + walk-in shops, then Cherry Cove), based on 44497d8. Desktop\STARBORN-COMPANION\CODEX is the older walk work.
- PR: https://github.com/glitter-commits/starborn-companion/pull/112 (branch claude/project-thread-0jzeix), merged with main PRs 108-110. Ruby said go.
- Cherry Cove (Cancer, island 4, RELEASED_ISLANDS [1,2,3,4]): jetty fishing, tide-pool shells, cottage chest, Listening Shell + Cosmic Paintbrush. src/islands/cove.ts, coveWalk.ts; tests/cove.test.ts. Lit up with a dusk sky and six lanterns.
- Sail the Twelve Shores sea chart: src/islands/voyage.ts (+voyage.css). Village GLB at public/models/bazaar/village.glb (jeebs, CC BY).
- Bazaar: walk-in shop interiors, keeper inside; daily activities in islandActivityUi.ts renderBazaar (dailyMarket, shopPrice, coinCount, scoutLetter in bazaar.ts). Shop names/lines from src/islands/shops.ts (main). Seeds keeper is Sage (GPT's note said Poppy; code and main say Sage).
- Full vitest 943/943 green.

### 19/12/2026: Shop & Economy Bible v2 (PR 115, merged)
- Ruby's v2 PDF applied to the Bazaar: all 12 island coins cost 16 star-shards at The Mint; postcards 2.
- New wares (src/islands/bazaar.ts shopWares): Wall Coin Case (any coin), Coastal Herb & Ivy Mix, Sakura Bonsai (Cherry Cove coin), Mini-Palm (Nova Atoll coin), Waratah & Karri Planter (Karri or Waratah coin), Friend Gift Parcel Stamp, Postmark Album (3 coins), Mystery Tidepool Crate (repeatable, 10), Zodiac Starling Robe (any coin). Coin-gated wares show "Needs X from The Mint first" (isUnlocked).
- v1 wares are retired (hidden, still resolve for old receipts). Keeper welcome/purchase/quest lines updated in shops.ts.
- Not built yet from v2: Elemental Room Auras (Fire/Earth/Air/Water coin trios), Outer Shore Portal Pass (coins as portal keys), Celestial Transit Charm (natal Sun coin), Luminous Rising Pin (Rising sign), crate contents and robe/room effects, earning rules (chart goals, noon check-ins).

### 19/12/2026: five Taurus garden plots (PR 117, merged by Ruby 19/12/2026)
- Prosperity Gardens now has 5 plots, one per crop (PLOT_COUNT 5 in src/islands/garden.ts). Old 4-plot saves load with an empty fifth plot.
- 3D walk (src/islands/shorePath.ts, shoreWalk.ts): rows moved to z 2 and -1.2, a smaller centre Bed 5 at (0,-3) ends the main path, cross path in front of it leads to the well (left) and cottage (right). Spot indices: beds 0-4, well 5, cottage 6, tea 7, door 8 (bazaar unchanged).
- Tests: tests/shore-path.test.ts (reach every bed, way round Bed 5, no overlaps with measured well/cottage footprints), tests/island-activity.test.ts (5 plots, old-save upgrade). Vitest 900 passed; the 11 browser test files need Chrome and weren't run.
- Not checked yet: how it looks in 3D. Nobody has walked the Taurus garden on a real Android phone since the merge.
- Also seen on the live site 19/12: Sail the Twelve Shores button unstyled until tapped; floating Phone button covering buttons; Ladybug (12) and Palm tree (16) coins at The Mint. All three fixed in PR 122.

### 19/12/2026: Cherry Cove collection badge (PR 118, merged + deployed 19/12 on Ruby's go)
- Cherry Cove shows "Cove collection complete ✦" once all 3 shells and all 3 fish are found (coveComplete in src/islands/cove.ts).
- PR 118 also had a fifth Taurus bed, but PR 117 landed first, so main's version of the fifth plot was kept.
- Deployed by the Cloudflare Pages Git build of main.

### 19/12/2026: feature screenshots + Discord changelog (no code change)
- 29 screenshots of every live feature (islands, shops, phone, Save my Starling, calls, friends, sea chart) in project files: starborn-feature-shots/ (+ starborn-feature-shots.zip).
- Discord-ready changelog (3 parts, each under 2000 chars): starborn-feature-shots/DISCORD-CHANGELOG.md. Covers 15/12 to 19/12, PRs 73 to 118.
- Shots are from a local build of main 42e0218 (same as live) with the clock pinned to 14/12/2026, because the cloud container can't reach pages.dev.

### 19/12/2026: Watering animations + walk joystick (PR 120, merged on Ruby's go)
- Watering a bed now plays a short animation: in the 3D walk a little blue watering can tips over that bed with falling drops (pourFrame in src/islands/shoreWalk.ts, triggered by a "garden-water" event); in the classic view a CSS can tips over the garden peek (pourOver in src/islands/islandActivityUi.ts, .isl-watering in islandMap.css). Reduced motion shows it still.
- Vitest 955/955, tsc and build green. Not checked on a real phone yet.
- Same PR 120: every 3D walk (camp, garden, bazaar, cove) now has an on-screen joystick bottom-left (.walk-stick in runWalk.ts/campWalk.css); drag and WASD still work. "Keep walking ↩" is now a big gold button stuck to the bottom of each activity panel.

### 19/12/2026: live-site tidy-ups (PR 122, merged by Ruby 19/12, auto-deploys)
- Sail the Twelve Shores button is styled straight away (.sea-start moved from voyage.css to islandMap.css).
- On the Islands tab the Phone pill shrinks to its icon in the bottom-right corner so it stops covering island buttons (src/style.css, keyed on #islandsTab aria-pressed).
- The old Ladybug and Palm tree coins are off The Mint's shelf (retired in src/islands/bazaar.ts); old purchases still show in the Inventory.
- Vitest 955/955 and build green. Not checked on a real phone.
- Upgrade queue after this (Ruby said go to the order, 19/12): real 3D movement in the walks (a 3D Starling that turns and walks, not the sliding sprite), elemental room auras, coins as portal keys, transit charm + Rising pin, crate contents, Stella's voice, v2 clustered map. One PR each.

### 19/12/2026: real 3D Starling in the walks (PR 123, merged; switched off again by PR 124)
- Ruby: "I want the movement 3D. Not 2.5 shuffling." The flat sliding sprite is replaced in all four walks by a jointed 3D figure built from plain shapes (src/islands/walker3d.ts, no model download). It turns to face where it walks, swings arms and legs in step, and takes hair and robe colours from the Starling's painted art (tonesFromArt).
- Camera is lower and swings gently as the Starling turns (src/islands/runWalk.ts). Controls are unchanged (joystick, drag, WASD). Reduced motion: it still turns but does not swing.
- Tests: tests/walker3d.test.ts. Shots in project files: starborn-shots/3d-walker-*.png (headless Chrome, phone size).
- Not checked on a real phone. Idea for later: a proper rigged Starling model (Tripo) if Ruby wants more detail than the simple figure.

### 19/12/2026: painted Starling sprites back in the walks (PR 124, merged 19/12 on Ruby's "Deploy when done", auto-deploys)
- The walks show the painted sprite again. The 3D figure from PR 123 stays in the repo behind a switch: WALKER_3D in src/islands/walker3d.ts (false). Preview on one device with localStorage starborn.walker3d = "1".
- Kept from PR 123: the lower camera. The camera swing only runs with the 3D figure.
- Ruby wants sculpted Starlings from Tripo but has no credits. The ranked list with ready-to-paste prompts and how to plug them in: docs/3D-MODEL-WISHLIST.md. Nothing generated yet.
- Elemental Room Auras were reverted off this branch only so this could ship alone. They come back, with the Outer Shore Portal Pass, in the next PR (needs Ruby's go).
- Vitest green, build green. Not checked on a real phone.

### 19/12/2026: Elemental Room Auras + Outer Shore Portal Pass (PR 125, merged 19/12 on Ruby's go, auto-deploys)
- Both from the Shop & Economy Bible v2 (PDF text is in project files uploads; pdftotext reads it).
- Auras: owning all three island coins of one element earns it, free. Fire = Aries, Leo, Sagittarius; Earth = Taurus, Virgo, Capricorn; Air = Gemini, Libra, Aquarius; Water = Cancer, Scorpio, Pisces. The Mint tab shows progress and Wear in the room / Take off. src/islands/auras.ts (choice saved under starborn.aura.v1); the room gets data-aura on .pr-frame (src/style.css).
- Portal Pass: free at Send it with Scout. Owning the coin of a shore that is not released attunes its portal and shows a glimpse (its postcard art and line). src/islands/portals.ts. It does NOT open the shore: islands still open only via RELEASED_ISLANDS, because the eight outer shores have nothing built yet.
- Tests: tests/auras.test.ts, tests/portals.test.ts. Neither has been looked at in a browser or on a phone; tune aura colours in style.css if too strong or faint.
- Still to build from v2: Celestial Transit Charm (12 shards, natal Sun coin, +1 daily goal shards), Luminous Rising Pin (8 shards, Rising sign coin), crate contents, robe effects, earning rules. Then Stella's voice and the v2 clustered map.

### 19/12/2026: Celestial Transit Charm + Luminous Rising Pin (PR 126, merged 19/12 on Ruby's go, auto-deploys)
- Transit Charm (The Mint, 12 shards): needs the coin of the Starling's own Sun sign. From the day it is bought, every daily goal reward earns 1 extra shard (a "|charm" receipt added in walletWithBazaar, src/islands/bazaarStore.ts).
- Rising Pin (Tidepool Trade, 8 shards): needs the Rising sign coin. The Rising charm in the painted room glows pearl (data-rising-pin on .pr-frame, src/style.css).
- Wares use `natal: "sun" | "rising"` in src/islands/bazaar.ts; isUnlocked / purchaseProduct take the Starling's signs (ActivityDeps.natal, set in roomUi.ts). camp-demo.html passes no signs, so both stay locked there.
- Tests: tests/natal-wares.test.ts. Vitest 969/969, build green. Not looked at in a browser or on a phone.
- Still to build: Mystery Tidepool Crate contents, Zodiac robe effect, Stella's voice, v2 clustered map. Free branch previews: https://claude-project-thread-k5qeie.starborn-companion.pages.dev shows whatever is on this thread's branch.

### 19/12/2026: Mystery Tidepool Crate contents (PR 127, merged 19/12 on Ruby's go, auto-deploys)
- Each crate (10 shards at Tidepool Trade) now holds one of twelve named finds: 4 furniture, 4 rugs, 4 wall art (src/islands/crates.ts). The find is worked out from the purchase record, so nothing new is saved and it never changes on reload.
- Buying one says "Inside: <name> (<kind>)". Pearl's tab shows "Crate finds · n / 12" with the names and counts.
- No room art exists for the finds, so they are collected by name only. Showing them in the Starling's room needs painted or 3D art (see docs/3D-MODEL-WISHLIST.md, props).
- Tests: tests/crates.test.ts. Vitest 972/972, build green. Not looked at in a browser or on a phone.
- Still to build: Zodiac robe effect, Stella's voice, v2 clustered map.

### 19/12/2026: Stella's robotic voice: what was found, and listening lines on the server voice (PR 128, merged and live 19/12)
- Why she sounded robotic: until commit 7577ebb (19/12 00:24 UTC) the Android app spoke with the phone's own text-to-speech first. That fix (server xAI voice first, phone voice only as the safety net) is on main, but the APKs in project files are from 18/12, so Ruby's installed app still has the old order. She needs a fresh APK: every PR builds one (Actions > Android APK > artifact).
- The server voice itself works: D1 voice_budget shows xAI characters used on 17/12 and 18/12 (850 in total), far under the caps.
- This PR: the seven "listening" replies (what a Starling says when you tell it how you feel) were always spoken by the phone or browser voice. They are now registered templates (LISTENING in src/call/lineParts.ts, ids p.listening.N), so the server voice says them. Only the line id is sent, never the player's words.
- Still on the phone or browser voice by design: diary lines, lines that say the birth place, lines over 320 characters, Mercury retrograde wobble lines, and any line when xAI is slow (6 s) or the budget is spent. After one failure the server voice rests for 2 minutes (VOICE_REST_MS).
- Tests: tests/listening-voice.test.ts. Vitest 974/974, build green. Not heard on a real phone.
- Still to build: Zodiac robe effect, v2 clustered map.

### 19/12/2026: Clustered island map (v2) and room first on load (PR 129, merged 13:08 UTC 19/12, live at e949e75)
- PR 128 (Stella's listening voice) is merged and deployed, so the "PR open" note above is out of date.
- The island map is no longer a ring. The four realms (fire, earth, air, water) are four cards, each with its three shores, in a grid. Pins keep zodiac DOM order and are placed with CSS (`--c`, `--k`, `--col`, `--row`). Code: src/islands/islandMap.ts (`islandClusters`), src/islands/islandMap.css.
- Ruby asked for the room to be the first thing on load. The Sky & Room card now has `order: -1` in the single-column layout, and spans the full width at 900px and up (src/style.css). tests/companion-layout.browser.test.ts checks that it sits at the top.
- Tests: map and layout tests updated. Full vitest 975/975 before the layout test edit, build green. Not checked on a real phone.
- Not built yet: Zodiac robe effect, earning rules, room art for crate finds.

### 19/12/2026 · Claude · leftovers check and handover rewrite (PR 130)
- Changed: new "Start here" section at the top, older notes moved under Log; PR 119 folded in; PR 116 (30 Cherry Cove lines, six per pool, COVE_LINES/coveLine in cove.ts) brought onto main with conflicts fixed.
- Where: HANDOVER.md, src/islands/cove.ts, src/islands/islandActivityUi.ts, tests/cove.test.ts.
- Tested: not run here (packages not installed in this container). Run `npm test` before merging.
- Next: Ruby's answers to the four questions above.

### 19/12/2026 · Claude · Zodiac Starling Robe effect (PR 131, merged 19/12 on Ruby's go, auto-deploys)
- Changed: a Starling who bought the robe at Tidepool Trade wears it in the colours of one owned island coin. Pearl's tab lists one button per owned coin (and Take off); the room tints the lower half of the painted sprite in that island's colour. Hairstyle not done (needs art).
- Where: src/islands/robes.ts (themes, pick saved per Starling under starborn.robe.v1, tintRobe), src/room/pilotRoom.ts, roomView.ts, roomUi.ts, islandActivityUi.ts, islandMap.css; tests/robes.test.ts.
- Tested: tsc clean; vitest 927 passed, 54 skipped; the 11 browser test files couldn't run (no Chrome in the container). Not looked at in a browser or on a phone; tune the 0.34 tint strength or ROBE_TOP if it looks off.
- Next: earning rules (chart goals, noon check-ins), room art for crate finds.

### 20/12/2026 · Claude · Room first, Starlings under it, Changelog to the footer (PR 132, merged on Ruby's go)
- Changed: Ruby's screenshot ask. The Sky & Room card is first in the page source; while a Starling is open the Your Starlings strip moves in right under it (placeRosterStrip in src/room/rosterStrip.ts, called from render() in src/app.ts); on the hatch form it sits above the page as before. The header Changelog link is gone; the footer link at the very bottom stays (changelog moves to Discord). Light mode stays in the header.
- Where: index.html, src/app.ts, src/room/rosterStrip.ts, src/room/gallery.css, src/style.css; tests/roster-placement.test.ts, changelog.test.ts, companion-layout.test.ts.
- Tested: tsc clean; vitest 930 passed, 54 skipped; the 11 browser test files couldn't run (no Chrome here). Not checked on a phone.
- Next: see PR 133 below.

### 20/12/2026 · Claude · Robe colour in the island walks + Strobe Mask keepsake (PR 133, merged on Ruby's go)
- Changed: the Zodiac robe colour now shows on the Starling in all island walks (camp, garden, bazaar, cove). Pisces' 2nd keepsake renamed "Strobe Mask" (Ruby's pick; the old placeholder named a real artist), id pisces-strobe-mask. Pisces isn't released, so no saves hold the old id.
- Where: src/islands/robes.ts (robedSprite: tints a copy, never the shared sprite cache), campWalk.ts, shoreWalk.ts, coveWalk.ts, islandActivityUi.ts (walker.robe), src/room/roomUi.ts; islands.json, PHASE-6-ROADMAP.md; tests/robes.test.ts and three registry/keepsake tests.
- Tested: tsc clean; vitest 929 passed, 54 skipped; 11 browser files need Chrome. Not checked in a walk on a phone.
- Next: earning rules (needs the Bible v2 PDF text), room art for crate finds.


### 20/12/2026 · Codex · Compact sky navigation (PR 134)
- Review: https://github.com/glitter-commits/starborn-companion/pull/134. Move Tonight's Sky, Room, Gallery, Shared Sky, Islands and Flat view into a compact top bar as requested.
- Conflict resolved against PRs 132 and 133: retain room-first layout, roster under the room, robe rendering and Strobe Mask rename, and one footer-only Changelog link as the last link.
- Where: index.html, src/style.css, src/room/roomUi.ts and layout/sky tests. No changes to artwork or saves.
- Source markup validated; original checks passed per Ruby's screenshot. Re-run npm test and check mobile rendering on the resolved branch before merge. No merge or deploy.

## 19/12/2026: Daily crystals and gems on the Mount Basquiat walk (gem hunt PR)
- Ruby: "collect the crystals and gems throughout the scene, they respawn each day and can be traded for star shards". Each day 5 of 10 trail spots hold a glowing gem (picked by date, same for everyone). Walk up, tap "Pick up …" (or E). Gone for the day, back tomorrow. Nothing expires or is lost.
- Rules and save: src/islands/gems.ts (key starborn.gems.v1). Scene: src/islands/campGems.ts (campWalk.ts only wires it in, so it merges cleanly with the Aries terrain PR 149).
- Trade at Pearl's Tidepool Trade (the stall tab): gems 2 to 4 shards each, shown only once you have one; never the visitor's wanted good. Gems show in the Inventory as finds.
- Models: public/models/camp/gems/*.glb, 10 stones from Ruby's crystal_glb_pack, ~20 to 67 KB each. Made by Ruby herself (confirmed 19/12), credited in CREDITS.md. Tests: tests/gems.test.ts; npm test 1005/1005.

## 19/12/2026: Earning rules spec (docs only)
- New docs/EARNING-RULES.md: the Bible v2 earning rules (chart goal +5 to +8, noon check-in +3, mini-games +2 to +4, sell +2 to +5), what the code pays today, and the three gaps for Ruby to decide.
- No payout changed in this PR. Next step waits on Ruby's choice of numbers.

## 19/12/2026: Daily check-in pays +3 (code)
- The daily wallet earn in src/phone/phoneLife.ts is now a fixed +3 (was a random 2 to 4). This stands in for the noon sky check-in.
- Chart-goal steps keep their +10 calm milestone. Not changed.
- Mini-games are not built, so no payout for them.
- Known: 5 browser and layout tests fail on main without this change (companion-layout x2, phase4c-centrepiece x1, starling-roster-gallery x2). Not fixed in this PR.
- Also in this PR: the room-first rule (`#homeCard { order: -1 }`) was missing on main after PR 134, so it is restored here. The flat-view style test now points at `.home-nav #homeFlat`.
- Fixed: the 390px sideways scroll came from the companion column sizing to the room scene (726px). `.layout` now uses `minmax(0, 1fr)`. Both roster-gallery tests pass.

## 19/12/2026: Starling page cleanup (CSS)
- The Colours picker's outfit preview is centred in its card (it sat left with empty space beside it on a phone).
- The Starling page has bottom padding so the last row of buttons ("The goal", "Enter the chart", "Natal chart") clears the floating Phone pill.
- Tests: companion layout, roster gallery and phone files pass (34/34). Full suite and a real phone check still to do.
## 19/12/2026: Picture cards for the Sky & Room hub (Option C)
- The three hub buttons (The goal, From the chart, Natal chart) are picture cards with the existing phone art (index.html, `.hub-pic`, styles at the end of src/style.css).
- The Islands portal is unchanged, as Ruby asked. Other text buttons are not converted yet; the full overhaul is a later PR.
- Tests: full suite 987/987, build green. Not checked on a real phone.

## 19/12/2026: Picture buttons for Call, Friends and the Sky & Room tabs
- Call, Friends, Room, Gallery and Shared Sky are picture buttons using the existing phone art (`.pic-btn`, `.pic-art` in src/style.css). Labels are unchanged.
- The Islands tab and portal are unchanged, as Ruby asked.
- Tests: full suite 987/987, build green. One unit assertion updated for the new label markup. Not checked on a real phone yet.

### 19/12/2026 · Claude · Phone-first polish from the Families of fun review (PR below)
- Walk hint says "Drag to walk" on touch screens, WASD only with a mouse/keyboard (src/islands/walkHint.ts, used in shoreWalk.ts and campWalk.ts).
- The floating Phone pill tucks away while you scroll down and comes back on scroll up, near the top or at the bottom (tuckDockOnScroll in src/phone/phoneUi.ts, .phone-dock-tucked in style.css).
- "Venus rooms (dev)" was already hidden on the live site (pilotGate.ts shows it only on localhost, previews and ?dev=1); no change.
- Review: /mnt/project-files/reviews/Families-of-fun-Starborn.md. Next: chore nudge + diary line (own PR). Coming Soon card waits for the Leo opening.

### 19/12/2026 · Claude · Island chores your Starling notices + Coming Soon card (PR below)
- PR 141 (walk hint, Phone pill fade) merged on Ruby's go: 1e4bfa9.
- Doing an island chore (water, stoke, crack, sell, fish, new shell) gives that day +0.02 goal credit (TEND_BONUS, stacks with a cheer) and a thank-you line in that day's diary (.care-note). First chore per day per Starling. Code: src/tended.ts, island screens fire a "starborn:tended" window event, app.ts saves it on the showing Starling as companion.tendedDates (optional field, cleaned in storage.ts). Tests: tests/tended.test.ts.
- Coming Soon cards IV and V reworded (robes and friend visits are live): "More outfits & a wardrobe", "Gifts for friends".
- Next from the review: Cherry Cove daily rare catch, then shorter first scroll. Room art for purchases needs art from Ruby.

### 19/12/2026 · Claude · Cherry Cove rare catch of the day (PR below)
- PR 142 (chores your Starling notices, Coming Soon card) merged on Ruby's go: 4f58197, live.
- One rare fish a day (RARE_FISH, rareToday in src/islands/cove.ts, 7-day cycle, same for everyone). The first fish you land each day is it; saved as cove save `rare` (dates). Old saves load with rare: [].
- Pearl's stall sells "Rare catch from Cherry Cove" for 8 star-shards (STALL_GOODS, stallStock/sellGood take an optional cove). Adding the good shifts which good is "wanted" each day.
- Tests: tests/cove-rare.test.ts. Next: shorter first scroll.

### 19/12/2026 · Claude · Brighter painted shop signs at Jojo's Bazaar
- The four stall signs were already in the walk but looked faded (night fog + tone mapping dulled them). Repainted in src/islands/shoreWalk.ts: plank board, shop-colour frame, gold studs, outlined lettering, ignores fog so it stays bright; hung on gold chains.
- Each shop interior now has its own sign above the back shelves (swaps with the shop you enter).
- Prices, save IDs and keeper lines unchanged. npm test 998/998, build OK. PR open, no merge without Ruby's go.
### 19/12/2026 · Claude · Shorter first scroll: Dress them panel starts folded (PR below)
- PR 143 (Cherry Cove rare catch) merged on Ruby's go: 019237e, live.
- The Colours picker is now "Dress them: colours and charms" (SHADE_TITLE) and starts folded shut (pickerOpen = false in src/room/roomView.ts), so the room, goal and islands come first. Opening it still zooms in on the Starling.
- Browser test head-body-toggle opens the panel first. Last item from the Families of fun review; room art for crate finds waits on art from Ruby.

### 19/12/2026 · Claude · Browser vs phone note (PR below)
- New docs/BROWSER-VS-PHONE.md with desktop (1440) vs phone (390) screenshot pairs in docs/browser-vs-phone/. No app code changed.
- Main gaps: desktop is one wide column, room scene is taller than the window, picture cards look empty, Phone pill covers the room art, joystick shows with a mouse.
- Proposed (Ruby: "use sidebars for desktop"): left sidebar nav from ~1000 px, room capped to window height, phone layout unchanged. Not built; waiting on Ruby.

### 19/12/2026 · Claude · Desktop sidebar layout (PR below)
- PR 146 (browser vs phone note) merged on Ruby's go: 4063919.
- From 1000 px wide only: Sky & Room controls become a sticky left sidebar (CSS grid on body, end of src/style.css), room stage capped to the window height, Phone pill sits at the sidebar's foot (also on the Islands tab). Islands picture is a CSS ::before so the phone bar and island-map tests stay as they are.
- Ruby then asked for the Islands portal card, Dress them picker and the three hub cards (The goal, From the chart, Natal chart) in the sidebar too: src/room/desktopSide.ts moves those nodes in at >=1000 px and back below it (watches #homeSide because the picker is re-made each paint).
- Phone (under 1000 px) unchanged, Islands card stays the hero there; checked at 390, 1100, 1440, 1920 and a live resize. npm test 998/998, tsc OK. Optional next: right sidebar for the diary/Starlings.

### 19/12/2026 · Claude · Twelve Shores uses the painted coins, Dress them picture buttons (PR below)
- PR 147 (desktop sidebar) merged on Ruby's go: 57a7ca1.
- Sail the Twelve Shores (src/islands/voyage.ts) now shows the same painted coin art as the map as sprites (drawn at 2x), not low-poly shapes. Locked islands are grey with a dim ring and a "Locked" / "Opening soon" line; open ones keep the gold ring.
- Dress them: Head/Body and Sun/Moon/Rising choices are picture tiles (CSS mask icons keyed on data-mode/data-source, so button text and tests are unchanged); the summary has a picture and matches the sidebar rows. Applies on phone too.
- npm test 998/998, tsc OK. No merge without Ruby's go.

### 19/12/2026 · Claude · Aries walk terrain and sky (PR below)
- The flat floating slab under the Mount Basquiat camp is gone: new src/islands/campTerrain.ts builds rock that drops off the ledge to a rolling ash plain with boulders, glowing lava creeks and a ring of far peaks. Ledge and trail heights are unchanged (tests/camp-terrain.test.ts checks every trail spot).
- The blue galaxy photo behind the walk is replaced by a night-sky dome (violet overhead, ember glow on the horizon, stars) matched to the fog, so far ground melts into the sky. crater-sky.webp still backs the stargazing card.
- Volcano slope cools from rust to basalt with darker gullies; smoke puffs rise from the crater. No new model files (rock_terrain.glb is CC-BY but 33.6 MB and wouldn't match the walk heights, so not used).
- Phone layout and HUD unchanged. npm test 1000/1000. No merge without Ruby's go.
- Same PR, Ruby's ask ("crystals on Aries", "like a trip up a volcano"): 12 glowing crystal clusters in six colours (silver, gold, clear, blue, purple, green) beside the climb, at the rim and by the lava creeks (CLIMB_SPOTS in campTerrain.ts). Model public/models/camp/climb-crystals.glb (76 KB) cut from the CC-BY Crystal Pack by sofyamakingart, credited in CREDITS.md; the pack's gems have no colour, so colours are set in code. Volcano slope runs hotter toward the rim. Pick-ups still use the ember crystal hunt.
- Ruby wants tumbled gemstones next (screenshot only so far); waiting on the .glb from her.

### 19/12/2026 · Claude · Sorted Ruby's 3D model dump (PR below)
- Kept 4 of 17 (all CC BY 4.0, credited in public/models/CREDITS.md), shrunk with gltf-transform (meshopt + WebP): bazaar/harbour-village.glb (641 KB village scene), bazaar/balloons.glb (227 KB), garden/foliage.glb (529 KB flower/mushroom pack), camp/sandwich-picnic.glb (228 KB).
- Files only, not wired into any scene yet. If you load a camp or bazaar one, add its name to the regex in tests/dev-bundle.test.ts.
- Dropped (too big after shrinking, off-theme, or non-commercial licence): candy, cookies, a large meal, boulevard, technical difficulties, hypno disco, free low poly forest, iridescent waves, green screen backdrop, greenhouse park (CC BY-NC).
- npm test 998/998. No merge without Ruby's go.
### 19/12/2026 · Claude · Phone button is a little phone, Inventory pop-up + pick-up pings (PR below)
- Ruby: phone button should look more like a phone. #phoneBtn is now a small gold-rimmed handset bottom right (speaker, glowing screen with the time, star and "<Name>'s Phone", home button). Smaller on the Islands tab; at the sidebar foot on desktop. CSS in src/style.css, time set in phoneUi.ts (#phoneMiniTime).
- Ruby: "where is inventory?" It only lived on the Mount Basquiat card (inside Classic view once the walk opens). Every open island now has an "Open your Inventory" button that opens it in a pop-up.
- Pick-up pings: src/islands/pickupPing.ts wraps the island store; after each save, anything new in the Inventory pops "+1 Ember crystal" at the top (tap opens the Inventory). Tests: tests/pickup-ping.test.ts. Gems from the Aries walk (PR 150) are in the Inventory so they ping too; cove fish do not.
### 19/12/2026 · Claude · Sorted Ruby's second and third 3D dumps (PR below)
- Kept 5 Sketchfab models (credited in public/models/CREDITS.md): garden/feast.glb (278 KB), garden/tiny-living.glb (261 KB), garden/iso-rooms.glb (227 KB), garden/painted-forest.glb (425 KB, Standard licence), bazaar/medieval-houses.glb (423 KB).
- Kept 21 original Starborn low-poly/HD pieces in {garden,camp,bazaar}/starborn/ (tent, lantern, crystals, rocks, pine for camp; stall, crate, jetty, shop room, palm, beach island for bazaar; blossom tree, raised bed, well, cottage, rooms, meadow island for garden). Vertex colours, no normals: use flatShading.
- Dropped: CC BY-NC (greenhouse park, cobalt loft, fantasy interior kit), fan/IP models (MiSide bedroom, Aurora castle bridge, Sonic tree pack), duplicates already in main, things off-theme or too heavy after shrinking (painted shop, purepoly forest, candy, three HD dioramas, lofts, bedrooms, libraries, villa, boulevard and more; full list in the PR).
- Files only, not wired in. If you load a camp or bazaar one, add it to the regex in tests/dev-bundle.test.ts. No merge without Ruby's go.
### 19/12/2026 · Claude · Look up at the volcano (PR below)
- Ruby: "make it so we can look UP at the volcano with the camera". Every 3D walk now has a "Look up ⬆" button (bottom right, above the trail hint). It lowers the chase camera to shoulder height and tilts the view up, so on Aries you see the summit and its smoke above the Starling. Tap again ("Look down ⬇") to go back.
- Free look (Ruby's real ask): hold the right mouse button and drag to swing the camera round and up/down; on touch, drag on the right half of the screen (left half and the joystick still walk). Walking steers relative to the camera. "Back to tent" resets the view. Mouse wheel fine-tunes the tilt, Q flips it. Code: tilt/tiltGoal in src/islands/runWalk.ts, button style in campWalk.css. Shots: /mnt/project-files/starborn-feature-shots/look-up-20-12/
- npm test 1010/1010. No merge without Ruby's go.


### 20/12/2026 · Claude · Island lighting and atmosphere upgrade (PR below)
- New src/islands/atmosphere.ts, used by all four walks: warm sun with soft PCF shadows (one 1024 map, 512 on low-end phones, follows the Starling), cool sky-blue hemisphere bounce, warm rim light. The painted Starling casts a real shadow through an unseen outline card. runWalk drops shadows by itself if most frames take over 34 ms.
- FogExp2 density now set from each mood's haze distance and tinted with its sky horizon; garden, bazaar and cove get a matching gradient sky dome (Aries keeps its own night dome).
- Shared ocean shader on the garden, bazaar and cove seas: animated ripple normals, foam hugging each island's footprint (box list in each walk), Fresnel sky reflections, sun glint.
- Gems (PR 150) and climb crystals (PR 149) use gemFinish: glowing, clear-coated, with a tiny sky reflection map. PR 152 props are still files only; when wired in, place() / shadeForShadows() gives them shadows. No new assets; atmosphere chunk is 6.5 kB (2.8 kB gzip). npm test 1015/1015. No merge without Ruby's go.

### 20/12/2026 · Claude · Google Play release blockers (PR below)
- Release signing is now required: `assembleRelease`/`bundleRelease` stop with an error without the keystore (no more unsigned release files). The workflow's release step never runs on pull requests; on an app-v* tag or manual run it fails if a STARBORN_* secret is missing, then checks the APK and AAB are signed with the release key (apksigner/jarsigner) before upload.
- privacy.html: new sections for the microphone (phone/browser speech service, may be Google), Rant at Ruby (server still accepts notes from older versions; the card was removed in PR 100), who runs the server, retention, deleting data, and contact (Report a bug). README data claims fixed (it said Friends was the only server path and "no paid API").
- Not built, flagged for Ruby: child-safety review (no in-app report-a-card button, only Block and admin hide), a public support email for the Play listing, a delete option for word-code backups, versionCode/versionName still 1 / 0.1.0, and a real signed-AAB run (needs the four secrets). npm test 1017/1017. No merge without Ruby's go.

### 20/12/2026 · Claude · Play support email and speech disclosure (PR below)
- Ruby's answers: support email starborncompanion@gmail.com (privacy.html contact + docs/android-release.md Play listing section); no player report button (Block + admin hide stay); speech: keep the phone's own speech service and disclose it.
- Mic notice before a call now names Google and Android phones; new Settings > Privacy row on the phone with the same note and a privacy policy link.
- Still open for Play: versionCode/versionName, a real signed AAB run (needs the four STARBORN_* secrets), feature graphic and screenshots, content rating. No merge without Ruby's go.

### 20/12/2026 · Claude · Privacy page: 13+ wording (PR below)
- Ruby set the Play target audience to 13 and over. privacy.html "For kids" (parent creates the circle) is now "Who Starborn is for": made for 13+, invite codes only to people you know, under-18s check with a parent or carer. Test updated to match.
- Play prep still open (Ruby): developer account (closed test of 12 testers for 14 days if personal), the four STARBORN_* secrets + manual signed run, Play forms. Use a manual workflow run, not an app-v tag (the repo is public and a tag publishes a debug APK). No merge without Ruby's go.

### 20/12/2026 · Claude · iPhone: Home Screen card (PR below)
- Ruby wants Starborn on iPhone for friends. The site was already a Home Screen web app (manifest, apple-touch-icon, apple meta tags). New src/iphoneHint.ts: in an iPhone/iPad browser tab, a dismissible card under the header says how to Add to Home Screen (in-app browsers like Instagram: open Safari first). From the Home Screen it calls navigator.storage.persist() once. Tests: tests/iphone-hint.test.ts.
- App Store path not started: needs Ruby's Apple Developer Program membership (US$99 a year), @capacitor/ios + an ios/ folder, a macOS build (GitHub Actions macOS runners are free for this public repo, or a cloud build service), and iOS wording in the mic notice (Apple speech, not Google). The server already accepts capacitor://localhost. StarVoice is Android only; iPhone uses the browser voice.
- 20/12: full suite passed (1,023 tests). Merged on Ruby's go as PR 161 (PR 160 had a HANDOVER.md clash). Live: Cloudflare Pages built main 7247aee.

### 20/12/2026 · Claude · Handover refresh (docs only)
- Rewrote "Start here" to cover PRs 134 to 161, the Google Play status and Ruby's open items. No code changed. Same text saved as /mnt/project-files/STARBORN-HANDOVER-latest.md.

### 20/12/2026 · Claude · iPhone card preview link (PR below)
- Ruby was on Android/PC and could not see the iPhone card (hidden by design). Opening the site with ?iphone now shows it on any device, ignores an earlier "Got it", saves nothing, and never shows in the Capacitor app. Test added to tests/iphone-hint.test.ts.
- PR 161 deployed to Cloudflare Pages 20/12 (7247aee). This PR is not deployed. No merge or deploy without Ruby's go.

### 20/12/2026 · Claude · iPhone card: Android fix + smaller (PR below)
- Ruby saw the iPhone Home Screen card on her Android phone (opened from a Messenger link). src/iphoneHint.ts now also needs navigator.vendor to start with "Apple" and no "Android" in the user agent, because Android "desktop site" mode and some in-app browsers claim to be a Mac with touch.
- The card is now one small line ("On iPhone? Tap Share, then Add to Home Screen…") with a small Got it button, instead of a big panel. The round skull bubble in her screenshot is Messenger's chat head floating over the phone, not part of Starborn.
- npm test: same as before plus a new Android test; the 11 browser test files need Chrome. No merge or deploy without Ruby's go.

## 20/12/2026: Bigger phone on big desktop screens (CSS only)
- Ruby: "phone is tiny on web". On desktop the phone stopped at 864px tall, so on tall monitors (or a zoomed-out browser) it looked small.
- src/phone/phone.css: `zoom` steps on #phoneDialog (1.15 / 1.3 / 1.45 / 1.7) that only kick in when the zoomed phone still fits (min-width 1100px+ and min-height 1030px+). Text, icons and bezel scale together.
- Phones, small laptops, the call dialog and the Islands portal are untouched. 1,023 tests pass.

### 20/12/2026 · Claude · Inventory: option C + Ruby's mock-up look (PR below)
- Why pings never showed: every island opens straight into the 3D walk, a full-screen modal `<dialog>`, which the browser always paints above the page, whatever the z-index. src/islands/pickupPing.ts now puts the pings inside the topmost open dialog.
- An Inventory bag button with a count bubble now sits in every walk's top bar (src/islands/runWalk.ts), and there's an Inventory picture tab next to Room/Gallery/Shared Sky (index.html, src/room/roomUi.ts). Both use `requestInventory()`, an event that islandActivityUi.ts listens for. Icon: public/icons/phone/bag.svg (the site has a no-emoji rule).
- Restyle (renderInventory + islandMap.css): Star Shard and island coin chips, filter pills, cards with a ×N badge (2 across on phone, 4 on desktop), and a sticky detail bar whose text comes from `inventoryDetail()` in inventory.ts. Real items only. The Islands portal is unchanged. No merge or deploy without Ruby's go.

### 20/12/2026 · Claude · 3D walk glow and life (PR 168)
- New src/islands/walkFx.ts, wired in runWalk.ts: bloom + ACES tone mapping (EffectComposer), wind sway on leafy meshes, floating motes, soft contact-shadow blob, footstep dust puffs. Bazaar keepers get contact shadows; the PR 152 air balloons now drift above Jojo's Bazaar.
- Glow is off by default on low-end phones (4 cores or fewer, or 3 GB or less), switchable in Phone > Settings > 3D walks (src/islands/walkGlowSetting.ts, key starborn.walkGlow.v1), and dropped mid-walk if frames run slow. Reduced motion turns off sway, motes and puffs. The painted Starling is drawn after the glow so it never changes colour.
- Tests: 1,035 passed (new tests/walk-fx.test.ts). Not checked on a real Android phone yet: please watch frame rate there.

### 20/12/2026 · Claude · Storybook observatory HUD (PR below)
- Walk HUD, Inventory pop-up, pick-up pings and the toast meter restyled as frosted night-glass with gold hairlines, inner glow and serif titles. CSS blocks at the end of src/islands/campWalk.css and src/islands/islandMap.css (search "observatory").
- Micro-animations: spring pop-in on the Inventory, detail bar, pings and activity sheet; buttons/cards press in; toast meter fills smoothly. All off under reduced motion.
- "Pick up opal" is now a floating badge over the Starling with a pulsing ring (runWalk.ts `badgeSpot`, clamped clear of the top bar, joystick and Look up at 390x844; tested in tests/walk-hint.test.ts).
- Shots: docs/screenshots/observatory-hud/. 1,033 tests pass. Not checked on a real Android phone. No merge or deploy without Ruby's go.

### 20/12/2026: synthesised sound and ambience (PR 170, merged 20/12 on Ruby's go, not deployed)
- New src/sfx.ts: all sounds built from Web Audio nodes (no audio files). Soft wooden clicks on every button, a gem chime that climbs on quick pick-ups (campGems), coin + bell when a shop buy or sell goes through, footsteps in step with the walker, a whoosh on portals, and a quiet breeze + wave bed during 3D walks.
- Audio starts on the first tap (mobile autoplay rules) and pauses when the app is in the background. No AudioContext (tests, old WebViews) = silent no-op.
- Settings > Sound: on/off and a volume slider (key starborn.sound.v1, default on, 60%).
- Left: no jump exists in the walks yet, so the whoosh only plays on portals. Not heard on a real phone or iPhone Safari yet.

### 20/12/2026 · Claude · Draco + KTX2 3D asset pipeline (PR below)
- New models: drop raw .glb in `assets-raw/<folder>/` (git-ignored; characters in `assets-raw/heroes/`), run `npm run optimize:models`, commit the output in public/models. Draco geometry, textures capped 1024 px (heroes) / 512 px (props), KTX2 ETC1S for colour and UASTC for normal/ORM. Needs the KTX-Software `ktx` tool (or `--no-ktx2` for WebP). Doc: docs/3d-asset-pipeline.md.
- src/room/gltfParts.ts now has a KTX2Loader beside Draco/meshopt; scene3d, modelPeek and runWalk call `useRenderer(renderer)` so the transcoder picks the phone's GPU format. Transcoder is three's own copy, bundled by Vite into assets/ (no CDN), only fetched when a KTX2 model loads.
- tests/model-budget.test.ts fails on any raw/uncompressed or PNG/JPEG-textured .glb in public/, or one over budget (650 KB, heroes 1.2 MB; scripts/model-budget.json). The 49 older models are grandfathered byte-for-byte in a `legacy` list that can only shrink.
- 1,040 tests pass. Aries walk at 390x844: no console errors. No existing model changed. No merge or deploy without Ruby's go.

### 20/12/2026 · Claude · Island biomes: light, sky and particles per element (PR below)
- New src/islands/biomes.ts: one preset per element (Fire = Aries ember dusk, Earth = Taurus misty emerald, Air = Gemini pastel twilight with cloud bands, Water = Cancer bioluminescent sea + aurora). atmosphere.ts MOODS are now each walk's sun direction + haze dressed in its biome (`biomeMood`), and oceanMaterial takes the biome's sea tint (Water foam glows).
- Sky dome (atmosphere.ts `skyDome`) is now a four-stop gradient with twinkling stars, aurora/cloud bands; the island's constellation shows at twilight/night (`constellation`). Aries keeps its own night dome (crater stargazing).
- runWalk eases sun, bounce, rim, fog, dome and sea from the last island visited over ~2.4 s, then stops. PR 168 motes now take a style: embers, petals, wisps, bubbles (same count, same single draw).
- Shots: docs/screenshots/biomes/. 1,051 tests pass (after merging main). Not checked on a real phone. No merge or deploy without Ruby's go.
### 20/12/2026 · Claude · Living shops and landmarks (PR below)
- New src/islands/landmarks.ts: lantern light pools and soft floating beacons over the bazaar stalls, garden well/cottage and the four Aries camp stops (beacons fade as you arrive; sprites and decals only, no extra lights). Bazaar keepers now breathe and sway, turn their head and wave when the Starling comes within range, and show a greeting bubble ("Fresh coins!" etc.). The keeper inside each shop sways too.
- Discovery framing: runWalk.ts takes an optional `focus(i)` per trail; when a shop/landmark sheet opens the camera eases (0.4 s) to a side-on shot of the Starling and the keeper or spot, then eases back on "Keep walking". On tall phones the sheet is capped at 64% while framed so both stay in view; the floating badge hides while a sheet is open. Off-motion users get instant cuts.
- Shop/economy logic untouched. Tests: tests/landmarks.test.ts; full suite 1,061 passed with main merged in (biomes + sound). Shots: docs/screenshots/living-shops/. Not checked on a real Android phone. No merge or deploy without Ruby's go.

### 20/12/2026: Photo Mode and postcard snapshots (PR open, waiting on Ruby's go)
- 📷 Photo button on every 3D walk HUD (src/islands/photoMode.ts, wired in runWalk.ts): hides the HUD, drag to orbit, pinch / slider / wheel to zoom, filters Natural, Warm Film, Starlight Glow, Pastel Dream, vignette toggle. Keys: P toggles, Space snaps, Esc leaves.
- Snap = soft shutter (sfxShutter in sfx.ts) + warm flash. The frame is read straight after it is drawn (no preserveDrawingBuffer), stamped "Place · Sign Island" + DD/MM/YYYY, saved as ~20-30 KB WebP (JPEG on Safari) in IndexedDB "starborn-postcards" (src/islands/postcards.ts). Newest 24 kept; never in localStorage.
- Scout's "Send it with Scout" shop shows the Postcard Scrapbook with Save and Remove (src/islands/scrapbook.ts).
- Left: not tried on a real phone; the headless check runs on software WebGL only.

### 20/12/2026 · Claude · Adaptive graphics quality + walk cleanup (PR below)
- New src/islands/graphicsQuality.ts (no three import): Low / Medium / High / Auto in Phone > Settings > 3D walks (key `starborn.graphics.v1`, default Auto). Tiers set pixel ratio (1 / 1.5 / 2), sun shadow map (off / 512 / 1024), mote + biome particle share, antialias and bloom. PR 168's glow switch still wins once set.
- Auto starts at Medium on low-end phones (≤4 cores or ≤3 GB) and High otherwise; `frameWatchdog` watches the first 10 s and steps down bloom → pixel ratio → shadow size → shadows → particles while most frames are under ~30 FPS (replaces PR 153/168's one-shot check). Manual tiers are never stepped down.
- Cleanup: runWalk's close now frees every mesh/line/point/sprite in the scene and overlay (geometry, materials, textures, shader-uniform textures) and calls `renderer.forceContextLoss()`. Before: 9 walks left 9 live WebGL contexts and 105 shader programs; after: 0 and 0.
- 1,082 tests pass (after merging PRs 172/173). Not checked on a real phone. No merge or deploy without Ruby's go.
### 20/12/2026 · Claude · Day/night and weather on the 3D walks (PR below)
- New src/islands/skyCycle.ts sits on top of each biome mood: Morning, Golden Hour, Twilight and Starry Night blend by the clock (sun height/warmth, light, shadow softness, sky/fog/sea tint, dome stars, lantern and crystal glow, bloom). Already-dark islands (Aries, Cancer) feel it about half as much.
- Weather: Clear Breeze, Soft Drizzle (thicker fog, rain streaks, rain hiss in sfx.ts `ambientWeather`), Shooting Star Shower (streaks in the dome, evenings only in auto). Fireflies fade in at twilight and night. Reduced motion = no particles or meteors.
- Settings > 3D walks: Time of day (Match my clock default, Cycle slowly, or pin a mood) and Weather (Surprise me default, or pin one). Key starborn.skyCycle.v1, logic in skyCycleSetting.ts (no three import).
- Shots: docs/screenshots/day-night/. 1,090 tests pass with main (PRs 172 to 174) merged in; fireflies and rain follow the graphics tier (fewer below High, none on Low). Same frame times as main at 390x844 in headless Chrome; not checked on a real phone. No merge or deploy without Ruby's go.
### 20/12/2026 · Claude · Softer walk glow + walk hint fix (PR below)
- Ruby's Samsung shots: walks looked washed out. Cause: the bloom (on for High-tier phones) caught most of the bright pastel scene. walkFx.ts glowPipeline now threshold .86 (was .64), strength .38 (.65), radius .32 (.5), exposure 1.08 (1.25). skyCycle night bloom boost capped at 1.2 (was 1.4). Glow setting and effect kept.
- Header bug from PR 173: the walk hint was written into the Photo button's 📷 span (first span in the dialog), squashing the top buttons. runWalk now targets `footer > span`.
- Headless screenshots don't show bloom by default (headless counts as low-end): set starborn.graphics.v1 = "high" to check glow. Shots: docs/screenshots/softer-glow/. No merge or deploy without Ruby's go.

### 20/12/2026: picture icons instead of placeholders (PR open, waiting on Ruby's go)
- Walk buttons on every island card: the blurred orange-and-white blob is now a boat icon (public/icons/phone/boat.svg). "Sail the Twelve Shores" has the boat too.
- "Open your Inventory" on island cards shows the bag (bag.svg, same as the top bar and walk).
- Starling page: Sun/Moon/Rising glyphs and card borders take their element colour (fire orange, earth green, air yellow, water blue; darker set in light mode). Uses data-element on each .big3 cell.
- Hatch another = egg.svg, Let them go = lantern.svg, goal steps = star.svg (grey ahead, glowing now, full colour done), Cheer them on = popper.svg. All new icons are hand-written SVGs, no licence needed.
- Tests: island-map now allows url("/icons/phone/...") in islandMap.css (map art still banned); let-go test checks the new img icons.

### 20/12/2026 · Claude · Mars-sign goal prop in the room (PR below)
- Ruby's revised Mars goals JSON (pasted 20/12) replaces roomCopy + milestone for Aries, Taurus, Gemini, Cancer, Leo, Virgo and Libra step 1 in src/data/starborn-12-mars-goals-and-props.json. She sent the rest (Libra 2-4, Scorpio to Pisces) later the same morning, so all twelve signs now use her 20/12 copy. Goal ids, props and art paths were unchanged.
- Room: while the Mars goal is showing, roomUi passes `goalProp` (packMarsStep by natal Mars sign) and the room's goal line reads that prop's roomCopy instead of "The planter shows step N of 4" (roomView `goalFact`). Room background/furniture still follow Sun/Rising. Later goals (Sun, Venus...) keep the planter line.
- Stage art: only aries-brazier-1..4.webp exist; they show as a 48 px picture next to the line. Other signs show copy only (no made-up art). The 3D/2D planter is unchanged.
- Goal card UI (app.ts) untouched. 1,096 tests pass with main (PR 180) merged in. No merge or deploy without Ruby's go.

### 20/12/2026: Goal card polish (PR open, waiting on Ruby's go)
- Goal card: segmented 4-pip progress pill next to "Step N of 4"; done stars get a gold halo + shimmer, the current step pulses, ahead steps stay muted; the line between stars fills gold as steps finish.
- Each milestone row is a 44px button that folds out a short hint (milestoneHint in src/goals.ts); open rows stay open across repaints of the same goal.
- Cheer: gold gradient pill when ready, embossed parchment once cheered, spring bounce, sparkle burst, new sfxCheer chime (src/sfx.ts) and a floating "+1 Cheer · N days in a row" toast (cheerStreak/cheerToast). Cheer state logic unchanged.
- CSS lives in src/goalCard.css (style.css must stay free of hover and shadows; tests enforce it). Full suite 1,093 passed; 390x844 has no overflow. Shots: docs/screenshots/goal-card-20-12/.

### 20/12/2026 · Claude · Lighter build: fonts and unplaced models (PR open, waiting on Ruby's go)
- Fonts: src/fonts.css replaces the fontsource subset imports in main.ts and changelog.ts. Fontsource's per-subset CSS has no unicode-range, so every visit downloaded the latin-ext fonts too (5 files, ~121 KB) though no Starborn text uses them. Now they load only if needed. woff2 only (the .woff copies were never fetched).
- Builds (vite.config.ts `leaveOutUnplacedModels`): a models/*.glb that no built JS/HTML names is left out of dist and the APK (29 spare models from PRs 152/155, 5.3 MB), plus draco/draco_decoder.js (the no-WebAssembly fallback, 0.5 MB). Files stay in public/; a model ships again by itself once code loads it.
- Numbers: dist 26.5 MB -> 20.3 MB. Home page on a throttled phone (1.6 Mbps, 4x CPU): load 4.79 s -> 4.03 s, LCP 3.93 s -> 3.55 s, 29 -> 24 requests. Screenshots pixel-identical apart from the animated orbit dots. 1,096 tests pass.
- Not done (options for Ruby): the garden walk draws ~530 times a frame (300 separate shape() boxes/leaves + shadows); merging them would help phones most. Also: switch the crescent moon to meshopt and drop Draco, drop the unused KTX2 transcoder (585 KB, no model uses KTX2).

### 20/12/2026 · Claude · Signed build: tolerate pasted line breaks (PR below)
- First signed runs (50608986727, 50608958484) failed at `base64: error: invalid input`: STARBORN_KEYSTORE_BASE64 is set but has whitespace or isn't base64. The workflow now strips spaces/line breaks before decoding and gives a plain error if it still isn't base64, or if the password/alias don't open the keystore.
- After merge: Actions > Android APK > Run workflow on main. If it still says "not valid base64", re-paste the secret from the PowerShell step. No merge without Ruby's go.

### 20/12/2026 · Claude · Admin: Starlings tab + card name search (PR 184, merged on Ruby's go 20/12 18:25 AWST)
- /admin gets a Starlings tab: type the player's four-word code, the page works out the lookup id in the browser (same PBKDF2 as the app, code never sent), opens the backup and shows Starling names, last saved and when the 12-month cleanup would remove it. Buttons: Keep 12 more months, Delete backup (confirm), Undo delete (until you leave the tab). Every look and change goes in admin_audit. New routes in server/admin.ts under /api/v1/admin/backups.
- Newest shared tab gets a "Find a shared card by name" box (?q=), so a player's card can be found and removed on request. privacy.html now says to email the four words to delete a backup.
- Ruby to do: the Pages Git build runs `npm run build`, which strips /admin, so the live site has no admin page. Set the Pages build command to `npm run build:admin` (or deploy with build:admin). Access app + env vars are already set (one allowed email).
- Tests: 1,051 passed, 54 skipped; 11 browser files need Chrome. New: tests/admin-backups.test.ts.

### 20/12/2026 · Claude · Sky and phone headings polish (PR open, waiting on Ruby's go)
- Card headings (Today's sky, the week, From the chart, Natal chart, Sky & Room) are centred; the Today button sits in the middle when it wraps onto its own line on phones.
- Element colours: Sun/Moon/Rising sign names now take their element colour like the glyphs, and each From the chart label (Core, Moods...) takes the element of its sign (app.ts sets data-element on each row). New color-mix() lines have plain fallbacks for Ruby's old WebView.
- Roster card status pill ("On the star-phone") wraps inside the narrow phone card instead of spilling past its border.
- The round skull-face bubble on the right of Ruby's screenshots is a Messenger chat head, not Starborn. 1,105 tests pass.

### 20/12/2026 · Claude · Islands card reads as a button + Coming Soon cards visible on older Android WebViews (PR waiting on Ruby's go)
- Ruby's phone recording: the islands card had no edge and the Coming Soon cards at the bottom were dark text on the dark page. Cause: her WebView is older than Chrome 111 and drops every CSS rule that uses color-mix(), so those backgrounds/borders vanished. Reproduced by stripping color-mix from the CSS in a 390x844 browser.
- src/style.css: plain-colour fallbacks before the color-mix lines on the islands teaser and the Coming Soon cards; "Step through the portal" is now a gold pill button with an arrow (hover/pressed in chrome.css).
- Other color-mix spots still lose styling on that WebView (page background goes grey). Updating "Android System WebView" in the Play Store fixes all of it on her phone.
- Tests: full vitest run, the 4 style-rule tests my first pass broke now pass (83/83 in those files).

### 20/12/2026 · Claude · Hatching animation (PR waiting on Ruby's go)
- Pressing Hatch now plays a ~3 second overlay: the egg wobbles, a zigzag crack draws, the shell splits, a gold star bursts out with sparks and a chime, then "Name is hatched! A Sign Sun". Tap or any key skips it.
- New src/hatchAnim.ts + src/hatchAnim.css, called once from the hatch submit in src/app.ts after the Starling is drawn underneath (so skipping just fades it). Skipped for reduced motion. No color-mix (old WebView).
- Checked at 390x844. Tests: 1,108 passed (new tests/hatch-anim.test.ts).

### 20/12/2026 · Claude · Deploy of main (PRs 186, 187, 188)
- Ruby said "Deploy". Cloudflare Pages had already built main 6b66871 from the Git integration (check run success 12:29 UTC), so no manual deploy was needed.
- Live check on starborn-companion.pages.dev: page loads, bundle has the hatching animation and the element-colour sky headings, privacy.html 200. Admin page still missing until the Pages build command is `npm run build:admin`.

### 20/12/2026 · Claude · iPhone app (iOS) project + TestFlight workflow (PR waiting on Ruby's go)
- Added Capacitor iOS 9 (`ios/`, Swift Package Manager, no CocoaPods), `npm run cap:sync:ios`, mic/speech permission text, witch-hat icon and splash. Same bundle ID as Android (`dev.starborn.companion`).
- New `.github/workflows/ios-app.yml` ("Build iPhone app"): manual run builds, signs (cloud signing via an App Store Connect API key) and uploads to TestFlight; PRs touching `ios/` get one unsigned compile check. Needs secrets APPLE_TEAM_ID, APPLE_API_KEY_ID, APPLE_API_ISSUER_ID, APPLE_API_KEY_P8 (none set yet).
- Ruby still has to join the Apple Developer Program and do the steps in docs/IOS-RELEASE.md. Privacy page and call notices now say iPhones use Apple's speech service.
- Not tried on a real iPhone yet: the call mic plugin on iOS, safe areas, and the 3D walks in WKWebView.

### 21/12/2026 · The pocket observatory · editorial draft
- Review https://github.com/glitter-commits/starborn-companion/compare/main...codex/pocket-observatory-copy
- docs/pocket-observatory.md adds 267 distinct lines across 200 cues, including paired natal lines and future postcards.
- All held for review. No runtime changes or new rewards. Exact duplicates checked. Vitest not run for prose.
- Next verify each cue against its picker before integration.

### 21/12/2026 · Pocket observatory · live content wave 1
- Review https://github.com/glitter-commits/starborn-companion/compare/main...codex/pocket-observatory-live
- Wired or adapted 96 draft lines into the natal chart, daily astrology, StarNet feed and calls, diary, island activities, Cherry Cove, shopkeepers, sky and backup guidance.
- Added targeted picker tests; production build and bundle check pass. No save schema changes, new APIs or new rewards.
- Remaining 171 draft lines held for safe triggers and future content. No physical Android device test.

### 21/12/2026 · Cursor · Night forest props and a shore rowboat (PR 191)
- PR: https://github.com/glitter-commits/starborn-companion/pull/191
- Changed: eight KayKit pieces (3 trees, 3 bushes, 2 grass tufts) recolored for the night palette, plus the rowboat only from the sea pack. Draco + KTX2, 29 KB and 46 KB, licences beside them in public/models/trails/. Placed off the walkable footing on all four walks; grass is instanced. Paths, stops and Starling models are unchanged.
- Where: src/islands/trailProps.ts, trailDressing.ts, shoreWalk.ts, coveWalk.ts, campWalk.ts; public/models/trails/; public/models/CREDITS.md.
- Tested: npm test 1,126 passed; npm run build green. Headless walks: no console errors, and the frame rate matched the same scene without these files. Not checked on a real phone.
- Next: Ruby's go. No merge and no deploy.

### 21/12/2026 · Cursor · Bamboo grove and timber windmill in the walks
- PR: https://github.com/glitter-commits/starborn-companion/pull/195
- Changed: Sagano bamboo grove behind Prosperity Gardens, and the timber windmill on the back of Jojo's Bazaar with its Take 001 sail clip. Both were Draco-compressed under the 650 KB scene cap (WebP kept). CC-BY-4.0 credits on the island cards and in public/models/CREDITS.md.
- Where: src/islands/sceneLandmarks.ts, shoreWalk.ts, islandActivityCopy.ts, islandActivityUi.ts, src/room/gltfParts.ts; public/models/trails/sagano-bamboo-forest.glb, public/models/bazaar/windmill-timber-house.glb.
- Tested: npm test 1,132 passed; npm run build green. Headless Chromium, dark theme, twilight: no console errors on desktop or 360px. Shots: docs/screenshots/environment-landmarks/.
- Next: Ruby's go. No merge and no deploy.

### 21/12/2026 · Cursor · Game HUD and action modals
- PR: https://github.com/glitter-commits/starborn-companion/pull/196
- Changed: The companion page is a game HUD. The room is the stage, with a status plaque (portrait, name, Sun/Moon/Rising, live status) and a compact strip (what they are doing, the home line, and collection pips that open Inventory). Dress them, Care, Chart, Today's sky and Your Starlings open centred modals with a blurred backdrop, Esc, a click outside, and Close. The wardrobe has a live preview and tabs (Head, Outfit, Signs, Colours, Charms, Rooms). Inventory is a velvet slot grid with rarity marks and an item inspector. Call and Friends are the same buttons, moved into the dock. Saves and room mechanics are unchanged.
- Where: src/hud/gameHud.ts, src/hud/gameHud.css, src/room/roomUi.ts, src/room/rosterStrip.ts, src/islands/islandActivityUi.ts, src/islands/islandMap.css, tests/game-hud.test.ts.
- Tested: vitest unit tests 1,081 passed. Browser files for dress them, roster, phone, centrepiece and layout passed (the reduced-motion sky shot differed once, then matched). npm run build green. Headless dark screenshots at 1280×800 and 360px, no console errors. Header, sky and dock fit at 1280, 1200 and 1024 with no horizontal overflow. Not checked on a real phone.
- Follow-up on the same PR: solid modal panels, inspector under the slots, drawn glyphs, one even dock, larger Cinzel titles, hero slot art, star and coin chips, a luminous inspector, and distinct gold dock icons. The room stage is capped at 760px and centred, with the painting zoomed so the round room fills the frame instead of leaving blue side wings. The Nyx plaque and status pill sit on the frame corners and do not cover the Starling. At 520px and under, Inventory is two columns so the cards and titles are not clipped. The desktop Islands compass is the same bright gold as the other dock icons. Dress them tabs share the pill evenly (six across on desktop, three on a phone). The status chips sit centred under the framed room, and the Inventory filters sit centred over the slots.
- Merged into main as PR 196.

### 22/12/2026 · Cursor · Five staged 3D models wired into the walks
- PR: https://github.com/glitter-commits/starborn-companion/pull/197
- Replaced the cut-down `camp/crystals.glb` with the full Crystal Pack, and placed the banded agate keepsake, deep-space skybox, garden foliage and bazaar cottage. All five were Draco + WebP under the scene budget.
- Walks keep the old sky dome until the skybox loads, and skip a missing extra model without throwing. Camp classic view also peeks the agate.
- npm test 1,134 passed; npm run build green. Headless walks at 1280×800 and 360×800: no console errors. Shots: docs/screenshots/staged-world/.
- Next: Ruby's go. No merge and no deploy.

### 23/12/2026 · Cursor · Merged main after PR 196
- Brought `origin/main` into `cursor/wire-staged-3d-models-2232`. Kept PR 196 HUD glyphs and the five staged 3D models, including the replaced `camp/crystals.glb`.
- The Shared Sky flat-view check now waits until the selected tab has the plum pill, so the full suite is not racing the HUD paint.
- npm test 1,137 passed; npm run build green. No merge and no deploy.

### 23/12/2026 · Cursor · Lazy 3D sanctuary rooms
- PR: https://github.com/glitter-commits/starborn-companion/pull/198
- Copied greenhouse_park.glb, gothic_library.glb and library.glb into public/models/sanctuary/. Islands now has a Sanctuary Spaces switcher; each room lazy-loads on entry with a progress card, orbit/walk + touch, and a 2D fallback if WebGL fails.
- First page load does not fetch the GLBs. gothic_library.glb and library.glb were meshopt-compressed under 20 MiB after Cloudflare Pages rejected the 25 MiB+ originals.
- npm test 1,140 passed; npm run build green. Headless Goth Astro Library and Astrology Reading Library at 1280×800 and 360×800: no console errors. Next: Ruby's go. No merge and no deploy.

### 24/12/2026 · Stella catalogue and sanctuary reconciliation
- Draft PR: https://github.com/glitter-commits/starborn-companion/pull/199 (reconciled with main ac71fc7; preserves PR #198's three model files and sanctuary viewer). Added build-time missing-model guard.
- Shared 48 head, 36 charm, 12 robe IDs; export CSV matches #194. Existing defaults, saves and inventory unchanged. No new outside assets.
- UE dependent draft https://github.com/glitter-commits/starborn-companion/pull/200 targets #194; remains unmerged. Need actual modular head meshes and UE render/build checks.
- See docs/STELLA-SANCTUARY-PARITY.md; greenhouse's existing CC BY-NC licence needs permission for commercial use. Do not merge or deploy until Ruby's go.
- Follow-up: draw only on movement, resize or orbit damping; no render loop before the model arrives. Improved sanctuary lighting and portrait camera framing; added scripts/verify-sanctuary-ui.mjs. Build and six focused tests passed; full suite had 1,097 passes and 46 failures in nine browser files, including Chromium page crashes.
- Targeted Chromium proof: all three GLBs rendered at 1280×800 and 360×800; zero console errors or failed requests, no pre-entry GLB fetches or horizontal overflow. Mobile wardrobe Close stays visible while scrolling. Eight screenshots captured.

### 23/12/2026 · Cursor · PR 199 Starling check and serial test pass
- PR: https://github.com/glitter-commits/starborn-companion/pull/199. Codie is not in this repo. PR 199 does not rename, remove or overwrite any Starling, companion save, painted head or roster. Stella is the Unreal catalogue name; the wardrobe Head tab lists planned Stella heads and the painted zodiac head stays active.
- Tonight's sky browser check failed because 23/12/2026 is a Full Moon night, so a warm note follows the season sentence. The test now reads `.ts-season`. The reduced-motion Shared Sky screenshot compare can miss one settle frame; it now waits until two frames match.
- Serial `npm test` (`--maxWorkers=1 --no-file-parallelism`): 1,143 passed, 0 failed. `npm run build` green (427 files). No merge and no deploy.

### 24/12/2026 · Mobile and Play preparation · [Draft PR 201](https://github.com/glitter-commits/starborn-companion/pull/201)
- Centred Dress them and Colours, kept the room square, enlarged controls and added Android Back handling.
- Settings covers device storage, private JSON export, confirmed local clearing and separate online deletion. Android uses the system document picker.
- The live-site worker installs the static app including lazy rooms. Offline reload, chart, wardrobe and export passed in Chromium at 360, 390, 430 and 1280px.
- Still needed before release are an Android device check, the Play Data safety review and confirmation of permissions for the existing non-commercial greenhouse asset.

### 24/12/2026 · Mount Basquiat · [Draft PR 201](https://github.com/glitter-commits/starborn-companion/pull/201)
- Tap the ground or a destination to walk. Manual steering still works. The new tidepool and log are west of the tent.
- Drag wood to the fire, hold to toast, and tap or swipe Cassiopeia at the lookout. Campfire ambience starts off.
- Tests cover routes, drag, timing, cancellation, tracing and sound. Chromium lit the fire at both requested sizes with zero console errors.
- Screenshots are in docs/play-review. No merge or deploy.

### 24/12/2026 · Claude · All twelve islands and the rainbow portal
- PR: https://github.com/glitter-commits/starborn-companion/pull/202
- The game HUD (PR 196) squeezed the island map into the square room frame, so phones showed 3 of 12 coins in full. The map and the gallery now grow to fit.
- The rainbow "Step through the portal" card is back: under the room on phones, last row of the bar on desktop. Ruby loves it, so do not remove it as a duplicate of the Islands tab.
- 1,095 non-browser tests, 34 browser tests in five files and the build pass. Not checked on a real phone. Next: Ruby's go. No merge and no deploy.
