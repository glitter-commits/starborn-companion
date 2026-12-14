# Starborn Companion: Phase 6 Roadmap (Zodiac Island Life)

Draft, 13 December 2026. Written by Claude after reading `main` at the merge of pull request #41. Section 4 was locked on 13 December 2026; I6 (island names) was locked with the final names on 14 December 2026.

## 1. Purpose

Starborn is a companion and island-life simulator. It is not a platformer, a combat RPG or an adventure game. Phase 6 grows the island side, which today is a diary, into twelve zodiac islands the player can open, gather on, garden, craft from and decorate. The sky that already drives mood and goals will also drive seasons, the Moon and rare events.

Every island must come from **one shared system read from configuration** (`src/islands/islands.json`). An island is a row of data, not a new code path.

### 1.1 Principles carried in

Everything in `PHASE-5-SPEC.md` section 1.1 still applies. The ones that shape this phase most:

1. **No guilt.** No streaks, no decay, no counts of absence. New copy passes `BANNED` and `PHONE_BANNED`.
2. **Nothing behind a currency or a streak.** Unlocks only **add**. Nothing is taken away, expires or costs anything.
3. **Local first.** Islands, finds, gardens and crafting live on the device in new `localStorage` keys. Nothing new leaves the browser.
4. **Existing saves keep loading.** `starborn.companions.v2`, `starborn.avatar.v1` and the rest are not changed.
5. **No new dependencies and nothing paid.** The real sky comes from `astronomy-engine`, which is already a dependency and is free. New art goes through Kimi's art agent (Kojima). No paid assets or APIs without Kimi's approval.

## 2. What already exists

| Vision item | Already in the app | Gap |
| --- | --- | --- |
| Twelve zodiac islands | 12 painted Venus rooms (`src/room/art/rooms.json`, `public/art/rooms/<sign>/`) | No island map, no island registry *(this PR adds the registry)* |
| Natal-chart personalities | Real chart (`src/chart.ts`), reading, `VoiceBrief` (`src/brief.ts`), synastry gossip | None for now |
| Companion care and evolution | Optional once-a-day Cheer, goals with four milestones each (`src/goals.ts`) | No care actions beyond Cheer, no visible stages |
| Island customisation, furniture | Phase 5B Decor outline, S1 to S4 locked | Decor spots in `rooms.json`, painted item art, 5B build spec |
| Clothing collections | Sun-sign outfits × Moon heads × poses (`src/room/wearable.ts`, #41) | Collections beyond the Sun outfit |
| Gardening, crafting, gathering | Goal milestone text mentions gardens and shells | No systems *(registry adds finds and an activity catalogue)* |
| Daily activities | Hourly status line (`src/status.ts`), daily diary replay (`src/island.ts`) | Player-led activities |
| Zodiac seasonal events | None | *(this PR adds the zodiac season)* |
| Lunar phases and transits | Transits set mood and goal progress; Mercury retrograde scrambles the text | Lunar phase *(this PR adds it)* |
| Rare celestial collectibles | Almanac "Coming soon" pages for the outer planets | Eclipses and rare events, keepsake book |

## 3. How the pieces fit

```mermaid
flowchart LR
  cfg[islands.json<br/>12 islands, finds,<br/>activity catalogue] --> reg[islandConfig.ts<br/>validate + lookup]
  sky[astronomy-engine<br/>via chart.ts] --> cal[skyCalendar.ts<br/>season + Moon]
  reg --> cal
  cal --> chip[6.2 Tonight's sky chip]
  reg --> save[6.3 starborn.islands.v1]
  save --> map[6.4 Island map]
  map --> rooms[Painted rooms<br/>already shipped]
  save --> finds[6.5 Daily finds]
  finds --> garden[6.6 Garden]
  finds --> craft[6.7 Crafting]
  craft --> decor[6.8 Phase 5B Decor]
  cal --> events[6.9 Seasons + Moon events]
  events --> rare[6.10 Eclipses + rare keepsakes]
```

## 4. Decisions for Kimi

Locked on 13 December 2026 (Kimi chose "all recommended"). **I6** was held open that night and is now locked with the final island and keepsake names. Everything below is settled, so later pull requests build on it and do not reopen it.

| # | Question | Decision | Status |
| --- | --- | --- | --- |
| **I1** | How do islands "unlock" without a lock? | **(b)** Your Starlings' Sun, Moon and Rising islands open at hatch, the current season's island is always open, and each finished goal opens one more of the player's choice. Once an island is open it stays open. Nobody is ever stuck: there are always at least three or four islands, and a missed season does not matter because the island opens again next year or through a goal. | **LOCKED** |
| **I2** | Are finds spent? | **(a)** Finds go into a collection book and are never used up. A recipe opens once its ingredients have been found. There is no currency. | **LOCKED** |
| **I3** | Seasonal keepsakes and Coming Soon card VI | **(a)** A keepsake can be found during its sign's season, is kept forever once found, and returns every year. Coming Soon card VI now says "seasonal" instead of "limited-time" *(done in 6.2)*. Nothing is truly limited-time. | **LOCKED** |
| **I4** | What does care look like? | **(a)** Care is kind actions (tea, tidying, a walk) that add warm diary lines and memory. Nothing ever falls. | **LOCKED** |
| **I5** | What is evolution? | **(a)** Visible, additive stages earned from finished goals (an aura, collar trim, a charm upgrade). Never by age or time away. | **LOCKED** |
| **I6** | Island names | **LOCKED.** The final island and keepsake names are listed just below this table. Island ids stay the lower-case sign names. | **LOCKED** |
| **I7** | Island art before painted island art lands | **(a)** A line-work SVG map in the `DESIGN.md` illustration style, entering the existing painted rooms. The painted map replaces it later without changing the data. | **LOCKED** |

### I6 final island and keepsake names

**LOCKED** (14 December 2026). The final island names, both keepsakes and the system each island unlocks:

| # | Sign | Island | Keepsake | 2nd keepsake | Unlocks |
| --- | --- | --- | --- | --- | --- |
| 1 | Aries | Mount Basquiat | Backpack | Chest | Inventory (introduces the inventory system) |
| 2 | Taurus | Prosperity Gardens | Anzac Biscuits | Greenhouse Seed Cabinet | Gardening |
| 3 | Gemini | Jojo's Bazaar | Ladybug coin | Palm tree Coin | Trading (introduces trading) |
| 4 | Cancer | Cherry Cove | Listening shell | Cosmic Paintbrush | Decorating |
| 5 | Leo | Castle Freyjania | Rhinestone Sun Crown | Gilded Tarot Deck | Wardrobe & dress-up |
| 6 | Virgo | Karri Tall Timbers | Pressed-Flower Grimoire | Starverse Encyclopaedia | Collections album |
| 7 | Libra | Diemond Valley | Pocket saxophone | Rose-Quartz Music Box | Events |
| 8 | Scorpio | Blackwood Abyss | Black-Opal Skeleton Key | Velvet Batwing Choker | Secrets & hidden areas |
| 9 | Sagittarius | Sienna's Comet | Neon Mirror | Infinite Atlas | Expeditions & map |
| 10 | Capricorn | Waratah Summit | Ruby Moth Lantern | Solstice compass | Upgrades & building |
| 11 | Aquarius | Nova Atoll | Star-static prism | Hologram Orrery | Pets |
| 12 | Pisces | Silverfin Lagoon | Pirate ship alarm clock | Deadmau5 Head | Music & dreams |

Island ids (the lower-case sign names) and find names are unchanged; find names are still working titles.

Each island's two keepsakes unlock the system listed for it in the Unlocks column. The Aries keepsakes introduce the inventory system and the Gemini keepsakes introduce trading.

Placeholder: "Deadmau5 Head" (Pisces, 2nd keepsake) is a placeholder name pending a trademark check before public launch.

## 5. Pull requests, smallest first

Each one is a draft PR with its own tests. No PR adds a dependency or calls a paid API.

| PR | What it adds | Player sees | Needs |
| --- | --- | --- | --- |
| **6.1** *(merged, #42)* | `islands.json` registry, `islandConfig.ts` (validate and look up), `skyCalendar.ts` (zodiac season and lunar phase from the real sky), tests | Nothing yet | — |
| **6.2** *(this PR)* | A "Tonight's sky" line in Sky & Room: season island and Moon phase, with a note on New and Full Moon nights, light and dark, reduced motion. Also rewords Coming Soon card VI to "seasonal" (I3) | Yes | Copy approval |
| **6.3** | `starborn.islands.v1` save and the open-island rule as pure functions | Nothing yet | I1 (locked) |
| **6.4** | Island map: 12 islands, open ones enter their painted room | Yes | I1, I6 and I7 (locked) |
| **6.5** | Daily finds, seeded per Starling, island and day (same seeding as the diary), and a collection book | Yes | I2 |
| **6.6** | Garden plot: plant a find, grows with days and the waxing Moon, never wilts | Yes | I2 |
| **6.7** | Recipes in `islands.json`, crafted items feed Decor | Yes | I2 |
| **6.8** | Phase 5B Decor build spec, then build (already planned) | Yes | Decor art |
| **6.9** | Season keepsakes and new or full Moon events | Yes | I3, keepsake art |
| **6.10** | Eclipses and rare celestial keepsakes, using the eclipse search already in `astronomy-engine` | Yes | I3 |
| **6.11** | Care actions and visible evolution stages | Yes | I4, I5 |
| **6.12** | Wardrobe collections that extend `wearable.json` | Yes | Outfit art |

## 6. Notes

- **Traditional rulers.** Each island's `ruler` is traditional (Scorpio Mars, Aquarius Saturn, Pisces Jupiter), because the chart engine casts Sun to Saturn only. Modern rulers can join if Uranus, Neptune and Pluto are added to `src/chart.ts`.
- **Moon events.** "New" and "full" count within 6° of exact, about half a day each side. The lunar phase is the geocentric Sun–Moon angle, the same convention as the chart.
- **Open islands (6.3).** `src/islands/islandSave.ts` keeps `starborn.islands.v1`: `{ version: 1, opened: { <island id>: { by: "hatch" | "goal", at } }, goalsCounted: { <Starling id>: n }, choices: n }`. The season island is never written into the save; it is open while its season lasts. The rule functions are pure, and `syncIslands` opens every saved Starling's islands on first run, so saves from before 6.3 catch up without losing anything.
- **Islands are not Zodiac Islands.** This stays separate from the Zodiac Islands app, as the README says.
