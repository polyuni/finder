// What the day plan looks like: the steps of plan.js in, HTML out. Names of courses and rooms come from somebody's file: everything goes
// through esc() or fill().
// see: what is shown { date, today, minute, isToday, isPast, facts, asking: the lessons whose room is asked for, buildingOf }, see main.js
import { joined } from "../i18n.js";
import { campusOf, closedText, esc, ic } from "../../logic.js";
import { clock, dayFull, dayLong, dayShort, fill, nameOf, plain, timeOf, typeOf, weekdayLong } from "../timetable/texts.js";
import { weekdayOf } from "../timetable/days.js";
import { TEXT } from "./texts.js";

const attrs = (values) => Object.entries(values).map(([name, value]) => ` data-${name}="${esc(value)}"`).join("");
// name: what tells it apart from the others, so that the keyboard finds it again
const button = (text, act, tone, values = {}, name = act) => `<button class="btn ${tone}" type="button" data-act="${act}"${attrs({ ...values, k: name })}>${text}</button>`;
const tag = (tone, icon, text) => `<span class="wtag ${tone}">${ic(icon)}${text}</span>`;

/* ---- Nothing to plan ---- */
const emptyBox = (title, text, more = "") => `<section class="none-yet ttstart"><span class="sic gr">${ic("cal")}</span><h2>${title}</h2>${text ? `<p>${text}</p>` : ""}${more ? `<div class="ttbtns">${more}</div>` : ""}</section>`;
export const startHtml = () => emptyBox(TEXT.startTitle, TEXT.startText, button(TEXT.startButton, "timetable", "main"));
function noLessons({ next, last }) {
  const to = next ?? last; if (!to) return emptyBox(TEXT.noLessons, TEXT.noneEver, button(TEXT.startButton, "timetable", "main"));
  return emptyBox(TEXT.noLessons, "", button(fill(next ? TEXT.next : TEXT.last, { day: dayLong(to) }), "dpgo", "main", { v: to }));
}

/* ---- The bar: the day, the one before and after with lessons, any other ---- */
const arrow = (name, to, label) => `<button class="ttic${name === "right" ? " right" : ""}" type="button" data-act="dpgo"${attrs({ v: to ?? "", k: `dp${name}` })} aria-label="${label}"${to ? "" : " disabled"}>${ic("left")}</button>`;
export function barHtml({ date, isToday, before, after }) {
  const picker = `<label class="btn sm dppick">${ic("cal")}<span>${TEXT.pick}</span><input type="date" id="dpdate" data-k="dpdate" value="${date}" required></label>`;
  return `<div class="ttbar"><div class="ttnav">${arrow("left", before, TEXT.before)}<h2 id="dpday" tabindex="-1">${weekdayLong(weekdayOf(date))}<small>${dayFull(date)}</small></h2>${arrow("right", after, TEXT.after)}</div>
    <div class="ttbar2">${isToday ? "" : button(TEXT.today, "dptoday", "sm")}${picker}${button(TEXT.toTable, "timetable", "sm")}</div></div>`;
}

/* ---- What to know about the whole day ---- */
const note = (icon, text) => `<li>${ic(icon)}<span>${text}</span></li>`;
export function notesHtml({ isPast, facts, allDay, noLunch }) {
  const shut = facts.shut.map(({ uni, closure }) => note("alert", fill(uni === "eth" ? TEXT.shutEth : TEXT.shutUzh, { closed: closedText(closure) })));
  const all = [...shut, ...(isPast ? [note("clock", TEXT.past)] : []), ...allDay.map((x) => note("cal", fill(TEXT.whole, { name: nameOf(x) }))), ...(noLunch ? [note("fork", TEXT.noLunch)] : []),
    ...(facts.differs ? [note("alert", TEXT.differs)] : []), ...(facts.noLevels ? [note("trend", TEXT.noLevels)] : []), ...(facts.noRooms ? [note("board", TEXT.noRooms)] : []), ...(facts.noMenus ? [note("fork", TEXT.noMenus)] : [])];
  return all.length ? `<ul class="dpnotes">${all.join("")}</ul>` : "";
}

/* ---- Lessons somebody doesn't go to: they aren't in the plan, only in a line above it. A tap opens the lesson ---- */
const skippedButton = (x) => `<button type="button" class="dplink" data-act="dplesson"${attrs({ key: x.key, v: x.date, k: `${x.key}|${x.date}` })}>${esc(joined(nameOf(x), timeOf(x)))}</button>`;
export const skippedHtml = (lessons) => (lessons.length ? `<div class="dpskip">${ic("cal")}<p>${TEXT.leftOut}</p>${lessons.map(skippedButton).join("")}</div>` : "");
// All of them on that day. next: the next day somebody goes somewhere
export const allSkippedHtml = ({ isPast }, next) => `<div class="dpfree">${emptyBox(TEXT.allSkipped, isPast ? "" : TEXT.allSkippedText, next ? button(fill(TEXT.next, { day: dayLong(next) }), "dpgo", "main", { v: next }) : "")}</div>`;

/* ---- A lesson, and the question for its room ---- */
const askHtml = (x) => `<form class="dpask" data-key="${esc(x.key)}" novalidate><label for="dp-${esc(x.key)}">${TEXT.askRoom}</label>
  <div><input id="dp-${esc(x.key)}" data-k="dpask|${esc(x.key)}" name="room" type="text" list="dpRooms" maxlength="60" autocomplete="off" placeholder="HG E 3"><button class="btn main" type="submit">${TEXT.save}</button>${button(TEXT.dontKnow, "dpnoroom", "sm", { key: x.key }, `dpnoroom|${x.key}`)}</div>
  <p class="ttmute">${TEXT.roomWhy}</p></form>`;
const again = (x, text) => button(text, "dpaskroom", "sm", { key: x.key }, `dpaskroom|${x.key}`);
function roomHtml(x, see, ui) {
  if (see.asking.has(x.key)) return askHtml(x);
  if (!x.room) return see.isPast ? "" : x.noRoom ? `<p class="dproom"><span>${TEXT.notKnown}</span>${again(x, TEXT.addRoom)}</p>` : askHtml(x);
  const to = ui.roomAt(x.room), at = to.href || to.building, name = at ? `<a href="${at}">${esc(x.room)}</a>` : `<b>${esc(x.room)}</b>`;
  return `<p class="dproom">${name}${see.buildingOf(x.room) || see.isPast ? "" : `<span class="ttmute">${TEXT.lostRoom}</span>${again(x, TEXT.changeRoom)}`}</p>`;
}
const lessonHtml = (x, see, ui) => `<div class="dples ttc${x.color}"><small>${[typeOf(x), timeOf(x)].filter(Boolean).join(" · ")}</small><h3>${esc(nameOf(x))}</h3>${roomHtml(x, see, ui)}</div>`;

/* ---- Suggestions ---- */
// The ways of a suggestion in one line: "4 min walk, then 6 min to CAB G 61". A ride there has a line of its own above it
function waysText({ there, on, place }, step, see) {
  const start = there.isRide ? "" : place.b === step.from ? TEXT.same : fill(TEXT.walk, { n: there.minutes });
  if (!on || !step.next) return start;
  const to = on.isRide ? campusOf(step.next.b) : step.next.name;
  return joined(start, on.isRide ? fill(TEXT.thenRide, { n: on.minutes, to }) : step.next.b === place.b ? fill(TEXT.thenSame, { to }) : fill(TEXT.then, { n: on.minutes, to }));
}
const toFive = (n) => Math.round(n / 5) * 5, floorFive = (n) => Math.floor(n / 5) * 5, ceilFive = (n) => Math.ceil(n / 5) * 5; // nobody leaves at 11:53
const levelText = (v) => (v < 5 ? TEXT.empty : fill(TEXT.level, { n: toFive(v) }));
function levelTags(pick, see) {
  const isThere = see.isToday && see.minute >= pick.arrive - 10 && see.minute < pick.until, tone = (v) => (v >= 80 ? "no" : v >= 50 ? "guess" : "fact");
  if (isThere && pick.place.now != null) return [tag(tone(pick.place.now), "live", fill(TEXT.levelNow, { n: Math.round(pick.place.now) }))];
  if (pick.level == null) return see.facts.noLevels ? [] : [tag("plain", "group", TEXT.noLevel)]; // the line above the plan says it for all of them
  return [tag(tone(pick.level), "group", levelText(pick.level)), tag("plain", "trend", TEXT.forecast)];
}
const STATE = { unsure: ["guess", "alert", TEXT.unsure], later: ["plain", "clock", TEXT.later], nomenu: ["plain", "alert", TEXT.nomenu], unconfirmed: ["guess", "alert", TEXT.unconfirmed] };
function tagsOf(pick, see) {
  const { place, type } = pick;
  if (type === "place") return [...levelTags(pick, see), ...(place.hoursKnown ? [] : [tag("guess", "clock", TEXT.noHours)]), ...(pick.closesAt ? [tag("guess", "clock", fill(TEXT.closes, { time: clock(pick.closesAt) }))] : [])];
  if (type === "room") return [tag("fact", "check", TEXT.room), ...(place.seats ? [tag("plain", "chair", fill(TEXT.seats, { n: place.seats }))] : []), ...(pick.closesAt ? [tag("guess", "clock", fill(TEXT.free, { time: clock(pick.closesAt) }))] : [])];
  return [...(STATE[place.state] ? [tag(...STATE[place.state])] : []), ...(type === "truck" && place.state !== "unconfirmed" ? [tag("plain", "truck", TEXT.truck)] : []), tag("plain", "clock", fill(type === "truck" ? TEXT.there : TEXT.serves, { time: clock(place.to) }))];
}
const ICON = { place: "book", room: "board", mensa: "fork", truck: "truck" }, MAP = { place: "study", room: "rooms", mensa: "mensa" };
const openButton = (text, hash, time, cls = "") => `<button type="button" class="dplink${cls}" data-act="dpopen"${attrs({ v: hash, t: time, k: `dpopen|${hash}|${time}` })}>${text}</button>`;
const whereOf = (place, type) => (type === "place" && place.room && place.room !== place.name ? place.room : type === "truck" && place.where ? place.where : type === "room" ? "" : place.b);
function bestHtml(step, see) {
  const [pick] = step.picks, { place, type } = pick, time = type === "mensa" || type === "truck" ? pick.start : pick.arrive, leave = pick.on && step.isLeaving && !pick.closesAt ? floorFive(pick.leave) : null, name = esc(place.name);
  const dish = place.dish ? `<p class="dpdish">${plain(TEXT.dish, { dish: openButton(esc(place.dish.name), `dish:${place.dish.key}`, time) })}</p>` : "";
  const tags = tagsOf(pick, see).join(""), map = MAP[type] ? openButton(`${ic("map")}${TEXT.map}`, `#map-${MAP[type]}-${place.b}`, time, " dpmap") : "";
  return `<header><span class="sic ${type === "mensa" || type === "truck" ? "or" : "gr"}">${ic(ICON[type])}</span><div><h3 tabindex="-1">${place.link ? openButton(name, place.link, time) : name}</h3><p>${[esc(whereOf(place, type)), waysText(pick, step, see)].filter(Boolean).join(" · ")}</p></div></header>
    ${tags ? `<p class="dptags">${tags}</p>` : ""}${dish}<div class="dpfoot">${leave ? `<b>${fill(TEXT.leave, { time: clock(leave) })}</b>` : ""}${map}</div>`;
}
function otherHtml(pick, step, see) {
  const { place, type } = pick, level = type === "place" && pick.level != null ? levelText(pick.level) : type === "room" ? TEXT.room : type === "truck" ? TEXT.truck : "";
  const text = [waysText({ ...pick, on: null }, step, see), level, STATE[place.state]?.[2]].filter(Boolean).join(" · ");
  return `<li><button type="button" data-act="dpchoose"${attrs({ step: step.id, v: pick.id, k: `dpchoose|${step.id}|${pick.id}` })} aria-label="${esc(plain(TEXT.choose, { name: place.name }))}: ${esc(text)}">${ic(ICON[type])}<span><b>${esc(place.name)}</b><small>${text}</small></span></button></li>`;
}
const guessHtml = ({ guess }) => (guess ? `<p class="dpguess">${ic("alert")}<span>${fill(guess.from === "last" ? TEXT.guessLast : TEXT.guessNext, { from: guess.b })}</span></p>` : "");
const orHtml = (step, see) => (step.picks.length > 1 ? `<div class="dpor"><span>${TEXT.or}</span><ul>${step.picks.slice(1).map((p) => otherHtml(p, step, see)).join("")}</ul></div>` : "");
const pickHtml = (title, step, see) => `<section class="panel dpcard" id="dpc-${step.id}" aria-label="${title}"><small class="cap">${title}</small>${guessHtml(step)}${bestHtml(step, see)}${orHtml(step, see)}</section>`;

/* ---- The other steps ---- */
const WHY = { closed: TEXT.noneClosed, filters: TEXT.noneFilters, far: TEXT.noneFar };
const line = (icon, title, text, tone = "", more = "") => `<div class="dpline ${tone}">${ic(icon)}<div><b>${title}</b><p>${text}</p>${more}</div></div>`;
function wayHtml(step, see) {
  const to = step.isRide ? campusOf(step.to) : step.nextRoom, title = fill(step.isRide ? TEXT.rideTo : TEXT.way, { to }), from = step.from;
  const text = fill(step.isRide ? TEXT.rideText : TEXT.wayText, { n: step.minutes, from: step.isRide ? campusOf(from) : from }), bad = step.missing ? `<p class="dpbad" role="note">${ic("alert")}<span>${fill(TEXT.missing, { n: step.minutes, have: step.end - step.start })}</span></p>` : "";
  return `${guessHtml(step)}${line(step.isRide ? "go" : "walk", title, text, step.missing ? "bad" : "", bad)}`;
}
const BODY = {
  lesson: (step, see, ui) => `${step.isClash ? `<p class="dpbad" role="note">${ic("alert")}<span>${TEXT.clash}</span></p>` : ""}${step.lessons.map((x) => lessonHtml(x, see, ui)).join("")}`,
  study: (step, see) => pickHtml(step.isLast ? TEXT.studyLast : TEXT.study, step, see),
  lunch: (step, see) => (step.picks.length ? pickHtml(TEXT.lunch, step, see) : guessHtml(step) + line("fork", TEXT.lunch, WHY[step.why], "", step.why === "filters" ? openButton(TEXT.filters, "#mensa", step.start) : "")),
  stay: (step) => guessHtml(step) + line("chair", TEXT.stay, fill(TEXT.stayText, { n: step.end - step.start })),
  way: wayHtml,
  blind: () => line("alert", TEXT.blind, TEXT.blindText),
};
function stepHtml(step, see, ui) {
  const isOver = see.isPast || (see.isToday && step.end != null && step.end <= see.minute), isNow = see.isToday && step.start <= see.minute && see.minute < (step.end ?? 0);
  const isExact = step.kind === "lesson" || step.missing, start = clock(isExact ? step.start : ceilFive(step.start)), time = step.kind === "lesson" || step.isLast || step.end == null || step.end === step.start ? start : `${start}<span>${clock(isExact || step.picks?.[0]?.closesAt ? step.end : step.kind === "way" ? ceilFive(step.end) : floorFive(step.end))}</span>`;
  return `<li class="dpstep dp-${step.kind}${isOver ? " isover" : ""}${isNow ? " isnow" : ""}"${isNow ? ' aria-current="step"' : ""}><p class="dptime">${time}${isNow ? `<em>${TEXT.now}</em>` : ""}</p><div class="dpbody">${BODY[step.kind](step, see, ui)}</div></li>`;
}
export function planHtml(steps, see, ui) {
  if (!steps.length) return noLessons(see);
  const rooms = `<datalist id="dpRooms">${ui.roomNames().map((name) => `<option value="${esc(name)}">`).join("")}</datalist>`;
  return `<ol class="dplist">${steps.map((step) => stepHtml(step, see, ui)).join("")}</ol>${rooms}<p class="ttonly">${ic("lock")}<span>${TEXT.only}</span></p>`;
}
