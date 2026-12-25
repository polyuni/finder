// The page of the timetable (#timetable, opened in Settings). app.js loads this only then. The parts: ics.js and rules.js read a file, slots.js
// makes weekly slots out of it, data.js keeps them in this browser and is what other pages use, week.js works out what stands where, view.js is
// what is seen, popup.js the popups, texts.js every text. Nothing here is sent anywhere, and no error may name something of the file.
import { sentences } from "../i18n.js";
import { nowDate } from "../../clock.js";
import { keepFocus } from "../../focus.js";
import * as data from "./data.js";
import * as popup from "./popup.js";
import { mondayOf, plusDays, weekdayOf } from "./days.js";
import { asksHtml, coursesHtml, lineTop, newsHtml, optionsHtml, sayHtml, startHtml, weekHtml, weekName } from "./view.js";
import { count, dayLong, plain, TEXT, WHY } from "./texts.js";
import { daysOf, hoursOf, weekToOpen } from "./week.js";

let ui = null;
const root = () => document.getElementById("tt"), $ = (q) => root()?.querySelector(q);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/* ---- What is shown: the week and the day that somebody turned to, else the ones that open by themselves ---- */
const page = { monday: "", day: "", asList: false, isAsking: false, isReading: false, said: null, turns: {}, allCourses: false };
const has = (date) => data.lessonsOn(date).length > 0;
const NARROW = 92; // px: lessons side by side aren't narrower than this
function see() {
  const at = nowDate(), today = iso(at), minute = at.getHours() * 60 + at.getMinutes(), isPhone = ui.isPhone();
  const monday = page.monday || weekToOpen(today, data.firstDay(), has), days = daysOf(monday, has);
  const day = days.includes(page.day) ? page.day : days.includes(today) ? today : days.find(has) ?? days[0];
  const width = Math.min(1280, document.documentElement.clientWidth - (isPhone ? 36 : 48)) - (isPhone ? 46 : 58), dayWidth = width / (isPhone ? 1 : days.length);
  return { ...page, today, minute, isPhone, monday, days, day, isThisWeek: monday === mondayOf(today), dayWidth, most: Math.max(1, Math.floor(dayWidth / NARROW)) };
}

/* ---- Drawing ---- */
let shownAt = ""; // the day, the week and how many lessons were over when it was drawn
function inside() {
  const said = page.said ? sayHtml(page.said) : "", reading = page.isReading ? `<p class="ttmute" role="status">${TEXT.reading}</p>` : "", asks = data.asks().filter((a) => !a.isHidden);
  if (!data.hasTimetable()) return said + reading + startHtml();
  if (page.isAsking && asks.length) return said + asksHtml(asks);
  const now = see(); shownAt = stamp(now);
  return `${said}${reading}${newsHtml(data.news())}<section class="ttweek" aria-labelledby="ttweek">${weekHtml(now, ui)}</section>${coursesHtml(now)}${optionsHtml(asks.length > 0)}`;
}
export const html = () => `<div class="wrap view tt" id="tt">${inside()}</div>`;
function draw(focus) {
  const box = root(); if (!box) return;
  keepFocus(box, () => { box.innerHTML = inside(); });
  if (focus) $(focus)?.focus({ preventScroll: true });
}
const say = (text) => ui.say(text); // read out, not shown

/* ---- The clock: only the line moves; the page is drawn again when a lesson is over, or a new day ---- */
const stamp = (now) => `${now.today}|${now.monday}|${data.lessonsOn(now.today).filter((x) => x.end <= now.minute).length}`;
function tick() {
  if (!root() || document.hidden || !data.hasTimetable() || page.isAsking) return;
  const now = see(), line = document.getElementById("ttnowline"), hours = hoursOf(data.slotsKept()), isIn = now.minute >= hours.from * 60 && now.minute < hours.to * 60;
  const isTodayShown = !now.asList && (now.isPhone ? now.day === now.today : now.days.includes(now.today));
  if (shownAt !== stamp(now) || (isTodayShown && isIn && !line)) { if (!popup.isOpen()) draw(); return; }
  if (line) { if (isIn) line.style.top = lineTop(now.minute, hours.from); else line.remove(); }
}

/* ---- Turning the pages ---- */
function turnTo(monday, day = "") {
  Object.assign(page, { monday, day, turns: {} }); draw();
  const now = see(); say(now.isPhone && !page.asList ? dayLong(now.day) : weekName(now.days));
}
// One day on or back on a phone, over the weekend into the next week
function turnDay(step) {
  const { days, day, monday } = see(), at = days.indexOf(day) + step;
  if (days[at]) return turnTo(monday, days[at]);
  const other = plusDays(monday, 7 * step), there = daysOf(other, has);
  turnTo(other, step > 0 ? there[0] : there.at(-1));
}

/* ---- Swiping on a phone: the day follows the finger, and the next one comes from that side ---- */
const FAR = 56; // px
let swipe = null;
function touchStart(e) {
  const box = e.target.closest?.("#ttswipe"), [at] = e.touches; swipe = null;
  if (box && ui.isPhone() && e.touches.length === 1) swipe = { box, x: at.clientX, y: at.clientY, dx: 0, isOn: false };
}
function touchMove(e) {
  if (!swipe) return;
  const dx = e.touches[0].clientX - swipe.x, dy = e.touches[0].clientY - swipe.y;
  if (!swipe.isOn && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { swipe = null; return; } // it is scrolling
  if (!swipe.isOn && Math.abs(dx) < 10) return;
  swipe.isOn = true; swipe.dx = dx;
  if (!ui.isStill()) swipe.box.style.transform = `translateX(${Math.round(dx)}px)`;
}
function touchEnd(e) {
  const was = swipe; swipe = null; if (!was?.isOn) return;
  was.box.style.transform = "";
  if (e.type === "touchcancel" || Math.abs(was.dx) < FAR) return;
  turnDay(was.dx < 0 ? 1 : -1);
  if (!ui.isStill()) $("#ttswipe")?.animate([{ transform: `translateX(${was.dx < 0 ? 40 : -40}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" });
}

/* ---- A file ---- */
async function take(file) {
  if (!file || page.isReading) return;
  Object.assign(page, { isReading: true, said: null }); draw();
  await new Promise((ok) => setTimeout(ok, 30)); // so that "Reading" is seen before a long file is read
  let result = { why: "read" };
  try { result = file.size > data.BYTES_MOST ? { why: "big" } : data.takeFile(await file.arrayBuffer(), iso(nowDate())); } catch { /* it couldn't be opened, or something in it was a surprise: nothing was kept */ }
  page.isReading = false;
  if (result.why) return refuse(result.why);
  const notes = ["skipped", "rules", "zones"].filter((name) => result[name]).map((name) => count(name, result[name])), asks = data.asks().filter((a) => !a.isHidden && (!a.isAsked || a.isNew));
  const texts = [plain(TEXT.read, { lessons: count("lessons", result.lessons) }), ...(result.isFirst || result.changes.length ? [] : [TEXT.newsNone]), ...notes];
  Object.assign(page, { said: { texts }, monday: "", day: "", turns: {}, isAsking: asks.length > 0 && (result.isFirst || asks.some((a) => a.isNew)) });
  draw(page.isAsking ? "#ttasks" : data.news() ? "#ttnews" : "#ttweek"); say(sentences(...texts)); toTop();
}
function refuse(why) {
  page.said = { bad: true, texts: [WHY[why] ?? WHY.read, ...(data.hasTimetable() ? [TEXT.kept] : [])] };
  draw(); toTop();
}
const toTop = () => { const top = root()?.getBoundingClientRect().top ?? 0; if (top < 0) scrollBy({ top: top - 90, behavior: "instant" }); };

/* ---- Dropping a file anywhere on the page ---- */
const isFile = (e) => !!root() && [...(e.dataTransfer?.types ?? [])].includes("Files");
function drag(e) {
  if (!isFile(e)) return;
  e.preventDefault(); root().classList.toggle("drop", e.type === "dragover");
  if (e.type === "drop") take(e.dataTransfer.files[0]);
}

/* ---- What was tapped ---- */
function changedBox({ target: box }) {
  if (!root()?.contains(box)) return;
  if (box.type === "file") { const [file] = box.files; box.value = ""; take(file); return; }
  const { ask, at } = box.dataset; if (!ask) return;
  const isKept = at === "none" ? (box.checked ? data.chooseNone(ask) : data.chooseAgain(ask)) : data.chooseTime(ask, +at, box.checked);
  if (!isKept) { box.checked = !box.checked; ui.toast(TEXT.full); }
}
const orFull = (isKept, text) => ui.toast(isKept ? text : TEXT.full);
export const actions = {
  ttprev() { turnTo(plusDays(see().monday, -7)); }, ttnext() { turnTo(plusDays(see().monday, 7)); },
  ttnow() { turnTo(mondayOf(see().today), see().today); },
  ttgo(b) { turnTo(mondayOf(b.dataset.v), b.dataset.v); $("#ttweek")?.focus({ preventScroll: true }); },
  ttday(b) { turnTo(see().monday, b.dataset.v); },
  ttlook(b) { page.asList = b.dataset.v === "list"; draw(); },
  ttturn(b) { page.turns[b.dataset.v] = +b.dataset.to; draw(); },
  ttslot(b) { popup.openLesson(b.dataset.key, b.dataset.date ?? ""); },
  ttagain(b) {
    const { key, date } = b.dataset, text = popup.goingText(data.isSkipped(key, ""), date), isKept = data.goAgain(key, date);
    orFull(isKept, text); if (isKept) $(`[data-k="${CSS.escape(`${key}|${date}`)}"]`)?.focus({ preventScroll: true });
  },
  ttcourse(b) { popup.openCourse(b.dataset.v); },
  ttshow(b) { const isKept = data.setCourse(b.dataset.v, { hide: false }); orFull(isKept, TEXT.shownNow); },
  ttall() { page.allCourses = !page.allCourses; draw(); },
  ttadd() { const now = see(); popup.openAdd({ today: now.today, wd: Math.min(4, weekdayOf(now.isPhone ? now.day : now.today)) }); },
  ttask() { page.isAsking = true; page.said = null; draw("#ttasks"); toTop(); },
  ttdone() { data.settleTimes(); page.isAsking = false; page.said = null; draw(data.news() ? "#ttnews" : "#ttweek"); toTop(); },
  ttsaid() { page.said = null; draw(); }, ttnewsok() { data.newsRead(); $("#ttweek")?.focus({ preventScroll: true }); },
  ttback() { page.said = null; orFull(data.takeBack(), TEXT.tookBack); },
  ttdelete() { popup.openDelete(); },
  ...popup.actions,
};

// Its look, with the same ?v= as this file (the deploy step stamps it)
const css = () => new Promise((ok, no) => {
  const href = new URL(`../../timetable.css${new URL(import.meta.url).search}`, import.meta.url).href;
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: ok, onerror: () => no(new Error("timetable.css")) }));
});
// app: toast(text), say(text): read out, isPhone(), isStill(): nothing moves, roomAt(text): the addresses of a room, its building and the map
// ({ href, building, map }, "" where the site doesn't know it), roomNames(): the rooms it knows
export async function start(app) {
  ui = app; popup.start(app); await css();
  data.watch(() => draw());
  document.addEventListener("change", changedBox);
  for (const name of ["dragover", "dragleave", "drop"]) document.addEventListener(name, drag);
  document.addEventListener("touchstart", touchStart, { passive: true }); document.addEventListener("touchmove", touchMove, { passive: true });
  for (const name of ["touchend", "touchcancel"]) document.addEventListener(name, touchEnd);
  let width = innerWidth; addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; draw(); } });
  setInterval(tick, 15e3); document.addEventListener("visibilitychange", tick);
  return { html, actions, tick };
}
