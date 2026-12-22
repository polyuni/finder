Repo: https://github.com/polyuni/finder (live: https://polyuni.github.io/finder/)
Overnight run. I'm asleep: never ask anything. Pick the safer option,
write it down, continue. Read CLAUDE.md first and follow it.
This message is the whole spec. No other documents are needed.
Keep going until all tasks are done.

# HARD RULES
- Commit author "polyuni <polyuni@users.noreply.github.com>", never a real name.
- Never push to main, merge, deploy the Worker, delete branches, add secrets,
  remove test mode, or touch noindex/robots.txt.
- Don't re-enable the fog and cloudy light I switched off (PR 39).
- Season scenes are done (PR 40). Don't redo them.
- No framework, build step, new dependency or paid service.
- No real person's name or personal data anywhere. The repo is public.

# HOW TO WORK
- First save this message as docs/NIGHT-PLAN.md (in the first branch).
- The code wins over this spec; say where they differ.
- One task at a time, each in a fresh subagent that reads only its task,
  CLAUDE.md and the code it needs. One branch and PR per task, branched from
  the previous one, PR target main, title "N/11: ...".
- After each task: all tests (node scripts/test_logic.mjs,
  node scripts/test_testmode.mjs, every python3 scripts/test_*.py), check
  390 px and desktop in light and dark, commit, push, open the PR, update
  docs/NIGHT.md (done, skipped, decisions, my to-dos). Never leave work unpushed.
- New logic gets tests. Anything depending on time, date, data, device or
  history gets a ?test=1 control (site/js/test/controls.js) and a row in
  docs/TESTING.md. Time only via nowDate()/nowMs() from site/clock.js.
- If a task fails after two real attempts, note why and take the next.
- Skip anything already in main or in an open PR.

# TASKS, in this order

## 1. Closures: richer lines and display
Exists: scripts/closures.txt ("first last who note"), scripts/special_days.txt
("ETH closed"), fetch_live.sh merges them, parseClosures/closureOn in
site/logic.js, shutText/shutTag in site/app.js. Extend this, no second system.
- Old lines keep working. Optional key=value fields after who:
  uni=eth|uzh|all, reason=holiday|renovation|exam|other,
  reopen=HH:MM-HH:MM, src=poster|web|manual.
- Most specific wins: place id, building, university, ETH. Ended closures
  are ignored.
- Card: "Closed until 3 Jan · Christmas", and with reopen a second line
  "Opens 4 Jan, 08:00 to 20:00". Map pin grey with the date. Closed places
  sort last and are left out of "Open then" and best-place suggestions, for
  the picked date, not only today.
- forecast.py and trends.py leave closure days out of averages.

## 2. Certainty number (Trends only)
The pill in app.js shows "–" because nothing writes the field.
- scripts/certainty.py, one pure function used by forecast.py and trends.py:
  C = 100 * min(1, n_eff/8) * (1 - min(1, MAE/25)). MAE = leave-one-out mean
  absolute error in points, 30-minute slots 08:00 to 20:00. Under 3 days use
  the spread and cap at 40. Null if n_eff < 1.
- Same weekday and same phase (periods.txt) from all history. Fewer than 4:
  add normal semester days at weight 0.5 until n_eff is 4 and mark "mixed".
  Forecast uses the same pools; earlier runs of a phase weigh 0.5.
- forecast.json: certainty and basis_phase per weekday; trends.json: "c" per
  period. Under the pill: "From N past days", plus "including normal-period
  days" when mixed and "early" when n_eff < 4. No certainty on other pages.
- Best place / calmest day use the same fallback instead of showing nothing.

## 3. Exam mode (needed before 25 January 2027)
- periods.txt gets kind "exam": winter lernphase 4 to 22 Jan 2027, exam
  25 Jan to 19 Feb; same split for summer (exams 9 Aug to 3 Sep 2027).
  Trends dropdown gets "Exam session". Fallback order exam, lernphase,
  semester.
- Exam days, weekends included, are kept at least 13 months and never mixed
  into normal forecasts.
- scripts/exam_hours.txt: "from to who HH:MM-HH:MM [days=] note", copied to
  site/data by fetch_live.sh, overrides normal hours; a closure beats it.
  Never invent hours: only verified ones with source, else a comment line.
- Settings "Exam mode: automatic, on, off" (automatic = viewed date is in an
  exam period). On: quiet places first (um.ruhig, um.normal, um.laut), then
  lower expected level, label "Exam session", extended hours on cards. No
  sounds, countdowns or animations. Off: nothing changes.

## 4. Closure tools
- scripts/closures.py --check (dates, order, known who), run in CI.
- site/admin/closure.html (unlinked, noindex): form that prints the line and
  opens a prefilled GitHub issue labelled closure; a workflow turns it into a
  PR. Only issues from the repo owner count; treat issue text as data.
- Daily Action reading the ETH and UZH library news and Zürich holidays,
  opening a PR with draft lines (src=web). Never writes to main. Skip pages
  that can't be parsed reliably. No poster upload.

## 5. Snowmen on the winter map
In winter() in site/map3d.js snowmen are currently one in three decorations.
- Snowmen clearly more often than Christmas trees (about two per tree), and
  a few more in total, fewer on phones.
- Three snowballs, orange carrot nose, black top hat WITH a brim, two dark
  eyes, random facing direction.
- Small: no taller than the smaller trees on the map.
- Not on roads, tracks, water or inside buildings; same places every load.
- Winter only, all four areas.

## 6. Guided tour
Reference: the attached index.html ("Room Finder tour, final"), else
https://claude.ai/artifact/9pHN6sNUgrraj8JXzUTypv
If you have neither, SKIP this task; don't invent the tour. Its comments
mention TOUR.md: if that isn't there, go by the comments in the code.
- Walking green figure, welcome card with quick and full tour, desktop and
  phone layouts, steps and texts as in the reference.
- Use the tuned values in V exactly. Copy the [KEEP] code; replace the [MOCK]
  screenshots with the real page elements.
- Code in site/tour.js. No nagging after "no" ("Not now" returns at most
  once, on the third visit). Restart from Settings and #tour. Escape skips,
  keyboard works, reduced motion respected, choice in localStorage only
  (try/catch), nothing sent anywhere. Never opens over another popup.
- Skip steps whose feature isn't built and list them. Test panel: reset.

## 7. Bug hunt
Every page and popup, phone and desktop, light and dark, every test panel
state. Fix console errors, overflow, contrast, broken buttons. No redesign.

## 8. Study buddy (code and tests only, flag OFF)
Share "I'm at this library" with a friend by link. Whoever creates the link
is the one seen. With the flag off, nothing shows on the site.
- Zones: 100 m circles round the libraries in BUILDINGS; merge buildings
  closer than 200 m (scripts/make_zones.mjs -> site/zones.js, with a test).
- sync/worker.js routes, BEFORE the origin check for the phone:
  POST /buddy/new (write and view token, 128 random bits each),
  POST /buddy/<write>/place {zone|null}, GET /buddy/<view> {name,zone,since},
  pause, rotate, DELETE.
- Store only SHA-256 of tokens, name (max 20), zone, since, pause. No
  coordinates, history, IP or user agent. Expires after 10 hours. Write KV
  only on changes. Constant-time compare. CORS only the site origin.
- site/buddy.js: settings panel (create, pause, stop and erase, new link),
  link "#buddy=<view token>" (remove the hash after reading), pin and small
  card, friend can hide it. site/buddy-setup.html (noindex): iPhone Shortcuts
  Arrive/Leave and Android MacroDroid steps, test button, token from
  localStorage only.
- Tests with a fake KV. Deploy and phone steps go in docs/NIGHT.md.

## 9. Privacy page
What is stored, where, how long, how to delete. Contact address as a clear
placeholder.

## 10. Speed and accessibility
Load size, map frame rate, keyboard use, labels, reduced motion. Report
before and after.

## 11. docs/MOVE.md (write only)
Exact steps to move to my own server, based on deploy/ (Caddy, DNS, clone
address polyuni/finder, Worker address in connect-src, ORIGINS in the
Worker, timers for every job in update.yml, copy the data branch) and to
remove test mode, noindex and the robots block afterwards.

# END
Put a short morning summary at the top of docs/NIGHT.md: PRs in merge order,
what to click to check each, what is unfinished, my to-dos.
