# Night of 23 to 24 December 2026

Work in progress, the plan is in [NIGHT-PLAN-2.md](NIGHT-PLAN-2.md).

**Missing attachment:** `dashboard_layout.png` did not arrive. The dashboard (task 4) is made from the text in the plan. The other three files were there.

## 2/8: Place ratings and reports

New: study places can be rated with 1 to 5 stars (popup, average on the card). "Report" in the popup of study places and classrooms: closed, full, no Wi-Fi, no power, too noisy, something else, for classrooms "Room was locked". From 2 people on others see "3 people reported: closed today", until midnight. It changes nothing else on the site. All of it stays hidden until you have done these steps.

**Deploy steps** (Cloudflare dashboard, about 5 minutes; the site and the Worker may be updated in any order)
1. Storage & Databases > D1 SQL database > Create database. Name: `polyuni`. Location: Automatic. Create.
2. Open the database, tab Console. Paste everything from `sync/schema.sql`, Execute. The tab Tables must then list `day_counts`, `place_votes`, `place_totals`, `place_reports`, `place_report_totals`.
3. Workers & Pages > polyuni-sync > Settings > Bindings > Add > D1 database. Variable name: `DB` (capital letters), database: `polyuni`. Deploy. Leave `FAVS` as it is.
4. The same Worker > Edit code: replace everything with `sync/worker.js`, Deploy.
5. Settings > Observability: Workers Logs stay off.

**Check that it works**
- Open the site, then a study place: "Rate this place" is there. Give it stars, reload: "4.0 on average, 1 rating".
- Report "Too noisy" for the same place in two browsers (or one private window): "2 people reported: too noisy today" shows after a reload. "Take it back" in both.
- Nothing shows? On the site press F12, Console, and paste: `fetch("https://polyuni-sync.lolhalolha131.workers.dev/ratings").then((r) => r.json()).then((x) => console.log(x.features))`. `{places: true}`: it works, reload the site. `{places: false}`: the binding `DB` or the tables are missing. `undefined`: the old code is still deployed.
- To switch it off again: delete the binding `DB`.

**Check by hand:** the look on a real phone, one rating and one report. Test mode has a menu for every state ("Place ratings and reports").

**Not tested:** the real Worker and the real D1. Everything ran against the real `worker.js` and `schema.sql`, but with a pretend KV and D1 (the SQLite of Node). No Safari.

**Assumptions**
- The newest report of a device counts, and it can be taken back until the end of the day.
- Closed or locked is also reported and shown when the site already says "Closed".
- Average and number of ratings show from the first rating on, as with the dishes; reports from 2 on.
- Not on the map and not on the Trends page. Ratings aren't part of the sync code, so each device rates for itself.
- One person with two browsers counts as two: without accounts and without keeping addresses this can't be told.

# Open points

What is left from the night of 22 to 23 December 2026 (pull requests 41 to 51, all merged). Finished parts are deleted here; they are in the pull requests.

## Your to-dos

**Soon**
1. GitHub, Settings > Actions > General > Workflow permissions: tick "Allow GitHub Actions to create and approve pull requests". Otherwise the closure form only gives you a link.
2. GitHub > Settings > Emails: turn on "Keep my email addresses private". Merges made on the website carry your private address.
3. If there is a job for the closure drafts at cron-job.org, delete it. Holidays come by themselves with the data update.
4. Try the full tour once on an iPhone and an Android phone, mainly steps 4 and 5.
5. If the map stands still for you, "Reduce motion" is on in that device: Settings, Map, Animations turns it back on.

**By a date**
- 17 January 2027: the ZB's longer hours seem to end that day. Look at its page, then at `scripts/fetch_uzh_live.py`.
- 25 January 2027: the exam session starts. Open the pages named in `scripts/exam_hours.txt` and add the hours that are confirmed by then.
- December 2027: add the 2028 periods to `scripts/periods.txt`.

**Before release**
- The contact address in `site/privacy.html` ("[Contact address: to be added before release]"). The page says people can write there to have a sync code deleted early. To do that: Cloudflare, KV namespace, delete `favs:<code>` and `hist:<code>`. If you don't want to offer that, change the sentence.
- Test mode, `noindex` and the robots block out: steps 14 to 16 in [MOVE.md](MOVE.md).
- Only if you want the study buddy: [the steps below](#study-buddy-switched-off).

## Not tested

- Real phones, the real Cloudflare Worker, a real server, a real screen reader.
- `closure-issue.yml` has not opened a real pull request yet, only its parts were tested.
- `docs/MOVE.md`: Caddy, certificates, the timers running, the messages to your phone. Its step 10 checks these.

## Known problems and limits

- Exam hours: only the Mathematics Library's are confirmed. The ZB, the Infozentrum and the Informatics library are comment lines with their source in `scripts/exam_hours.txt`.
- Certainty numbers are low for now, because the history only starts on 11 December 2026.
- "Only UZH" shows no free classrooms from 24 December: UZH blocks all its rooms then.
- Some UZH study centres stay open with a card from 24 December to 3 January; the site shows them as closed too.
- UZH's places have no noise information, so they come last in "Quiet first".
- Study places in building BSS stay hidden: it has no coordinates, and it seems to be ETH's building in Basel.
- The 14 hour columns in Trends, Classrooms, are 20 px wide on a phone. More would be a redesign.
- What the sync service keeps under a code can't be deleted by the user, it goes about 13 months after the last change. Optional: a delete route in the Worker with a button in Settings.
- The map's frame rate: a smaller shadow map, fewer pixels on phones and at most 60 frames per second on 120 Hz phones would help, but the first two would be visible.
- `trends.json` is built and health-checked, but no page reads it. The Trends page uses `forecast.json` only ([UNUSED.md](UNUSED.md)).
- The README says the "out of date" notice comes after 40 minutes, the site uses 60. It also says the installer installs jq and goaccess, it doesn't.

## Decisions that may look like mistakes

- UZH, ETH and ALL don't close the Zentralbibliothek: it has its own holidays. Only a line for ZB does.
- Places an ETH card opens day and night stay open during a general closure, and so does a mensa with a published menu, unless a line names its building.
- Closed days are left out of the forecast, because the booking feeds block every room then.
- Days between two periods (Christmas week, early September) are a phase of their own for the forecast.
- Home's best place and Go now don't prefer quiet places in exam mode: that would send people across town.
- People who already use the app don't get the tour by itself, only through the menu.
- Pages are dark by default and only the map is light, whatever the system is set to.
- Fog and cloudy light on the map are switched off on purpose (`OFF` in `site/js/map/atmosphere.js`).

## Study buddy (switched off)

The only switch is `BUDDY = false` in `site/buddy.js`. While it is off, the rest isn't even loaded.

- Leaving names the library too (`?left=hg`): the circles overlap, and leaving HG after entering CAB would otherwise remove CAB.
- A pause or a new link can take about a minute to reach every friend, because Cloudflare's KV may answer with older values.

**To deploy, only when you want it**
1. Cloudflare dashboard > Workers & Pages > polyuni-sync > Edit code: replace everything with `sync/worker.js`, Deploy. The `FAVS` binding and the address stay the same.
2. In the Worker's settings, under Observability, keep Workers Logs off: the addresses contain the tokens.
3. Check that favourites still sync.
4. Set `BUDDY = true` in `site/buddy.js` and publish the site.
5. Settings > Study buddy: create a link, open it on another device, tap "I'm here now", "I left", then "Stop and erase".

**Phone steps** (create the link on the phone you carry, then Settings > Study buddy > Let my phone do it; names may differ by version)
- iPhone: Shortcuts > Automation > + > Arrive, choose the building and drag the circle to about the radius shown. Run Immediately. Action "Get Contents of URL": paste the arrive address, method POST. The same with Leave and the leave address.
- Android: in MacroDroid set up a geofence with the middle and radius shown. One macro for entering (HTTP request, POST, arrive address, no body), one for leaving. Allow location all the time. The free version has 5 macros, a library needs 2.
- To try out first: on iPhone, pasting coordinates in the place search and POST with an empty body; on Android, the HTTP request with POST and no body.
