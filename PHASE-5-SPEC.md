# Starborn Companion: Phase 5 Spec (Visits, Decor, Chat)

| | |
| --- | --- |
| **Status** | **Decisions locked.** Kimi locked V1 to V4 and S1 to S4 on 13 Dec 2026, all as recommended. **No open decisions remain for 5A or 5B.** This PR changes only this document and no app code. It opens as a **draft PR**. Only Kimi merges. |
| **Baseline** | `main` at `59b15cc` ("Merge pull request #28", full-body sprites and bespoke rooms). Phases 1 to 4C are merged. |
| **Locked by Kimi (13 Dec 2026)** | (1) Phase 5 has three parts in this order: **5A Visits**, then **5B Decor**, then **5C Chat**. (2) Decor starts as an **all-free catalogue you pick from and place**, with **milestone unlocks added later**. (3) Who pays for chat replies is **decided in the 5C spec**, not here. |
| **Design reference** | `DESIGN.md`, `PHASE-3-SPEC.md`, `PHASE-4-SPEC.md` (privacy contract, sections 1.2 to 1.4) and `PHASE-4C-SPEC.md`. |
| **Order of work** | (1) Claude writes this spec, (2) Kimi locked the decisions in section 5 (13 Dec 2026), (3) 5A build as a draft PR, (4) review, Kimi merges and approves the deploy, (5) a short 5B build spec is checked against this one, then 5B, (6) a full 5C spec, then 5C. Every PR opens as a draft. |

Every existing file, function and key named below was checked against `main`. Anything marked **(new)** is proposed and does not exist yet.

---

## 1. Purpose

Phases 1 to 4 built a companion who lives on its own, a room for it, and a private circle of friends whose companions appear on the Shared Sky globe. Phase 5 lets a player **do more with what is already there**:

- **5A Visits:** step into a friend's companion's room from the Shared Sky.
- **5B Decor:** choose and place extra things in your own companion's room.
- **5C Chat:** talk with your companion, using the `VoiceBrief` seam from `src/brief.ts`.

The parts are ordered by risk. 5A reuses data that friends' devices already receive, so it needs **no server change and sends nothing new**. 5B is local first. 5C is the first part with running costs and model safety work, so it comes last and gets its own full spec.

### 1.1 Principles carried into Phase 5

All of `PHASE-4-SPEC.md` section 1.4 still applies. In particular:

1. **No guilt.** No streaks, no nudges, no counts of absence. All new copy passes the `BANNED` and `PHONE_BANNED` regexes in `tests/room.test.ts` and `tests/phone.test.ts`.
2. **Nothing behind a lock, a currency or a streak** (README, "Is it fun before anything unlocks?"). 5B's later milestone unlocks only **add** items. They never take an item away, never cost anything and never time out.
3. **Local first.** With the network or server down, the app works exactly as it does today. A visit opens from the friend cards already cached on the device.
4. **The privacy contract does not widen in 5A.** No new field leaves the browser. Any later change that sends something new (a decision marked **(upload)** in section 5) needs its own line in the pre-share summary and the Privacy page before it ships.
5. **Design rules from `DESIGN.md`:** existing CSS variables only, no shadows, no new hover states, 44px minimum targets, phones first, light and dark, reduced motion respected.
6. **Existing saves keep loading.** `starborn.companions.v2`, `starborn.phone.v1`, `starborn.call.v1`, `starborn.share.v1` and `starborn.avatar.v1` are not changed. New state goes in new keys.

---

## 2. Phase 5A: Visits

### 2.1 What the player gets

On the Shared Sky globe, tapping a **friend's pin** already shows a small card (name, city, circle; `src/room/roomView.ts`, the `pin.friend` branch). 5A adds one button to that card:

```
Vela
Lisbon, Portugal
In: The Night Owls

[ Visit Vela's room ]
```

The button opens a **visit view**: the friend's companion in its own bespoke Venus room, in the same layered 2D and 3D styles as the player's own room, with:

- the friend's companion, drawn with its Big Three look (Sun body, Moon crest, Rising aura and charm),
- one **visit line** chosen from the synastry between the player's current companion and the friend's companion (section 2.4),
- a **Back to the Shared Sky** button.

There is nothing to collect and no count of visits. Leaving early changes nothing.

### 2.2 Why no new data is needed

Friends' devices already receive each shared card's whole-degree `chartPositions` (`FriendCard` in `src/share/api.ts`). Everything the visit view draws comes from those:

| Visit view part | Comes from | Existing code |
| --- | --- | --- |
| Which room | Venus sign | `pilotRoomFor(venusSign)` in `src/room/pilot.ts`, `propKit(venusLongitude)` in `src/room/roomData.ts` |
| Companion look | Sun, Moon, Rising signs | `src/room/bigThreeAvatar.ts` |
| Visit line | Synastry with the player's companion | `synastryTags` in `src/synastry.ts` |
| Name and city | Card name and city-rounded `birthPlace.label` | already on the friend card |

A small pure adapter **(new)**, for example `friendNatal(card: FriendCard): NatalChart`, turns whole-degree positions into the `NatalChart` shape the room code expects. Positions stay whole degrees; the adapter does not invent fractions, retrograde flags or anything the card does not carry.

### 2.3 What the visit view does not show

The friend's diary, mood, status line, goal progress, phone and call data live only on the friend's device (`PHASE-4-SPEC.md` section 1.3). The visit view **does not pretend to know them**:

- No status line, diary line, mood or goal planter count is shown for the friend's companion.
- The companion uses a calm **visiting pose** **(new)** and is always in the room (no "out on the reef" state), so the visit never shows a made-up story that differs from what the friend sees at home.
- The friend's own shade, charm, head and body picks (`starborn.avatar.v1`) are not shared, so the visit uses the **defaults for their signs** (V2, locked).

### 2.4 The visit line

One line, companion to companion, picked with the existing seeded approach (card id + player's companion id + today's local date), so reopening the same visit on the same day shows the same line.

- It is about the two companions only, never about the people who look after them (`PHASE-4-SPEC.md` 1.4, rule 5).
- Lines go in `src/room/roomCopy.ts` **(new entries)** and follow the "app's own names only" rule.
- With no current companion selected, the line falls back to a neutral welcome that names only the friend's companion.

Example shape (final copy in the build PR): "Vela shows Nyx the window seat. Two water signs, one long quiet afternoon."

### 2.5 Behaviour and fallbacks

- **Offline or server down:** the visit opens from the cards already cached for the Shared Sky. If a card is no longer cached (the friend deleted it or left the circle), the button is not shown.
- **Removed or deleted cards:** a visit open when the next circle refresh drops that card closes back to the Shared Sky with a short, neutral line (no blame, no "they left you").
- **3D and Flat view:** uses the same `chooseMode` rules as the player's room, including the Flat view preference and the no-WebGL fallback.
- **Bundle:** the visit view is loaded with the room code, not in the entry chunk (same style of check as `tests/phase4a-bundle.test.ts`).
- **Accessibility:** the visit view has its own `aria-label` naming the friend's companion and its room; the Back button gets focus when the view closes; Escape closes it.

### 2.6 Storage

Nothing new is saved. A visit is opened from cached data and leaves no record.

### 2.7 Tests (Vitest)

1. `friendNatal()` keeps whole degrees and gives the same Venus room and Big Three look as a local companion with the same positions.
2. A friend pin card shows **Visit {name}'s room** only when that card is in the friend cache.
3. The visit view never renders a status line, diary line, mood or goal planter for the friend.
4. The visit line is the same on two opens the same day, and passes `BANNED` and `PHONE_BANNED`.
5. No network request is made when opening or closing a visit (fake `fetch` stays untouched).
6. The visit view is not in the entry chunk.
7. **Live check before merge (manual):** on a phone, open a friend's pin, visit, go back, in light and dark, in 3D and Flat view, and with reduced motion.

---

## 3. Phase 5B: Decor (outline)

A full build spec for 5B is written after 5A merges. These are the parts already settled.

### 3.1 What the player gets

A **Decor** panel **(new)** on the companion's room lets the player choose extra items and place them in a small set of fixed spots in the room. Every item is free from the start (locked by Kimi). Items can be swapped or removed at any time, and removing everything returns the room to exactly how it looks today.

### 3.2 Rules

- **Decor remains free and non-transactional:** no currency, shop counter, prices, or timers in the Decor panel. Jojo's Bazaar is a separately scoped island feature and does not sell room decor.
- **Milestone unlocks come later** and only **add** items: finishing a goal milestone (`src/goals.ts`) can make a new item appear in the catalogue with a small, optional note. Nothing is removed, nothing expires, and a missed day never matters.
- Placed decor is saved per companion in a new key, `starborn.decor.v1` **(new)**. It never leaves the browser (S2, locked: decor stays local at first).
- Items must sit well in the **bespoke painted Venus rooms** from #28 (`public/art/rooms/<sign>/room-back.webp` and `front-props.webp`), so each room needs named decor spots alongside its existing anchors in `src/room/art/rooms.json`.

### 3.3 What 5B needs before it can be built

- New item art in the same painted style as the rooms (S3, locked: painted to match the rooms).
- Decor spots for all 12 rooms in `rooms.json`.
- A short 5B build spec covering the catalogue, the save shape and the tests.

---

## 4. Phase 5C: Chat (outline)

5C gets its **own full spec** before any code, because it is the first part that sends companion data to a language model and the first with running costs. This section lists what that spec must settle; it locks nothing.

- **Opt-in per companion**, like sharing in Phase 4, with a plain summary of exactly what is sent (the `VoiceBrief` from `src/brief.ts` holds the chart, traits, mood, status, the last three diary lines, relationships and milestone progress).
- **Who pays and how much** (locked by Kimi to be decided there): for example Kimi-paid through the server with a per-player daily cap, or players bringing their own key.
- **Where the key lives:** never in the browser bundle. A server route **(new)** next to `server/api.ts` would hold it, with the same rate limiting and Origin checks as Phase 4A.
- **Safety:** the companion is a character and says so; no romantic or dependency framing; guilt-free copy rules still apply to model replies; a filter on replies; what happens with self-harm or crisis messages; age considerations.
- **Storage:** whether chat history stays on the device only (recommended starting point), and confirming the server keeps no transcripts.
- **Fallback:** with chat off, out of budget or offline, the companion keeps today's scripted text.

---

## 5. Decisions for Kimi

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| **V1** | What does the friend's companion do during a visit? | (a) A calm visiting pose, always home, no status or diary. (b) Run the island story from the card id. | **Locked: (a)** (13 Dec 2026). **(a).** The real story lives on the friend's device, so (b) would show a different day from the one the friend sees, which is confusing and a little untrue. |
| **V2** | How does the friend's companion look? | (a) Defaults for its signs, no new data. (b) **(upload)** Add the owner's shade, charm, head and body picks to the shared card. | **Locked: (a)** (13 Dec 2026). **(a) for 5A.** (b) changes the privacy summary and the server schema, so it can be its own small follow-up if wanted. |
| **V3** | Does the player's own companion appear in the visit? | (a) Friend's companion alone. (b) Both companions in the room. | **Locked: (a)** (13 Dec 2026). **(a) for 5A.** The bespoke rooms have one companion anchor; a second spot is art work best done with 5B decor spots. |
| **V4** | Where is the Visit button? | (a) Only on a friend's pin card in the Shared Sky. (b) Also in the Friends panel list. | **Locked: (a)** (13 Dec 2026). **(a).** One entry point keeps 5A small; (b) can follow. |
| **S1** | How is decor placed? | (a) Fixed named spots per room. (b) Free drag anywhere. | **Locked: (a)** (13 Dec 2026). **(a).** Works with tap and keyboard, keeps the painted rooms tidy, and is far simpler to test. |
| **S2** | Do visitors see your decor? | (a) No, decor is local only. (b) **(upload)** Share the list of placed item ids (no free text) on the card. | **Locked: (a)** (13 Dec 2026). **(a) at first.** (b) is a natural pairing with 5A later and only sends ids from a fixed list. |
| **S3** | Where does the decor art come from? | (a) Painted to match the #28 rooms. (b) Simple line-work in the `DESIGN.md` illustration style. | **Locked: (a)** (13 Dec 2026). **(a)** if art can be made in the room style; (b) is a fallback that needs no new painter. |
| **S4** | What is it called in the app? | (a) "Decor". (b) "Shop". | **Locked: (a)** (13 Dec 2026). **(a).** "Shop" suggests buying, which this is not. |

---

## 6. Order of work

1. Draft PR with this spec. Claude wrote it on 13 Dec 2026 from Kimi's locked choices.
2. Done: Kimi locked V1 to V4 and S1 to S4, all (a), on 13 Dec 2026. Kimi merges this spec.
3. Phase 5A build as a draft PR: adapter, visit view, visit lines, tests.
4. Review; Kimi merges and approves the deploy.
5. 5B build spec, then 5B as a draft PR.
6. 5C full spec, then 5C.
