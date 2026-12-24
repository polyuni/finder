// The arithmetic of the week view: which days and hours are there, and where lessons at the same time stand next to each other. No page.
import { mondayOf, plusDays, weekdayOf } from "./days.js";

// Monday to Friday, Saturday and Sunday only when there is a lesson: has(date)
export function daysOf(monday, has) {
  const all = [0, 1, 2, 3, 4, 5, 6].map((i) => plusDays(monday, i)), last = has(all[6]) ? 7 : has(all[5]) ? 6 : 5;
  return all.slice(0, last);
}
// The week that opens by itself: this one, on a weekend without lessons the next one, before the first lesson its week
export function weekToOpen(today, first, has) {
  if (first && today < first) return mondayOf(first);
  const monday = mondayOf(today), wd = weekdayOf(today);
  return wd > 4 && !has(today) && !(wd === 5 && has(plusDays(today, 1))) ? plusDays(monday, 7) : monday;
}
// From 8 to 18, more only when lessons need it. The same in every week, so that nothing jumps
export function hoursOf(slots) {
  const timed = slots.filter((s) => !s.allDay);
  return { from: Math.min(8, ...timed.map((s) => Math.floor(s.start / 60))), to: Math.min(24, Math.max(18, ...timed.map((s) => Math.ceil(Math.max(s.end, s.start + 30) / 60)))) };
}

// The lessons of a day → groups of those that overlap: [{ start, end, cols, items: [{ lesson, col, span }] }]. Each one has a column, and takes
// the free ones to its right too
const SHORTEST = 30; // minutes: a shorter lesson is drawn as long as this
const endOf = (lesson) => Math.max(lesson.end, lesson.start + SHORTEST);
export function sideBySide(lessons) {
  const groups = [];
  for (const lesson of lessons.filter((x) => !x.allDay).sort((a, b) => a.start - b.start || endOf(b) - endOf(a))) {
    let group = groups.at(-1);
    if (!group || lesson.start >= group.end) groups.push(group = { start: lesson.start, end: 0, ends: [], items: [] });
    const free = group.ends.findIndex((end) => end <= lesson.start), col = free < 0 ? group.ends.length : free;
    group.ends[col] = group.end = endOf(lesson); group.end = Math.max(...group.ends);
    group.items.push({ lesson, col, span: 1 });
  }
  return groups.map(({ start, end, ends, items }) => {
    for (const x of items) {
      const isFree = (col) => !items.some((y) => y.col === col && y.lesson.start < endOf(x.lesson) && x.lesson.start < endOf(y.lesson));
      while (x.col + x.span < ends.length && isFree(x.col + x.span)) x.span++;
    }
    return { start, end, cols: ends.length, items };
  });
}
// Only some columns have room (most): those from "first" on. → { items: [{ lesson, left, width }], more } with parts of 1
export function inView({ cols, items }, most, first) {
  if (cols <= most) return { items: items.map(({ lesson, col, span }) => ({ lesson, left: col / cols, width: span / cols })), first: 0, more: 0 };
  const from = Math.max(0, Math.min(first, cols - most));
  const seen = items.filter((x) => x.col + x.span > from && x.col < from + most).map(({ lesson, col, span }) => { const a = Math.max(col, from), b = Math.min(col + span, from + most); return { lesson, left: (a - from) / most, width: (b - a) / most }; });
  return { items: seen, first: from, more: cols - most };
}
