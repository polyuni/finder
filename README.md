# PolyUni Room Finder

**Live site: https://polyuni.github.io/finder/**

> **All credit for this project goes to [bquozon](https://github.com/bquozon), who built the original [PolyUni Room Finder](https://github.com/bquozon/ETH-room-finder).** The app, the data scripts, the map and the forecast are his work. I only made a few small changes so it can keep running.

## Why this copy exists

The original site was taken down by its creator. It was too good to be lost, so I brought it back here: the same app, now hosted for free on GitHub Pages instead of a server.

## What I changed

Small changes only. Everything else is the original code.

- **Hosting:** GitHub Pages instead of the original server. A GitHub Actions workflow (`.github/workflows/update.yml`) runs the original data scripts and publishes the site; a free cron-job.org timer starts it (see [Hosting on GitHub Pages](#hosting-on-github-pages-this-repo)).
- **Turned off** the visit statistics (they need the original server) and keep the site out of search engines.
- **Map popups:** name and status on the first line, seats and type on the second; long names are cut with "…".
- **Home-screen app:** pull down to refresh, and the data refreshes by itself when the app is reopened.
- **Add to phone** (`site/addapp.js`, phone only): a banner on Home and a strip on Classrooms and the Map show how to add the app to the home screen. Once closed, the how-to comes back after an hour, never in the installed app or after "I've added it". It is always in Settings (Phone app), with a switch that turns the reminders off.
- **Sharing** (`site/js/share.js`): every place, classroom, mensa, dish and food truck by the phone's own menu, with [links that stay right](#sharing-and-fixed-links).
- **Quick links** (`site/js/quick-links.js`) to the pages of ETH and UZH that students need all the time.
- **Guided tour** (`site/tour.js`): a little green figure walks over the pages and shows how to find a free seat, lunch and the way there, in 3 or 7 steps. See [Guided tour](#guided-tour).
- **Saved (♥):** save libraries, lounges and rooms with the heart; they come first when they have space, show as ♥ pins on the map and are listed under Saved with your ♥ dishes. Saved places, ♥ dishes and dish ratings sync across devices. Optional sync across devices with a sync code (see [Favourites sync](#favourites-sync)).
- **Robustness:** UZH's library sensors are skipped quickly when UZH's server doesn't answer, and publishing is retried once when GitHub is slow.

## The app

Unofficial ETH Zurich room finder. It shows how full the student study spaces are right now, which lecture and seminar rooms are free (today or any day this week), and sorts everything by walking distance from you. Library cards say when a place usually gets full today ("Usually full by 9:40, space again from 16:10", then "Usually full until 16:10"), from the same weekday over the last weeks (at least 3 days, full on at least half of them; the live count wins when it disagrees); Popular times shows it for each weekday. The **Mensa** tab shows ETH's and UZH's dishes with their photos: Today (lunch, or dinner after 14:30; at the weekend Monday's), This week (cheapest first) and My dishes. Tap a dish for a big photo, all prices, ingredients, allergens (and traces), nutrition per portion and, for UZH, FOOD2050's climate rating; your 1–5 stars and ♥, when it's on next and the names it came under: a dish that comes back with a slightly different name ("Poulet Tikka Masala mit Reis" / "Chicken Tikka Masala") counts as the same, unless you tap "Not the same". Tapping ♥ (on a card or in the window) or a star asks whether it's for that dish only at this mensa (violet, marked "here") or at every mensa, also under similar names (pink ♥, gold stars); My dishes lists both, labelled. Ratings and ♥ dishes are saved on the device. Cards carry coloured labels: Vegan, Vegi, or the meat (beef, pork, poultry, lamb & game, fish): from the menus' own meat and fish declaration ("Schwein CH", shown in the dish's window as Origin) where there is one, else from the dish's name and description (fish also from its allergens). Filters has the meal (Today: by the time, lunch, dinner or both; the other views: both or one), chips for vegan, vegetarian, beef, pork, poultry, fish, soups, desserts and buffets by weight that cycle on each tap (only these, green → hide them, red ✕ → off), a switch for the food trucks, dishes with words you type to hide, and a price range with two handles, for Today, This week and My dishes. The food trucks on campus (ETH Polyterrasse and Zentrum, the Zentralbibliothek, ETH Hönggerberg, UZH Irchel) have their own section under the dishes: cards with "Dishes", rows with "Mensas", each with photo, what it serves, where, the walk and whether it is there ("Open until 14:00", "Opens at 11:00", "Was here", "Sold out", "Cancelled", "Closed", "Not confirmed"). Tapped: photos to swipe, description, all its days this week, the menu with prices if its website has one, payments, website and the way. ♥ trucks come first on days they are there and are synced like saved places; there are no stars for them. They follow the day, the campus and university filter, lunch and dinner, and Vegetarian/Vegan (only those that say they have such dishes); the map's Mensas mode shows them as blue signs where they stand, and the search finds them by name and food. Outside ETH's season and on holidays one line says so. Settings → Mensa price picks Student (default), Staff or External prices; the switch for the food trucks is in Filters and in Settings (on by default). Filters also has the mensas (the same only/hide chips). A mensa's name on a dish card is blue and asks: all its dishes today, or its building on the map. The map has a Mensas mode: per building its mensas, open or closed with today's official hours, how full where ETH counts it, and its dishes of the day as small cards (photo, name, price; tap one for its window in the list); your ♥ dish there shows as a photo with a pink ring above the pin (tap it for the dish). A building with one mensa is labelled with the mensa's name. Every map mode has a day picker (today and the next 6 days): another day shows that day's bookings, the usual occupancy then (~%), and that day's menus and hours. A mensa's dishes alone come with its hours, how full it is now and the quietest half hour left (from the usual levels). Live occupancy exists only for FUSION meal and food market (Hönggerberg), whose seating is one of ETH's counted study spaces; ETH publishes none for the Polyterrasse. On the libraries tab, "↓ Emptiest" sorts by how full they are instead (lowest first, across all campuses; at the same %, the one with more free seats first).

Every tab has the same filter row: ★, one quick toggle (Classrooms: Free now; Libraries: Open now), the campuses, and **Filters**, a panel with chips that cycle on each tap (only these → hide → off):
- **Classrooms:** when (day and time), free, lecture hall / seminar room, movable tables (ETH's room list), free for 1–3 hours or all day, at least N seats, buildings.
- **Libraries & lounges:** open now, live count, not noisy, many sockets, food nearby, group work, wheelchair, 24/7 with card, at least N seats, at most N % full, buildings.
- **Mensa:** meal, food trucks, dish type, words to leave out, and **Allergens** (see below). They are kept on the device and count wherever dishes are shown: Mensa, start page, map, search, the three plates at the top. A dish opened directly still opens and says that it is left out.
- **Profiles** (every tab, Mensa too; the section shows once you saved one): "+ Save as profile" next to the title (shown once a filter is set) stores the filters under a name; tap a profile to turn it on or off (off: no filters). With one of your own on, "Delete profile" is in the same spot. Clear filters is always at the bottom right. A profile without allergens leaves the ones that are set as they are.

**Allergens** (`site/allergens.js`): a tap hides every dish that contains it, "Also hide traces" also those that may contain it.
- All names in the menus ("Milch, Laktose", "Weizen", "Hartschalenobst (Nüsse)") are mapped to the 14 standard allergens in that one file. A name that isn't there is never ignored: the dish counts as not sure, and `scripts/test_allergens.mjs` fails (on every pull request it reads the current menus). Then add the name to the list.
- While an allergen is chosen, a dish without allergen data, with an unknown name or from a predicted menu shows after the others with "Allergens not known"; with "Also hide traces" a dish without data on traces (all of ETH's) with "Traces not known". Pins and plates have no room for the label and leave these dishes out.

- **Study spaces**: live occupancy, a forecast of how busy each one usually is (tap a space, pick any weekday), opening hours (including 24/7 access with an ETH card), sockets, noise level, food nearby.
- **"Closes in 25 min"** (a mensa: "Serves for 25 more min") on study places, mensas and food trucks in their last hour, in red for the last 15 minutes. One rule, `minutesLeft` in `site/logic.js`, by the hours that count that day: a line for the day, exam hours, then the normal ones. No label when a place is open day and night, when nobody knows the hours, or on a holiday when it only has its normal ones ("opening hours may differ"). It counts down each minute without drawing the page again (`closing` and `paintClosing` in `site/app.js`). Suggestions leave out what closes before you get there.
- **Free rooms**: "free until 14:15" or "busy, free from 13:00", with a bar of the day's bookings (tap a room for the full schedule) and a warning when a room gets booked soon after you'd arrive. Pick any day and time in the next week. Free means unbooked, not necessarily empty.
- **Map**: a 3D map of the campus with a pin per building (live occupancy, free rooms or mensas), the buildings colored by how full they are; light, unless Dark is chosen in Settings. It follows the season of the day shown (`site/seasons.js`): snow in winter, blossom and falling petals in spring, dark green trees, warmer light and more life by the lake in summer, colored and falling leaves in autumn, bare trees at the end of November. Settings → Map → Season effects switches that off (a normal green map); with "reduce motion" on the device only the colors change. `?season=autumn` in the address shows one on any day (`winter`, `early-spring`, `spring`, `late-spring`, `summer`, `early-autumn`, `autumn`, `late-autumn`, `none`: [what they look like](docs/TESTING.md#seasons)). The sun stands where it really is at the shown time, street lights come on at dusk, and for the current half hour the map shows rain and snow as measured (Settings → Map → Weather effects); a small box says what the weather is like. Map data © OpenStreetMap contributors, tiles from [OpenFreeMap](https://openfreemap.org).
- **Labels on the map:** how full a building is where somebody counts (free classrooms, the lowest price of a mensa), else all its seats ("120 seats"), and then the card says why there is no percentage. The chosen building shows its short name (HG, LFW), the same in every language and in its card.
- **Outside** (the button at the top right of the map): switches for velo parking, fountains, and shared bikes and scooters, all off at first. Small pins, close ones joined into one with a number, always under the labels of the buildings; a tap opens the popup with the details, the walk and "Route". With velo parking on, a building's popup has a line like "Velo parking: 2 min, 40 places". Bikes and scooters are live and say how old the data is; after 15 minutes they are "Not live", without numbers. Nothing of this is loaded while every switch is off (`site/js/outdoor/`).
- **ETH card (Legi)** (⋮ menu, and Settings, Appearance): a link to ETH's EduApp, opened outside this site. People log in there; nothing of the card or the login comes here. Hidden with "Only UZH".
- **Near me**: uses your browser's location. Distances are computed on your device, and your location never reaches the server.

## How it works

There's no backend. The site is plain static files, and two systemd timers on the server keep `site/data/` up to date:

| Data | Source | Refreshed |
|---|---|---|
| Study-space list and live occupancy | `ethz.ch/bin/ethz/studyspaces.json`, `.../availability.json` | every minute |
| Room bookings for the next 7 days | `ethz.ch/bin/ethz/roominfo` (centrally administered teaching rooms, plus `scripts/extra_rooms.txt`) | twice a day |
| UZH library occupancy | the UB's live widgets (`hbzwwws04.ub.uzh.ch/occusense/...`, as on ub.uzh.ch's Belegungsanzeigen), plus the Zentralbibliothek's "Aktuelle Auslastung" bar on zb.uzh.ch (counted only while its reading rooms are open) | every 5 minutes |
| Infozentrum HCI G 5.1 | its own counter (`iz-websrv01.ethz.ch:3000/api/visitors`, as on infoz01.ethz.ch), used when ETH's feed has no count for it (`scripts/fetch_eth_extra.py` → `eth_extra.json`) | every 5 minutes |
| Occupancy history and forecast (`forecast.json`) | samples of the two files above, kept in `site/data/.history/` (not served) | every 10 minutes |
| UZH room bookings for the next 7 days | UZH's public booking calendar (`uzh.book.3vrooms.app`, anonymous), teaching rooms only | twice a day |
| Mensa menus with photos (ETH) | ETH's menu service (`idapps.ethz.ch/cookpit-pub-services/v1/weeklyrotas`, the one ethz.ch's mensa pages use), this week and next, with each day's official lunch and dinner hours (a day it doesn't list: closed). The buildings follow its `facilities` list; `scripts/fetch_menus.py` → `menus.json`, plus `menu_history.json` for how often a dish comes back | every 3 hours |
| Mensa menus with photos (UZH: Obere and Untere Mensa, Platte 14, Mensa Irchel) | FOOD2050's public menu pages (`app.food2050.ch/de/zfv/…/menu/week/…`, the plans embedded on zfv.ch's mensa pages), read from the page's React server component data (`scripts/rsc.py`). Their hours are zfv.ch's, by period (`UZH_LECTURES` / `UZH_BREAKS` in `fetch_menus.py`, from uzh.ch's semester dates; update once a year): Untere Mensa dinner and Obere Mensa only in the lecture period, all closed at weekends and over Christmas; each dish's own page adds the photo, prices, allergens and nutrition, kept in `uzh_dishes.json` so a run only loads new ones | every 3 hours |
| Food trucks on campus (ETH Polyterrasse, ETH Zentrum, Zentralbibliothek, ETH Hönggerberg, UZH Irchel), the next 7 days | Craftplaces' API (`api.craftplaces.com/api/v1/dip/<key>/week`, one key per point, in the `CRAFTPLACES_DIPS` secret: "polyterrasse=…,hoenggerberg=…,irchel=…"): visits with exact positions, cancellations, payments, food tags. foodtrucks-schweiz.ch's public location pages (`/trucks/location/zuerich-polyterrasse`, `…/zuerich-hoenggerberg`, `…/zuerich-uni-irchel`) add each truck's description and photos, and give the schedule when the secret is missing or the API doesn't answer (without the trucks at the Zentralbibliothek and in front of CLA). ETH's season (first and last day, vendors) comes from its [street food page](https://ethz.ch/en/campus/getting-to-know/cafes-restaurants-shops/gastronomy/street-food.html), else the last known dates count (`scripts/truck_season.py`); at Irchel the trucks are "not confirmed" in the lecture-free time. By hand: websites in `scripts/truck_links.txt`; menus, photos and food tags with their source in `scripts/truck_info.json`. `scripts/fetch_foodtrucks.py` → `foodtrucks.json` | every 3 hours |
| Velo parking and fountains, up to 400 m from a building of the site | the City of Zurich's open data, [Zweiradparkierung](https://www.stadt-zuerich.ch/geodaten/download/Zweiradparkierung) (without the spaces only for motorbikes) and [Brunnen](https://www.stadt-zuerich.ch/geodaten/download/Brunnen), as a download or else as WFS; from OpenStreetMap (`overpass-api.de`) what the city doesn't list: velo parking on university ground, fountains and water taps. "Drinking water" only where the data says so (in OpenStreetMap `amenity=drinking_water` or `drinking_water=yes`). `scripts/fetch_outdoor.py` → `outdoor.json`; what doesn't answer keeps its last list. The city's servers never took a connection from GitHub so far, so they are read on a PC, see [Maintaining the data](#maintaining-the-data); OpenStreetMap does on some days, so a list of it that was never read is tried again every day | once a week |
| Shared bikes and scooters | [sharedmobility.ch](https://github.com/SFOE/sharedmobility), open data of the Swiss Federal Office of Energy, asked by the visitor's browser itself, always with the fixed centre of the campus shown (`CENTRES` in `site/js/outdoor/sharing.js`), never with a position. Its list of providers says how old each one's data is: some are hours behind. It has no free places, battery or range | at most every minute, while the switch is on and the map in view |
| Closures: public holidays, the holidays of ETH and UZH | worked out from the date of Easter; ETH's academic calendar (`idapps.ethz.ch/pcm-pub-services/v2/entries`); UZH's list of opening hours on holidays (`uzh.ch/de/explore/info/hours/holidays.html`); the tables of the ETH Library (`library.ethz.ch`, Special opening hours), the Mathematics Library (`math.ethz.ch/library/opening-hours.html`) and the Zentralbibliothek (`zb.uzh.ch/de/ueber-uns/kontakt`). `scripts/auto_closures.py` → `closures_auto.txt`, `closures_auto.json`, see [Closures](#closures) | once a day |
| Weather right now, for the 3D map: temperature, rain, sunshine, radiation, humidity, wind | MeteoSwiss' open data (`data.geo.admin.ch/ch.meteoschweiz.messwerte-aktuell/VQHA80.csv`), station Zürich / Fluntern (SMA), for the Hönggerberg Zürich / Affoltern (REH) if it is listed. `scripts/fetch_weather.py` → `weather.json`; clear, cloudy, rain, snow and (a guess) fog are derived from the measurements there | every 10 minutes |

Visitors only ever load these copies, so ETH sees the same handful of requests whether 10 or 10,000 people use the site.

### Code structure

No build step: what is in `site/` is the site. `index.html` asks for the modules that `app.js` imports ahead of time (`modulepreload`), so a new one needs a line there too (`node scripts/test_logic.mjs` checks it). `sw.js` keeps the site on the device, see [Offline mode](#offline-mode).

```
site/                 index.html: the page with the header, the search, the icons (<symbol>) and the empty popups
                      css/tokens.css: every color (light and dark) and size, each under one name
                      style.css: everything else. The order matters: the basics first, then page by page, the shared components
                      (button, chip, card, popup, header) near the end; what comes later wins
                      app.js: the pages (V: a whole page, R: its list), the popups with details (DETAIL), what each button does
                      (ACT), the map's panel and labels, search, settings
                      i18n/: every text, one file per language; js/i18n.js: t("section.key") and dates, numbers and lists;
                      js/start.js: waits for the language, then loads app.js (see "Languages")
                      logic.js: helpers without a page: opening hours, closures, exam hours, forecasts, buildings, dates, icons
                      mensa.js: dishes: names, tags, hearts and ratings, hidden ones
                      trucks.js: food trucks: which ones, whether they are there, card, row, popup, pin on the map
                      map3d.js: the 3D model of the campus, loaded when it is needed
                      profiles.js: saved filter profiles, per page
                      allergens.js: the 14 allergens, every name the menus have for them, and what the filter says about a dish
                      mensa-plan.js: what the mensas serve on a day and when, predicted menus, closed until when
                      dish-when.js: when a dish is on again (published menu, or a prediction), the last time, how often
                      sync.js: hearts and ratings on several devices, by a sync code
                      js/service.js: requests to the sync service, and which of its newer parts are on (features()); LOGIN, the switch of the login by email
                      js/links.js: the addresses people share, there and back, and the only place that knows the site's own address; js/share.js:
                      sharing; js/quick-links.js: the pages of ETH and UZH; js/flags.js: the flags next to the languages
                      clock.js: the one clock, every time read goes through it (realMs: for what is remembered, also right during the tour); seasons.js: the seasons and events,
                      the only place with their dates
                      sun.js: where the sun stands; weather.js: the measured weather, for the 3D map; js/weather-box.js: what the map says about it, next to
                      the "Outside" button
                      addapp.js: "Add the app to your phone", when and what it shows
                      focus.js: where the keyboard is when a popup opens or closes and when a page is drawn again
                      photos.js: the photos: smaller ones, what is in view first, at hand on the next page, loaded ahead
                      tour.js, tour.css: the guided tour; tour-due.js: when it comes by itself; js/tour/: its steps and what they
                      point at (steps.js), what it shows (content.js, content.json) and in which season (season.js), which tour runs (motion.js), the
                      language and the box on the welcome card (welcome.js), a tap next to a card (outside.js) and the tour from pictures for iPhones
                      (pictures.js)
                      sw.js: the site on the device for offline, by versions, and the photos kept there
                      admin/closure.html: a form for a closure (closure.js, closure-line.js), nothing links to it, see Closures
                      admin/dashboard.html: the owner's page, nothing links to it either, see Dashboard. dashboard.js (loading, signing out),
                      dashboard-signin.js (the key, then the code), dashboard-service.js (requests, the token), -numbers.js (arithmetic), -tiles.js and -charts.js (what is seen), -inbox.js (messages),
                      -demo.js (invented numbers)
                      privacy.html (privacy.js, privacy.css): the privacy page
                      buddy.js: the switch of the study buddy; js/buddy/, buddy.css, buddy-setup.html and zones.js: the rest of it
                      js/places/: stars for study places and today's reports, loaded once the service has them. data.js (everybody's numbers, your
                      own, sending), main.js (fills the spots app.js leaves for it in cards and popups: saidSpot())
                      js/feedback/: the form for messages, loaded when somebody opens it. data.js (what a message may be, the one that isn't sent
                      yet, sending), main.js (the popup)
                      js/login/: the login by email (switch: LOGIN in js/service.js). data.js (what the device keeps, what the service is
                      asked), main.js (its part of Settings, Sync, and what is typed, sent and wrong, for the panel too), button.js (the account button in
                      the top bar), panel.js (the panel under it), login.css
                      js/timetable/, timetable.css: the timetable (#timetable, opened in Settings), loaded only then. ics.js (reads a calendar file), rules.js
                      (its repetitions), days.js, slots.js (weekly slots, an older and a newer file), data.js (what is kept in this browser, and what
                      other pages may ask), week.js (what stands where), view.js, popup.js, texts.js (every text), main.js (the page)
                      js/dayplan/, dayplan.css: the day plan (#dayplan, opened in Settings), loaded only then. plan.js (the rules: study, lunch, ways, without a
                      page), world.js (what the site knows of a date, for the rules), view.js, texts.js (every text), main.js (the page)
                      js/offline/: offline and bad internet, see Offline mode. net.js (what the page knows of the connection, the data files), keep.js
                      (when the site is loaded onto the device, and which campuses; the row in Settings), outbox.js (what is sent later)
                      js/hits/: counting visits. data.js (what may be said of an error or a request), main.js (collects, sends when the site is left)
                      js/map/: what moves on the 3D map, and its trees. lines.js (which lines run where), network.js (finds their way on
                      the model's tracks and streets), routes.js, traffic.js (who waits for whom), vehicles.js, people.js,
                      lamps.js, station.js (Hauptbahnhof), shelters.js, atmosphere.js (sun, weather, rain),
                      trees.js (tree colors, bare trees), falling.js (petals, leaves), lakeside.js (summer by the lake),
                      snowmen.js (snowmen and Christmas trees), geometry.js and mesh.js (helpers), pieces.js (long calculations in pieces)
                      js/outdoor/: "Outside" on the map, loaded only when a switch is on. main.js (the switches, what is loaded when), data.js (velo
                      parking, fountains), sharing.js (sharedmobility.ch), pins.js (all pins on one canvas, close ones joined), popup.js, icons.js.
                      It knows the map only through view(), so it works with another one too (outsideUi in app.js)
                      js/test/: test mode, see docs/TESTING.md
site/img/             b, bd: a picture of each building (day, night); c, cd: of each campus; h: the photos at the top of the pages;
                      flags/, shortcuts/: next to the languages, and of the app's shortcuts; model/: the 3D models. The night pictures are made with scripts/render_night.html; tour/: the pages for the
                      guided tour on iPhones, not in the repository, see "Guided tour"
site/vendor/          three.min.js (the 3D map) and qrcode.js (Settings, Share), both MIT, loaded when they are needed
site/data/            generated JSON (git-ignored)
api/                  visit statistics: stats.py (counting), server.py (/api/hit, /api/stats), Dockerfile
sync/worker.js        the Cloudflare Worker behind the sync code, everyone's ratings, the reports, the messages, the counted visits, the owner's
                      page, the login by email and the study buddy
sync/schema.sql       the tables of its database (D1)
scripts/              fetch_live.sh: gets all data, every 10 minutes. It runs fetch_uzh_live.py, fetch_eth_extra.py, fetch_menus.py (with
                      rsc.py), fetch_foodtrucks.py (with truck_season.py), fetch_weather.py, fetch_outdoor.py, auto_closures.py (with draft_closures.py), forecast.py and
                      trends.py (with certainty.py). scrape_rooms.py: the bookings. health.py: is everything fresh?
                      by hand: closures.txt, special_days.txt, periods.txt, exam_hours.txt, extra_rooms.txt, uzh_holidays.txt,
                      truck_links.txt (websites), truck_info.json (menus, photos)
                      closures: closures.py (--check), closure_issue.py and closure_pr.sh (from an issue to a pull request)
                      offline_list.py: the list of what a device keeps, and the ?v= (Offline mode)
                      make_zones.mjs: the circles of the study buddy (site/zones.js). update.sh: the original server
                      the guided tour: make_tour_content.mjs (what it shows), render_tour.mjs (its pictures; tour_shots.mjs, tour_site.mjs and
                      tour_data.mjs help it and the tests), measure_tour.mjs (how smoothly it runs), test_tour_motion_browser.mjs (that neither frame nor figure jumps)
                      test_*.py, test_*.mjs, check_paths.mjs: the tests, see Run locally. fake_cloudflare.mjs: KV and D1 for them,
                      browser_help.mjs: visitors, contrast and width for those in a browser, published.mjs and offline_help.mjs: the published
                      site on a server that can be slow or break off
.github/workflows/    update.yml: data and publishing; check.yml: the tests on every pull request; tour-pictures.yml and tour-test.yml: the
                      guided tour, its pictures for iPhones and its test; closure-issue.yml and read-lists.yml: closures; read-outdoor.yml: what is in the city's data and OpenStreetMap right now
deploy/install.sh     installs or updates everything on the VPS (safe to re-run)
deploy/systemd/       timers: live data, room bookings; failure alert
deploy/docker-web/    compose.yml and Caddyfile for the site and stats containers
docs/                 TESTING.md (test mode), MOVE.md (to an own server), NIGHT.md (open points), UNUSED.md (code nothing uses)
```

## Hosting on GitHub Pages (this repo)

No server: `.github/workflows/update.yml` runs the same scripts on GitHub Actions and publishes `site/` to GitHub Pages.

- Every run restores `site/data/` from the `data` branch, refreshes it, force-pushes it back (one commit, so the branch never grows) and deploys.
- Live occupancy refreshes every 10 minutes, room bookings every 8 hours (both started by cron-job.org, see below).
- The server's visit statistics (`api/`) and the Wi-Fi test's `/api/whoami` don't exist here. Visits are counted by the sync service instead, see [Dashboard](#dashboard).
- The site is hidden from search engines (`robots.txt`, `noindex`), but anyone who has the URL can open it.

GitHub's own schedule (`on.schedule`) never fired for this repo, so a free [cron-job.org](https://cron-job.org) account starts the workflow through GitHub's API. Two jobs, both `POST https://api.github.com/repos/polyuni/finder/actions/workflows/update.yml/dispatches` with the headers `Authorization: Bearer <token>` and `Accept: application/vnd.github+json`:

| Job | Schedule | Body |
|---|---|---|
| Live data | every 10 minutes | `{"ref":"main","inputs":{"source":"timer"}}` |
| Room bookings | every 8 hours | `{"ref":"main","inputs":{"source":"timer","rooms":"true"}}` |

Holidays need no job of their own: the first run of each day looks for them (see [Closures](#closures)).

The token is a fine-grained GitHub token for this repository only, with "Actions: Read and write". When it expires, cron-job.org's jobs start failing: create a new token and paste it into all of them.

Setup once: **Settings → Pages → Source: GitHub Actions**; then **Actions → Update data and publish → Run workflow** with "rooms" ticked. The site appears at `https://polyuni.github.io/finder/`. (This repo is deliberately not a fork: GitHub disables scheduled workflows in forks.)

## Guided tour

A welcome card offers a quick tour (3 steps) or the full one (7). A green figure walks to each spot, jumps on the real button and
high-fives the figure on the map, while a text box says what the button is for.

- **It comes by itself** once, for a new visitor on the start page. After "Skip" it comes back one more time, on the third visit; once started,
  never again. Never on a link to a place or the map, and never while something else is open. People who already use the app don't get it.
- **Start it yourself:** ⋮ menu, "Take the tour"; Settings, About; or add `#tour` to the address.
- **The language** can be changed at the top right of the welcome card ([Languages](#languages)).
- **Closing it:** Skip or Escape ends it at any time, on the page it was started on. **Done** on the last card always goes to the top of the start
  page; Escape, Android's back button and a tap next to that card do the same. A tap next to the welcome card is like Skip, during the steps it
  does nothing. Only a real tap counts, not in the first half second (`site/js/tour/outside.js`).
- Arrow keys, the bars at the top and a swipe on the text box change the step.
- **It always shows the same:** a Wednesday at 11:00 with a full menu, every campus, no filters, the figure at the ETH main building. So it
  works on a holiday and at night, too. The content is `site/js/tour/content.json`, in the format of `data/`; `app.js` reads it like its own files
  (`tourBegin`), and its clock stands still meanwhile (`showMoment` in `clock.js`). `node scripts/make_tour_content.mjs` makes it from the places,
  rooms and mensas in `site/data`; the counts, bookings and most dishes are invented. If it can't be loaded, the tour shows the live data.
- **The season is the real one:** `site/js/tour/season.js` picks a Wednesday in the middle of the season that runs now, and weather that is usual
  then. The map, the light and every date follow from that. It reads `site/seasons.js`, so a new or changed season needs nothing in the tour.
  `?season=`, test mode and the switch in Settings count here as on the map.
- **Light, Dark and Automatic** are as on the pages, by their own rule (`lookOf` in `index.html`).
- **It changes nothing:** afterwards your page, filters, campus, picked day, map view and data are as they were (`tourEnd` in `app.js`; what it taps
  is never stored). Only a language picked on the welcome card is kept. What it remembers about you (visits, turned down, started) stays on the device.
- Without 3D graphics the map step has no high five.
- **Reduce Motion:** the same tour with short movements only: he fades out and comes in for the last steps, frames, popups and pages fade, nothing
  zooms, tilts or goes on and on. Which one runs is decided in `isReduced` (`site/js/tour/motion.js`), for the live tour and the one from pictures:
  the switch "All animations" on the welcome card (only for this tour), then Animations in Settings if it was ever set by hand, then the device. If
  the device limits animations and nobody has chosen anything, the welcome card says so and how to turn it off (`site/js/tour/welcome.js`).
- `site/tour.js`: the times and distances at the top are tuned by hand: `V` for both tours (`walkSpeedMap`: how fast he walks in the map steps on a
  desktop), `LESS` for the one with Reduce Motion. Each kind of movement has one place that knows both (`this.less`).
- **If something a step points at is missing,** the step is left out and the tour goes on, in both tours. The console says which one, test mode
  shows it, and `scripts/test_tour_content.mjs` and `scripts/test_tour.mjs` fail.
- Scripts that don't want to wait set `globalThis.tourAtOnce = true` before the tour starts: then each step is there at once, without movements and pauses.

**So that it runs smoothly** only transform, translate and opacity move, and the frame, the dimming and the dots are on one canvas. Where
the frame and the figure go is measured in every frame, without the popup's own opening movement (`aim`, `track`, `rectOf` in `site/tour.js`): so they
reach the real size in one movement, whatever a menu or a card contains, and nothing has to be typed in when a row is added. Whoever adds something to the tour: move it with `glide` (the browser does it by itself) or `tw` (each frame), and never
animate a size, a place or a color. While the welcome card is read, the pictures of the first pages are loaded and the map is built and drawn once,
in small pieces (`js/map/pieces.js`). During the tour nothing on the map moves by itself, so it is only drawn again when the view changes or the figure walks.
`node scripts/measure_tour.mjs` says for each step how long the frames took and how often the map was drawn; `--site=` measures another copy of the site.

### Changing the tour

- **A step:** all of them are in `site/js/tour/steps.js`, one entry each: what is the same everywhere, then `desktop` and `phone`. What each field
  means is said above them. Its texts are under `tour` in `site/i18n/` (all five languages); the name of the button in the frame is `tour.open` and
  `tour.close`. The order in the file is the order in the tour, `quick: true` puts it into the quick tour, too.
- **What a step points at** has a mark in the page: `data-tour="campus"`. Classes may change, marks stay. A new one goes on the element (`app.js`,
  `index.html`) and on the list `MARKS` at the top of `steps.js`.
- **Then:** `node scripts/test_tour_content.mjs` (a second, no browser) and `node scripts/test_tour.mjs` (about five minutes; for the iPhone run
  `node scripts/render_tour.mjs en` once before). A pull request that touches the site runs both. The pictures for iPhones follow by themselves.

### On an iPhone

There (and on an iPad as narrow as a phone; every browser there is Safari inside) the same tour runs on pictures of the pages
(`site/js/tour/pictures.js`), because Safari can't move it and the real pages smoothly at the same time. Same steps, texts and high five. Only the
pages and popups are pictures; the text box, the figure and the frames are not. The 3D map is a picture for each season in light and dark, the same
for all languages; its labels, the buttons, the weather and the list lie on top. The pictures come with the welcome card (about 1.1 MB: only those of
the phone's language, mode and season) and are ready before the first step. `sw.js` doesn't keep them.

**They make themselves.** `.github/workflows/tour-pictures.yml` looks after each push to main whether a file they were made of has changed (updates of
the data don't count). If so it makes them again (about five minutes), keeps them in the branch `tour-pictures` (only the newest set) and publishes
the site; `update.yml` adds them to every publishing. If it fails, it says why in one sentence, and the last set stays.

**Pictures and code always fit:** each set knows the steps, texts and seasons it was made for. A phone compares that with its version of the site
(`fitOf` in `steps.js`). While new ones are being made, the last set is shown if it still fits; if not, or if one can't be loaded, or the phone is
turned, the live tour takes over at the same step.

By hand (needs Playwright), the result is in `site/img/tour/`, which isn't in the repository:

```
node scripts/render_tour.mjs                  # every language and season, about four minutes
node scripts/render_tour.mjs en winter        # only these
```

It opens the live tour in Chromium, takes each page and popup apart and measures the frames, so nothing has to be typed in. `--no-photos` leaves out
ETH's photos of the rooms and dishes, `--check` only says whether something has changed. In test mode (Guided tour, Runs on: Pictures) every browser
shows them.

## Trends tab

How full the study places usually are through the day and the week, the best picks for a time, and the calmest day.
The numbers come from the occupancy the site already saves every 10 minutes (`site/data/.history`):
`scripts/forecast.py` makes a forecast of it for each place and weekday (`forecast.json`, see
[Maintaining the data](#maintaining-the-data)).

**Certainty** says how sure that forecast is, from 0 to 100% (`scripts/certainty.py`):

```
100 * min(1, days / 8) * (1 - min(1, error / 25))
```

- *days*: the past days it is made of. A day from an earlier semester, Lernphase or exam session, or borrowed from another period or weekday, is half a day.
- *error*: guess each of those days from the others; this is how many points that is off, on average from 08:00 to 20:00.
  Under 3 days it is the difference between the days, and the certainty is at most 40%.
- Next to it stands what the forecast is made of: "From 12 past days", "including normal-period days" (semester days, because
  this period has fewer than 4 of its own) or, in the exam session, "including non-exam days", "including other weekdays" and "early" (less than 4 full days in all). For many places
  together, each of these shows when it is true for more than half of them. The best picks say it too, but only if there is something to say.

`scripts/trends.py` also writes the averages per hour to `site/data/trends.json`, Monday to Friday, separately for lecture weeks
("semester"), study weeks ("lernphase") and the exam session ("exam"), with their certainty (`c`). No page reads that file at the moment.

What decides which days count:
- `scripts/periods.txt`: when the semester, the Lernphase and the exam session run. The days between two periods are a period of
  their own for the forecast; `trends.json` leaves them out. Update it once a year (ETH changes its calendar from autumn 2028).
- `scripts/special_days.txt`: holidays and breaks; `pm` means only the afternoon is left out (Sechseläuten,
  Knabenschiessen). The days ETH is closed are here too.
- `scripts/closures.txt`: places, buildings or a university that are closed for some days (see [Closures](#closures)); those
  days are left out for them only.

A new period starts with the numbers of semester days (the exam session with those of the Lernphase first). Its own days take over
within four weeks. Exam days, weekends included, only ever count for an exam session.

`forecast.json` also has the forecast of the periods that begin in the next six weeks (`ahead`): a day in the exam session shows its
own level during the Lernphase already.

What the page shows, from top to bottom:
- **Study places or Classrooms**, the week with its arrows, and **Filters** (how long you stay, only places counted live). The day and time are those
  of the date control at the top right.
- **How full it is** at that time as a big number, next to the graph of the day: a full line for what was counted, the forecast after it.
- **Go now** (another time picked: "Best picks on Friday, 14:00"): the three places that stay the emptiest while you're there, at most 15 minutes
  on foot from your building, if there are any.
- **This week**: morning, afternoon and evening of each day for the six nearest places, hatched for the days ahead; phones show one number
  per day, without the weekend (⋮ menu, Weekend days). For classrooms: the six nearest buildings. A tap opens that day in the graph.
- **The calmest day** of the week, its hours, and all days next to each other.
- Classrooms only: how many are free for an hour at each hour of the day (a tap lists them), and the eight that are free the biggest share of
  the week from 08:00 to 18:00, with 20 seats or more.
- **Prediction**, the switch above the graph: where there is room now and for the next two hours, which places fill up later today, and until
  when to arrive at your saved places (without any: at the main libraries).

**Photos** (`site/photos.js`, `site/sw.js`): the photos of study places and dishes come from ETH's and the mensas' servers.

- **Small:** UZH's kitchens upload photos of up to 8 MB. The site asks FOOD2050's own image service (`app.food2050.ch/_next/image`) for them 750 px wide on a phone and 1080 px elsewhere, about 10 to 50 KB. If that service doesn't answer, the full photo is loaded. ETH's two servers have one size only.
- **Order:** what is in view first, then what is just below, three at a time. When nothing else is loading, the first photos of Study places and Mensa and the pictures at the top of the pages come ahead: not with data saver, not on a very slow connection, and not after a photo that took more than 4 seconds.
- **At hand:** the last 60 pictures stay in memory, so switching between the pages loads nothing again.
- **Kept on the device:** `sw.js` keeps them in a copy of their own (`rf-photos-` and the month), which a new version of the site doesn't touch: at most 90 study places, 40 dishes of ETH, 40 of UZH and 10 in full size, the oldest go first. A photo from last month is shown once more while it is fetched again; older ones are deleted.
- **Storage:** ETH's study places and FOOD2050 don't allow the site to read their answers (no CORS). Chrome counts 7 to 9 MB for each such photo against the site's limit (up to 60 % of the disk), WebKit, Safari's engine, only about 0.1 MB more than it has. If there is no room, the photos go first.

## Offline mode

The whole site works without internet after one visit to any page, and doesn't wait long with bad internet (connected, but almost nothing arrives). `site/sw.js` keeps it on the device, `site/js/offline/` is the page's side of it.

**What is on the device:** all code, the chosen language, the data, then the 3D map with the model and the pictures of the campuses somebody uses (their building, and the rooms in their timetable). Other campuses when they are opened, or at once if the browser says that it is on Wi-Fi (only Chrome on Android does). With data saver or a very slow connection only code, language and data. Not kept: the tour's pictures, the owner's pages, other languages. It is loaded quietly once the page is there and idle.

**The list** of these files, `offline.json`, is made when the site is published: `scripts/offline_list.py` takes everything in `site/` that isn't in its `NOT_KEPT`, so a new file can't be forgotten. `node scripts/test_offline.mjs` fails if a file a page needs isn't on it. The `?v=` behind the addresses is made out of the files too, not out of the commit: a commit that changes nothing in `site/` makes nobody load anything again.

**Versions:** each version of the site has a copy of its own (`rf-app-` and its `?v=`). It counts only when every file on its list is there with the right hash; until then the one before it is used, also offline. What broke off goes on at the next visit, and files that didn't change are taken over. So a page always opens from the device, at once, and **a new version is seen from the second visit after it was published on**, also by you.

**Data** (`rf-data`) is always asked for. If there is a copy, the network has 2.5 seconds, for all files together; then the copy is shown, and what comes later is shown without a jump. After three slow answers in a row the copies are shown at once for 45 seconds. `js/offline/net.js` tells the pages which of it they got (`isOff()`, `isPoor()`).

**Honest numbers:**

- The bell and a quiet line at the top of the page say from when saved numbers are.
- A count older than 60 minutes isn't live, online neither: the usual level of this hour stands in for it, marked "usually" (`s.est`), and "Go now" becomes "Best picks". Without a forecast there is no percentage.
- A day that the saved bookings or menus don't cover says "Not known without internet", instead of a prediction, "free" or "closed".

**Sent later** (`js/offline/outbox.js`): stars for dishes and places as soon as there is internet, each once; reports only on the same day. Hearts wait in the sync code's own list. A message stays in its form until somebody sends it.

**No room on the device:** the photos go first, then other campuses. Settings, About, "Offline" says what is there, how big it is, and has "Save now".

`site/` itself has no `offline.json`, so a local server without publishing keeps only the data. To try the real thing, `node scripts/test_offline_browser.mjs` publishes copies of the site and runs them in a browser.

## Privacy page

`site/privacy.html` (footer, and Settings, About) says what is kept, where, for how long and how to delete it: on the device, on the sync service, and which other servers a browser asks. Change it, and its date, together with the code:

- **A new localStorage key** goes into its list "Names in the browser’s storage"; `npm test` fails until it is there. "Delete everything on this device" (`site/privacy.js`) deletes exactly the names in that list, and everything `sw.js` keeps (all its copies begin with `rf-`).
- **A new server** (a photo from somewhere else, for example) goes into "Servers your browser asks". `scripts/test_photos.mjs` checks that for the photos `sw.js` keeps; nothing checks the rest.
- The parts with `data-buddy` show only while the study buddy is switched on, those with `data-feedback` only while the service takes messages, those with `data-hits` only while it counts visits (the page asks it), those with `data-login` only while the login by email is on and the service has it.
- **Contact** is the [form for messages](#feedback). People are told to write there to have a sync code deleted early: in the Cloudflare dashboard, delete `favs:<code>` and `hist:<code>` in the KV namespace, then the message with the code.

## Favourites sync

Favourites (the ☆ on each card) are saved on the device. To have the same ones on a phone and a computer, “★ Sync favourites across devices” at the bottom of the page connects devices with a **sync code** like `blue-tiger-4821`: no account, no email, no password. The code is the key, and only the list of favourites is stored.

- `site/sync.js`: the site's side. A star change is uploaded right away; the list is fetched when the site opens, on pull-to-refresh and when the app comes back to the foreground (and on the map). The newest change wins. Connecting a second device keeps the favourites of both.
- `sync/worker.js`: the sync service, a free [Cloudflare Worker](https://workers.cloudflare.com) with one KV namespace. It accepts calls only from the site (`ORIGINS` at the top; the [study buddy](#study-buddy-off)'s `place` also from a phone), checks every list, and forgets a code after ~13 months without a change. It keeps the last 30 versions of each list, so the sync window offers **Undo last change** and **Earlier versions** (on every device). With an older copy of the worker the site still syncs, just without these two. Since the redesign it also keeps the ♥ and star ratings of mensa dishes; with an older copy of the worker only the saved places sync. It also collects the **community ratings** of dishes (one rating per device, `/ratings`); the dish cards show the average and the number of ratings. With an older copy of the worker each device sees only its own stars: deploy the new `sync/worker.js` to turn on the averages.

Setup once (Cloudflare dashboard, free plan):

1. **Workers & Pages → Create → Create Worker** (“Hello World”), name it e.g. `polyuni-sync`, **Deploy**.
2. **Edit code**, replace everything with `sync/worker.js`, **Deploy**.
3. **Storage & Databases → KV → Create** a namespace, e.g. `favs`.
4. In the Worker: **Settings → Bindings → Add → KV namespace**, variable name **`FAVS`**, namespace `favs`. Save (deploys again).
5. Copy the Worker's address (`https://polyuni-sync.<your-subdomain>.workers.dev`) into `SYNC_URL` at the top of `site/sync.js`. The sync link appears once that is set.

If the site moves to another address, add it to `ORIGINS` in `sync/worker.js` and deploy the Worker again.
After `sync/worker.js` changes (as for undo and versions): open the Worker → **Edit code**, replace everything with the new file, **Deploy**. The KV binding and the address stay the same.

## Place ratings and reports

Study places can be rated with 1 to 5 stars, like the dishes. In the popup of a study place or a classroom, **Report** says that it is closed or full, that something is broken (Wi-Fi, power, noise, something else) or that the room was locked.

- **What others see:** the average, and "3 people reported: closed today" in the popup and short on the card, only from 2 people on. It never changes the official state, the order, the filters, the suggestions or the map, and it is gone at midnight in Zurich, also while the page stays open.
- **One per device:** one rating per place, one report per place and day. A new one replaces the old one, and both can be taken back. No text can be sent.
- **Limits:** 30 ratings and reports from one device and 60 from one IP address in 10 minutes (only in the Worker's memory), 2,000 ratings and 1,000 reports a day from everybody together, so that the free plan holds. Somebody who tries hard can still pretend to be two people: a report is a hint, nothing more.
- **What the service keeps** (`sync/schema.sql`): the place, the stars or the kind of report, and a hash of place and device number. No IP address, no browser. Reports are deleted by the first visit of the next day.
- **What a device keeps** (localStorage): `placeStars`, `placeReports`.
- **On or off:** the Worker says in `GET /ratings` what it can do (`features`). Without its database, or with an older Worker, nothing of this shows. An older site works with the new Worker too.

Setup once, after the [sync service](#favourites-sync) (Cloudflare dashboard, free plan):

1. **Storage & Databases → D1 SQL database → Create**, e.g. `polyuni`.
2. In the database, tab **Console**: paste all of `sync/schema.sql`, **Execute**. The tab **Tables** then lists 11 tables (`login_…` are for the [login](#email-login)). It can be run again after a change of the file.
3. In the Worker: **Settings → Bindings → Add → D1 database**, variable name **`DB`**, that database. Save.
4. **Edit code**, replace everything with `sync/worker.js`, **Deploy**.

To delete made-up entries, in the same Console: `DELETE FROM place_votes WHERE place = 'space:…'` and the same for `place_totals`.

## Feedback

A form for feedback, requests and problems, in the place of a contact address: Settings, **Feedback**, a link in About and on the privacy page, or `#feedback` at the end of the address.

- **What is sent:** the kind and the text (10 to 2,000 characters). An email address only if somebody wants an answer. The form asks people to leave out personal information. It also says how long it was open, which isn't kept. Messages from before 2027 can have the page and "phone" or "computer" too.
- **Who can read it:** only the owner of the database. They are on the [dashboard](#dashboard), which needs the admin key and a code by email; the Worker has no other route that gives a message back.
- **How long:** a message 365 days, an email address 180 days. The first visit of a day deletes what is older.
- **Against spam,** without a captcha: a field people don't see (a password manager can fill it in too, so such a message is kept, with "Possible spam" on the dashboard, but not what was in the field; at most 50 of these a day), at least 3 seconds between opening and sending, at most 3 links, 10 messages from one IP address in 10 minutes (only in the Worker's memory), 200 a day from everybody together, and the same text only once a day.
- **Nothing gets lost:** what is typed stays on the device (`feedback` in localStorage) until it has arrived, also after a failure, a closed popup or a reload.
- **On or off:** like the reports, by `features` in `GET /ratings`. Without the table, or with an older Worker, nothing on the site or the privacy page speaks of it. To switch it off, delete the table (this deletes the messages too, and a running Worker may notice it only the next day): `DROP TABLE feedback;`
- The rules for a text and an address are in `sync/worker.js` and in `site/js/feedback/data.js`: change them in both, `scripts/test_feedback.mjs` compares them.

Setup: the steps of [Place ratings and reports](#place-ratings-and-reports), nothing more. If they are done already: run `sync/schema.sql` in the **Console** again (not needed for the mark for possible spam: it is in the column `state`), then deploy `sync/worker.js` again.

## Dashboard

`site/admin/dashboard.html`, for the owner alone: visitors and page views, devices, pages, errors, files that couldn't be loaded, uptime, the age of the data, ratings, reports, and the messages from the form, for 7, 30 or 90 days. Nothing links to it. **Look at it without signing in:** `dashboard.html?demo=1` shows invented numbers.

- **Signing in takes two steps:** the admin key, then a code of 6 digits that goes to hello@polystudy.ch. The key alone opens nothing. The address is a constant in the Worker (`ADMIN_EMAIL`), nothing that the browser sends can change it.
- **The key** is the secret `ADMIN_KEY` of the Worker, never in the repo: at least 20 characters. The page sends it only in a header, only to the sync service, keeps it only in memory until the code was right, and never saves it. Without the secret the routes answer 404 like unknown ones. Five wrong keys or tokens from one IP address (only in the Worker's memory), and nothing works from there for 10 minutes. The routes answer only the published site, not localhost.
- **The code** works for 10 minutes, once, 5 tries, and only on the page that asked for it. One a minute, 3 a day. They have their own count, so nobody can use them up through the [email login](#email-login); together with its 97 they are the 100 mails a day of Resend's free plan. A mail that couldn't be sent counts too.
- **The login** is a random token that works for 30 days, only for `/admin/`. The browser keeps it until the tab is closed, or longer if "Stay signed in" is ticked. "Sign out" ends it on the server too.
- **What the service keeps:** only hashes, in `login_codes` and `login_sessions`, with `admin` as `who`. They depend on `ADMIN_KEY`: **a new `ADMIN_KEY` ends every login on the dashboard at once** and starts the count of codes again. A mail with a code that you didn't ask for means that somebody has the key: change it.
- **It needs all that the email login needs** (`LOGIN_SECRET`, the sending service, the tables). If something is missing, the dashboard stays closed and says what. There is no way in with the key alone.
- **What is counted** (`site/js/hits/`): how often each page is opened, the first visit of a browser on a day with the kind of device (by the size of the screen) and whether it is the app on the home screen, errors in our own files (file, line, and a message from which everything in quotes, numbers and addresses is taken out), and which file or part of the service couldn't be loaded. The browser sends it once, when the site is left (`sendBeacon`). A visitor is a browser on a day: it remembers the day itself (`countedOn`), so nobody gets a number.
- **What is kept** (`hits` in `sync/schema.sql`): only totals per day, for 400 days. No IP address, no browser, no time.
- **What isn't counted:** test mode, localhost, the guided tour, the admin and privacy pages, browsers steered by a program, with "Do Not Track" or "Global Privacy Control", or after switching off **Count my visits** (Settings, About; `countOff`).
- **Limits:** a bundle writes one row for each thing in it and one more: 4 for the first visit of a day with two pages, 2 for a later one with one page. At 60,000 rows a day (`DAY_MOST.hits`, about 15,000 such first visits) the counting stops until the next day, and ratings, reports, messages and sync go on. D1's free plan has 100,000 rows written a day. At most 40 different errors and 40 different files a day have a line of their own.
- **Uptime and age of the data** (`checks`): the Worker's cron trigger opens the start page and `data/status.json` every 10 minutes, a failed check is tried twice. Slow means over 3 seconds. GitHub Pages may answer with a copy that is some minutes old, then the data looks older than it is. Without the trigger the tiles say "Not set up".
- **The change in %** compares full days, without today, and only shows once the time before was counted too.
- What a hit looks like is checked in the Worker too (`HIT`): change it there, in `site/js/hits/` and in `api/stats.py`. `scripts/test_dashboard.mjs` compares the first two.

Setup: the steps of [Place ratings and reports](#place-ratings-and-reports) with the newest files, the Worker's side of the [email login](#email-login), then in the Worker (**Settings**): a **secret** `ADMIN_KEY`, and a **cron trigger** `*/10 * * * *`. Exact steps: [docs/NIGHT.md](docs/NIGHT.md), "4/8". If `SYNC_URL` changes, change the address in the `Content-Security-Policy` of `dashboard.html` too (a test compares them).

## Study buddy (off)

"I'm at this library", for friends with your link. **It is switched off**: `BUDDY` in `site/buddy.js` is the only switch. While it is off nothing of it is loaded, shown or asked; a friend's link only loses its token from the address.

- **Who sees what:** whoever makes a link is the one seen. Friends open `#buddy=<token>` and see the name, the library and since when: a line on Home and Study places, a label on the map. They ask every 2 minutes and when the app comes back to the front, for up to 10 friends, and can hide each one.
- **Where:** not a position but a zone (`site/zones.js`): 100 m around a building with study places; buildings within 200 m of each other share one. After a change of `BUILDINGS`, or when a new building gets study places: `node scripts/make_zones.mjs`. The zones' ids are in people's phones, so look at the difference first.
- **By hand or by itself:** Settings, Study buddy has "I'm here now" and "I left". `buddy-setup.html` explains how an iPhone (Shortcuts) or an Android phone (MacroDroid) does it on arriving and leaving.
- **What the service keeps** (routes at the top of `sync/worker.js`): the name (up to 20 characters), the zone, since when, whether it is paused, and only the SHA-256 of the two random tokens. The place goes when you leave, on a pause, and after 10 hours; the link after about 13 months without a change, or when it is erased. No position, no earlier places, no IP address or browser. A pause or a new link can take about a minute to reach everyone.
- **What a device keeps** (localStorage): `buddyMe`, your link; `buddies`, your friends' links and names. The write token in `buddyMe` can move you: it is only shown on the page for the phone.

To switch it on: deploy `sync/worker.js` (see above; the same `FAVS` namespace), keep **Workers Logs** off in the Worker's settings (the addresses contain the tokens), try it with [test mode](docs/TESTING.md), then set `BUDDY = true`. Every arrival is one KV write of the free plan's 1,000 a day, which the favourites share.

## Timetable

Settings, Timetable opens a page of its own, `#timetable`; it isn't in the menu bar. Somebody opens a calendar file (.ics) there, chooses which exercise times they go to, and sees the week, on a phone one day at a time. **All of it stays in that browser** (localStorage, `lessons`): it is never sent, not with a sync code, a message or the counted visits. The page isn't counted either, and an error in its code is reported without its words, because the name of a course could be in them (`isPrivate` and `errorHit` in `site/js/hits/data.js`).

- **ETH's file** (myStudies) has one event per lesson, a new UID each time, no time zone, and `Course (for some) (U) Lecturer` as the title: the type is the last (V), (U) or (P). The course number and the link are in the description. (G), (S), (K), (A), (R), (D) and (E) count too, but only when none of the three is there and the lesson has a course number.
- **Other calendars** work as well: repetitions (daily to yearly, with their exceptions and changed single days), time zones, whole days. Times are shown as in Zurich. Lessons more than 400 days ago or 800 days ahead are left out.
- **A slot** is the same course number, type, weekday, time and room (`slots.js`). The dates are the real ones, so a free week is free. Choices belong to a slot, so they survive a newer file. What moved is only recognized when exactly one slot of its kind is missing and one is new; otherwise it is "Gone" and "New".
- **"Not going"** in the popup of a lesson: on one date or every week, with single dates somebody goes all the same. It works at once, without Save. The lesson stays in the calendar, gray and crossed out, and stands behind the ones at the same time that somebody goes to; the day plan leaves it out. It isn't "Hide": a hidden lesson is gone from the calendar, also when it is marked, and the mark is still there when it is shown again. Kept in `picks` as `skip` (every week), `skipOn` and `goOn` (dates, they win over `skip`), so it belongs to a slot like the other choices. In a newer file the dates that a slot doesn't have any more are forgotten. Two rooms at the same time are two slots, each with its own mark.
- **A broken file** changes nothing: also one that stops in the middle, is bigger than 5 MB, or repeats without an end. After a newer file, "Take it back" brings the older one back, until something else is changed.
- **Every text of the file is somebody else's.** It is cut to a length, loses its control characters, and goes through `esc()` or `fill()`. Links are only http and https.
- **Colors:** 8 pairs, `--tt1-bg`/`--tt1` to `--tt8-bg`/`--tt8` in `css/tokens.css`.
- For other pages (the day plan) the top of `site/js/timetable/data.js` says what there is: `slotsKept()`, `lessonsOn(date)`, `setRoom(key, room)` and so on. `lessonsOn()` also has the lessons somebody doesn't go to, marked `isSkipped`: whoever asks where somebody is leaves them out.

## Day plan

Settings, Day plan opens `#dayplan`: for a day, where to go after each lesson of the [timetable](#timetable). It uses only the lessons somebody kept and goes to (the others are in a line above the plan that opens them), and like the timetable it stays in the browser: nothing is sent, the page isn't counted.

The rules are in `site/js/dayplan/plan.js` (plain functions, tested on invented days), what the site knows of a date in `world.js`. In short:
- **A study place** near the last and the next room: open the whole time, at least 30 minutes at the table (`STAY`), not full (80 %) if there is another one. How full it gets at most weighs as much as 3 minutes of walking per 10 %. A free classroom is among the others.
- **Lunch** once a day, as close to noon as the lessons allow, only what fits the dish and allergen filters; what isn't sure comes later and says so. A mensa has to serve for 15 more minutes.
- **Ways** on foot as everywhere on the site. Between the campuses `RIDES`, minutes from door to door, plus `MARGIN`: the one between Zentrum and Hönggerberg is ETH's own 15 minutes for its shuttle and 10 for the stop, the others are estimates.
- **What isn't known isn't guessed**: menus, bookings and levels of a day that is too far away are left out, and the page says so. A level from another period (holidays, semester) doesn't count.
- **A room that is missing** is asked for once (`setRoom()`, `setNoRoom()` in `js/timetable/data.js`). Without it the plan starts from the last known place and says so.

Never put a real timetable into this public repository, also not in a test or a picture: `site/js/test/timetable-example.js` makes an invented one.

## Email login

Type an email address, get a code of 6 digits, type it: logged in, without a password. **It is switched on**, with Resend as the mail service. Two things must be on before anything of it shows: `LOGIN` in `site/js/service.js` (it is `true`), and the Worker (the secret `LOGIN_SECRET`, a sending service and the tables). Until the Worker says `login: true`, nothing of it is loaded, shown or asked. Only who is logged in already keeps the account button while the service can't be reached.

It is in two places, which share what is typed and sent: **the account button** in the top bar (the word "Log in", or a person with a check) with its panel, and Settings, Sync, which also has "Log out everywhere" and "Delete my account". The button measures the bar (`fit()` in `site/js/login/button.js`): where the word doesn't fit there is a person instead, and if that isn't enough (a tablet, or another time picked and the bell) the location and the time get shorter too, as on a phone.

- **What it is for:** an account only knows which sync code is its own. Logging in connects a device to that code, the rest stays with [the sync](#favourites-sync), and sync codes go on working without any account. The first device's code becomes the account's, or a new one is made. A later device with another code is asked before it switches, and the favorites of both are kept.
- **What the service keeps** (`login_…` in `sync/schema.sql`): no email address. Only an HMAC-SHA-256 of it with `LOGIN_SECRET`, the sync code, and two days (made, last used). Of a code only an HMAC, of a login only the SHA-256 of its random number. The address is used for the one mail and never logged. Codes are deleted on the next day, a login after 12 months, an account 400 days after it was last used.
- **What a device keeps** (localStorage): `login`, the secret number and the sync code; `loginAsk`, the address and what belongs to a code, for 10 minutes at most.
- **A code** works for 10 minutes, once, 5 tries, and only in the browser that asked for it. A new one makes the old one void. Tries are counted in the database before the code is looked at, so guessing from many places at once doesn't help.
- **Limits:** one code a minute and 5 a day per mailbox (`kim+1@` counts as `kim@`), 10 per network in 10 minutes (only in the Worker's memory), 97 a day for everybody (`DAY_MOST["login-code"]`).
- **Log out everywhere** ends every login and gives the account a new sync code; the old one is blocked (`410`), so a lost device can't sync any more. **Delete my account** asks whether what is saved under the sync code goes too. Then that code is blocked as well, or another device would put its copy back.
- **The answers don't tell** whether an address has an account: that is only looked up once its code was right.

What is left, on purpose or because it can't be helped without a captcha:

- Somebody can ask for codes for an address that isn't theirs: at most 5 mails a day arrive there, and its owner may have to wait until the next day to log in anew. With many addresses somebody can use up the 97 of a day: then nobody can log in anew until midnight. Who is logged in, and sync codes, aren't affected.
- 5 codes with 5 tries are 25 guesses a day per mailbox: a chance of 1 in 40,000 a day.
- A lost and unlocked phone shows the sync code, and its mail app gets new codes. "Log out everywhere" helps against the first, not against the second.
- The sync code is still a key by itself, as before: whoever knows it can use it, also as the code of their own account, and block it from there. The favorites on the devices stay.
- KV can answer with an older value for about a minute, so a blocked code can work that long somewhere else.
- Whoever has both the secret and the database can check whether a certain address has an account.
- The sending service sees the address and the code.

**The sending service** is [Resend](https://resend.com), the entry `mail` in `SENDERS` in `sync/worker.js` (between the two lines with `====`), chosen with the Worker's variable `LOGIN_SENDER` = `mail`. The other entry, `test`, is only for the tests.

- **What it needs:** the secret `MAIL_KEY` (its key) and the variable `MAIL_FROM` (`hello@polystudy.ch`). The domain polystudy.ch must be verified at Resend, by entries in its DNS.
- **What it gets:** the address, the subject and the mail as HTML and as plain text, nothing else. Its request has a `User-Agent`, because Resend refuses requests without one and Workers don't send one by themselves.
- **When it refuses** or takes longer than 8 seconds, people read that the email couldn't be sent. The reason is not logged: look it up in Resend's dashboard.
- **Limit:** its free plan sends 100 mails a day (December 2026), so `DAY_MOST["login-code"]` is 97.
- **Where the data is:** in the USA, with the texts of the mails, kept for 30 days (Resend's own pages, December 2026). The privacy page names it. Leave the tracking of opens and clicks off there.
- **The mail** (`MAIL`, next to it) is in English, from PolyStudy, with a link to https://polystudy.ch/. It has an HTML version with a big code, light and dark as the mail app wants it, and a plain text version for mail apps without HTML. The HTML loads one picture, the icon, from polystudy.ch. The login only has to work there.

Steps for the Worker: [docs/NIGHT.md](docs/NIGHT.md), "5/8". **Never change `LOGIN_SECRET` afterwards:** every account hangs on it.

## Sharing and fixed links

A share icon stands next to the X in the popups of study places, classrooms, buildings, dishes and food trucks, and on the cards of the map (also the mensas'). Settings and the ⋮ menu share the site itself.

- **How** (`share()` in `site/js/share.js`, the only place): the phone's own menu (`navigator.share`), called right in the tap, or iPhones refuse it. Where there is none, or it fails, a popup with Copy link, WhatsApp, Telegram and Email: plain links, nothing of these companies is loaded.
- **What:** a title, a short text (name, building, for a dish also mensa, day and the price for students) and a link. Nothing that is old soon, and nothing about who shares.
- **Fixed links** (`site/js/links.js`) name what they are about: `#place=hg-g-14-1`, `#room=hg-e-3`, `#mensa=eth-9`, `#dish=eth-9-lunch/2026-12-16/rosti`, `#truck-pita-s`, `#bld-HG`, `#map-study-HG`. The address in the browser changes to it when a popup opens. Links with a number (`#place-12`, the position in the list) are only used inside the page; old ones still work.
- **What is gone** (a place, a truck, a dish of a day that is over) opens its page with a line that says so, never another place. Something of the other university shows although only one is chosen, without changing the setting.
- **The address of the site** is wherever it is open now (`siteAddress()` in `site/js/links.js`), so nothing has to change with the domain. Only the preview picture in `index.html` (`og:url`, `og:image`) has it written out, see [MOVE.md](docs/MOVE.md).
- **Shortcuts:** on Android, holding the app's icon offers Study places, Classrooms, Mensa and Map (`shortcuts` in `site/site.webmanifest`, English only). iPhones don't have that for web apps.

## Quick links

myStudies, Moodle, OLAT, course catalogues, library search, webmail, module booking and ASVZ, for the chosen university or both: on the start page (until somebody closes it there) and in Settings. The addresses, and where they are from, are in `site/js/quick-links.js`. To change one, look it up on the university's own page.

## Languages

English, German (Swiss spelling, "du"), French and Italian ("tu") and simplified Chinese. The first of the browser's languages that the site
has decides, until somebody picks one in Settings (Appearance), in the ⋮ menu or on the welcome card of the guided tour; then the page loads again (and
the welcome card comes back, `comeAgain` in `site/tour-due.js`). Only the file of the language in use is loaded.

- **Change a text:** in `site/i18n/en.json` and in the other files under the same key. `{n}` and other values in braces stay as they are. A text for
  one and for many: `{"one": "{n} place", "other": "{n} places"}`.
- **A new text** never goes into the code: put it into all files and use `t("section.key", { name: value })` (`tx` in files where `t` is a time), or
  `data-t="section.key"` in `index.html`. Values from other people are escaped before.
- **The privacy page** has its English in `privacy.html`; `site/i18n/privacy/<language>.json` has each sentence with its translation. A sentence that
  changes there has to change here too.
- **A new language:** its code and name in `LANGUAGES` and `LOCALES` (`site/js/i18n.js`) and in `all` of the small script at the top of `index.html`
  and `privacy.html`, the two files, and the tour's pictures (`node scripts/render_tour.mjs <language>`; without them iPhones get the live tour). Only
  when it is complete, and looked at, also in `READY` and in `ready` of both scripts: until then nobody can choose it.
- `node scripts/test_languages.mjs` fails for a text that is missing, that nobody uses, that still stands in the code, or whose values don't fit.
  `node scripts/test_languages_browser.mjs - de` opens every page, popup and state of test mode in German and finds English that is left and words that
  don't fit.
- **Not translated:** names of places, courses, people and dishes, what the food trucks and closures say in their own words, test mode, the owner's
  page and the emails of the login.
- **Flags** (`site/js/flags.js`, `site/img/flags/`) stand next to the names, for the eyes only. In the select it is the emoji, but only where the device shows it as a flag: Windows doesn't, there the picture stands in front.
- **Which word for what,** and how each language is written: [docs/LANGUAGES.md](docs/LANGUAGES.md).

## Settings

In the ⋮ menu at the top right. Everything is saved on the device (localStorage), nothing on a server, except what you sync, your stars (for the average), your reports (for a day) and the messages you send.

- **Sync**: the code that connects your devices, the last changes, undo.
- **Study buddy**: only when it is [switched on](#study-buddy-off).
- **Email login** (under Sync, and behind the account button in the top bar): only once the service has [the login](#email-login).
- **Appearance**: the [language](#languages), the look (Default: every page dark, only the map light, whatever the system says; Light or Dark: all of them), one or both
  universities, exam mode, the price group for the mensas, food trucks, and your favorites.
- **Phone app** (phones only): how to add it to the home screen, and the reminder for it.
- **Location**: live location, or a home base for the walking times.
- **Map**: falling snow, animations, weather effects, season effects.
- **Timetable**: opens [its page](#timetable).
- **Day plan**: opens [its page](#day-plan).
- **Feedback**: the [form for messages](#feedback), only while the service takes them.
- **Quick links**: the [pages of ETH and UZH](#quick-links), and whether they show on the start page.
- **Share**: the [site itself](#sharing-and-fixed-links), its link and a QR code. **About** (the tour, the [privacy page](#privacy-page), credits, how old the data is, Update now).

## Health check

Every update run checks that each part of the data is fresh (`scripts/health.py` → `site/data/health.json`): ETH and UZH occupancy (daytime), room bookings (every 8 h), forecast and trends, and that today's occupancy is being saved. The site's footer shows the result, and a bell with a note ("Data may be out of date") appears next to Today when the runs themselves stopped (the last one more than 60 minutes ago).

When a new problem shows up (or is still there a day later), the run's last step fails on purpose, so **GitHub emails you** (Settings → Notifications → Actions, "failed workflows", on by default). If the timer at cron-job.org stops, nothing runs and nothing can email: turn on cron-job.org's own notifications for the job ("on failure" and "when disabled").

The occupancy history (`.history` in the `data` branch) trims itself: every day is kept for 60 days, after that only the weekdays inside a semester or Lernphase and every day of an exam session, and nothing older than ~13 months. The forecast uses all of it.

## Run locally

Needs Python 3, curl and (for the tests) Node.

```bash
./scripts/fetch_live.sh && python3 scripts/scrape_rooms.py
python3 -m http.server 8765 -d site      # open http://localhost:8765
npm test                                 # site logic (Node)
node scripts/test_share.mjs              # links with a fixed address: any order, deleted places, nonsense; and that everything shared is encoded
node scripts/test_share_browser.mjs      # sharing in the browser: with the phone's menu, without it, closed, refused; links on another device (needs Playwright and data)
node scripts/test_quick_browser.mjs      # quick links, flags and shortcuts in the browser (needs Playwright and data)
node scripts/test_places.mjs             # place ratings and reports: the sync service with a pretend KV and D1, and the site's side of it
node scripts/test_places_browser.mjs     # the same in the browser: every step on phones and desktop, midnight, offline (needs Playwright and data)
node scripts/test_map_browser.mjs        # the labels on the map: the short name on the chosen one in every mode, why a card shows all seats, and Animations against Reduce Motion (needs Playwright and data)
node scripts/test_feedback.mjs           # messages: the sync service with a pretend KV and D1, what is kept and for how long, and the site's side of it
node scripts/test_feedback_browser.mjs   # the form in the browser: phones and desktop, keyboard, failures (needs Playwright and data)
node scripts/test_dashboard.mjs          # counting visits, the check of the site, the owner's login and routes: what is kept, limits, key, code, token
node scripts/test_dashboard_browser.mjs  # a visit and the owner's page in the browser (needs Playwright and data)
node scripts/test_login.mjs              # login by email: the sync service with a pretend sender, KV and D1, and the site's side of it on several devices
node scripts/test_login_browser.mjs      # the login in the browser: switched off, and the whole way switched on (needs Playwright and data)
node scripts/test_timetable.mjs          # the timetable: calendar files, slots, a newer file, what is kept
node scripts/test_dayplan.mjs            # the day plan: every rule, with invented days
node scripts/test_dayplan_browser.mjs    # its page in the browser (needs Playwright and data)
node scripts/test_calendar_browser.mjs   # the calendar buttons in "Date and time" and on the day plan (needs Playwright)
node scripts/test_timetable_browser.mjs  # its page in the browser: phones and desktop, fingers, keyboard, harmful files, nothing is sent (needs Playwright and data)
node scripts/test_buddy.mjs              # study buddy: the sync service with a pretend KV, and the site's side of it
node scripts/test_zones.mjs              # study buddy: the circles round the libraries
node scripts/test_languages.mjs          # every text is there in every language, and none stands in the code
node scripts/test_languages_browser.mjs  # the languages in the browser: nothing English is left, everything fits (needs Playwright and data)
node scripts/test_allergens.mjs          # the allergen filter, and that every name in the menus is known
node scripts/test_photos.mjs             # smaller photos, and the photos kept on the device
node scripts/test_offline.mjs            # the list of what a device keeps: nothing a page needs is missing (needs bash)
node scripts/test_offline_browser.mjs    # offline, bad internet, updates that break off, days later, sent later, a full device; "slow days": only these parts (needs Playwright)
node scripts/check_paths.mjs             # 3D map: nothing drives or walks through walls, water, the ground or each other
python3 scripts/test_stats.py            # visit counting
python3 scripts/test_uzh.py              # UZH, ZB and Infozentrum parsers
python3 scripts/test_forecast.py         # occupancy forecast
python3 scripts/test_certainty.py        # how sure the forecast is
python3 scripts/test_closures.py         # closures, and that closed days stay out of the forecast and the trends
python3 scripts/test_draft_closures.py   # what is read out of the calendars of ETH and UZH, public holidays
python3 scripts/test_auto_closures.py    # closures by themselves: odd lists, lines by hand, once a day
python3 scripts/test_closure_workflows.py # from an issue to a pull request (needs git)
python3 scripts/closures.py --check      # the lines written by hand: closures, special days, exam hours
python3 scripts/test_weather.py          # MeteoSwiss' measurements
python3 scripts/test_menus.py            # mensa menus (ETH's menu answer, dish names)
python3 scripts/test_foodtrucks.py       # food trucks: the plan, ETH's season, holidays, what is kept by hand
python3 scripts/test_outdoor.py          # velo parking and fountains: the city's data, OpenStreetMap, what can be drunk, doubles
node scripts/test_outdoor.mjs            # "Outside" on the map: shared bikes, old data, joined pins, popups
```

`.github/workflows/check.yml` runs all of these but `check_paths.mjs` and the ones that need a browser (`*_browser.mjs`) on every pull request and every push to `main`.

## Test mode (temporary)

Open the site with `?test=1` to fake the time, season, data, location and more: see [docs/TESTING.md](docs/TESTING.md), also for how to remove it before release.

## Deploy (the original server setup)

**Moving this site to an own server:** [docs/MOVE.md](docs/MOVE.md) has the exact steps, also for removing test mode and `noindex` afterwards.

This is how the original site ran on its creator's server. It isn't used here, but it's kept for reference. Same layout as Poly+Uni Agenda on the same VPS:

- The site is its own small Caddy container, `eth-room-finder-web`, on the network of the Caddy container that owns ports 80/443 (solidtime's). That front Caddy forwards the subdomain to it.
- The data jobs are systemd timers that run as a `roomfinder` system user, which can only write `site/data/`.
- If a job fails, you get a phone notification through ntfy. The installer reuses Poly+Uni Agenda's topic.

### First time

1. **DNS:** add an A record for the subdomain (e.g. `rooms`) pointing to the VPS.
2. **Clone and install:**
   ```bash
   sudo mkdir -p /opt/eth-room-finder && sudo chown "$USER": /opt/eth-room-finder
   git clone https://github.com/polyuni/finder.git /opt/eth-room-finder
   sudo bash /opt/eth-room-finder/deploy/install.sh rooms.example.ch
   ```

The installer:
- installs `python3` and `curl`
- creates the `roomfinder` user
- writes `/etc/eth-room-finder.env` with the address, a generated stats password and the ntfy topic
- enables the timers
- starts the site container
- adds a `rooms.example.ch { reverse_proxy eth-room-finder-web:80 }` block to the front Caddy's Caddyfile. It writes the file in place, validates it, and restores the backup if Caddy rejects it.
- fetches the first data

If it can't tell which container is the proxy, run it again with `PROXY_CONTAINER=solidtime-caddy-1` before `sudo`.

### Updating

Push to `main`, then on the VPS (as your normal user, not with `sudo`):

```bash
/opt/eth-room-finder/scripts/update.sh
```

It runs `git pull --ff-only` and then re-runs the installer, which keeps the data, the password and the address.

### Rolling back

```bash
cd /opt/eth-room-finder && git checkout <commit> && sudo bash deploy/install.sh
```

To remove the site entirely:

```bash
sudo systemctl disable --now eth-room-finder-live.timer eth-room-finder-rooms.timer
cd /opt/eth-room-finder/deploy/docker-web && docker compose down
```

Then delete the site's block from the front Caddyfile (with `nano`, not `sed -i`, which breaks its single-file mount) and reload that Caddy.

### Troubleshooting

- Jobs and their next runs: `systemctl list-timers 'eth-room-finder-*'`
- Job logs: `journalctl -u eth-room-finder-live -u eth-room-finder-rooms -n 50`
- Site doesn't load: `docker logs eth-room-finder-web`
- HTTPS or 502 errors: `docker logs solidtime-caddy-1 --tail 50`
- Stats password: `sudo grep STATS_PASSWORD /etc/eth-room-finder.env`. To change it, edit it there, delete `deploy/docker-web/stats-users.caddy` and re-run the installer.

## Stats (original server only)

The same anonymous statistics as Poly+Uni Agenda (`api/stats.py` is ported from it). Open `https://<subdomain>/stats` and log in as `admin`.

- **What it shows:** visitors and page views per day, where visitors come from, searches, filters, most opened places and buildings, Near me use, devices, time of day, language, and new vs returning visitors.
- **How it counts:** the page sends small "hits" to `/api/hit`. Bots don't run the page's JavaScript, so they're never counted.
- **What it stores:** only daily totals in `/var/lib/eth-room-finder-stats/stats.json`. No cookies and no IP addresses. A visitor is recognised for one day through a hash with a salt that is thrown away at midnight.
- **The bundles of this site** (`site/js/hits/`, see [Dashboard](#dashboard)) are understood too, `{"hits": [{"t": "view", "page": "study", "n": 2}, {"t": "first", "device": "phone", "app": true}, {"t": "error", …}, {"t": "failed", …}]}`: "first" is then the visitor, without a hash. They go to the Worker, also from an own server; to send them here instead, change the address in `send()` in `site/js/hits/main.js` to `/api/hit`. The ratings, reports and messages stay with the Worker either way.
- **Leaving out your own devices:** open `https://<subdomain>/?notrack=1` once on each device, and `?notrack=0` to count it again.

## Maintaining the data

- **A room is missing** (e.g. a department room like `CAB H 56`): add it to `scripts/extra_rooms.txt` as `BUILDING FLOOR ROOM`.
- **A building has no distance:** add its coordinates to `BUILDINGS` in `site/logic.js`. Take them from the Google Maps link on `https://ethz.ch/en/utils/location.html?building=XYZ&floor=..&room=..`.
- **Forecast:** each weekday and half hour is a weighted average of the same weekday in the same period (`scripts/periods.txt`), last week counting double the week before. An earlier semester, Lernphase or exam session counts half, faded from its own last week, so that it doesn't vanish next to the new one. With fewer than 4 such days, semester days of the same weekday join for half each, newest first, until it is 4 (in the exam session Lernphase days before them); if that isn't enough, other weekdays do. Days of an exam session never join a normal day. Holidays and breaks in `scripts/special_days.txt` are left out: add next semester's dates from ETH's academic calendar.
- **A food truck's website or menu:** add its line to `scripts/truck_links.txt` (only if it is clearly the same truck). A menu goes to `scripts/truck_info.json`, copied word for word from their website: `"menu": {"source": "https://…", "checked": "2026-12-23", "dishes": [{"name": "…", "price": "14.50", "veg": "vegan"}]}`, `price` and `veg` ("vegan" or "vegetarian") only where the website says so. After 3 months the site shows only the link, so check it again and change the date. `python3 scripts/test_foodtrucks.py` finds mistakes in both files.
- **Velo parking and fountains** (once, then about once a year: they rarely change): the city's servers don't take connections from GitHub's machines, so what is on the map is from OpenStreetMap. For the city's own lists, on a PC, in this repository: `git pull`, then `python3 scripts/fetch_outdoor.py --pc`. It reads them, shows the columns and how many points each campus gets, writes `scripts/outdoor.json` and says how to put it on GitHub. A list that was never read shows as "Not available right now" under its switch. OpenStreetMap refuses GitHub on some days; the data update then tries again the next day. If GitHub gets through one day, whatever was read last counts. The workflow "Read the outdoor data now" (Actions) tries all of them from GitHub and says how many points each campus gets.
- **ETH's food truck season:** comes by itself. If ETH's page is rebuilt and can't be read, the workflow's log says "food truck season: …" and the last dates stay; change `SPANS` in `scripts/truck_season.py` then.
- **Something is closed for a while:** holidays come by themselves, for the rest add a line, see [Closures](#closures).
- **Opening hours look wrong:** they're parsed from ETH's text (`openingStatus` in `site/logic.js`), because ETH's own `isOpen` flag is unreliable. Add a case to `scripts/test_logic.mjs` when you fix one.

## Closures

**Holidays come by themselves**, nobody has to write or merge anything. The first data update of each day (`scripts/auto_closures.py`, run by `fetch_live.sh`) reads

- the public holidays of the canton of Zurich, worked out from the date of Easter (they close both universities and the Zentralbibliothek),
- ETH's academic calendar,
- UZH's list of opening hours on holidays (it doesn't always answer GitHub, see below),
- the ETH Library's table of special opening hours (reading room, architecture and civil engineering, GESS and green library),
- the Mathematics Library's closed days and reduced hours and
- the Zentralbibliothek's list of special hours, of its reading rooms,

and writes the closures of the next 400 days to `closures_auto.txt` on the `data` branch. The site puts them together with the lines in this repository. What happens when:

- **A list doesn't answer, looks different or says something odd** (a closure over 21 days, only days that are over, a place nobody knows, many more lines than last time, most of them gone): its last good lines stay. Something odd is reported at once, silence after three days, by the same email as other data problems (`scripts/health.py`). `closures_auto.json` on the `data` branch has the details.
- **UZH doesn't answer:** now and then UZH's network doesn't answer GitHub's servers at all, for minutes or hours, although the page opens on a PC. So UZH's list, and only this one, is asked for again every hour until it answers. Until then the newest of these counts: its last good lines, the copy of the page in the Internet Archive (`web.archive.org`, which takes one every few months; looked at once a day) and `scripts/uzh_holidays.txt`. There is no email about it, except for a single reminder when UZH was silent for three days and its last known day is 60 days away or less.
- **Reading UZH's list by hand** is only needed after that reminder. On a PC that can open UZH's page, in this repository: `git pull`, then `python3 scripts/auto_closures.py --uzh`. It reads the page, puts its days into `scripts/uzh_holidays.txt`, shows what changed and says how to put it on GitHub. If UZH doesn't list any new days yet, it says so and changes nothing: try again some weeks later, there is no second reminder for the same last day.
- **Half days** (Sechseläuten, the morning of 24 December) and words the script doesn't know close nothing. They are listed in `closures_auto.json` under `notes`.
- **“Closed except HG 10:00-16:00”** in one of the lists keeps that building open with these hours.
- **An automatic closure is wrong?** Say in `scripts/closures.txt` that it is open: `2027-05-01 UZH open=yes`, or `2027-05-01 HG open=10:00-17:00` for a building with hours. A line written by hand always counts before an automatic one.
- `python3 scripts/auto_closures.py --show` prints what the lists close in the next 12 months, and what can't be read. It changes nothing.
- The same on GitHub, to see whether GitHub can reach the lists: Actions > "Read the closure lists now" > Run workflow.

A library's page only ever closes that library. The Infozentrum has its closures in running text, which can't be read reliably, and the page of UZH's libraries (ub.uzh.ch) couldn't be looked at so far: what goes beyond the holidays above needs a line there. Mensas close by their own menu plans, see below.

**On a holiday** study places, classrooms, mensas and food trucks are closed. Exceptions:

- A mensa stays open only if a menu or hours were published for that very day (`official` in `menus.json`; a plan that is the same all year isn't enough). Each such day is written to the log of the update and to `closures_auto.json` under `open_anyway`.
- Places that an ETH card opens day and night stay open.
- The Zentralbibliothek goes by its own list: on some public holidays its reading rooms are open. A public holiday that isn't on its list closes it, a closure of UZH alone doesn't.

What stays open says “Holiday: opening hours may differ” (`hoursMayDiffer` in `site/logic.js`): when the place's university is closed, or when lines close at least 30 % of all places of that kind.

**For everything else** one line in `scripts/closures.txt` closes a place, a building or a university for some days (all of ETH: here or in `scripts/special_days.txt`, in the same form). The top of that file explains every field:

```
2026-12-24 2027-01-03 HG reason=holiday reopen=08:00-20:00 src=manual Christmas
```

- The site shows "Closed until 3 Jan · Christmas" and "Opens 4 Jan, 08:00 to 20:00" there, and a grey label with the date on the map. Closed places come last in every list and are never suggested ("Open then", best place, Go now, calmest day), on the day you look at, not only today.
- If several lines cover a day, one written by hand counts before an automatic one (`src=auto`), then the one that names the place most closely: place, building, UZH or ALL, ETH. Of two alike the one with `open=` counts. If another closure follows right after, its end is shown.
- Closed days are left out of the forecast and the Trends tab, for that place only (days in `special_days.txt`: for all).
- `scripts/fetch_live.sh` puts the lines of both files and the automatic ones into `site/data/closures.txt` for the site. `site/logic.js` and `scripts/closures.py` read them by the same rules; `scripts/closure_cases.json` has the cases both are tested with.

You don't have to write the lines yourself:

- **The form:** https://polyuni.github.io/finder/admin/closure.html (nothing links to it) makes the line, shows what visitors will read and opens a filled-in GitHub issue. The page itself stores and sends nothing.
- **An issue becomes a pull request:** `closure-issue.yml` takes the lines out of an issue with the label `closure`, or with a title that begins with "Closure:". It answers in the issue with the address of the pull request, or with what is wrong. Only issues of the repository's owner count. To try again, change the issue, take the label off and put it on again. That also helps when a pull request has a conflict because another one was merged first.
- **The check:** `python3 scripts/closures.py --check` goes through all lines written by hand: real days in the right order, known fields, places and buildings that exist, nothing twice. Lines that are over are only mentioned: leave closures in for 13 months, as long as the averages need them.

The workflow only opens pull requests: nothing gets to `main` without you. GitHub doesn't start `check.yml` by itself on them, so it checks the lines itself. To do once: **Settings → Actions → General → Workflow permissions**, tick "Allow GitHub Actions to create and approve pull requests". Without it you get a link that opens the pull request by hand.

The label `closure` comes with the first issue.

## Exam mode

**Settings → Appearance → Exam mode**: Automatic, On or Off. *Automatic* is on while the day you look at is in an exam session of `scripts/periods.txt` (the next ones: 25 Jan to 19 Feb and 9 Aug to 3 Sep 2027).

- Study places come sorted by "Quiet first": the ones ETH calls quiet, then those with some noise, the lively ones and those it says nothing about (all of UZH's), each group from empty to full. The list on the map does the same. Another order can still be picked, and the one you use for the rest of the year is kept.
- "Exam session" stands under the title of Study places.
- *Off*: no other order, no label, no exam hours. The forecast for exam days and "Exam session" next to the week on the Trends page don't depend on it.

**Exam hours**: one line in `scripts/exam_hours.txt` gives a place other opening hours for some weeks. The top of that file explains every field:

```
2027-01-09 2027-02-14 uzh:MathBib 09:00-17:00 days=sat-sun  math.ethz.ch/library/opening-hours.html, 11 Dec 2026
```

- They replace the normal hours on those days, also before the exam session begins, and the place says "Exam hours 09:00 to 17:00". A closure beats them.
- Only add hours you have seen at the source.
- `scripts/fetch_live.sh` copies the lines to `site/data/exam_hours.txt`; `site/logic.js` reads them.

## Credits

This project is **[PolyUni Room Finder](https://github.com/bquozon/ETH-room-finder) by [bquozon](https://github.com/bquozon)**. All credit for the code goes to him; this copy only adds the small changes listed at the top.

The free-rooms feature builds on **[roominfo_checker](https://github.com/ollie-sara/roominfo_checker)** by Oliver Saravanja ([@ollie-sara](https://github.com/ollie-sara)), which powers [Sick Room Finder](https://rooms.saravanja.ch). The idea and the way of reading ETH's room-booking API come from that project. `scripts/scrape_rooms.py` is a port of its scraper, used under the MIT license ([licenses/roominfo_checker-MIT.txt](licenses/roominfo_checker-MIT.txt)).

Study-space occupancy, room bookings and building locations come from ETH Zurich's public website. This project is not affiliated with ETH Zurich.
