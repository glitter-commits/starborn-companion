     1|# Starborn Companion: Phone Restyle Spec (Retro Gloss, Pink and Teal)
     2|
     3|| | |
     4|| --- | --- |
     5|| **Status** | **Decisions locked.** Kimi locked P1 to P6 on 13 Dec 2026, all as recommended. **No open decisions remain.** This document changes no app code. The build opens as a **draft PR**. Only Kimi merges. |
     6|| **Baseline** | `main` at `8151a1b` ("Merge pull request #32", site changelog). Phases 1 to 5A are merged. |
     7|| **Asked for by Kimi (13 Dec 2026)** | (1) A phone that **looks like a real phone**. (2) **Outdated, generic visuals** so nothing copies a current phone maker. (3) **No green.** (4) A **theme toggle**: **Dark Pink `#BE2380`** and **Teal `#008080`**. (5) More customisation can come later. |
     8|| **Design reference** | The canvas "Starborn phone redesign" (Claude design, 7 artboards: Lock, Home, Notes, Calendar, Photos, Wallet, StarFeed, each with a Pink / Teal tweak). `DESIGN.md`. `PHASE-3-SPEC.md` (3A phone). |
     9|| **Order of work** | (1) Claude writes this spec, (2) Kimi locked P1 to P6 (13 Dec 2026), (3) Dirk builds as a draft PR, (4) Claude reviews and posts the review on the PR, (5) Kimi merges and approves the deploy. |
    10|
    11|Every existing file, function and key named below was checked against `main`. Anything marked **(new)** does not exist yet.
    12|
    13|---
    14|
    15|## 1. Purpose
    16|
    17|The 3A phone (`src/phone/phoneUi.ts`, `.phone-*` rules in `src/style.css`, the `#phoneDialog` markup in `index.html`) works, but it reads as a card inside a dialog rather than a phone. This restyle keeps **every behaviour and every piece of content** and changes how it looks:
    18|
    19|- a status bar, a glossy top bar with a pill-shaped back button, glossy app icons with badges, a glass dock and a "glide to wake" lock bar, in the style of a generic phone from around 2009;
    20|- two colour themes, Pink (default) and Teal, chosen inside the phone;
    21|- the Starborn gold (`--gold` family) stays as the accent in both themes.
    22|
    23|### 1.1 What does not change
    24|
    25|1. `phoneLife()`, `phoneCopy.ts`, `newSince()`, the notification rules and all copy. No new copy except the labels in section 4.4 and the Settings screen (section 4.6).
    26|2. `starborn.phone.v1` keeps its shape. `loadPhone()` and `savePhone()` are not edited.
    27|3. The deps passed to `mountPhone()` from `src/app.ts`, and every link out of the phone (`openDiary`, `openGoal`, `showSkyDay`).
    28|4. Focus handling, the dialog fallback for browsers without `showModal`, the Escape behaviour, the one-minute clock timer and the `visibilitychange` pause.
    29|5. The call dialog (`#callDialog`) is out of scope. It shares `.phone` and `.phone-frame`, so the build must check that the call screen looks the same before and after (section 7, test 6).
    30|6. All `BANNED` and `PHONE_BANNED` checks in `tests/phone.test.ts` still pass.
    31|
    32|### 1.2 Not copying anyone
    33|
    34|The style is a generic "glossy era" look: gloss on the top half of icons and bars, soft drop shadows, rounded squares. The build must **not** use any real phone maker's icon artwork, wallpaper, sounds, fonts or wording. In particular: no "slide to unlock" (use **"glide to wake"**), no copied app glyphs, no maker names in the status bar (use **STARNET**), and the fonts are the bundled Cinzel and Inter.
    35|
    36|---
    37|
    38|## 2. Theme tokens (new)
    39|
    40|Scoped to the phone only. They are set on `#phoneDialog` with `data-phone-theme="pink"` or `"teal"` **(new attribute)**. Gold, ink and ember come from the existing `:root` tokens, and nothing outside `.phone` reads these.
    41|
    42|| Token **(new)** | Pink | Teal | Used for |
    43|| --- | --- | --- | --- |
    44|| `--ph-bg` | `#14040e` | `#021616` | Screen base |
    45|| `--ph-field` | `#1c0614` | `#031d1d` | App screen background |
    46|| `--ph-panel` | `#2a0a1e` | `#062a2a` | Grouped lists, cards |
    47|| `--ph-panel-2` | `#33102a` | `#083333` | Top of list gradient |
    48|| `--ph-bubble-1` / `-2` | `#4a1236` / `#260a1c` | `#0b4545` / `#052626` | Lock-screen notifications |
    49|| `--ph-glow` / `-2` | `#8e1660` / `#5a0f3e` | `#006a6a` / `#004444` | Wallpaper glow |
    50|| `--ph-line` | `#7a2a5c` | `#2a7a7a` | Borders |
    51|| `--ph-divider` | `#3d1530` | `#134040` | Row dividers |
    52|| `--ph-bar-1..4` | `#e0469b` `#be2380` `#9c1a69` `#7a1352` | `#2bb5b5` `#008080` `#006a6a` `#005555` | Glossy top bar (4 stops, hard split at 50%) |
    53|| `--ph-btn-1..3`, `--ph-btn-edge` | `#c22f85` `#7a1352` `#5a0d3c`, `#2a0418` | `#129393` `#005555` `#004040`, `#002222` | Back button |
    54|| `--ph-status-1` / `-2` | `#3a1430` / `#0a0207` | `#123a3a` / `#010808` | Status bar |
    55|| `--ph-dim` | `#d4b3c6` | `#a8cccc` | Secondary text |
    56|| `--ph-ok` | `#ffb3dc` | `#7fe8dc` | "Done", positive amounts |
    57|| `--ph-accent` / `-2` | `#ff6fb8` / `#be2380` | `#40e0d0` / `#008080` | Themed app icon (Diary) |
    58|
    59|The values match the canvas exactly. **Contrast** was measured with the WCAG formula:
    60|
    61|| Pair | Pink | Teal | Rule |
    62|| --- | --- | --- | --- |
    63|| `--ink` on `--ph-panel` | 14.2 | 12.0 | passes |
    64|| `--ph-dim` on `--ph-panel` | 9.5 | 8.9 | passes |
    65|| `--ph-ok` on `--ph-panel` | 11.0 | 10.6 | passes |
    66|| gold `#f2cb72` on `--ph-bar-2` | 3.6 | 3.1 | **large text only** |
    67|| `#f4f1e6` on `--ph-bar-2` | 5.0 | 4.2 | **Teal fails for small text** |
    68|
    69|So: the top-bar title is **19px Cinzel 700** (counts as large text), and no small text sits on the bright half of a top bar. The back button's label sits on its darker lower half (`--ph-btn-2`/`-3`), where it passes.
    70|
    71|---
    72|
    73|## 3. Shell (frame, status bar, top bar, home bar)
    74|
    75|Changes in `index.html` (`#phoneDialog`) and `src/style.css`:
    76|
    77|1. **Status bar (new)**, 22px, above `.phone-bar`: signal bars and "STARNET" on the left, the time in the middle (hidden on the lock screen, where a padlock glyph shows instead), battery on the right. Inline SVG, `aria-hidden="true"`. The time is the same `clockText()` value. The battery is decoration with a fixed level, so it says nothing about the real device.
    78|2. **`.phone-bar`** becomes the glossy top bar: gradient `--ph-bar-1` → `--ph-bar-2` 50% → `--ph-bar-3` 51% → `--ph-bar-4`, 1px inner top highlight, 48px tall. Shown only on app screens. On lock and home the status bar sits directly over the wallpaper.
    79|3. **`#phoneBack`** becomes a pill button with a drawn chevron and the word **Home** (`aria-label` unchanged). Min 44×32 visible, 44×44 hit area.
    80|4. **`#phoneClose`** stays (the player must always be able to leave). It moves into the status bar row on lock and home, top right, as a small glossy round button. 44px hit area.
    81|5. **`#phoneHome` / `.phone-home-bar`**: replaced by the dock on the home screen and by the back pill in apps. The button stays in the DOM for keyboard users, hidden visually on home (where it does nothing) and shown as a slim bar on app screens. Recommended in P6.
    82|6. On wide screens (≥900px) the frame keeps 390×min(844, 100vh−48) and gets a **device bezel**: 10px dark border, 44px outer radius, soft drop shadow. On phones the frame fills the screen as now.
    83|
    84|---
    85|
    86|## 4. Screens
    87|
    88|Map each screen to its canvas artboard. Content comes from the same `PhoneLife` fields as today.
    89|
    90|### 4.1 Lock (`paintLock`)
    91|
    92|- Wallpaper: keep `wallpaperSvg()` (sigil plus planet dots by longitude) but on a radial gradient `--ph-glow` → `--ph-bg`, with a few fixed star dots. The Sun-element tint stays as a faint second glow.
    93|- **Glass clock panel** at the top: time (Cinzel 64px, gold), date, the island line. Glass = translucent gradient with a hard split at 50% and a 1px top highlight.
    94|- Count pill (`#phoneCount`) under it, then up to `LOCK_SHOWN` notifications as **bubbles**: a 32px glossy source icon (StarFeed, gossip, goal, diary: four fixed icon colours, not themed), "Name · source · when" in gold, then the text. Then `#phoneMore`.
    95|- **Glide to wake (new)** replaces the Unlock button: a glass bar pinned to the bottom with a gold knob and shimmering text "glide to wake". It is a real `<button>` (same `data-autofocus`, same `goTo("home")`). Pointer drag of the knob past 70% also unlocks, while a tap or Enter unlocks straight away, so nobody has to drag. The shimmer stops under `prefers-reduced-motion`.
    96|
    97|### 4.2 Home (`paintHome`)
    98|
    99|- Header row: companion name (Cinzel, gold) and their Sun and Moon signs (new, from `natal`, already cast in `paint()`).
   100|- **Icon grid**, 4 columns. Each icon is a 60px rounded square (14px radius), its own gradient, a gloss highlight over the top half (`::after`), a drop shadow, an inline SVG glyph and an 11px label with a text shadow. Icons are buttons, as now (`data-app` kept).
   101|- Grid: Calendar (a "date" icon showing today's weekday and day), Photos, Wallet, **Diary** and **Goal** (close the phone and call `deps.openDiary(null)` / `deps.openGoal()`), **Sky** (closes the phone and opens Sky & Room, see P4), and **Settings (new)**.
   102|- **Dock (new)**: a glass shelf with a gold top edge holding Call, Notes, StarFeed and Lock. Call closes the phone and starts the existing call flow the same way `#callBtn` does (`mountCall` in `src/call/callEntry.ts`), through a new `openCall` dep **(new)**. Lock goes back to the lock screen.
   103|- **Badges (new)**: an ember glossy circle with a white edge on Notes (open notes count) and StarFeed (new feed items since last opened, from `newSince`). Hidden at zero. Each badge also goes in the icon's `aria-label` ("Notes, 2 open").
   104|- The "Today" card replaces `#phoneLatest`: newest notification plus `Status: …`. The latest-photo thumbnail is dropped from home (Photos has it).
   105|
   106|### 4.3 App screens (shared)
   107|
   108|- Top bar with the screen name, back pill on the left.
   109|- Content on `--ph-field`. Lists become **grouped lists**: rounded 12px panel, 1px `--ph-line` border, `--ph-divider` between rows.
   110|- Link buttons (`.phone-link`: "Open the diary" and so on) become **gold gloss pills**.
   111|
   112|### 4.4 Each app
   113|
   114|| Screen | Change |
   115|| --- | --- |
   116|| **Notes** | Grouped list. Each row shows a state chip: **● Open** (ember), **◐ Half-finished** (gold), **✓ Done** (`--ph-ok`, text struck through and dimmed). A count line above ("5 notes · 2 still open"). Under the list, a lined-paper strip showing **today's Moon line** if `phoneLife` already gives one, otherwise nothing. |
   117|| **Calendar** | Parchment header (`#fffaf0` → `#e9dfc4`, dark ink) with the month in Cinzel and weekday initials. The day grid stays a `<table>`. Past days in the diary are **gold gloss buttons** (same `showSkyDay` action and `aria-label`). Today has an **ember ring**. Future marked days have a dashed outline. A one-line key under the grid. "Coming up" and "Lately" become grouped lists, date on the right. |
   118|| **Photos** | Each photo is a **printed snapshot**: cream border, slight fixed tilt (−1.5° to +1.5° by index, no tilt under reduced motion), drop shadow. Caption inside the print. The "That day in the diary" pill stays per photo. A bottom tab bar (Roll / By Moon / Kept) is **cut**: it has no behaviour yet (see P3). |
   119|| **Wallet** | The balance sits on a **stitched leather card** (brown gradient, inset gold stitch line, the same in both themes). Receipts become a grouped list: item, amount on the right in Cinzel (positive in `--ph-ok`, spending in gold), date and reason underneath. |
   120|| **StarFeed** | Keeps its own **purple** top bar in both themes (fixed: `#6a4fb0` → `#251852`). "Into lately" interests become gold gloss chips. Feed items become posts with a 40px glossy letter avatar (first letter of `item.author`, colour picked from 4 fixed gradients by a hash of the author), "@author · topic · date", the text, and **★ Saved** when bookmarked. |
   121|
   122|### 4.5 Icons
   123|
   124|All glyphs are inline SVG written for this project (the canvas has them). Icon background colours: Calendar parchment with an ember band, Photos sky blue, Wallet brown leather, Diary themed accent, Goal coral, Sky periwinkle, Settings graphite, Call gold, Notes gold paper, StarFeed purple, Lock graphite. **No emoji.**
   125|
   126|### 4.6 Settings (new)
   127|
   128|One screen, reached from the Settings icon. It holds a single grouped list:
   129|
   130|```
   131|Phone theme
   132|  ( ) Dark Pink   (•) Teal
   133|```
   134|
   135|Real radio inputs in a `<fieldset>` with a `<legend>`. Changing it repaints at once, announces "Phone theme: Teal" through `deps.announce`, and saves. The screen is built so that later customisation (wallpaper, icon style) adds rows here.
   136|
   137|---
   138|
   139|## 5. Saving the theme (new)
   140|
   141|- New key **`starborn.phoneTheme.v1`** **(new)**: `{ "version": 1, "theme": "pink" | "teal" }`. Loaded once in `mountPhone()`. Unknown or broken values fall back to `"pink"`. A failed save uses the same "This browser did not keep that…" announce as `persist()`.
   142|- One theme for the whole phone and every companion (P1). It is not added to `starborn.phone.v1`, so old saves load unchanged, and letting a companion go does not touch it.
   143|- `#callDialog` does not read it in this PR.
   144|
   145|---
   146|
   147|## 6. Decisions (locked by Kimi, 13 Dec 2026, all as recommended)
   148|
   149|| # | Question | Locked answer |
   150|| --- | --- | --- |
   151|| **P1** | Default theme, and is it per phone or per companion? | **Pink by default, one theme for the whole phone.** Per-companion themes can be added later in Settings. |
   152|| **P2** | In the app's **light mode**, does the phone go light too? | **No. The phone stays its own dark device in both app modes**, like a real phone lying on a light table. The parchment calendar header gives it light accents. |
   153|| **P3** | The canvas had extra parts with no behaviour behind them: **Island** and **Clock** apps, the Photos tab bar. | **Cut them from this PR.** They can come back once there is something for them to do. The grid gets Settings instead. |
   154|| **P4** | Sky icon: open Sky & Room in the page, or leave it out? | **Include it**, closing the phone and scrolling to the Sky & Room card (`#homeCard`) through a new `openSky` dep **(new)** in `PhoneDeps`, wired in `app.ts`. |
   155|| **P5** | `DESIGN.md` says **no shadows** and "existing CSS variables only". The gloss look needs both. | **Allow both inside `.phone` only**, written into `DESIGN.md` as exception **D3** (like D2's 28px radius). Nothing outside the phone changes. Forced-colors mode drops the gradients and shadows. |
   156|| **P6** | Keep a visible **Home** button on app screens as well as the back pill? | **Back pill only, plus the dock on home.** `#phoneHome` stays for keyboard users as a slim bar on app screens. Escape still closes. |
   157|
   158|---
   159|
   160|## 7. Tests (Dirk adds; all in `tests/`)
   161|
   162|1. `phoneTheme` load/save: missing, broken JSON, unknown theme → `"pink"`; round trip for both values; a throwing store does not crash `mountPhone`.
   163|2. `#phoneDialog` gets `data-phone-theme` matching the save, and Settings changes it and announces.
   164|3. Lock: "glide to wake" is a `<button>`, clicking it shows the home grid, and `data-autofocus` lands on it.
   165|4. Home: every grid and dock item is a `<button>` with a label. Badges hidden at zero, and their counts are in the `aria-label`. Diary and Goal close the dialog and call their deps.
   166|5. Calendar still renders a `<table>`. Past diary days are buttons calling `showSkyDay`, and today has `data-today`.
   167|6. The call dialog markup and classes are unchanged (snapshot of `#callDialog` before vs after).
   168|7. No emoji in the phone's markup, and no maker words ("slide to unlock", maker names) in `src/phone/` or the phone part of `index.html` (simple regex).
   169|8. Existing `tests/phone.test.ts` passes unchanged.
   170|9. Screenshots: extend `scripts/capture.mjs` (or add `scripts/capture-phone.mjs` **(new)**) to take Lock, Home and one app screen in both themes at 390×844, for the PR description.
   171|
   172|---
   173|
   174|## 8. Out of scope (later)
   175|
   176|More customisation (wallpapers, icon styles, per-companion themes), theming the call dialog, real behaviour for an Island or Clock app, Photos views by Moon, and sounds.
   177|
