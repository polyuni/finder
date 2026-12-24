// Every text of the timetable: site/i18n/, section "table". Whole sentences with places for values in {}; fill() puts them in and escapes them:
// they may come from somebody's file. Days, dates and times are written here too.
import { lang, locale, number, oneOrMany, putIn, t, texts } from "../i18n.js";
import { esc } from "../../logic.js";
import { dayOf } from "./days.js";

export const TEXT = texts("table");
// One or several
export const COUNT = texts("table.count");
// Why a file wasn't taken: what is wrong and what to do
export const WHY = texts("table.why");
export const WRONG = texts("table.wrong");
export const TYPE = { ...texts("table.type"), "": texts("table.type").other };
export const COLOR = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => t(`table.colors.c${n}`)); // --tt1 to --tt8
// {name}: the course, {was} and {now}: a time or a room
export const NEWS = texts("table.news");

/* ---- Values into a text. What fill() returns is HTML: every value is escaped, or HTML already (raw) ---- */
const filled = (text, values, how) => putIn(text, { ...Object.fromEntries([...text.matchAll(/\{(\w+)\}/g)].map((m) => [m[1], ""])), ...values }, (value) => how(value ?? ""));
export const fill = (text, values = {}) => filled(text, values, esc);
export const plain = (text, values = {}) => filled(text, values, String); // for textContent
export const count = (name, n) => plain(oneOrMany(COUNT[name], n), { n: number(n) });

/* ---- Days and times ---- */
const words = new Map();
const say = (date, how) => { const id = JSON.stringify(how); if (!words.has(id)) words.set(id, new Intl.DateTimeFormat(locale, { ...how, timeZone: "UTC" })); return words.get(id).format(dayOf(date) * 864e5); };
export const dayLong = (date) => say(date, { weekday: "long", day: "numeric", month: "long" }); // Monday, 22 February
export const dayShort = (date) => say(date, { day: "numeric", month: "short" }); // 22 Feb
export const dayFull = (date) => say(date, { day: "numeric", month: "long", year: "numeric" });
export const dayNumber = (date) => +date.slice(8);
export const monthLong = (date) => say(date, { day: "numeric", month: "long" });
// "22 to 26 February 2027", "29 March to 2 April 2027". Other languages have rules of their own for it
export function weekSpan(from, to) {
  if (lang === "zh") return fill(TEXT.week, { from: dayFull(from), to: from.slice(0, 7) === to.slice(0, 7) ? `${dayNumber(to)}日` : monthLong(to) }); // 2027年2月22日至26日
  if (lang !== "en") return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).formatRange(dayOf(from) * 864e5, dayOf(to) * 864e5);
  return fill(TEXT.week, { from: from.slice(0, 7) === to.slice(0, 7) ? dayNumber(from) : monthLong(from), to: dayFull(to) });
}
const inWeek = (wd) => `2027-03-0${wd + 1}`; // any week that starts with a Monday
export const weekdayLong = (wd) => say(inWeek(wd), { weekday: "long" });
export const weekdayShort = (wd) => say(inWeek(wd), { weekday: "short" });
export const clock = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const timeOf = ({ start, end, allDay }) => (allDay ? TEXT.allDay : end > start ? `${clock(start)}–${clock(end)}` : clock(start));
// "Mon 09:15–11:00"
export const slotTime = (s) => (s.allDay ? TEXT.allDay : `${weekdayShort(s.wd)} ${timeOf(s)}`);
// "22 Feb to 31 May", "Only on 24 Apr"
export function spanOf(dates) {
  if (!dates.length) return TEXT.none;
  return dates.length === 1 ? fill(TEXT.only1, { from: dayShort(dates[0]) }) : fill(TEXT.part, { from: dayShort(dates[0]), to: dayShort(dates.at(-1)) });
}
export const nameOf = ({ name }) => name || TEXT.noName;
export const typeOf = ({ type }) => (type ? TYPE[type] ?? "" : "");
