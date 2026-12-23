# Night log

## Summary (23 December 2026)

All 11 tasks are done, each with its own pull request. Merge them in this order with "Create a merge commit".

| Pull request | State | To check |
|---|---|---|
| [41](https://github.com/polyuni/finder/pull/41) Closures | merged | `?test=1`, Clock: Closure day |
| [42](https://github.com/polyuni/finder/pull/42) Certainty number | merged | Trends, the pill under the big number |
| [43](https://github.com/polyuni/finder/pull/43) Exam mode | merged | `?test=1`, Clock: Exam session day |
| [44](https://github.com/polyuni/finder/pull/44) Closure tools | merged | `/admin/closure.html` |
| [45](https://github.com/polyuni/finder/pull/45) Snowmen | merged | `?season=winter#map`, zoom in |
| [46](https://github.com/polyuni/finder/pull/46) Guided tour | merged | `#tour` |
| [47](https://github.com/polyuni/finder/pull/47) Bug hunt | merged | Settings, Universities: Only UZH, then Study places |
| [48](https://github.com/polyuni/finder/pull/48) Study buddy, switched off | merged | `?test=1`, You and your device, Study buddy: On |
| [49](https://github.com/polyuni/finder/pull/49) Privacy page | open | footer, Privacy |
| [50](https://github.com/polyuni/finder/pull/50) Speed and accessibility | open | `#study`, Tab to Filters, Enter, Escape: you are back on Filters |
| [51](https://github.com/polyuni/finder/pull/51) Move guide | open | read [MOVE.md](MOVE.md) |

**Not finished, or not tested**
- Nothing was tried on a real phone, in Safari, on the real Cloudflare Worker or on a real server.
- Exam hours: only the Mathematics Library's are confirmed. The others are comment lines in `scripts/exam_hours.txt`.
- The closure workflows on GitHub were tested in parts, but have not opened a real pull request yet.
- Certainty numbers are low for now, because the history only starts on 11 December.

**Your to-dos, soon**
1. Settings > Actions > General > Workflow permissions: tick "Allow GitHub Actions to create and approve pull requests". Otherwise the closure tools only give you a link.
2. cron-job.org: a daily job for the closure drafts, see 4/11.
3. GitHub > Settings > Emails: turn on "Keep my email addresses private". Merges made on the website carry your private address.
4. Try the full tour once on an iPhone and an Android phone.
5. If the map stands still for you, "Reduce motion" is on in that device: Settings, Map, Animations turns it back on.

**By a date**
- 17 January 2027: the ZB's longer hours seem to end that day. Look at its page, then at `scripts/fetch_uzh_live.py`.
- 25 January 2027: the exam session starts. Add the exam hours that are confirmed by then.
- December 2027: add the 2028 periods to `scripts/periods.txt`.

**Before release**
- The contact address in `site/privacy.html`.
- Test mode, `noindex` and the robots block out: steps 14 to 16 in [MOVE.md](MOVE.md).
- Only if you want the study buddy: the steps in 8/11.

What happened overnight, task by task. The plan is in [NIGHT-PLAN.md](NIGHT-PLAN.md).

## Before the tasks

- The typed message and the attached file differ in three places. The message counts: the tour is task 6 and the bug hunt task 7.
- `scripts/test_testmode.mjs` checks the same choices as before, but finishes sooner: four even parts per device, and the map (drawn in software there) with coarser shadows and half the pixels.

## 1/11: Closures

**Done**
- Lines in `closures.txt` take `uni=`, `reason=`, `reopen=` and `src=` in any order, and a short note. Old lines still work.
- The line that names a place most closely wins: place, building, university, ETH. If another closure follows directly, the site shows that one's end, so it never promises a wrong opening day.
- "Closed until 3 Jan · Christmas" and "Opens 4 Jan, 08:00 to 20:00" on cards, popups, the map list and the map card. Grey map labels with the date.
- Closed places come last in every list and in no suggestion, for the day you look at.
- The forecast, "usually full" and the trends leave closed days out, for that place only. The site and the scripts are tested with the same cases (`scripts/closure_cases.json`).

**Also fixed, because closures would have been wrong without it**
- On closure days the booking feeds block every room. Normal days (like 5 January) were predicted from such days and showed 0 free classrooms. Closed days are no longer used as a model.

**Decisions**
- UZH, ETH and ALL don't close the Zentralbibliothek: it has its own holidays. Only a line for ZB does.
- Places an ETH card opens day and night stay open during a general closure.
- A mensa with a published menu counts as open during a general closure, unless a line names its building.
- Notes over 24 characters aren't shown, the reason is used instead.
- The map shows no legend, so the label itself says "until 3 Jan" or "Closed".

**Added when you asked for it (23 Dec)**
- UZH closed from 24 Dec to 3 Jan (from its official table). It closes all UZH places on the site except the Zentralbibliothek. Some UZH study centres stay open with a card in that time; the site shows them as closed too.

**To check:** `?test=1`, Clock: Closure day, then Study places, Classrooms, Map and Trends. Or Study places: Closed, with reason and opening hours.

## 2/11: Certainty number

**Done**
- `scripts/certainty.py` has your formula as one pure function, used by `forecast.py` and `trends.py`.
- The forecast uses the same weekday in the same phase, from all history; an earlier semester or Lernphase counts half. With fewer than 4 such days, semester days join at half weight.
- The pill on the Trends page shows the number. Under it: "From 12 past days", "including normal-period days", "early".
- Best picks and calmest day use the same fallback, and say so under the picks.

**Differs from the plan**
- `trends.json` has "c" as planned, but no page reads that file any more. The page gets everything from `forecast.json`.
- In these first weeks even semester days are too few. Then other weekdays help out, marked "including other weekdays".

**Decisions**
- Days between two periods (Christmas week, early September) are a phase of their own.
- For many places together, a mark shows when it is true for more than half of them.
- "Last week counts double the week before" is measured within each semester, so that an earlier one doesn't vanish next to the new one.

**To check:** Trends page, or `?test=1`, Certainty: High, Early, Mixed, Not known. For the first day of the Lernphase: Clock 4 January 2027, 11:00.

## 3/11: Exam mode

**Done**
- `periods.txt` has the exam sessions (25 Jan to 19 Feb and 9 Aug to 3 Sep 2027), checked against ETH's calendar page. Exam days, weekends included, stay about 13 months and never count for normal days.
- The forecast knows periods that begin within six weeks, so a day in the exam session has its own level while you are still in the Lernphase.
- Settings, Appearance, "Exam mode": Automatic, On, Off. When it is on: "Quiet first" order for study places and the map list, "Exam session" under the title, exam hours on cards.
- `scripts/exam_hours.txt`: hours that replace the normal ones on some days; a closure beats them.
- With Off, and on normal days, the pages are letter for letter the same as before.

**Differs from the plan**
- The Trends page has no period dropdown any more. "Exam session" or "Lernphase" stands next to the week instead.

**Skipped on purpose**
- Hours nobody could check from here. Only the Mathematics Library is active (weekends 9 Jan to 14 Feb, 09:00 to 17:00). The ZB, the Infozentrum and the Informatics library are comment lines with their source.

**Decisions**
- Home's best place and Go now don't prefer quiet places: that would send people across town.
- UZH's places have no noise information, so they come last in "Quiet first".
- Another order picked in exam mode lasts until the page is loaded again.

**Also fixed:** a popup that closes could remove the address of the next one (own commit, easy to drop).

**Your to-dos**
- Merge before 25 January 2027.
- Open the three pages named in `scripts/exam_hours.txt` and add the hours that are confirmed.
- The ZB's normal hours in `scripts/fetch_uzh_live.py` are its longer ones, valid until 17 January 2027. Check what applies after that.
- Add the 2028 periods to `scripts/periods.txt` before December 2027.

**To check:** `?test=1`, Clock: Exam session day, then Study places, Trends and Map. Clock: Exam session, Saturday, then the Mathematics Library.

## 4/11: Closure tools

**Done**
- `python3 scripts/closures.py --check`: dates, order, fields, known places and buildings in `closures.txt`, `special_days.txt` and `exam_hours.txt`.
- `check.yml`: this check and all tests that need no browser, on every pull request and every push to main. It only reads.
- `/admin/closure.html` (linked from nowhere, noindex): a form that shows the finished line and what visitors will read, with "Copy line" and "Open GitHub issue".
- `closure-issue.yml` turns such an issue into a pull request. Only your own issues count, and the text is treated as data: hostile texts were tried and do nothing.
- `closure-drafts.yml` looks at ETH's calendar and UZH's holiday table once a day and keeps one pull request with draft lines. Nothing is suggested twice, nothing goes to main by itself.

**Skipped on purpose**
- The library news pages (ETH Library, UB, ZB). They can't be opened from here, so no reader for them could be checked. Their links stand in the draft pull request instead.

**Not tested for real**
- The two workflows that open pull requests can only run on GitHub after the merge. Their scripts ran here against a stand-in.

**Your to-dos**
- Settings > Actions > General > Workflow permissions: tick "Allow GitHub Actions to create and approve pull requests". Without it the workflows give you a link to open the pull request by hand.
- cron-job.org, once a day: `POST https://api.github.com/repos/polyuni/finder/actions/workflows/closure-drafts.yml/dispatches`, same headers as your other jobs, body `{"ref":"main"}`.
- The first run will suggest 12 lines (Easter, Labour Day, Ascension, Whitsun, National Day, ETH Day, and UZH's Christmas). You can also start it by hand: Actions > Closure drafts > Run workflow.

**To check:** open `/admin/closure.html`, search "lesesaal", pick the place and fill in the dates.

## 5/11: Snowmen

**Done**
- Two snowmen for every Christmas tree: three snowballs, carrot, two eyes, black top hat with a brim, looking in all directions. 7 m tall instead of 10.4 m, lower than three of four trees on the map.
- 15 decorations in Zentrum instead of 11, 12 on the Hönggerberg and at Irchel instead of 9, 9 in Oerlikon instead of 5. On a phone 9 and 6.
- The same places on every load, never on streets, footpaths, tracks, water, trees or in buildings. `scripts/check_paths.mjs` checks this for all four campuses. With the old rule, 21 of 32 stood in a house or on a street.
- They are drawn in a few steps instead of one by one: the map needs a third to a quarter of the draw calls in winter.

**Decisions**
- One size for all campuses.
- The two fixed Christmas trees in the park near HG are gone, all trees follow the same rule now.

**Good to know**
- From the opening view a snowman is only a few pixels big, because they should be small. Zoom in to see them well.

**To check:** `?season=winter#map`, then zoom in: Hönggerberg near HPT (this one looks at you), Irchel near Y17, Zentrum on the square near GLT.

## 6/11: Guided tour

**Done**
- The tour from your reference runs over the real pages: all 7 steps, welcome and end card, on phone and desktop. The values in `V` and all texts are identical to the reference (checked by a program), and every step was compared with it side by side.
- It clicks the real buttons and popups. Everything it changes is thrown away afterwards: filters, campus, day, page and scroll position are as before, even if the page is closed in the middle.
- It comes by itself only for a new visitor on the start page. "Skip" brings it back once, on the third visit. After it was started, never again.
- Restart: ⋮ menu, Settings (About), or `#tour` in the address. Escape skips; arrow keys, Tab and swiping work; with reduced motion everything jumps.
- Nothing is sent anywhere. The tour (24 KB) loads only when it is needed.

**Steps left out**
- None because of a missing feature. Step 4 is left out on days without menus, steps 1, 2, 3 and 5 if the study places couldn't be loaded. The counts follow.
- No high five without 3D graphics or with reduced motion.

**Differs from the reference**
- The map's menu now also has "Weather effects", which the text of step 6 doesn't mention. The text is unchanged.
- On a desktop, step 5 opens the nearest other building, so that there is a way to show.

**Decisions**
- People who already use the app don't get the tour by itself, only through the menu.
- During the tour the pages show all campuses, no filters and "now", so that the texts fit.
- The add-to-phone pop-up waits an hour if the tour came first.

**Not tested:** Safari, Firefox and real phones. The map is drawn in software here, so I can't say how smooth step 5 is.

**Your to-dos:** try the full tour once on an iPhone and an Android phone, mainly steps 4 and 5.

**To check:** `#tour` in the address. To see it come by itself: `?test=1`, Guided tour, Tour: New visitor (your own browser has saved data, so it won't come by itself there).

## 7/11: Bug hunt

327 states of the site, each on phone and desktop, light and dark, plus 1155 clicks. Kinds of findings before and after:

| Kind | Before | After |
|---|---|---|
| Console errors, missing files, controls without a name | 0 | 0 |
| Text with too little contrast (also placeholders and faded text) | 29 | 0 |
| Outside the window, text over text on small phones | 4 | 0 |
| Tap targets that are too small | 18 | 2 |

**The important ones**
- "Only ETH" and "Only UZH" (Settings, campus popup) emptied the Study places page: 0 of 119. Fixed, with a test.
- Hearts and stars did nothing on past and predicted menus.
- Going quickly from Home to the Hönggerberg showed the Zentrum map. A campus was sometimes built twice.
- With another day picked, the ⋮ menu was half off the phone's screen.
- A popup opened right after a page change sat too low on a desktop.
- Long messages left the phone's screen on both sides.
- Photos that don't load now become the building's model or a plain tile everywhere.
- "Update now" said "Up to date" even when nothing had loaded.

**Decisions**
- Five light colors are slightly darker (`--danger`, `--fav`, `--text-muted`, `--h3`, `--tapkey`), because their own pairs were below 4.5:1. `design/static.html` still has the old values.
- With another day picked, the phone header leaves out the calendar icon to make room.

**Left as it is**
- The 14 hour columns in Trends, Classrooms, are 20 px wide on a phone. More would be a redesign.
- Study places in building BSS stay hidden: it has no coordinates, and it seems to be ETH's building in Basel.
- "Only UZH" shows no free classrooms from 24 Dec: UZH blocks all its rooms then.
- Only tested in Chromium.

**To check:** Settings, Universities: Only UZH, then Study places. Mensa with another day picked: tap a heart.

## 8/11: Study buddy (switched off)

**Done, nothing shows on the site**
- `sync/worker.js` has the routes: new link, place, pause, new link for friends, erase, read. It keeps only hashes of the tokens, the name, the library, since when, and pause. The place disappears after 10 hours, the link after 400 days without a change.
- 26 circles for 56 buildings (`scripts/make_zones.mjs`, `site/zones.js`).
- Settings panel, friends' line on Home and Study places, label on the map, setup page for phones (`site/buddy-setup.html`).
- The only switch is `BUDDY = false` in `site/buddy.js`. While it is off, the rest isn't even loaded.
- Tests with a fake KV for every route. The old favourites and ratings routes answer exactly as before.

**Differs from the plan**
- "Merge buildings closer than 200 m" step by step would have made one circle of the whole Zentrum. Now no circle holds buildings more than 200 m apart.
- Leaving names the library too (`?left=hg`): the circles overlap, and leaving HG after entering CAB would otherwise remove CAB.
- A pause or a new link can take about a minute to reach every friend, because Cloudflare's KV may answer with older values.
- `site/sw.js` no longer keeps the part of an address after the `#`: it would have kept a friend's link.

**Not tested:** real phones and the real Cloudflare Worker.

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

**To check:** `?test=1`, You and your device, Study buddy: "On, a friend is at a library". Look at Home, Study places, the map and Settings.

## 9/11: Privacy page

**Done**
- `site/privacy.html`, linked in the footer and in Settings, About: what is kept, where, how long, who sees it, how to delete it. Written from the code.
- A button "Delete everything on this device" that asks first and removes only this site's data and its offline copy.
- The parts about the study buddy show only once it is switched on.
- A test fails when the site keeps something in the browser that the page doesn't name.

**What it says honestly**
- What the sync service keeps under a code can't be deleted by the user today, it goes about 13 months after the last change. "Stop syncing" only makes the device forget the code.
- Every visit asks Cloudflare for everyone's ratings, also for people who never sync.
- `wifi-test.html` asks api.ipify.org for the IP address. The page itself now says so too.

**Your to-dos**
- Replace "[Contact address: to be added before release]" in `site/privacy.html`.
- The page says people can write there to have a sync code deleted early. To do that: Cloudflare, KV namespace, delete `favs:<code>` and `hist:<code>`. If you don't want to offer that, change the sentence.
- Optional: a delete route in the Worker with a button in Settings.

**To check:** `privacy.html`, or the footer, Privacy.

## 10/11: Speed and accessibility

Measured here with a CPU slowed down 4 times; first visits also with a 9 Mbit/s network.

| | Before | After |
|---|---|---|
| Sent every minute while the site is open, when nothing is new | 53 KB | 2.4 KB |
| Work for the device each minute: Home / Study places / Mensa | 624 / 350 / 350 ms | 110 / 126 / 121 ms |
| Ratings asked from Cloudflare while the site is open | every minute | every 10 minutes |
| First visit, content visible (Home, Study places) | 1.3 to 1.4 s | 1.1 to 1.3 s |
| Map opened directly: its files have arrived | 2.7 s | 1.7 s |
| 3D campus on Home, scrolled out of view | keeps drawing | stands still |
| Popups and the ⋮ menu by keyboard | focus stays outside | focus goes in, stays in, and comes back |

The first visit is not smaller (2 KB more code), and the map's frame rate while it moves is the same as before.

**Also done**
- Names for popups, chips and the menu, one main heading per page, a focus ring on the map, nothing too wide at 200 % zoom (map not checked).
- "Reduce motion" on the device counts again: pages, counters and the map then stand still.

**Decisions**
- The reaction to "Reduce motion" had been removed on 16 Dec together with map fixes, without a reason in the commit. The plan asks for it, so it is back. Animations in Settings, Map, always wins once it is set by hand.

**Not done, because it would be visible**
- A smaller shadow map or fewer pixels on phones: probably the biggest gain for the map.
- At most 60 frames per second on 120 Hz phones.

**Not tested:** real phones, Safari, a real screen reader. The 2.4 KB come from a local server that answers like GitHub Pages should; after each publish the files are sent in full once.

**Your to-dos**
- If the map stands still on your phone or computer, "Reduce motion" is on there: Settings, Map, Animations turns it back on.

**To check:** `#study`, Tab to Filters, Enter, Tab around, Escape: you are back on Filters.

## 11/11: docs/MOVE.md

**Done**
- `docs/MOVE.md`: 19 steps to move to your own server, the way back, and what to remove afterwards (test mode, `noindex`, robots block). Only documents changed, `deploy/` is as it was.
- Two ready patches at the end of the document, one for the server files and one for the day of the switch.

**What the guide found**
- `deploy/` as it is now would not run this site: it clones another repository, and its security header breaks Home and Mensa. The first patch fixes both.
- On your own address everybody starts empty. Saved places come along only with a sync code, so the guide has a line to show on the old site two weeks before.
- The two data jobs at cron-job.org must go off on the day of the switch, or the next run puts the old site back.

**Tested here:** both patches, the build script (same files as GitHub makes), the security header on 13 pages, the page for the old address.

**Not tested:** a real server, Caddy, certificates, the timers running, the messages to your phone. Step 10 of the guide checks these.

**Seen, not changed:** README says the "out of date" notice comes after 40 minutes, the site uses 60. README says the installer installs jq and goaccess, it doesn't.

## Where the code differs from the plan

- `trends.json` is built and health-checked, but no page reads it: `site/trends.js` is from the old design and isn't loaded. The Trends page uses `forecast.json` only.
- Pages are dark by default and only the map is light, whatever the system is set to (README says it follows the system).
