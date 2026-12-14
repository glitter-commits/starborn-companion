---
version: alpha
name: Starborn-Companion-design-system
description: A goth-astro hatchery on a Velvet Plum & Gold night canvas, with gold Cinzel main headings and line-work, ember-orange mood text, and a Moonlit Pearl light mode. Every value in this file is taken from the app's own CSS and SVG code (src/style.css, index.html, src/wheel.ts, public/favicon.svg). Anything the code does not define is marked SUGGESTION.

colors:
  # Dark theme is the default (:root in src/style.css)
  dark-bg: "#150c1f"
  dark-panel: "#211330"
  dark-panel-soft: "#2c1b40"
  dark-line: "#5b3d75"
  dark-ink: "#f8effa"
  dark-dim: "#baa3c9"
  dark-gold: "#ecc472"
  dark-on-gold: "#1a1408"
  dark-pill-bg: "#452559"
  dark-ember: "#ff8a4c"
  dark-on-ember: "#1a1008"
  dark-field: "#2c1b40"
  dark-fire: "#e0703a"
  dark-earth: "#c5d59a"
  dark-air: "#d5e2f2"
  dark-water: "#8ec0e0"
  # Light theme, Moonlit Pearl (:root[data-theme="light"])
  light-bg: "#f3effa"
  light-panel: "#ffffff"
  light-panel-soft: "#f8f5fc"
  light-line: "#cfc3e6"
  light-ink: "#1e1836"
  light-dim: "#655b85"
  light-gold: "#9a6f1d"
  light-on-gold: "#fffaf0"
  light-pill-bg: "#ebe3fa"
  light-ember: "#b8431d"
  light-on-ember: "#fffaf0"
  light-field: "#f8f5fc"
  light-fire: "#9a3412"
  light-earth: "#3f6212"
  light-air: "#1e3a5f"
  light-water: "#0f4c6e"
  # Illustrations: the egg and sigil are theme variables (--egg-core, --egg-edge, --sigil-edge); the Sun glyph is fixed
  egg-core-dark: "#6b3a8f"
  egg-core-light: "#a283d2"
  egg-edge-dark: "#150c1f"
  egg-edge-light: "#4b2f7e"
  sigil-edge-dark: "#150c1f"
  sigil-edge-light: "#4f3585"
  sigil-sun-glyph: "#f3e7c4"
  # Big Three avatar ("Celestial Jewel", avatar only, same in both themes; src/room/bigThreeAvatar.ts). Three shades per element, first is the default.
  avatar-fire: ["#e86a58", "#f26ca7", "#f59b8e"]      # Coral, Pink, Peach
  avatar-earth: ["#3db88c", "#3dd18a", "#7dd8b8"]     # Jade, Green, Mint
  avatar-air: ["#9fa8ff", "#a978ff", "#c9b8ff"]       # Periwinkle, Purple, Lilac
  avatar-water: ["#38b6e6", "#3fa7f5", "#7fd4f5"]     # Aqua, Blue, Sky
  avatar-gold: "#f2cb72"
  avatar-gold-light: "#f7df9c"
  avatar-ink: "#f4f6ff"
  avatar-shoe: "#2b3158"
  avatar-eye: "#0f1326"

typography:
  display-h1:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "clamp(32px, 7vw, 48px)"
    fontWeight: 700
    lineHeight: 1.15
  brand-mark:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "clamp(22px, 5vw, 30px)"
    fontWeight: 400   # not set in CSS, inherited from body; bundled Cinzel is 500/700 only
    letterSpacing: 0.03em
  brand-sub:
    fontFamily: "Inter, \"Noto Sans Symbols\", \"Segoe UI Symbol\", \"DejaVu Sans\", sans-serif"
    fontSize: 12px
    letterSpacing: 0.16em
    textTransform: uppercase
  kicker:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: 13px
    letterSpacing: 0.14em
    textTransform: uppercase
  section-title:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: 20px
    fontWeight: 700
  mood:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "clamp(26px, 4vw, 36px)"
    lineHeight: 1.15
  big3-value:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "clamp(14px, 3.2vw, 18px)"
    fontWeight: 700
  body:
    fontFamily: "Inter, \"Noto Sans Symbols\", \"Segoe UI Symbol\", \"DejaVu Sans\", sans-serif"
    fontSize: 16px
    lineHeight: 1.55
  small:
    fontSize: 14px   # .chosen .hint .source .why .character .positions .site-footer
  label:
    fontSize: 14px
    fontWeight: 600  # .field
  button:
    fontSize: 16px   # inherited
    fontWeight: 600

rounded:
  badge: 6px
  small: 8px
  control: 10px
  tile: 12px
  card: 16px
  phone-frame: 28px  # Phase 3A, phone frame only (D2)
  bubble-tail: 4px   # bottom-left corner of the text bubble

spacing:
  # The code has no named spacing scale. These names are labels added for this file
  # only; each value below appears in src/style.css.
  xxs: 2px
  xs: 6px
  sm: 8px
  md: 10px
  lg: 12px
  xl: 14px
  xxl: 16px
  card-pad: 18px
  section: 22px
  block: 28px

components:
  # Colours are the CSS variables, so each component works in both themes.
  button-outline:
    backgroundColor: transparent
    textColor: "var(--gold)"
    border: "1px solid var(--gold)"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: 0 18px
    minHeight: 44px
  button-primary:
    backgroundColor: "var(--gold)"
    textColor: "var(--on-gold)"
    border: "1px solid var(--gold)"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: 0 18px
    minHeight: 44px
  icon-button:
    backgroundColor: transparent
    textColor: "var(--gold)"
    border: "1px solid var(--gold)"
    rounded: "{rounded.control}"
    padding: 0 12px
    minWidth: 44px
    minHeight: 44px
  roster-button:
    backgroundColor: transparent
    textColor: "var(--gold)"
    border: "1px solid var(--gold)"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: 0 14px
    minHeight: 44px
  roster-button-selected:
    backgroundColor: "var(--gold)"
    textColor: "var(--on-gold)"
    border: "1px solid var(--gold)"
    rounded: "{rounded.control}"
  text-input:
    backgroundColor: "var(--field)"
    textColor: "var(--ink)"
    border: "1px solid var(--line)"
    rounded: "{rounded.control}"
    padding: 10px 12px
    minHeight: 48px
    fontSize: 16px
  choice-radio-label:
    border: "1px solid var(--line)"
    rounded: "{rounded.control}"
    padding: 8px 12px
    minHeight: 44px
    fontWeight: 500
  city-listbox:
    backgroundColor: "var(--panel)"
    border: "1px solid var(--line)"
    rounded: "{rounded.control}"
    padding: 4px
    maxHeight: 240px
  city-option:
    rounded: "{rounded.small}"
    padding: 8px 10px
    minHeight: 44px
  city-option-selected:
    backgroundColor: "var(--gold)"
    textColor: "var(--on-gold)"
  card:
    backgroundColor: "var(--panel)"
    border: "1px solid var(--line)"
    rounded: "{rounded.card}"
    padding: 18px
  letter:
    backgroundColor: "var(--field)"
    border: "1px solid var(--line)"
    rounded: "{rounded.card}"
    padding: 18px
  text-bubble:
    backgroundColor: "var(--gold)"
    textColor: "var(--on-gold)"
    rounded: "16px 16px 16px 4px"
    padding: 12px 14px
    maxWidth: 40em
    fontWeight: 500
  retro-badge:
    backgroundColor: "var(--ember)"
    textColor: "var(--on-ember)"
    rounded: "{rounded.badge}"
    padding: 2px 8px
    fontSize: 13px
    fontWeight: 700
  event-callout:
    borderLeft: "3px solid var(--gold)"
    paddingLeft: 12px
  big3-tile:
    border: "1px solid var(--line)"
    rounded: "{rounded.tile}"
    padding: 10px 6px
  confirm-box:
    backgroundColor: "var(--panel)"
    border: "1px solid var(--line)"
    rounded: "{rounded.tile}"
    padding: 12px
  focus-ring:
    outline: "2px solid var(--ember)"
    outlineOffset: 2px

---

## Overview

Starborn Companion is a small static "hatchery". You name a companion, and the real sky at that minute and place becomes their natal chart. Today's planets set their mood and the one text they send.

The look, in the pitch's words, is **goth astro**: deep plum and black, gold line-work, candlelit rooms and constellation skies. In the shipped code that comes out as:

- A **deep Velvet Plum canvas** (`{colors.dark-bg}` #150c1f) with two soft radial glows in the top corners: gold at 16% from the top-left and ember at 12% from the top-right. Dark is the default theme.
- **Gold** (`{colors.dark-gold}` #ecc472) for the brand, h1 headings, button outlines and chart line-work. It is the "candlelight" colour.
- **Ember orange** (`{colors.dark-ember}` #ff8a4c) for the mood line, the Mercury retrograde badge, the Ascendant/Midheaven axes on the wheel, focus rings and errors.
- A **Moonlit Pearl light mode** (`{colors.light-bg}` #f3effa background, `{colors.light-panel}` #ffffff cards) with a darker antique gold (#9a6f1d) and a deeper burnt ember (#b8431d).
- **Cinzel**, a Roman-inscription serif, for every heading (h1 gold, h2 section titles in the main text colour), the brand and the mood. **Inter** for all body text and controls.
- Cards are **outlined, not shadowed**: 1px lines in `{colors.dark-line}` #5b3d75 (dark) or `{colors.light-line}` #cfc3e6 (light), with rounded 16px corners. There are no box-shadows anywhere in the CSS.
- The chart wheel, the egg and the sigil are drawn as **fine gold line-work** SVGs. Zodiac sign glyphs are tinted by element (fire, earth, air, water).

**Key characteristics**

- Dark plum night is the home look. Light mode is a pearl version of the same layout, not a different design.
- Gold = identity and structure (brand, h1, buttons, wheel rings). Ember = feelings and alerts (mood, retrograde, errors, focus).
- Big, calm Cinzel headings in uppercase-looking Roman capitals. Quiet Inter body text.
- Phones first: all buttons and inputs are at least 44px tall (inputs 48px).
- No hover styles, no transitions, no shadows. The only animation is the twinkling stars on the egg.

Source files: `src/style.css` (all layout and colour), `index.html` (page structure and the egg SVG), `src/wheel.ts` (chart wheel and sigil SVGs), `public/favicon.svg`. The live site (https://starborn-companion.pages.dev) serves the same built CSS as this repo's build.

## Colors

All colours are CSS custom properties on `:root` (dark, the default) and are swapped by `:root[data-theme="light"]`. The theme is stored in `localStorage` under `starborn.theme`. If nothing is stored, the page follows the device's `prefers-color-scheme`, and falls back to dark. Dark is **Velvet Plum & Gold**, light is **Moonlit Pearl** (locked 13 December 2026). Each theme sets `color-scheme: only dark` / `only light` and the matching `<meta name="color-scheme">` and `<meta name="theme-color">` (#150c1f / #f3effa), set before first paint and again on every toggle (`src/theme.ts`), so Samsung Internet Force Dark Mode cannot re-invert the page.

### Brand and accent

| Token | Dark | Light | Role in the code |
| --- | --- | --- | --- |
| `--gold` | #ecc472 | #9a6f1d | Brand "Starborn" mark, h1 (not h2), kicker, button borders and text, primary button fill, active pill text and border, text bubble fill, event left bar, wheel rings and ticks, egg outline and stars, sigil rings and dots, top-left background glow |
| `--on-gold` | #1a1408 | #fffaf0 | Text on a gold fill (primary button, selected roster/city, text bubble) |
| `--ember` | #ff8a4c | #b8431d | Mood line, retrograde badge fill, AC/MC axes and labels on the wheel, "R" retrograde mark, error text, focus outline, top-right background glow |
| `--on-ember` | #1a1008 | #fffaf0 | Text on the ember retrograde badge |

### Surfaces

| Token | Dark | Light | Role in the code |
| --- | --- | --- | --- |
| `--bg` | #150c1f | #f3effa | Page background; also the browser theme-color meta |
| `--panel` | #211330 | #ffffff | `.card` backgrounds, city list, confirm box |
| `--panel-soft` / `--field` | #2c1b40 | #f8f5fc | Input and select backgrounds, `.letter` (the text card) background |

### Lines and borders

| Token | Dark | Light | Role in the code |
| --- | --- | --- | --- |
| `--line` | #5b3d75 | #cfc3e6 | Card, letter, input, select, choice-label, city-list, big3 tile and confirm borders; header bottom and footer top rules; trait row dividers; inner hub circle on the wheel |

Note: in dark mode the lines are a muted amethyst. In light mode they are a pale lavender.

### Active pill

| Token | Dark | Light | Role in the code |
| --- | --- | --- | --- |
| `--pill-bg` | #452559 | #ebe3fa | Fill of the selected roster pill, Sky & Room tab and city option; the border is `--pill-border` (the theme's gold) and the text is `--gold` |

### Text

| Token | Dark | Light | Role in the code |
| --- | --- | --- | --- |
| `--ink` | #f8effa | #1e1836 | Main text, input text, planet glyphs and planet ticks on the wheel |
| `--dim` | #baa3c9 | #655b85 | Secondary text: hints, chosen city, trait source notes, "why they wrote", character line, positions list, footer, brand sub-line |

### Element colours (chart wheel and sigil)

Sign glyphs on the outer ring of the natal wheel are coloured by element (`ELEMENT_COLOR` in `src/wheel.ts`). The sigil's centre glow starts from the Sun sign's element colour.

| Token | Dark | Light | Element |
| --- | --- | --- | --- |
| `--fire` | #e0703a | #9a3412 | Fire signs |
| `--earth` | #c5d59a | #3f6212 | Earth signs |
| `--air` | #d5e2f2 | #1e3a5f | Air signs |
| `--water` | #8ec0e0 | #0f4c6e | Water signs |

### Illustration colours

The egg and the sigil follow the theme variables. These hex values are written straight into the SVGs and stay the same in both themes:

- Egg glow (index.html): radial gradient from `--egg-core` to `--egg-edge` (#6b3a8f to #150c1f in dark, #a283d2 to #4b2f7e in light).
- Sigil glow outer stop (`src/wheel.ts`): `--sigil-edge` (#150c1f in dark, #4f3585 in light). Inner stop is the Sun's element colour.
- Sigil centre Sun glyph: #f3e7c4.
- Favicon (`public/favicon.svg`): #150c1f rounded square (rx 8), #ecc472 ring (1.4 stroke), #ff8a4c centre dot.

### Background glows

```css
background:
  radial-gradient(ellipse 70% 40% at 0% -10%, color-mix(in srgb, var(--gold) 16%, transparent), transparent 55%),
  radial-gradient(ellipse 50% 30% at 100% 0%, color-mix(in srgb, var(--ember) 12%, transparent), transparent 50%),
  var(--bg);
```

## Typography

### Font family

- **Headings and brand:** `Cinzel, Georgia, serif`. Bundled via `@fontsource/cinzel` at weights **500 and 700** (latin and latin-ext).
- **Body and controls:** `Inter, "Noto Sans Symbols", "Segoe UI Symbol", "DejaVu Sans", sans-serif`. Bundled via `@fontsource/inter` at weights **400, 500 and 600**.
- **Astro glyphs** (zodiac and planet symbols in the wheel and sigil): `"Noto Sans Symbols", "Segoe UI Symbol", "DejaVu Sans", sans-serif` (`GLYPH_FONT` in `src/wheel.ts`). Noto Sans Symbols is **not bundled**; it falls back to the device's symbol font. The body stack also lists it so glyphs inside text can show.
- Fonts use `font-display: swap`. Licence notes are in `public/NOTICE.txt`.

### Hierarchy

| Style | Font | Size | Weight | Other |
| --- | --- | --- | --- | --- |
| h1 (hatch title, companion name) | Cinzel | `clamp(32px, 7vw, 48px)` | 700 | line-height 1.15, colour gold, `text-wrap: balance` |
| Brand mark ".mark" (Starborn) | Cinzel | `clamp(22px, 5vw, 30px)` | not set (inherits 400) | letter-spacing 0.03em, colour gold |
| Brand sub ".sub" (Companion) | Inter | 12px | inherited | uppercase, letter-spacing 0.16em, colour dim, 2px top margin |
| Kicker ".kicker" (The hatchery) | Cinzel | 13px | not set (inherits 400) | uppercase, letter-spacing 0.14em, colour gold |
| Section title h2 ".section-title" | Cinzel | 20px | 700 (from h2) | |
| Mood ".mood" | Cinzel | `clamp(26px, 4vw, 36px)` | not set (`<p>`, inherits 400) | line-height 1.15, colour ember |
| Big 3 value ".big3 b" | Cinzel | `clamp(14px, 3.2vw, 18px)` | 700 | centred, `overflow-wrap: anywhere` |
| Body | Inter | 16px | 400 | line-height 1.55 |
| Small / hint / footer | Inter | 14px | 400 | colour dim |
| Form label ".field" | Inter | 14px | 600 | |
| Choice label ".choice label" | Inter | inherited 16px | 500 | |
| Buttons | Inter | inherited 16px | 600 | |
| Error ".error" | Inter | inherited 16px | 600 | colour ember |
| Retrograde badge ".retro" | Inter | 13px | 700 | |
| Text bubble ".bubble" | Inter | inherited 16px | 500 | |
| Wheel AC/MC labels | Cinzel | 14 (SVG units) | 700 | fill ember |
| Wheel "R" mark | Inter | 12 (SVG units) | 700 | fill ember |

Note on weights: h1–h3 get weight 700 from the shared heading rule, so h1 and the h2 section titles are Cinzel 700. The brand mark, kicker and mood are `<p>` elements and set no font-weight, so they ask for 400. Cinzel is only bundled at 500 and 700, so the browser picks the nearest bundled face.

### Principles

- Cinzel for names, titles, the mood and sign names. Inter for everything you read as sentences or fill in.
- Uppercase with wide letter-spacing is only used for the small eyebrow labels (brand sub-line 0.16em, kicker 0.14em) and the brand mark (0.03em).
- The mood is the one big ember headline on the companion page. Everything else big is gold.

## Layout

### Container

- `.site-header`, `main` and `.site-footer`: `width: min(1120px, calc(100% - 32px))`, centred. That leaves 16px gutters on phones.
- Header padding `18px 0 14px`, bottom border 1px `--line`, flex with `gap: 12px`.
- `main` padding `22px 0 40px`.
- Footer padding `16px 0 28px`, top border 1px `--line`.
- `body` adds `padding-bottom: env(safe-area-inset-bottom)` for phone notches.

### Spacing

The code does not define a spacing scale. The gaps and paddings it actually uses:

| Value | Where |
| --- | --- |
| 2px | brand sub-line top margin (`margin: 2px 0 0`), roster bottom padding |
| 6px | label-to-input gap in `.field`, choice legend bottom margin, born line top margin |
| 8px | roster gap, choice group gap, form actions/actions gap, big3 gap, daybar gap, kicker bottom margin |
| 10px | letter inner gap, confirm gap, big3 tile vertical padding, trait row vertical padding and gap |
| 12px | header gap, when-fields/coord-grid gap, traits top margin, daybar/mood/event top margins, event left padding, bubble padding `12px 14px`, confirm padding |
| 14px | form gap, who-top gap, portrait top margin |
| 16px | layout gap (between cards), big3 top margin, footer top padding |
| 18px | card and letter padding, button horizontal padding, header top padding |
| 22px | main top padding |
| 28px | hatch grid gap, footer bottom padding |
| 40px | main bottom padding |

SUGGESTION: if a scale is wanted, 4 / 8 / 12 / 16 / 18 / 24 fits most of these; 18px is the card padding to keep.

### Grids

- **Hatch screen** `.hatch`: one column, `gap: 28px`. From 800px: two columns `minmax(0, 1.15fr) minmax(240px, 0.85fr)`, with the egg on the right (`order: 2`, up to 380px wide).
- **Companion screen** `.layout`: one column, `gap: 16px`. From 900px: two equal columns:
  - Left: Who (row 1), From the chart (row 2), Today's sky (row 3)
  - Right: Natal chart (rows 1–2), A text (row 3)
  - Actions and confirm span both columns.
- **Date/time and lat/long pairs**: one column, `gap: 12px`; two columns from 800px.
- **Big 3**: three equal columns, `gap: 8px`.
- **Traits rows**: `5.5em` label column + text; under 420px they stack.

## Elevation and depth

- **No shadows.** There is no `box-shadow` in `src/style.css`.
- **Exception D3 (phone restyle, locked P5 on 13 Dec 2026):** inside the phone only (`#phoneDialog`, styled in `src/phone/phone.css`), gloss gradients, drop shadows and the phone's own `--ph-*` theme tokens (Dark Pink and Teal) are allowed. Nothing outside the phone changes, `src/style.css` still has no `box-shadow`, and forced-colors mode drops the phone's gradients and shadows.
- Depth comes from **1px borders** (`--line`), **surface steps** (page → panel cards → darker field/letter) and **radial glows** (page background, egg, sigil).
- Opacity on gold and ember strokes gives soft line-work: egg outer ring 0.45, wheel inner ring 0.7, wheel ticks 0.45, sign dividers 0.8, sigil dashed ring 0.55, opposite AC/MC line 0.35.

## Shapes

| Radius | Used on |
| --- | --- |
| 4px (tail) | text bubble bottom-left corner: `16px 16px 16px 4px` |
| 6px | retrograde badge |
| 8px | skip link, city list options, favicon square |
| 10px | buttons (roster, button, icon-button), inputs, selects, choice labels, city list |
| 12px | big 3 tiles, confirm box |
| 16px | cards, letter |
| 28px | the Phase 3A phone frame (`.phone-frame`) only, approved as D2. Nothing else uses it. |
| 44px | the phone's device bezel on wide screens (`#phoneDialog`, ≥900px), part of exception D3. |

## Components

### Buttons

Shared by `.button`, `.roster-button`, `.icon-button`:

- `min-height: 44px`, `border-radius: 10px`, `1px solid var(--gold)`, transparent background, gold text, `font-weight: 600`.
- `.button`: `padding: 0 18px`. `.icon-button` (‹ › day arrows): `min-width: 44px`, `padding: 0 12px`. `.roster-button`: `padding: 0 14px`, `white-space: nowrap`.

**Primary** `.button.primary` (Hatch) and **selected** `.roster-button[aria-pressed="true"]`: gold background, `--on-gold` text.

No hover, active or disabled styles are defined.

### Focus and accessibility

- `button:focus-visible, input:focus-visible, select:focus-visible`: `outline: 2px solid var(--ember)`, `outline-offset: 2px`.
- Skip link: gold fill, `--on-gold` text, `padding: 8px 12px`, radius 8px, hidden at `top: -48px`, shown at `top: 12px` on focus.
- `forced-colors: active`: buttons, inputs, selects, cards and letter get `1px solid ButtonText`.
- A visually hidden polite live region (`#status`) announces changes.

### Inputs and forms

- `input, select`: `width: 100%`, `min-height: 48px`, `padding: 10px 12px`, radius 10px, `1px solid var(--line)`, background `--field`, text `--ink`, font-size 16px, `accent-color: var(--gold)` (radio buttons and date picker tint).
- Form stack `.form`: grid, `gap: 14px`, `margin-top: 18px`.
- Labels `.field`: grid, `gap: 6px`, 14px, weight 600.
- **Birth moment choices** `.choice`: fieldset with no border; labels are pill-like boxes: `min-height: 44px`, `padding: 8px 12px`, `1px solid var(--line)`, radius 10px, weight 500, 8px gap to the radio.
- **City search list** `.city-list`: panel background, 1px `--line` border, radius 10px, `padding: 4px`, `max-height: 240px`, scrolls. Options: `min-height: 44px`, radius 8px, `padding: 8px 10px`. Selected option: gold background, `--on-gold` text.
- Hints and chosen-city line: dim, 14px.
- Errors `.error`: ember, weight 600, `min-height: 1.4em` (keeps space so the form does not jump). A field marked `aria-invalid="true"` keeps its 1px border and turns that border ember (`border-color: var(--ember)`).

### Cards and containers

- `.card`: `1px solid var(--line)`, radius 16px, `padding: 18px`, background `--panel`. Used for Who, Today's sky, From the chart, Natal chart.
- `.letter` (A text from …): same border, radius and padding, but background `--field`; grid with `gap: 10px`.
- **Who card top**: `88px` sigil + text column, `gap: 14px`; 72px sigil under 420px.
- **Big 3 tiles**: `1px solid var(--line)`, radius 12px, `padding: 10px 6px`, centred; caption is a `.hint`, value in Cinzel, colour inherits `--ink`.
- **Traits list**: rows with `border-top: 1px solid var(--line)`, `padding: 10px 0`; the source note "(Sun in …)" is a `.source` span, dim, 14px.
- **Confirm box** (Let them go?): `1px solid var(--line)`, radius 12px, `padding: 12px`, panel background, grid `gap: 10px`.

### Today's sky

- `.daybar`: flex wrap, `gap: 8px`, aligned to the bottom; the date field grows (`flex: 1 1 150px`).
- `.mood`: Cinzel, `clamp(26px, 4vw, 36px)`, ember.
- `.event`: `margin-top: 12px`, `padding-left: 12px`, `border-left: 3px solid var(--gold)` quote bar.

### Text (letter)

- `.retro` badge "Mercury retrograde": ember background, `--on-ember` text, radius 6px, `padding: 2px 8px`, 13px, weight 700, hugs its text (`justify-self: start`).
- `.bubble`: gold background, `--on-gold` text, radius `16px 16px 16px 4px` (tail at bottom-left), `padding: 12px 14px`, weight 500, `max-width: 40em`.

### Illustrations (SVG line-work)

- **Egg** (hatch screen): viewBox 200×200; outer gold circle r96 at 0.45 opacity, inner `--line` circle r78, dark green gradient egg with 1.5 gold stroke, gold zigzag crack, four gold twinkle dots. Width up to 280px (380px on desktop).
- **Sigil** (companion portrait, 120×120): gradient from the Sun's element colour to #10231a, gold ring 1.5, dashed gold ring (`2 4`) at 0.55, gold dots for each planet on a circle, cream Sun glyph (34) in the centre, small gold Moon and Rising glyphs (15) at the top corners.
- **Natal wheel** (640×640): gold outer ring, gold inner ring at 0.7, `--line` hub; degree ticks every 5° (longer every 10°); element-coloured sign glyphs; ember AC axis (2px) and MC axis (0.7), opposite sides at 0.35; ink planet ticks and glyphs; ember "R" next to retrograde planets. Ascendant sits on the left and signs run counterclockwise.

## Motion

- Only one animation: `.twinkle { animation: twinkle 3.2s ease-in-out infinite alternate; }` fading opacity from 0.35 to 1. The four egg stars are offset by 0s, 1s, 1.8s and 0.6s.
- `html { scroll-behavior: smooth; }`.
- No transitions are defined.
- `prefers-reduced-motion: reduce`: all animations and transitions are switched off and smooth scrolling becomes auto.

## Responsive behaviour

| Breakpoint | Change |
| --- | --- |
| under 420px | Sigil column shrinks 88px → 72px; trait rows stack label over text |
| 800px and up | Hatch becomes two columns (form left, egg right); date/time and lat/long pairs go side by side; roster moves into the header row on the right (max `min(60%, 640px)`) |
| 900px and up | Companion cards go to two columns (see Grids) |

- Phones first: the roster is a full-width horizontal scroller under the brand on small screens.
- Touch targets: buttons and choice labels at least 44px tall, inputs and selects at least 48px, city options at least 44px.

## Do's and Don'ts

### Do

- Use the CSS variables (`var(--gold)`, `var(--panel)` …) for colour so both themes keep working. Don't hardcode hex in new CSS (the only hardcoded hexes are inside the fixed illustrations listed above).
- Keep Velvet Plum as the default canvas, with the gold and ember corner glows.
- Use Cinzel for headings, the brand, the mood and the Big 3 sign names; Inter for body, labels and controls.
- Outline cards and controls with 1px `--line`; keep cards at 16px radius and controls at 10px.
- Keep gold for identity and structure, ember for mood, retrograde, errors and focus.
- Keep touch targets at 44px or more (inputs 48px).
- Design for phones first and check both themes.
- Respect reduced motion.

### Don't

- Don't add drop shadows; the design uses borders and glows.
- Don't add hover effects that are not in the code (there are none).
- Don't use ember for large backgrounds other than the small retrograde badge; it is a highlight colour.
- Don't swap Cinzel for a script or display font, or Inter for a serif.
- Don't invent a colour for success or warning states; none exists in the code.
- Don't make the egg or sigil follow light mode; their gradients are fixed dark on purpose in the current code.

## Prompt guide for coding agents

Use this when asking a coding agent (Claude, Cursor, me) to build or extend a Starborn screen:

> Build this in the Starborn Companion style. Use the CSS variables in src/style.css for every colour (dark default on :root, light on :root[data-theme="light"]). Page background is Velvet Plum #150c1f in dark and Moonlit Pearl #f3effa in light, with the two soft corner glows (gold top-left, ember top-right). Headings, the brand and the mood use Cinzel, Georgia, serif; body, labels and buttons use Inter. The h1 and the brand are gold; h2 section titles stay in the main text colour; the mood line is ember. Cards: 1px solid var(--line), 16px radius, 18px padding, var(--panel) background, no shadows. Buttons and inputs: 1px gold or line border, 10px radius, at least 44px tall (inputs 48px); primary buttons are gold filled with var(--on-gold) text. Focus ring: 2px solid var(--ember), offset 2px. Chart and sigil art is fine gold SVG line-work, with sign glyphs coloured by element (--fire, --earth, --air, --water). Phones first; two columns from 800px (hatch) and 900px (companion). Respect prefers-reduced-motion. Do not add hover states, shadows or new colours without asking.

## Known gaps and suggestions

- **Hover, active and disabled states:** none defined. SUGGESTION: if needed, a subtle gold tint via `color-mix` would fit, but check with Kimi first.
- **Cinzel 500** is bundled but no rule asks for 500 explicitly.
- **Symbol font:** Noto Sans Symbols is not bundled, so zodiac and planet glyphs depend on the device's fonts and may look different across phones and computers.
- **Claude's hatchery sketch** (`hatchery-claude.html`) uses slightly different light-mode values (panel #ffffff, line #c8b27a, gold #8a6a1c, dim #4b5d52) and different element colours. This file documents the **shipped app** in this repo, not the sketch.
- **Spacing scale:** none is defined; values are listed as found.
