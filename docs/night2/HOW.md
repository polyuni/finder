# How the second night works

For whoever goes on with this without the memory of the session, for example after a limit. It can be deleted when all pull requests are merged.

- **State:** the draft pull requests say what is done, what comes next and what is broken. The plan is in [NIGHT-PLAN-2.md](../NIGHT-PLAN-2.md).
- **Order:** the branches build on each other: night2-1-tour (with night2-1-tour-iphone, the review), night2-2-ratings, then one per task (night2-3-feedback, night2-4-dashboard, night2-5-login, night2-6-timetable, night2-7-dayplan, night2-8-languages), one task at a time. What each one has to do: [TASKS.md](TASKS.md).
- **Going on:** fetch, read the drafts, look in every worktree (`git worktree list`) for work that isn't pushed and push it first. Then go on from the branches. At most two helpers at once, each in its own worktree, never two on the same file.
- **Private words:** before each commit the added lines are searched for the courses, lecturers, course numbers and UIDs of the owner's timetable, by a git hook that is not in the repo (the words would be in it). If it is gone, make it again from the attached .ics before anything is committed. Pictures are checked by eye.
- **Quick tests:** the loop at the end of `.github/workflows/check.yml`, run in the root of the worktree with TZ=Europe/Zurich.

## The brief every helper gets

Repo: polyuni/finder (public, GitHub Pages). Work ONLY in the git worktree your prompt names, never in another folder. First read: CLAUDE.md, docs/NIGHT-PLAN-2.md (the owner's own words, your task is one
section of it, and its hard rules), then "Code structure" in README.md. The owner is asleep: never ask anything. Take the safer option, write it down,
go on. Do the whole task, not a sketch; if a part can't be done, say so plainly.

### Rules (from the owner, no exceptions)
- You are already on the right branch. Commit and push ONLY to that branch. Never push to main, merge, delete branches or worktrees, force-push, reset pushed work, stash, deploy the Worker,
  add secrets, remove test mode, touch noindex or robots.txt.
  Your branch has a DRAFT pull request. It stays a draft: only the main session takes that away. Don't tick off docs/NIGHT-PLAN-2.md.
- Finished features that must stay as they are: photo loading, dish filters, food trucks, outdoor facilities, the Legi button, "closes soon".
- No framework, no build step, no paid service, no new outside website, API or key. A blocked site: don't get around it, use saved or invented data,
  note it.
- Commands without environment variables, $VAR or $(...). Need them? Put them in a script file in the scratchpad and run that file.
- Commit identity is set in the repo (polyuni). Never change it, never write a real name anywhere. End every commit message with these two lines:
  (the attribution lines that the session gives for commits)
- THE SESSION CAN STOP AT ANY MOMENT, WITHOUT WARNING. Commit and push after every finished step and at least every 15 minutes, also half finished work ("WIP: what works,
  what doesn't"). Before each commit look at `git status`: no attached file, no secret, nothing private, author polyuni. Nothing important only in /tmp, a stash or your
  head. With each push bring the text of your draft pull request up to date: done, next step, known problems, files being changed, so that someone without your
  memory can go on. Write it to a file in your scratch folder, then: gh api -X PATCH repos/polyuni/finder/pulls/NUMBER -F body=@FILE --jq .html_url
  The text ends with these two lines (keep them):
  🤖 Generated with [Claude Code](https://claude.com/claude-code)
  https://claude.ai/code/session_016tgHzDv4Y8RH7evMFHn23C
- One commit per logical change, short clear message, in the style of `git log`. Commit and push after each finished part
  (git push -u origin BRANCH). Never leave work unpushed.
- Git hooks (pre-commit, commit-msg) stop a commit that has something from the owner's private timetable in it. Never bypass them (no --no-verify).
  If one stops you, change the text. Never write any course, lecturer, course number or UID of the private file into the repo, a commit or a picture.
- The attached files are reference only: never commit them or copy their content.
- Don't use code that docs/UNUSED.md lists for new things.
- Work alone, don't start other agents. Stop only processes that you started.

### How the code should be
- CLAUDE.md's Code and Design sections count: ES modules by feature, short readable functions, colors only through css/tokens.css, shared components
  reused, contrast 4.5:1 in light and dark, phone = up to 760px, popups with an X, no hard-coded colors.
- site/app.js is 3400 lines and site/style.css 2000: grep, read only the part you need, make small edits. New features go in new modules (site/js/<feature>/…),
  loaded only when needed (dynamic import) unless they are needed at the start. A module that app.js imports statically needs a modulepreload line in index.html.
- Text people see: simple, short English (the owner is not a native speaker), whole sentences with placeholders, not glued together from pieces, and
  gathered at the top of your module: task 8 translates everything.
- Anything that needs the Worker (sync/worker.js) hides itself cleanly when the route is missing or off, also when the network fails. New data goes on the privacy
  page. Time-dependent features get a ?test=1 control and a row in docs/TESTING.md. Test mode sends nothing to the real service.
- Update the README where it describes what you changed (Code structure: new files). Add your own section to docs/NIGHT.md, under the top part of the night of 23
  to 24 December, titled "## N/8: ...", short: what is new, what to check by hand, deploy steps (exact commands, bindings, secrets) if any, what is unfinished,
  assumptions (max 5 lines).
- Every new module gets a test in scripts/test_<name>.mjs (plain node, assert, like the ones there). Tests that need a browser are named
  scripts/test_<name>_browser.mjs, and .github/workflows/check.yml must skip `*_browser.mjs` (add that to its case line if it isn't there yet).

### Tests
- quick tests : everything check.yml runs (1 to 2 minutes). Start it in the root of your worktree.
  Green before every push that isn't marked WIP.
- node scripts/test_testmode.mjs and node scripts/test_tour.mjs need the browser and are slow (3D in software): run them in the background when
  your code is ready, and wait for the result. If you add a control to the panel, look at how test_testmode checks them.
- Data is in site/data of your worktree (from the data branch, git-ignored, from 23/24 December 2026: a holiday! Use ?test=1 clocks for a normal day).
- Browser: Playwright with Chromium is there (`require("playwright")` works from anywhere). Never install another one. No WebKit/Safari here: say what was not tested.
  Other websites are not reachable from the browser or shouldn't be: route them to a fake or block them.
- At the end look at your feature yourself on phone (390x844) and desktop (1440x900), light and dark, with real screenshots in the scratchpad, and check: no console
  errors, no horizontal scrolling at 320 and 390, contrast, keyboard. Fix what looks wrong. Then save one phone and one desktop picture, small JPGs
  (under 200 KB each), as docs/night2/N-phone.jpg and docs/night2/N-desktop.jpg for the pull request.
- Scratch files only in the scratch folder, one folder per task (use your task number).

### Your last message (it goes to the main session, not to the owner), max 40 lines
What was built (files), what you decided, test results as they really are, what is NOT tested or unfinished, deploy steps, anything the next tasks must know
(names of functions, storage keys, routes). Only say something works if you saw it work.

## Service design for tasks 2 to 5 (decided by the main session)

- sync/worker.js stays ONE file (the owner deploys it by pasting it into the Cloudflare dashboard). Clear sections, short functions. Old routes and the KV
  binding FAVS stay exactly as they are (old sites and old Workers must keep working in every combination).
- New data goes into ONE D1 database, binding `DB`, tables described in sync/schema.sql (CREATE TABLE IF NOT EXISTS, can be run again; each task appends
  its tables). KV has only 1,000 writes a day, D1 100,000 rows written and 5 million rows read: keep totals in their own rows instead of adding up all votes on
  every visit, and use indexes. No DB binding or no tables: the feature is off, nothing else breaks.
- What is on: the answer of GET /ratings (the site asks it already, the old Worker answers it with 200) gets one more field
  "features": {"places": true, "feedback": true, "hits": true, "login": false}. An old Worker has no such field, so everything new stays hidden, WITHOUT a
  failed request in the console. The site keeps it in one place: site/js/service.js (address, features(), small helpers for GET/POST with a timeout), used by all four
  features. Test mode never reaches the real service: it has its own pretend answers.
- "Today" in the Worker is the day in Europe/Zurich (Intl.DateTimeFormat).
- Limits without storing anything about a person: (1) one per device by the random number the device already has (`dev`), (2) a limit per address kept only in the memory of
  the running Worker, never written anywhere, best effort, (3) a cap per day for everybody per route, so that the free limits hold. Never store IP or user agent,
  also not hashed, never log them.
- Tests: like scripts/test_buddy.mjs, against the real worker.js with a pretend KV and a pretend D1. node:sqlite (Node 22.24, no flag needed there; check that CI's Node has it, otherwise skip with a note) makes a
  good pretend D1: prepare().bind().first()/all()/run(), batch(). Test on schema.sql itself.
- Visitors per day (task 4): the browser itself knows whether it was already here today (a date in localStorage) and sends "first": true once. No hash of an address at all.
- Uptime and data age (task 4): a `scheduled` handler in the Worker (cron trigger every 10 minutes, free) that asks our own site for data/status.json.
- Admin key: Worker secret ADMIN_KEY, sent as Authorization: Bearer, compared by SHA-256 in constant time, few tries per minute.
- Login (task 5): an account is a keyed hash (HMAC-SHA-256 with a Worker secret) of the lower-cased email and points to a sync code. Logging in connects the device to that code
  through what site/sync.js already does, so everything else stays as it is.
