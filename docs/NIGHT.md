# Night log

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

**Your to-dos**
- UZH closes its buildings from 24 Dec to 3 Jan too (its official table says so), but there is no line for it yet: some UZH study centres stay open with a card then. If you want them shown as closed, add `2026-12-24 2027-01-03 UZH reason=holiday src=web Christmas` to `scripts/closures.txt`.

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

## Where the code differs from the plan

- `trends.json` is built and health-checked, but no page reads it: `site/trends.js` is from the old design and isn't loaded. The Trends page uses `forecast.json` only.
- Pages are dark by default and only the map is light, whatever the system is set to (README says it follows the system).
