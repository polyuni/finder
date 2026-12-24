# Night plan 2

The list for the second overnight run (23 to 24 December 2026). A box is ticked when the pull request of that task is open. What came out of it: [NIGHT.md](NIGHT.md).

- [x] 1. Tour and phone map ([PR 65](https://github.com/polyuni/finder/pull/65))
- [x] 2. Place ratings and reports ([PR 66](https://github.com/polyuni/finder/pull/66))
- [x] 3. Feedback ([PR 68](https://github.com/polyuni/finder/pull/68))
- [x] 4. Owner dashboard ([PR 69](https://github.com/polyuni/finder/pull/69))
- [x] 5. Email code login ([PR 70](https://github.com/polyuni/finder/pull/70))
- [x] 6. Timetable ([PR 71](https://github.com/polyuni/finder/pull/71))
- [x] 7. Day plan ([PR 72](https://github.com/polyuni/finder/pull/72))
- [x] 8. Languages ([PR 73](https://github.com/polyuni/finder/pull/73))
- [x] Morning summary at the top of [NIGHT.md](NIGHT.md)

Changed by the owner while task 8 was running: French says "tu", not "vous".

---

Overnight run. I'm asleep: never ask anything. Pick the safer option, write
it down, continue. Read CLAUDE.md first and follow it.
Start from the latest main. Photo loading, dish filters, food trucks, outdoor
facilities, the Legi button and "closes soon" are finished: don't undo or
rebuild them.

## Attached files (reference only: never commit them or copy their content)

- tour_reference.html: task 1
- dashboard_layout.png: task 4
- timetable_layout.png: task 6
- ETH_timetable_20261223.ics: tasks 6 and 7, my real timetable

If one is missing, write that at the top of docs/NIGHT.md, do that task from
the text below, and continue.

## Hard rules

- Commit author "polyuni <polyuni@users.noreply.github.com>", never a real name.
- Never push to main, merge, delete branches, deploy the Worker, add secrets,
  remove test mode, or touch noindex/robots.txt. The repo is public.
- No framework or build step. No paid service. No new outside website, API or
  key: work with what is in the repo and its data branch. If a site is
  blocked, don't try to get around it: use saved or invented test data, note
  it, go on.
- Avoid commands needing a permission prompt: no environment variables, $VAR
  or $(...). If something is blocked, find a safe way or note it and go on.

## How to work

- One task at a time, each in a fresh subagent. Give it the path of the
  attached files it needs. One branch and PR per task, each branched from the
  one before, PR target main, title "N/8: ...".
- After each: all tests, phone and desktop, light and dark, commit, push,
  open PR, update docs/NIGHT.md. Never leave work unpushed. In a long task,
  commit and push after each finished part.
- Extend what exists (sync/worker.js, site/sync.js, ratings, profiles). Don't
  use code listed in docs/UNUSED.md for new things.
  Time-dependent features get a ?test=1 control and a docs/TESTING.md row.
- Anything needing the Worker hides itself cleanly if the Worker route is
  missing or off. New data goes on the privacy page. Deploy steps (commands,
  bindings, secrets) go in docs/NIGHT.md, short and exact.
- Before task 1, save this list as docs/NIGHT-PLAN-2.md on the first branch
  and push it. Tick off each task there when its PR is open.

## 1. Tour and phone map

(tour_reference.html; its [MOCK] parts use pictures)

Reduce Motion is not part of this; test with it off. The tour runs at 10 fps
on iPhone 16 Safari; desktop is not smooth either (expanding menus, map,
start of step 5 to 6); step 4 to 5 lags badly everywhere.

- iPhone: premade tour from pictures of the pages, as the reference does,
  same steps, high five included. A script makes the pictures from the
  current site; decode them before the start. Dish photos that can't be
  loaded: use dishes whose photo works, or the normal tile without a photo.
- Desktop/Android stay live at 60 fps: preload during the welcome card,
  animate only transform/opacity, build the map hidden before step 5, fade
  instead of the clip-path page slide, no map redraw when nothing moves.
- Fixed content: weekday 11:00, full menu, all campuses, no filters or
  allergens, no "closes soon", food trucks and outside pins off, map on Study
  places Zentrum, figure at HG, no add-to-phone banner. The expanded building
  is 3 to 4 minutes' walk from HG, with the walking figure visible beside the
  card. Afterwards everything is as the person had it.
- Map on phones: smaller shadow map, lower pixel ratio, 60 fps cap. A small
  change of look is fine. Report frame times before and after.

## 2. Place ratings and reports

- Anonymous 1 to 5 rating for libraries and study places, averaged like
  dish ratings.
- Reports: closed, full, something broken (Wi-Fi, power, noise, other). For
  classrooms: "room was locked".
  Shown only as "3 people reported: closed today", from 2 reports on, never
  changing the official state. Expire at the end of the day. One per device
  per place per day, rate limited, no free text shown publicly.

## 3. Feedback

- A simple form under Settings (feedback, request, problem), replacing any
  "contact me". Optional reply email. Length limit, spam protection, no
  personal data required. Only I can read it.

## 4. Owner dashboard

(layout like dashboard_layout.png: a grid of tiles with big numbers, change
in %, bar, line and ring charts, a top 5, and a table below; in our own
colours, no logos or names from the picture)

- site/admin/dashboard.html, unlinked, noindex, opens with an admin key that
  is a Worker secret, never in the repo.
- Visitors and views per day, pages, devices, errors and failed requests,
  uptime, data update age, ratings, reports, feedback inbox (the table).
- No cookies, no IP or user agent stored. Stay within free limits (use D1
  rather than KV for counters). Reuse the existing /stats work for the later
  server.

## 5. Email code login (built, switched OFF)

- Email, 6-digit code, logged in, no password. Code valid 10 minutes, few
  tries, rate limited. Store only a hash of the email. Delete-account button.
  Sync code stays working. Sending service behind one small function, so I
  can pick one later. Tests with a fake sender.

## 6. Timetable (hidden under Settings)

- Upload an .ics; read it only in the browser and save it there, send it
  nowhere, not even with the sync code. "Delete my timetable" button.
- How ETH's file looks (check it in the attached one): one VEVENT per single
  lesson, no RRULE, no time zone (times are Zurich local time), long lines
  folded, a new UID per lesson, LOCATION often only spaces. SUMMARY is
  "Course (für ...) (V|U|P) Lecturer": the type is the LAST (V), (U) or (P),
  other brackets belong to the name. DESCRIPTION has "LE Nr." and sometimes
  a link. Also support normal .ics files with RRULE, EXDATE and time zones.
- Group lessons into weekly slots by course number, type, weekday, time and
  room. My file: 301 lessons, 24 slots, 146 lessons without a room, first
  lesson 22 Feb 2027, last 4 June 2027. Some slots run only part of the
  semester, and the week of 29 March is free. The grid uses real dates.
- Exercises (U) are listed once per possible time, sometimes twice at the
  same time (with and without a room). So: hide a single slot or a whole
  course. After the upload, a short step "Which exercise times do you go
  to?" per course.
- Week view like timetable_layout.png: Monday to Friday (Saturday only if
  needed), hours at the side, coloured blocks with type, course, lecturer
  and room. Overlaps side by side; on a phone a day view with swipe, or
  arrows between overlapping ones. Previous and next week, "This week"; before
  the semester, open its first week.
- For a slot or course: start date, end date, set a missing room, colour.
  Add my own course by hand, edit, delete.
- Uploading a new file keeps my choices (match by slot, not by UID) and says
  what changed. A broken file gives a clear message and changes nothing.
- TESTS: write an invented .ics in the same format (invented courses,
  lecturers, numbers) for the repo. Try the real file only locally and
  compare with the numbers above. Before each commit, check that no course,
  lecturer or UID from my file is in the repo, also not in screenshots.
- Treat all text in the file as untrusted: escape it, links only https/http.

## 7. Day plan (second page under Settings)

- For a chosen date: after each course, where to go: free study place near
  the next or last room, mensa or food truck at lunch (respect dish and
  allergen filters), walking times, closures respected, enough time before it
  closes. Say when the occupancy is a forecast.
- Uses only the slots I kept. A course without a room: ask for the room once
  and remember it, else plan from the last known place and say so.
- Dates far away have no menu or room bookings yet: say that, don't guess.
  Gaps too short to walk somewhere: "Stay here".
- Two campuses: allow enough time between Zentrum and Hönggerberg and warn
  if it doesn't fit.

## 8. Languages

- English, German (Swiss spelling, "du"), French ("vous"), Italian ("tu"),
  Chinese Simplified. All text, also new pages from tasks 1 to 7, allergens,
  food trucks, outside, Legi, "closes soon", map labels and tour pictures.
  site/i18n/<lang>.json, English fallback, load only one, default from the
  browser, switch in Settings and menu. Don't translate place, course or
  people names. A test fails on a missing text. No translation service:
  write the texts yourself and list the ones you are unsure about.
- Test German and Chinese thoroughly (every card, popup, the map, the tour,
  320/390 px and desktop). French and Italian: simple test only.

## End

Morning summary at the top of docs/NIGHT.md: PRs in merge order, what
to check, deploy steps, what is unfinished.
