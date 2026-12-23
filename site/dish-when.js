// When a dish is on: the next time, the last time and how often it comes back, at one mensa and meal.
// The next time is a fact when a published menu has it (menus.json: this week and mostly the next one). Otherwise it can only be a
// prediction, the week in which the dish is due by its rhythm so far. No DOM, no clock. Tested by scripts/test_logic.mjs.

const RARELY = 2; // served in fewer weeks than this: no rhythm yet, so no prediction
const LOOK = 40; // weeks ahead at most

const noon = (date) => new Date(`${date}T12:00Z`);
const plus = (date, n) => { const d = noon(date); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monday = (date) => plus(date, -((noon(date).getUTCDay() + 6) % 7));

// How many weeks the mensa was open from one Monday (not counted) to another: a holiday doesn't stretch the rhythm
function openWeeks(from, to, open) {
  let n = 0;
  for (let week = plus(from, 7); week <= to; week = plus(week, 7)) if (week === to || open(week)) n++;
  return n;
}

// The usual number of weeks from one week with the dish to the next, or null
function rhythm(weeks, open) {
  if (weeks.length < RARELY) return null;
  const gaps = weeks.slice(1).map((week, i) => openWeeks(weeks[i], week, open)).sort((a, b) => a - b);
  return gaps[Math.floor((gaps.length - 1) / 2)];
}

// The week it is due in: the first one without a menu yet. A dish that has missed its turn twice isn't predicted any more
function dueWeek(last, every, { open, isOut }) {
  for (let week = plus(last, 7), n = 0, i = 0; i < LOOK; i++, week = plus(week, 7)) {
    if (!open(week)) continue;
    if (++n > 2 * every) return null;
    if (n >= every && !isOut(week)) return week;
  }
  return null;
}

/* days: the dates it was or will be served, by the menus. date: the day the popup is about, or null if that day is itself predicted.
   open(week): is the mensa open in the week of this Monday; isOut(week): are its menus of that week published
   → { next: a date or null, due: the Monday of the predicted week or null, last: a date or null, every: weeks or null,
       daily: on most days of its weeks, times: on how many days } */
export function dishWhen({ days, date, today, open, isOut }) {
  const all = [...new Set(days)].sort(), past = !date || date < today, before = past ? today : date;
  const next = all.find((d) => (past ? d >= today : d > date)) || null, last = all.filter((d) => d < before).pop() || null;
  const weeks = [...new Set(all.map(monday))], every = rhythm(weeks, open);
  const due = next || !every ? null : dueWeek(weeks[weeks.length - 1], every, { open, isOut: (w) => w <= monday(today) || isOut(w) });
  return { next, due, last, every, daily: all.length / weeks.length >= 4, times: all.length };
}
