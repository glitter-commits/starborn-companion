# Changelog

What has landed in Starborn Companion, newest first. Each note follows this repository. Dates are the days the work joined `main`. The same record is on the site at `changelog.html`.

## 18 December 2026

### Android release polish

Android app.

- Every date shown in the app now uses the Australian format, and date pickers show a DD/MM/YYYY read-out beside them.
- Inside the Android app the offline cache is switched off, and any older copy it kept is cleared, so the app always loads the current files.
- The room tiles now use smaller WebP copies that look the same. The PNG originals stay in the repository.
- The Android splash screen is rebuilt from the Starborn icon, without the hard black box.
- The release build is smaller, and it can be signed for release. The admin page is left out of the app bundle.

From pull requests #79 and #80.

## 17 December 2026

### An installable Android app and a home-screen app

Android app and website.

- Starborn Companion can be installed on an Android phone as an app, in portrait, with the existing hat art as its icon and splash.
- The website can also be added to a phone's home screen, where it opens on its own like an app.
- The hatchery, art and behaviour are the same as the website.

From pull request #78.

### The week, the daily text, the goal and Coming soon, restyled

Companion page.

- On a wide screen the week sits under Sky & Room. Newest days come first, and a long week scrolls inside its card.
- The daily text is shown as a peek at the Starling's own phone, with "Why they reached out:" beside it.
- The goal's steps are drawn as a star trail. The current step is highlighted and finished steps are gold.
- The six Coming soon sneak peeks are sticker notes in cream, peach, mint and lilac.

From pull request #77.

### The week is always open

Companion page.

- The Starling's week is a normal card that is always open, with no disclosure arrow.
- On a wide screen, Rant at Ruby fills the space beside the goal and the hatch buttons.

From pull request #76.

### The natal chart in the profile column, and a confirm step before letting a Starling go

Companion page.

- On a wide screen the natal chart sits in the left column under From the chart, scaled so the whole wheel shows.
- Hatch another is a gold button, and Let them go is an ember button.
- Letting a Starling go now opens a dialog first. The Starling is only cleared from this browser after the confirm button is pressed.

From pull request #75.

## 15 December 2026

### Call voices only say a Starling's own lines

Calls.

- During a call, Starborn Companion sends a short description of the line. The server rebuilds the Starling's words and sends only those to xAI for the audio.
- A diary read-out, and any line that names a birth place, stays on this device. The browser's own voice says it.
- There is a daily and a monthly limit on how much the voice can say. When that limit is used up, or the voice cannot be reached, the browser's own voice says the line, so a call never goes quiet.
- The privacy page now names xAI and says only the Starling's lines are sent there.

From pull request #74.

### The room is already open, and the islands glow

Companion page.

- A Starling's room shows on their page as soon as it opens.
- The islands have a Coming soon banner on that page and on the hatchery. The map is still closed.
- The hatchery and Starling page buttons share one height, one shape, and the same hover, focus and pressed states. Hatch stays the gold primary.

From pull request #73.

### The natal chart sits below the Starling and their room

Companion page. From pull request #72.

- On every screen width the Starling's profile and Sky & Room stay at the top. The natal chart comes after both of them.
- On a wide screen the chart spans the page under those two cards, and Today's sky with their text sits under the chart.

### Island names on the coin map

Islands and phone.

- Each coin on Starborn Companion's island map now shows its name, and whether that island is open. A coin that is not open yet stays pewter. Starlings' charts do not open an island.
- On a Starling's phone, the gold orbit no longer covers the words in Today.

### Painted icons for Wallet, Settings, Call and Notes

Phone.

- Wallet, Settings, Call and Notes on the Starling phone now use painted icons, the same treatment as the other painted phone icons.

### The island map has new painted artwork

Islands. From pull request #69.

- The island map has new painted artwork: twelve painted coins on a slate board with a compass and a chain, set in a ring on wide screens and a tidy grid on phones.
- The islands are still to be charted, so the coins carry no names and there is nothing to tap yet.
- Starlings no longer visit an island from the map, so the Room always shows their own home. Tonight's sky no longer names an island either.

### A Report a bug button

Feedback. From pull request #65.

- Starborn Companion now has a Report a bug button in the footer. It opens a short, gentle form with two boxes: what happened, and what you were doing (optional).
- Each report also carries basic device info: the app version, the screen you were on, your browser, your screen size and the theme. It never includes birth details, names or diary text.
- The team can read the latest reports on the admin page.
- The privacy page now explains what a bug report keeps and for how long.
- Bug reports can be marked as read in the admin area.

### An island map in Sky & Room

Islands. From pull request #62.

- Sky & Room has an Islands tab with a map of the twelve islands. Open islands are marked, and tapping one steps into its painted room. An island that is not open yet shows how it opens.
- On wide screens the islands sit in a ring. On narrower screens they sit in a tidy grid, so every island is easy to tap.
- When a goal gives you an island of your choice, you pick it from the map. If a choice cannot be saved, a gentle message says so and the map stays up to date.

### A new app icon for Starborn Companion

App icon. From pull request #64.

- Starborn Companion has a new app icon, a witch hat with glowing purple eyes. It is the icon in the browser tab, the icon saved to a phone's home screen, and it now sits beside the name at the top of the homepage. Seven apps on the Starling phone also have new painted icons: Calendar, Photos, Diary, Goal, Sky, StarFeed and Lock.

## 14 December 2026

### Starlings speak in a natural voice on calls

Calls. From pull request #60.

- Starlings can now speak in a natural voice during calls. Each Starling's voice follows the sign of their Mercury, so the four elements sound different from one another.
- If the voice service cannot be reached, your browser's own voice reads the line instead, so a call never goes quiet.
- Turn Voice off on the call screen and nothing is sent anywhere.
- The privacy page now explains what is sent while voice is on: only the words the Starling is about to say, never anything you say or type.

### Which islands are open is now remembered

Islands. From pull request #58.

- Each Starling now has a small save of which islands are open. The islands for their Sun, Moon and Rising signs open when they hatch, the island for the current season is always open, and each finished goal opens one island of your choice.
- Once an island is open it stays open. Saves from earlier versions still load, and goals you finished before this update count.
- This save is what the island map reads to show which islands are open.

### Painted art for the season's keepsakes

Rooms. From pull requests #56 and #57.

- Sky & Room now shows painted art for the two keepsakes that belong to the current season, at the right of the Tonight's sky line.
- One of the pieces was replaced with new art in a follow-up.

### Colours panel and neck fixes

Rooms. From pull requests #54 and #55.

- The shade labels and swatches now follow the head and body signs you pick, instead of always reading from the Sun and Moon.
- The room redraws on every head and body change, and a picture that fails to load no longer shows an out-of-date one.
- Outfits with an open collar now get a small neck cover, shaped to the collar opening and tinted from the cloth beside it.
- The Crest/Animal, outfit colour and shade rows still save but do not change the painted art yet.

### Island and keepsake names stay out of the record

Changelog. From pull requests #51 and #53.

- The changelog no longer names islands or keepsakes. Corrections to earlier credits are in pull requests #51 and #53.

### Starling outfits recoloured by element

Companion.

- The Starling outfits now use two-tone colours by element, split down the centre of the body: Fire in pink and maroon, Earth in light and dark green, Air in purple and blue, and Water in sea green and navy.
- The beige panels on the outfits and collars are replaced by light tints of each element.
- Standing, busy and late poses all use the new colours.

### Head and body alignment

Rooms. Pull requests #48, #49 and #50.

- Heads now sit centred on the collar. The Sagittarius, Capricorn and Scorpio heads sat too far left on every body, and every head sat too far left on the standing Aquarius and Pisces outfits.
- The Sagittarius horse head now sits centred on the coat, and a little lower.

### An island name refined

Islands. Pull request #47.

- One island's name was refined.

### Head and body signs for each Starling

Rooms. Pull request #46.

- The **Head sign** and **Body sign** switches now change only the Starling you are looking at. Each Starling keeps its own picks.
- A pick saved before this change becomes the starting choice for every Starling, so nothing you already chose is lost.

### Head and body signs: Sun, Moon or Rising

Rooms. Pull request #45.

- The Colours picker in Sky & Room has two new switches, **Head sign** and **Body sign**. Each one lets you dress a Starling's head and body from their Sun, Moon or Rising sign. The head still starts on the Moon sign and the body on the Sun sign.
- The painted room, the Gallery and the Your Starlings strip all follow your picks, and the wardrobe preview names the sign it is showing.
- Your picks stay on this device.
- Rising is only offered when it comes from a birth time. If there is none, that choice is greyed out and labelled "Rising (needs birth time)".

### Island names and keepsakes

Islands. Pull request #44.

- The twelve zodiac islands now have their final names and keepsakes, yet to be discovered.
- Each island now has two seasonal keepsakes, and each pair unlocks a system.
- Tonight's sky in Sky & Room uses the new island names.
- In the southern hemisphere, the little Moon in Tonight's sky is now drawn the way it looks from there: the waxing Moon is lit on the left.
### Tonight's sky in Sky & Room

Sky & Room. Pull request #43.

- Sky & Room has a new **Tonight's sky** line under its heading. It shows a small drawn Moon, the Moon's real phase, and the zodiac season with the island that goes with it, for example "Waxing Crescent Moon. It's Sagittarius season…"
- On a New Moon or Full Moon night the line adds one warm sentence, and the little Moon wears a soft gold halo. With reduced motion on, the halo stays still.
- The phase and season are worked out from the real sky, on your device, with the same astronomy code the natal charts use. Nothing is sent anywhere.
- It reads well in Velvet Plum & Gold and in Moonlit Pearl, where it takes the rose and berry accents of the Your Starlings strip.
- The Coming Soon card about transit quests and keepsakes now says **seasonal** room items, so nothing about it is a race against the clock.

## 13 December 2026

### Wearable Sun-sign outfits with Moon heads

Rooms. Pull request #41.

- Your Starling now wears its **Sun sign's outfit** in the room, with its **Moon sign's head** on top. Any Moon head goes with any Sun outfit, so all 144 pairs work.
- Standing, busy and late each have their own painted outfit. The busy outfits hold the notebook and the late outfits carry a lantern. The head tips a little with each pose, cheerful and wide awake on late nights.
- A soft shadow under the chin and a front collar that tucks the chin in make the head sit snugly on the body, with no gap at the neck.
- Asleep, your Starling curls up in pyjamas in its Sun sign's colour and pattern, with a sleepy, closed-eye Moon head.
- The Colours picker preview shows your Starling wearing the outfit, and the admin gallery shows the same art as the room.
- The older full-body figures with a recoloured robe are gone. Only your own Starling's outfit, head and collar for the current pose load, about 95 to 195 KB.

### Your Starlings strip and the Gallery tab

Starlings. Pull request #40.

- A new **Your Starlings** strip sits under the header in place of the plain name buttons. Each saved Starling has a round painted portrait on a soft glow in their Moon element, their name, their Sun, Moon and Rising glyphs, and a small pill with what they are doing right now.
- One tap on a portrait switches to that Starling. The open Starling has a gold border and an **Open** tag, and a dashed **Hatch Starling** card sits at the end. **Hide** folds the strip away and **Show** brings it back, and the app remembers your choice.
- On a phone the portraits scroll sideways, with a soft fade and a small arrow on the right edge while more Starlings are off screen.
- Sky & Room has a new **Gallery** tab between Room and Shared Sky. Every Starling gets a framed card set in their painted room, their painted Rising charm in the corner, their Big Three, their status line and two buttons: **Enter room** and **Open phone**.
- **Mine** and **Friends** pills switch between your Starlings and the Starlings friends share with your circles. Each friend's Starling has a **Visit room** button, and **Back to the Gallery** brings you back. **+ Hatch new Starling** opens the hatchery.
- Both work in Velvet Plum & Gold and Moonlit Pearl, and with reduced motion on the swipe arrow stays still.

### The Starverse Almanac

Rooms. Pull request #39.

- Every painted room now has a glowing book on the floor, **The Starverse Almanac**. It glows softly in gold and plum and floats a little. Tap or click it, or reach it with Tab and press Enter, to open it.
- The cover flips open into a parchment spread with one planet on each page: Sun, Moon, Rising, Mercury, Venus, Mars, Jupiter, Saturn and Midheaven, each with what it controls for your Starling and a little Starverse lore. Uranus, Neptune and Pluto are marked **Coming soon**.
- Turn pages with Next and Prev, the arrow keys or a swipe, or jump straight to a planet with the 12 glyph tabs. Escape, the close button or a tap outside the book closes it. Phones show one page at a time.
- With reduced motion on, the book stays still and pages change without the flip. The cover and pages load only when you open the book.

### A tidier Colours picker

Colours. Pull request #38.

- The **Aura and charm** shade row is gone. Painted charms keep their own colours and the foot light is always warm gold, so that row no longer changed anything.
- Shade picks you already saved are kept.

### Coming Soon / In Development, and the Starlings name

Coming Soon. Pull request #37.

- The companions now have their official species name, **Starlings**. The hatchery invites you to hatch a Starborn Starling.
- A **Coming Soon / In Development** section sits below the hatchery and the companion cards, in the Velvet Plum & Gold and Moonlit Pearl colours. It lists six ideas taking shape: mini-games with your Starling, exploring planets, room decorating and a cosy shop, a wardrobe and earnable outfits, visiting friends' rooms, and daily transit quests and keepsakes.
- None of those six is in the app yet.

### Their phone looks like a phone

Look & feel. Pull request #36.

- Their phone now looks like a glossy phone from around 2009: a status bar, a glossy top bar with a **Home** pill, glossy app icons with badges, a glass dock and a **glide to wake** bar on the lock screen. Nothing copies a real phone maker.
- Two phone themes, **Dark Pink** (the default) and **Teal**, chosen in the phone's new **Settings** screen. One theme covers the whole phone, and the phone stays a dark device in both app modes.
- Notes, Calendar, Photos, Wallet and StarFeed keep all their content with a new look: a parchment calendar header, printed photos, a stitched leather wallet card and posts with letter avatars.
- New icons on the home screen open the diary, the goal and Sky & Room, and the dock starts a call. Tap, click, Enter or a drag along the bar wakes the phone.

### Painted storybook charms, held items and Sun-sign outfits

Companion. Pull request #35.

- All **36 Rising charms** are now hand-painted. The charm floating by the companion's raised palm is the painted one, balanced on its own centre, and the Colours picker shows painted icons too.
- Some status lines now put a painted item in the companion's free hand: a **warm mug** on the step at the tide, a **lantern** while listening to the weather, and the **star-phone** while telling the day to a friend. Older saved status lines still work.
- The Colours picker shows the companion's painted **Sun-sign outfit** as a wardrobe preview. The room keeps the full-body hooded companions.
- Every new picture loads only when it is needed, so the room opens just as fast.

### Velvet Plum & Gold, and Moonlit Pearl

Look & feel. Pull request #34.

- Dark mode, the default, is now **Velvet Plum & Gold**: a deep plum night with gold line-work. The selected pill, such as the companion you are looking at, is a plum fill with a gold border.
- Light mode is now **Moonlit Pearl**: a soft lavender-white day with antique gold, in place of the warm paper look.
- The Shared Sky globe, the hatchery egg, the companion sigil, the tab icon, the Privacy page, the Changelog and the private admin view all follow the new colours.
- Phone browsers with Force Dark Mode (Samsung Internet) no longer re-invert the Light theme into a muddy brown. Each theme now tells the browser to leave its colours alone, and the browser's address-bar colour changes with the theme.

### Visits

Phase 5A. Pull request #31.

- From a friend's pin on Shared Sky, the card offers a visit to that companion's room. The button uses their name.
- The room follows that companion's Venus sign. Their look follows the Sun, Moon and Rising on the shared card, in the usual shades and charm for those signs.
- One line is chosen from how the two charts sit together. The same day keeps the same line.
- Their diary, mood, status and goal are not shown. Those stay on their own device. The visit sends nothing new.
- **Back to the Shared Sky** leaves the room. Leaving early changes nothing.
- If that room is not on the Shared Sky right now, Shared Sky says so.

### A field that needs another look

Hatchery. Pull request #30.

- A hatchery field marked invalid keeps its border and turns that border ember, so it is easier to see which one to fix.
- The README now describes the shipped app, including Friends calling the same-origin server, Shared Sky and the crescent. The unused seal colour token was removed.

### Full-length companions, in a room of their own

Sky & Room. Pull request #28.

- 48 full-body, hood-up companion sprites: standing, busy, late and asleep, for each of the 12 Moon signs.
- Live Sun-element robe tinting for standing, busy and late: fire red, water teal, air indigo, and the painted sage for earth.
- Asleep, the plain pyjamas take the Sun element's colour and the Sun sign's pattern as a live masked overlay, giving 144 Sun × Moon combinations. The Moon's pattern is never used.
- 12 bespoke layered Venus-sign rooms, each with a live sky in its own window and foreground props in front of the companion.
- The Rising charm floats beside the companion's shoulder. The wall paint swatches were removed, because the rooms are fully painted.
- Per-player lazy loading: only the player's Venus room (two layers) and their Moon's current pose and mask are fetched. Other poses load when the pose changes, and the Sun pyjama tile only when asleep.
- The old 3D head pilot and the legacy room and head art are retired. The Shared Sky 3D crescent is kept.

### An optional place in the Starborn gallery

Sharing. Pull request #27.

- When you share a companion, you can tick **Show in the Starborn gallery**. It stays off unless you tick it.
- The Starborn team can see that companion's name, signs and art. Untick it, or delete the shared card, and it leaves the gallery straight away.
- There is no public gallery. Only the Starborn team can see it, through a private admin view protected by Cloudflare Access.
- The same day, the team gained that private admin view of shared cards, so a card that breaks the rules can be hidden from the gallery or removed. Every look and every hide, restore or delete is logged in an audit log.
- The Privacy page gained a "The Starborn gallery" section, and the share dialog says the Starborn team can see shared cards, to keep things safe.

### A midnight cosmic-blue night sky

Look & feel. Pull request #26.

- Dark mode is a deep midnight cosmic blue (#080d1f), replacing the old forest green. The warm parchment light theme is unchanged.
- The Shared Sky globe, the hatchery egg orb and the companion sigil use the new blue, and the Privacy page and the favicon background match it.
- The browser tab title reads **Starborn Companion**.

### Painted rooms for every sign

Sky & Room. Pull requests #24 and #25.

- Every sign has a painted room, and a painted companion to stand in it.
- The flat figure wears the charm you chose, and a warm gold hoop at the feet.
- The moon's rim light is softer, so it no longer washes a pale halo over a figure.
- Scorpio's head placement and rug were adjusted. Later the same day, the full-length figures took over from the head portraits.

### A crescent under the Shared Sky

Phase 4C. Pull request #23.

- A crescent moon sits under the globe. It is decoration. It is not a birth place.
- In 3D it is a small sculpture. A still picture stands in when the model is slow or missing, when data saver is on, in Flat view, and in a browser without 3D.
- Flat view pins and their labels are easier to tap. In light mode the globe is parchment.

## 12 December 2026

### Friends

Phase 4B, on the Phase 4A server. Pull requests #16, #17, #18, #19, #20 and #21.

- Friends is off for every companion until you turn it on, one at a time, after a preview of the card that will be saved.
- A circle is private and joined with an invite code. You get a recovery code, so you can still delete a shared card if this browser's data is cleared.
- Shared companions can show on Shared Sky as birth-place pins. The Friends screen can include a "Today in the circle" note.
- Rising and Midheaven go out as signs only. Birth date and birth time are not sent. The Privacy page says what stays here and what a circle can see.
- If sharing says Starborn has updated, reload the page, then try again.
- After you remove someone, the circle count stays true. Delete circle asks you to confirm, and that action is set apart. While that prompt is open there is one Rotate button. Friend pins have their own colour in the Shared Sky legend.
- The friends server is what a circle calls. A plain static copy of the site still hatches companions. Sharing then says it is not available, and everything else still works.

### The first painted rooms

Sky & Room. Pull request #15.

- Painted rooms began with Taurus and Pisces, each with a 3D head.
- The next day the rooms covered every sign, and those heads were retired in favour of the full-length figures.

### Colours, charms, head and body

Sky & Room. Pull requests #13 and #14.

- **Colours** lets you pick a shade for each element in their chart. There are three shades to an element. Your choices stay on this device.
- A charm follows the Rising sign. Any of the 36 charms can be chosen.
- The head can be a crest or the sign's animal. The body can wear the sign's outfit, or stay the element colour. Sagittarius has a horse's head. Gemini has the twins.
- While Colours is open, the room moves in close. On a wide screen the room stays put as the page scrolls.

### Call

Phase 3C. Pull request #10.

- Call is a scripted conversation on this device. There is no language-model chat and no key.
- How they speak follows their Mercury: the pace, the greeting, the sign-off.
- You can talk with the browser's own speech, or type. If speech is not there, or the microphone stays off, the call carries on typed.

### Sky & Room

Phase 3B. Pull requests #7, #8 and #9.

- Their room, and Shared Sky: a globe of birth places. A pin is where a companion was born, not where anyone is now.
- Gold lines join companions on this device whose charts get on, including when the birth places sit on opposite sides of the globe.
- The status line chooses the pose. A busy hour holds a notebook. When they are out, the room is shown without them.
- The afternoon has two ways of being at home to draw from.

### Their phone

Phase 3A. Pull request #5.

- Their own phone: a lock screen, a home screen, Notes, Calendar, Photos, Wallet and StarFeed.
- It is worked out on this device. Star-shards in the Wallet have no real value, there is no shop, and cheering never changes the balance.

### The week, tightened

Phase 2. Pull requests #3 and #6.

- Diary lines vary more from day to day. Gossip, when two companions on this device have something to say, is in the owner's voice, and the same day's note is not repeated.
- When a goal finishes, the card says "That's done" and holds the new goal at its start, so the handover does not spill.
- The goal title uses a sentence capital, and only that.

## 11 December 2026

### A week of their own

Phase 2. Landed in this repository on 11 December 2026.

- Open the page again and the diary has the days since you last opened them: island life, and a goal note when the sky actually pushed the work.
- Two companions on this device may include a bit of gossip. The status line is whatever this hour is.
- The week shows the latest days in full and folds the earlier ones. A return never replays more than 120 exact days. Anything older is one quiet summary line.
- Cheer them on is optional, once a day. Skipping it changes nothing. When the fourth milestone lands, that goal is done, there is a small celebration, and they pick up the next goal.

### The hatchery

Phase 1. The first commit in this repository, 11 December 2026.

- Name them, leave the birth moment on Right now or pick another clock time, and choose a city or type a latitude and longitude. Hatch.
- The chart is cast in the browser from the real sky: Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Rising and Midheaven. The place sets the horizon, including that zone's daylight-saving rules.
- Straight away: a natal chart, a portrait, a house style, a life goal with its first milestone, today's mood, and one text that says why they wrote.
- When Mercury is retrograde, the text arrives scrambled, and the page says so. The chart itself does not change.
- You can hatch more than one. They stay in this browser. Light and dark, phones first. The page says they are a character.

## Not in the app yet

On 13 December 2026 the Phase 5 plan (pull request #29, documentation only) named two later parts, after Visits: choosing and placing extra things in a room, then a chat that uses a language model. Neither is in this build. Accounts, a shop and family mode are not started.
