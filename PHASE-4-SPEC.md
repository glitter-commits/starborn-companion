# Starborn Companion: Phase 4 Spec (Shared Database & Friends), for review

| | |
| --- | --- |
| **Status** | **Draft for review. Nothing is decided until Kimi locks it, and no Phase 4 code is written before this spec is reviewed.** This PR adds only this document and changes no app code. Opened as a **draft PR**, so it cannot be merged by habit before review. Only Kimi merges. |
| **Baseline** | \`main\` at \`0a2ffbe\` ("Merge pull request #10"), which is Phase 3 complete and live. **152/152 tests** pass on this baseline. |
| **Design reference** | \`DESIGN.md\` and \`PHASE-3-SPEC.md\`, plus Kimi and Claude's Phase 4 guardrails saved on 12 Dec 2026. |
| **Review focus (Claude)** | (1) opt-in sharing, per companion; (2) places rounded to the city; (3) only basic chart cards on the server, with diaries and phone notes kept local; (4) invite codes, a real delete button, and block and remove. |
| **Order of work** | (1) Claude reviews this spec, (2) Kimi locks the open decisions in section 7, (3) Kimi merges this spec, (4) optional tiny housekeeping PR, (5) Phase 4A, (6) Phase 4B. Every PR opens as a draft and is deployed only after Kimi merges it. |

Every existing file, function and key named below was checked against \`main\` at \`0a2ffbe\`. Anything marked **(new)** is proposed and does not exist yet.

---

## 1. Purpose and the core privacy contract

### 1.1 Why Phase 4 is different

Phases 1 to 3 are fully static. Every companion, diary, phone app and call summary lives only in the player's own browser (\`localStorage\`). **Phase 4 is the first time any companion data leaves the browser.** Because of that, sharing is **off by default** and is turned on **one companion at a time**, by the player, after they have seen exactly what will be sent.

The goal is small and friendly: a private circle of friends whose companions can appear together on the **Shared Sky** globe and gossip about each other. It is not a social network.

### 1.2 What leaves the browser (only the basic chart card)

Only these fields are ever uploaded, and only for a companion whose sharing toggle is on:

| Field | Notes |
| --- | --- |
| Companion display name | The name typed at hatch, trimmed, 1 to 40 characters, shown as plain text. |
| Birth moment | \`born\`, as a UTC instant, plus the birth UTC offset in minutes at that moment (from \`place.tz\`). Enough for every viewer to recast the same chart. |
| City-rounded birth place | A **city label** ("Melbourne, Australia") and **city-rounded coordinates** (section 3). Never exact street, GPS or raw typed latitude/longitude. |
| Birth time zone | The IANA zone (\`place.tz\`), so the card can show the local birth time. |
| Hatch date | The date part of \`hatchedAt\` only (YYYY-MM-DD). |
| Circle membership | Which circle(s) the card belongs to, held in \`circle_members\`. |
| Owner token hash | The SHA-256 hash of a random edit/delete token held only on the owner's device (section 4.3). It is opaque: it identifies nobody. |
| Server timestamps | \`created_at\` and \`updated_at\`, set by the server. |

### 1.3 What never leaves the browser

- Diaries, moods, goals, progress and memory notes (computed by \`src/island.ts\`).
- Phone Notes, Calendar, Photos, Wallet and StarFeed (\`starborn.phone.v1\`).
- Call summaries (\`starborn.call.v1\`), transcripts and audio.
- The exact hatch coordinates and the exact typed place label saved in \`starborn.companions.v2\` (today a typed coordinate is saved as typed, for example \`31.95° S, 115.86° E\`, and stays in the owner's browser).
- Anything the player types into a call or anywhere else.
- Cheer dates, \`lastSeen\`, and the local companion \`id\`.
- Personal identity: no emails, no names of people, no accounts, no passwords.
- The app never writes IP addresses, user agents or request logs to D1. Cloudflare's own platform may process connection data to serve and protect the site, as it does for any website; the app does not store or join it to cards.

### 1.4 Principles carried into Phase 4

1. **Default off.** A player who never opens the sharing screen never sends anything, and the app makes no network request to \`/api/\` until sharing is turned on.
2. **No guilt.** No streak counts, no nudges to share, no pressure about friends. All new copy passes the \`BANNED\` and \`PHONE_BANNED\` regexes in \`tests/room.test.ts\` and \`tests/phone.test.ts\`.
3. **No public anything.** No public circles, no search, no leaderboards, no directory.
4. **No user-to-user messages or chat.** There is no free-text field that travels between people. Friends interact only through **companion-only gossip** generated locally (section 5.4).
5. **Companion-only gossip.** Companions talk about each other, never about the people who look after them.
6. **Local first.** If the network or server is down, the app keeps working exactly as it does today.
7. **Design rules from \`DESIGN.md\`:** existing CSS variables only, no shadows, no new hover states, 44px minimum targets, phones first, reduced motion respected.
8. **Existing saves keep loading.** \`starborn.companions.v2\`, \`starborn.phone.v1\` and \`starborn.call.v1\` are not changed. Sharing state goes in a new key, \`starborn.share.v1\` **(new)**.

---

## 2. Per-companion opt-in sharing

### 2.1 The toggle

- Each companion gets its own **Share with friends** toggle, **off by default**, on a new **Friends** panel **(new)** reached from the companion page.
- Turning the toggle on does **not** upload anything yet. It opens the pre-share summary (2.2).
- Turning one companion on never turns another on.

### 2.2 Pre-share summary (before the first upload)

A native \`<dialog>\` (same pattern as the phone overlay and the 3C mic notice) shows the **exact card** that will be sent, built by the same function that builds the upload, so the preview cannot differ from the upload:

\`\`\`
Share Nyx with friends?

This will be saved on the Starborn server so friends in your circle can see it:
  Name:         Nyx
  Born:         14 March 2001, 06:42 (UTC+8)
  Birth place:  Perth, Australia (rounded to the city)
  Hatched:      12 December 2026

Stays on this device only:
  Diary, goals, phone Notes, Calendar, Photos, Wallet, StarFeed,
  call summaries, and the exact birth place you entered.

You can delete this shared card at any time.
Friends can only see it if they have your circle's invite code.

  [ Not now ]        [ Share Nyx ]
\`\`\`

- Both buttons use the same \`button-outline\` style, so "Share" is not pushed.
- "Not now" leaves the toggle off and sends nothing.
- Before the buttons, a short plain privacy note states: only the basic card is shared, places are rounded to the city, diaries and phone notes stay local, and there is a real delete button.

### 2.3 Turning sharing off

- Turning the toggle off asks: **Keep the shared card, or delete it from the server?** The default highlighted choice is **Delete from the server**.
- **Delete from the server** sends \`DELETE /api/v1/cards/:id\` (a real hard delete, section 5.1) and clears that companion's entry in \`starborn.share.v1\`.
- If the device is offline, the delete is queued in \`starborn.share.v1\` as \`pendingDelete\` and retried on the next load. The toggle stays off and the card is hidden locally straight away.
- **Keep** leaves the card on the server but stops updates; the delete button stays available.

### 2.4 Local share state: \`starborn.share.v1\` **(new)**

\`\`\`ts
type ShareSave = {
  version: 1;
  cards: Record<string, {            // keyed by local companion id (never uploaded)
    cardId: string;                  // server id of the shared card
    ownerToken: string;              // random secret, stays on this device
    shared: boolean;                 // toggle state
    circles: { circleId: string; name: string }[];
    pendingDelete?: boolean;
  }>;
  createdCircles: Record<string, { creatorToken: string; inviteCode: string }>;
  joinedCircles: { circleId: string; name: string }[];
  blocked: string[];                 // server card ids blocked on this device
};
\`\`\`

It is validated on load the same way \`loadRoster\` validates, and a broken value falls back to an empty save. Removing this key removes all local sharing state.

---

## 3. City-level place rounding (client side, before upload)

### 3.1 Today

- Hatch offers a built-in city list (\`CITIES\` in \`src/places.ts\`) or **Use latitude and longitude instead**.
- Coordinates typed at hatch are saved **as typed** in \`starborn.companions.v2\`, only in the owner's browser. Nothing is rounded today, and the app makes no network calls.
- City rounding arrives **with Phase 4 sharing**.

### 3.2 Proposed rule (client)

Before any network call, **new** \`roundPlace(place)\` in \`src/share/roundPlace.ts\` produces the shared place:

1. **Chosen from the city list:** send that city's label and its centroid, rounded to **1 decimal place** (about 11 km).
2. **Typed coordinates:** find the **nearest city in \`CITIES\`** within a set distance (proposed 75 km). If one is found, send that city's label and centroid rounded to 1 decimal. Otherwise send the typed point rounded to **1 decimal place** on both latitude and longitude, with the label **"Near {lat}°, {lon}°"** built from the rounded values, never the typed precision.
3. The typed label (\`formatCoords\`, 2 decimal places) and the exact typed numbers are **never** put in the upload.

**Chart accuracy:** the shared chart is recast on each viewer's device from the birth moment and the **city-rounded** coordinates. Sun to Saturn longitudes barely move with place, but the Rising sign and Midheaven can change for births near a sign boundary. The card shows Rising from the rounded place, and the owner's own view keeps using their exact local place. This is an accepted trade for privacy; see P1.

### 3.3 Server check (defence in depth)

- The server **rejects** any \`lat\` or \`lon\` with more than **1 decimal place** (checked on the parsed number: \`Math.round(v * 10) === v * 10\` within a tiny tolerance), and rejects out-of-range values (latitude outside -89.5 to 89.5, longitude outside -180 to 180).
- The server rejects a \`placeLabel\` that looks like raw coordinates with 2 or more decimals.
- A modified client therefore still cannot store a precise place.

### 3.4 Globe labels

- Shared Sky pins stay labelled **"Birth places"** (\`BIRTH_PLACES\` in \`src/room/roomCopy.ts\`), with the existing note "Each pin is where a companion was born. It is not where anyone is now."
- No live location, device location or GPS is ever read. The app never asks for the Geolocation permission.

---

## 4. Cloudflare D1 schema and Pages Functions API (free tier)

### 4.1 Where it runs

- **Cloudflare Pages Functions** in a **new** \`functions/api/v1/[[path]].ts\`, bound to a **new** D1 database \`starborn-friends\` through a **new** \`wrangler.toml\`.
- The static site keeps working with no Functions deployed. If \`/api/\` is not there, the Friends panel says sharing is not available right now and everything else is unchanged.
- Free tier limits are far above a private circle of friends. The database holds only small card rows.

### 4.2 Schema (new, \`migrations/0001_phase4.sql\`)

\`\`\`sql
PRAGMA foreign_keys = ON;

CREATE TABLE circles (
  id                 TEXT PRIMARY KEY,            -- random 128-bit id, hex
  name               TEXT NOT NULL,               -- circle name, 1..40 chars
  invite_code_hash   TEXT NOT NULL UNIQUE,        -- SHA-256 of the invite code
  creator_token_hash TEXT NOT NULL,               -- SHA-256 of the creator token
  created_at         TEXT NOT NULL,
  code_rotated_at    TEXT
);

CREATE TABLE shared_cards (
  id               TEXT PRIMARY KEY,              -- random 128-bit id, hex
  owner_token_hash TEXT NOT NULL,                 -- SHA-256 of the owner token
  name             TEXT NOT NULL,                 -- 1..40 chars
  born_utc         TEXT NOT NULL,                 -- ISO instant
  utc_offset_min   INTEGER NOT NULL,              -- -720..840
  tz               TEXT NOT NULL,                 -- IANA zone
  place_label      TEXT NOT NULL,                 -- city-level label, 1..60 chars
  lat              REAL NOT NULL,                 -- max 1 decimal place
  lon              REAL NOT NULL,                 -- max 1 decimal place
  hatched_on       TEXT NOT NULL,                 -- YYYY-MM-DD
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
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
\`\`\`

- Minimal columns only. There is no column for diary, notes, messages, email, IP or device data.
- \`ON DELETE CASCADE\` means deleting a card removes all its memberships and removals at once, and deleting a circle removes its memberships.
- Rate-limit counters are **not** kept in D1 (section 4.5).

### 4.3 Authentication without passwords or accounts

- **Owner token:** when a card is first shared, the browser creates a random 256-bit \`ownerToken\` (\`crypto.getRandomValues\`) and keeps it only in \`starborn.share.v1\`. The server stores only \`SHA-256(ownerToken)\`. Editing, deleting or leaving uses \`Authorization: Bearer <ownerToken>\`. A database copy cannot be used to act as an owner.
- **Creator token:** creating a circle returns a random 256-bit \`creatorToken\`, kept in \`starborn.share.v1\`; the server stores only its hash. It authorises remove-from-circle, code rotation and deleting the circle.
- **Invite code:** a human-friendly, high-entropy code, \`STAR-XXXX-XXXX\`, from an alphabet without look-alike characters (no 0/O, 1/I/L), about 40 bits. Stored only as a hash. Lookups are rate-limited so codes cannot be guessed.
- **Losing the device** means losing the tokens. See P4 for recovery.
- Token compares are constant-time on the hashes.

### 4.4 REST endpoints (all JSON, all under \`/api/v1/\`)

| Method and path | Who | What it does |
| --- | --- | --- |
| \`POST /api/v1/cards\` | Anyone opting in | Creates a shared card from the basic card fields. Returns \`{ cardId, ownerToken }\`. |
| \`PUT /api/v1/cards/:id\` | Card owner | Updates the card fields (for example after a rename), same validation. |
| \`DELETE /api/v1/cards/:id\` | Card owner | **Real hard delete.** Deletes the \`shared_cards\` row; memberships and removals cascade immediately. Returns 204. No soft-delete flag, no tombstone holding card data. |
| \`POST /api/v1/circles\` | Card owner | Creates a private circle with the creator's card as first member. Body \`{ name, cardId }\`. Returns \`{ circleId, inviteCode, creatorToken }\`. |
| \`POST /api/v1/circles/join\` | Card owner | Body \`{ code, cardId }\`. Joins the circle for that opted-in card. Refused if the card was removed by the creator (unless the code was rotated since), or if the circle is full. |
| \`GET /api/v1/circles/:id/cards\` | Any member card owner | Returns the circle's current shared cards. The caller proves membership with its own card's owner token (\`X-Card-Id\` + bearer). |
| \`DELETE /api/v1/circles/:id/members/:cardId\` | Creator (remove) or that card's owner (leave) | Removes the membership row only. The card itself stays, and may be in other circles. |
| \`POST /api/v1/circles/:id/rotate-code\` | Creator | Makes a new invite code and invalidates the old one. Also clears \`circle_removals\` for that circle, so a removed card can only return if given the new code. |
| \`DELETE /api/v1/circles/:id\` | Creator | Deletes the circle and its memberships. Member cards are not deleted. |

Note: the brief listed join as \`POST /api/v1/circles/:code/join\`. This spec proposes \`POST /api/v1/circles/join\` with the code in the **body**, so the secret code does not appear in URLs, which can end up in browser history or platform request logs. Functionally identical; easy to switch if reviewers prefer the path form.

Errors use a small, plain shape \`{ error: "code" }\` with 400 (invalid), 401 (bad token), 403 (not allowed / removed), 404 (not found), 409 (circle full), 413 (too large), 429 (rate limited). Error text never echoes user input.

### 4.5 Security and abuse controls

- **Strict schema validation.** Every request body is checked against an allow-list of fields. **Unknown fields are rejected** with 400, so diary, notes or any other data cannot slip through. Strings are length-limited and control characters stripped. Body size capped (proposed 2 kB).
- **CORS and origin.** The API is same-origin with the site, so no CORS headers are needed for normal use. Requests with an \`Origin\` other than \`https://starborn-companion.pages.dev\` (and preview deployments of the same project, if allowed) are refused. Responses carry \`Cache-Control: no-store\`.
- **Rate limits per IP**, applied with Cloudflare's rate limiting binding (counters are not stored in D1): strict limits on circle creation, join and code lookup (proposed 10 per minute per IP), looser limits on reads.
- **Circle size cap** (proposed 20 companions) keeps circles small, intimate and easier to look after.
- **Output is rendered as text only** (\`textContent\`), never as HTML, as the rest of the app already does.
- **No secrets in the bundle.** A test greps the production build, as \`tests/dev-bundle.test.ts\` does.

---

## 5. Kid-safe controls: real delete, block and remove

### 5.1 Real delete button

- Each shared companion shows **Delete shared card** in the Friends panel.
- It calls \`DELETE /api/v1/cards/:id\` with the owner token. The row is removed from \`shared_cards\` straight away and every membership goes with it.
- The local companion **stays** in this browser, with its diary and phone, unless the player also chooses **Let go**.
- **Let go** (the existing \`#letGo\` confirm) on a shared companion also deletes its shared card from the server, or queues that delete if offline.
- After deletion, the Friends panel confirms "Nyx's shared card is deleted from the server."
- Deleting clears that companion's entry in \`starborn.share.v1\`.

### 5.2 Block (local and immediate)

- Any player can **block** any other companion's card in a circle.
- The blocked card disappears at once from that player's Shared Sky globe, gossip pool and circle list.
- Blocks are stored only in \`starborn.share.v1\` → \`blocked\`. Nothing is sent to the server, and the other person is not told.
- A **Blocked** list lets the player unblock.
- Because blocking is local, it works even offline.

### 5.3 Remove from circle (creator moderation)

- The circle creator sees **Remove** next to each member card that is not their own.
- Removing calls \`DELETE /api/v1/circles/:id/members/:cardId\` and records the card in \`circle_removals\`, so it cannot rejoin with the current code.
- The creator can also **Rotate invite code**, which invalidates the old code if it was shared too widely.
- Any member can **Leave circle** for their own card.

### 5.4 Companion-only friend gossip

- There is **no messaging** between people. Interactions are **generated locally** on each device by the existing synastry engine: \`synastryTags(a, b)\`, \`gossipDay(idA, idB, date)\` and \`gossipLine\` from \`src/synastry.ts\`, run on the friend's shared card recast with \`castChart\` (\`src/chart.ts\`).
- Gossip is about the companions ("Nyx and I…"), in the diary owner's voice, never about the people who look after them.
- No free text from one player can reach another player's companion, diary or phone.
- Blocked cards are left out of the gossip pool.

---

## 6. Sub-phase plan and testing plan

### 6.1 Pre-4A housekeeping (optional tiny PR)

- Remove or rewire the unused **"in the garden"** and **"out at the pier"** background sounds in \`src/call/callEngine.ts\`. Since PR #9 those lines are no longer away statuses, so the sounds can never play. Harmless, but leftover.
- Optional, only if Kimi wants Claude's astrology touch: swap the two afternoon home lines so the air line writes ("Writing at the window…") and the earth line mends ("Mending something small at the table…").

### 6.2 Phase 4A: server (D1 + Pages Functions)

Deliverables: migrations, \`functions/api/v1/\`, validation, tokens, rate limits, tests. No UI yet.

Tests:
- Schema validation accepts a valid card and **rejects unknown fields** (for example \`diary\`, \`notes\`, \`lat_exact\`).
- Coordinates with more than 1 decimal place are rejected; out-of-range values rejected; coordinate-looking labels with 2+ decimals rejected.
- Tokens are stored only as hashes; a wrong token gets 401.
- **Hard delete** removes the \`shared_cards\` row and cascades \`circle_members\` and \`circle_removals\`; a later read does not return it.
- Creator remove deletes the membership, blocks rejoin with the same code; code rotation invalidates the old code.
- Leave removes only the caller's membership.
- Circle size cap returns 409 when full.
- Other origins refused; rate limit returns 429.
- Join with a code in the body works; wrong code returns 404 without revealing whether a circle exists.
- Existing 152 tests still pass; bundle unchanged for players who never share.

### 6.3 Phase 4B: client (sharing UI and Shared Sky)

Deliverables: Friends panel, per-companion toggle, pre-share summary, \`roundPlace\`, \`starborn.share.v1\`, create/join circle with invite code, friend pins on Shared Sky, block list, delete/remove/leave/rotate controls, friend gossip, offline fallback.

Tests:
- Every companion starts with sharing **off**, and no \`/api/\` request happens before "Share".
- The pre-share summary lists exactly the fields in the upload body (same builder).
- The upload body never contains exact typed coordinates, the typed coordinate label, diary, phone or call data.
- \`roundPlace\`: city-list places keep the city label; typed coordinates map to the nearest city or a 1-decimal grid point; labels never show 2 decimals.
- Block hides a card from globe, list and gossip immediately and survives reload.
- Delete clears local share metadata and keeps the local companion.
- Offline or server error: app works as today, pending deletes retry.
- All new copy passes \`BANNED\`, \`PHONE_BANNED\` and the wording guard.
- Globe pins still labelled "Birth places".
- Bundle: Friends code lazy-loads; record sizes before and after in the PR.

### 6.4 Review and release flow

- Each PR opens as a **draft** (\`gh pr create --draft\`).
- Claude reviews; Kimi marks it ready and merges; deploy only after merge.

---

## 7. Open decisions for Kimi and Claude

| # | Question | Proposed default |
| --- | --- | --- |
| **P1** | Rounding: 0.1° grid, or nearest city from \`CITIES\` with a grid fallback? | Nearest city within 75 km, otherwise 1-decimal grid. Accept that Rising/Midheaven on a shared card come from the rounded place. |
| **P2** | Maximum circle size: 12 or 20? | 20. |
| **P3** | Invite codes: permanent until rotated, or expire after a set time? | Permanent until the creator rotates them, with rate-limited lookups. |
| **P4** | If a player clears browser data, the owner and creator tokens are lost and the shared card cannot be deleted from that device. Offer a downloadable "recovery code" (the token), or accept that a card with no activity for a long time is removed automatically? | Offer a recovery code shown once, and also remove cards not updated for 12 months. |
| **P5** | Show the app name as "Starborn" (one word, no hyphen) in the header, title and README? | Yes, as part of the housekeeping PR, if Kimi wants the name shown as one word. |

### Notes for the coding agent (after review)
- Do not start 4A until this spec is reviewed and Kimi has merged it.
- Open every PR as a draft. Do not merge and do not deploy; Kimi merges.
- Do not change \`starborn.companions.v2\`, \`starborn.phone.v1\`, \`starborn.call.v1\` or the \`Companion\` shape.
- Keep copy kind, with no guilt and no pressure to share.
