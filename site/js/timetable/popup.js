// The popups of the timetable: a lesson (its room, its course, what can be changed), a course, a course made by hand, and the question before
// everything is deleted. All in one <dialog> that looks like the site's other popups. Values from the file go through esc() or fill().
import { esc, ic } from "../../logic.js";
import { keepAbove } from "../../focus.js";
import * as data from "./data.js";
import { COLOR, clock, dayFull, dayLong, dayShort, fill, nameOf, slotTime, TEXT, TYPE, typeOf, weekdayLong, WRONG } from "./texts.js";

let ui = null, popup = null, opener = ""; // opener: the data-k of what opened it, so that the keyboard goes back there
let now = {}; // what is open: { kind: "slot" | "course" | "own" | "delete", key, course, date, id }
const $ = (q) => popup.querySelector(q);

/* ---- Parts ---- */
const shell = (title, sub, body, foot, color = 0) => `<form class="scin fb ttpop${color ? ` ttc${color}` : ""}" novalidate><button class="schx" type="button" data-act="ttclose" aria-label="${TEXT.close}">${ic("x")}</button>
  <div class="sch">${color ? '<i class="ttdot" aria-hidden="true"></i>' : ""}<div class="st"><h2 id="ttPopTitle" tabindex="-1">${title}</h2>${sub ? `<p class="scl">${sub}</p>` : ""}</div></div>
  <div class="fbin">${body}</div><p class="scn bad" id="ttPopSay" role="alert"></p><div class="scft">${foot}</div></form>`;
const saveButton = `<button class="scok" type="submit">${TEXT.save}</button>`;
const field = (name, label, input, why = "") => `<div class="fbf ttf" data-f="${name}"><label for="tt-${name}">${label}</label>${input}<p class="fbbad" id="tt-${name}-bad"></p>${why ? `<p class="fbwhy">${why}</p>` : ""}</div>`;
const input = (name, type, value, more = "") => `<input id="tt-${name}" name="${name}" type="${type}" value="${esc(value)}" aria-describedby="tt-${name}-bad" autocomplete="off" ${more}>`;
const select = (name, options, value) => `<span class="ttsel"><select id="tt-${name}" name="${name}">${options.map(([v, text]) => `<option value="${esc(v)}"${String(v) === String(value) ? " selected" : ""}>${esc(text)}</option>`).join("")}</select>${ic("down")}</span>`;
const colors = (value) => `<fieldset class="ttcolors"><legend>${TEXT.color}</legend><div>${COLOR.map((name, i) => `<label class="ttc${i + 1}" title="${name}"><input type="radio" class="vh" name="color" value="${i + 1}" aria-label="${name}"${i + 1 === value ? " checked" : ""}><i>${ic("check")}</i></label>`).join("")}</div></fieldset>`;
const roomField = (value, why) => field("room", TEXT.roomField, `${input("room", "text", value, `list="ttRooms" maxlength="60" placeholder="${TEXT.roomWhy}"`)}<datalist id="ttRooms">${ui.roomNames().map((name) => `<option value="${esc(name)}">`).join("")}</datalist>`, why);
const spanFields = (from, to, more = "", why = "") => `<div class="ttpair">${field("from", TEXT.from, input("from", "date", from, more))}${field("to", TEXT.to, input("to", "date", to, more))}</div>${why ? `<p class="fbwhy">${why}</p>` : ""}`;

/* ---- What is known of a lesson ---- */
function roomLinks(room) {
  const { href, building, map } = ui.roomAt(room);
  return [[href, TEXT.openRoom, "board"], [href ? "" : building, TEXT.openBuilding, "house"], [map, TEXT.openMap, "map"]].filter(([to]) => to).map(([to, text, icon]) => `<a class="btn sm" href="${to}">${ic(icon)}${text}</a>`).join("");
}
const line = (name, value) => (value ? `<div><dt>${name}</dt><dd>${value}</dd></div>` : "");
const hostOf = (link) => { try { return new URL(link).hostname; } catch { return ""; } };
const linkHtml = (link) => (/^https?:\/\//.test(link) ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(hostOf(link))}</a>` : "");
const spanText = (dates) => (!dates.length ? TEXT.none : dates.length === 1 ? fill(TEXT.only1, { from: dayShort(dates[0]) }) : fill(TEXT.part, { from: dayShort(dates[0]), to: dayShort(dates.at(-1)) }));
function factsHtml(slot, date) {
  const links = slot.room ? roomLinks(slot.room) : "", lead = date && !slot.allDay ? dayLong(date) : "";
  return `<dl class="ttfacts">${line(TEXT.day, lead)}${line(TEXT.roomField, slot.room ? esc(slot.room) : TEXT.noRoom)}${line(TEXT.lecturer, esc(slot.who))}${line(TEXT.number, esc(slot.no))}${line(TEXT.dates, spanText(slot.dates))}${line(TEXT.page, linkHtml(slot.link))}</dl>${links ? `<div class="ttlinks">${links}</div>` : ""}`;
}

/* ---- The popups ---- */
const scopeHtml = (whole) => `<div class="chips" role="group" aria-label="${TEXT.what}">${[["slot", TEXT.slotOnly, !whole], ["course", TEXT.whole, whole]].map(([v, text, on]) => `<button class="chip" type="button" data-act="ttscope" data-v="${v}" aria-pressed="${on}">${text}</button>`).join("")}</div>`;
function lessonHtml(slot, { whole, date }) {
  const course = data.courseOf(slot.course), pick = whole ? course : { ...course, ...data.pickOf(slot.key) }, all = whole ? data.slotsAll().filter((s) => s.course === slot.course && !s.isOwn).flatMap((s) => s.allDates).sort() : slot.allDates, first = all[0], last = all.at(-1);
  const color = whole ? data.courses().find((c) => c.course === slot.course).color : slot.color, more = `min="${first}" max="${last}"`;
  const room = whole ? "" : roomField(slot.room, slot.fileRoom && slot.fileRoom !== slot.room ? fill(TEXT.roomFile, { room: slot.fileRoom }) : TEXT.roomOwn);
  return shell(esc(nameOf(slot)), [typeOf(slot), slotTime(slot)].filter(Boolean).join(", "), `${factsHtml(slot, date)}<h3 class="tth3">${TEXT.what}</h3>${scopeHtml(whole)}${room}${first === last ? "" : spanFields(pick.from ?? first, pick.to ?? last, more, fill(TEXT.fromWhy, { from: dayShort(first), to: dayFull(last) }))}${colors(color)}`,
    `${slot.isHidden ? `<button type="button" class="scrm ttok" data-act="ttunhide">${TEXT.show}</button>` : `<button type="button" class="scrm" data-act="tthide">${TEXT.hide}</button>`}${saveButton}`, color);
}
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
function ownHtml(own, isNew) {
  const body = `${isNew ? "" : factsHtml(data.slotOf(now.key), now.date)}${field("name", TEXT.name, input("name", "text", own.name, 'maxlength="200"'))}
    <div class="ttpair">${field("type", TEXT.kind, select("type", data.TYPES.map((t) => [t, TYPE[t]]), own.type))}${field("wd", TEXT.day, select("wd", WEEKDAYS.map((wd) => [wd, weekdayLong(wd)]), own.wd))}</div>
    <div class="ttpair">${field("start", TEXT.start, input("start", "time", clock(own.start)))}${field("end", TEXT.end, input("end", "time", clock(own.end)))}</div>
    ${roomField(own.room, "")}${field("who", `${TEXT.lecturer} <small>${TEXT.optional}</small>`, input("who", "text", own.who, 'maxlength="120"'))}
    ${field("every", TEXT.every, select("every", [[1, TEXT.every1], [2, TEXT.every2]], own.every))}${spanFields(own.from, own.to)}${colors(own.color)}`;
  return shell(isNew ? TEXT.addTitle : esc(own.name), isNew ? "" : TEXT.editTitle, body, `${isNew ? "" : `<button type="button" class="scrm" data-act="ttgone">${ic("trash")}${TEXT.deleteOne}</button>`}${saveButton}`, own.color);
}
const deleteHtml = () => shell(TEXT.deleteTitle, "", `<p class="ttp">${TEXT.deleteText}</p>`, `<button type="button" class="btn sm" data-act="ttclose">${TEXT.cancel}</button><button type="button" class="scrm" data-act="ttdeleteyes">${ic("trash")}${TEXT.deleteYes}</button>`);

/* ---- Opening and closing ---- */
function makePopup() {
  popup = Object.assign(document.createElement("dialog"), { className: "prefs scope", id: "ttPopup" }); popup.setAttribute("aria-labelledby", "ttPopTitle");
  let down = null; popup.addEventListener("pointerdown", (e) => { down = e.target; });
  popup.addEventListener("click", (e) => { if ((e.target === popup && down === popup) || e.target.closest("a[href^='#']")) popup.close(); });
  popup.addEventListener("submit", (e) => { e.preventDefault(); save(); });
  popup.addEventListener("input", (e) => { if (e.target.getAttribute("aria-invalid")) wrong(e.target.name, ""); });
  popup.addEventListener("close", () => { popup.innerHTML = ""; const back = opener && document.querySelector(`#tt [data-k="${CSS.escape(opener)}"]`); if (back) back.focus({ preventScroll: true }); });
  for (const name of ["resize", "scroll"]) globalThis.visualViewport?.addEventListener(name, (e) => keepAbove(popup, e));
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
  now = { kind: slot.isOwn ? "own" : whole ? "course" : "slot", key, course: slot.course, date, id: slot.id ?? "" };
  show(slot.isOwn ? ownHtml({ ...data.ownOf(key), color: slot.color }, false) : lessonHtml(slot, { whole, date }));
}
export const openCourse = (course) => { const slots = data.slotsAll().filter((s) => s.course === course), slot = slots.find((s) => !s.isOwn) ?? slots[0]; if (slot) openLesson(slot.key, "", true); };
export function openAdd({ today, wd }) {
  now = { kind: "own", key: "", id: "" };
  show(ownHtml({ name: "", type: "V", who: "", room: "", wd, start: 615, end: 720, every: 1, ...data.usualSpan(today), color: 1 }, true));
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
  ttscope(b) { const slot = data.slotOf(now.key), whole = b.dataset.v === "course"; now.kind = whole ? "course" : "slot"; show(lessonHtml(slot, { whole, date: now.date }), true); $(`[data-act=ttscope][data-v=${b.dataset.v}]`).focus({ preventScroll: true }); },
  tthide() { done(now.kind === "course" ? data.setCourse(now.course, { hide: true }) : data.setSlot(now.key, { hide: true }), TEXT.hiddenNow); },
  ttunhide() { done((!data.courseOf(now.course).hide || data.setCourse(now.course, { hide: false })) && data.setSlot(now.key, { hide: false }), TEXT.shownNow); },
  ttgone() { done(data.deleteOwn(now.key), TEXT.removed); },
  ttdeleteyes() { done(data.deleteAll(), TEXT.removed); },
};
export function start(app) { ui = app; }
