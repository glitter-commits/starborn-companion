# Starborn Companion: Phase 4 Spec (Shared Database & Friends), revised after review

| | |
| --- | --- |
| **Status** | **Reviewed by Claude: approved with additions.** This revision applies Claude's five additions and locks decisions **P1 to P6** (12 Dec 2026). **No open decisions remain.** This PR changes only this document and no app code. It is opened as a **draft PR**, so it cannot be merged by habit before review. Only Kimi merges. (The first version of this spec was Draft PR #11, which was merged into `main` on 12 Dec 2026 at 6:55 AM AWST; this follow-up draft PR revises it.) |
| **Baseline** | `main` at `5374fc9` ("Merge pull request #11"), which includes the first Phase 4 spec. Phase 3 is complete and live. **152/152 tests** pass on this baseline. |
| **Design reference** | `DESIGN.md` and `PHASE-3-SPEC.md`, plus Kimi and Claude's Phase 4 guardrails saved on 12 Dec 2026. |
| **Review focus (Claude)** | (1) opt-in sharing, per companion; (2) places rounded to the city; (3) only basic chart cards on the server, with diaries and phone notes kept local; (4) invite codes, a real delete button, and block and remove. Review additions: friends see signs and birth city only; name moderation; orphaned circles; rate-limit and Origin checks in 4A; a plain Privacy page before 4B; and P6 chart-position conditions. |
| **Order of work** | (1) Claude reviewed the first version (approved with additions), (2) Kimi locked P1 to P6 on 12 Dec 2026, (3) Claude reviews this revision, (4) Kimi merges this revision, (5) optional tiny housekeeping PR (includes the P5 rename to **Starborn**), (6) Phase 4A, (7) the plain-English **Privacy** page, then Phase 4B. Every PR opens as a draft and is deployed only after Kimi merges it. |

Every existing file, function and key named below was checked against `main`. Anything marked **(new)** is proposed and does not exist yet.

---

## 1. Purpose and the core privacy contract

### 1.1 Why Phase 4 is different

Phases 1 to 3 are fully static. Every companion, diary, phone app and call summary lives only in the player's own browser (`localStorage`). **Phase 4 is the first time any companion data leaves the browser.** Because of that, sharing is **off by default** and is turned on **one companion at a time**, by the player, after they have seen exactly what will be sent.

The goal is small and friendly: a private circle of friends whose companions can appear together on the **Shared Sky** globe and gossip about each other. It is not a social network.

### 1.2 What leaves the browser (only the basic chart card)

Only these fields are ever uploaded, and only for a companion whose sharing toggle is on. **What friends in a circle see is the companion's name, its signs and its birth city only, never the birth date or the birth time** (section 1.2a).

| Field | Notes |
| --- | --- |
| Companion display name | The name typed at hatch: trimmed, single-line plain text, 1 to 32 characters, checked by the name word filter (section 5.5). Other people in the circle see it. |
| Computed chart positions (P6, locked) | Worked out on the owner's device: the longitudes of the Sun, Moon, Mercury, Venus, Mars, Jupiter and Saturn, plus the Ascendant (Rising) and Midheaven, each **rounded to whole degrees** (integers `0..359`) before upload. **The birth date, birth time, `born_utc`, birth UTC offset and birth time zone are never uploaded or stored on the server.** |
| Chart version | An integer `chart_version`, starting at `1`, so shared cards can be refreshed when later placements are added (section 1.2b). |
| City-rounded birth place | A **city label** ("Melbourne, Australia") and **city-rounded coordinates** (section 3). Never exact street, GPS or raw typed latitude/longitude. |
| Hatch date | The date part of `hatchedAt` only (YYYY-MM-DD). This is the day the companion was created in the app, not a birthday. |
| Circle membership | Which circle(s) the card belongs to, held in `circle_members`. |
| Owner token hash | The SHA-256 hash of a random edit/delete token held only on the owner's device (section 4.3). It is opaque: it identifies nobody. |
| Server timestamps | `created_at`, `updated_at` and `last_activity_at`, set by the server. |

### 1.2a Your birth date and time are never sent

A circle read (`GET /api/v1/circles/:id/cards`) returns, for each member card, only:

- the **companion display name**,
- the **signs** (and the whole-degree chart positions friends' devices need for synastry and gossip),
- the **birth city** label (city-rounded, section 3),
- the hatch date (YYYY-MM-DD), the `chart_version`, and the card id needed for block and remove.

It **never** returns a birth date, a birth time, coordinates more precise than the city rounding, or any token hash. The server holds no birth date or time at all (P6).

So your birth date and time are never sent to the server or to friends. The honest wording used with players, in both the pre-share summary and the Privacy page, is:

> Your birth date and time stay on this device. Friends' devices get your companion's chart (rounded planet positions), which an astrologer could use to estimate roughly when it was born.

### 1.2b Later placements and chart versions

- `chart_version` starts at `1` and is raised when the set of shared placements changes (for example when outer planets, Uranus, Neptune and Pluto, or the Lunar Nodes are added).
- When future astrology placements ship, a user's browser refreshes their shared chart positions (and `chart_version`) the next time they open the app, with `PUT /api/v1/cards/:id`. This only happens for companions whose sharing toggle is on.
- New placements follow the same rules: whole-degree rounding, computed on the owner's device, and never a birth date or time.

### 1.3 What never leaves the browser

- **The birth date and birth time** (`born`, `born_utc`, the birth UTC offset and the birth time zone). The chart is computed locally and only whole-degree positions are sent.
- Diaries, moods, goals, progress and memory notes (computed by `src/island.ts`).
- Phone Notes, Calendar, Photos, Wallet and StarFeed (`starborn.phone.v1`).
- Call summaries (`starborn.call.v1`), transcripts and audio.
- The exact hatch coordinates and the exact typed place label saved in `starborn.companions.v2` (today a typed coordinate is saved as typed, for example `31.95° S, 115.86° E`, and stays in the owner's browser).
- Anything the player types into a call or anywhere else.
- Cheer dates, `lastSeen`, and the local companion `id`.
- Personal identity: no emails, no names of people, no accounts, no passwords.
- The app never writes IP addresses, user agents or request logs to D1. Cloudflare's own platform may process connection data to serve and protect the site, as it does for any website; the app does not store or join it to cards.

### 1.4 Principles carried into Phase 4

1. **Default off.** A player who never opens the sharing screen never sends anything, and the app makes no network request to `/api/` until sharing is turned on.
2. **No guilt.** No streak counts, no nudges to share, no pressure about friends. All new copy passes the `BANNED` and `PHONE_BANNED` regexes in `tests/room.test.ts` and `tests/phone.test.ts`.
3. **No public anything.** No public circles, no search, no leaderboards, no directory.
4. **No user-to-user messages or chat.** Friends interact only through **companion-only gossip** generated locally (section 5.4). The only free text other people in a circle can see is the **companion name** and the **circle name**, which are length-limited and word-filtered (section 5.5).
5. **Companion-only gossip.** Companions talk about each other, never about the people who look after them.
6. **Local first.** If the network or server is down, the app keeps working exactly as it does today.
7. **Design rules from `DESIGN.md`:** existing CSS variables only, no shadows, no new hover states, 44px minimum targets, phones first, reduced motion respected.
8. **Existing saves keep loading.** `starborn.companions.v2`, `starborn.phone.v1` and `starborn.call.v1` are not changed. Sharing state goes in a new key, `starborn.share.v1` **(new)**.

---

## 2. Per-companion opt-in sharing

### 2.1 The toggle

- Each companion gets its own **Share with friends** toggle, **off by default**, on a new **Friends** panel **(new)** reached from the companion page.
- Turning the toggle on does **not** upload anything yet. It opens the pre-share summary (2.2).
- Turning one companion on never turns another on.

### 2.2 Pre-share summary (before the first upload)

A native `<dialog>` (same pattern as the phone overlay and the 3C mic notice) shows the **exact card** that will be sent, built by the same function that builds the upload, so the preview cannot differ from the upload:

```
Share Nyx with friends?

This will be saved on the Starborn server so friends in your circle can see it:
  Name:         Nyx
  Chart:        Sun Pisces 23° · Moon Cancer 8° · Rising Libra 14° · …
                (planet positions rounded to whole degrees)
  Birth place:  Perth, Australia (rounded to the city)
  Hatched:      12 December 2026

Your birth date and time stay on this device. Friends' devices get your companion's chart (rounded planet positions), which an astrologer could use to estimate roughly when it was born.

Stays on this device only:
  Birth date and birth time, diary, goals, phone Notes, Calendar,
  Photos, Wallet, StarFeed, call summaries, and the exact birth place
  you entered.

You can delete this shared card at any time.
Friends can only see it if they have your circle's invite code.

  [ Not now ]        [ Share Nyx ]
```

- Both buttons use the same `button-outline` style, so "Share" is not pushed.
- "Not now" leaves the toggle off and sends nothing.
- The preview shows exactly what is uploaded: name, whole-degree chart positions, birth city and hatch date. It never shows a birth date or time as something being sent.
- The privacy sentence is used **exactly** as written: "Your birth date and time stay on this device. Friends' devices get your companion's chart (rounded planet positions), which an astrologer could use to estimate roughly when it was born." The app never claims a birthday cannot be worked out.
- Before the buttons, a short plain privacy note states: only the basic card is shared, friends see signs and birth city only, places are rounded to the city, diaries and phone notes stay local, and there is a real delete button.

### 2.3 Turning sharing off

- Turning the toggle off asks: **Keep the shared card, or delete it from the server?** The default highlighted choice is **Delete from the server**.
- **Delete from the server** sends `DELETE /api/v1/cards/:id` (a real hard delete, section 5.1) and clears that companion's entry in `starborn.share.v1`.
- If the device is offline, the delete is queued in `starborn.share.v1` as `pendingDelete` and retried on the next load. The toggle stays off and the card is hidden locally straight away.
- **Keep** leaves the card on the server but stops updates; the delete button stays available.

### 2.4 Local share state: `starborn.share.v1` **(new)**

```ts
type ShareSave = {
  version: 1;
  cards: Record<string, {            // keyed by local companion id (never uploaded)
    cardId: string;                  // server id of the shared card
    ownerToken: string;              // random secret, stays on this device
    shared: boolean;                 // toggle state
    chartVersion: number;            // last chart_version uploaded
    circles: { circleId: string; name: string }[];
    pendingDelete?: boolean;
  }>;
  createdCircles: Record<string, { creatorToken: string; inviteCode: string }>;
  joinedCircles: { circleId: string; name: string }[];
  blocked: string[];                 // server card ids blocked on this device
};
```

It is validated on load the same way `loadRoster` validates, and a broken value falls back to an empty save. Removing this key removes all local sharing state. **"Delete everything I've shared"** (section 5.1a) clears every card and circle entry in this key after the server delete succeeds; the local `blocked` list may be kept.

---

## 3. City-level place rounding (client side, before upload)

### 3.1 Today

- Hatch offers a built-in city list (`CITIES` in `src/places.ts`) or **Use latitude and longitude instead**.
- Coordinates typed at hatch are saved **as typed** in `starborn.companions.v2`, only in the owner's browser. Nothing is rounded today, and the app makes no network calls.
- City rounding arrives **with Phase 4 sharing**.

### 3.2 Rounding rule (client), P1 locked

Before any network call, **new** `roundPlace(place)` in `src/share/roundPlace.ts` produces the shared place:

1. **Chosen from the city list:** send that city's label and its centroid, rounded to **1 decimal place** (about 11 km).
2. **Typed coordinates:** find the **nearest city in `CITIES`** within **75 km**. If one is found, send that city's label and centroid rounded to 1 decimal. Otherwise send the typed point rounded to **1 decimal place** on both latitude and longitude (a 0.1° grid), with the label **"Near {lat}°, {lon}°"** built from the rounded values, never the typed precision.
3. The typed label (`formatCoords`, 2 decimal places) and the exact typed numbers are **never** put in the upload.

**Chart positions (P6, locked):** the owner's device computes the chart from the companion's exact local birth details and the **city-rounded** place, then rounds every shared position to a **whole degree**. Friends' devices use those stored positions directly; they never recast a chart from a birth moment, because none is shared. Sun to Saturn positions barely move with place, but the Rising sign and Midheaven can change for births near a sign boundary, so the shared card's Rising and Midheaven are computed from the rounded place (P1). The owner's own view keeps using their exact local place. This is an accepted trade for privacy.

### 3.3 Server check (defence in depth)

- The server **rejects** any `lat` or `lon` with more than **1 decimal place** (checked on the parsed number: `Math.round(v * 10) === v * 10` within a tiny tolerance), and rejects out-of-range values (latitude outside -89.5 to 89.5, longitude outside -180 to 180).
- The server rejects a `placeLabel` that looks like raw coordinates with 2 or more decimals.
- The server **rejects any chart position that is not a whole number from 0 to 359** (fractional, negative, 360 or above, or not a number), the same way it checks coordinates.
- A modified client therefore still cannot store a precise place or more precise chart positions.

### 3.4 Globe labels

- Shared Sky pins stay labelled **"Birth places"** (`BIRTH_PLACES` in `src/room/roomCopy.ts`), with the existing note "Each pin is where a companion was born. It is not where anyone is now."
- No live location, device location or GPS is ever read. The app never asks for the Geolocation permission.

---

## 4. Cloudflare D1 schema and Pages Functions API (free tier)

### 4.1 Where it runs

- **Cloudflare Pages Functions** in a **new** `functions/api/v1/[[path]].ts`, bound to a **new** D1 database `starborn-friends` through a **new** `wrangler.toml`.
- The static site keeps working with no Functions deployed. If `/api/` is not there, the Friends panel says sharing is not available right now and everything else is unchanged.
- Free tier limits are far above a private circle of friends. The database holds only small card rows.

### 4.2 Schema (new, `migrations/0001_phase4.sql`)

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE circles (
  id                 TEXT PRIMARY KEY,            -- random 128-bit id, hex
  name               TEXT NOT NULL,               -- circle name, 1..40 chars, trimmed single line, word-filtered
  invite_code_hash   TEXT NOT NULL UNIQUE,        -- SHA-256 of the invite code
  creator_token_hash TEXT NOT NULL,               -- SHA-256 of the creator token
  creator_card_id    TEXT,                        -- member card that holds the creator role (for transfer)
  created_at         TEXT NOT NULL,
  code_rotated_at    TEXT,
  last_activity_at   TEXT NOT NULL                -- updated on any circle write or member read; 12-month cleanup
);

-- No birth date, birth time, born_utc, UTC offset or time zone column exists (P6, locked).
CREATE TABLE shared_cards (
  id               TEXT PRIMARY KEY,              -- random 128-bit id, hex
  owner_token_hash TEXT NOT NULL,                 -- SHA-256 of the owner token
  name             TEXT NOT NULL,                 -- 1..32 chars, trimmed single line, word-filtered
  chart_positions  TEXT NOT NULL,                 -- JSON: whole-degree Sun, Moon, Mercury, Venus, Mars,
                                                  -- Jupiter, Saturn, ascendant, midheaven (integers 0..359)
  chart_version    INTEGER NOT NULL DEFAULT 1,    -- raised when later placements are added
  place_label      TEXT NOT NULL,                 -- city-level label, 1..60 chars
  lat              REAL NOT NULL,                 -- max 1 decimal place
  lon              REAL NOT NULL,                 -- max 1 decimal place
  hatched_on       TEXT NOT NULL,                 -- YYYY-MM-DD (app hatch date, not a birthday)
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  last_activity_at TEXT NOT NULL                  -- 12-month inactivity removal (P4)
);

CREATE TABLE circle_members (
  circle_id  TEXT NOT NULL REFERENCES circles(id)      ON DELETE CASCADE,
  card_id    TEXT NOT NULL REFERENCES shared_cards(id) ON DELETE CASCADE,
  joined_at  TEXT NOT NULL,
  PRIMARY KEY (circle_id, card_id)
);
CREATE INDEX idx_circle_members_card ON circle_members(card_id);

-- Creator removals: stops a removed card rejoining with a code it already knows,
-- until the creator rotates the code or lifts the removal.
CREATE TABLE circle_removals (
  circle_id   TEXT NOT NULL REFERENCES circles(id)      ON DELETE CASCADE,
  card_id     TEXT NOT NULL REFERENCES shared_cards(id) ON DELETE CASCADE,
  removed_at  TEXT NOT NULL,
  PRIMARY KEY (circle_id, card_id)
);
```

- Signs are derived from the whole-degree longitudes, so they are not stored separately. `chart_positions` may instead be separate integer columns, one per placement; either way every value is a whole degree and no birth date or time is stored.
- Minimal columns only. There is no column for birth date, birth time, diary, notes, messages, email, IP or device data.
- `ON DELETE CASCADE` means deleting a card removes all its memberships and removals at once, and deleting a circle removes its memberships.
- Rate-limit counters are **not** kept in D1 (section 4.5), unless 4A finds the rate limiting binding unavailable on Pages Functions and falls back to a D1 counter (section 4.5).
- **Orphaned circles:** if the creator's card is deleted, `creator_card_id` is cleared and the circle keeps working for its members; a creator can hand the circle over beforehand with transfer-creator (section 5.3). Circles with no activity for 12 months are deleted by scheduled cleanup (section 5.6).

### 4.3 Authentication without passwords or accounts

- **Owner token:** when a card is first shared, the browser creates a random 256-bit `ownerToken` (`crypto.getRandomValues`) and keeps it only in `starborn.share.v1`. The server stores only `SHA-256(ownerToken)`. Editing, deleting or leaving uses `Authorization: Bearer <ownerToken>`. A database copy cannot be used to act as an owner.
- **Creator token:** creating a circle returns a random 256-bit `creatorToken`, kept in `starborn.share.v1`; the server stores only its hash. It authorises remove-from-circle, code rotation, transferring the creator role and deleting the circle. After a transfer, the creator role belongs to the new creator's card, which authorises those actions with that card's owner token.
- **Invite code:** a human-friendly, high-entropy code, `STAR-XXXX-XXXX`, from an alphabet without look-alike characters (no 0/O, 1/I/L), about 40 bits. Stored only as a hash. Lookups are rate-limited so codes cannot be guessed. Codes are permanent until the creator rotates them (P3, locked).
- **Losing the device** means losing the tokens. P4 (locked) offers a recovery code, removes cards with no activity for 12 months, and adds **Delete everything I've shared** (section 5.1a).
- Token compares are constant-time on the hashes.

### 4.4 REST endpoints (all JSON, all under `/api/v1/`)

| Method and path | Who | What it does |
| --- | --- | --- |
| `POST /api/v1/cards` | Anyone opting in | Creates a shared card from the basic card fields (name, whole-degree `chart_positions`, `chart_version`, city-rounded place, hatch date). Returns `{ cardId, ownerToken }`. |
| `PUT /api/v1/cards/:id` | Card owner | Updates the card fields (for example after a rename, or a chart refresh after new placements ship), same validation. |
| `DELETE /api/v1/cards/:id` | Card owner | **Real hard delete.** Deletes the `shared_cards` row; memberships and removals cascade immediately. Returns 204. No soft-delete flag, no tombstone holding card data. |
| `POST /api/v1/cards/delete-all` | The card owner(s) on this device | **"Delete everything I've shared"**: the body lists each `{ cardId, ownerToken }` held on this device. Hard-deletes every one of that player's shared cards and their memberships. For each circle where one of those cards holds the creator role: if other members remain, the creator role is **automatically handed over to the longest-standing remaining member** (earliest `joined_at`; ties broken by card id) instead of deleting the circle; the circle is deleted only if the player was its sole remaining member. |
| `POST /api/v1/circles` | Card owner | Creates a private circle with the creator's card as first member. Body `{ name, cardId }`. Returns `{ circleId, inviteCode, creatorToken }`. |
| `POST /api/v1/circles/join` | Card owner | Body `{ code, cardId }`. Joins the circle for that opted-in card. Refused if the card was removed by the creator (unless the code was rotated since), or if the circle already has 12 companions. |
| `GET /api/v1/circles/:id/cards` | Any member card owner | Returns the circle's current shared cards in the friends' view shape (section 1.2a): name, whole-degree chart positions, birth city, hatch date, `chart_version` and card id. **Never a birth date or birth time.** The caller proves membership with its own card's owner token (`X-Card-Id` + bearer). |
| `DELETE /api/v1/circles/:id/members/:cardId` | Creator (remove) or that card's owner (leave) | Removes the membership row only. The card itself stays, and may be in other circles. |
| `POST /api/v1/circles/:id/rotate-code` | Creator | Makes a new invite code and invalidates the old one. Also clears `circle_removals` for that circle, so a removed card can only return if given the new code. |
| `POST /api/v1/circles/:id/transfer-creator` | Creator | Body `{ cardId }` naming another current member card. Hands the creator role to that card (sets `creator_card_id`) and invalidates the old creator token. The new creator can then remove members, rotate the code and delete the circle. Lets a creator hand the circle over before leaving, so it is not left without a creator. |
| `DELETE /api/v1/circles/:id` | Creator | Deletes the circle and its memberships. Member cards are not deleted. |

Note: the brief listed join as `POST /api/v1/circles/:code/join`. This spec uses `POST /api/v1/circles/join` with the code in the **body**, so the secret code does not appear in URLs, which can end up in browser history or platform request logs.

Errors use a small, plain shape `{ error: "code" }` with 400 (invalid), 401 (bad token), 403 (not allowed / removed), 404 (not found), 409 (circle full), 413 (too large), 429 (rate limited). Error text never echoes user input.

### 4.5 Security and abuse controls

- **Strict schema validation.** Every request body is checked against an allow-list of fields. **Unknown fields are rejected** with 400, so `born`, `born_utc`, a birth time, diary, notes or any other data cannot slip through. Strings are length-limited and control characters stripped. Body size capped (proposed 2 kB). Chart positions inside `chart_positions` are allow-listed too, and each must be an integer `0..359`.
- **CORS and origin.** The API is same-origin with the site, so no CORS headers are needed for normal use. The Origin check **must allow requests with no `Origin` header**, so direct and same-origin requests, health checks and `curl` are not broken. A request that **does** send an `Origin` is refused unless it is `https://starborn-companion.pages.dev` (or a preview deployment of the same project, if allowed). Responses carry `Cache-Control: no-store`.
- **Names.** Companion names (1 to 32 characters) and circle names (1 to 40 characters) are trimmed, single-line plain text, and pass the same simple word filter on the client and again on the server (section 5.5).
- **Rate limits per IP**, applied with Cloudflare's rate limiting binding (counters are not stored in D1): strict limits on circle creation, join and code lookup (proposed 10 per minute per IP), looser limits on reads.
- **4A must verify the rate limiting binding works on Pages Functions** (including on the free tier) before building on it, and record the result in the 4A PR. If the binding is not available there, 4A uses a fallback: a small D1 counter table keyed by a hashed IP and time window, where **IP addresses are hashed with a daily-rotating salt** and raw IPs are never stored (rows expire quickly and hold no card data), or a per-isolate in-memory counter as a best-effort second choice, which also keeps only salted hashes in memory, never raw IPs.
- **Circle size cap of 12 companions** (P2, locked) keeps circles small, intimate and easier to look after. A join to a full circle returns 409.
- **Output is rendered as text only** (`textContent`), never as HTML, as the rest of the app already does.
- **No secrets in the bundle.** A test greps the production build, as `tests/dev-bundle.test.ts` does.

---

## 5. Kid-safe controls: real delete, block and remove

### 5.1 Real delete button

- Each shared companion shows **Delete shared card** in the Friends panel.
- It calls `DELETE /api/v1/cards/:id` with the owner token. The row is removed from `shared_cards` straight away and every membership goes with it.
- The local companion **stays** in this browser, with its diary and phone, unless the player also chooses **Let go**.
- **Let go** (the existing `#letGo` confirm) on a shared companion also deletes its shared card from the server, or queues that delete if offline.
- After deletion, the Friends panel confirms "Nyx's shared card is deleted from the server."
- Deleting clears that companion's entry in `starborn.share.v1`.

### 5.1a "Delete everything I've shared" (P4, locked)

- The Friends panel has a one-tap **"Delete everything I've shared"** button, with one plain confirm step.
- It hard-deletes **all** of that player's shared cards on the server (and their memberships), and then clears the local share state in `starborn.share.v1`. Local companions, diaries and phone data stay.
- **Circles the player looks after:** if the player holds the creator role in a circle that still has other members, that role is **automatically handed over to the longest-standing remaining member** (the member with the earliest `joined_at`) instead of deleting the circle, so friends keep their circle. The circle is deleted only if the player was its sole remaining member. The confirm step says this plainly.
- If offline, the deletes are queued as `pendingDelete` and retried, and the cards are hidden locally straight away.
- **Recovery code (P4, locked):** when a card is first shared, the player is offered a recovery code (the owner token) to save, so a shared card can still be deleted if browser data is cleared. Cards with no activity for **12 months** are removed automatically by the same scheduled cleanup as inactive circles (section 5.6).

### 5.2 Block (local and immediate)

- Any player can **block** any other companion's card in a circle.
- The blocked card disappears at once from that player's Shared Sky globe, gossip pool and circle list.
- Blocks are stored only in `starborn.share.v1` → `blocked`. Nothing is sent to the server, and the other person is not told.
- A **Blocked** list lets the player unblock.
- Because blocking is local, it works even offline.

### 5.3 Remove from circle (creator moderation)

- The circle creator sees **Remove** next to each member card that is not their own.
- Removing calls `DELETE /api/v1/circles/:id/members/:cardId` and records the card in `circle_removals`, so it cannot rejoin with the current code.
- The creator can also **Rotate invite code**, which invalidates the old code if it was shared too widely.
- Any member can **Leave circle** for their own card.
- **Transfer the creator role:** before leaving, the creator can choose another member and use **Hand over circle**, which calls `POST /api/v1/circles/:id/transfer-creator`. If the creator deletes their card or leaves without transferring, the circle keeps working for its members and is removed by the 12-month inactivity cleanup if nobody uses it.

### 5.4 Companion-only friend gossip

- There is **no messaging** between people. Interactions are **generated locally** on each device by the existing synastry engine: `synastryTags(a, b)`, `gossipDay(idA, idB, date)` and `gossipLine` from `src/synastry.ts`.
- Friend charts come from the friend's stored whole-degree chart positions, not from `castChart` on a birth moment, because no birth moment is shared.
- Gossip is about the companions ("Nyx and I…"), in the diary owner's voice, never about the people who look after them.
- No free text from one player can reach another player's companion, diary or phone.
- Blocked cards are left out of the gossip pool.

### 5.5 Names other people see

- **Companion names and circle names are free-text strings that other people in the circle see.** They are the only such text.
- **Length limits:** companion name **1 to 32 characters**, circle name **1 to 40 characters**, after trimming; single-line plain text with control characters and line breaks removed and repeated spaces collapsed.
- **Simple word filter, on the client and again on the server:** rejects names containing slurs, profanity, or links/URLs (for example `http`, `www.`, or a domain-looking pattern), using a small built-in list with basic normalisation (case, common look-alike characters). A rejected name shows a kind message asking for a different name, and the server returns 400 without echoing the name.
- **Moderation path:** the word filter is a first pass, not perfect. If a name still bothers someone, they can **block** that card (local, immediate, section 5.2), and the circle creator can **remove** it from the circle (section 5.3).

### 5.6 Scheduled cleanup

- A scheduled job (a Cloudflare Cron Trigger on a small Worker bound to the same D1 database, or the nearest Pages-compatible equivalent, confirmed in 4A) runs regularly and:
  - removes shared cards with no activity (`last_activity_at`) for **12 months** (P4);
  - **deletes circles with no activity (`last_activity_at`) for 12 months**, together with their memberships, so circles left without a creator do not linger.
- Cleanup deletes are hard deletes, the same as the delete button.

---

## 6. Sub-phase plan and testing plan

### 6.1 Pre-4A housekeeping (optional tiny PR)

- Remove or rewire the unused **"in the garden"** and **"out at the pier"** background sounds in `src/call/callEngine.ts`. Since PR #9 those lines are no longer away statuses, so the sounds can never play. Harmless, but leftover.
- **P5 (locked):** standardise the UI header, the page title and the README to **Starborn** (one word).
- Optional, only if Kimi wants Claude's astrology touch: swap the two afternoon home lines so the air line writes ("Writing at the window…") and the earth line mends ("Mending something small at the table…").

### 6.2 Phase 4A: server (D1 + Pages Functions)

Deliverables: migrations, `functions/api/v1/`, validation (including whole-degree chart positions and `chart_version`), tokens, name word filter, rate limits (with the Pages Functions binding check and fallback), Origin check that allows a missing `Origin`, creator transfer, delete-everything, scheduled cleanup, tests. No UI yet.

Tests:
- Schema validation accepts a valid card and **rejects unknown fields** (for example `born`, `born_utc`, `birthTime`, `tz`, `diary`, `notes`, `lat_exact`).
- The `shared_cards` table has no birth date, birth time, `born_utc`, offset or time zone column.
- Chart positions that are fractional, negative, 360 or above, or missing are rejected; whole degrees `0..359` are accepted. `chart_version` must be a positive integer.
- Coordinates with more than 1 decimal place are rejected; out-of-range values rejected; coordinate-looking labels with 2+ decimals rejected.
- Tokens are stored only as hashes; a wrong token gets 401.
- **Hard delete** removes the `shared_cards` row and cascades `circle_members` and `circle_removals`; a later read does not return it.
- Delete-everything removes all of the owner's cards; circles they look after with other members pass to the longest-standing remaining member (earliest `joined_at`), and only circles where they are the sole remaining member are deleted.
- Creator remove deletes the membership, blocks rejoin with the same code; code rotation invalidates the old code.
- Creator transfer moves the role to another member and invalidates the old creator token; a non-member card cannot receive it.
- Leave removes only the caller's membership.
- Circle size cap of **12** returns 409 when full.
- Companion names over 32 characters and circle names over 40 are rejected; multi-line names are normalised; names with slurs, profanity or URLs are rejected.
- Circle reads return only name, chart positions, birth city, hatch date, `chart_version` and card id, and never a birth date or time.
- Scheduled cleanup removes cards and circles inactive for 12 months and keeps active ones.
- Requests with **no `Origin` header are allowed**; disallowed cross-origin `Origin` headers are refused; rate limit returns 429 (binding or fallback).
- Join with a code in the body works; wrong code returns 404 without revealing whether a circle exists.
- Existing 152 tests still pass; bundle unchanged for players who never share.

### 6.3 Privacy page (required before 4B ships)

- A short, **plain-English Privacy page** on the Starborn site itself, linked from the Friends panel and the pre-share summary.
- It explains: what stays in your browser (companions, birth dates and times, diaries, phone apps, call summaries, exact birth place); what is shared when you opt a companion in (name, whole-degree chart positions, birth city, hatch date), and that friends see signs and birth city only; and how **delete**, **Delete everything I've shared**, **block**, **remove** and **leave** work, plus the 12-month inactivity cleanup.
- It leads with **Your birth date and time are never sent.** and uses this exact sentence: "Your birth date and time stay on this device. Friends' devices get your companion's chart (rounded planet positions), which an astrologer could use to estimate roughly when it was born." It does not claim a birthday cannot be inferred.
- It says plainly what **Delete everything I've shared** does to circles: if you look after a circle that still has other members, it is handed over to the member who has been in it longest instead of being deleted; a circle is deleted only if you are its only member.
- If the backup rate-limit counter is used, it says plainly that IP addresses are turned into a scrambled code using a salt that changes every day, and that raw IP addresses are never stored.
- It includes a clear **"a parent creates the circle"** note for kids.
- It must be live before 4B is deployed. It can be its own small draft PR or part of the 4B PR, but 4B is not released without it.

### 6.4 Phase 4B: client (sharing UI and Shared Sky)

Deliverables: the Privacy page (6.3) live first, Friends panel, per-companion toggle, pre-share summary, `roundPlace`, whole-degree chart position builder, `chart_version` refresh on open, `starborn.share.v1`, create/join circle with invite code, friend pins on Shared Sky, block list, name filter, delete / delete-everything / remove / leave / rotate / transfer-creator controls, recovery code, friend gossip, offline fallback.

Tests:
- Every companion starts with sharing **off**, and no `/api/` request happens before "Share".
- The pre-share summary lists exactly what will be sent (same builder) and contains the exact privacy sentence from section 2.2.
- The upload body never contains a birth date, birth time, `born_utc`, offset, time zone, exact typed coordinates, the typed coordinate label, diary, phone or call data.
- Every uploaded chart position is an integer `0..359`.
- Synastry tags stay the same before and after whole-degree rounding for a sample of companion pairs (accepting rare changes near orb edges, which are listed in the PR).
- Friend cards render name, signs and birth city only; no birth date or time appears anywhere in the Friends UI.
- A shared card whose stored `chart_version` is older than the app's current version is refreshed the next time the owner opens the app, only if its sharing toggle is on.
- `roundPlace`: city-list places keep the city label; typed coordinates map to the nearest city within 75 km or a 1-decimal grid point; labels never show 2 decimals.
- Block hides a card from globe, list and gossip immediately and survives reload.
- Delete clears local share metadata and keeps the local companion.
- **Delete everything I've shared** removes all shared cards and clears local share state, keeping local companions, and the confirm step explains that circles with other members are handed to the longest-standing member.
- Name inputs enforce the 32 / 40 character limits and the word filter shows a kind message.
- Offline or server error: app works as today, pending deletes retry.
- All new copy passes `BANNED`, `PHONE_BANNED` and the wording guard.
- Globe pins still labelled "Birth places".
- Bundle: Friends code lazy-loads; record sizes before and after in the PR.

### 6.5 Review and release flow

- Each PR opens as a **draft** (`gh pr create --draft`).
- Claude reviews; Kimi marks it ready and merges; deploy only after merge.

---

## 7. Decisions (all locked by Kimi, 12 Dec 2026)

| # | Decision | Locked as |
| --- | --- | --- |
| **P1** | Rounding | **LOCKED (12 Dec 2026):** nearest built-in city within 75 km, otherwise a 0.1° grid. The shared card's Rising and Midheaven are computed from the rounded place. |
| **P2** | Maximum circle size | **LOCKED (12 Dec 2026):** **12** companions. |
| **P3** | Invite code expiry | **LOCKED (12 Dec 2026):** permanent until the creator rotates them, with rate-limited lookups. |
| **P4** | Lost tokens | **LOCKED (12 Dec 2026):** offer a recovery code, and remove cards with no activity for 12 months, **plus** a one-tap **"Delete everything I've shared"** button that hard-deletes all of the player's shared cards on the server and clears local share state. Circles the player looks after that still have other members are automatically handed to the longest-standing remaining member (earliest `joined_at`); a circle is deleted only if the player was its sole remaining member. |
| **P5** | App name | **LOCKED (12 Dec 2026):** yes. Standardise the UI header, page title and README to **Starborn** (one word). |
| **P6** | Birth data on the server | **LOCKED (12 Dec 2026): computed chart positions only.** The upload and `shared_cards` store whole-degree chart positions (Sun to Saturn, Ascendant, Midheaven), `chart_version`, the city-rounded place, hatch date, display name and token hashes. `born_utc` and any birth date or time are never uploaded or stored. Conditions: (1) every shared position is rounded to whole degrees before upload and the server rejects fractional or out-of-range values; (2) the pre-share summary and Privacy page use the exact honest sentence in sections 2.2 and 6.3; (3) `chart_version` (integer, starting at 1) lets cards refresh when later placements such as outer planets or Lunar Nodes are added, the next time the owner opens the app. |

No open decisions remain.

### Notes for the coding agent (after review)
- Do not start 4A until this revision is reviewed and Kimi has merged it.
- Open every PR as a draft. Do not merge and do not deploy; Kimi merges.
- Never upload or store a birth date, birth time or `born_utc`.
- Do not change `starborn.companions.v2`, `starborn.phone.v1`, `starborn.call.v1` or the `Companion` shape.
- Keep copy kind, with no guilt and no pressure to share.

---

## P6 note: Option B, chart_version 2 (12 Dec 2026)

Recorded during the review of Draft PR #18 (Phase 4B). Kimi chose **Option B** from Claude's review.

- **chart_version 2:** the Ascendant (Rising) and Midheaven are shared as **sign only**, sent as the sign's starting degree (floored to a multiple of 30, for example Taurus = 30, Aquarius = 300). Sun to Saturn stay whole degrees `0..359`.
- **Server:** accepted `chart_version` 1 and 2 when this note was first written; see the update below, which limits writes to version 2. A version 2 card whose `ascendant` or `midheaven` is not a multiple of 30 is rejected with HTTP 400, so a client bug can never leak those degrees. Version 1 cards are still accepted as before and are refreshed to version 2 by the existing client maintenance pass the next time the owner opens the app (only if sharing is on).
- **Display:** the pre-share summary and friends' cards show Rising and Midheaven as "Rising Taurus · Midheaven Aquarius" with no degree. (The inline "(sign only)" was later dropped; see the update below.) The note under the chart says Rising and Midheaven are signs only. The pre-share summary also notes "(day created in app)" next to Hatched.
- **Privacy wording:** the honest sentence in the pre-share summary, `PRIVACY_SENTENCE` and the Privacy page is now exactly: "Your birth date and time stay on this device. Friends' devices get your companion's chart: planet positions rounded to whole degrees, with Rising and Midheaven as signs only. From that, an astrologer could work out the birth date, but the time only to within a couple of hours."

### P6 note update: PR #18 re-review (12 Dec 2026)

- **Floor, never round:** every shared placement is **floored** to a whole degree (29.6° is shared as 29°), so no placement crosses a sign cusp. Rising and Midheaven are floored from the raw longitude to the sign's starting degree, so a 59.6° Ascendant (Taurus 29.6°) is shared as 30 (Taurus), never 60 (Gemini), and 359.9° is shared as 330 (Pisces).
- **Writes are chart_version 2 only:** on create and update the server rejects `chartVersion` 1 (and any version other than 2) with HTTP 400 `{"error":"chart_version_unsupported"}`, which the app shows as "Starborn has updated. Reload the page, then try sharing again."
- **Old v1 rows:** any `chart_version` 1 row already in D1 is served sign only: `friendView` floors its `ascendant` and `midheaven` to multiples of 30 when reading. The owner's maintenance pass still refreshes its own shared v1 card to v2 on app open.
- **Display nit:** the inline "(sign only)" after Midheaven is dropped from the pre-share preview and friend cards; the note under the chart already explains it.
