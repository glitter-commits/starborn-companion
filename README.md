# Star-Born Companion

A small static hatchery. You name a companion, and the real sky at that minute and place becomes their natal chart. Today's planets set the mood and the one text they send.

This is its own repository. Zodiac Islands is left untouched, and this project can be deleted on its own if the idea stops here. The working title is Star-Born Companion.

## Run

```bash
npm install
npm run dev
```

The dev server prints a local URL, usually `http://localhost:5173`.

```bash
npm test
npm run build
npm run preview
```

`npm run build` writes a static site to `dist/`. Host that folder anywhere that serves files. Nothing in the built site calls a server, a paid API, or an account system. Companions are saved in this browser only (`localStorage`).

Screenshots in this README were taken from the built site. To take them again, run `npm run build`, then `npm run preview`, then `node scripts/capture.mjs` while the preview is on port 4173. That script needs Chrome and the `playwright-core` dev dependency.

## Is it fun before anything unlocks?

Yes. Nothing is behind a lock, a currency, or a streak, and staying away does not punish anyone.

**Day 1.** You name them, leave the birth moment on **Right now** or pick another clock time, and choose a city or type a latitude and longitude. Hatch. Straight away you get a natal chart, a portrait, a house style, a life goal with its first milestone, a status line for this hour, today's mood, a text that says why they wrote, and one diary line for the day. A quiet "Cheer them on" is there if you want it. Skipping it changes nothing.

**Day 3.** Open the page again. The diary, folded under their name and the week, has the days between visits: what they did on the island, and a goal note when the sky actually pushed the work. If you have two companions, some of those days include a bit of gossip. The status line is whatever this hour is. Progress has moved a little. There is no count of how long you were gone.

**Day 14.** The week shows the latest days in full and folds the earlier ones into one ordinary line. The milestone card is further along the same goal. Cheer is still optional, still once a day, still not a nag. When the fourth milestone lands, that goal is done, there is a small celebration, and they pick up the next goal. No streak.

You can hatch more than one. They stay on this device. You can turn the sky to another day. When Mercury is retrograde, the text arrives scrambled, and the page says so. The page says they are a character, and that island life goes on either way.

## How the island lives without a server

Every day is worked out on the device. The chart engine reads the real sky for noon in the companion's birth timezone. A seeded number from the companion's id and that local date picks which sentence is used, so opening the same day twice shows the same story. Nothing about the week is stored on a server. The browser only keeps the hatch time (separate from the birth moment), the last time you opened them, and the dates you chose to cheer. A returning save never replays more than 120 exact days; anything older is one quiet summary line. Old charts migrated from the first save start their story at the moment of migration, not at a birth year in the past.

## Phase 1

In scope: hatching, an accurate in-browser chart, personality and home style and a life goal from that chart, today's mood and one text from real transits, a roster in `localStorage`, and the engagement rules above. Light and dark, phones first.

Phase 2 adds the week they live without you: a diary, a status line, gossip between companions on this device, and goal milestones. Still out of scope: chat with a language model, accounts, visiting other players' islands, a shop, 3D, and family mode. The voice brief now carries status, the last three diary lines, relationships, and milestone progress for that later chat.

## The chart

Longitudes come from [`astronomy-engine`](https://github.com/cosinekitty/astronomy) (MIT), in the browser. They are tropical, geocentric, and apparent ecliptic-of-date positions for the Sun, Moon, Mercury, Venus, Mars, Jupiter, and Saturn. Retrograde is the sign of the daily motion. The ascendant and midheaven use Greenwich apparent sidereal time and the true obliquity.

`npm test` checks those positions against published JPL Horizons longitudes (the wrapper stayed inside 10 arcseconds on the fixtures, and the test fails past 0.01°), the published Jackson Wang chart for 28 March 1994, 04:00 in Hong Kong, a Singapore rising example, and several published Mercury retrograde windows. The old low-precision formula from the first hatchery sketch is not used.

A custom birth time is read in the place's timezone, including that zone's daylight-saving rules. "Right now" uses the instant you press Hatch. The place still sets the horizon. Today's sky, and any other day you turn to, is cast for noon on that calendar day in the companion's birth timezone.

## Seams for later phases

- `src/brief.ts` builds a `VoiceBrief`: the chart, the traits, the mood, and why they wrote. Phase 1 turns that into the scripted text. A later chat voice can take the same object. There is no network call and no key.
- `src/storage.ts` is the only save path. An accounts phase can replace that module without changing the chart.
- Each companion stores a birth instant and a place. A visit scene can cast two charts from those records and compare them.
- Home style and the life goal are already on the brief, ready for a room and milestones.
- Shop, 3D models, and family mode are not started.
- Phase 4A adds the opt-in friends server (Cloudflare D1 + Pages Functions under `functions/api/v1/`). The app does not call it yet; see `docs/PHASE-4A-SERVER.md`.

## Screenshots

Nyx, hatched for Melbourne at the moment the shots were taken. The sky on the mood screens is 10 December 2026, except the retrograde shot, which turns the sky to 10 July 2026.

### Hatch

Phone, dark and light:

![Hatch screen on a phone in dark mode](docs/screenshots/hatch-phone-dark.png)

![Hatch screen on a phone in light mode](docs/screenshots/hatch-phone-light.png)

Desktop, dark and light:

![Hatch screen on a desktop in dark mode](docs/screenshots/hatch-desktop-dark.png)

![Hatch screen on a desktop in light mode](docs/screenshots/hatch-desktop-light.png)

### Today's sky

Phone, dark and light:

![Daily mood on a phone in dark mode](docs/screenshots/mood-phone-dark.png)

![Daily mood on a phone in light mode](docs/screenshots/mood-phone-light.png)

Desktop, dark and light:

![Daily mood on a desktop in dark mode](docs/screenshots/mood-desktop-dark.png)

![Daily mood on a desktop in light mode](docs/screenshots/mood-desktop-light.png)

Mercury retrograde, desktop, dark. The natal chart is unchanged. The text is scrambled because the sky that day has Mercury moving backwards:

![Mood screen during Mercury retrograde](docs/screenshots/mood-retrograde-desktop-dark.png)

### A week on the island

Two companions, with the clock moved four days ahead so the diary has several days and some gossip. Phone and desktop, dark and light:

![Diary on a phone in dark mode](docs/screenshots/diary-phone-dark.png)

![Diary on a phone in light mode](docs/screenshots/diary-phone-light.png)

![Diary on a desktop in dark mode](docs/screenshots/diary-desktop-dark.png)

![Diary on a desktop in light mode](docs/screenshots/diary-desktop-light.png)

The status line sits under the name in those shots. The milestone card part-way through a goal:

![Milestone card on a phone in dark mode](docs/screenshots/milestone-phone-dark.png)

![Milestone card on a phone in light mode](docs/screenshots/milestone-phone-light.png)

![Milestone card on a desktop in dark mode](docs/screenshots/milestone-desktop-dark.png)

![Milestone card on a desktop in light mode](docs/screenshots/milestone-desktop-light.png)

And just after a goal is finished, with the next one begun:

![Finished goal on a phone in dark mode](docs/screenshots/goal-done-phone-dark.png)

![Finished goal on a phone in light mode](docs/screenshots/goal-done-phone-light.png)

![Finished goal on a desktop in dark mode](docs/screenshots/goal-done-desktop-dark.png)

![Finished goal on a desktop in light mode](docs/screenshots/goal-done-desktop-light.png)

## Notices

Astronomy Engine is MIT, copyright Don Cross. Cinzel and Inter are used under the SIL Open Font License. See `public/NOTICE.txt`, which is copied into the built site.
