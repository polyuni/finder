// The repetitions of a calendar file (RRULE): every day, week, month or year, with the parts that calendars really write. No page.
//
// readRule("FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20270604T235959", start, readUntil) → a rule, null if there is something in it that can't be read
// ruleDays(rule, first, from, to, budget) → its days after the first one as numbers (days.js), only up to "to", and from "from" on where that can be skipped.
//   budget.steps goes down with every step; below 0 it stops, and the file is too much
import { daysIn, partsOf, toDay, weekday } from "./days.js";

const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"], KNOWN = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"];
const PARTS = new Set(["FREQ", "INTERVAL", "COUNT", "UNTIL", "BYDAY", "BYMONTHDAY", "BYMONTH", "BYSETPOS", "WKST", "BYHOUR", "BYMINUTE", "BYSECOND"]);
const RULE_STEPS = 60000; // of one rule: 160 years of days
const COST = { DAILY: 1, WEEKLY: 1, MONTHLY: 4, YEARLY: 8 }; // steps for one round: how much has to be looked at

const numbers = (text, from, to) => { const all = text.split(",").map(Number); return all.every((n) => Number.isInteger(n) && n !== 0 && n >= from && n <= to) ? all : null; };
// "MO", "2TU", "-1FR" → { wd, nth }, nth 0: each of them
function readWeekday(text) {
  const m = /^([+-]?\d{1,2})?(MO|TU|WE|TH|FR|SA|SU)$/.exec(text.trim()); if (!m) return null;
  return { wd: WEEKDAYS.indexOf(m[2]), nth: +(m[1] ?? 0) };
}

export function readRule(text, start, readUntil) {
  const p = Object.fromEntries(text.trim().toUpperCase().split(";").filter(Boolean).map((part) => { const at = part.indexOf("="); return [part.slice(0, at), part.slice(at + 1)]; }));
  if (!KNOWN.includes(p.FREQ) || Object.keys(p).some((name) => !PARTS.has(name) && !name.startsWith("X-"))) return null;
  // a time of day in the rule only says again when it starts
  if ((p.BYHOUR && +p.BYHOUR !== Math.floor((start.min ?? 0) / 60)) || (p.BYMINUTE && +p.BYMINUTE !== (start.min ?? 0) % 60)) return null;
  const rule = {
    every: p.FREQ, interval: Math.max(1, Math.min(1000, Math.floor(+p.INTERVAL) || 1)), count: p.COUNT ? Math.floor(+p.COUNT) : Infinity, until: null, min: start.min ?? 0,
    weekdays: p.BYDAY ? p.BYDAY.split(",").map(readWeekday) : null, days: p.BYMONTHDAY ? numbers(p.BYMONTHDAY, -31, 31) : null,
    months: p.BYMONTH ? numbers(p.BYMONTH, 1, 12) : null, places: p.BYSETPOS ? numbers(p.BYSETPOS, -366, 366) : null, weekStart: Math.max(0, WEEKDAYS.indexOf(p.WKST)),
  };
  if (p.UNTIL) { rule.until = readUntil(p.UNTIL); if (!rule.until) return null; }
  if (!(rule.count > 0) || rule.weekdays?.includes(null) || (p.BYMONTHDAY && !rule.days) || (p.BYMONTH && !rule.months) || (p.BYSETPOS && !rule.places)) return null;
  return rule;
}

/* ---- The days of one month or year that fit ---- */
function monthDays(rule, year, month, first) {
  const n = daysIn(year, month), start = toDay(year, month, 1), all = [];
  for (let d = 1; d <= n; d++) {
    const wd = weekday(start + d - 1), nth = Math.ceil(d / 7), last = -Math.ceil((n - d + 1) / 7);
    const isWeekday = !rule.weekdays || rule.weekdays.some((x) => x.wd === wd && (!x.nth || x.nth === nth || x.nth === last));
    const isDay = rule.days ? rule.days.includes(d) || rule.days.includes(d - n - 1) : rule.weekdays || d === first.d;
    if (isWeekday && isDay) all.push(start + d - 1);
  }
  return all;
}
// "The 20th Monday of the year": counted in the year, not in the month
function yearDays(rule, year) {
  const start = toDay(year, 1, 1), end = toDay(year, 12, 31), all = [];
  for (let n = start; n <= end; n++) {
    const nth = Math.floor((n - start) / 7) + 1, last = -Math.floor((end - n) / 7) - 1;
    if (rule.weekdays.some((x) => x.wd === weekday(n) && (!x.nth || x.nth === nth || x.nth === last))) all.push(n);
  }
  return all;
}

/* ---- The days of the k-th day, week, month or year of a rule ---- */
const ROUND = {
  DAILY: { length: 1, days: (rule, first, k) => [first + k] },
  WEEKLY: {
    length: 7,
    days(rule, first, k) {
      const monday = first - ((weekday(first) - rule.weekStart + 7) % 7) + k * 7; // or whatever day a week starts with
      const on = rule.weekdays?.map((x) => x.wd) ?? [weekday(first)];
      return [0, 1, 2, 3, 4, 5, 6].map((i) => monday + i).filter((n) => on.includes(weekday(n)));
    },
  },
  MONTHLY: {
    length: 28,
    days(rule, first, k) {
      const { y, m, d } = partsOf(first), at = y * 12 + m - 1 + k;
      return monthDays(rule, Math.floor(at / 12), (at % 12) + 1, { d });
    },
  },
  YEARLY: {
    length: 365,
    days(rule, first, k) {
      const { y, m, d } = partsOf(first), year = y + k;
      if (rule.weekdays && !rule.months && !rule.days) return yearDays(rule, year);
      const months = rule.months ?? (rule.days ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [m]);
      return [...new Set(months)].sort((a, b) => a - b).flatMap((month) => monthDays(rule, year, month, { d }));
    },
  },
};
const picked = (rule, days) => (rule.places ? days.filter((_, i) => rule.places.includes(i + 1) || rule.places.includes(i - days.length)) : days);
function fits(rule, n) { // for days and weeks; months and years look at these themselves
  const { y, m, d } = partsOf(n);
  return (!rule.months || rule.months.includes(m)) && (!rule.days || rule.days.includes(d) || rule.days.includes(d - daysIn(y, m) - 1)) && (!rule.weekdays || rule.weekdays.some((x) => x.wd === weekday(n)));
}

export function* ruleDays(rule, first, from, to, budget) {
  const round = ROUND[rule.every], isShort = round.length < 28, last = rule.until ? Math.min(to, rule.until.day) : to;
  // nothing has to be counted: straight to the first round that can matter
  const skip = rule.count === Infinity ? Math.max(0, Math.floor((from - first) / ((round.length + (isShort ? 0 : 4)) * rule.interval)) - 1) : 0;
  let n = 1; // the first day counts, also when it doesn't fit its own rule
  for (let i = skip, steps = 0; n < rule.count && steps < RULE_STEPS; i++, steps++) {
    if ((budget.steps -= COST[rule.every]) < 0) return;
    const k = i * rule.interval, days = picked(rule, round.days(rule, first, k).filter((x) => (isShort || !rule.months || rule.months.includes(partsOf(x).m)) && (!isShort || fits(rule, x))));
    for (const day of days) {
      if (day > last) return;
      if (day <= first || (rule.until && day === rule.until.day && rule.min > rule.until.min)) continue;
      yield day;
      if (++n >= rule.count) return;
    }
    if (isPast(rule, first, k, last)) return;
  }
}
// A round may have no day at all (31 February), so its days alone don't say when it is over
function isPast(rule, first, k, last) {
  if (rule.every === "DAILY") return first + k > last;
  if (rule.every === "WEEKLY") return first + k * 7 - 7 > last;
  const { y, m } = partsOf(first), at = rule.every === "MONTHLY" ? y * 12 + m - 1 + k : (y + k) * 12;
  return toDay(Math.floor(at / 12), (at % 12) + 1, 1) > last;
}
