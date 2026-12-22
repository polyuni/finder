# Port checklist: new design → live site

Source of truth: `design/static.html` (copied from the design artifact,
sha256 `0c1d6df1…7d73`, because it was not in the repo yet).
`design/design-sheet.html` is not in the repo either. Its fallback artifact
is a multi-frame canvas, not one HTML file, so it was not used here; the
shared components come from section 3 of `static.html`.

## How this was made

```bash
node tools/split-static.mjs      # design/static.html -> design/parts/<section>.html/.css
node tools/port-diff.mjs --md    # this table (counts go to stderr)
node tools/port-diff.mjs --verbose > design/port-diff.txt   # every finding
```

- `tools/port-map.mjs` pairs each static selector with its live selector.
- The script compares declarations from `design/parts/*.css` with
  `site/css/tokens.css` + `site/style.css`. Desktop rules are checked on
  their own. Phone rules are checked as `.P` rules against live
  `max-width:760px` rules. Old live alias variables (`--s1`, `--gr` …) are
  resolved to the design names first.
- **identical**: every static declaration has the same live value, and the
  live code adds no extra visual declarations.
  **differs**: anything else, including a live value that is unset or a
  live class that the markup never emits.
  **missing**: no live counterpart for any of the static selectors.
- Limits: this is a static CSS comparison, not a rendered one. Specificity,
  element defaults and inline styles are not evaluated. Markup is checked
  only for whether the live class is emitted by `index.html` or the JS
  templates. Function names come from grep and are approximate.

## Checklist

| Done | Section | Component | Static classes | Live file / function | Status | First finding |
|---|---|---|---|---|---|---|
| [x] | tokens | Color + size tokens | `:root, body, body[data-mode=light]` | site/css/tokens.css | **identical** |  |
| [x] | shared-components | Base: icons + utilities | `.i .mu .row .cg` | site/style.css (top) | **differs** | desktop .i -> .i: width: 18px (live: 20px); height: 18px (live: 20px); stroke-width: 2 (live: 1.8) |
| [x] | shared-components | Button (+ Directions) | `.btn .btn.sm .btn.acc .btn.dir .btn.ghost .btn.sq` | app.js cardBtns(), route() | **differs** | desktop .btn -> .btn: gap: 8px (live: 9px); height: var(--control-h) (live: unset); flex: none (live: unset); … |
| [x] | shared-components | Chip | `.chip .chip.sel .chip.onp .chip.cnt` | app.js fchips(), tri() | **differs** | desktop .chip -> .chip: gap: 5px (live: 8px); height: 28px (live: 38px); padding: 0 11px (live: 0 14px); borde… |
| [x] | shared-components | Notice pill | `.notice` | app.js wknote(), stale() | **identical** |  |
| [x] | shared-components | Card + photo | `.card .img .img .tl` | app.js card() | **differs** | desktop .card -> .card: text-align: left (live: unset); cursor: pointer (live: unset) |
| [x] | shared-components | Favorite heart (round button) | `.rb .rb.on .i` | app.js heart(), saveBtn() | **differs** | desktop .rb -> .heart: display: flex (live: grid); align-items: center (live: unset); justify-content: center … |
| [x] | shared-components | Meter bar | `.bar .bar i` | app.js meter(), bar() | **differs** | desktop .bar i -> .meter i: display: block (live: unset); height: 100% (live: unset); background: var(--accent… |
| [x] | shared-components | Rating stars | `.stars .stars .i .stars .o .stars::after .rate` | app.js stars(), rate2() | **differs** | desktop .stars -> .stars: font-size: 14px (live: unset); font-weight: 800 (live: unset) |
| [x] | shared-components | Campus box + sort control + filter tile | `.box .sort .ft .dv` | app.js ctlHead() | **differs** | desktop .box -> .ctl2 .campcard: gap: 10px (live: 12px); width: 320px (live: auto); flex: none (live: 0 0 320p… |
| [x] | shared-components | Segmented pill | `.seg .seg button .seg button[aria-pressed=true]` | app.js avgOf() trends view (.seg2), .seg3 on map | **differs** | desktop .seg -> .trendsv .seg2: display: flex (live: grid); gap: 2px (live: 4px); background: var(--surface-2)… |
| [x] | shared-components | Underline tabs | `.ut .ut button .ut button[aria-pressed=true] .ut.s .ut.s button` | app.js mprev() (.vsw), trends (.tswitch) | **differs** | desktop .ut -> .vsw: padding: unset (live: 0); border-radius: unset (live: 0); background: unset (live: none);… |
| [x] | shared-components | Section title | `.st .st h2` | app.js roomsNow() (#main .head) | **differs** | desktop .st h2 -> #hero.tall~#main .head h2: margin: 0 (live: unset); letter-spacing: unset (live: -.02em) |
| [x] | shared-components | Today control (date/time + location) | `.today .today .tb .today .tb.off .today .ld .today .mn` | index.html .tools, app.js tchip(), topChips() | **differs** | desktop .today -> .tools: flex: none (live: unset); box-shadow: unset (live: none) |
| [x] | shared-components | Header row (desktop top bar) | `.top .brand .logo .tabs .tabs a .tabs a[aria-current]` | index.html header#nav, nav#tabs | **differs** | desktop .top -> .nav: position: sticky (live: unset); top: 0 (live: unset); z-index: 10 (live: unset); display… |
| [x] | shared-components | Phone header | `.phd .phd .logo` | index.html header#nav (phone media) | **differs** | phone .phd -> .nav: position: sticky (live: unset); top: 0 (live: unset); z-index: 10 (live: unset); display: … |
| [x] | shared-components | Notification bell + popover | `.bell .bell b .ntf .ntf .pv .pvh .nti .nti .ic .nti .nd .nti .nb` | index.html #ntf, app.js wknote()/stale() | **differs** | desktop .bell -> .tools .bell: display: none (live: flex); color: unset (live: var(--text)) |
| [x] | shared-components | Page header row (title + controls) | `.head .head .ht .head .hi .head h1 .head .hs .head .ctl` | app.js ctlHead() | **differs** | desktop .head -> .ctl2: display: grid (live: unset); grid-template-columns: auto 1fr auto (live: minmax(0,1fr)… |
| [x] | shared-components | Popup (building / study place / dish) | `.ov .pop .pop>.img .pop .ph-h .pop .x .pop .act .pop .sec` | app.js openSheet(), DETAIL, pfoot() | **differs** | missing: .ov |
| [x] | shared-components | Popup pieces (tiles, panels, sparkline) | `.tiles .tile .big .gk .cap .pnl .spk` | app.js DETAIL, gk(), spark(), lchart() | **differs** | missing: .tiles |
| [x] | shared-components | Phone nav (bottom bar) | `.nav .nav a .nav a .i .nav a[aria-current] .nav a[aria-current] .i` | index.html nav#tabs (phone media) | **differs** | phone .nav -> .tabs: flex: none (live: unset); position: relative (live: fixed); z-index: 15 (live: unset); pa… |
| [x] | main | Hero + search (ask) | `.hero .hero>.img .hero h1 .hero p .ask .ask small .ask input .go` | index.html #hero, .ask | **differs** | desktop .hero -> #hero.tall: position: relative (live: unset); margin: 0 24px (live: 94px 24px 0); overflow: h… |
| [x] | main | Summary cards | `.sum .sum .card .sum h3 .sum p` | app.js roomsNow(), tile() | **differs** | desktop .sum .card -> .now a: display: flex (live: block); flex-direction: column (live: unset); overflow: hid… |
| [x] | main | Best place right now (big card + grid) | `.best .best .big-c .best .big-c .img .best .big-c h4` | app.js roomsNow() (.duo), card(big) | **differs** | desktop .best -> .duo: grid-template-columns: 1.5fr 1fr 1fr (live: 1.5fr 2fr) |
| [x] | main | Campus band (time slider + map) | `.band .band h2 .band p .slider .band .mapbox .grd .lg` | app.js bandHtml(), bandPaint() | **differs** | desktop .band -> .band: display: grid (live: flex); grid-template-columns: 1fr 1.3fr (live: unset); gap: 28px … |
| [x] | main | Footer | `.foot .foot h2 .foot a` | index.html footer#foot | **differs** | desktop .foot -> footer: margin-top: 56px (live: unset); padding: 32px 24px 40px (live: 64px 0 54px); border-t… |
| [x] | map | Map canvas + buildings | `.map .bk .map .w` | app.js paintMap(), map3d.js | **differs** | desktop .map -> .mapv: position: absolute (live: fixed); color: unset (live: var(--text)) |
| [x] | map | Map pins (building labels) | `.pin .pin.g .pin.a .pin.r .pin.on` | app.js drawPins(), placePins() | **differs** | desktop .pin -> #pins .pin .b: position: absolute (live: unset); z-index: 2 (live: unset); transform: translat… |
| [x] | map | Map zoom controls | `.mctl .mctl button` | app.js FIG markup (.mzoom) | **differs** | desktop .mctl -> .mzoom: right: 16px (live: 28px); bottom: 16px (live: 28px); z-index: 3 (live: 6); display: f… |
| [x] | map | Desktop map panel + edge handle | `.mp .hdl .seg.sq3 .seg.sq3 button` | app.js FIG markup (.mside, .mhide) | **differs** | desktop .mp -> .mside: left: 16px (live: 28px); top: 84px (live: 92px); bottom: 16px (live: 28px); width: 400p… |
| [x] | map | Campus picker in panel | `.cps .cps button .cps [aria-pressed=true] .cps .th` | app.js FIG markup (.camp) | **differs** | desktop .cps button -> .camp button: display: flex (live: unset); flex-direction: column (live: unset); align-… |
| [x] | map | Nearest card in panel | `.nr .nr .hi .nr b .nr small` | app.js reMapList() (.mnear) | **differs** | desktop .nr .hi -> .mnear .sic: display: flex (live: grid); align-items: center (live: unset); justify-content… |
| [x] | map | List rows in panel | `.lr .lr .th .lr b .lr small .lr .bar` | app.js reMapList(), li() | **differs** | desktop .lr -> .mlist .li: display: flex (live: unset); align-items: center (live: unset); gap: 12px (live: un… |
| [x] | map | Expanded building card | `.xc .xc .act .xc .act .btn` | app.js xcard(), cardBtns() | **differs** | missing: .xc |
| [x] | map | Map bottom bar (phone sheet + handle) | `.shp .tab .dock .hp` | app.js FIG markup, pick() | **differs** | phone .shp -> .mside: bottom: 73px (live: calc(72px + env(safe-area-inset-bottom))); top: 300px (live: auto); … |
| [x] | map | Map popup (phone) | `.pop .pop .ph-h .pop h3 .pop .x` | app.js pick() (#bsheet.mpop) | **differs** | phone .pop -> #bsheet.mpop .mpop: position: relative (live: unset); width: 100% (live: unset); max-height: 92%… |
| [x] | study | Study grid / list | `.grid .list` | app.js studyBase(), card() | **differs** | desktop .grid -> .grid: grid-template-columns: repeat(4,minmax(0,1fr)) (live: repeat(auto-fill,minmax(min(270p… |
| [x] | study | Study place card (free-floating, no box) | `.pc .pc .img .pc .pb .pc h4 .pc .m .pc .f .pc .rb` | app.js card() | **differs** | desktop .pc -> .card: background: none (live: var(--surface)); border: 0 (live: 1px solid var(--border)); bord… |
| [x] | classrooms | Building card with room timelines | `.rm .rm .bh .rm .bh .th .rm h3 .rm .bh small .tlr .trk .trk i .tlr .u` | app.js roomsNow(), RSORT, bar(), row() | **differs** | desktop .rm -> .bld: cursor: pointer (live: unset); border-radius: unset (live: var(--radius-lg)); background:… |
| [x] | classrooms | Room tiles in building popup | `.rg .rc .rc small` | app.js DETAIL (.rl2) | **differs** | desktop .rc -> .pd .rl2 li: display: flex (live: grid); flex-direction: column (live: unset); gap: 6px (live: … |
| [x] | mensa | Dish card | `.dc .db .dc h4 .dc .r1 .ml .sep .wk .dc .ds .dc .fo .price .chip.tag` | app.js dcard(), mensa.js card() | **differs** | phone .dc .db -> .dc .db: padding: 10px 6px 6px (live: 8px 6px 6px); gap: 7px (live: 5px) |
| [x] | mensa | Mensas view header | `.mh .mh .th .mh h3 .mh small` | app.js mprev(), mensa.js oneHead() | **differs** | desktop .mh .th -> .mh>img: background: radial-gradient(circle at 30% 30%,var(--accent)0 18%,transparent 19%),… |
| [x] | mensa | Dish popup (price tiles, history, when) | `.prc .prc>div .prc small .prc b .prc .on .when .hist .prow` | app.js DETAIL (.prc), mensa.js dishHtml() | **differs** | desktop .hist -> .hist: gap: 4px (live: 5px) |
| [x] | trends | Trends page title | `.trh .trh .tl1 .trh .tl1>.i .trh h1` | app.js trendTop() | **ported** | see section 6 port notes |
| [x] | trends | Numbered section headers | `.sh .sh h2 .sh .n` | app.js trends sections (.head) | **ported** | see section 6 port notes |
| [x] | trends | Stats (label + big number) | `.wt .wt small .wt b` | app.js tstat() | **ported** | see section 6 port notes |
| [x] | trends | Now / big number / certainty | `.now .l .huge .cert .pq` | app.js trendDay(), cert() | **ported** | see section 6 port notes |
| [x] | trends | Graphs (line chart) | `.chart .chart svg .chart .ax` | app.js lchart() | **ported** | see section 6 port notes |
| [x] | trends | Go-now cards (best pick) | `.go3 .gc .gc.best-p .bp .gc .bt .pct` | app.js goNow(), goCard() | **ported** | see section 6 port notes |
| [x] | trends | Week heat map | `.hm .hm .d>i .hm .td>i .hm .fc>i` | app.js weekGrid(), cell() | **ported** | see section 6 port notes |
| [x] | trends | Calmest day + hours/days bars | `.calm .hrs .days` | app.js calmestDay() | **ported** | see section 6 port notes |
| [x] | trends | Legend / scale | `.lgd .scale .sw` | app.js legend() | **ported** | see section 6 port notes |

## Section 1 port notes (tokens + shared components)

Ported into the last section of `site/style.css` ("SHARED COMPONENTS").
Not ported, or ported differently:

- `.row` (flex utility): the live `.row` is the classroom timeline row, so the
  name clashes. Left as is. `.cr` (danger text) clashes with the footer
  `.cr` block, so it is not added.
- Header (`.top`, `.phd`): kept `position: fixed` (the page is not a flex
  column) but drawn as the full-width blurred band at the top. Blur sits on
  `.nav::before`, so the header is not the containing block of the fixed
  phone nav. z-index stays 30 (other fixed layers depend on it).
- Phone nav (`.nav`): kept `position: fixed` at the bottom, same reason.
- `.ft` was mapped to `.fbtn3` (Filters button); the real fav tile is
  `.ctl2 .sortpill .fh`, which now matches `.ft`. `.fbtn3` keeps the ghost look.
- `.today .mn` was mapped to `.tools .tdiv` (the divider = `.dv`); the menu
  button `.tools .tool` already matches `.mn`.
- Popup `.sec` wrappers: not added to the DETAIL templates; spacing comes
  from `.pd > *` side margins instead. The popup X keeps the live
  `padding + background-clip` trick instead of an inner `<span>`.
- Popup X on desktop sits over the photo (photo comes first, as in the
  design); on phones the title row comes first and is level with the X.
- `.pnl.bd`, `.pnl svg.ch`, `.pnl .ax`, `.feats`, `.li`: no live markup yet
  (left for the sections that use them).
- Card photo height 200px is applied on desktop only; phone card size is left
  to the Study section port.
- Shadows use `var(--shadow)` instead of the design's rgba values (no
  hard-coded colors); the side-popup backdrop uses `--overlay` at 55%.

## Section 2 port notes (Mensa)

Lives in part 2 ("Mensa") of `site/style.css`. The old `.dcard` rules are gone;
the card is `.card.dc`. On purpose not like the design:

- Card order is mensa, counter, name, tags, price, rating, description (as
  asked), so the diet tags sit under the name and not on the photo.
- Phone card is more compact (photo 104px, smaller gaps, mensa on its own line)
  to show more dishes; the description is hidden there, as in the design.
- `.mh .th` shows the real building picture instead of the placeholder gradient.
- `.hist` and `.prow` have CSS in the design but no markup, so there is nothing
  to port (`.hist` in the live CSS is an older chart).
- "When it’s on" has the new look but stays hidden until dishes get `d.when`
  (`TODO(data)` in app.js).
- Not used by the app any more: `mprev()` in app.js; `card()`, `oneHead()` and
  `dishHtml()` in mensa.js. Left as they are.

**Count:** missing 2 · differs 48 · identical 2

## Section 3 port notes (Map)

Lives in part 3 ("Map") of `site/style.css`, scoped under `#mv` / `#bsheet`
so it wins over the older map rounds. Markup changes are in `V.map`
(`.msin` scroll body, `.mdock` slim bar), `li()` (right arrow) and `xcard()`
(`.xph` + `.bd`, `.tiles`, `.feats`).

- `.mapv` stays `position: fixed` (full-screen view); the design's `absolute`
  only fits its frame. `.map .gr/.w/.bk` are the mockup's fake map; the live
  map is the 3D model, so they are not ported.
- Phone sheet: the title bar (`.dock` -> `.mdock`) is shown in both states,
  so the handle (`.hp`) never moves; the design's top-edge `.tab` is not used.
- Phone popup: title row first, X level with it, like the live study popup
  (`.pd`), not the design's photo-first order.
- Dishes/Mensas `.seg` buttons are 30px so the switch is as tall as the 40px
  sort control next to it.
- Selected pins: `--accent` / `--on-accent` (design: `--text` / `--bg`), so
  they light up instead of turning black.
- Expanded card: the list of places inside scrolls after 236px.
- Labels: `placePins()` keeps the live marker's box first; labels try small
  shifts (16px up, 30% sideways) before larger ones, then shrink to a dot.

## Sections 4 + 5 port notes (Study places, Classrooms)

Lives in parts 4 and 5 of `site/style.css`. Markup changes are in `card()`
(`.pc` class, `.pb` text block, `noLive()`), `R.rooms` (legend), `roomTile()`
(building popup) and `noneBtns()` (empty states). On purpose not like the design:

- `.grid` is 4 columns from 1000px (3 between 761 and 999px), scoped to grids of
  study cards (`.grid:has(>.pc)`) so the Mensa grid is untouched.
- Card without live data (no design frame for it): opening hours today, seats,
  and a quiet "No live data" pill in place of the bar. A card whose count is
  missing at the picked time hides the empty bar too.
- `.list` was mapped to `.rlist`, but the live `.rlist` is the popup list; the
  classroom list is the `section.bld` sequence, so the 16px / 8px gap goes there.
- Classroom rows keep the heart as a 5th `auto` column; the room name still opens
  the room popup, the rest of the card opens the building popup. Free blocks are
  all `--accent` (design), so the legend is just Free / Booked.
- Room tiles: the bar is the share of the rest of the day (now to closing) the
  room is free; tone green / amber (free later) / red (booked).
- Phone popup is sized to its content (max 92dvh) instead of filling the screen,
  so sparse buildings stay small and the page above closes it on tap.

## Section 6 port notes (Trends)

Lives in part 6 of `site/style.css` and the Trends part of `site/app.js`
(`site/trends.js` is not imported by any page, so nothing was ported there).
On purpose not like the design:

- The first section's tabs are Trends / Prediction (live feature) instead of
  Yesterday / Today / Tomorrow; the day comes from the Today control.
- Past days and today are solid, days ahead hatched. Study places show what was
  counted in the last two weeks ("past" in forecast.json), older weeks the usual level.
- Phone: Mon-Fri in "This week" and "Calmest day"; the menu at the top right has
  a switch for the weekend.
- Phone, "Calmest day": number next to the name, certainty below, hour bars scaled to
  the busiest hour.
- The filter button stays (desktop: with word, phone: only the symbol).
- Graph: solid line and area up to now, dashed line with a lighter area after
  it; the marker is at the Today control's time, the muted line is the usual level.
  Today's line is `--accent` (was `--link`), like in the design.
- Heat colors are `.q1`-`.q5` (design `.c1`-`.c5`; `.c1`/`.c4` are the campus
  pictures live). Classrooms: one row for each building, Mon-Fri.
- "Certainty" shows "–" until forecast.json has a percentage (TODO(data) at
  `certainty()`); next to it: how many past days the level comes from.

## Section 7 port notes (Main page)

Lives in part 7 of `site/style.css`; markup in `V.home`, `card()` and
`bandHtml()` (app.js). On purpose not like the design:

- The hero photo fills the width and runs under the top bar (no framed card);
  title and search start where the cards start.
- `#hero.tall` does not clip (`overflow: hidden`): the search results open below
  the search bar and would be cut off.
- Phone search bar: one row as in the design, without the first magnifier (the
  round button already shows it), so both fields fit.
- Study cards everywhere: the walking time is on the right of the text line, not on
  the photo; no update time next to "% full"; bigger bar and taller photo.
- The big card shows today in 2-hour bars (`dayBars()`): full = measured, hatched =
  forecast. It has no buttons; lunch comes before the classrooms.
- The campus picture is the live 3D model. Tracked buildings go from
  green to orange to red (`heat3()` in app.js), red from 80%, the "full" level used
  everywhere else. There is no legend.
- The time slider is the shared slider (`.sl`), not the design's thin `.slider`.
- Footer: the grid is on `footer .wrap`; the 56px / 40px above it is the bottom
  padding of `.view`. The credits and data sources keep their full text.
- Empty lists: "Reset to now" (`resetBtn()`) shows only when another day or time
  is picked; at the start time an empty list is left out, as before.
