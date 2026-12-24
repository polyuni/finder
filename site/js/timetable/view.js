// What the page of the timetable looks like: text in, HTML out. Every value goes through esc() or fill(): it comes from somebody's file.
// see: what is shown now { today, minute, monday, day, days, isPhone, asList, dayWidth, most, turns, allCourses }, see main.js
import { esc, ic } from "../../logic.js";
import { weekdayOf } from "./days.js";
import * as data from "./data.js";
import { hoursOf, inView, sideBySide } from "./week.js";
import { clock, count, dayFull, dayLong, dayNumber, dayShort, fill, monthLong, nameOf, NEWS, plain, slotTime, TEXT, timeOf, typeOf, weekdayShort } from "./texts.js";

export const HOUR = 60; // px of an hour, the same as --tth in timetable.css
const button = (text, act, tone = "sm", more = "") => `<button class="btn ${tone}" type="button" data-act="${act}" data-k="${act}"${more}>${text}</button>`;
const icon = (name, act, label) => `<button class="ttic${name === "right" ? " right" : ""}" type="button" data-act="${act}" data-k="${act}" aria-label="${label}">${ic(name === "right" ? "left" : name)}</button>`; // "right": "left" turned round

/* ---- Nothing there yet, and choosing a file ---- */
export const fileButton = (text, tone) => `<label class="btn ${tone} ttfile">${ic("cal")}<span>${text}</span><input type="file" class="vh" accept=".ics,text/calendar" data-k="ttfile"></label>`;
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
    <p class="ttmute">${more > 0 ? `${fill(TEXT.newsMore, { n: more })} ` : ""}${TEXT.newsKept}</p><div class="ttbtns">${button(TEXT.newsOk, "ttnewsok", "main")}${data.canTakeBack() ? button(TEXT.takeBack, "ttback", "ghost") : ""}</div></section>`;
}

/* ---- "Which exercise times do you go to?" ---- */
const timeHtml = (ask, t, i) => {
  const rooms = t.rooms.filter(Boolean), room = !rooms.length ? TEXT.noRoom : fill(rooms.length > 1 ? TEXT.rooms : TEXT.room, { room: rooms[0], rooms: rooms.join(", ") });
  return `<label class="ttopt"><input type="checkbox" data-ask="${esc(ask.id)}" data-at="${i}" data-k="${esc(`${ask.id}|${i}`)}"${t.isOn ? " checked" : ""}><span class="ttbox">${ic("check")}</span><span><b>${esc(slotTime(t))}</b><small>${room}</small></span></label>`;
};
const askHtml = (ask) => {
  const none = ask.isAsked && !ask.times.some((t) => t.isOn);
  return `<fieldset class="panel ttask"><legend><b>${esc(nameOf(ask))}</b> <small>${typeOf(ask)}</small>${ask.isNew ? `<em class="ttnew">${TEXT.askNew}</em>` : ""}</legend>
    <div class="ttopts">${ask.times.map((t, i) => timeHtml(ask, t, i)).join("")}<label class="ttopt"><input type="checkbox" data-ask="${esc(ask.id)}" data-at="none" data-k="${esc(ask.id)}|none"${none ? " checked" : ""}><span class="ttbox">${ic("check")}</span><span><b>${TEXT.askNone}</b></span></label></div>
    <p class="ttmute"${ask.isAsked ? " hidden" : ""}>${TEXT.askAll}</p></fieldset>`;
};
export const asksHtml = (asks) => `<section class="ttasks"><h2 id="ttasks" tabindex="-1">${TEXT.askTitle}</h2><p class="ttmute">${TEXT.askText}</p>${asks.map(askHtml).join("")}<div class="ttbtns">${button(TEXT.done, "ttdone", "main")}</div></section>`;

/* ---- The bar above the week ---- */
const switchHtml = (see) => `<div class="subs" role="group" aria-label="${TEXT.look}">${[[false, see.isPhone ? TEXT.asDay : TEXT.asWeek], [true, TEXT.asList]].map(([list, name]) => `<button type="button" data-act="ttlook" data-v="${list ? "list" : "week"}" data-k="ttlook-${list}" aria-pressed="${see.asList === list}">${name}</button>`).join("")}</div>`;
export const weekName = (days) => fill(TEXT.week, { from: days[0].slice(0, 7) === days.at(-1).slice(0, 7) ? dayNumber(days[0]) : monthLong(days[0]), to: dayFull(days.at(-1)) });
function noteHtml(see) {
  const first = data.firstDay(), last = data.lastDay(); if (!first) return "";
  const text = see.today < first ? fill(TEXT.starts, { day: dayLong(first) }) : see.today > last ? fill(TEXT.ended, { day: dayLong(last) }) : "";
  return text ? `<p class="ttmute ttnote">${text}</p>` : "";
}
const barHtml = (see) => `<div class="ttbar"><div class="ttnav">${icon("left", "ttprev", TEXT.before)}<h2 id="ttweek" tabindex="-1">${weekName(see.days)}</h2>${icon("right", "ttnext", TEXT.after)}</div>
  <div class="ttbar2">${see.isThisWeek ? "" : button(TEXT.now, "ttnow")}${switchHtml(see)}</div></div>${noteHtml(see)}`;
const daysHtml = (see) => `<div class="ttdays" role="group" aria-label="${TEXT.days}">${see.days.map((date) => `<button type="button" data-act="ttday" data-v="${date}" data-k="ttday-${date}" aria-pressed="${date === see.day}" aria-label="${dayLong(date)}"${date === see.today ? ' class="tttoday"' : ""}><small>${weekdayShort(weekdayOf(date))}</small><b>${dayNumber(date)}</b><i${data.lessonsOn(date).length ? "" : " hidden"}></i></button>`).join("")}</div>`;

/* ---- A lesson ---- */
const labelOf = (x) => [typeOf(x), nameOf(x), dayLong(x.date), timeOf(x), x.room || TEXT.noRoom, x.who].filter(Boolean).join(", ");
const about = (x) => `data-act="ttslot" data-key="${esc(x.key)}" data-date="${x.date}" data-k="${esc(`${x.key}|${x.date}`)}"`;
// lang: only so that a long word is cut with a hyphen. Read out is the label of the button
const lines = (x, px) => `<small class="ttt">${[typeOf(x), px < 115 && x.type ? "" : px < 175 ? clock(x.start) : timeOf(x)].filter(Boolean).join(" · ")}</small><b lang="de">${esc(nameOf(x))}</b><span class="ttr${x.room ? "" : " no"}">${esc(x.room || TEXT.noRoom)}</span>${x.who ? `<span class="ttw">${esc(x.who)}</span>` : ""}`;
const isOver = (x, see) => x.date < see.today || (x.date === see.today && (x.allDay ? 1440 : x.end) <= see.minute);
function blockHtml({ lesson: x, left, width }, from, see, strip) {
  const top = (x.start / 60 - from) * HOUR, height = Math.max(28, (Math.min(x.end, 1440) - x.start) / 60 * HOUR - 2), size = height < 50 ? " low" : height < 84 ? " mid" : "";
  return `<button type="button" class="ttb ttc${x.color}${size}${isOver(x, see) ? " over" : ""}" ${about(x)} aria-label="${esc(labelOf(x))}" style="top:${top.toFixed(1)}px;height:${height.toFixed(1)}px;left:calc((100% - ${strip}px) * ${left.toFixed(4)});width:calc((100% - ${strip}px) * ${width.toFixed(4)})"><span class="ttin">${lines(x, (see.dayWidth - strip) * width)}</span></button>`;
}
// Lessons at the same time that have no room beside each other: an arrow at their right edge shows the next ones, and then the first again
const STRIP = 30; // px
const turnHtml = (id, { first, more }, top, height) => (more ? `<button type="button" class="ttturn" data-act="ttturn" data-v="${id}" data-to="${first === more ? 0 : first + 1}" data-k="ttturn-${id}" aria-label="${fill(TEXT.more, { n: more })}" style="top:${top.toFixed(1)}px;height:${height.toFixed(1)}px"><b>+${more}</b>${ic("left")}</button>` : "");
function dayHtml(date, hours, see) {
  const lessons = data.lessonsOn(date), groups = sideBySide(lessons).map((group) => ({ ...group, id: `${date}-${group.start}` }));
  const blocks = groups.map((group) => { const view = inView(group, see.most, see.turns[group.id] ?? 0); return view.items.map((x) => blockHtml(x, hours.from, see, view.more ? STRIP : 0)).join("") + turnHtml(group.id, view, (group.start / 60 - hours.from) * HOUR, (Math.min(group.end, 1440) - group.start) / 60 * HOUR - 2); }).join("");
  const now = date === see.today && see.minute >= hours.from * 60 && see.minute < hours.to * 60 ? `<div class="ttnowline" id="ttnowline" style="top:${((see.minute / 60 - hours.from) * HOUR).toFixed(1)}px"><span class="vh">${fill(TEXT.nowAt, { time: clock(see.minute) })}</span></div>` : "";
  return `<section class="ttcol${date === see.today ? " tttoday" : ""}" aria-label="${dayLong(date)}${date === see.today ? `, ${TEXT.today}` : ""}">${blocks}${now}${lessons.length ? "" : `<p class="vh">${TEXT.freeDay}</p>`}</section>`;
}
// Whole days stand above the hours
const wholeHtml = (days, see) => (days.some((date) => data.lessonsOn(date).some((x) => x.allDay)) ? `<div class="ttwhole"><span class="tthours">${TEXT.allDay}</span>${days.map((date) => `<div>${data.lessonsOn(date).filter((x) => x.allDay).map((x) => `<button type="button" class="ttb ttc${x.color}${isOver(x, see) ? " over" : ""}" ${about(x)} aria-label="${esc(labelOf(x))}"><b>${esc(nameOf(x))}</b></button>`).join("")}</div>`).join("")}</div>` : "");
const headHtml = (days, see) => `<div class="tthead" aria-hidden="true"><span></span>${days.map((date) => `<span${date === see.today ? ' class="tttoday"' : ""}>${weekdayShort(weekdayOf(date))} <b>${dayNumber(date)}</b></span>`).join("")}</div>`;

// Nothing in the days shown: where the next lessons are
function emptyHtml(days, see) {
  if (days.some((date) => data.lessonsOn(date).length)) return "";
  const next = data.dayFrom(days[0]), last = next ? null : data.dayFrom(days[0], -1), to = next ?? last;
  return `<div class="ttempty"><b>${days.length > 1 ? TEXT.freeWeek : TEXT.freeDay}</b>${to ? button(fill(next ? TEXT.next : TEXT.last, { day: dayShort(to) }), "ttgo", "sm", ` data-v="${to}"`) : ""}</div>`;
}
export function gridHtml(see) {
  const days = see.isPhone ? [see.day] : see.days, hours = hoursOf(data.slotsKept()), all = Array.from({ length: hours.to - hours.from }, (_, i) => hours.from + i);
  return `${see.isPhone ? "" : headHtml(days, see)}${wholeHtml(days, see)}<div class="ttgrid" style="--ttn:${all.length}"><div class="tthours" aria-hidden="true">${all.map((h) => `<span>${clock(h * 60)}</span>`).join("")}</div>${days.map((date) => dayHtml(date, hours, see)).join("")}</div>${emptyHtml(days, see)}`;
}

/* ---- The week as a list ---- */
const roomHtml = (x, ui) => { const to = x.room && ui.roomAt(x.room), at = to && (to.href || to.building); return at ? `<a href="${at}">${esc(x.room)}</a>` : esc(x.room || TEXT.noRoom); };
const rowHtml = (x, see, ui) => `<li class="ttrow ttc${x.color}${isOver(x, see) ? " over" : ""}"><span class="tttime">${timeOf(x)}</span><i aria-hidden="true"></i><div><button type="button" ${about(x)}><b>${esc(nameOf(x))}</b></button><p>${[typeOf(x), roomHtml(x, ui), esc(x.who)].filter(Boolean).join(" · ")}</p></div></li>`;
function listHtml(see, ui) {
  const days = see.days.filter((date) => data.lessonsOn(date).length); if (!days.length) return `<div class="ttlist">${emptyHtml(see.days, see)}</div>`;
  return `<div class="ttlist">${days.map((date) => `<section class="panel"><h3>${dayLong(date)}${date === see.today ? ` <em class="ttnew">${TEXT.today}</em>` : ""}</h3><ul>${data.lessonsOn(date).map((x) => rowHtml(x, see, ui)).join("")}</ul></section>`).join("")}</div>`;
}
export const weekHtml = (see, ui) => `${barHtml(see)}<div id="ttweekin" class="ttin2">${see.asList ? listHtml(see, ui) : `${see.isPhone ? daysHtml(see) : ""}<div id="ttswipe">${gridHtml(see)}</div>`}</div>`;

/* ---- The courses, and what can be done ---- */
const partOf = (s) => { const [a, b] = [s.dates[0], s.dates.at(-1)]; return !a ? TEXT.none : a === b ? fill(TEXT.only1, { from: dayShort(a) }) : fill(TEXT.part, { from: dayShort(a), to: dayShort(b) }); };
const slotRow = (s) => `<li><button type="button" class="ttslot${s.isHidden ? " off" : ""}" data-act="ttslot" data-key="${esc(s.key)}" data-k="row|${esc(s.key)}"><span><b>${[typeOf(s), slotTime(s)].filter(Boolean).join(", ")}</b><small>${[s.room ? esc(s.room) : TEXT.noRoom, partOf(s)].join(" · ")}</small></span>${s.isHidden ? `<em>${TEXT.hidden}</em>` : ic("go")}</button></li>`;
const courseHtml = (c) => `<li class="panel ttcourse ttc${c.color}${c.isHidden ? " off" : ""}"><header><i aria-hidden="true"></i><div><h3>${esc(nameOf(c))}</h3><p>${[c.no, ...c.who].filter(Boolean).map(esc).join(" · ")}</p></div>${c.isHidden ? button(TEXT.show, "ttshow", "sm", ` data-v="${esc(c.course)}" aria-label="${fill(`${TEXT.show}: {name}`, { name: nameOf(c) })}"`) : button(TEXT.change, "ttcourse", "sm", ` data-v="${esc(c.course)}" aria-label="${fill(`${TEXT.change}: {name}`, { name: nameOf(c) })}"`)}</header>${c.isHidden ? "" : `<ul>${c.slots.map(slotRow).join("")}</ul>`}</li>`;
const COURSES_MOST = 12;
export function coursesHtml(see) {
  const all = data.courses(), shown = see.allCourses ? all : all.slice(0, COURSES_MOST); if (!all.length) return "";
  return `<section class="ttcourses"><h2>${TEXT.courses}</h2><ul class="ttcs">${shown.map(courseHtml).join("")}</ul>${all.length > COURSES_MOST ? button(see.allCourses ? TEXT.few : fill(TEXT.all, { n: all.length }), "ttall") : ""}</section>`;
}
const doRow = (name, act, title, text, tone = "gr") => `<button type="button" class="srow" data-act="${act}" data-k="row-${act}"><span class="sic ${tone}">${ic(name)}</span><span class="st"><b>${title}</b><small>${text}</small></span>${ic("go")}</button>`;
export function optionsHtml(hasAsks) {
  const newer = data.fileDay() ? fill(TEXT.newerText, { day: dayFull(data.fileDay()) }) : TEXT.newerFirst;
  return `<section class="ttoptions"><h2>${TEXT.options}</h2><div class="scard">${hasAsks ? doRow("check", "ttask", TEXT.times, TEXT.timesText) : ""}${doRow("plus", "ttadd", TEXT.add, TEXT.addText, "bl")}
    <label class="srow ttfile"><span class="sic vi">${ic("cal")}</span><span class="st"><b>${data.fileDay() ? TEXT.newer : TEXT.choose}</b><small>${newer}</small></span>${ic("go")}<input type="file" class="vh" accept=".ics,text/calendar" data-k="ttfile"></label>
    ${doRow("trash", "ttdelete", TEXT.remove, TEXT.removeText, "ttred")}</div><p class="ttonly">${ic("lock")}<span>${TEXT.only}</span></p></section>`;
}
