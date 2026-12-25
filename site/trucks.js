// The food trucks on campus (data/foodtrucks.json, written by scripts/fetch_foodtrucks.py): which ones fit the filters, whether
// they are really there, and how they look: a card, a row, the popup, a pin on the map, a line in the search.
// The plan goes on through the holidays. What isn't true of it is marked in the file ("off", "unsure", see
// scripts/truck_season.py); closures come on top here, as for everything else.
// Hearts: "truck:<id>" in the saved places ("favs"), so they are synced with them.
import { sentences, dateText, joined, t as tx } from "./js/i18n.js";
import { esc, ic, iso } from "./logic.js";
import { DIET, KIND, TAG_LABEL, hideWords, tri } from "./mensa.js";

// What belongs to the page, from app.js: data, on, filters, date, moment, meal, today, closure, closedUni, closedTag, closing, holiday,
// heart, share, isSaved, away, allergens, scrolling
let app = null;
export const startTrucks = (page) => { app = page; };

export const truckKey = (id) => `truck:${id}`;
const mins = (time) => { const [h, m] = String(time).split(":").map(Number); return h * 60 + m; };
const hours = (v) => `${v.from}–${v.to}`;
const noon = (date) => new Date(`${date}T12:00`);
const day = (date, how = { day: "numeric", month: "short" }) => dateText(noon(date), how);
const dayAndDate = (date) => day(date, { weekday: "short", day: "numeric", month: "short" });
const safe = (url) => (/^https:\/\//.test(url || "") ? url : "");
const outLink = (url, text, cls = ' class="where"') => `<a${cls} href="${esc(url)}" target="_blank" rel="noopener">${text}</a>`;
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return tx("trucks.theirSite"); } };

/* ---- Which ones ---- */
const saysVegan = (t) => !!t.tags?.includes("vegan") || !!t.menu?.dishes.some((d) => d.veg === "vegan");
const saysVegi = (t) => saysVegan(t) || !!t.tags?.includes("vegetarian") || !!t.menu?.dishes.some((d) => d.veg);

// Can a truck fit these dish filters at all? Not if only soups, desserts or buffets are wanted, or only some mensas
const anyFits = (hide) => !KIND.some((k) => tri(hide[k]) === 1) && !Object.values(hide.mx || {}).includes(1);
// Only vegan or vegetarian dishes: the trucks that say they have some. Which meat, they don't say
function dietFits(t, hide) {
  const only = DIET.filter((k) => tri(hide[k]) === 1);
  if (!only.length || !only.every((k) => k === "vegan" || k === "vegi")) return true;
  return only.includes("vegi") ? saysVegi(t) : saysVegan(t);
}
const wordsFit = (t, words) => !words.some((w) => `${t.name} ${t.what || ""}`.toLowerCase().includes(w));

// The visits that fit the filters: uni "" for both, hide as the Mensa filters are kept, inPlace: the campus or building picked
export function truckVisits(ft, { uni = "", hide = {}, inPlace = () => true }) {
  if (!ft?.visits || !anyFits(hide)) return [];
  const words = hideWords(hide.words);
  return ft.visits.filter((v) => {
    const p = ft.places?.[v.place], t = ft.trucks?.[v.t];
    if (!p || !t) return false;
    if (uni && p.uni !== "both" && p.uni !== uni) return false; // the Zentralbibliothek belongs to both
    return inPlace(p) && dietFits(t, hide) && wordsFit(t, words);
  });
}
// There at lunch or at dinner, or right now
const MEALS = { lunch: [660, 900], dinner: [1020, 1320] };
export function thereAt(v, meal, now) {
  const from = mins(v.from), to = mins(v.to), [start, end] = MEALS[meal];
  return (from < end && to > start) || (v.date === now.date && from <= now.t && now.t < to);
}

/* ---- Is it there? ---- */
// now: the moment the page shows, { date, t: minutes }; closed: the closure that counts for it, or null
// → { k, text, icon, tone (as .wtag has them), here: it comes that day and hasn't left, times: the text leaves out the hours }
const state = (k, text, icon, tone, more = {}) => ({ k, text, icon, tone, here: false, times: true, ...more });
export function truckState(v, now, closed = null) {
  if (closed || v.off) return state("closed", tx("closed.word"), "x", "no", { times: false });
  if (v.cancelled) return state("cancelled", tx("trucks.cancelled"), "x", "no");
  if (v.sold) return state("sold", tx("trucks.sold"), "x", "no");
  if (v.unsure) return state("unsure", tx("trucks.unsure"), "alert", "guess", { here: v.date !== now.date || now.t < mins(v.to) });
  if (v.date !== now.date) return state("later", hours(v), "clock", "plain", { here: v.date > now.date, times: false });
  if (now.t >= mins(v.to)) return state("gone", tx("trucks.gone", { time: v.to }), "clock", "plain", { times: false });
  if (now.t >= mins(v.from)) return state("open", tx("mensa.openUntil", { time: v.to }), "check", "fact", { here: true, times: false });
  return state("soon", tx("trucks.opensAt", { time: v.from }), "clock", "plain", { here: true, times: false });
}
const stateOf = (v) => truckState(v, app.moment(), app.closure(v));
export const isThere = (v) => stateOf(v).k === "open", span = (v) => [mins(v.from), mins(v.to)];
// "Open until 14:00" becomes "Closes in 25 min" (closing in app.js); how: "both" in the popup
const orClosing = (s, v, html, how) => (s.k === "open" ? app.closing(v, how, html) : html);
const chip = (s, v, how) => orClosing(s, v, `<span class="wtag ${s.tone}">${ic(s.icon)}${esc(s.text)}</span>`, how) + (s.times ? `<small class="tkh">${esc(hours(v))}</small>` : "");

// The hearts first among those that are there, then what is open, what opens next, what is near. Those that left or are closed last
const ORDER = ["open", "soon", "later", "unsure", "gone", "sold", "cancelled", "closed"];
export function sorted(list, stateFor, isSaved, far) {
  const keys = new Map(list.map((v) => {
    const s = stateFor(v);
    return [v, [s.here ? 0 : 1, s.here && isSaved(v) ? 0 : 1, ORDER.indexOf(s.k), mins(v.from), far(v)]];
  }));
  const by = (a, b) => { const x = keys.get(a), y = keys.get(b), i = x.findIndex((n, j) => n !== y[j]); return i < 0 ? 0 : x[i] - y[i]; };
  return [...list].sort(by);
}

/* ---- Why there are none: the season at ETH, closures, the lecture-free time ---- */
const ETH_AREAS = { Zentrum: "ez", "Hönggerberg": "hb" };
const inSpan = (spans, date) => (spans || []).some(([first, last]) => first <= date && date <= last);
// The next day that trucks come to this campus, as far as the dates are known: none, if the next season isn't
function nextDay(spans, date, closed) {
  const last = (spans || []).map((s) => s[1]).sort().at(-1) || "", d = noon(date);
  for (;;) {
    d.setDate(d.getDate() + 1);
    const next = iso(d);
    if (next > last) return null;
    if (d.getDay() % 6 && inSpan(spans, next) && !closed(next)) return next;
  }
}
// One campus of ETH on a day: null if trucks come, else what to say about it. isNone: it says that there are none
function ethNote(spans, date, closed, where) {
  const shut = closed(date);
  if (!shut && inSpan(spans, date)) return null;
  const next = nextDay(spans, date, closed); if (next) return { isNone: true, text: tx("trucks.noneUntil", { where, day: day(next) }) };
  const ended = (spans || []).map((s) => s[1]).filter((last) => last < date).sort().at(-1);
  return ended ? { isNone: false, text: tx("trucks.seasonEnded", { where, day: day(ended) }) } : { isNone: true, text: tx("trucks.noneNow", { where }) };
}
// closed: (uni, date) → the closure of that university or null; list: the visits shown
export const dayNotes = (...a) => notesOf(...a).map(({ text }) => text);
function notesOf(ft, date, { uni = "", area = "" }, closed, list = []) {
  const notes = [], campuses = uni === "uzh" ? [] : Object.keys(ETH_AREAS).filter((c) => !area || ETH_AREAS[c] === area);
  const spans = ft.season?.spans || {}, eth = (where) => campuses.map((c) => ethNote(spans[c], date, (d) => closed("eth", d), where || `ETH ${c}`));
  const same = new Set(eth("ETH").map((note) => note?.text)).size === 1 && !area;
  if (campuses.length && ft.season) notes.push(...(same ? eth("ETH").slice(0, 1) : eth("")));
  if (uni !== "eth" && (!area || area === "ir")) {
    const shut = closed("uzh", date);
    if (shut) notes.push({ text: shut.to ? tx("trucks.irchelUntil", { day: day(shut.to) }) : tx("trucks.irchelClosed") });
    else if (list.some((v) => v.unsure === "lectures")) notes.push({ text: tx("trucks.irchelLectures") });
  }
  return notes.filter(Boolean);
}

/* ---- How they look ---- */
// Its photo, else its logo, else a plain tile. Each is the next one's stand-in when it doesn't load (picGone)
const noPic = `<span class="nopic">${ic("truck")}</span>`;
const logoOf = (t) => safe(t.logo);
const photosOf = (t) => (t.photos || []).map(safe).filter(Boolean);
function pic(t, w, h) {
  const photo = photosOf(t)[0], logo = logoOf(t);
  if (!photo && !logo) return noPic;
  return `<img src="${esc(photo || logo)}"${photo && logo ? ` data-logo="${esc(logo)}"` : ""}${photo ? "" : ' class="logo"'} width="${w}" height="${h}" alt="" loading="lazy" decoding="async">`;
}
// A photo that doesn't load: true if it was a truck's
export function picGone(im) {
  if (!im.closest(".trk")) return false;
  if (im.closest(".swipe")?.childElementCount > 1) im.remove();
  else if (im.dataset.logo) { im.src = im.dataset.logo; im.className = "logo"; delete im.dataset.logo; }
  else im.outerHTML = noPic;
  return true;
}
const dietTag = (t, cls) => {
  if (!saysVegi(t)) return "";
  const [emo, name] = saysVegan(t) ? ["🌱", TAG_LABEL.vegan] : ["🥦", TAG_LABEL.vegi];
  return `<span class="${cls}"><span class="emo">${emo}</span>${tx("trucks.options", { name })}</span>`;
};
const placeLink = (v, p) => `<a class="ml" href="#map" data-act="truckmap" data-v="${esc(v.t)}" data-date="${v.date}">${ic("pin")}<span>${esc(p.name)}</span></a>`;
const walkTag = (v) => { const far = app.away(v.pos); return `<span class="wk" aria-label="${esc(far.long)}">${ic("walk")}${esc(far.text)}</span>`; };

function card(v) {
  const ft = app.data(), t = ft.trucks[v.t], s = stateOf(v), c = app.closure(v);
  return `<article class="card dc trk${s.here ? "" : " off"}" data-id="t${esc(v.t)}">
    <div class="ph">${pic(t, 480, 360)}${app.heart(truckKey(v.t), t.name)}${dietTag(t, "chip tag")}</div>
    <div class="db">
      <h3><a href="#truck-${esc(v.t)}">${esc(t.name)}</a></h3>
      <div class="r1"><span class="loc">${placeLink(v, ft.places[v.place])}<i class="sep"></i>${walkTag(v)}</span></div>
      <p class="ds">${esc(t.what || tx("trucks.word"))}</p>
      ${app.allergens()}${s.here ? app.holiday(ft.places[v.place].uni, v.date) : ""}
      <div class="fo">${c ? app.closedTag(c) : chip(s, v)}</div>
    </div></article>`;
}
function row(v, withDay = false) {
  const ft = app.data(), t = ft.trucks[v.t], p = ft.places[v.place], s = stateOf(v), c = app.closure(v);
  const saved = app.isSaved(truckKey(v.t)), when = withDay ? `${v.date === app.today() ? tx("day.todayTitle") : dayAndDate(v.date)}, ` : "";
  return `<li class="drow trk${saved ? " fav" : ""}${s.here ? "" : " off"}" data-truck="${esc(v.t)}"><span class="dp">${pic(t, 80, 68)}${app.heart(truckKey(v.t), t.name, "mini")}</span>
    <div class="dn"><a href="#truck-${esc(v.t)}">${esc(t.name)}</a><p>${esc(t.what || tx("trucks.word"))}</p>
      <p class="tkw">${esc(when)}${esc(p.name)} · ${esc(app.away(v.pos).text)}</p>${app.allergens()}${s.here ? app.holiday(p.uni, v.date) : ""}</div>
    <div class="dr">${c ? app.closedTag(c) : chip(s, v)}</div></li>`;
}

/* ---- The section on the Mensa page ---- */
const shownVisits = () => truckVisits(app.data(), app.filters());
const farOf = (v) => app.away(v.pos).m;
const inOrder = (list) => sorted(list, stateOf, (v) => app.isSaved(truckKey(v.t)), farOf);
// The plan has the next 7 days, from the day it was read
const planEnds = (ft) => { const d = new Date(ft.generated); d.setDate(d.getDate() + 6); return iso(d); };
// Nothing that day, in one line
function noneText(ft, date, word) {
  if (date < app.today()) return tx("trucks.planAhead");
  if (date > planEnds(ft)) return tx("trucks.planUpTo", { day: dayAndDate(planEnds(ft)) });
  const all = truckVisits(ft, { ...app.filters(), hide: {} }).filter((v) => v.date === date && thereAt(v, app.meal(), app.moment()));
  return tx(all.some((v) => stateOf(v).here) ? "trucks.noneFit" : app.meal() === "dinner" ? "trucks.noneDinner" : "trucks.none", { when: word });
}
const dayVisits = () => shownVisits().filter((v) => v.date === app.date() && thereAt(v, app.meal(), app.moment()));
export const anyThere = () => !!app.on() && dayVisits().some((v) => stateOf(v).k !== "closed");
// as: "cards" or "rows"; word: "today", "on Monday". Those that are closed only show below others that aren't
export function sectionHtml(as, word) {
  const ft = app.data(), date = app.date(); if (!app.on() || !ft?.visits) return "";
  const there = anyThere(), list = there ? inOrder(dayVisits()) : [], notes = notesOf(ft, date, app.filters(), app.closedUni, list);
  if (!there && !notes[0]?.isNone) notes.unshift({ text: noneText(ft, date, word) });
  const html = !there ? "" : as === "cards" ? `<div class="grid dgrid">${list.map(card).join("")}</div>`
    : `<section class="mbox on"><ul class="drows">${list.map((v) => row(v)).join("")}</ul></section>`;
  return `<div class="head sec0" id="trucks"><h2>${tx("trucks.title", { when: word })}</h2>${notes.length ? `<p>${esc(sentences(...notes.map(({ text }) => text)))}</p>` : ""}</div>${html}`;
}

/* ---- Saved ---- */
export const savedTrucks = () => Object.keys(app.data()?.trucks || {}).filter((id) => app.isSaved(truckKey(id)));
// Its next visit that isn't surely off, from now on
const nextVisit = (id) => {
  const L = (app.data()?.visits || []).filter((v) => v.t === id && v.date >= app.today());
  return L.find((v) => stateOf(v).here) || null;
};
const restRow = (id) => {
  const t = app.data().trucks[id];
  return `<li class="drow trk fav" data-truck="${esc(id)}"><span class="dp">${pic(t, 80, 68)}${app.heart(truckKey(id), t.name, "mini")}</span>
    <div class="dn"><a href="#truck-${esc(id)}">${esc(t.name)}</a><p>${esc(t.what || tx("trucks.word"))}</p><p class="tkw">${tx("trucks.notNextDays")}</p></div><div class="dr"></div></li>`;
};
export function savedHtml() {
  const rows = savedTrucks().map((id) => [id, nextVisit(id)]).sort(([, a], [, b]) => !a - !b || (a && b ? a.date.localeCompare(b.date) : 0));
  return `<section class="mbox on"><ul class="drows">${rows.map(([id, v]) => (v ? row(v, true) : restRow(id))).join("")}</ul></section>`;
}

/* ---- The popup ---- */
const OLD = 92; // days: a menu that was read longer ago is only linked
const isOld = (checked) => (noon(app.today()) - noon(checked)) / 864e5 > OLD;
function menuHtml(t) {
  const m = t.menu, page = safe(t.menuPage) || safe(m?.source); if (!page) return "";
  if (!m || isOld(m.checked)) return `<h3 class="gkh">${tx("trucks.menu")}</h3><p class="xs">${outLink(page, tx("trucks.menuOnSite"), "")}</p>`;
  const price = (p) => (/^\d+([.,]\d\d)?$/.test(p || "") ? `CHF ${p}` : p || "");
  const dishes = m.dishes.map((d) => `<li><i class="dot${d.veg ? " g" : ""}"></i><span>${esc(d.name)}</span><small>${d.veg === "vegan" ? tx("diet.veganLow") : d.veg === "vegetarian" ? tx("diet.vegiLow") : esc(d.veg || "")}</small><em>${esc(price(d.price))}</em></li>`).join("");
  return `<h3 class="gkh">${tx("trucks.menu")}</h3><ul class="rlist">${dishes}</ul>
    <p class="xs">${tx("trucks.menuFrom", { site: outLink(safe(m.source), tx("trucks.theirSite"), ""), day: esc(day(m.checked, { day: "numeric", month: "short", year: "numeric" })) })}</p>`;
}
function photosHtml(t, v) {
  const L = photosOf(t), logo = logoOf(t), n = L.length;
  const all = n ? L.map((u, i) => `<img src="${esc(u)}"${logo ? ` data-logo="${esc(logo)}"` : ""} alt="${tx("trucks.photoOf", { n: i + 1, name: esc(t.name) })}"${i ? ' loading="lazy"' : ""} decoding="async">`).join("") : pic(t, 480, 360);
  const turn = (step, label) => `<button type="button" class="swb${step > 0 ? " flip" : ""}" data-act="truckphoto" data-v="${step}" aria-label="${label}">${ic("left")}</button>`;
  return `<div class="xph"><div class="swipe"${n > 1 ? ` tabindex="0" role="group" aria-label="${tx("trucks.photos", { n })}"` : ""}>${all}</div>${n > 1 ? turn(-1, tx("trucks.photoBefore")) + turn(1, tx("trucks.photoNext")) : ""}${v ? `<span class="wpill">${ic("walk")}${esc(app.away(v.pos).long)}</span>` : ""}</div>`;
}
// After the last photo comes the first
export const turnPhoto = (button) => {
  const box = button.parentElement.querySelector(".swipe"), n = box.childElementCount, at = Math.round(box.scrollLeft / box.clientWidth);
  box.scrollTo({ left: ((at + +button.dataset.v + n) % n) * box.clientWidth, behavior: app.scrolling() });
};

const DOT = { fact: "g", guess: "a", no: "r", plain: "" };
const weekLine = (v) => {
  const s = stateOf(v), p = app.data().places[v.place], word = ["later", "soon"].includes(s.k) ? "" : s.text;
  return `<li><i class="dot ${DOT[s.tone]}"></i><span>${v.date === app.today() ? tx("day.todayTitle") : dayAndDate(v.date)}, ${esc(p.name)}</span><small>${esc(hours(v))}</small><em class="${{ no: "r", guess: "a", fact: "g" }[s.tone] || "n"}">${esc(word)}</em></li>`;
};
const fact = (icon, title, text) => `<li><span class="sic gr">${ic(icon)}</span><div><b>${title}</b>${text ? `<small>${text}</small>` : ""}</div></li>`;
function factsHtml(t, p) {
  const web = safe(t.web), from = safe(t.photosFrom), plan = safe(p?.link), L = [];
  if (t.pay?.length) L.push(fact("coin", tx("trucks.pay"), esc(t.pay.join(", "))));
  if (web) L.push(fact("globe", outLink(web, tx("trucks.theirSiteTitle")), esc(hostOf(web))));
  if (plan) L.push(fact("cal", outLink(plan, tx("trucks.plan")), esc(hostOf(plan))));
  if (from) L.push(fact("spark", outLink(from, tx("trucks.photosTitle")), tx("trucks.from", { name: esc(hostOf(from)) })));
  return L.length ? `<h3 class="gkh">${tx("place.goodToKnow")}</h3><ul class="gk">${L.join("")}</ul>` : "";
}
// The visit the popup is about: on the day the page shows, else the next one
const visitOf = (id, date = app.date()) => {
  const L = (app.data()?.visits || []).filter((v) => v.t === id), on = L.filter((v) => v.date === date);
  return on.find((v) => stateOf(v).here) || on[0] || nextVisit(id);
};
// Why it isn't there or not confirmed, in a sentence
const REASON = {
  holiday: tx("trucks.uniClosed"), lectures: tx("trucks.irchelSome"),
  coffee: tx("trucks.coffee"),
};
const reason = (v) => {
  if (app.closure(v)) return "";
  if (v.off === "season" || v.unsure === "season") return dayNotes(app.data(), v.date, { uni: "eth", area: ETH_AREAS[app.data().places[v.place].campus] }, app.closedUni)[0] || "";
  return REASON[v.off || v.unsure] || "";
};
function whenHtml(v) {
  const ft = app.data(), p = ft.places[v.place], c = app.closure(v), s = stateOf(v), why = reason(v), t = ft.trucks[v.t];
  const time = `${v.date === app.today() ? tx("day.todayTitle") : dayAndDate(v.date)}, ${hours(v)}`;
  return `<div class="dmeta">${dietTag(t, "chip tag")}${placeLink(v, p)}${c ? app.closedTag(c) : chip({ ...s, times: false }, v, "both")}${app.allergens()}</div>
    <p class="xs">${esc(time)} · ${esc(v.where || p.addr)}${v.note ? ` (${esc(v.note)})` : ""}</p>${why ? `<p class="xs">${esc(why)}</p>` : ""}`;
}
// The buttons: to the truck on days it comes, else to its website
const footHtml = (id, t, v) => {
  const web = safe(t.web), there = v && stateOf(v).here;
  const way = there ? `<a class="btn main" href="#map" data-act="truckmap" data-v="${esc(id)}" data-date="${v.date}">${ic("map")}${tx("common.onMap")}</a><a class="btn dir" href="${esc(directions(v.pos))}" target="_blank" rel="noopener">${ic("go")}${tx("map.directions")}</a>`
    : web ? `<a class="btn main" href="${esc(web)}" target="_blank" rel="noopener">${ic("globe")}${tx("common.website")}</a>` : "";
  return `<div class="pfoot">${way}${app.heart(truckKey(id), t.name, "sq")}</div>`;
};
const directions = (pos) => `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${pos.join(",")}`;
export function popupHtml(id) {
  const ft = app.data(), t = ft?.trucks?.[id]; if (!t) return "";
  const v = visitOf(id), end = noon(app.today()); end.setDate(end.getDate() + 6);
  const week = ft.visits.filter((x) => x.t === id && x.date >= app.today() && x.date <= iso(end));
  return `${app.share({ title: t.name, text: joined(t.name, tx("trucks.word"), t.what), link: `truck-${id}` })}<div class="pd dd trk">${photosHtml(t, v)}
    <div class="pdh"><h2 id="st" tabindex="-1">${esc(t.name)}</h2></div>
    ${v ? whenHtml(v) : `<div class="dmeta">${dietTag(t, "chip tag")}${app.allergens()}</div>`}
    <p class="ddesc"><b>${esc(t.what || tx("trucks.word"))}</b>${t.about ? `<br>${esc(t.about)}` : ""}</p>
    <h3 class="gkh">${tx("day.thisWeek")}</h3>${week.length ? `<ul class="rlist">${week.map(weekLine).join("")}</ul>` : `<p class="xs">${tx("trucks.not7Days")}</p>`}
    ${menuHtml(t)}${factsHtml(t, v && ft.places[v.place])}</div>
    ${footHtml(id, t, v)}`;
}

/* ---- The map and the search ---- */
// Where "Show on map" goes: { campus, pos, date, t: a time it is there }
export const spotOf = (id, date) => {
  const v = visitOf(id, date);
  return v && { campus: app.data().places[v.place].campus, pos: v.pos, date: v.date, t: Math.max(mins(v.from), Math.min(720, mins(v.to) - 30)) };
};
// The trucks that come that day, at their own spot; next to the pins of the buildings
export function pinsHtml(campus) {
  const ft = app.data(); if (!app.on() || !ft?.visits) return "";
  const now = app.moment(), list = shownVisits().filter((v) => v.date === app.date() && ft.places[v.place].campus === campus && thereAt(v, app.meal(), now));
  return inOrder(list).map((v) => [v, stateOf(v)]).filter(([, s]) => s.here).map(([v, s]) => {
    const name = ft.trucks[v.t].name;
    return `<button class="pin tk${s.k === "unsure" ? " maybe" : ""}" type="button" data-truck="${esc(v.t)}" data-spot="${v.pos.join(",")}" aria-label="${esc(tx("trucks.pin", { name, state: s.text }))}"><span class="b">${ic("truck")}<span>${esc(name)}</span></span></button>`;
  }).join("");
}
// All trucks the plan had in the last months: found by name, by what they serve and by the dishes of their menu
export function searchEntries(end) {
  const ft = app.data(); if (!app.on() || !ft?.trucks) return [];
  return Object.entries(ft.trucks).map(([id, t]) => {
    const v = nextVisit(id), p = v && ft.places[v.place];
    const unis = new Set(ft.visits.filter((x) => x.t === id).map((x) => ft.places[x.place].uni));
    return {
      h: `#truck-${id}`, truck: id, n: t.name, s: `${tx("trucks.word")}${t.what ? `, ${t.what}` : ""}`,
      e: () => { const next = nextVisit(id), s = next && stateOf(next); if (s?.k === "open") return `<em class="g">${orClosing(s, next, esc(s.text))}</em>`; return end(!s ? "" : next.date === app.today() ? s.text : dayAndDate(next.date), s && DOT[s.tone]); },
      img: photosOf(t)[0] || logoOf(t), ic: "truck", b: p?.building || (p ? "ZB" : ""), u: unis.size === 1 ? [...unis][0] : "both", r: 2,
      w: `${t.name} ${t.what || ""} ${t.about || ""} ${(t.menu?.dishes || []).map((d) => d.name).join(" ")} ${saysVegan(t) ? "vegan" : ""} ${saysVegi(t) ? "vegetarian" : ""} food truck foodtruck`,
    };
  });
}
