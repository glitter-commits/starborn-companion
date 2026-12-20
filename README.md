# Starborn Companion

A small hatchery. You name a companion, and the real sky at that minute and place becomes their natal chart. Today's planets set the mood and the one text they send.

This is its own repository. Zodiac Islands is left untouched, and this project can be deleted on its own if the idea stops here. The working title is Starborn Companion.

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

`npm run build` writes the site to `dist/`. The chart, the week on the island, their phone, calls, and Sky & Room all run in the browser. Companions are saved in this browser only (`localStorage`). There is no account system.

A few features call the server, and each only when you use it: Friends (sharing a companion, joining a circle, or using a recovery code), call voices (the Starling's own lines go through the server to xAI, a paid API with daily and monthly limits), Save my Starling (a locked word-code backup), and Report a bug. The server also still accepts Rant at Ruby notes (the typed message only) from older versions; the current app no longer shows that card. Those requests go to the same-origin `/api/v1/` routes (Cloudflare Pages Functions and D1, under `functions/api/v1/` and `wrangler.toml`). Speech-to-text on calls uses the browser's or phone's own speech service, which may be Google's. A plain static host still runs the hatchery. Those features then say they are not available, and everything else still works. Exactly what each one sends and how long it is kept is in `public/privacy.html`.

Screenshots in this README were taken from the built site. To take them again, run `npm run build`, then `npm run preview`, then `node scripts/capture.mjs` while the preview is on port 4173. That script needs Chrome and the `playwright-core` dev dependency.

## Install on Android

The hatchery on the phone is the same site. Companions stay on the device. Friends, call voices, Save my Starling and bug reports call the live site at `https://starborn-companion.pages.dev`.

### Add to Home screen

Open [starborn-companion.pages.dev](https://starborn-companion.pages.dev) in Chrome or Samsung Internet and choose **Add to Home screen** (in Chrome: menu, then **Install app**). The icon is the Starborn hat, and the page opens without the browser bar.

### Download the APK

GitHub Actions builds a debug-signed APK when a tag named `app-v*` is pushed (for example `app-v0.1.0`) and attaches `starborn-companion.apk` to that GitHub Release. The direct file for the first release is:

`https://github.com/glitter-commits/starborn-companion/releases/download/app-v0.1.0/starborn-companion.apk`

On the phone:

1. Download `starborn-companion.apk`.
2. Open the file. If Android asks, allow that app to install unknown apps (Settings → Security → Install unknown apps, then turn it on for Chrome, Files, or whichever app is opening the download).
3. Install, then open **Starborn Companion**.

The APK is sideloaded. Android says it is from an unknown source. That prompt is the one to accept.

### Rebuild

The Android tools need Node.js 24. `npm test` and `npm run build` stay as they are.

```bash
npm install
npm run android:apk
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

To publish a release, tag the commit and push the tag. `.github/workflows/android-apk.yml` builds the APK and attaches it:

```bash
git tag app-v0.1.0
git push origin app-v0.1.0
```

The same workflow can be run by hand from the Actions tab. A tag is what publishes the Release.

Call uses the phone's own speech service (through @capacitor-community/speech-recognition) when the phone has one, and the typed call when it does not. Friends, voices, Save my Starling and bug reports reach the live API. The app's origin is `https://localhost`, and the API allows that origin.

## Is it fun before anything unlocks?

Yes. Nothing is behind a lock, a currency, or a streak, and staying away does not punish anyone.

**Day 1.** You name them, leave the birth moment on **Right now** or pick another clock time, and choose a city or type a latitude and longitude. Hatch. Straight away you get a natal chart, a portrait, a house style, a life goal with its first milestone, a status line for this hour, today's mood, a text that says why they wrote, and one diary line for the day. A quiet "Cheer them on" is there if you want it. Skipping it changes nothing.

**Day 3.** Open the page again. The diary, folded under their name and the week, has the days between visits: what they did on the island, and a goal note when the sky actually pushed the work. If you have two companions, some of those days include a bit of gossip. The status line is whatever this hour is. Progress has moved a little. There is no count of how long you were gone.

**Day 14.** The week shows the latest days in full and folds the earlier ones into one ordinary line. The milestone card is further along the same goal. Cheer is still optional, still once a day, still not a nag. When the fourth milestone lands, that goal is done, there is a small celebration, and they pick up the next goal. No streak.

You can hatch more than one. They stay on this device unless you choose to share a basic card. You can turn the sky to another day. When Mercury is retrograde, the text arrives scrambled, and the page says so. The page says they are a character, and that island life goes on either way.

## How the island lives without a server

Every day is worked out on the device. The chart engine reads the real sky for noon in the companion's birth timezone. A seeded number from the companion's id and that local date picks which sentence is used, so opening the same day twice shows the same story. Nothing about the week is stored on a server. The week is replayed from the hatch time (separate from the birth moment), the last time you opened them, and the dates you chose to cheer. A returning save never replays more than 120 exact days; anything older is one quiet summary line. Old charts migrated from the first save start their story at the moment of migration, not at a birth year in the past. Nothing about the week leaves the device. The features that do call the server (Friends, call voices, Save my Starling and bug reports) are listed near the top of this README and in `public/privacy.html`.

## The chart

Longitudes come from [`astronomy-engine`](https://github.com/cosinekitty/astronomy) (MIT), in the browser. They are tropical, geocentric, and apparent ecliptic-of-date positions for the Sun, Moon, Mercury, Venus, Mars, Jupiter, and Saturn. Retrograde is the sign of the daily motion. The ascendant and midheaven use Greenwich apparent sidereal time and the true obliquity.

`npm test` checks those positions against published JPL Horizons longitudes (the wrapper stayed inside 10 arcseconds on the fixtures, and the test fails past 0.01°), the published Jackson Wang chart for 28 March 1994, 04:00 in Hong Kong, a Singapore rising example, and several published Mercury retrograde windows. The old low-precision formula from the first hatchery sketch is not used.

A custom birth time is read in the place's timezone, including that zone's daylight-saving rules. "Right now" uses the instant you press Hatch. The place still sets the horizon. Today's sky, and any other day you turn to, is cast for noon on that calendar day in the companion's birth timezone.

## What is shipped

Phases 1 through 5A are in this build, through pull request #31. The [changelog](changelog.html) lists them newest first (`CHANGELOG.md`).

Hatching, the in-browser chart, personality, home style and a life goal, today's mood and one text, and the roster in `localStorage`. Light and dark, phones first. The week they live without you is here too: diary, status line, gossip between companions on this device, and goal milestones. Cheer stays optional.

Their phone holds Notes, Calendar, Photos, Wallet and StarFeed, worked out on the device. Call is a scripted conversation on the device. Speaking and listening use the browser's own speech when it has any, and the call still works typed when it does not. There is no language-model chat and no API key.

Sky & Room shows their room, and Shared Sky: a globe of birth places. Each pin is where a companion was born, not where anyone is now. Gold lines join companions on this device whose charts get on. The crescent under the globe is decoration only. Shared Sky in 3D loads that sculpture. A still cutout stands in when the model is slow or missing, when data saver is on, in Flat view, and in a browser without 3D. From a friend's pin you can visit that companion's room. The visit uses the shared card only.

Friends is off for every companion until you turn it on, one at a time, after a preview of the card that will be saved. A circle is private and joined with an invite code. Shared companions can show on Shared Sky as birth-place pins, and the Friends screen can include a "Today in the circle" note. Birth date and birth time are not sent. There is no public search.

Still not in this app: choosing extra things for a room, chat with a language model, accounts, a shop, and family mode.

## Seams for later phases

- `src/brief.ts` builds a `VoiceBrief`. The daily text and the call both read it on the device. A later chat voice could take the same object. There is no language-model call and no key.
- `src/storage.ts` is the companion save. An accounts phase could replace that module without changing the chart. Sharing keeps its own save, `starborn.share.v1`.
- Each companion stores a birth instant and a place. Shared Sky pins those birth places. A friend's pin uses the rounded birth place on their shared card, not a live location.
- Home style and the life goal are on the brief, and Sky & Room draws from them.
- A shop and family mode are not started.
- The friends client is `src/share/api.ts`. It calls `/api/v1/` only after you share, join a circle, or use a recovery code. `docs/PHASE-4A-SERVER.md` describes that server. Its opening note was written before the Friends screen existed; the app does call the API now.

## Screenshots

These shots are the hatchery, today's sky, and the week. Their phone, Call, Sky & Room, Shared Sky and Friends are in the app and are not in this set.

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
