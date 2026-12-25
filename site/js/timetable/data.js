// The timetable somebody keeps, and what they chose in it. It is only in this browser (localStorage, "lessons"): nothing here or in the rest of
// js/timetable/ sends anything, it isn't part of the sync code, the messages or the counted visits. Every text of it comes from somebody's
// file: escape it, and never put it into an error message.
//
// For other pages, such as the day plan:
//   hasTimetable()                is there a file or a course made by hand
//   slotsKept()                   the weekly slots that somebody goes to: without the hidden ones, only between the dates they chose
//   lessonsOn("2027-03-01")       the lessons of that day in order: [{ date, start, end, room, name, type, who, link, color, key, course, … }]
//                                 start and end in minutes since midnight, room "" when it isn't known. allDay: a whole day, without times.
//                                 isSkipped: somebody doesn't go to this one ("Not going"). It is still in the list, because the calendar shows it
//                                 in gray; whoever asks where somebody is has to leave it out. In slotsKept(): not going every week
//   setSkip(lesson.key, lesson.date, true)   not going on this date, false: going. Without a date ("") every week. false: it couldn't be kept
//   setRoom(lesson.key, "HG E 3") keeps a room for this slot ("" takes it back). It stays when a newer file comes, unless that has a room itself.
//                                 false: it couldn't be kept
//   setNoRoom(lesson.key)         somebody was asked for the room and doesn't know it: lesson.noRoom, until there is one
//   firstDay(), lastDay()         the first and last day with a lesson, null without one
//   dayFrom("2027-03-27", 1)      the next day with a lesson from this one on (-1: before it), null: none. Skipped ones count, they are shown
//   goingFrom("2027-03-27", 1)    the same without the skipped ones
//   watch(run)                    run() after every change, also one in another tab
import { readCalendar, textOf, BYTES_MOST, cleanText } from "./ics.js";
import { choices, compare, courseKey, inOrder, safeLink, timeKey, toSlots, weeklyDates } from "./slots.js";
import { dayOf, plusDays } from "./days.js";

export { BYTES_MOST };
export const COLORS = 8; // --tt1 to --tt8 in css/tokens.css

/* ---- Kept on the device ----
   slots: as the file has them (slots.js); own: [{ id, course, name, type, who, room, link, wd, start, end, from, to, every }], made by hand;
   picks: { slot key: { hide, from, to, room, noRoom, color, skip, skipOn, goOn } }, skip: not going every week, skipOn and goOn: ["2027-03-01", …],
   the dates somebody doesn't go, or goes although "skip" is on: a date always wins; courses: { course: { hide, from, to, color, tint } }, tint: the color it got by itself;
   news: what a newer file changed, until it was read */
const EMPTY = { v: 1, day: "", slots: [], own: [], picks: {}, courses: {}, news: null };
const isKept = (all) => all?.v === 1 && Array.isArray(all.slots) && Array.isArray(all.own) && all.slots.every((s) => Array.isArray(s?.dates)) && !!all.picks && !!all.courses;
function load() {
  try { const all = JSON.parse(localStorage.getItem("lessons")); return isKept(all) ? { ...EMPTY, ...all } : EMPTY; } catch { return EMPTY; }
}
let state = load(), made = null; // made: what is worked out of it, until something changes
const watching = new Set();
const changed = () => { made = null; for (const run of watching) run(); };
export const watch = (run) => { watching.add(run); return () => watching.delete(run); };
addEventListener("storage", (e) => { if (!e.key || e.key.endsWith("lessons")) { state = load(); before = null; changed(); } });

// Keeps another state. False when the browser has no room for it: then everything stays as it was
function keep(next) {
  try { localStorage.setItem("lessons", JSON.stringify(next)); } catch { return false; }
  state = next; changed();
  return true;
}
function change(run) { const next = structuredClone(state); run(next); before = null; return keep(next); }

/* ---- Slots with what was chosen for them ---- */
const listOf = (dates) => (Array.isArray(dates) ? dates : []);
const isSkippedOn = (pick, date) => !listOf(pick.goOn).includes(date) && (!!pick.skip || listOf(pick.skipOn).includes(date));
const isBetween = (date, from, to) => (!from || date >= from) && (!to || date <= to);
const ownSlot = (o) => { const slot = { ...o, no: "", allDay: false, dates: weeklyDates(o) }; return { ...slot, key: `own:${o.id}`, isOwn: true }; };
function withChoices(slot) {
  const pick = state.picks[slot.key] ?? {}, course = state.courses[slot.course] ?? {}, from = pick.from || course.from || "", to = pick.to || course.to || "";
  return {
    ...slot, room: pick.room || slot.room, noRoom: !!pick.noRoom && !pick.room && !slot.room, fileRoom: slot.room, dates: slot.dates.filter((date) => isBetween(date, from, to)), allDates: slot.dates,
    color: pick.color || course.color || course.tint || 1, isHidden: !!(course.hide || pick.hide), isCourseHidden: !!course.hide, isSkipped: !!pick.skip,
  };
}
function work() {
  if (made) return made;
  const all = [...state.slots, ...state.own.map(ownSlot)].sort(inOrder).map(withChoices), kept = all.filter((s) => !s.isHidden && s.dates.length), days = new Map();
  for (const slot of kept) for (const date of slot.dates) { if (!days.has(date)) days.set(date, []); days.get(date).push({ ...slot, date, isSkipped: isSkippedOn(state.picks[slot.key] ?? {}, date) }); }
  for (const list of days.values()) list.sort((a, b) => b.allDay - a.allDay || a.start - b.start || a.isSkipped - b.isSkipped || a.end - b.end);
  const dates = [...days.keys()].sort();
  return (made = { all, kept, days, dates, going: dates.filter((date) => days.get(date).some((x) => !x.isSkipped)) });
}
export const hasTimetable = () => state.slots.length + state.own.length > 0;
export const slotsAll = () => work().all;
export const slotsKept = () => work().kept;
export const slotOf = (key) => work().all.find((s) => s.key === key) ?? null;
export const lessonsOn = (date) => work().days.get(date) ?? [];
export const firstDay = () => work().dates[0] ?? null;
export const lastDay = () => work().dates.at(-1) ?? null;
const nearest = (dates, date, step) => (step > 0 ? dates.find((d) => d >= date) : dates.filter((d) => d < date).at(-1)) ?? null;
export const dayFrom = (date, step = 1) => nearest(work().dates, date, step);
export const goingFrom = (date, step = 1) => nearest(work().going, date, step);
// What was chosen for a slot or a course itself: { hide, from, to, room, color }
export const pickOf = (key) => state.picks[key] ?? {};
export const courseOf = (course) => state.courses[course] ?? {};
export const isSkipped = (key, date) => isSkippedOn(pickOf(key), date); // date "": every week
export const fileDay = () => state.day; // when the file was read
// The courses, each with its slots: [{ course, name, no, link, who, color, isHidden, slots }]
export function courses() {
  const all = new Map();
  for (const slot of work().all) {
    const c = all.get(slot.course) ?? { course: slot.course, name: slot.name, no: slot.no, link: "", who: [], color: state.courses[slot.course]?.color || state.courses[slot.course]?.tint || 1, isHidden: slot.isCourseHidden, slots: [] };
    all.set(slot.course, c); c.slots.push(slot); c.link ||= slot.link;
    for (const who of slot.who.split(", ")) if (who && !c.who.includes(who)) c.who.push(who);
    if (slot.type === "V") c.name = slot.name; // an excursion of a course has a name of its own
  }
  for (const c of all.values()) if (c.slots.every((s) => s.isOwn)) c.color = c.slots[0].color; // made by hand: its color belongs to the slot
  return [...all.values()].sort((a, b) => a.isHidden - b.isHidden || (a.name < b.name ? -1 : 1));
}

/* ---- "Which exercise times do you go to?" ---- */
// The same as choices() with: isAsked, somebody has chosen; times: isOn, they go there. Nothing chosen yet: every time is shown
export function asks() {
  return choices(state.slots).map((ask) => {
    const picks = (time) => time.keys.map((key) => state.picks[key]?.hide), isAsked = ask.times.some((t) => picks(t).some((hide) => hide != null));
    return { ...ask, isAsked, isNew: isAsked && ask.times.some((t) => picks(t).every((hide) => hide == null)), isHidden: !!state.courses[ask.course]?.hide, times: ask.times.map((t) => ({ ...t, isOn: isAsked && !picks(t).every((hide) => hide) })) };
  });
}
// at: which of its times, on: goes there or not. Nothing left chosen is the same as not chosen yet
export function chooseTime(id, at, on) {
  const ask = asks().find((a) => a.id === id); if (!ask?.times[at]) return false;
  const isOn = ask.times.map((t, i) => (i === at ? on : t.isOn)), none = !isOn.some(Boolean);
  return change((s) => ask.times.forEach((t, i) => t.keys.forEach((key) => setPick(s.picks, key, "hide", none ? undefined : !isOn[i]))));
}
export const chooseNone = (id) => { const ask = asks().find((a) => a.id === id); return !!ask && change((s) => ask.times.forEach((t) => t.keys.forEach((key) => setPick(s.picks, key, "hide", true)))); };
export const chooseAgain = (id) => { const ask = asks().find((a) => a.id === id); return !!ask && change((s) => ask.times.forEach((t) => t.keys.forEach((key) => setPick(s.picks, key, "hide", undefined)))); };

// New times in a newer file are shown until somebody has seen them: then they count as chosen. "Take it back" still works afterwards
export function settleTimes() {
  const fresh = asks().filter((a) => a.isNew).flatMap((a) => a.times).flatMap((t) => t.keys).filter((key) => state.picks[key]?.hide == null); if (!fresh.length) return;
  const next = structuredClone(state); for (const key of fresh) setPick(next.picks, key, "hide", false);
  keep(next);
}

/* ---- Changing a slot or a course ---- */
function setPick(all, key, name, value) {
  const pick = { ...all[key] };
  if (value == null || value === "") delete pick[name]; else pick[name] = value;
  if (Object.keys(pick).length) all[key] = pick; else delete all[key];
}
const cleanDates = (dates) => { const all = [...new Set(listOf(dates))].filter((date) => dayOf(date) != null).sort(); return all.length ? all : undefined; };
const FIELDS = ["hide", "from", "to", "room", "noRoom", "color", "skip", "skipOn", "goOn"], CLEAN = { skip: (v) => (v ? true : undefined), skipOn: cleanDates, goOn: cleanDates, hide: (v) => (v == null ? undefined : !!v), noRoom: (v) => (v ? true : undefined), room: (v) => cleanText(v, 60), color: (v) => (v >= 1 && v <= COLORS ? +v : undefined), from: (v) => (dayOf(v) == null ? "" : v), to: (v) => (dayOf(v) == null ? "" : v) };
const choose = (all, key, values) => { for (const name of FIELDS) if (name in values) setPick(all, key, name, CLEAN[name](values[name])); };
// values: { hide, from, to, room, color }, only what changes; "" or null takes it back
export const setSlot = (key, values) => change((s) => choose(s.picks, key, values));
export const setCourse = (course, values) => change((s) => choose(s.courses, course, values));
export function setRoom(key, room) {
  const own = state.own.find((o) => `own:${o.id}` === key), slot = slotOf(key); if (!slot) return false;
  if (own) return change((s) => { s.own.find((o) => o.id === own.id).room = cleanText(room, 60); });
  return setSlot(key, { room: cleanText(room, 60) === slot.fileRoom ? "" : room, noRoom: "" });
}
/* ---- "Not going": on one date or every week ---- */
const withDate = (dates, date) => [...listOf(dates), date], withoutDate = (dates, date) => listOf(dates).filter((d) => d !== date);
// Going every week again, or not at all: then the dates somebody went all the same mean nothing any more. The single dates they don't go stay
export function setSkip(key, date, isSkipped) {
  if (!slotOf(key)) return false;
  const { skip, skipOn, goOn } = pickOf(key); if (!date) return setSlot(key, { skip: isSkipped, goOn: [] });
  if (isSkipped) return setSlot(key, { goOn: withoutDate(goOn, date), ...(!skip && { skipOn: withDate(skipOn, date) }) });
  return setSlot(key, { skipOn: withoutDate(skipOn, date), ...(skip && { goOn: withDate(goOn, date) }) });
}
// "I'm going", for a lesson: takes back what keeps somebody from it, every week or only this date
export function goAgain(key, date) {
  const { skip, skipOn } = pickOf(key); if (!slotOf(key)) return false;
  return skip ? setSlot(key, { skip: false, goOn: [], skipOn: withoutDate(skipOn, date) }) : setSkip(key, date, false);
}

// "I'm always going": every mark of this slot is gone
export const goAlways = (key) => !!slotOf(key) && setSlot(key, { skip: false, skipOn: [], goOn: [] });

export const setNoRoom = (key) => !!slotOf(key) && setSlot(key, { noRoom: true });

/* ---- Colors: each new course gets the one that is used least ---- */
const leastUsed = (used) => used.indexOf(Math.min(...used)) + 1;
export function freeColor() {
  const used = Array(COLORS).fill(0); for (const c of courses()) used[c.color - 1]++;
  return leastUsed(used);
}
function giveTints(next) {
  const used = Array(COLORS).fill(0), all = [...new Set([...next.slots, ...next.own].map((s) => s.course))];
  for (const course of Object.keys(next.courses)) if (!all.includes(course)) delete next.courses[course];
  for (const course of all) { const c = next.courses[course]; if (c?.tint) used[(c.color || c.tint) - 1]++; }
  for (const course of all) {
    if (next.courses[course]?.tint) continue;
    const tint = leastUsed(used); used[tint - 1]++;
    next.courses[course] = { ...next.courses[course], tint };
  }
}

/* ---- Courses made by hand ---- */
export const TYPES = ["V", "U", "P", ""];
// What is wrong with it → { name: "name" | …, }: the field and why. {} is fine
export function mistakesOf(o) {
  const wrong = {};
  if (!cleanText(o.name, 200)) wrong.name = "name";
  if (![0, 1, 2, 3, 4, 5, 6].includes(o.wd)) wrong.wd = "day";
  if (!(Number.isInteger(o.start) && o.start >= 0 && o.start < 1440)) wrong.start = "time"; else if (!(Number.isInteger(o.end) && o.end > o.start && o.end <= 1440)) wrong.end = "end";
  if (dayOf(o.from) == null) wrong.from = "date"; if (dayOf(o.to) == null) wrong.to = "date";
  if (!wrong.from && !wrong.to && !wrong.wd && !weeklyDates(o).length) wrong.to = "never";
  return wrong;
}
// A name that is there already belongs to that course: the same color, hidden together
const courseByName = (name) => work().all.find((s) => s.name.toLowerCase() === name.toLowerCase())?.course ?? courseKey("", name);
// id: of the one that changes, else a new one. → its key, "" when it couldn't be kept
export function saveOwn(values, id = "") {
  const name = cleanText(values.name, 200), { wd, start, end, from, to } = values; if (Object.keys(mistakesOf(values)).length) return "";
  const own = { id: id || newId(), course: courseByName(name), name, type: TYPES.includes(values.type) ? values.type : "", who: cleanText(values.who, 120), room: cleanText(values.room, 60), link: safeLink(values.link), wd, start, end, from, to, every: values.every === 2 ? 2 : 1 };
  const done = change((s) => {
    const at = s.own.findIndex((o) => o.id === id); if (at < 0) s.own.push(own); else s.own[at] = own;
    choose(s.picks, `own:${own.id}`, { color: values.color }); keepDates(s.picks, `own:${own.id}`, weeklyDates(own)); giveTints(s);
  });
  return done ? `own:${own.id}` : "";
}
const newId = () => { for (let n = 1; ; n++) if (!state.own.some((o) => o.id === `${n}`)) return `${n}`; };
export const ownOf = (key) => state.own.find((o) => `own:${o.id}` === key) ?? null;
export const deleteOwn = (key) => change((s) => { s.own = s.own.filter((o) => `own:${o.id}` !== key); delete s.picks[key]; giveTints(s); });

/* ---- A file: the first one, or a newer one ---- */
let before = null; // the state before the last file, until something else changes: "Take it back"
// Single dates that a slot doesn't have any more are forgotten
function keepDates(picks, key, dates) {
  for (const name of ["skipOn", "goOn"]) if (picks[key]?.[name]) setPick(picks, key, name, cleanDates(listOf(picks[key][name]).filter((date) => dates.includes(date))));
}
// A slot whose lessons went into another one of the same time, as when a room is the same again: where somebody didn't go, they still don't.
// A slot that had a lesson of its own on that day is another group
function moveSkips(was, now, pairs, picks) {
  const hadIt = (slot, date) => was.slots.some((s) => pairs.get(s.key) === slot.key && s.dates.includes(date));
  for (const old of was.slots) {
    const pick = was.picks[old.key]; if (pairs.has(old.key) || !pick) continue;
    for (const date of old.dates.filter((d) => isSkippedOn(pick, d))) {
      const slot = now.find((s) => timeKey(s) === timeKey(old) && s.dates.includes(date) && !hadIt(s, date));
      if (slot && !picks[slot.key]?.skip) setPick(picks, slot.key, "skipOn", cleanDates(withDate(picks[slot.key]?.skipOn, date)));
    }
  }
}
// What somebody chose goes from the old slots to the same ones in the new file
function moveChoices(was, now, { pairs, like }) {
  const picks = {};
  for (const [key, pick] of Object.entries(was.picks)) if (key.startsWith("own:")) picks[key] = pick;
  for (const [old, key] of pairs) if (was.picks[old]) picks[key] = { ...was.picks[old] };
  for (const [key, old] of like) for (const name of ["hide", "skip", "skipOn", "goOn"]) setPick(picks, key, name, was.picks[old]?.[name]);
  for (const slot of now) keepDates(picks, slot.key, slot.dates);
  moveSkips(was, now, pairs, picks);
  // a room that was typed for a missing one: the file knows better once it has one
  const old = new Map([...pairs].map(([a, b]) => [b, was.slots.find((s) => s.key === a)]));
  for (const slot of now) if (picks[slot.key]?.room && slot.room && slot.room !== old.get(slot.key)?.room) setPick(picks, slot.key, "room", "");
  return picks;
}
// bytes: an ArrayBuffer. → { why } when nothing was changed (ics.js, "big" or "full"), else { isFirst, lessons, skipped, rules, zones, changes }
export function takeFile(bytes, today) {
  if (bytes.byteLength > BYTES_MOST) return { why: "big" };
  const read = readCalendar(textOf(bytes), today); if (read.why) return { why: read.why };
  const slots = toSlots(read.events), isFirst = !state.slots.length, both = isFirst ? null : compare(state.slots, slots);
  const next = { ...structuredClone(state), v: 1, day: today, slots, news: both?.changes.length ? { changes: both.changes.slice(0, 200), n: both.changes.length } : null };
  if (both) next.picks = moveChoices(state, slots, both);
  giveTints(next);
  const was = state; if (!keep(next)) return { why: "full" };
  before = isFirst ? null : was; changed();
  return { isFirst, lessons: read.events.length, skipped: read.skipped, rules: read.rules, zones: read.zones, changes: both?.changes ?? [] };
}
export const news = () => state.news;
export const newsRead = () => change((s) => { s.news = null; });
export const canTakeBack = () => !!before;
export const takeBack = () => { const was = before; if (!was) return false; before = null; return keep(was); };

// Everything: the file, the choices and the courses made by hand
export function deleteAll() {
  try { localStorage.removeItem("lessons"); } catch { return false; }
  state = EMPTY; before = null; changed();
  return true;
}

/* ---- For the form ---- */
// Between which days a course made by hand goes when nobody said: like the rest of the timetable, else 14 weeks from today
export const usualSpan = (today) => (firstDay() ? { from: firstDay(), to: lastDay() } : { from: today, to: plusDays(today, 97) });
