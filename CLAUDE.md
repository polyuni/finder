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
- Source of truth for the new look: design/static.html and
  design/design-sheet.html. Don't use the old v10 design.
- Popups always have an X at the top right. Directions links use --link.
