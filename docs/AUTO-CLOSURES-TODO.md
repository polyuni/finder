# Automatic closures: where it stands (23 Dec 2026)

Hand-over note for branch `auto-closures`. Delete this file before the pull request. No pull request is open yet; the owner wants one, not merged.

**Done and committed**
- `open=yes` / `open=10:00-17:00` lines, lines by hand before automatic ones (`src=auto`): `scripts/closures.py`, `site/logic.js`, `scripts/closure_cases.json`
- `scripts/auto_closures.py` (once a day from `fetch_live.sh`), readers in `scripts/draft_closures.py`, alert in `scripts/health.py`; `closure-drafts.yml` removed
- `scripts/fetch_menus.py`: `official` and `off` per mensa, format 5
- Site: `site/mensa-plan.js` (hours, predicted menus, closed until), note "Holiday: opening hours may differ" (`hoursMayDiffer`), trucks, classrooms, map, search, date window, Home, Prediction
- Test mode "Closures" menu, `docs/TESTING.md`, README, MOVE, NIGHT

**Left to do**
1. Mathematics Library as a source, it is a clean JSON table: `https://math.ethz.ch/library/opening-hours/_jcr_content/par/table.tableComp.json` (closed days: "23 December 2026 – 03 January 2027", "26 March – 29 March 2027", "01 May 2027") and `.../table_0.tableComp.json` (reduced hours: "8.00 a.m. – 4.30 p.m."). Only for the id `uzh:MathBib`: a library page closes only libraries. Reduced hours become `open=08:00-16:30`; exam hours written by hand must count before an automatic `open=` line (`hoursOf` in `site/app.js`). Tests in `test_draft_closures.py` and `test_auto_closures.py`.
2. ETH Library: look at `https://library.ethz.ch/en/about-us-and-locations/locations-and-opening-hours.html` for the same kind of table (`ethTableApp`, `data-json-url`). Places: HGH30.1, HGH30.0059, HGH30.0079, HGH60.0029. Infozentrum (`infozentrum.ethz.ch/en/about-us/opening-hours`, HCIG5.1): half days in a table, the closure itself only in a sentence, so not reliable.
3. README, "The pages of the libraries … can't be read reliably": put right after 1 and 2.
4. All tests again, also `node scripts/test_testmode.mjs` for the phone (the desktop menus and both clock parts were fine) and `node scripts/test_tour.mjs`.
5. One phone and one desktop screenshot of the changed area, console errors.
6. Pull request: every closure of the next 12 months with its source (`python3 scripts/auto_closures.py --show`), every page that couldn't be read, the mensas that stay open anyway (`open_anyway` in `closures_auto.json`), at most 5 assumptions.

**Good to know**
- `www.uzh.ch`, `www.ub.uzh.ch` and `zb.uzh.ch` reset the connection from the cloud container, so UZH's list was never read live here, only in the tests. The first real run on GitHub shows if it answers there.
- ETH's menu service gives Polyterrasse official hours on 24 and 25 Dec 2026 without a menu: by the rule it stays open. `2026-12-24 2027-01-03 MM reason=holiday Christmas` in `closures.txt` would close it.
- Rice Up! has a standing plan from June to June. It doesn't count as a menu for a holiday.
