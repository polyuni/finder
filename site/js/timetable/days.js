// Days as whole numbers (0: 1 January 1970), so that adding weeks never meets a change of the clocks. No page.

const MINUTE = 60e3, DAY = 864e5;
// null for a day that doesn't exist, like 30 February
export function toDay(year, month, day) {
  const at = new Date(Date.UTC(2000, month - 1, day)); at.setUTCFullYear(year, month - 1, day);
  return at.getUTCMonth() === month - 1 && at.getUTCDate() === day ? at.getTime() / DAY : null;
}
export const fromDay = (n) => new Date(n * DAY).toISOString().slice(0, 10); // "2027-02-22"
export const dayOf = (date) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date ?? ""); return m ? toDay(+m[1], +m[2], +m[3]) : null; };
export const weekday = (n) => (((n + 3) % 7) + 7) % 7; // 0: Monday
export const partsOf = (n) => { const d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
export const daysIn = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();

// The same with days as texts
export const plusDays = (date, n) => fromDay(dayOf(date) + n);
export const weekdayOf = (date) => weekday(dayOf(date));
export const mondayOf = (date) => plusDays(date, -weekdayOf(date));

// What a clock in this time zone shows at a moment. Both in minutes since 1970, a day always has 1440
const clocks = new Map();
export function nowIn(zone, utc) {
  if (!clocks.has(zone)) clocks.set(zone, new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }));
  const p = {}; for (const { type, value } of clocks.get(zone).formatToParts(utc * MINUTE)) p[type] = +value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / MINUTE;
}
