// Every text of the timetable, whole sentences with places for values in {}. fill() puts them in and escapes them: they may come from
// somebody's file. Days, dates and times are written here too.
import { esc } from "../../logic.js";
import { dayOf } from "./days.js";

const LANG = "en-GB";
export const TEXT = {
  loading: "Loading…",
  failed: "The timetable couldn’t be loaded. Check your connection.",
  again: "Try again",
  only: "Your timetable stays in this browser. It is never sent anywhere, also not with your sync code.",

  // nothing there yet
  startTitle: "Bring your timetable",
  startText: "Save your timetable as a calendar file (.ics), for example in myStudies, and open it here. Files of other calendars work too.",
  choose: "Choose a file",
  drop: "or drop it here",
  dropNow: "Drop the file to open it",
  byHand: "Add a course by hand",
  reading: "Reading the file…",

  // the week
  week: "{from} to {to}",
  before: "Previous week", after: "Next week", now: "This week",
  dayBefore: "Previous day", dayAfter: "Next day",
  asWeek: "Week", asDay: "Day", asList: "List", look: "Show as", days: "Day",
  starts: "Your first lesson is on {day}.", ended: "Your last lesson was on {day}.",
  freeWeek: "No lessons this week", freeDay: "No lessons on this day",
  next: "Next lessons: {day}", last: "Last lessons: {day}",
  noRoom: "No room yet", noName: "Without a title", allDay: "All day",
  left: "Others at the same time, back", right: "Others at the same time, next", more: "{n} more at the same time",
  today: "Today", nowAt: "Now, {time}",

  // which times
  askTitle: "Which exercise times do you go to?",
  askText: "The file has every possible time of a course. Choose yours, then only these are shown. You can change it later.",
  askAll: "Nothing chosen: all times are shown.",
  askNone: "I don’t go to any",
  askNew: "New times",
  room: "Room {room}", rooms: "Rooms {rooms}", done: "Done",

  // courses and what can be done
  courses: "Courses", hidden: "Hidden", show: "Show", change: "Change", all: "Show all {n} courses", few: "Show less",
  only1: "Only on {from}", part: "{from} to {to}", none: "No lessons left between these dates",
  times: "Exercise times", timesText: "Choose the ones you go to",
  add: "Add a course", addText: "By hand, every week or every two weeks",
  newer: "Open a newer file", newerText: "Your choices stay. This one is from {day}.", newerFirst: "The courses made by hand stay.",
  remove: "Delete my timetable", removeText: "The file, your choices and your own courses",
  options: "Your timetable",

  // popups
  close: "Close", save: "Save", cancel: "Cancel", hide: "Hide", saved: "Saved", removed: "Deleted", hiddenNow: "Hidden. You find it below, under Courses", shownNow: "Shown again",
  full: "This couldn’t be saved. The storage of this browser is full or switched off.",
  what: "Change", slotOnly: "This time", whole: "The whole course",
  roomField: "Room", roomWhy: "For example HG E 3", roomFile: "The file says {room}. Empty: use that again.", roomOwn: "Only you see it. It stays when you open a newer file.",
  from: "From", to: "Until", fromWhy: "Lessons before and after these days aren’t shown. The file has {from} to {to}.",
  color: "Color", lecturer: "Lecturer", number: "Number", dates: "Dates", page: "Course page", openRoom: "Show the room", openBuilding: "Show the building", openMap: "Show on the map",
  addTitle: "Add a course", editTitle: "Change your course", name: "Course", kind: "Type", day: "Day", start: "Start", end: "End", every: "Repeats", every1: "Every week", every2: "Every 2 weeks",
  deleteOne: "Delete", optional: "optional",
  deleteTitle: "Delete your timetable?", deleteText: "The file, your choices and the courses you added are deleted from this browser. This can’t be undone.", deleteYes: "Delete it",

  // a newer file
  newsTitle: "What is new in this file", newsNone: "Nothing has changed since the last file.", newsKept: "Your choices are still there.", newsMore: "And {n} more changes.", newsOk: "OK", takeBack: "Take it back", tookBack: "The older file is back",
  read: "Read. {lessons}", kept: "Nothing was changed.",
};
// One or several
export const COUNT = {
  lessons: ["{n} lesson", "{n} lessons"],
  skipped: ["{n} entry has no date that can be read and was left out.", "{n} entries have no date that can be read and were left out."],
  rules: ["{n} entry repeats in a way that can’t be read. Only its first day is there.", "{n} entries repeat in a way that can’t be read. Only their first day is there."],
  zones: ["{n} entry is in a time zone nobody here knows. Check its time.", "{n} entries are in a time zone nobody here knows. Check their times."],
  plus: ["{n} more lesson", "{n} more lessons"], minus: ["{n} lesson less", "{n} lessons less"],
};
// Why a file wasn't taken: what is wrong and what to do
export const WHY = {
  empty: "This file is empty. Save it again and open the new one.",
  nocalendar: "This isn’t a calendar file. Look for one that ends in .ics.",
  cut: "This file isn’t complete, its end is missing. Download it again.",
  noevents: "There are no lessons in this file.",
  unreadable: "The dates in this file can’t be read.",
  old: "All lessons in this file are more than a year away. Is it the right file?",
  many: "There is too much in this file. Export only this semester.",
  big: "This file is too big, over 5 MB. Export only this semester.",
  full: "There is no room for it in this browser. Its storage is full or switched off.",
  read: "This file couldn’t be opened. Try it again.",
};
export const WRONG = {
  name: "Please give it a name.", day: "Please choose a day.", time: "Please give a time, such as 09:15.", end: "The end must be after the start.", date: "Please give a date.", never: "There is no such day between these dates.",
  order: "The last day must be after the first one.",
};
export const TYPE = { V: "Lecture", U: "Exercise", P: "Practical", G: "Lecture with exercise", S: "Seminar", K: "Colloquium", A: "Independent work", R: "Revision", D: "Thesis", E: "Excursion", "": "Other" };
export const COLOR = ["Green", "Blue", "Violet", "Pink", "Red", "Orange", "Yellow", "Turquoise"]; // --tt1 to --tt8
// {name}: the course, {was} and {now}: a time or a room
export const NEWS = {
  new: "New: {name}, {now}", gone: "Gone: {name}, {was}", moved: "Other time: {name}, {now} instead of {was}", room: "Other room: {name}, {time}, now {now}", roomGone: "No room any more: {name}, {time}",
  dates: "Other dates: {name}, {time}: {how}", both: "{plus} and {minus}",
};

/* ---- Values into a text. What fill() returns is HTML: every value is escaped, or HTML already (raw) ---- */
export const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, name) => esc(values[name] ?? ""));
export const plain = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? "")); // for textContent
export const count = (name, n) => plain(COUNT[name][n === 1 ? 0 : 1], { n: n.toLocaleString("en-US") });

/* ---- Days and times ---- */
const words = new Map();
const say = (date, how) => { const id = JSON.stringify(how); if (!words.has(id)) words.set(id, new Intl.DateTimeFormat(LANG, { ...how, timeZone: "UTC" })); return words.get(id).format(dayOf(date) * 864e5); };
export const dayLong = (date) => say(date, { weekday: "long", day: "numeric", month: "long" }); // Monday, 22 February
export const dayShort = (date) => say(date, { day: "numeric", month: "short" }); // 22 Feb
export const dayFull = (date) => say(date, { day: "numeric", month: "long", year: "numeric" });
export const dayNumber = (date) => +date.slice(8);
export const monthLong = (date) => say(date, { day: "numeric", month: "long" });
const inWeek = (wd) => `2027-03-0${wd + 1}`; // any week that starts with a Monday
export const weekdayLong = (wd) => say(inWeek(wd), { weekday: "long" });
export const weekdayShort = (wd) => say(inWeek(wd), { weekday: "short" });
export const clock = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const timeOf = ({ start, end, allDay }) => (allDay ? TEXT.allDay : end > start ? `${clock(start)}–${clock(end)}` : clock(start));
// "Mon 09:15–11:00"
export const slotTime = (s) => (s.allDay ? TEXT.allDay : `${weekdayShort(s.wd)} ${timeOf(s)}`);
export const nameOf = ({ name }) => name || TEXT.noName;
export const typeOf = ({ type }) => (type ? TYPE[type] ?? "" : "");
