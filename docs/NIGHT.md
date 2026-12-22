# Night log

What happened overnight, task by task. The plan is in [NIGHT-PLAN.md](NIGHT-PLAN.md).

## Before the tasks

- The typed message and the attached file differ in three places. The message counts: the tour is task 6 and the bug hunt task 7.
- `scripts/test_testmode.mjs` checks the same choices as before, in four even parts per device: about 1:55 instead of 2:15.

## Where the code differs from the plan

- `trends.json` is built and health-checked, but no page reads it: `site/trends.js` is from the old design and isn't loaded. The Trends page uses `forecast.json` only.
- Pages are dark by default and only the map is light, whatever the system is set to (README says it follows the system).
