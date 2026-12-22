# Test mode

Temporary: it triggers everything on the site that normally depends on the time, the date, the data, the device or your history. **Remove it before release** ([how](#removing-it)).

- **On:** open the site with `?test=1`, e.g. https://polyuni.github.io/finder/?test=1. It stays on in that browser until **Exit test mode**.
- **The panel:** the TEST button at the right edge opens it, the X minimizes it. The number on the button is how many fakes are on; "Active fakes" lists them, each with an X.
- **Reset everything:** all fakes off, and what you changed while testing is forgotten.
- **Safe to use:** the app reads your real settings, but what you change in test mode (hearts, ratings, filters, settings) goes to separate `test:…` keys. Nothing is sent to the sync service or to everyone's ratings.

## What can be tested

"Clock", "Data files" and so on are the names in the panel.

### Time and date

| Feature | Trigger | Test control |
|---|---|---|
| "Weekend: next week's bookings / menus", Monday shown, weekend texts on Home and Prediction | Saturday, Sunday | Clock: Sunday |
| Lunch or dinner, "Dinner nearby" | from 15:00 | Clock: Weekday evening |
| Classrooms closed at night, "Buildings are closing" | before 7:00, from 22:00 | Clock: Outside opening hours |
| Place closed by its opening hours | outside its hours | Clock: Outside opening hours |
| "Closed until …" on ETH places and rooms | `closures.txt` (from `special_days.txt`) | Clock: Closure day |
| "Go now", "Full now", "usually room again from …" | time of day and forecast | Clock; Forecast: Usually full |
| Measured, forecast and "Now" in the charts | time of day | Clock |
| Light on the map: high sun, low warm sun, dusk, night | the sun over Zurich at the shown time (`site/sun.js`) | 3D map, Sun; or the Clock |
| Street lights, lit windows, lights on trams, trains, buses and boats, floodlight | from sunset (sun below 0°) | 3D map, Street lights and lit windows; or 3D map, Sun: Night |
| "Back to now", "Reset to now", "predicted" | another day or time picked | Another day: Next weekday |
| "Measured" on a past day | a past day picked | Another day: A past day |
| Predicted bookings and menus | no data for that week yet | Another day: In 3 weeks |
| "No lectures or menus at the weekend" | weekend picked on Classrooms or Mensa | Notifications: Weekend picked |
| Tree colors, snow, Christmas trees, snowmen | the season (`site/seasons.js`); falling snow also from the weather | Season or event |

### Data

| Feature | Trigger | Test control |
|---|---|---|
| Bell, "Data may be out of date" | last update more than 1 hour ago | Data files: Older than 1 hour, or Notifications: Data out of date |
| "Loading…" | the data takes a while | Data files: Slow |
| "The counts couldn't be loaded" | live counts missing or failing | Data files: Missing or Load error |
| "The bookings couldn't be loaded" | the same for bookings | the same, Applies to: Classroom bookings |
| "The menus couldn't be loaded" | the same for menus | the same, Applies to: Menus |
| Full, Almost full, Filling up, Plenty of room | live count | Study places: Full … Empty |
| "No live data" cards, "No live count right now" | no count | Study places: No live data |
| Closed badge, with and without a date | feed, or `closures.txt` | Study places: Closed … |
| All rooms free, all booked, closed until a date | bookings, `closures.txt` | Classrooms |
| "No menu", "No menus are published for that day", mensa closed | no dishes, no hours, `closures.txt` | Mensas |
| Menus on a day that has none (e.g. at Christmas) | | Mensas: Menus every day |
| Food trucks: open until, times, "was here", "sold out", none | plan and time | Food trucks (also turns their switch on) |
| "Usually full", "Fills up today", no usual level | forecast | Forecast |
| Everyone's stars, "Rate" | ratings of the sync service | Everyone's ratings |
| Weather box on the map: clear, cloudy, rain, heavy rain, snow, possible fog, dry | `weather.json`, now and today only | 3D map, Weather |
| Rain and snow in the 3D scene (cloudy and fog are switched off: `OFF` in `site/js/map/atmosphere.js`) | the same | 3D map, Weather |
| No weather shown | file missing, or older than 30 minutes | 3D map, Weather: Missing, Older than 30 minutes |
| Weather only for now | another time picked on the map | 3D map, Weather: Light rain, then Another day: Next weekday |
| Photo missing: the building's model instead | photo doesn't load | Pictures: Photos on this page fail |

### Empty lists

| Feature | Trigger | Test control |
|---|---|---|
| "No study place fits", "No classroom fits", "Nothing like that today" | filters | Empty lists (My filters again: undo) |
| "Nothing was counted that long" (Trends) | filters | Empty lists: Trends |
| "Nothing found" | search | Empty lists: Search |
| "Nothing saved yet" | no ♥ | Saved: Nothing saved |

### You and your device

| Feature | Trigger | Test control |
|---|---|---|
| Live location, "You're near …" | location shared | Location: At … |
| "Location not allowed", "can't share your location" | refused, or not supported | Location: Denied, Not supported |
| Home base used instead | more than 700 m from any building | Location: Shared, far from campus |
| Bell, "You're offline" | no connection | Connection: Offline |
| ♥ first, ♥ pins, Saved page, ♥ dish on the plates | saved places and dishes | Saved: Some places and dishes |
| Settings, Sync: not connected, connected, recent changes, undo, errors | sync code, service | Sync |
| "The 3D model can't be shown" | no WebGL | You and your device, 3D map: Can't be shown |
| Weather effects switched off | Settings, Map; off by itself with "reduce motion" | 3D map, Weather effects |
| The map without street lights, platforms and shelters, vehicles, people or boats | | 3D map, Leave out |
| Banner on Home, strip on Classrooms and Map | first visits, phone | Add to phone: First visit |
| Pop-up an hour after closing it, after a day away | last visit, last closed | Add to phone: Dismissed 1 hour ago, 1 day away |
| Nothing shown in the installed app | installed | Add to phone: Installed |
| Reminder switched off | Settings, Phone app | Add to phone: Reminders switched off |
| Steps for iPhone or Android | phone type | Phone, then Show now |
| Every popup (date, location, building, menu, filters, sort, Settings, About, details, rating, heart, map) | a tap | Popups |
| Short message at the bottom | many actions | Notifications: Short message |

### Can't be faked

- The layout: phone or desktop follows the real window width, so the add-to-phone parts need a window up to 760 px wide.
- The browser's own questions (location permission, Chrome's install window) and the look of the really installed app.
- Being offline is only faked for the message; the saved copy (`sw.js`) needs a real disconnect, e.g. airplane mode.
- Real bookings and menus exist only for about a week. Further away the site shows its predictions, as it really would.
- An open Settings or details window covers the panel: close it first.
- `wifi-test.html` and the update workflow (health check, emails) are not part of it.

## Seasons

All seasons and events are one list, `SEASONS` in `site/seasons.js`. A new one is one new entry, and the panel's menu picks it up by itself:

```js
{ id: "halloween", name: "Halloween", start: "10-25", end: "10-31", on: { tree: "#c9743a" } },
```

- `start` and `end` are `"MM-DD"`, both days included; it may run over New Year.
- `on` is what it turns on: `tree` (tree color), `snowGround` (snow on the ground, Christmas trees, snowmen), `snowfall` (falling snow).
- When two overlap, both count and the later entry wins, so put events after the seasons. In test mode a picked event runs alone.
- For something new (say `pumpkins: true`), read `look3().pumpkins` in `app.js` where it should appear, and describe it at the top of `seasons.js`.

## Adding a control

One entry in `site/js/test/controls.js`: `CONTROLS` for a menu, `BUTTONS` for something to fire. Then a row in the tables above. The time is always read with `nowDate()` or `nowMs()` from `site/clock.js`, never `new Date()`.

Check all controls for errors (needs Playwright and data in `site/data`):

```bash
node scripts/test_testmode.mjs
```

The weather can also be forced without test mode: `?weather=rain` (or `heavy_rain`, `snow`, `fog`, `cloudy`, `clear`) in the address.

Everything that moves on the map, the street lights and the shelters are checked without a browser: nothing in a wall, in the water, under the ground, on a street it shouldn't be on, or in each other.

```bash
node scripts/check_paths.mjs            # all campuses, about 20 seconds; VERBOSE=1 lists the places
```

## Removing it

The reminder "Test mode still included: remove before release" in the footer and the menu goes away with it.

1. Before that, tap **Exit test mode** in every browser where it is on (it clears the `test:…` keys).
2. Delete `site/js/test/` (and `site/js/` if it is empty), `scripts/test_testmode.mjs` and this file. If you want to keep it, move "Seasons" to the README.
3. `site/index.html`: delete the line with `js/test/load.js`.
4. `site/app.js`: delete the two lines under `/* ---- Start ---- */` that begin with `// TEST MODE` and `globalThis.testMode?.connect`, and `SEASONS, ` in the import of `seasons.js`.
5. `site/clock.js`: change `globalThis.testMode?.now() ?? Date.now()` to `Date.now()`, and drop the comment about test mode.
6. `site/seasons.js`: delete the two lines with `picked` in `seasonsOn`, and the mentions of test mode in the comments.
7. `site/sun.js`: change `{ ...sunPosition(date), ...globalThis.testMode?.sun() }` to `sunPosition(date)` and `sun.lamps ?? lampLevel(…)` to `lampLevel(…)`, and drop the comment about test mode. `site/sync.js`: drop "also in test mode" from the comment above `newRev`.
8. `.github/workflows/update.yml`: delete the `# TEST MODE` comment and the two `sed` lines below it.
9. `CLAUDE.md`: delete the line "Remove test mode before release …". `README.md`: delete the "Test mode" lines.
10. Check that nothing is left, then run `npm test` and open the site once:

```bash
grep -rniE "test.?mode|js/test" --exclude-dir=.git --exclude-dir=data .
```
