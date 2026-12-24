// Reads a calendar file (.ics, RFC 5545): text in, single lessons in Zurich time out. No page, nothing is kept or sent here.
// Every text in the file is somebody else's: it is cut to a length, and control characters go. Whoever shows it still has to escape it.
//
// readCalendar(text, "2026-12-24") → { events: [{ date: "2027-02-22", start: 495, end: 600, allDay, title, text, room, link }], skipped, rules, zones }
//   start, end: minutes since midnight (end over 1440: after midnight); allDay: no times. skipped: events without a date that can be read,
//   rules: repetitions that can't be read (only their first day is there), zones: events in a time zone that nobody knows (taken as Zurich time)
// or { why } when nothing can be taken from it: empty, nocalendar, cut (the end is missing), noevents, unreadable, old, many
import { fromDay, nowIn, toDay } from "./days.js";
import { readRule, ruleDays } from "./rules.js";

export const ZURICH = "Europe/Zurich";
export const BYTES_MOST = 5e6; // of a file: a semester has about 100 KB
const EVENTS_MOST = 20000, LESSONS_MOST = 5000, STEPS_MOST = 400000, LISTED_MOST = 30000; // so that no file can freeze the page
const DAYS_BACK = 400, DAYS_AHEAD = 800; // what is further away isn't taken
const DAY = 1440; // minutes

/* ---- From the bytes to lines ---- */
// UTF-8; a character may be cut in two by a folded line, so the folds go first if it can't be read. Else the old Windows letters
export function textOf(buffer) {
  const bytes = new Uint8Array(buffer), utf8 = (b) => new TextDecoder("utf-8", { fatal: true }).decode(b);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try { return utf8(bytes); } catch { /* again without the folds */ }
  const whole = unfoldBytes(bytes);
  try { return utf8(whole); } catch { return new TextDecoder("windows-1252").decode(whole); }
}
function unfoldBytes(bytes) {
  const out = new Uint8Array(bytes.length); let n = 0;
  for (let i = 0; i < bytes.length; i++) {
    const end = bytes[i] === 13 && bytes[i + 1] === 10 ? 2 : bytes[i] === 10 ? 1 : 0;
    if (end && (bytes[i + end] === 32 || bytes[i + end] === 9)) i += end; else out[n++] = bytes[i];
  }
  return out.subarray(0, n);
}
// A long line goes on in the next one, which then starts with a space or a tab
export const linesOf = (text) => text.replace(/^\ufeff/, "").replace(/(?:\r\n|\r|\n)[ \t]/g, "").split(/\r\n|\r|\n/);

// 'DTSTART;TZID="Europe/Zurich":2027…' → { name: "DTSTART", params: { TZID: "Europe/Zurich" }, value }, null: not a property
const HEAD_MOST = 1000;
export function readLine(line) {
  let quoted = false, colon = 0;
  for (; colon < line.length && colon < HEAD_MOST; colon++) {
    if (line[colon] === '"') quoted = !quoted;
    else if (line[colon] === ":" && !quoted) break;
  }
  if (line[colon] !== ":") return null;
  const [name, ...rest] = line.slice(0, colon).match(/(?:[^;"]|"[^"]*")+/g) ?? [""];
  const params = {};
  for (const part of rest) { const at = part.indexOf("="); if (at > 0) params[part.slice(0, at).toUpperCase()] = part.slice(at + 1).replace(/^"|"$/g, ""); }
  return { name: name.toUpperCase(), params, value: line.slice(colon + 1) };
}

/* ---- Texts ---- */
const unescaped = (value) => value.replace(/\\([\s\S])/g, (_, c) => (c === "n" || c === "N" ? "\n" : c));
// Control characters, and the marks that turn the direction of the text around them
const CONTROLS = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\uffff]/g;
export const cleanText = (text, most) => [...String(text ?? "").slice(0, most * 4).replace(CONTROLS, "").replace(/\s+/g, " ").trim()].slice(0, most).join("").trim();
const field = (event, name, most) => cleanText(unescaped((event[name]?.value ?? "").slice(0, most * 4)), most);

/* ---- Moments: { day, min, zone }. min: null for a whole day; zone: "" is Zurich time ---- */
const MOMENT = /^(\d{4})-?(\d\d)-?(\d\d)(?:T(\d\d):?(\d\d)(?::?(\d\d))?(Z?))?$/;
function readMoment(value, zone) {
  const m = MOMENT.exec(value.trim()); if (!m) return null;
  const day = toDay(+m[1], +m[2], +m[3]); if (day == null) return null;
  if (m[4] == null) return { day, min: null, zone: "" };
  if (+m[4] > 23 || +m[5] > 59) return null;
  return { day, min: +m[4] * 60 + +m[5], zone: m[7] ? "UTC" : zone };
}
const dates = (line, zoneOf) => (line ? line.value.split(",") : []).map((one) => readMoment(one.split("/")[0], zoneOf(line.params.TZID))).filter(Boolean);
const LENGTH = /^\+?P(?:(\d{1,4})W)?(?:(\d{1,5})D)?(?:T(?:(\d{1,5})H)?(?:(\d{1,6})M)?(?:\d{1,7}S)?)?$/;
function readLength(value) {
  const m = LENGTH.exec(value.trim()); if (!m) return null;
  return (((+m[1] || 0) * 7 + (+m[2] || 0)) * 24 + (+m[3] || 0)) * 60 + (+m[4] || 0);
}

/* ---- Time zones ---- */
// The names Outlook uses for some of them; what isn't here and nobody knows is taken as Zurich time, and counted
const WINDOWS = {
  "W. Europe Standard Time": ZURICH, "Central Europe Standard Time": ZURICH, "Central European Standard Time": ZURICH, "Romance Standard Time": ZURICH,
  "GMT Standard Time": "Europe/London", "Greenwich Standard Time": "Atlantic/Reykjavik", "E. Europe Standard Time": "Europe/Chisinau",
  "GTB Standard Time": "Europe/Bucharest", "FLE Standard Time": "Europe/Helsinki", "Turkey Standard Time": "Europe/Istanbul",
  "Russian Standard Time": "Europe/Moscow", "Eastern Standard Time": "America/New_York", "Central Standard Time": "America/Chicago",
  "Mountain Standard Time": "America/Denver", "Pacific Standard Time": "America/Los_Angeles", "India Standard Time": "Asia/Kolkata",
  "China Standard Time": "Asia/Shanghai", "Singapore Standard Time": "Asia/Singapore", "Tokyo Standard Time": "Asia/Tokyo",
};
const isZone = (name) => { try { new Intl.DateTimeFormat("en", { timeZone: name }); return true; } catch { return false; } };
// "Europe/Zurich", "/some.program/Europe/Zurich", "W. Europe Standard Time" → a name Intl knows, "" for Zurich, null: not known
function zoneName(tzid, places) {
  if (!tzid) return "";
  for (const name of [tzid, WINDOWS[tzid], places[tzid], tzid.split("/").slice(-2).join("/"), tzid.split("/").slice(-3).join("/")]) {
    if (name && name.length < 60 && isZone(name)) return nameOnly(name);
  }
  return null;
}
const nameOnly = (name) => (/^(Europe\/(Zurich|Busingen|Vaduz)|CET|MET)$/i.test(name) ? "" : name);

// → minutes since 1970 in Zurich, as if there were no time zones: 24 * 60 of them are one day
function inZurich({ day, min, zone }) {
  const wall = day * DAY + (min ?? 0);
  if (!zone) return wall;
  let utc = wall;
  if (zone !== "UTC") for (let i = 0; i < 2; i++) utc = wall - (nowIn(zone, utc) - utc); // twice: near the change of the clocks
  return nowIn(ZURICH, utc);
}

/* ---- The file: its events, as they are written ---- */
const WANTED = new Set(["DTSTART", "DTEND", "DURATION", "SUMMARY", "DESCRIPTION", "LOCATION", "URL", "STATUS", "UID", "RRULE", "RDATE", "EXDATE", "RECURRENCE-ID"]);
const MANY = new Set(["RDATE", "EXDATE"]); // lists of dates, may be there more than once
function readEvents(lines) {
  const events = [], places = {}, open = []; let event = null, zone = "", ended = false, broken = false, listed = 0;
  for (const line of lines) {
    const p = readLine(line); if (!p) continue;
    const part = p.value.trim().toUpperCase();
    if (p.name === "BEGIN") { open.push(part); if (part === "VEVENT") event = {}; if (part === "VTIMEZONE") zone = ""; continue; }
    if (p.name === "END") {
      if (part !== open.pop()) broken = true;
      if (part === "VEVENT" && event) { events.push(event); event = null; if (events.length > EVENTS_MOST) return { why: "many" }; }
      if (part === "VCALENDAR") ended = true;
      continue;
    }
    const inside = open.at(-1); // an alarm in an event has a text and a length of its own
    if (inside === "VEVENT" && event && WANTED.has(p.name)) {
      if (MANY.has(p.name)) { (event[p.name] ??= []).push(p); listed += p.value.length / 9; } else event[p.name] ??= p;
      if (listed > LISTED_MOST) return { why: "many" };
    }
    if (inside === "VTIMEZONE" && p.name === "TZID") zone = p.value.trim();
    if (inside === "VTIMEZONE" && p.name === "X-LIC-LOCATION" && zone) places[zone] = p.value.trim();
  }
  return { events, places, isWhole: ended && !broken && !open.length };
}

/* ---- An event → its lessons ---- */
function lengthOf(event, start, zoneOf) {
  const end = event.DTEND && readMoment(event.DTEND.value, zoneOf(event.DTEND.params.TZID));
  if (end) return Math.max(0, end.zone === start.zone ? (end.day - start.day) * DAY + (end.min ?? 0) - (start.min ?? 0) : inZurich(end) - inZurich(start));
  const length = event.DURATION && readLength(event.DURATION.value);
  return length ?? (start.min == null ? DAY : 0);
}
// Every start of an event that can lie between two days: the first one, those of its rule, and single ones
function startsOf(event, start, zoneOf, from, to, budget) {
  const days = [start];
  const rule = event.RRULE && readRule(event.RRULE.value, start, (value) => readUntil(value, start));
  if (rule === null) budget.rules++;
  if (rule) for (const day of ruleDays(rule, start.day, from, to, budget)) days.push({ ...start, day });
  for (const line of event.RDATE ?? []) for (const at of dates(line, zoneOf)) days.push(at.min == null ? { ...start, day: at.day } : at);
  return days;
}
// The end of a rule in the event's own time → { day, min }. A day alone counts to its end
function readUntil(value, start) {
  const until = readMoment(value, start.zone); if (!until) return null;
  if (until.min == null || until.zone === start.zone) return { day: until.day, min: until.min ?? DAY };
  const wall = until.zone === "UTC" ? nowIn(start.zone || ZURICH, until.day * DAY + until.min) : inZurich(until);
  return { day: Math.floor(wall / DAY), min: wall % DAY };
}
// Where lessons were taken out or changed: by their start, or by the day alone
const markOf = (at) => (at.min == null ? `d${at.day}` : `${inZurich(at)}`);

function lessonsOf(event, { zoneOf, from, to, budget, changed }) {
  const start = event.DTSTART && readMoment(event.DTSTART.value, zoneOf(event.DTSTART.params.TZID)); if (!start) return null;
  const length = lengthOf(event, start, zoneOf), isWhole = start.min == null || length > DAY || (start.min === 0 && length > 0 && length % DAY === 0);
  const out = new Set((event.EXDATE ?? []).flatMap((line) => dates(line, zoneOf)).map(markOf)), again = event["RECURRENCE-ID"] ? null : changed.get(event.UID?.value);
  const about = { title: field(event, "SUMMARY", 200), text: field(event, "DESCRIPTION", 2000), room: field(event, "LOCATION", 60), link: field(event, "URL", 500) };
  const lessons = [], seen = new Set();
  for (const at of startsOf(event, start, zoneOf, from, to, budget)) {
    if (at.day < from - 1 || at.day > to + 1) { budget.far++; continue; }
    const mark = markOf(at), day = `d${at.day}`;
    if (seen.has(mark) || out.has(mark) || out.has(day) || again?.has(mark) || again?.has(day)) continue;
    seen.add(mark);
    const begin = inZurich(at), first = Math.floor(begin / DAY), end = inZurich({ ...at, day: at.day + Math.floor(((at.min ?? 0) + length) / DAY), min: ((at.min ?? 0) + length) % DAY });
    if (isWhole) for (let d = first; d <= Math.max(first, Math.min(first + 60, Math.ceil(end / DAY) - 1)); d++) lessons.push({ date: fromDay(d), start: 0, end: 0, allDay: true, ...about });
    else lessons.push({ date: fromDay(first), start: begin % DAY, end: Math.max(begin, end) - first * DAY, allDay: false, ...about });
    if ((budget.lessons -= 1) < 0) break;
  }
  return lessons;
}

const isCancelled = (event) => /^cancelled$/i.test(event.STATUS?.value.trim() ?? "");
// Single lessons of a series that were changed: they are events of their own, and the series leaves them out
function changedOnes(events, zoneOf) {
  const all = new Map();
  for (const e of events) {
    const uid = e.UID?.value, at = e["RECURRENCE-ID"] && readMoment(e["RECURRENCE-ID"].value, zoneOf(e["RECURRENCE-ID"].params.TZID)); if (!uid || !at) continue;
    if (!all.has(uid)) all.set(uid, new Set());
    all.get(uid).add(markOf(at));
  }
  return all;
}

export function readCalendar(text, today) {
  if (!text.trim()) return { why: "empty" };
  if (!/^\ufeff?\s*BEGIN:VCALENDAR/i.test(text.slice(0, 5000))) return { why: "nocalendar" };
  const read = readEvents(linesOf(text)); if (read.why) return read;
  if (!read.isWhole) return { why: "cut" };
  if (!read.events.length) return { why: "noevents" };
  const [y, m, d] = today.split("-").map(Number), now = toDay(y, m, d);
  const strange = new Set(), names = new Map();
  const zoneOf = (tzid) => { if (!names.has(tzid)) names.set(tzid, zoneName(tzid, read.places)); return names.get(tzid) ?? ""; };
  const how = { zoneOf, from: now - DAYS_BACK, to: now + DAYS_AHEAD, budget: { steps: STEPS_MOST, lessons: LESSONS_MOST, rules: 0, far: 0 }, changed: changedOnes(read.events, zoneOf) };
  const events = []; let skipped = 0;
  for (const event of read.events) {
    if (isCancelled(event)) continue;
    const lessons = lessonsOf(event, how); if (!lessons) { skipped++; continue; }
    if (names.get(event.DTSTART.params.TZID) === null) strange.add(event);
    for (const lesson of lessons) events.push(lesson);
    if (how.budget.steps < 0 || how.budget.lessons < 0) return { why: "many" };
  }
  if (!events.length) return { why: how.budget.far ? "old" : skipped ? "unreadable" : "noevents" };
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start));
  return { events, skipped, rules: how.budget.rules, zones: strange.size };
}
