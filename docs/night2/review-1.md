# Review of task 1: tour and phone map

Helper A tests what is on `night2-1-tour` against section 1 of [NIGHT-PLAN-2.md](../NIGHT-PLAN-2.md) and writes the problems down here. The main session fixes them on `night2-1-tour`.

How bad: **high** (breaks something or misses what was asked), **middle** (people see it), **low** (small, or only in rare cases). State: **open**, **fixed** (by the main session), **seen fixed** (tested again here).

| No. | How bad | Where | What happens | How to see it | Suggested fix | State |
|---|---|---|---|---|---|---|
| 1 | middle | site/tour.css `.tour { overflow: hidden }` | Safari's engine: the welcome card doesn't slide in. It is there at once, flies out over the top of the window and jumps back. `showModal()` makes WebKit scroll the focused button into view a moment later, and the button is still below the window: the dialog itself scrolls | WebKit, phone, start the tour: `scrollTop` of `#tour` is 501 for the first frames | `overflow: clip`: a clipped box can't be scrolled. Tried, works | fixed |
| 2 | high | site/js/tour/pictures.js `mark(marks, parent)` | iPhone, step 4: the boxes "Tap once" and "Tap twice" never light up. The function has the name of Stage's own `mark(i, ms)` and replaces it | tour from pictures, step 4, next to the live one | another name for the one in pictures.js | fixed |
| 3 | low | site/photos.js `loaded()`, with site/js/tour/pictures.js `img()` | iPhone: after the tour all of it stays in memory (34 pictures, 133 MB when decoded) until the next page is drawn. photos.js keeps every picture of the page that was loaded "at hand", also the tour's copies of the logo and the buttons, and with them the whole dialog they are in | take the tour, end it, heap snapshot: `#tour` is held by `atHand` | in `finish()` of tour.js empty the dialog (`dlg.replaceChildren()` is not enough: also take the pictures out of their parents), or let `loaded()` skip pictures inside `#tour` | open |
| 4 | low | scripts/render_tour.mjs (`reducedMotion: "reduce"`) | iPhone, step 6: on the picture of the menu "Weather effects" and "Animations" are off, while the text says "Here you can turn snow and animations off". The live tour shows them on | step 6 from pictures next to the live tour with motion | switch both on in the menu before its picture is taken | open |

## Areas

- [ ] 1. WebKit: runs here (WebKitGTK 2.52 from Ubuntu's own packages), see scripts/test_tour_webkit_browser.mjs
- [ ] 2. Section 1 of the plan, line by line
- [ ] 3. Everything as the person had it
- [ ] 4. The phone map outside the tour
- [ ] 5. Code review
- [ ] 6. scripts/test_tour_pictures_browser.mjs
