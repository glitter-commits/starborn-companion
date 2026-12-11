# Star-Born Companion: Phase 3 Spec (for review)

| | |
| --- | --- |
| **Status** | **Decisions D1–D7 locked by Kimi (with Claude's review) on 12 Dec 2026.** See section 6. Nothing in this PR changes app code. Still not to be merged by anyone but Kimi. |
| **Baseline** | `main` at `8449348` ("Add phase 2 screenshots"), which is the Phase 2 source. It is byte-identical to `/workspace/star-companion/starborn-phase2-source.zip`. |
| **Chosen scope** | Kimi picked **#1 Companion's Own Phone**, **#2 3D Virtual Home, Avatar & Globe** and **#4 Live Voice Call** on 12 Dec 2026. **#3 Mixed Human + AI Group Chats** needs more information first, so it only appears in the appendix. |
| **Design reference** | `DESIGN.md`. It is not on `main` yet; it is on the `design-md` branch in open PR #1, "Add DESIGN.md for Star-Born Companion". |
| **How to review** | The decisions are recorded in section 6. Comment inline on anything that still looks wrong. Only Kimi merges. |
| **Order of work** | (1) Phase 2 review fixes as their own PR, (2) Kimi merges it, then Phase 2 is deployed (D6), (3) Phase 3A starts on a new branch from `main`. |

Every existing file, function and key named below was checked against the Phase 2 source. Anything marked **(new)** is proposed and does not exist yet.

---

## 1. Overview and Phase 2 baseline

### 1.1 What Phase 2 ships today

It is a static Vite + TypeScript site with no framework and no runtime UI library. `npm run build` runs `tsc --noEmit && vite build` and writes `dist/`. The runtime dependencies are `astronomy-engine` 2.1.19 plus the bundled `@fontsource/cinzel` and `@fontsource/inter` fonts.

| Area | Files | What it does |
| --- | --- | --- |
| Page structure | `index.html` | Hatch section `#hatch`, plus the companion section `#companion.layout`. The companion section holds the cards `.who` (sigil `#sigil`, name `#cName`, status line `#statusLine`, born line `#cBorn`, portrait `#portrait`, big three `#big3`), `.sky` (day bar and mood), `.letter` ("A text from …", `#message`), `.diary` (`<details id="diary">`, `#diaryEntries`), `#goalCard` (`#milestones`, `#cheer`), `.traits-card`, `.wheel-card`, and the actions `#newBtn` / `#letGo` with the `#confirm` box. The roster nav is `#roster`. |
| App wiring | `src/main.ts`, `src/app.ts` (707 lines) | `mount()` holds all state in closures: `roster`, `lifeById`, `view`, `skyDay` and `activeChart`. Key functions: `render()`, `paintChart()`, `lifeFor()`, `paintLife()`, `paintSky()`, `paintStatus()`, `persist()`, `current()`, `announce()`, `safeStore()`. |
| Chart engine | `src/chart.ts`, `src/aspects.ts` | Tropical geocentric longitudes for Sun to Saturn, retrograde, ascendant and midheaven. Exports `castChart`, `tropicalLongitude`, `isRetrograde`, `BODIES` and the `NatalChart` type. |
| Daily mood and text | `src/reading.ts`, `src/copy.ts` | `composeDaily(companion, natal, when)` returns `Daily` (`brief`, `mood`, `moodNote`, `moodReason`, `eventSentence`, `message`, `why`, `characterLine`, `mercuryRetrograde`, `portrait`). `decorLine(longitude)` gives the home-style line from Venus, indexed by `signIndex`. `scramble` / `presentMessage` handle Mercury retrograde. |
| Island life (the "tick") | `src/island.ts` | `islandLife(companion, roster, now, cache)` replays each local day from `hatchedAt` to today. The day loop is **deterministic**: it is seeded by `pickIndex` from `src/seed.ts`. It returns `IslandLife` = `{ entries: DiaryEntry[], folded, progress, goal, memory: MemoryNote[], relationships: Relationship[], memoryLine, olderDays }`. Only the last 7 diary days are shown. `REPLAY_CAP = 120` exact days. `replayRoster()` shares one sky cache. `voiceBrief(facts, life, status)` builds the `VoiceBrief`. |
| Diary copy | `src/diaryCopy.ts` | `eventLine`, `fillerLine`, `stretchLine`, `allDiaryLines`. |
| Goals | `src/goals.ts` | `goalView`, `favourableTightness`, `dayCredit`, `GOAL_PLANETS`, `MILESTONES`, `DAY_FLOOR` 0.037, `TRANSIT_BONUS` 0.045, `CHEER_BONUS` 0.02, `REPLAY_CAP` 120. |
| Status line | `src/status.ts` | `statusLine(when, timeZone)` and `dayBand(hour)`, which returns `night` / `morning` / `afternoon` / `evening` by the local hour in the companion's zone and the element of today's Moon. |
| Gossip | `src/synastry.ts` | `synastryTags(a, b)` (at most 2 tags), `gossipDay(idA, idB, date)` (about 1 day in 3), `gossipLine`, and the `GOSSIP` table (10 tags). Gossip only happens between companions saved in this browser. |
| Voice seam | `src/brief.ts` | `VoiceBrief` = `SkyFacts` plus `status`, `recentDiary`, `relationships` and `milestone`. `paintLife()` already calls `voiceBrief(...)`, but nothing sends it anywhere. There is **no chat, no LLM and no network call** in Phase 2. |
| Storage | `src/storage.ts` | The only save path, on `localStorage`. `ROSTER_KEY = "starborn.companions.v2"`, `ROSTER_KEY_V1 = "starborn.companions.v1"`, `THEME_KEY = "starborn.theme"`. `Companion = { id, name, born, place: { label, lat, lon, tz }, hatchedAt, lastSeen, cheeredDates }`. `loadRoster` validates and migrates; `saveRoster` returns `false` if the write fails. |
| Time | `src/time.ts`, `src/clock.ts`, `src/devclock.ts` | `zonedClock`, `civilDateInput`, `noonInZone`, `skyInstant`, `shiftCivilDay`, `zonedToUtc`, `TIME_ZONES`. `now()` honours the dev preview clock (`?dev=1`, sessionStorage `starborn.devNow`), which is stripped from production. |
| Places and art | `src/places.ts`, `src/wheel.ts`, `src/format.ts` | `CITIES` (built-in list), `wheelSvg`, `sigilSvg`, sign and planet glyphs, `elementOf`. |
| Style | `src/style.css` (512 lines) | CSS variables on `:root` (dark) and `:root[data-theme="light"]`. Companion layout goes to two columns from 900px. `prefers-reduced-motion` turns off all animation. No shadows and no hover styles. |
| Tests | `tests/*.test.ts` | 7 files, **38 tests, all passing** on `main` (checked 12 Dec 2026). `tests/island.test.ts` holds the `BANNED` regex for guilt, streak and cruelty wording, and a performance check (120 days × 3 companions in under 500 ms). `tests/dev-bundle.test.ts` checks that the preview clock stays out of the production bundle. |
| Screenshots | `scripts/capture.mjs`, `docs/screenshots/` | Playwright-core captures from the preview server. |

**Size today:** the Phase 2 production JS is 107.58 kB (43.46 kB gzip) and the CSS is 10.11 kB (3.02 kB gzip).

### 1.2 Deployment: please check this

- `DESIGN.md` names the live site as **https://starborn-companion.pages.dev**. It returned HTTP 200 on 12 Dec 2026.
- **The live bundle is the Phase 1 build, not Phase 2.** The live `assets/index--cGlnpcu.js` is byte-identical to a fresh production build of the Phase 1 commit `c76574a`, and it contains no diary, gossip or cheer code. It also matches `/workspace/star-companion/dist`, which is dated 10 Dec 2026 21:15 (Perth).
- The repo has no `wrangler.toml`, no `_worker.js` and no `functions/` folder. The Pages project is not in the Cloudflare account that the box's `wrangler` is logged into, so it was probably deployed by direct upload from another account.
- **What this means for Phase 3:** "don't break the live site" covers Phase 1 saves (`starborn.companions.v1`) as well as Phase 2 saves (`v2`). `loadRoster` already migrates v1. **Decided (D6): yes, Phase 2 is deployed first, but only after the four Phase 2 review fixes land in their own PR** (diary repetition, owner-voice gossip, goal handover, sentence-case goal title; see section 6). Phase 3A does not start before that.

### 1.3 Principles carried over from Phase 2

1. **Deterministic days.** The same companion and local date always produce the same story. New phone content must follow the same rule, seeded with `pickIndex` / `hashString` from `src/seed.ts`.
2. **No guilt.** No streaks, no "you were gone", no punishment for absence. All new copy must pass the `BANNED` regex in `tests/island.test.ts`.
3. **On-device only.** No accounts and no server, unless a later decision adds one. Phase 3A and 3B stay fully static.
4. **Design rules from `DESIGN.md`:** only the existing CSS variables, no shadows, no new hover states, no new colours without asking, 44px minimum targets, phones first, reduced motion respected.
5. **Each sub-phase ships on its own** behind a small, easy-to-revert change, and existing saves keep loading.

### 1.4 Recommended build order

| Sub-phase | Feature | Runs on | Server needed? | Why this order |
| --- | --- | --- | --- | --- |
| **3A** | #1 Companion's Own Phone UI | Static, `localStorage` | No | Fastest win. It builds the data layer (phone state, notes, feed, interests) that 3B and 3C reuse. |
| **3B** | #2 3D Room, Avatar & Globe | Static, lazy-loaded Three.js | No | The 3D avatar and room become the stage for the 3C call screen. |
| **3C** | #4 Live Voice Call | Option A static; Option B needs a Worker | Only for Option B | Needs a conversation brain. Phase 2 has no chat, so 3C must add one (see 4.4). |

### 1.5 MVP vs stretch

| Sub-phase | MVP (ships alone) | Stretch (later, same sub-phase or after) |
| --- | --- | --- |
| 3A | Phone overlay with lock and home screens; Notes, Calendar, Photos (procedural SVG cards), Wallet (star-shards), StarFeed; deterministic generation; one new `localStorage` key; feed interests surface in the text bubble and diary | Procedural "photo" variety packs; player can leave a note on the companion's phone; export or share a photo card as PNG |
| 3B | Procedural low-poly room themed by `decorLine`; stylised avatar with idle, mood and activity poses; "Sky & Room" hub with The goal / From the chart / Natal chart / Their phone; 2D fallback | Globe "StarMap / Shared Sky" with pins for the roster and gossip arcs; tap a room object to read its note; day/night room lighting from `dayBand` |
| 3C | Full-screen call UI with the 3B avatar or 2D portrait; Option A browser speech; scripted reply engine built on `VoiceBrief`; transcript drawer; call summary saved to memory and diary | Option B studio voice through a Worker proxy; barge-in; ElevenLabs voices per companion |

---

## 2. Feature #1: Companion's Own Phone UI (Phase 3A)

### 2.1 Entry point and navigation

- Add a button **`#phoneBtn`** ("Their phone") inside `.who`, under `#big3`, in `index.html`. It is styled as `button-outline` from `DESIGN.md`.
- The phone opens as a **full-screen overlay on phones** and a **centred phone-shaped panel from 900px**. It is a native `<dialog id="phoneDialog">` opened with `showModal()`, which gives focus trapping, Esc-to-close and an inert background for free. Browsers without `<dialog>` support get a plain fixed panel with `role="dialog"`.
- Inside the phone, navigation is a small state machine: `lock → home → app → (item detail)`. A **Home** bar at the bottom of the phone returns to `home`, and a **Close** button (or Esc) returns to the companion page and puts focus back on `#phoneBtn`.
- Proposed module boundary so `src/app.ts` doesn't grow further: a **new** `src/phone/phoneUi.ts` exports `mountPhone(deps)`, where `deps` gives it `current()`, `roster`, `lifeFor`-equivalent data, `now`, the store and `announce`. `app.ts` calls it once in `mount()` and calls `phone.refresh()` at the end of `paintLife()`.

### 2.2 Screens and wireframes (phone width, about 390px)

**Lock screen**
```
┌───────────────────────────┐
│  ‹ Their phone        ✕   │  ← header, Close
│                           │
│        21:06              │  ← live clock, Cinzel, user's zone
│   Saturday 12 December    │
│                           │
│   ┌───────────────────┐   │
│   │ ◉ Nyx · 2 new*    │   │  ← notification: diary line
│   │ "Walked the reef…" │   │
│   └───────────────────┘   │
│   ┌───────────────────┐   │
│   │ ◉ Sol: gossip     │   │
│   └───────────────────┘   │
│                           │
│      [ Unlock ]           │  ← a button, not a swipe (keyboard/AT friendly)
└───────────────────────────┘
```
\* The count is always spoken and shown as "2 new since you last looked" (see Notifications below), never as missed items.
- **Clock:** the user's timezone, meaning the browser zone from `Intl.DateTimeFormat().resolvedOptions().timeZone`, as the brief asks. Format with `zonedClock(now(), browserZone)` from `src/time.ts`. It updates every minute while the lock screen is visible and the tab is not hidden, reusing the visibility pattern of the status timer in `app.ts`. The companion's own island hour (its `place.tz`) can be shown as a small caption, e.g. "On the island it is morning", from `dayBand`.
- **Wallpaper:** procedural SVG drawn from the companion's chart. It reuses the sigil idea in `sigilSvg` (`src/wheel.ts`): a dark radial glow tinted by the Sun element's colour (`--fire` / `--earth` / `--air` / `--water`), with the planet dots placed by longitude. It needs no image files.
- **Notifications:** built from the latest `IslandLife.entries` since the phone was last opened: the diary `text`, a `goalNote`, `gossip`, and new StarFeed bookmarks. "New" means items dated after `phoneOpenedAt[companionId]` (see 2.5). Opening the phone marks them seen.
- **"New" count wording (locked):** the lock screen's "new" count is always framed as **"since you last looked"**, for example "2 new since you last looked". It is never framed as missed, unread-and-waiting, overdue or "you missed" items, and it never builds up as pressure. If there is nothing new, the lock screen simply shows the latest line, or "Nothing new since you last looked". The first time the phone is ever opened there is no count at all. There is no badge count on the outside button beyond a calm "new", and no nagging. All of this copy goes through the `BANNED` regex test.

**Home screen**
```
┌───────────────────────────┐
│ 21:06              Nyx    │
│  ┌─────┐ ┌─────┐ ┌─────┐  │
│  │Notes│ │ Cal │ │Photo│  │
│  └─────┘ └─────┘ └─────┘  │
│  ┌─────┐ ┌─────┐          │
│  │Wall.│ │Feed │          │
│  └─────┘ └─────┘          │
│  status: "Lamp low, …"    │  ← statusLine()
│        [ Home ]           │
└───────────────────────────┘
```
Each app icon is a `<button>` with a gold line-art SVG icon and a text label, in a 3-column grid like `.big3`.

### 2.3 The five mini-apps, wired to Phase 2

All content is **generated, not stored**, apart from small user-action records (2.5). Generation runs inside the same day loop idea as `islandLife`, so it is stable per companion and date and respects `REPLAY_CAP`.

| App | Source data (existing) | Generated content | Cross-links |
| --- | --- | --- | --- |
| **Notes** | `life.goal` (`GoalView`), `life.memory`, `life.entries`, `dayBand` | 1–3 notes per recent day: a to-do tied to the current milestone `stepLabel`, a half-finished thought seeded from the day's diary line, and a reminder such as "check the tide before dusk". Notes are marked `done`, `half` or `open`. | Tapping a note's link opens the Diary (`#diary`) or Goal card (`#goalCard`) on the main page and closes the phone. |
| **Calendar** | Real sky via `tropicalLongitude`, `isRetrograde`, `pickSkyAspect` (`src/reading.ts`), `favourableTightness` (`src/goals.ts`), `life.memory` | **Past:** milestone and goal-finished dates from `life.memory`, plus Mercury retrograde starts. **Next 30 days:** upcoming exact transits to the natal Sun, Moon or Ascendant, found by scanning noon in the companion's zone day by day with the same orbs as `EVENT_ORB`; retrograde stations; and a projected next-milestone date. The projection replays forward assuming the daily floor credit `DAY_FLOOR`, and is labelled "about". **Planned events:** companion-planned items such as "market day" or "visit Sol", seeded per week and linked to a gossip partner from `life.relationships` when there is one. | Month grid plus an agenda list. Tapping a past day can set the sky day bar (`#skyDate`) to that date through the existing `changeSky` path. |
| **Photos** | `sigilSvg` approach, `statusLine` / `dayBand`, diary lines, element colours | A "camera roll" of procedural SVG snapshot cards: a horizon and Moon disc for the Moon sign of that day, a still life of the goal work, a two-figure sketch on gossip days. Each has a caption taken from that day's diary line. 1 photo on most days, at most 2. | Captions link to the matching diary day. |
| **Wallet** | `life.goal.planet`, sign element, `life.relationships`, cheer dates | **Star-shards**, a fun in-world currency with no real value and no shop. The balance is derived: a small daily earning plus bonuses on milestone days, minus occasional impulse "purchases" that fit the sign (e.g. "three jars of tide glass"). Receipts list item, shards and a one-line reason. Cheer adds nothing to the balance, so cheering never becomes a reward loop. | Receipts can mention a gossip partner ("split the soup money with Sol"). |
| **StarFeed** | `life.relationships`, diary, mood, `decorLine`, element | An in-world feed of island posts and "clippings" (tides, markets, songs, maps, stars). Each day the companion **scrolls** 3–5 items, **bookmarks** 0–2, and slowly builds an **interest profile**. A new interest is "discovered" when a topic passes a threshold. Gossip partners can post too. | New interests surface in the text bubble and diary (2.4). |

**Bringing interests into chat and diary.** Phase 2 has no chat. The companion's "voice" to the player is the text bubble `#message`, which `paintLife()` already extends with `life.memoryLine` and `todayGossip(life)`. So in 3A:
- The text gains at most **one** extra sentence on days when a new interest was discovered or a bookmark is fresh, e.g. "I saved a clipping about the old lighthouse songs." It is added in `paintLife()` next to the existing extras, and retrograde scrambling is applied consistently (**D3: yes, the sentence is scrambled during Mercury retrograde like the rest of the text**).
- One diary day in a while gets a feed note, rendered like the existing `goalNote` / `gossip` lines inside `.diary-entry`. This changes `DiaryEntry` or adds a parallel list; the proposal is a parallel list from the phone module so `island.ts` stays untouched.
- When a real chat phase arrives, `VoiceBrief` gets an optional `interests: string[]` and `recentBookmarks`.

### 2.4 Tick-engine hooks

Proposed **new** module `src/phone/phoneLife.ts`:
```ts
export type PhoneLife = {
  notes: PhoneNote[];
  calendar: CalendarItem[];
  photos: PhotoCard[];
  wallet: { balance: number; receipts: Receipt[] };
  feed: { items: FeedItem[]; bookmarks: FeedItem[]; interests: Interest[] };
  notifications: PhoneNotification[];
};

export function phoneLife(
  companion: Companion,
  roster: readonly Companion[],
  life: IslandLife,          // from islandLife(); reuse progress, memory, relationships
  now: Date,
): PhoneLife;
```
- It takes the already-computed `IslandLife` rather than replaying the island again, and walks the same local dates (`hatchedAt` → today in `companion.place.tz`) with the same `REPLAY_CAP`.
- Seeds follow the existing pattern: `` `${companion.id}|${date}|notes` ``, `` `…|feed` ``, `` `…|wallet` `` and so on, through `pickIndex`.
- Calendar forward-scan cost: 30 days × 6 bodies of `tropicalLongitude`. That is small next to the existing replay, but it gets its own performance test (2.8).
- `lifeFor()` in `app.ts` caches `IslandLife` per companion for the session. The phone caches `PhoneLife` the same way, keyed by companion id and local date.

### 2.5 Data schema and persistence

**Keep `starborn.companions.v2` unchanged.** `Companion` gains no fields, so older builds that read v2 keep working and rollback is safe. Phone state lives in **one new key**:

```ts
// src/phone/phoneStore.ts (new)
export const PHONE_KEY = "starborn.phone.v1";

export type PhoneSave = {
  version: 1;
  /** ISO instant the phone was last opened, per companion id. Drives the "new since you last looked" count (never shown as missed items). */
  openedAt: Record<string, string>;
  /** StarFeed bookmarks the PLAYER pinned or hid, per companion id (optional MVP+). */
  hiddenFeedIds: Record<string, string[]>;
  /** Call summaries from Phase 3C, per companion id. */
  calls: Record<string, CallSummary[]>;
};
```

Generated item shapes (in memory only):
```ts
export type PhoneNote = { id: string; date: string; text: string; state: "open" | "half" | "done"; link: "diary" | "goal" | null };
export type CalendarItem = { id: string; date: string; kind: "transit" | "retrograde" | "milestone" | "goal-done" | "planned"; title: string; approx: boolean; withName?: string };
export type PhotoCard = { id: string; date: string; scene: "horizon" | "still-life" | "pair" | "night-sky"; moonSign: string; caption: string };
export type Receipt = { id: string; date: string; item: string; shards: number; reason: string };   // shards < 0 = purchase
export type FeedItem = { id: string; date: string; topic: TopicId; author: string; text: string; bookmarked: boolean };
export type Interest = { topic: TopicId; label: string; score: number; discoveredOn: string | null };
export type PhoneNotification = { id: string; date: string; source: "diary" | "gossip" | "goal" | "feed"; text: string };
export type CallSummary = { id: string; startedAt: string; endedAt: string; summary: string; turns: number };  // 3C
```
`TopicId` is a fixed union of island topics (e.g. `"tides" | "songs" | "maps" | "shells" | "markets" | "stars" | "baking" | "lamps"`), each with a label and copy lines in a **new** `src/phone/phoneCopy.ts`.

**Rules**
- Load and save go through the `KeyValueStore` interface from `src/storage.ts`, so tests can use the in-memory store pattern from `tests/storage.test.ts`. A broken or missing `PHONE_KEY` gives an empty default and never throws, matching `loadRoster`.
- When a companion is let go (`#confirmYes` handler in `app.ts`), their entries in `openedAt`, `hiddenFeedIds` and `calls` are deleted.
- Size: `openedAt` is tiny. `calls` is capped at the last 20 per companion.
- **Cloudflare KV / D1:** not needed and not proposed. There are no accounts, and the site is static. If accounts arrive later, `src/storage.ts` is already the documented seam for swapping the save path, and `phoneStore.ts` should follow the same pattern.
- Storage failures (private mode, quota) reuse the existing `announce()` message path.

### 2.6 UI styling (matching `DESIGN.md`)

- The phone frame is a `.card`-like surface: `var(--panel)`, 1px `var(--line)`, and a **28px** radius. `DESIGN.md` defines radii up to 16px for cards; the phone frame uses a **28px corner radius** (**D2: A, approved**). This is a new radius used only by the phone frame; cards elsewhere keep 16px. Add the radius to `DESIGN.md` when 3A ships.
- Screen backgrounds use `var(--field)`. App titles use the `section-title` style (Cinzel 20px/700). The lock clock uses Cinzel at the `mood` size, in gold.
- Icons are gold SVG line-work, in the same spirit as the wheel.
- Buttons are at least 44px. The focus ring is 2px `var(--ember)`, offset 2px.
- Both themes, phones first. No shadows, no hover styles. Unlock and app transitions are instant, or a short fade that reduced-motion removes.

### 2.7 Privacy

- Everything stays in this browser, as the footer says: "Kept in this browser only."
- The phone shows only the companion's own generated life and gossip with other companions **on this device**. It never reads the player's contacts, location or microphone (the microphone only comes in with 3C, and only after a tap).
- No analytics and no network requests in 3A.

### 2.8 Phase 3A test plan

Unit tests (Vitest, node), in a **new** `tests/phone.test.ts`:
1. `phoneLife` is deterministic: the same companion, roster and date give identical JSON.
2. Local-day boundary: Perth 23:30 vs 00:30 changes the phone day, mirroring the island test.
3. Replay is capped at `REPLAY_CAP`, and generating 120 days × 3 companions stays under a set budget (proposed 500 ms, same as the island test).
4. Wallet balance is never negative, and receipts sum to the balance.
5. Interests only grow or stay flat; `discoveredOn` is set once.
6. All new copy tables pass the `BANNED` regex. Export an `allPhoneLines()` helper for this.
7. `phoneStore` round-trips, returns defaults for broken JSON, and removes a let-go companion's data.
8. Existing 38 tests still pass unchanged, and `starborn.companions.v2` is byte-identical after opening the phone.

Manual and browser checks:
- Phone, 360px and 390px wide, and desktop at 1280px, in dark and light.
- Keyboard only: open, unlock, enter each app, Home, Esc, and focus returns to `#phoneBtn`.
- Screen reader: the dialog is labelled, and notifications are a list.
- Reduced motion.
- Dev clock (`?dev=1`) moves the phone forward several days.
- Production build: bundle size change recorded in the PR. Target: 3A adds no more than 25 kB gzip to the main JS.

---

## 3. Feature #2: 3D Virtual Home, Avatar & Globe (Phase 3B)

### 3.1 Where it lives

- A **new** view inside the companion page: a "Home" panel placed above or beside the `.who` card, with a toggle between **Room** and **Globe**. On phones it is a card about 4:5 in shape; from 900px it can take one grid column of `.layout`.
- The existing 2D page stays the default. The 3D panel loads **only when it scrolls into view or the player taps "Show their home"**, through dynamic `import()`.

### 3.2 3D room and avatar

- **Renderer:** Three.js (npm `three`, current 0.187.x), WebGLRenderer with `antialias` on desktop only, `powerPreference: "low-power"`, and pixel ratio capped at 2.
- **Procedural, not downloaded:** the MVP builds the room and avatar from Three.js primitives (boxes, cylinders, spheres, low-segment capsules) with flat colours taken from the CSS variables. That means **0 kB of glTF assets**. Optional glTF props later must fit the budget in 3.5.
- **Room theme:** from `decorLine(natal.planets.Venus.lon)` in `src/copy.ts`, which gives 12 home styles, e.g. "Velvet, a bread oven, and more plants than floor". Each of the 12 signs maps to a small prop kit (oven, plants, books, candles, maps, lamp, tide glass and so on) placed by fixed slots.
- **Avatar:** a stylised low-poly figure. Its palette comes from the Sun element colour, with an accent from the Moon element. It is not meant to be a likeness.
- **Behaviour from state:**

| Input (existing) | Avatar result |
| --- | --- |
| `dayBand(hour)` from `src/status.ts` via `statusLine` | night: asleep or lying down (air stays up late, as the status line says); morning, afternoon, evening: standing or doing the band's activity |
| `Daily.moodNote` (`Reset`, `Easy in their skin`, `A little prickly`, `Wanting the room`) and `Daily.mood` | posture and idle speed: relaxed, bouncy, arms folded, turned to the window |
| `life.goal.step` | a goal prop grows through the 4 milestones (e.g. the garden gains plants) |
| Gossip today (`todayGossip`) | a second small figure or a letter on the table |

- **Render loop:** runs only while visible (`IntersectionObserver`) and the tab is shown. Target 30 fps on phones. With reduced motion, render a single still frame and re-render only when state changes.
- **WebGL context loss:** listen for `webglcontextlost` and swap to the 2D fallback.

### 3.3 "Sky & Room" hub

Under the room, a row of four buttons in `button-outline` style. **D4: B.** The buttons use the app's own existing card names, not generic profile-page labels:

| Button | Opens | Backed by (existing) |
| --- | --- | --- |
| **The goal** | Scrolls to and highlights `#goalCard` | `life.goal`, `#milestones` |
| **From the chart** | Scrolls to `.traits-card` ("From the chart") | `core`, `moods`, `vibe`, `texting`, `decor`, `goal` in `SkyFacts` |
| **Natal chart** | Scrolls to `.wheel-card` (natal chart) and the big three | `wheelSvg`, `describeChart` |
| **Their phone** | Opens the 3A phone dialog | `mountPhone` |

The hub's own heading is **"Sky & Room"** (the sky they were born under and the room they live in). This replaces an earlier working title taken from another product's marketing wording. Kimi asked that no wording from that source remain, so use only the Starborn names in this section.

### 3.4 3D globe: "StarMap / Shared Sky"

- A low-poly globe: an icosahedron or a sphere with 32×16 segments, flat-shaded in `--panel` / `--seal` tones with gold graticule lines. It can be dragged to rotate, with pinch or wheel zoom within limits.
- **Pins:** one per companion in this browser's roster, placed at its birth `place.lat` / `place.lon`. Tapping a pin shows a small card with the name, sigil, status line and relationship tags from `synastryTags`, plus a "Visit" button that selects that companion in the roster.
- **Gossip connections:** gold arcs between pairs that have relationship tags. Arc style can hint at the tag family, but only with existing colours.
- **Honest scope:** Phase 2 has no other players and no shared world. The globe shows this device's companions at their birth places. "Where they live" on the island is fictional, so pins use birth places. Label it that way, for example "Where they were born" (**D5: yes, pins are labelled as birth places**). The globe's heading is **"Shared Sky"**: one sky over every companion on this device, not a shared online world.
- A list view of the same pins sits next to the canvas for keyboard and screen-reader users.

### 3.5 Asset and performance budget

| Item | Budget |
| --- | --- |
| Three.js chunk (lazy) | about 150–170 kB gzip estimated; measure in the PR and record the real number |
| Room, avatar and globe geometry | procedural, under 25k triangles total in view |
| Downloaded models or textures (MVP) | 0 kB. If glTF is added later: under 2 MB total, Draco or Meshopt compressed, KTX2 textures |
| Main bundle impact before 3D loads | under 3 kB gzip (loader plus fallback only) |
| Frame rate | 30 fps on a mid-range phone; stop rendering when hidden |
| Fallback | If WebGL is unavailable, `three` fails to load, or the context is lost, show a 2D SVG room using the same decor kit and the `sigilSvg` portrait, plus the pin list instead of the globe |

### 3.6 Phase 3B test plan

- Unit: decor sign → prop kit mapping covers all 12 signs; lat/lon → globe XYZ is correct for known cities (Perth, Melbourne, Singapore); avatar state mapping covers every `dayBand` × mood note.
- Browser (Playwright-core, as in `scripts/capture.mjs`): 3D chunk is **not** requested on initial load; fallback appears when WebGL is disabled (`--disable-webgl`); no console errors; screenshots in both themes.
- Performance: initial JS transfer unchanged within 3 kB gzip; measure frame time on a throttled mobile profile.
- All existing tests pass.

---

## 4. Feature #4: Live Voice Call (Phase 3C)

### 4.1 Call UI

```
┌───────────────────────────┐
│  Calling Nyx…     00:42   │
│                           │
│     [ 3D avatar or        │
│       2D sigil portrait ] │
│      ● speaking           │  ← state: connecting / listening / thinking / speaking
│                           │
│  "I saved a clipping…"    │  ← live caption of the current turn
│                           │
│  [ Transcript ▴ ]         │
│                           │
│   ( Mute )   ( End )      │
└───────────────────────────┘
```
- It is a full-screen `<dialog>`, opened from a **"Call"** button next to `#phoneBtn` or from the phone.
- The avatar comes from 3B if it is loaded and WebGL works; otherwise the `sigilSvg` portrait with a simple speaking pulse (disabled under reduced motion).
- The transcript drawer lists both sides as text, like the `.bubble` style for the companion.
- States are announced through the existing `#status` live region.
- The microphone starts only after the player taps Call. A clear permission notice, shown **before** the browser's own mic prompt, explains why the mic is needed. **Locked wording requirement (D7):** the notice must say that some browsers (for example Chrome) send speech audio to a cloud service to turn it into text. Suggested copy: "Your microphone listens only while the call is on. Some browsers, such as Chrome, send what you say to a cloud service to turn it into text. If you'd rather not, choose Type instead." It offers **Allow microphone** and **Type instead** with equal weight. Starborn itself does not record or store audio; only text transcripts are kept, and only on this device. The notice text goes through the `BANNED` regex test and has a unit test asserting that it mentions the cloud service.

### 4.2 There is no conversation engine yet

Phase 2 explicitly leaves out "chat with a language model" (README, Phase 2). `VoiceBrief` is the prepared seam. A voice call needs something that answers, so 3C has to pick a reply engine as well as a voice stack.

**Reply engine choices**
- **R1. Scripted reply engine (no LLM, no server, free).** Turns `VoiceBrief` plus phone interests, diary and gossip into replies using intent matching on the transcript (greetings, "how are you", "what are you doing", "your goal", "who have you seen", goodbye) and seeded line tables. It is predictable and private, but limited.
- **R2. LLM through a Worker proxy.** Better conversation. It needs a Cloudflare Worker holding the provider key, a chosen model, a cost budget and a privacy note, because transcripts leave the device.

### 4.3 Voice architecture options

| | **Option A: zero-cost browser MVP** | **Option B: studio-grade voice** |
| --- | --- | --- |
| Speech to text | Web Speech API `SpeechRecognition` / `webkitSpeechRecognition` | Streaming STT inside the realtime service, or browser STT |
| Reply | R1 scripted, or R2 via a Worker | R2 LLM (the realtime model, or a separate LLM) |
| Text to speech | `speechSynthesis` with the device voices | ElevenLabs TTS, or OpenAI Realtime voice |
| Server | None with R1 | A thin Cloudflare Worker that mints short-lived tokens or proxies audio. **API keys stay server-side**, never in the static bundle |
| Cost | Free | Per-minute or per-character provider pricing; check current prices before choosing |
| Latency | Low to medium; depends on the browser | Low; realtime streaming |
| Browser support | `speechSynthesis` is widely supported. Speech recognition is **not** in every browser (notably patchy on Firefox and some mobile browsers), and in Chrome it may send audio to a cloud service | Works wherever WebRTC or WebSocket and microphone access work |
| Privacy | Device-dependent; some browsers process speech in the cloud | Audio and text go to the provider |
| Setup | Add a typed fallback: if recognition is missing, the player types and the companion speaks | Create the Worker, add secrets with `wrangler secret`, set allowed origins and rate limits |

**Fallback for every option:** a typed call mode, where the player types and the companion answers in text and, if available, speech. This keeps the feature usable everywhere.

**Decision (D7, locked): Option A + R1 + typed fallback.** 3C is built with free browser speech (`SpeechRecognition` / `speechSynthesis`), the scripted R1 reply engine built on `VoiceBrief`, and the typed call mode as a fallback that is always available. It is fully static and free. Option B and R2 are **not** part of 3C; they stay a later option and would need a new decision, a Worker and provider costs.

**Mic permission notice (required):** before the first microphone request, 3C must tell the player that some browsers (for example Chrome) send speech audio to a cloud service for transcription, and offer "Type instead" (see 4.1). Where `SpeechRecognition` is missing, 3C goes straight to typed mode with no mic prompt.

### 4.4 Memory integration

- After hang-up, the transcript is summarised **on the device**. With R1, the summary is a template: topics matched, questions asked, and interests mentioned. With R2, the summary comes from the model or from simple extraction.
- The summary is saved as a `CallSummary` in `starborn.phone.v1` → `calls[companionId]` (2.5), capped at 20.
- It appears as a diary line on the call's local date, e.g. "We talked on the phone about the lighthouse songs.", rendered like the existing extra diary lines, and it can feed `memoryLine`.
- `VoiceBrief` gains optional `recentCalls: { date: string; summary: string }[]` for future chat.
- Proposed module: **new** `src/call/callSummary.ts` (pure functions, unit-testable).

### 4.5 Phase 3C test plan

- Unit: the mic notice text contains the cloud-service disclosure; intent matching → reply selection is deterministic per companion and date; summaries never contain `BANNED` wording; the call cap works; transcripts are trimmed.
- Browser: typed fallback works with no microphone; the mic notice mentions that some browsers (for example Chrome) send speech to a cloud service, and appears before the browser prompt; permission denied shows a kind message and typed mode; mute and end work; focus returns to the Call button.
- Option B only: the Worker rejects other origins, rate-limits, never returns the key, and the static bundle contains no secret (grep the build output, as `tests/dev-bundle.test.ts` does for the dev clock).

---

## 5. Appendix: Feature #3, Mixed Human + AI Group Chats (open questions for later)

Not in Phase 3 scope. Kimi asked for more information; here is what it would take.

**What it needs**
1. **Identity and invites:** a way for a second real person to join a room, either accounts or private invite links with guest names. Today there are no accounts, and companions exist only in one browser.
2. **Real-time sync:** a room server. Cloudflare **Durable Objects** with WebSocket hibernation is the natural fit on Cloudflare, with one object per room holding message history and broadcasting to members.
3. **AI turns in a shared room:** rules for when a companion speaks (when addressed, or after a pause), rate limits, and a reply engine (R2 LLM for real conversation).
4. **Privacy boundaries:** which companion memories, diary lines, phone notes and call summaries are private to the owner and which are shared in the room. Default: share nothing personal unless the owner turns it on.
5. **Moderation and safety:** reporting, blocking, link expiry, and handling abuse in rooms with real people.

**Decisions needed before scoping**
- **Q1.** Accounts, or invite links with guest names and no sign-up?
- **Q2.** Who pays for and runs the server and model: Cloudflare Workers paid plan plus an LLM provider?
- **Q3.** Default privacy: are companion diary, phone and call memories private unless shared?
- **Q4.** Room size and who can add AI companions: owner only, or anyone?

---

## 6. Decisions (locked by Kimi, with Claude's review, 12 Dec 2026)

| # | Decision | Locked answer | Where it applies |
| --- | --- | --- | --- |
| **D1** | Build order | **Yes.** 3A Phone → 3B 3D → 3C Voice, each merged and shipped separately. | 1.4 |
| **D2** | Phone look | **A.** 28px phone corners (new radius, phone frame only). | 2.6 |
| **D3** | Interests in the text | **Yes, scrambled.** A fresh StarFeed interest adds one sentence to the daily text, and it is scrambled during Mercury retrograde like the rest of the text. | 2.3, 2.4 |
| **D4** | Hub labels | **B.** The app's own names: **The goal / From the chart / Natal chart / Their phone**. Kimi also asked to replace the two working titles for the hub and the globe because that wording belongs to iLands. They are now **"Sky & Room"** (hub) and **"Shared Sky"** (globe). | 3.3, 3.4 |
| **D5** | Globe pins | **Yes**, at birth places, labelled as birth places. | 3.4 |
| **D6** | Live site | **Yes, but AFTER the Phase 2 review fixes.** The four fixes go in their own PR, then Phase 2 is deployed (only after Kimi merges that PR), then 3A starts on a new branch from `main`. | 1.2 |
| **D7** | Voice stack for 3C | **A + R1 + typed fallback.** The mic permission text must mention that some browsers (for example Chrome) send speech to a cloud service. | 4.1, 4.3, 4.5 |

**Also locked:** the lock screen's "new" count is framed as **"since you last looked"**, never as missed items (2.2).

### Phase 2 review fixes required before deploying Phase 2 or starting 3A

These were missing from `main` at `8449348` and ship as their own PR:

1. **Diary repetition:** no template reused within any 7-day window (tested over 30 replayed days); 6 or more templates per family.
2. **Gossip in the diary owner's voice** ("Nyx and I…"), never "Name: quote".
3. **Goal handover:** after a goal completes, the "From the chart" Goal row, daily text, `VoiceBrief` and memory all use the new goal; the new goal starts at milestone 1 with nothing ticked; with a test.
4. **Sentence-case** the goal title on the goal card.

### Notes for the coding agent (after review)
- Do the Phase 2 review fixes first, as their own PR. Don't start 3A until Kimi has merged it and Phase 2 is deployed.
- Branch each sub-phase from `main` and open a PR. Don't merge; Kimi merges.
- Don't change `starborn.companions.v2` or the `Companion` shape in 3A or 3B.
- Keep new copy inside the Phase 2 tone: kind, no guilt, no streaks.
- Record bundle sizes before and after in each PR description.
