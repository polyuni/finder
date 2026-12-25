# PolyUni Finder: rules for Claude

Repo: polyuni/finder (GitHub Pages, no build step, plain files + ES modules).

## Git
- Commit author is always: polyuni <polyuni@users.noreply.github.com>
- Never use my real name anywhere (author, committer, commit messages).
- Make sure it is set in this repo:
  git config user.name "polyuni"
  git config user.email "polyuni@users.noreply.github.com"
- One commit per logical change, clear short message. Push when a task is done.

## Working style (token-efficient)
- Don't ask questions; make the simplest reasonable assumption and list
  assumptions at the end (max 5 lines).
- grep for the function or class first; never read a whole big file.
- Small targeted edits, no full rewrites of files.
- No screenshots while working. At the end: one phone + one desktop
  screenshot of the changed area, and a console-error check.
- Don't change things that were not asked for.

## Code
- No build step. Plain HTML/CSS + ES modules (<script type="module">).
- Code is split by feature (see "Code structure" in README.md). Put new
  code in the matching module; keep functions short and readable.
- Don't minify or write long one-line functions.
- Keep the marks data-tour="…" on their elements: the guided tour points at
  them (list and steps in site/js/tour/steps.js).
- Remove test mode before release; new time- or event-based features need a
  test control until then (docs/TESTING.md).

## Design
- Colors only through CSS variables in css/tokens.css (light + dark):
  --bg, --surface, --text, --text-muted, --border, --accent, --on-accent,
  --link, --selected, --danger. No hard-coded colors.
- Every colored background uses its paired text color (no dark text on
  dark buttons). One accent/highlight color everywhere.
- Shared components (popup, button, chip, card, rating stars, Today
  control, notice pill, header row) are defined once and reused.
- Source of truth for the look: the live CSS, site/css/tokens.css (colors,
  sizes) and site/style.css. Sizes that have a variable (--radius,
  --radius-lg, --radius-sm, --control-h, --pill) are used through it, shadows
  are --shadow, --sh or --sh2.
- Phone means up to 760px wide, the same in CSS and JS.
- Text and background of a pair have a contrast of at least 4.5:1, light and
  dark. The map is light unless Dark is chosen, the other pages are dark
  unless Light is chosen.
- What is selected lights up (--selected or --accent), it never gets darker.
- Popups: on the phone the title row comes first, with the X level with it;
  on a desktop the photo comes first.
- "Full" starts at 80% everywhere: lists, map and charts.
- Popups always have an X at the top right. Directions links use --link.
