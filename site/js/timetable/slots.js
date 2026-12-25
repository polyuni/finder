// From single lessons (ics.js) to weekly slots: the same course, type, weekday, time and room. Pure functions, no page.
//
// A slot: { key, course, no, name, type, who, link, wd, start, end, allDay, room, dates: ["2027-02-22", …] }
//   key: what it is known by, also in a newer file (never the UID: ETH makes new ones each time), course: the same for all slots of a course,
//   no: the course number or "", type: "V" lecture, "U" exercise, "P" practical, … or "", wd: 0 Monday, null for whole days
import { cleanText } from "./ics.js";
import { dayOf, plusDays, weekdayOf } from "./days.js";

/* ---- What ETH writes into its texts. Everything of it may be missing: then it is a normal calendar ---- */
const NUMBER = /\bLE[ -]?Nr\.?:?\s{0,5}([\w-]{4,20})/;
// "Course (for some) (U) A. Person": the type is the last (V), (U) or (P), other brackets belong to the name. ETH has a few more types: they
// only count in a lesson with a course number, and only when none of the three is there
const typeIn = (title, letters) => [...title.matchAll(new RegExp(`\\(([${letters}])\\)`, "g"))].at(-1);
export function readTitle(title, isEth) {
  const m = typeIn(title, "VUP") ?? (isEth ? typeIn(title, "GSKARDE") : null), name = m ? title.slice(0, m.index).trim() : "";
  if (!name) return { name: title, type: "", who: "" };
  return { name, type: m[1], who: title.slice(m.index + 3).split("/").map((x) => x.trim()).filter(Boolean).join(", ") };
}
// Only http and https, without a name or password in it, else ""
export function safeLink(text) {
  const found = /https?:\/\/[^\s<>"'\\]+/i.exec(text ?? "")?.[0].replace(/[).,;:!?\]]+$/, "") ?? ""; if (!found || found.length > 500) return "";
  try { const url = new URL(found); return /^https?:$/.test(url.protocol) && url.hostname && !url.username && !url.password ? url.href : ""; } catch { return ""; }
}
const keyText = (text) => text.toLowerCase().replace(/[\s|]+/g, " ").trim();
export const courseKey = (no, name) => (no ? `no:${no}` : `name:${keyText(name)}`);
export const slotKey = (s) => [s.course, s.type, s.wd ?? "-", s.allDay ? "day" : `${s.start}-${s.end}`, keyText(s.room)].join("|");

function readLesson({ date, start, end, allDay, title, text, room, link }) {
  const no = NUMBER.exec(text)?.[1] ?? "", { name, type, who } = readTitle(title, !!no);
  const lesson = { course: courseKey(no, name), no, name, type, who: cleanText(who, 120), link: safeLink(text) || safeLink(link), wd: allDay ? null : weekdayOf(date), start, end, allDay, room };
  return { ...lesson, key: slotKey(lesson), date };
}

/* ---- Lessons → slots ---- */
export const inOrder = (a, b) => (a.wd ?? -1) - (b.wd ?? -1) || a.start - b.start || a.end - b.end || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || (a.type < b.type ? -1 : a.type > b.type ? 1 : 0) || (a.room < b.room ? -1 : 1);
export function toSlots(events) {
  const all = new Map();
  for (const event of events) {
    const { date, ...lesson } = readLesson(event), slot = all.get(lesson.key) ?? { ...lesson, dates: [] };
    all.set(lesson.key, slot);
    slot.who ||= lesson.who; slot.link ||= lesson.link;
    if (!slot.dates.includes(date)) slot.dates.push(date);
  }
  for (const slot of all.values()) slot.dates.sort();
  return [...all.values()].sort(inOrder);
}

/* ---- "Which exercise times do you go to?" ---- */
export const timeKey = (s) => [s.course, s.type, s.wd, s.start, s.end].join("|");
const meet = (a, b) => a.dates.some((date) => b.dates.includes(date));
// Courses whose exercises or practicals are at more than one time: [{ course, name, type, times: [{ keys, wd, start, end, rooms }] }]. The same time
// twice with other days is one time (it changes its room), on the same days it is two groups
export function choices(slots) {
  const asked = new Map();
  for (const slot of slots) {
    if (!["U", "P"].includes(slot.type) || slot.allDay) continue;
    const id = `${slot.course}|${slot.type}`, ask = asked.get(id) ?? { id, course: slot.course, name: slot.name, type: slot.type, times: [] };
    asked.set(id, ask);
    const same = ask.times.find((t) => timeKey(t.slots[0]) === timeKey(slot) && !t.slots.some((s) => meet(s, slot)));
    if (same) same.slots.push(slot); else ask.times.push({ slots: [slot] });
  }
  return [...asked.values()].filter((ask) => ask.times.length > 1).map((ask) => ({
    ...ask, times: ask.times.map(({ slots: L }) => ({ keys: L.map((s) => s.key), wd: L[0].wd, start: L[0].start, end: L[0].end, rooms: [...new Set(L.map((s) => s.room))], dates: L.flatMap((s) => s.dates).sort() })),
  }));
}

/* ---- An older and a newer file ---- */
const common = (a, b) => a.dates.filter((date) => b.dates.includes(date)).length;
// Pairs of slots of the same kind (by), the ones with the most days in common first
function pairUp(was, now, by) {
  const pairs = [];
  for (const a of was) for (const b of now) if (by(a) === by(b)) pairs.push([a, b, common(a, b)]);
  const taken = new Set();
  return pairs.sort((x, y) => y[2] - x[2]).filter(([a, b]) => !taken.has(a) && !taken.has(b) && taken.add(a) && taken.add(b)).map(([a, b]) => [a, b]);
}
const only = (list, by) => { const n = new Map(); for (const x of list) n.set(by(x), (n.get(by(x)) ?? 0) + 1); return (x) => n.get(by(x)) === 1; };
const short = ({ name, type, wd, start, end, allDay, room, dates }) => ({ name, type, wd, start, end, allDay, room, first: dates[0], n: dates.length });

// → { pairs: Map(old key → new key), like: Map(new key → old key of the same time, for a part of it that got another room), changes }
//   a change: { kind: "new" | "gone" | "room" | "moved" | "dates", was, now, plus, minus }
export function compare(was, now) {
  let left = was, fresh = now; const pairs = new Map(), changes = [];
  const take = (found, kind) => {
    for (const [a, b] of found) {
      pairs.set(a.key, b.key);
      const same = common(a, b), plus = b.dates.length - same, minus = a.dates.length - same;
      if (kind) changes.push({ kind, was: short(a), now: short(b) });
      if (kind !== "moved" && (plus || minus)) changes.push({ kind: "dates", was: short(a), now: short(b), plus, minus }); // at another time every date is another one
    }
    left = left.filter((s) => !pairs.has(s.key)); const known = new Set(pairs.values()); fresh = fresh.filter((s) => !known.has(s.key));
  };
  take(pairUp(left, fresh, (s) => s.key));
  take(pairUp(left, fresh, timeKey), "room");
  // another time: only when there is one of its kind on both sides, else it would be a guess
  const kind = (s) => `${s.course}|${s.type}`, oneWas = only(left, kind), oneNow = only(fresh, kind);
  take(pairUp(left.filter(oneWas), fresh.filter(oneNow), kind), "moved");
  const like = new Map();
  for (const s of fresh) {
    const twin = was.find((a) => pairs.has(a.key) && timeKey(a) === timeKey(s) && !now.some((b) => b.key === pairs.get(a.key) && meet(b, s)));
    if (twin) like.set(s.key, twin.key);
    changes.push({ kind: "new", now: short(s) });
  }
  for (const s of left) changes.push({ kind: "gone", was: short(s) });
  return { pairs, like, changes };
}

/* ---- A course made by hand: its days, every week or every few weeks ---- */
export function weeklyDates({ wd, from, to, every = 1 }) {
  const dates = []; if (dayOf(from) == null || dayOf(to) == null) return dates;
  for (let date = plusDays(from, (wd - weekdayOf(from) + 7) % 7); date <= to && dates.length < 200; date = plusDays(date, 7 * every)) dates.push(date);
  return dates;
}
