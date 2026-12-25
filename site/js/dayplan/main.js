// The page of the day plan (#dayplan, opened in Settings). app.js loads this only then. world.js: what the site knows of the day, plan.js: the
// rules, view.js: what is seen, texts.js: every text. The lessons come from js/timetable/data.js. Nothing here is sent anywhere, and no error may
// name a course or a room.
import { keepFocus } from "../../focus.js";
import * as table from "../timetable/data.js";
import * as popup from "../timetable/popup.js";
import { dayOf, plusDays } from "../timetable/days.js";
import { dayLong } from "../timetable/texts.js";
import { dayPlan } from "./plan.js";
import { TEXT } from "./texts.js";
import { allSkippedHtml, barHtml, notesHtml, planHtml, skippedHtml, startHtml } from "./view.js";
import { worldOf } from "./world.js";

let ui = null, shown = "";
// date: picked, else today or the next day with lessons; chosen: { step: the suggestion that was picked instead of the first one }
const page = { date: "", chosen: {}, asking: new Set() };
const root = () => document.getElementById("dp"), $ = (q) => root()?.querySelector(q);

/* ---- Drawing ---- */
const dateOf = () => page.date || table.dayFrom(ui.today()) || ui.today();
// The steps know their neighbours: where they start from, the room of the next lesson, and where somebody goes from there: to that room, or to
// lunch. After lunch comes a place to study, whose own line says how far it is: then "next" stays empty
function withNames(steps, world) {
  let from = "";
  return steps.map((step, i) => {
    const lesson = steps.slice(i + 1).find((s) => s.kind === "lesson"), room = lesson?.lessons.find((l) => world.buildingOf(l.room))?.room ?? "", after = steps.slice(i + 1).find((s) => s.kind !== "way" && (s.kind !== "lunch" || s.picks.length)); // without a place for lunch: on to the lesson
    const next = after?.kind === "lesson" ? { name: room, b: world.buildingOf(room) } : step.kind === "study" && after?.kind === "lunch" ? { name: after.picks[0].place.name, b: after.picks[0].place.b } : null;
    const mine = { ...step, from: step.from ?? step.guess?.b ?? from, next: next?.b ? next : null, isLeaving: !!after && after.kind !== "study", nextRoom: room && world.buildingOf(room) === step.to ? room : step.to };
    from = step.kind === "lesson" ? step.lessons.map((l) => world.buildingOf(l.room)).filter(Boolean).at(-1) ?? from : step.picks?.[0]?.place.b ?? step.to ?? from;
    return mine;
  });
}
function inside() {
  if (!table.hasTimetable()) return startHtml();
  const date = dateOf(), all = table.lessonsOn(date), lessons = all.filter((l) => !l.isSkipped), skipped = all.filter((l) => l.isSkipped), world = worldOf(date, ui), plan = dayPlan(lessons, world, page.chosen);
  const see = { ...world, date, minute: ui.minute(), asking: page.asking, before: table.dayFrom(date, -1), after: table.dayFrom(plusDays(date, 1)), next: table.goingFrom(date) ?? table.dayFrom(date), last: table.lastDay(), allDay: lessons.filter((l) => l.allDay), noLunch: plan.noLunch };
  if (skipped.length && !lessons.length) return barHtml(see) + allSkippedHtml(see, table.goingFrom(plusDays(date, 1))) + skippedHtml(skipped);
  return barHtml(see) + (lessons.length ? notesHtml(see) : "") + skippedHtml(skipped) + (lessons.length && !plan.steps.length ? "" : planHtml(withNames(plan.steps, world), see, ui));
}
export const html = () => { shown = inside(); return `<div class="wrap view tt dayplan" id="dp">${shown}</div>`; };
function draw(focus) {
  const box = root(); if (!box) return;
  shown = inside(); keepFocus(box, () => { box.innerHTML = shown; });
  if (focus) $(focus)?.focus({ preventScroll: true });
}
// Every minute, and when new data is there: only if something is different now, and not while somebody is typing a room
function tick() {
  if (!root() || document.hidden || document.activeElement?.closest?.(".dpask") || $(".dpask input")?.value) return;
  if (inside() !== shown) draw();
}

/* ---- What was tapped ---- */
function goTo(date) {
  if (dayOf(date) == null) return;
  Object.assign(page, { date: date === ui.today() && table.lessonsOn(date).length ? "" : date, chosen: {}, asking: new Set() }); draw(); ui.say(dayLong(date));
}
const orFull = (isKept, text) => { if (text || !isKept) ui.toast(isKept ? text : TEXT.full); };
function saveRoom(e) {
  const form = e.target.closest?.("#dp .dpask"); if (!form) return;
  e.preventDefault(); const room = form.elements.room.value.trim(), { key } = form.dataset; if (!room) { form.elements.room.focus(); return; }
  page.asking.delete(key); orFull(table.setRoom(key, room), TEXT.saved); draw("#dpday");
}
export const actions = {
  dpgo(b) { goTo(b.dataset.v); }, dptoday() { goTo(ui.today()); },
  ...popup.actions, dplesson(b) { popup.openLesson(b.dataset.key, b.dataset.v); }, // the timetable's popup, on top of the plan
  dpopen(b) { ui.open(b.dataset.v, dateOf(), +b.dataset.t); },
  dpchoose(b) { const { step, v } = b.dataset; page.chosen[step] = v; draw(`#dpc-${step} h3`); },
  dpnoroom(b) { page.asking.delete(b.dataset.key); orFull(table.setNoRoom(b.dataset.key), ""); draw("#dpday"); },
  dpaskroom(b) { page.asking.add(b.dataset.key); draw(); document.getElementById(`dp-${b.dataset.key}`)?.focus(); },
};

// Their look, with the same ?v= as this file (the deploy step stamps it). The timetable's has the colors of the courses and the bar
const css = (name) => new Promise((ok, no) => {
  const href = new URL(`../../${name}${new URL(import.meta.url).search}`, import.meta.url).href;
  if (document.querySelector(`link[href="${href}"]`)) { ok(); return; }
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: ok, onerror: () => no(new Error(name)) }));
});
// app: what world.js asks for, and say(text), toast(text), roomAt(text), roomNames(), open(address, date, minute): a popup or page as it is
// at that time ("dish:…": a dish of world.js)
export async function start(app) {
  ui = app; popup.start(app); await Promise.all([css("timetable.css"), css("dayplan.css")]);
  table.watch(() => draw());
  document.addEventListener("submit", saveRoom, true);
  document.addEventListener("change", (e) => { if (e.target.id === "dpdate" && e.target.value) goTo(e.target.value); });
  setInterval(tick, 15e3); document.addEventListener("visibilitychange", tick);
  return { html, actions, tick };
}
