# Code that nothing seems to use

Found in December 2026, nothing here was deleted. "Yes" means: no page, script, test or workflow can reach it. "With its test" means: only a test still uses it, so both go together. "Unsure" means: look first, the reason is given.

How it was found: from what the pages load, following every import and every use of a name; for the CSS also about 1400 saved pages (every page and popup, phone and desktop, light and dark). Names put together in code (`q1` to `q5` on the heat map, `#dish-12`) were looked at by hand.

Not on this list on purpose, although they are switched off or rarely run: the study buddy, fog and cloudy light, the food trucks, test mode, `api/`, `deploy/`, `docs/MOVE.md`, `licenses/`, the closure tools and `sync/worker.js`.

## Files

| What | Where | Why it looks unused | Safe to remove |
|---|---|---|---|
| The old Trends page | `site/trends.js` | No page and no test imports it. The Trends page is in `app.js` | yes |
| The averages per hour, `trends.json` | `scripts/trends.py` (`build` and what it calls), `scripts/fetch_live.sh`, `scripts/health.py` | Only `site/trends.js` read the file. `forecast.py` needs `periods` and `EXAM` from `trends.py`, so the script itself stays | unsure: the health check expects the file, and it is described in the README |
| The Wi-Fi room test | `site/wifi-test.html`, `site/wifi-test.js`, `scripts/wifi_probe.sh` | No page links to it, a test by hand | unsure: it is on the privacy page, in a patch in `docs/MOVE.md`, and `/api/whoami` belongs to it |
| `legacy.css` and `map.js` in the list of stamped files | `.github/workflows/update.yml`, "Build the site" | These files don't exist any more | yes, together with the same line in `docs/MOVE.md` |

## `site/mensa.js`: the Mensa page before the new design

About 22 of its 44 KB. `app.js` draws the page itself and takes only the names, tags, hearts, ratings and hidden dishes from here. Every visit loads the file, so this is the one part that would make the site smaller.

The food trucks in this file are not on the list, and neither is what they need: `mensaDist`, `dayName`, `dateLabel`, `whenLabel`, `WEEKDAYS`, and `walkMinutes` from `logic.js`.

| What | Safe to remove |
|---|---|
| `view`, `weekOf`, `weekChips`, `oneHead`, `hostOf`, `card`, `row`, `miniCard`, `lineName`, `heartMark`, `starsMark`, `mensaLink`, `photo`, `noPhoto`, `FORK`, `HEART`, `SORT_DESC`: the page and its cards | with its tests in `scripts/test_logic.mjs` |
| `dishHtml`, `factsHtml`, `climateTag`, `NUTRI`, `scopeHtml`: the window of a dish | with its tests |
| `filtered`, `sortDishes`, `priceRange`, `hideCount`, `mealsFor`, `showDay`, `autoMeal`, `TAGS`, `tagsHtml`, `SHORT`, `mensaOut`, `stars`, `fmt`: its filters and order | with its tests |
| `busyWord`, `occHtml`, `MENSA_SPACE`: how full a mensa is | unsure: the page doesn't show it now, but the data is there |
| `favsAt`, `dishesAt`, `mensaOpen`, `hoursOn`, `hoursToday`, `findDish`, `dishId`, `notSame`, `mondayOf`, `GROUPS` | with its tests. `notSame` was the button "Not the same": what people saved with it still counts and must stay readable |

## `site/logic.js`

| What | Why it looks unused | Safe to remove |
|---|---|---|
| `buildingLabel`, `bnamePrefix`, `CAMPUS_LABELS`, `campusLabel`, `campusLabelHtml`, `HOME_ICON` | labels of the old pages | with its tests |
| `formatDistance` | `app.js` has `metres` and `walk`, which use another speed and detour. `distance` next to them stays: `scripts/make_zones.mjs` needs it | with its tests |
| `roomStatus`, `shortStay`, `SHORT_STAY`, `dayTimeline`, `daySchedule`, `DAY_START`, `DAY_END` | the old classroom cards | with its tests |
| `placeOrder`, `rank`, `occupancyLevel`, `vsUsual`, `hhmm` | the old study places; `mensa.js` uses `occupancyLevel` in its unused part | with its tests |

## `site/app.js`

| What | Why it looks unused | Safe to remove |
|---|---|---|
| `DATE`, `wide`, `field`, `hist`, `mopen`, `LEG`, `fact`, `saveBtn`, `route`, `bigPic`, `sgrp`, `SAY.teaser` | nothing calls them | yes |
| `fcnt` | it fills buttons with the class `fbtn2`, and no page has one | yes, with its calls |
| `ACT.unpick`, `ACT.syncnow`, `ACT.mtog`, `S.mopen` | no button has these actions (`unpick` in the tour is another one) | yes |
| `mprev`, `S.msel`, the part for `data-msel` behind `#mprev` | the preview next to the list of mensas; no page has `#mprev` | unsure: a tap on a dish row goes through the same lines |
| `seek` and its scroll listener, `.seek .find` in `site/style.css` | it was for a search button in the header that is gone. It also sets its class on the wrong element: the icon and the header both have the id `nav` | yes |
| The Lab page: `V.lab`, `labRes`, `LB`, `ACT.labsheet`, the part for `data-lab`, its texts in `HEAD`, `PICS` and `sub` | the address `#lab` opens Trends | unsure: a page for trying ideas, you may want it back. Keep the address |

## `site/index.html` and `site/css/tokens.css`

| What | Why it looks unused | Safe to remove |
|---|---|---|
| The icons `plan`, `dice`, `cloudok`, `flask` | no code names them | yes |
| `--gap`, `--map-st`, `--map-bld`, `--map-water`, `--map-park`, `--map-free`, `--map-mid`, `--map-full` | no rule and no code reads them | yes |
| `--r4`, `--r5` (`site/style.css`, first lines) | the same | yes |

## `site/style.css`

Rules for names that no page makes any more. They change nothing on the site, they only take room (about 19 of 194 KB). Names that the food trucks use are not on this list.

| Names | Why it looks unused | Safe to remove |
|---|---|---|
| Lists and controls of the older designs: `.b0` `.badge` `.bsact` `.bul` `.ca` `.cgrid` `.cloud` `.code` `.ctl` `.ctlh` `.ctlrow` `.cvb` `.desc` `.fbtn` `.fbtn2` `.frow` `.has` `.hist2` `.hit` `.hwrap` `.inv` `.level` `.lg0` `.lg1` `.lg2` `.mboxes` `.mealsw` `.mhd` `.mlay` `.mmap` `.mopts` `.nar` `.pchips` `.playrow` `.pr2` `.quick` `.rest` `.sec` `.shut` `.slot` `.sortrow` `.sti` `.stt` `.stx` `.tab2` `.tchips` `.tchip2` `.tgraph` `.tgrid` `.tip` `.tl` `.tls` `.tog` `.trow` `.tslots` `.words` `.wh` `.xtags`; inside `.tgraph`: `.ln2` `.nowt` | no page, script or test has them | yes. Where a rule names others too (`.a,.b{…}`), only this name goes |
| Older map: `.acts` `.big2` `.facts` `.flipmap` `.geoask` `.ice` `.lucky` `.mapflip` `.mfun` `.mtime` `.nomap` `.opill` `.opin` `.osm2` `.roll` | the same. `app.js` still asks for `.osm2` when a picture fails to load | yes |
| `.axis` `.big` (the figure) `.field` `.hist` `.sgrp` `.wide` | only made by the functions of `app.js` listed above that nothing calls | yes, together with them |
| `.labgrid` `.fold` `.foldin` `.stepper` `.labout` `.glance` | only on the Lab page | unsure, like that page |
| `.mprev` | only for the preview in `app.js` that no page has | unsure, like that preview |
| `.bf` `.mt` `.play` `.tr` | never seen on a page, but the names are too common to be certain | unsure |

## Small things

| What | Where | Safe to remove |
|---|---|---|
| `heights` | `site/js/map/geometry.js` | with its test |
| `HEIGHT` | `site/js/map/snowmen.js` | with its test, it checks how tall they are |
| `load_full` in an import | `scripts/test_forecast.py` | yes |
