# Browser vs phone: what's different (19/12/2026)

Checked on main at `019237e` (after PR 143). Desktop = 1440 × 900 browser window. Phone = 390 × 844 touch screen. Same test Starling, clock pinned to 14/12/2026. Ruby's own desktop shot (dark mode) is the browser reference. My shots happened to load in light mode; the layout is the same in both.

Nothing in the app was changed for this note.

## Side by side

| | Desktop browser | Phone |
|---|---|---|
| Home (first screen) | ![](browser-vs-phone/desktop-home.jpg) | ![](browser-vs-phone/phone-home.jpg) |
| Islands map | ![](browser-vs-phone/desktop-islands.jpg) | ![](browser-vs-phone/phone-islands.jpg) |
| Mount Basquiat walk | ![](browser-vs-phone/desktop-walk.jpg) | ![](browser-vs-phone/phone-walk.jpg) |

Ruby's reference: ![](browser-vs-phone/ruby-desktop-reference.jpg)

## The differences

1. **Layout.** Both are one single column. Desktop just makes the column wider (about 1120 px, centred), with empty space either side. Nothing uses the extra width: the diary, chart, Starlings and phone all sit below the room, the same order as on the phone.
2. **Room scene size.** Desktop: the room is about 1080 × 810 px, taller than the window, so on a laptop you see only the top of the room and have to scroll to reach anything else. Phone: about 320 × 240 px, so the room and the start of the Islands card fit on the first screen.
3. **Picture cards (Room, Gallery, Shared Sky).** Same three-across row on both. On desktop each card is about 360 px wide with a small 56 px picture in the middle, so they look empty. On the phone they are about 110 px wide and the pictures fill them.
4. **Islands button.** A full-width bar under the cards on both. On desktop it is a very long, thin bar with only a word in it, and it has no picture, unlike the three cards above it.
5. **Tonight's Sky strip.** One line on desktop. Wraps onto two lines on the phone, next to the Flat view button.
6. **Top bar.** Same on both: logo, name, and the Light/Dark mode button. On desktop the line under it spans the whole column; nothing else (no nav) lives up there.
7. **Phone button ("Vesper's Phone").** A floating pill at the bottom centre on both, tucking away on scroll down. On desktop it sits on top of the room art (over the Starling's face in the room shot). On the phone it sits over the Islands card text on the first screen.
8. **Islands map.** Desktop: 2 × 2 grid of the four regions, map about 760 px wide, with blank space both sides. Phone: the four regions stack in one tall column. On desktop the page also scrolls down when the map opens, so the top of the map is cut off.
9. **Walks.** Both open full screen. Desktop shows the touch joystick too, even with a mouse, and a wide flat ground plane fills most of the view. Phone shows a narrower, closer view with the joystick in the lower left.
10. **Walk hints.** Desktop: "Drag to walk · WASD or arrows · Trail →". Phone: "Drag to walk · Trail →" (no keyboard words, from PR 141).

## Proposed change: sidebars on desktop (Ruby, 19/12)

Ruby asked to "use sidebars for desktop". Proposal, not built yet:

- **From about 1000 px wide**, move the navigation into a **left sidebar** that stays in place while you scroll: Tonight's Sky strip at the top, then Room, Gallery, Shared Sky and Islands as a vertical list of picture buttons (Islands gets a picture too), then Flat view and Light/Dark mode.
- The main area on the right shows the chosen view. Cap the room scene height to the window (for example `max-height: calc(100vh - 160px)`) so the whole room fits without scrolling.
- Optional second step: a **right sidebar** for the Starling's day (diary, goal, Your Starlings) so desktop uses the empty space at the sides instead of one long column.
- The Phone pill moves into the sidebar as a "Vesper's Phone" button, so it no longer covers the room art.
- **Phone stays exactly as it is.** All of this sits behind a `min-width` media query; below that width nothing changes.

Say "go" on this note's PR to merge it, and tell me if you want the sidebar built next (left only, or left and right).

## Built: desktop sidebar (PR below, 19/12/2026)

Ruby said "yes different layout for desktop". From 1000 px wide: sticky left sidebar with Tonight's Sky, Flat view, Room, Gallery, Shared Sky and Islands (Islands now has a picture there too), the room sized to fit the window, and the Phone pill at the bottom of the sidebar. Under 1000 px nothing changes.

![](browser-vs-phone/sidebar-desktop-1440.jpg)
![](browser-vs-phone/sidebar-desktop-1100-islands.jpg)
