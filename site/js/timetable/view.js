// What the page of the timetable looks like: text in, HTML out. Every value goes through esc() or fill(): it comes from somebody's file.
// see: what is shown now { today, minute, monday, day, days, isPhone, asList, dayWidth, most, turns, allCourses }, see main.js
import { joined, t } from "../i18n.js";
import { esc, ic } from "../../logic.js";
import { weekdayOf } from "./days.js";
import * as data from "./data.js";
import { hoursOf, inView, sideBySide } from "./week.js";
import { clock, count, dayFull, dayLong, dayNumber, dayShort, fill, nameOf, NEWS, plain, slotTime, spanOf, TEXT, timeOf, typeOf, weekdayShort, weekSpan } from "./texts.js";

const HOUR = 60; // px of an hour, the same as --tth in timetable.css
// name: what tells it apart from the others, so that the keyboard finds it again
const button = (text, act, tone = "sm", more = "", name = act) => `<button class="btn ${tone}" type="button" data-act="${act}" data-k="${name}"${more}>${text}</button>`;
const icon = (name, act, label) => `<button class="ttic${name === "right" ? " right" : ""}" type="button" data-act="${act}" data-k="${act}" aria-label="${label}">${ic(name === "right" ? "left" : name)}</button>`; // "right": "left" turned round

/* ---- Nothing there yet, and choosing a file ---- */
const FILE = '<input type="file" class="vh" accept=".ics,text/calendar" data-k="ttfile">';
const fileButton = (text, tone) => `<label class="btn ${tone} ttfile">${ic("cal")}<span>${text}</span>${FILE}</label>`;
export const startHtml = () => `<section class="none-yet ttstart"><span class="sic gr">${ic("cal")}</span><h2>${TEXT.startTitle}</h2><p>${TEXT.startText}</p>
  <div class="ttbtns">${fileButton(TEXT.choose, "main")}${button(TEXT.byHand, "ttadd", "ghost")}</div><p class="ttdrop onlyd">${TEXT.drop}</p><p class="ttonly">${ic("lock")}<span>${TEXT.only}</span></p></section>`;
// What came of a file: a mistake, or what couldn't be read in it
export const sayHtml = ({ bad, texts }) => `<section class="ttsay${bad ? " bad" : ""}" role="${bad ? "alert" : "status"}">${ic(bad ? "alert" : "check")}<div>${texts.map((t) => `<p>${esc(t)}</p>`).join("")}</div>${icon("x", "ttsaid", TEXT.close)}</section>`;

/* ---- What a newer file changed ---- */
const newsLine = ({ kind, was, now, plus, minus }) => {
  const at = was ?? now, name = `${typeOf(at) ? `${typeOf(at)}, ` : ""}${nameOf(at)}`, time = slotTime(now ?? was);
  if (kind === "new" || kind === "gone") return plain(NEWS[kind], { name, now: slotTime(at), was: slotTime(at) });
  if (kind === "moved") return plain(NEWS.moved, { name, now: slotTime(now), was: slotTime(was) });
  if (kind === "room") return plain(now.room ? NEWS.room : NEWS.roomGone, { name, time, now: now.room });
  const how = plus && minus ? plain(NEWS.both, { plus: count("plus", plus), minus: count("minus", minus) }) : count(plus ? "plus" : "minus", plus || minus);
  return plain(NEWS.dates, { name, time, how });
};
const NEWS_MOST = 12;
export function newsHtml(news) {
  if (!news) return "";
  const more = news.n - NEWS_MOST;
  return `<section class="panel ttnews" aria-labelledby="ttnews"><h2 id="ttnews" tabindex="-1">${TEXT.newsTitle}</h2><ul>${news.changes.slice(0, NEWS_MOST).map((c) => `<li>${esc(newsLine(c))}</li>`).join("")}</ul>
    <p class="ttmute">${more > 0 ? `${t("table.newsMore", { n: more })} ` : ""}${TEXT.newsKept}</p><div class="ttbtns">${button(TEXT.newsOk, "ttnewsok", "main")}${data.canTakeBack() ? button(TEXT.takeBack, "ttback", "ghost") : ""}</div></section>`;
}

/* ---- "Which exercise times do you go to?" ---- */
const tickHtml = (ask, at, isOn, text) => `<label class="ttopt">
  <input type="checkbox" data-ask="${esc(ask.id)}" data-at="${at}" data-k="${esc(`${ask.id}|${at}`)}"${isOn ? " checked" : ""}>
  <span class="ttbox">${ic("check")}</span><span>${text}</span></label>`;
function timeHtml(ask, time, i) {
  const rooms = time.rooms.filter(Boolean), room = fill(rooms.length > 1 ? TEXT.rooms : TEXT.room, { room: rooms[0], rooms: rooms.join(", ") });
  return tickHtml(ask, i, time.isOn, `<b>${esc(slotTime(time))}</b><small>${rooms.length ? room : TEXT.noRoom}</small>`);
}
function askHtml(ask) {
  const isNone = ask.isAsked && !ask.times.some((t) => t.isOn), isNew = ask.isNew ? `<em class="ttnew">${TEXT.askNew}</em>` : "";
  return `<fieldset class="panel ttask"><legend><b>${esc(nameOf(ask))}</b> <small>${typeOf(ask)}</small>${isNew}</legend>
    <div class="ttopts">${ask.times.map((t, i) => timeHtml(ask, t, i)).join("")}${tickHtml(ask, "none", isNone, `<b>${TEXT.askNone}</b>`)}</div>
    <p class="ttmute"${ask.isAsked ? " hidden" : ""}>${TEXT.askAll}</p></fieldset>`;
}
export const asksHtml = (asks) => `<section class="ttasks"><h2 id="ttasks" tabindex="-1">${TEXT.askTitle}</h2><p class="ttmute">${TEXT.askText}</p>
  ${asks.map(askHtml).join("")}<div class="ttbtns">${button(TEXT.done, "ttdone", "main")}</div></section>`;

/* ---- The bar above the week ---- */
const lookButton = (name, isList, see) => `<button type="button" data-act="ttlook" data-v="${isList ? "list" : "week"}" data-k="ttlook-${isList}" aria-pressed="${see.asList === isList}">${name}</button>`;
const switchHtml = (see) => `<div class="subs" role="group" aria-label="${TEXT.look}">${lookButton(see.isPhone ? TEXT.asDay : TEXT.asWeek, false, see)}${lookButton(TEXT.asList, true, see)}</div>`;
// "22 to 26 February 2027", "29 March to 2 April 2027"
export const weekName = (days) => weekSpan(days[0], days.at(-1));
function noteHtml(see) {
  const first = data.firstDay(), last = data.lastDay(); if (!first) return "";
  const text = see.today < first ? fill(TEXT.starts, { day: dayLong(first) }) : see.today > last ? fill(TEXT.ended, { day: dayLong(last) }) : "";
  return text ? `<p class="ttmute ttnote">${text}</p>` : "";
}
const barHtml = (see) => `<div class="ttbar">
  <div class="ttnav">${icon("left", "ttprev", TEXT.before)}<h2 id="ttweek" tabindex="-1">${weekName(see.days)}</h2>${icon("right", "ttnext", TEXT.after)}</div>
  <div class="ttbar2">${see.isThisWeek ? "" : button(TEXT.now, "ttnow")}${switchHtml(see)}</div></div>${noteHtml(see)}`;
// The days on a phone, with a point below those that have lessons somebody goes to
function dayButton(date, see) {
  const isToday = date === see.today ? ' class="tttoday"' : "", point = data.lessonsOn(date).some((x) => !x.isSkipped) ? "<i></i>" : "";
  return `<button type="button"${isToday} data-act="ttday" data-v="${date}" data-k="ttday-${date}" aria-pressed="${date === see.day}" aria-label="${dayLong(date)}">
    <small>${weekdayShort(weekdayOf(date))}</small><b>${dayNumber(date)}</b>${point}</button>`;
}
const daysHtml = (see) => `<div class="ttdays" role="group" aria-label="${TEXT.days}">${see.days.map((date) => dayButton(date, see)).join("")}</div>`;

/* ---- A lesson ---- */
const labelOf = (x) => joined(x.isSkipped && TEXT.skip, typeOf(x), nameOf(x), dayLong(x.date), timeOf(x), x.room || TEXT.noRoom, x.who);
const about = (x) => `data-act="ttslot" data-key="${esc(x.key)}" data-date="${x.date}" data-k="${esc(`${x.key}|${x.date}`)}"`;
const isOver = (x, see) => x.date < see.today || (x.date === see.today && (x.allDay ? 1440 : x.end) <= see.minute);
// A skipped one is gray (.off), whether it is over or not
const classOf = (x, see) => (x.isSkipped ? "off" : `ttc${x.color}${isOver(x, see) ? " over" : ""}`);
const skipWord = (x) => (x.isSkipped ? `<span class="ttn">${TEXT.skip}</span>` : "");
// What stands in it, for so many px. lang: only so that a long word is cut with a hyphen; what is read out is the label of the button
function lines(x, px) {
  const time = px < 115 && x.type ? "" : px < 175 ? clock(x.start) : timeOf(x), who = x.who ? `<span class="ttw">${esc(x.who)}</span>` : "";
  return `<small class="ttt">${[typeOf(x), time].filter(Boolean).join(" · ")}</small><b lang="de">${esc(nameOf(x))}</b>${skipWord(x)}
    <span class="ttr${x.room ? "" : " no"}">${esc(x.room || TEXT.noRoom)}</span>${who}`;
}
const place = (top, height) => `top:${top.toFixed(1)}px;height:${height.toFixed(1)}px`;
function blockHtml({ lesson: x, left, width }, from, see, strip) {
  const height = Math.max(28, (Math.min(x.end, 1440) - x.start) / 60 * HOUR - 2), size = height < 50 ? " low" : height < 84 ? " mid" : "", part = (n) => `calc((100% - ${strip}px) * ${n.toFixed(4)})`;
  return `<button type="button" class="ttb ${classOf(x, see)}${size}" ${about(x)} aria-label="${esc(labelOf(x))}"
    style="${place((x.start / 60 - from) * HOUR, height)};left:${part(left)};width:${part(width)}"><span class="ttin">${lines(x, (see.dayWidth - strip) * width)}</span></button>`;
}

/* ---- A day, and the days side by side ---- */
// Lessons at the same time that have no room beside each other: an arrow at their right edge shows the next ones, and then the first again
const STRIP = 30; // px
const turnHtml = (id, { first, more }, where) => `<button type="button" class="ttturn" data-act="ttturn" data-v="${id}" data-to="${first === more ? 0 : first + 1}" data-k="ttturn-${id}"
  aria-label="${fill(TEXT.more, { n: more })}" style="${where}"><b>+${more}</b>${ic("left")}</button>`;
function groupHtml(group, id, from, see) {
  const view = inView(group, see.most, see.turns[id] ?? 0), strip = view.more ? STRIP : 0, blocks = view.items.map((x) => blockHtml(x, from, see, strip)).join("");
  return view.more ? blocks + turnHtml(id, view, place((group.start / 60 - from) * HOUR, (Math.min(group.end, 1440) - group.start) / 60 * HOUR - 2)) : blocks;
}
export const lineTop = (minute, from) => `${((minute / 60 - from) * HOUR).toFixed(1)}px`;
const isIn = (minute, hours) => minute >= hours.from * 60 && minute < hours.to * 60;
const nowHtml = ({ minute }, hours) => (isIn(minute, hours) ? `<div class="ttnowline" id="ttnowline" style="top:${lineTop(minute, hours.from)}"><span class="vh">${fill(TEXT.nowAt, { time: clock(minute) })}</span></div>` : "");
function dayHtml(date, hours, see) {
  const lessons = data.lessonsOn(date), isToday = date === see.today, blocks = sideBySide(lessons).map((group) => groupHtml(group, `${date}-${group.start}`, hours.from, see)).join("");
  return `<section class="ttcol${isToday ? " tttoday" : ""}" aria-label="${dayLong(date)}${isToday ? `, ${TEXT.today}` : ""}">
    ${isToday ? nowHtml(see, hours) : ""}${blocks}${lessons.length ? "" : `<p class="vh">${TEXT.freeDay}</p>`}</section>`;
}
// Whole days stand above the hours
const wholeButton = (x, see) => `<button type="button" class="ttb ${classOf(x, see)}" ${about(x)} aria-label="${esc(labelOf(x))}"><b>${esc(nameOf(x))}</b>${skipWord(x)}</button>`;
function wholeHtml(days, see) {
  const all = days.map((date) => data.lessonsOn(date).filter((x) => x.allDay)); if (!all.some((list) => list.length)) return "";
  return `<div class="ttwhole"><span class="tthours">${TEXT.allDay}</span>${all.map((list) => `<div>${list.map((x) => wholeButton(x, see)).join("")}</div>`).join("")}</div>`;
}
const headDay = (date, see) => `<span${date === see.today ? ' class="tttoday"' : ""}>${weekdayShort(weekdayOf(date))} <b>${dayNumber(date)}</b></span>`;
const headHtml = (days, see) => `<div class="tthead" aria-hidden="true"><span></span>${days.map((date) => headDay(date, see)).join("")}</div>`;
// Nothing in the days shown: where the next lessons are
function emptyHtml(days) {
  if (days.some((date) => data.lessonsOn(date).length)) return "";
  const next = data.dayFrom(days[0]), to = next ?? data.dayFrom(days[0], -1), text = fill(next ? TEXT.next : TEXT.last, { day: to ? dayShort(to) : "" });
  return `<div class="ttempty"><b>${days.length > 1 ? TEXT.freeWeek : TEXT.freeDay}</b>${to ? button(text, "ttgo", "sm", ` data-v="${to}"`) : ""}</div>`;
}
function gridHtml(see) {
  const days = see.isPhone ? [see.day] : see.days, hours = hoursOf(data.slotsKept()), all = Array.from({ length: hours.to - hours.from }, (_, i) => clock((hours.from + i) * 60));
  return `${see.isPhone ? "" : headHtml(days, see)}${wholeHtml(days, see)}<div class="ttgrid" style="--ttn:${all.length}">
    <div class="tthours" aria-hidden="true">${all.map((time) => `<span>${time}</span>`).join("")}</div>${days.map((date) => dayHtml(date, hours, see)).join("")}</div>${emptyHtml(days)}`;
}

/* ---- The week as a list ---- */
function roomHtml(x, ui) {
  const to = x.room ? ui.roomAt(x.room) : null, at = to?.href || to?.building;
  return at ? `<a href="${at}">${esc(x.room)}</a>` : esc(x.room || TEXT.noRoom);
}
const againButton = (x) => `<button type="button" class="btn sm" data-act="ttagain" data-key="${esc(x.key)}" data-date="${x.date}" data-k="${esc(`again|${x.key}|${x.date}`)}" aria-label="${esc(joined(TEXT.going, nameOf(x), dayLong(x.date), timeOf(x)))}">${TEXT.going}</button>`;
const rowHtml = (x, see, ui) => `<li class="ttrow ${classOf(x, see)}"><span class="tttime">${timeOf(x)}</span><i aria-hidden="true"></i>
  <div><button type="button" ${about(x)}><b>${esc(nameOf(x))}</b></button><p>${[skipWord(x), typeOf(x), roomHtml(x, ui), esc(x.who)].filter(Boolean).join(" · ")}</p></div>${x.isSkipped ? againButton(x) : ""}</li>`;
function listHtml(see, ui) {
  const days = see.days.filter((date) => data.lessonsOn(date).length), title = (date) => `${dayLong(date)}${date === see.today ? ` <em class="ttnew">${TEXT.today}</em>` : ""}`;
  const all = days.map((date) => `<section class="panel"><h3>${title(date)}</h3><ul>${data.lessonsOn(date).map((x) => rowHtml(x, see, ui)).join("")}</ul></section>`);
  return `<div class="ttlist">${all.join("") || emptyHtml(see.days)}</div>`;
}
const pagesHtml = (see) => `${see.isPhone ? daysHtml(see) : ""}<div id="ttswipe">${gridHtml(see)}</div>`;
export const weekHtml = (see, ui) => `${barHtml(see)}<div class="ttin2">${see.asList ? listHtml(see, ui) : pagesHtml(see)}</div>`;

/* ---- The courses ---- */
const slotNote = (s) => (s.isHidden ? `<em>${TEXT.hidden}</em>` : s.isSkipped ? `<em>${TEXT.skip}</em>` : ic("go"));
const slotRow = (s) => `<li><button type="button" class="ttslot${s.isHidden || s.isSkipped ? " off" : ""}" data-act="ttslot" data-key="${esc(s.key)}" data-k="row|${esc(s.key)}">
  <span><b>${joined(typeOf(s), slotTime(s))}</b><small>${esc(s.room || TEXT.noRoom)} · ${spanOf(s.dates)}</small></span>${slotNote(s)}</button></li>`;
const courseButton = (text, act, c) => button(text, act, "sm", ` data-v="${esc(c.course)}" aria-label="${text}: ${esc(nameOf(c))}"`, `course|${esc(c.course)}`);
const courseHtml = (c) => `<li class="panel ttcourse ttc${c.color}${c.isHidden ? " off" : ""}"><header><i aria-hidden="true"></i>
  <div><h3>${esc(nameOf(c))}</h3><p>${[c.no, ...c.who].filter(Boolean).map(esc).join(" · ")}</p></div>
  ${c.isHidden ? courseButton(TEXT.show, "ttshow", c) : courseButton(TEXT.change, "ttcourse", c)}</header>${c.isHidden ? "" : `<ul>${c.slots.map(slotRow).join("")}</ul>`}</li>`;
const COURSES_MOST = 12;
export function coursesHtml(see) {
  const all = data.courses(), shown = see.allCourses ? all : all.slice(0, COURSES_MOST); if (!all.length) return "";
  const more = all.length > COURSES_MOST ? button(see.allCourses ? TEXT.few : fill(TEXT.all, { n: all.length }), "ttall") : "";
  return `<section class="ttcourses"><h2>${TEXT.courses}</h2><ul class="ttcs">${shown.map(courseHtml).join("")}</ul>${more}</section>`;
}

/* ---- What can be done ---- */
const rowIn = (name, tone, title, text) => `<span class="sic ${tone}">${ic(name)}</span><span class="st"><b>${title}</b><small>${text}</small></span>${ic("go")}`;
const doRow = (act, name, tone, title, text) => `<button type="button" class="srow" data-act="${act}" data-k="row-${act}">${rowIn(name, tone, title, text)}</button>`;
export function optionsHtml(hasAsks) {
  const day = data.fileDay(), newer = day ? fill(TEXT.newerText, { day: dayFull(day) }) : TEXT.newerFirst;
  return `<section class="ttoptions"><h2>${TEXT.options}</h2><div class="scard">
    ${hasAsks ? doRow("ttask", "check", "gr", TEXT.times, TEXT.timesText) : ""}${doRow("ttadd", "plus", "bl", TEXT.add, TEXT.addText)}
    <label class="srow ttfile">${rowIn("cal", "vi", day ? TEXT.newer : TEXT.choose, newer)}${FILE}</label>
    ${doRow("ttdelete", "trash", "ttred", TEXT.remove, TEXT.removeText)}</div><p class="ttonly">${ic("lock")}<span>${TEXT.only}</span></p></section>`;
}
