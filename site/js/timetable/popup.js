// The popups of the timetable: a lesson (its room, its course, what can be changed), a course, a course made by hand, and the question before
// everything is deleted. All in one <dialog> that looks like the site's other popups. Values from the file go through esc() or fill().
import { joined } from "../i18n.js";
import { esc, ic } from "../../logic.js";
import { keepAbove } from "../../focus.js";
import * as data from "./data.js";
import { COLOR, clock, dayFull, dayLong, dayShort, fill, nameOf, slotTime, spanOf, TEXT, TYPE, typeOf, weekdayLong, WRONG } from "./texts.js";

let ui = null, popup = null, opener = ""; // opener: the data-k of what opened it, so that the keyboard goes back there
let now = {}; // what is open: { kind: "slot" | "course" | "own" | "delete", key, course, date, id, isLesson: opened for one lesson or slot }
const $ = (q) => popup.querySelector(q);

/* ---- Parts ---- */
const closeButton = `<button class="schx" type="button" data-act="ttclose" aria-label="${TEXT.close}">${ic("x")}</button>`;
const saveButton = `<button class="scok" type="submit">${TEXT.save}</button>`;
const shell = ({ title, sub = "", body, foot, color = 0 }) => `<form class="scin fb ttpop${color ? ` ttc${color}` : ""}" novalidate>${closeButton}
  <div class="sch">${color ? '<i class="ttdot" aria-hidden="true"></i>' : ""}<div class="st"><h2 id="ttPopTitle" tabindex="-1">${title}</h2>${sub ? `<p class="scl">${sub}</p>` : ""}</div></div>
  <div class="fbin">${body}</div><p class="scn bad" id="ttPopSay" role="alert"></p><div class="scft">${foot}</div></form>`;

const field = (name, label, box, why = "") => `<div class="fbf ttf" data-f="${name}"><label for="tt-${name}">${label}</label>${box}
  <p class="fbbad" id="tt-${name}-bad"></p>${why ? `<p class="fbwhy">${why}</p>` : ""}</div>`;
const input = (name, type, value, more = "") => `<input id="tt-${name}" name="${name}" type="${type}" value="${esc(value)}" aria-describedby="tt-${name}-bad" autocomplete="off" ${more}>`;
const option = ([value, text], chosen) => `<option value="${esc(value)}"${String(value) === String(chosen) ? " selected" : ""}>${esc(text)}</option>`;
const select = (name, options, chosen) => `<span class="ttsel"><select id="tt-${name}" name="${name}">${options.map((o) => option(o, chosen)).join("")}</select>${ic("down")}</span>`;
const colorHtml = (name, n, chosen) => `<label class="ttc${n}" title="${name}"><input type="radio" class="vh" name="color" value="${n}" aria-label="${name}"${n === chosen ? " checked" : ""}><i>${ic("check")}</i></label>`;
const colors = (chosen) => `<fieldset class="ttcolors"><legend>${TEXT.color}</legend><div>${COLOR.map((name, i) => colorHtml(name, i + 1, chosen)).join("")}</div></fieldset>`;
function roomField(value, why) {
  const known = `<datalist id="ttRooms">${ui.roomNames().map((name) => `<option value="${esc(name)}">`).join("")}</datalist>`;
  return field("room", TEXT.roomField, input("room", "text", value, `list="ttRooms" maxlength="60" placeholder="${TEXT.roomWhy}"`) + known, why);
}
const pair = (...fields) => `<div class="ttpair">${fields.join("")}</div>`;
const spanFields = (from, to, more = "") => pair(field("from", TEXT.from, input("from", "date", from, more)), field("to", TEXT.to, input("to", "date", to, more)));

/* ---- What is known of a lesson ---- */
function linksHtml(room) {
  const { href, building, map } = ui.roomAt(room), all = [[href, TEXT.openRoom, "board"], [href ? "" : building, TEXT.openBuilding, "house"], [map, TEXT.openMap, "map"]].filter(([to]) => to);
  return all.length ? `<div class="ttlinks">${all.map(([to, text, icon]) => `<a class="btn sm" href="${to}">${ic(icon)}${text}</a>`).join("")}</div>` : "";
}
const fact = (name, value) => (value ? `<div><dt>${name}</dt><dd>${value}</dd></div>` : "");
const hostOf = (link) => { try { return new URL(link).hostname; } catch { return ""; } };
const pageLink = (link) => (/^https?:\/\//.test(link) ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(hostOf(link))}</a>` : "");
const factsHtml = (slot, date) => `<dl class="ttfacts">${fact(TEXT.day, date ? dayLong(date) : "")}${fact(TEXT.roomField, esc(slot.room || TEXT.noRoom))}${fact(TEXT.lecturer, esc(slot.who))}
  ${fact(TEXT.number, esc(slot.no))}${fact(TEXT.dates, spanOf(slot.dates))}${fact(TEXT.page, pageLink(slot.link))}</dl>${slot.room ? linksHtml(slot.room) : ""}`;

/* ---- "Not going": on this date or every week. It works at once, without "Save": only this part is drawn again, the rest of the form stays ---- */
const goButton = (act, on, text, tone = "ghost", small = "") => `<button type="button" class="btn ${tone}" data-act="${act}" data-v="${on}"><span>${text}${small ? `<small>${small}</small>` : ""}</span></button>`;
// What it says and which buttons there are. on: the date of the lesson, "" when it was opened from the list of courses
function skipState(slot, on) {
  const isOnce = slot.allDates.length < 2, day = on ? dayLong(on) : "", every = slot.allDay ? TEXT.everyTime : TEXT.every1;
  if (!data.isSkipped(slot.key, on)) {
    if (slot.isSkipped) return { isOff: true, text: fill(TEXT.notBut, { day }), buttons: goButton("ttskip", "day", fill(TEXT.notOn, { day })) + goButton("ttgoing", "always", TEXT.goAlways) };
    return { text: TEXT.skipWhy, buttons: (on ? goButton("ttskip", "day", fill(TEXT.only1, { from: day })) : "") + (isOnce && on ? "" : goButton("ttskip", "every", every)) };
  }
  if (!slot.isSkipped) return { isOff: true, text: fill(TEXT.notOn, { day }), buttons: goButton("ttgoing", "", TEXT.going, "main") };
  return { isOff: true, text: slot.allDay ? TEXT.notEach : TEXT.notEvery, buttons: goButton("ttgoing", "", TEXT.going, "main", every) + (on && !isOnce ? goButton("ttgoing", "day", fill(TEXT.goingOn, { day })) : "") };
}
// Without a date there is still one when the slot has only this one
const skipDate = (slot) => now.date || (slot.allDates.length === 1 ? slot.allDates[0] : "");
function skipHtml(slot) {
  if (!now.isLesson || slot.isHidden) return "";
  const { isOff, text, buttons } = skipState(slot, skipDate(slot));
  return `<section class="ttgo${isOff ? " set" : ""}" id="ttGo" aria-labelledby="ttGoT"><h3 id="ttGoT">${TEXT.skip}</h3><p id="ttGoSay" role="status">${text}</p><div>${buttons}</div></section>`;
}
// said: what was just done, when the state itself doesn't say it
function drawSkip(said = "") {
  const box = popup?.open && $("#ttGo"), slot = box && data.slotOf(now.key); if (!slot) return;
  const { isOff, text, buttons } = skipState(slot, skipDate(slot)), hadFocus = box.contains(document.activeElement);
  box.classList.toggle("set", !!isOff); $("#ttGoSay").innerHTML = isOff ? text : said || text; box.lastElementChild.innerHTML = buttons;
  if (hadFocus) box.querySelector("button").focus({ preventScroll: true });
}
// run(key, date): what a button does
function changeSkip(run, said = "") {
  const slot = data.slotOf(now.key); if (!slot) return popup.close(); // deleted in another tab meanwhile
  const isKept = run(now.key, skipDate(slot)); $("#ttPopSay").textContent = isKept ? "" : TEXT.full;
  if (isKept) drawSkip(said);
}
// What is said after "I'm going"
export const goingText = (wasEvery, date) => (wasEvery || !date ? TEXT.nowAll : fill(TEXT.nowOn, { day: dayLong(date) }));

/* ---- A lesson out of the file: "This time" or "The whole course" ---- */
const scopeButton = (name, text, isOn) => `<button class="chip" type="button" data-act="ttscope" data-v="${name}" aria-pressed="${isOn}">${text}</button>`;
const scopeHtml = (whole) => `<h3 class="tth3">${TEXT.what}</h3><div class="chips" role="group" aria-label="${TEXT.what}">${scopeButton("slot", TEXT.slotOnly, !whole)}${scopeButton("course", TEXT.whole, whole)}</div>`;
// The days that the file has for it; what was chosen can only leave some of them out
const daysOfFile = (slot, whole) => (whole ? data.slotsAll().filter((s) => s.course === slot.course && !s.isOwn).flatMap((s) => s.allDates).sort() : slot.allDates);
function datesHtml(slot, whole) {
  const all = daysOfFile(slot, whole), first = all[0], last = all.at(-1); if (first === last) return "";
  const course = data.courseOf(slot.course), pick = whole ? course : { ...course, ...data.pickOf(slot.key) };
  return `${spanFields(pick.from ?? first, pick.to ?? last, `min="${first}" max="${last}"`)}<p class="fbwhy">${fill(TEXT.fromWhy, { from: dayShort(first), to: dayFull(last) })}</p>`;
}
function lessonHtml(slot, { whole, date }) {
  const color = whole ? data.courses().find((c) => c.course === slot.course).color : slot.color, isOther = slot.fileRoom && slot.fileRoom !== slot.room;
  const room = whole ? "" : roomField(slot.room, isOther ? fill(TEXT.roomFile, { room: slot.fileRoom }) : TEXT.roomOwn);
  const hide = slot.isHidden ? `<button type="button" class="scrm ttok" data-act="ttunhide">${TEXT.show}</button>` : `<button type="button" class="scrm" data-act="tthide">${TEXT.hide}</button>`;
  return shell({
    title: esc(nameOf(slot)), sub: joined(typeOf(slot), slotTime(slot)), color, foot: hide + saveButton,
    body: skipHtml(slot) + factsHtml(slot, date) + scopeHtml(whole) + room + datesHtml(slot, whole) + colors(color),
  });
}

/* ---- A course made by hand ---- */
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
function ownHtml(own, isNew) {
  const kinds = data.TYPES.map((type) => [type, TYPE[type]]), days = WEEKDAYS.map((wd) => [wd, weekdayLong(wd)]);
  const body = [
    isNew ? "" : skipHtml(data.slotOf(now.key)) + factsHtml(data.slotOf(now.key), now.date), field("name", TEXT.name, input("name", "text", own.name, 'maxlength="200"')),
    pair(field("type", TEXT.kind, select("type", kinds, own.type)), field("wd", TEXT.day, select("wd", days, own.wd))),
    pair(field("start", TEXT.start, input("start", "time", clock(own.start))), field("end", TEXT.end, input("end", "time", clock(own.end)))),
    roomField(own.room, ""), field("who", `${TEXT.lecturer} <small>${TEXT.optional}</small>`, input("who", "text", own.who, 'maxlength="120"')),
    field("every", TEXT.every, select("every", [[1, TEXT.every1], [2, TEXT.every2]], own.every)), spanFields(own.from, own.to), colors(own.color),
  ].join("");
  const gone = isNew ? "" : `<button type="button" class="scrm" data-act="ttgone">${ic("trash")}${TEXT.deleteOne}</button>`;
  return shell({ title: isNew ? TEXT.addTitle : esc(own.name), sub: isNew ? "" : TEXT.editTitle, body, foot: gone + saveButton, color: own.color });
}
const deleteHtml = () => shell({
  title: TEXT.deleteTitle, body: `<p class="ttp">${TEXT.deleteText}</p>`,
  foot: `<button type="button" class="btn sm" data-act="ttclose">${TEXT.cancel}</button><button type="button" class="scrm" data-act="ttdeleteyes">${ic("trash")}${TEXT.deleteYes}</button>`,
});

/* ---- Opening and closing ---- */
// The keyboard: to what opened it; in the day plan that may be gone, then to the day
function goBack() {
  if (!opener) return;
  const back = document.querySelector(`:is(#tt, #dp) [data-k="${CSS.escape(opener)}"]`) ?? document.getElementById("dpday"); back?.focus({ preventScroll: true });
}
function makePopup() {
  popup = Object.assign(document.createElement("dialog"), { className: "prefs scope", id: "ttPopup" }); popup.setAttribute("aria-labelledby", "ttPopTitle");
  let down = null; popup.addEventListener("pointerdown", (e) => { down = e.target; });
  popup.addEventListener("click", (e) => { if ((e.target === popup && down === popup) || e.target.closest("a[href^='#']")) popup.close(); });
  popup.addEventListener("submit", (e) => { e.preventDefault(); save(); });
  popup.addEventListener("input", (e) => { if (e.target.getAttribute("aria-invalid")) wrong(e.target.name, ""); });
  popup.addEventListener("close", () => { popup.innerHTML = ""; goBack(); });
  for (const name of ["resize", "scroll"]) globalThis.visualViewport?.addEventListener(name, (e) => keepAbove(popup, e));
  addEventListener("hashchange", () => popup.close()); // the browser's Back: another page is under it
  document.body.append(popup);
}
function show(html, isAgain) {
  if (!popup) makePopup();
  const top = isAgain ? $(".fbin")?.scrollTop : 0;
  popup.innerHTML = html;
  if (!popup.open) { opener = document.activeElement?.dataset?.k ?? ""; popup.showModal(); keepAbove(popup); }
  $(".fbin").scrollTop = top ?? 0;
  if (!isAgain) $("#ttPopTitle").focus({ preventScroll: true });
}
export const isOpen = () => !!popup?.open;
export function openLesson(key, date, whole = false) {
  const slot = data.slotOf(key); if (!slot) return;
  now = { kind: slot.isOwn ? "own" : whole ? "course" : "slot", key, course: slot.course, date, id: slot.id ?? "", isLesson: !whole };
  show(slot.isOwn ? ownHtml({ ...data.ownOf(key), color: slot.color }, false) : lessonHtml(slot, { whole, date }));
}
export const openCourse = (course) => { const slots = data.slotsAll().filter((s) => s.course === course), slot = slots.find((s) => !s.isOwn) ?? slots[0]; if (slot) openLesson(slot.key, "", true); };
export function openAdd({ today, wd }) {
  now = { kind: "own", key: "", id: "" };
  show(ownHtml({ name: "", type: "V", who: "", room: "", wd, start: 615, end: 720, every: 1, ...data.usualSpan(today), color: data.freeColor() }, true));
  if (!ui.isPhone()) $("#tt-name").focus(); // on a phone the keyboard would hide half of the form
}
export function openDelete() { now = { kind: "delete" }; show(deleteHtml()); }

/* ---- Saving ---- */
const minutes = (text) => { const m = /^(\d{1,2}):(\d\d)/.exec(text); return m ? +m[1] * 60 + +m[2] : NaN; };
function wrong(name, why) {
  const box = $(`#tt-${name}`), said = $(`#tt-${name}-bad`); if (!box) return;
  said.textContent = why ? WRONG[why] : ""; if (why) box.setAttribute("aria-invalid", "true"); else box.removeAttribute("aria-invalid");
}
function refuse(all) {
  for (const name of ["name", "wd", "start", "end", "from", "to"]) wrong(name, all[name] ?? "");
  const first = popup.querySelector("[aria-invalid=true]"); first?.focus(); first?.scrollIntoView({ block: "center" });
}
const values = () => Object.fromEntries(new FormData($("form")));
function done(isKept, text) {
  if (!isKept) { $("#ttPopSay").textContent = TEXT.full; return; }
  popup.close(); ui.toast(text);
}
function saveOwn() {
  const v = values(), own = { ...v, wd: +v.wd, start: minutes(v.start), end: minutes(v.end), every: +v.every, color: +v.color }, bad = data.mistakesOf(own);
  if (own.from && own.to && own.from > own.to) bad.to = "order";
  if (Object.keys(bad).length) return refuse(bad);
  done(!!data.saveOwn(own, now.id), TEXT.saved);
}
// Dates that are those of the file aren't a choice: a newer file may have others
function saveLesson() {
  if (!data.slotOf(now.key)) return popup.close(); // deleted in another tab meanwhile
  const v = values(), whole = now.kind === "course", first = $("#tt-from")?.min, last = $("#tt-to")?.max;
  if (v.from && v.to && v.from > v.to) return refuse({ to: "order" });
  const course = data.courseOf(now.course), color = +v.color, usual = whole ? course.tint : course.color || course.tint;
  const chosen = { ...(first && { from: v.from > first ? v.from : "", to: v.to < last ? v.to : "" }), color: color === usual ? "" : color };
  if (whole) return done(data.setCourse(now.course, chosen), TEXT.saved);
  done(data.setSlot(now.key, chosen) && data.setRoom(now.key, v.room || data.slotOf(now.key).fileRoom), TEXT.saved);
}
const save = () => (now.kind === "own" ? saveOwn() : now.kind === "delete" ? null : saveLesson());

export const actions = {
  ttclose() { popup.close(); },
  ttscope(b) { const slot = data.slotOf(now.key), whole = b.dataset.v === "course"; now.kind = whole ? "course" : "slot"; now.isLesson ||= !whole; show(lessonHtml(slot, { whole, date: now.date }), true); $(`[data-act=ttscope][data-v=${b.dataset.v}]`).focus({ preventScroll: true }); },
  ttskip(b) { changeSkip((key, date) => data.setSkip(key, b.dataset.v === "day" ? date : "", true)); },
  ttgoing(b) {
    const { v } = b.dataset, wasEvery = data.pickOf(now.key).skip && v !== "day";
    changeSkip((key, date) => (v === "always" ? data.goAlways(key) : v ? data.setSkip(key, date, false) : data.goAgain(key, date)), goingText(wasEvery, now.date));
  },
  tthide() { done(now.kind === "course" ? data.setCourse(now.course, { hide: true }) : data.setSlot(now.key, { hide: true }), TEXT.hiddenNow); },
  ttunhide() { done((!data.courseOf(now.course).hide || data.setCourse(now.course, { hide: false })) && data.setSlot(now.key, { hide: false }), TEXT.shownNow); },
  ttgone() { done(data.deleteOwn(now.key), TEXT.removed); },
  ttdeleteyes() { done(data.deleteAll(), TEXT.removed); },
};
// Also for the day plan. A change in another tab is seen in an open popup too
export function start(app) { if (!ui) data.watch(() => drawSkip()); ui = app; }
