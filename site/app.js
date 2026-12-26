// PolyUni Room Finder: one page for study places, classrooms, the mensas, a 3D campus map and trends.
// The layout follows the design a friend made (the "Room finder website" artifact); everything shown comes from the
// real data in data/*.json (updated by the GitHub workflow). Where there is no data the page says so.
import { atStart, dateText, joined, lang, LANGUAGES, READY, sentence, sentences, t as tx, weekdayName } from "./js/i18n.js";
import { esc, ic, iso, BUILDINGS, BUILDING_NAMES, campusOf, uniOf, ofUniversity, roomTitle, withExtra, openSpan, parseClosures, closureOn, allClosed, untilText, closedText, opensText, madeOf, stayLevel, parseExamHours, examLines, examHoursOn, examHoursText, examLineText, phaseOn, forecastOn, examModeOn, quietFirst, openingOn, hoursMayDiffer, HOLIDAY_NOTE, minutesLeft, closingText, tooLate, hoursText } from "./logic.js";
import { nowMs, nowDate, realMs, showMoment } from "./clock.js";
import { SEASONS, pickedSeason, seasonLook } from "./seasons.js";
import { skyAt } from "./sun.js";
import { forcedSky, weatherNow } from "./weather.js";
import { drawWeather, sayWeather } from "./js/weather-box.js";
import * as mensa from "./mensa.js";
import * as trucks from "./trucks.js";
import { ALLERGENS, TRACES, allergenNote, isAllergenKey, keyOf, leftOut, sayNames } from "./allergens.js";
import { mensaPlan } from "./mensa-plan.js";
import { dishWhen } from "./dish-when.js";
import * as sync from "./sync.js";
import { askService, features, learnFeatures, loginMayBeOn, loginOn } from "./js/service.js";
import { dishLink, dishOf, mensaLink, mensaOf, placeLink, placeOf, readLink, roomLink, roomOf, siteAddress, slug, wordsOf } from "./js/links.js";
import { shareActions, shareButton } from "./js/share.js";
import { flag, flagSelect } from "./js/flags.js";
import { quickLinks, quickSection } from "./js/quick-links.js";
import { endRound, filesOf, isOff, isPoor, startRound } from "./js/offline/net.js";
import * as offline from "./js/offline/keep.js";
import * as outbox from "./js/offline/outbox.js";
import { counting, pageOpened, startCounting } from "./js/hits/main.js";
import { profiles, profileOn, keptBy, lacksAllergens, saveProfile, dropProfile } from "./profiles.js";
import { addBanner, initAddApp } from "./addapp.js";
import { cardAgain, comeAgain, firstLook, isTourDue, lookAway, lookIn, tourShown, tourStarted } from "./tour-due.js";
import { startBuddy } from "./buddy.js";
import { keepFocus, moveInMenu, stayInside, trace } from "./focus.js";
import { asItWas, fetchPhotos, loadAhead, openWay, photosIn, smaller, startPhotos, thrifty } from "./photos.js";

const ETH = "https://ethz.ch";
firstLook(); // for the guided tour, before anything is kept
// store.trial: what is set while the tour shows how things work. It is never kept, and gone when the tour ends. Meanwhile the pages
// are as a new visitor sees them: only the look and Animations stay as they were set. The language is no trial, it is always kept
const store = {
  trial: null,
  get(k, d) { if (store.trial && !["theme", "still"].includes(k)) return store.trial.get(k) ?? d; try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { if (store.trial && k !== "lang") { store.trial.set(k, v); return; } try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: not kept */ } },
};
startCounting({ page: () => S.tab, busy: () => !!store.trial }); // js/hits/: which pages are opened and what goes wrong, not in the tour
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
const dur = (m) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return [h && tx("time.h", { n: h }), (r || !h) && tx("time.min", { n: r })].filter(Boolean).join(" "); };

const OPEN = 420, CLOSE = 1320;
const DAYNAMES = [0, 1, 2, 3, 4, 5, 6].map((i) => weekdayName(i)), DAYS3 = DAYNAMES.map((_, i) => weekdayName(i, "short")); // Monday first
const CAMPUSES = ["Zentrum", "Hönggerberg", "Irchel", "Oerlikon"];
const mins = (t) => { const m = String(t || "").match(/(\d{1,2})[:.](\d\d)/); return m ? +m[1] * 60 + +m[2] : null; };
const minsOf = (d) => d.getHours() * 60 + d.getMinutes(); // minutes since midnight

// "Reduce motion" on the device. Only for what Animations is until it is set by hand: everything else asks calm or isLimited()
const motion = matchMedia("(prefers-reduced-motion: reduce)"), lessMotion = () => motion.matches;

/* ---- The clock: the real one. Weekdays only for classrooms and menus; at the weekend the next week is shown. ---- */
let NOWD = nowDate(), NOW = minsOf(NOWD), WD = (NOWD.getDay() + 6) % 7, NS = Math.floor(NOW / 30);
const WEEKEND = () => WD > 4;
const TD = () => (WEEKEND() ? 0 : WD); // the weekday the pages start on
const T0 = () => Math.min(1290, Math.max(420, NS * 30)); // "now" on the time sliders
const tick = () => { NOWD = nowDate(); NOW = minsOf(NOWD); WD = (NOWD.getDay() + 6) % 7; NS = Math.floor(NOW / 30); };
const weekDates = (base) => {
  const d = base ? new Date(`${base}T12:00`) : new Date(NOWD);
  const w = (d.getDay() + 6) % 7;
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - w + (!base && WEEKEND() ? 7 : 0));
  return [0, 1, 2, 3, 4].map((i) => { const x = new Date(d); x.setDate(d.getDate() + i); return iso(x); });
};
const todayIso = () => iso(NOWD);
const DATE = () => dateText(NOWD, { weekday: "long", day: "numeric", month: "long" });

/* ---- Pictures: ETH's own photos of its study places, else a model of the building, else a piece of the street map ---- */
const RENDERS = new Set("AFL AND BIM BIN BOT C1R CAB CHN CLA ETA ETF ETZ FRE GLC GLT HAH HCI HCP HG HIL HIT HPH HPI HPK HPL HPR HPT HPV HWC IFW KAA KAB KO2 KOL PEA PET PLG PLK PLM RAA RAE RAG RAI RAK SOC SOD TEL TFA WIH Y01 Y15 Y27 Y63 ZB ZOA MEN ML MM OCT Y21".split(" "));
const render3 = (b) => (RENDERS.has(b) ? `img/${document.documentElement.dataset.mode === "dark" ? "bd" : "b"}/${b}.webp` : ""); // dark pages get the night renders
// No model picture of this building yet: the 3D picture of its campus instead (never a flat top view or street map)
const CAMPUS_PIC = { Zentrum: "HG", "Hönggerberg": "HPH", Irchel: "Y15", Oerlikon: "OCT" };
const campPic = (c) => `img/${document.documentElement.dataset.mode === "dark" ? "cd" : "c"}/${CAMPUS_PIC[c]}.webp`; // the campus from further away (scripts/render_night.html)
const bfill = (b, cls = "") => D.b[b] ? img(render3(CAMPUS_PIC[D.b[b].c] || "HG"), "", cls) : "";

/* ---- The data, in one shape (D) for every page ---- */
let D = { days: [], b: {}, spaces: [], rooms: [], mensas: [], dishes: [], runknown: [], munknown: [] }, RAW = {},
  META = { updated: null, roomsAt: null, menusAt: null, run: null, loaded: false };
const FEATKEY = {
  "aus.rollstuhl": "wheel", "aus.stromviel": "sockets", "aus.stromwenig": "fewsockets", "um.laut": "lively", "um.normal": "somenoise", "um.ruhig": "quiet", "aus.fenster": "sun",
  "food.cafeteria": "cafe", "food.mensa": "mensa", "work.gruppe": "group", "work.coworking": "group", "aus.bildschirmap": "monitors"
};
const bset = (b) => {
  if (!b || D.b[b] || !BUILDINGS[b]) return;
  const [y, x] = BUILDINGS[b];
  D.b[b] = { n: BUILDING_NAMES[b] || (/^Y\d\d$/.test(b) ? tx("place.irchel") : ""), y, x, c: campusOf(b), u: uniOf(b) };
};
// Opening hours on a weekday as [open, close] minutes (null: closed, undefined: not known)
const hoursOn = (hours, wd) => (hours?.length ? openSpan(hours, (wd + 1) % 7) : undefined);
// The rooms and dishes of one week (Mon to Fri). A day without data takes the same weekday nearest to it, else the nearest other
// one: a prediction. On a day on which a university is closed the bookings are only blocks and say nothing about a normal one
const wdOf = (d) => (new Date(`${d}T12:00`).getDay() + 6) % 7, ddays = (a, b) => Math.round((new Date(`${a}T12:00`) - new Date(`${b}T12:00`)) / 864e5);
// A dish keeps its number while the page is open: links on the page and in the search stay right when a week is rebuilt
const dishNos = new Map(), dishNo = (key) => { if (!dishNos.has(key)) dishNos.set(key, dishNos.size); return dishNos.get(key); };
const dishKey = (d) => `${d.date}|${d.m}|${d.meal}|${d.line}|${d.name}`; // d: as in the menus
const dishAt = (id) => D.dishes.find((d) => d.id === +id);
// A line can open a building for some hours while the rest is closed: outside of them its classrooms aren't free
const outside = (hours) => (hours ? [[OPEN, hours[0]], [hours[1], CLOSE]].filter(([a, b]) => b > a) : []);
const normalDay = (date) => !closureOf(date, { uni: "eth" }) && !closureOf(date, { uni: "uzh" });
// What the mensas serve and when; again once the history is there
const makePlan = () => {
  RAW.plan = mensaPlan({
    menus: RAW.menus, history: RAW.hist, today: todayIso(), normal: normalDay,
    closed: (place, date) => closureOf(date, { ...place, mensa: true }), opening: (place, date) => openingOn(RAW.mensaLines || [], date, place),
  });
  return RAW.plan;
};
const weekData = (days) => {
  D.days = days; const rooms = RAW.rooms || { rooms: [] }, have = new Set();
  for (const r of rooms.rooms || []) for (const [a] of r.busy || []) have.add(iso(new Date(a)));
  const models = [...have].filter((x) => normalDay(x) && wdOf(x) < 5), far = (d) => (x) => (wdOf(x) === wdOf(d) ? 0 : 1000) + Math.abs(ddays(x, d));
  // Saved bookings and menus say nothing about a day they don't cover: without internet that isn't guessed either
  const beyond = (d) => isPoor() && (!rooms.generated || d > plusDays(iso(new Date(rooms.generated)), 6));
  const alt = days.map((d) => have.has(d) ? d : beyond(d) ? null : models.sort((x, y) => far(d)(x) - far(d)(y))[0] || null);
  D.rpred = days.map((d, k) => alt[k] !== d); D.runknown = alt.map((d) => !d);
  D.rooms = (rooms.rooms || []).filter((r) => D.b[r.building]).map((r, i) => {
    const x = days.map((date, k) => !alt[k] ? [[OPEN, CLOSE]] : outside(openingOf(date, { b: r.building, uni: r.uni || uniOf(r.building) })?.hours));
    for (const [a, z] of r.busy || []) {
      const A = new Date(a), Z = new Date(z), k = alt.indexOf(iso(A));
      if (k < 0) continue;
      const s0 = Math.max(OPEN, minsOf(A)), e0 = Math.min(CLOSE, iso(Z) === iso(A) ? minsOf(Z) : CLOSE);
      if (e0 > s0) x[k].push([s0, e0]);
    }
    const flat = x.map((L) => {
      L.sort((p, q) => p[0] - q[0]);
      const o = [];
      for (const [p, q] of L) { if (o.length && p <= o[o.length - 1]) o[o.length - 1] = Math.max(o[o.length - 1], q); else o.push(p, q); }
      return o;
    });
    const uni = r.uni || uniOf(r.building);
    return {
      i, b: r.building, f: r.floor, r: r.room, s: Number(r.seats) || 0, x: flat, type: r.type || "", flex: !!r.flex, uni,
      title: roomTitle({ ...r, uni }), key: `room:${roomTitle({ ...r, uni })}`,
      link: uni !== "uzh" ? `${ETH}/en/utils/location.html?${new URLSearchParams({ building: r.building, floor: r.floor, room: r.room })}` : ""
    };
  });
  const MI = RAW.MI || {}, plan = makePlan();
  D.munknown = days.map((date) => isPoor() && date >= todayIso() && !Object.keys(MI).some((id) => plan.isOut(id, date)));
  const menus = days.map((date, k) => (D.munknown[k] ? { list: [], predicted: false } : plan.menu(date)));
  D.dishes = menus.flatMap(({ list, predicted }, k) => list.filter((d) => MI[d.m] != null).map((d) => ({
    id: dishNo(dishKey(d)), i: k, m: MI[d.m], l: d.line || "", n: d.name,
    d: (d.desc || "").replace(/\s*\|\s*/g, ", "), p: d.p, v: d.veg || 0, pic: smaller(d.img), w: d.per || "", meal: d.meal || "lunch",
    key: d.key, raw: d, tags: mensa.dietTags(d), pred: predicted,
  })));
  // for each day of the week: its hours, null while it is closed, the closure, and are the menus of that week out?
  for (const m of D.mensas) {
    m.hd = days.map((date, k) => (D.munknown[k] ? null : plan.hours(m.id, date)));
    m.shut = days.map((date) => plan.shut(m.id, date));
    m.out = days.map((date) => plan.isOut(m.id, date));
  }
};
// Where the data comes from: the site's files, or what the guided tour shows (js/tour/content.js)
const SITE_FILES = filesOf(false), KEPT_FILES = filesOf(true); // KEPT_FILES: what is on the device, without asking again
let files = SITE_FILES, loads = 0, dropped = false;
// A count is live for an hour. After that the usual level at this time stands in for it, marked as such (s.est)
const LIVE_FOR = 60 * 60e3, isFresh = (at) => !!at && nowMs() - at <= LIVE_FOR, isLive = (s) => s.pct != null && !s.est;
// False if something else was loaded in the meantime (the tour's content): then this answer is dropped
async function load(here = false) {
  followClock(); startRound();
  const from = here && files === SITE_FILES ? KEPT_FILES : files;
  const mine = ++loads, opt = (p, d) => from.json(p).catch(() => d), text = (p) => from.text(p).catch(() => "");
  const [spaces, avail, uzh, fc, run, extra, rooms, menus, trucks, health, weather, closures, examHours] = await Promise.all([
    opt("data/spaces.json", { data: [] }), opt("data/availability.json", { data: [] }), opt("data/uzh_spaces.json", { spaces: [] }),
    opt("data/forecast.json", { spaces: {} }), opt("data/status.json", null), opt("data/eth_extra.json", null),
    opt("data/rooms.json", { rooms: [] }), opt("data/menus.json", null), opt("data/foodtrucks.json", null), opt("data/health.json", null),
    opt("data/weather.json", null), text("data/closures.txt"), text("data/exam_hours.txt")
  ]);
  if (mine !== loads) { dropped = true; return false; }
  endRound();
  RAW = { menus, trucks, fc, health, weather, rooms, hist: null, closures: parseClosures(closures), examHours: parseExamHours(examHours) };
  // "The university is closed except HG" says nothing about the mensas in HG: they need a menu or hours of their own (mensa-plan.js)
  RAW.mensaLines = RAW.closures.filter((c) => !(c.auto && c.open));
  const days = weekDates(S.auto ? "" : S.date), b = {}; D = { days, b, spaces: [], rooms: [], mensas: [], dishes: [], rpred: [], runknown: [], munknown: [] };
  const today = fc.generated && new Date(fc.generated).toDateString() === NOWD.toDateString() ? fc.today || {} : {};
  const live = withExtra(new Map((avail.data || []).map((a) => [a.id, a.attributes])), extra), uzhAt = uzh.generated ? new Date(uzh.generated) : null;
  const ethFresh = !run?.at || isFresh(new Date(run.at)); // "closed" is about the moment it was read, like a count
  const places = [];
  for (const { attributes: a } of spaces.data || []) {
    const l = live.get(a.roomGlobalIdentifier) || {}, ok = l.status && l.status !== "unknown" && l.occupancyPercentage != null,
      keys = new Set((a.features || []).map((f) => f.key));
    places.push({
      uni: "eth", t: a.title, d: a.description || "", b: a.building, s: +a.seats || 0, hours: a.hours || [], n: !!a.has24HourAccess, keys,
      u: a.locationPageUrl ? ETH + a.locationPageUrl : "",
      img: a.image ? ETH + a.image : "", id: a.roomGlobalIdentifier, pct: ok ? l.occupancyPercentage : null, closed: l.status === "closed" && ethFresh,
      upd: ok && l.timestamp ? new Date(l.timestamp) : null,
      max: l.maxPeople
    });
  }
  for (const u of uzh.spaces || []) places.push({
    uni: uniOf(u.building), t: u.title, d: u.description || "", b: u.building, s: +u.seats || 0, hours: u.hours || [], n: false,
    keys: new Set(), u: u.link || "", img: "", id: `uzh:${u.title}`, pct: u.closed ? null : u.pct ?? null, closed: !!u.closed && isFresh(uzhAt),
    upd: u.pct != null ? uzhAt : null
  });
  places.forEach((s) => {
    bset(s.b);
    s.fc = fc.spaces?.[s.id];
    s.today = today[s.id];
    s.key = `space:${s.t}`;
    s.q = [...new Set([...s.keys].map((k) => FEATKEY[k]).filter(Boolean))];
    s.h = s.closed ? null : hoursOn(s.hours, WD);
    s.hw = [0, 1, 2, 3, 4, 5, 6].map((w) => hoursOn(s.hours, w));
    s.late = s.hw.some((h) => h?.[1] > 1440); // it closes after midnight on some day
    s.est = s.pct != null && !(s.upd ? isFresh(s.upd) : ethFresh); if (s.est) s.pct = usual(s, NOW);
  });
  D.spaces = places.filter((s) => D.b[s.b]).map((s, i) => Object.assign(s, { i }));
  D.spaces.forEach((s) => {
    const eth = s.uni === "eth" && !!s.img;
    s.name = s.uni === "eth"
      ? s.d || s.t
      : s.t === "MathBib"
      ? s.d
      : /^(UB |Zentral)/.test(s.t)
      ? s.t.replace(/^UB (?=Study|Digital)/, "")
      : /^Study room/i.test(s.t)
      ? s.t
      : `Study room ${s.t}`;
    s.name = s.name.replace(/^UB ([^,]+)/, "$1 library").replace("ETH-Bibliothek, Lesesaal", "ETH library, reading room");
    s.sub = s.uni === "eth" ? s.t : s.t === "Zentralbibliothek" ? s.d : D.b[s.b].n ? `UZH, ${D.b[s.b].n}` : `UZH ${D.b[s.b].c}, ${s.b}`;
    s.photo = eth; s.pic = eth ? s.img : render3(s.b); s.big = s.pic;
  });
  const t = new Date(Math.max(0, ...D.spaces.map((s) => +s.upd || 0))); META.updated = +t ? t : null;
  // classrooms: the bookings of the shown week, minutes from midnight, 7:00 to 22:00
  META.roomsAt = rooms.generated ? new Date(rooms.generated) : null;
  for (const r of rooms.rooms || []) bset(r.building);
  // menus: one entry per mensa and meal; hours per day of the week
  META.menusAt = menus?.generated ? new Date(menus.generated) : null;
  const MI = {};
  for (const [id, m] of Object.entries(menus?.mensas || {})) {
    bset(m.building);
    if (!D.b[m.building]) continue;
    MI[id] = D.mensas.length;
    D.mensas.push({ id, n: m.name, b: m.building, meal: m.meal || "lunch", u: m.uni || uniOf(m.building), link: m.link, raw: m, hd: [], shut: [], h: [0, 0] });
  }
  D.mensas.forEach((m, i) => { m.i = i; });
  RAW.MI = MI;
  weekData(days);
  const raw = RAW;
  from.json("data/menu_history.json").then((h) => {
    if (raw !== RAW) { dropped = true; return; }
    RAW.hist = h;
    makePlan();
    if (D.days.some((d) => !RAW.menus?.dishes?.some((x) => x.date === d))) { weekData(D.days); index(); if (S.tab) quiet(); }
    showDishWhen();
  }).catch(() => {});
  META.run = run?.at ? new Date(run.at) : null; META.health = health; META.loaded = true;
  return true;
}
// How full a study place is at minute t of a weekday: measured today, live now, otherwise the usual level (forecast).
const isToday = () => !S.date || S.date === iso(NOWD), isNow = (t) => t === T0() && isToday();
const isPast = (date) => date < todayIso();
// The counts of a past date (forecast.json has the last two weeks), of all places or of one
const counted = (date, s) => { const day = isPast(date) ? RAW?.fc?.past?.[date] : null; return s ? day?.[s.id] : day; };
// Its usual levels (forecast.json) on a date: of the period that day is in, if they are known, else of the next such weekday
const fcOn = (s, date) => forecastOn(RAW.fc, s.id, date);
const levelOn = (s, t, wd, date) => {
  const k = Math.floor(t / 30);
  if (date === todayIso()) { if (k === NS) return s.pct; if (k < NS) return s.today?.[k] ?? null; }
  const was = date && counted(date, s); if (was) return was[k] ?? null;
  return (date ? fcOn(s, date) : s.fc)?.days?.[wd]?.[k] ?? null;
};
const full = (s, t, wd = S.tday) => levelOn(s, t, wd, wd === S.tday ? S.date || todayIso() : null);
// The count right now, on another day or at another time the usual level
const pctAt = (s, t = S.t) => (isNow(t) ? s.pct : full(s, t));
const usual = (s, t, wd = WD, date = todayIso()) => fcOn(s, date)?.days?.[wd]?.[Math.floor(t / 30)] ?? null;
// The exam hours on a date (data/exam_hours.txt), unless exam mode is off or an ETH card opens the place anyway
const examHours = (s, date) => S.exam === "off" || s.n ? null : examHoursOn(RAW.examHours || [], date, s);
// The opening hours on a date: those of a line for that day, the exam hours or the usual ones. The exam hours are written by hand, so
// they count before a line that came by itself. The feed's "closed" means right now, so it counts for today only
const lineHours = (s, date) => {
  const line = s.n ? null : openingOf(date, { id: s.id, b: s.b, uni: s.uni });
  return line?.hours && !(line.auto && examHours(s, date)) ? line.hours : null;
};
const hoursOf = (s, date) => lineHours(s, date) ?? examHours(s, date)?.hours ?? (date === todayIso() ? s.h : s.hw[wdOf(date)]);
// The hours of the day before while they go on after midnight, else null
const lastNight = (s, date) => {
  if (!s.late) return null;
  const day = plusDays(date, -1); return placeClosure(s, day) ? null : hoursOf(s, day);
};
const openAt = (s, t, date = todayIso()) => {
  if (s.closed && date === todayIso()) return false;
  if (s.n || t + 1440 < lastNight(s, date)?.[1]) return true; // or still open from the day before
  const h = hoursOf(s, date);
  return h === undefined ? null : !!h && t >= h[0] && t < h[1];
};

/* ---- Closed places: null while open, else { to: last closed day or null, why, opens, reopen } (closureOn in logic.js).
   From the closures list, the feeds' own "closed" and the opening hours. A closed place shows the Closed badge instead
   of its count: 0% would look like free. ---- */
const viewDate = () => S.date || todayIso();
// Exam mode on the day shown: quiet places come first, and the pages say so
const examOn = () => examModeOn(S.exam, phaseOn(RAW.fc, viewDate()));
const memoOf = (what, key, make) => { const memo = RAW[what] ??= new Map(); if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
const placeKey = (date, { id, b, uni, own, mensa: m }) => [date, id, b, uni, own, m].join("|");
const closureOf = (date, place) => memoOf("closedMemo", placeKey(date, place), () => closureOn((place.mensa ? RAW.mensaLines : RAW.closures) || [], date, place));
// A line that opens a place on a day: { hours or null for the usual ones, auto }, else null
const openingOf = (date, place) => memoOf("openMemo", placeKey(date, place), () => openingOn(RAW.closures || [], date, place));
// The closures list alone, for a whole day. An ETH card opens the 24-hour places while the rest of ETH is closed
const placeClosure = (s, date) => closureOf(date, { id: s.id, b: s.b, uni: s.uni, own: s.n });
const closedAt = (s, t = S.t, date = viewDate()) => {
  const c = placeClosure(s, date); if (c) return c;
  // TODO(data): the feeds and the opening hours give no end date, so these show just "Closed"
  return openAt(s, date === todayIso() && t === T0() ? NOW : t, date) === false ? { to: null } : null;
};
// The teaching buildings: closures, and at night (7:00 to 22:00 is when their bookings count)
const UNKNOWN = { word: tx("offline.unknown"), to: null, none: true }; // instead of "closed": a day that the saved data doesn't cover
const roomsShut = (b, date = D.days[S.day], now = S.auto && date === todayIso()) => {
  const c = closureOf(date, { b, uni: D.b[b]?.u }); if (c) return c;
  if (isPoor() && D.runknown[D.days.indexOf(date)]) return UNKNOWN;
  return now && (NOW < OPEN || NOW >= CLOSE) ? { to: null } : null;
};
// All classrooms of these: closed that day, and until when? null if one is open
const roomsClosed = (L, day = S.day) => allClosed([...new Set(L.map((r) => r.b))].map((b) => roomsShut(b, D.days[day], false)));
// Has a mensa something to show for this meal on a day of the shown week? The menus and hours come from mensa-plan.js
const hasMenu = (m, day) => D.dishes.some((d) => d.i === day && d.m === m.i);
// A mensa on the day the menus show: closed, open without a menu (none), or done for today
const mensaShut = (m, day = S.md) => {
  if (D.munknown[day] && !m.shut[day]?.to && !m.shut[day]?.why) return UNKNOWN;
  if (m.shut[day]) return m.shut[day];
  if (!hasMenu(m, day)) return { word: tx("mensa.noMenuOn", { when: dayWord(day) }), to: null, none: true };
  return nowD() < 5 && nowT() >= m.hd[day][1] ? { to: null } : null;
};
// Several of them: closed when all are. One that is open without a menu isn't closed
const mensasShut = (L) => { const C = L.map((m) => mensaShut(m)); return C.every(Boolean) ? C.find((c) => c.none) || allClosed(C) : null; };
// The food trucks: only a closure of the whole university, or at the Zentralbibliothek its own, sends them away
const truckShut = (v) => {
  const p = RAW.trucks.places[v.place] || {};
  return closureOf(v.date, { b: v.place === "zb" ? "ZB" : "", uni: p.uni });
};

/* ---- "Holiday: opening hours may differ" (hoursMayDiffer in logic.js), only on what is shown as open ---- */
// All places of a kind, whatever is filtered: { id, b, uni, own }
const KINDS = {
  study: () => D.spaces.map((s) => ({ id: s.id, b: s.b, uni: s.uni, own: s.n })),
  rooms: () => D.rooms.map((r) => ({ b: r.b, uni: r.uni })),
  mensa: (date) => D.mensas.map((m) => ({ b: m.b, uni: m.u, own: m.raw.official?.includes(date) })),
  trucks: () => Object.entries(RAW.trucks?.places || {}).map(([id, p]) => ({ b: id === "zb" ? "ZB" : "", uni: p.uni })),
};
const mayDiffer = (kind, uni, date) => memoOf("differMemo", `${kind}|${uni}|${date}`, () => hoursMayDiffer(RAW.closures || [], date, uni, KINDS[kind](date)));
const holidayLine = (kind, uni, date) => (mayDiffer(kind, uni, date) ? `<p class="wknote hnote" role="note">${ic("cal")}<span>${HOLIDAY_NOTE}</span></p>` : "");
// The same in a popup, with the address of the place's own page if there is one
const holidayText = (kind, uni, date, link) => {
  if (!mayDiffer(kind, uni, date)) return "";
  const page = tx("closed.ownPage"), when = date === todayIso() ? tx("day.today") : tx("day.on", { day: DAYNAMES[wdOf(date)] });
  const where = link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${page}</a>` : page;
  return `<p class="wknote hnote" role="note">${ic("cal")}<span>${tx("closed.checkHours", { when, where })}</span></p>`;
};

/* ---- "Closes in 25 min" (minutesLeft and closingText in logic.js): only while the pages show now. On a day on which the hours
   may differ, only by hours that are meant for that very day: never a guess ---- */
const showsNow = () => S.auto && isNow(S.t);
const placeLeft = (s) => {
  const date = todayIso(); if (!showsNow() || s.n || closedAt(s, S.t, date)) return null;
  if (mayDiffer("study", s.uni, date) && !lineHours(s, date) && !examHours(s, date)) return null;
  return minutesLeft(hoursOf(s, date), lastNight(s, date), NOWD);
};
// A mensa serves until the end of this meal: lunch and dinner are two entries, so the break after lunch is its end
const mensaLeft = (m) => {
  const date = todayIso(); if (!showsNow() || D.days[S.md] !== date) return null;
  if (mayDiffer("mensa", m.u, date) && !m.raw.days?.[date] && !m.raw.official?.includes(date)) return null;
  return minutesLeft(m.hd[S.md], null, NOWD);
};
const truckLeft = (v) => (showsNow() && trucks.isThere(v) && !mayDiffer("trucks", RAW.trucks.places[v.place]?.uni, v.date) ? minutesLeft(trucks.span(v), null, NOWD) : null);
// A spot for what people say of a place (js/places/main.js): empty until that is loaded and has something to say
const saidSpot = (part, key) => `<div class="said" data-said="${part}" data-key="${esc(key)}"></div>`;
// Several of them, as in a building on the map: the one that closes last. Nothing if that isn't known of one that is open
const lastLeft = (L) => (L.length && L.every((left) => left != null) ? Math.max(...L) : null);
const LEFT = {
  place: (i) => placeLeft(D.spaces[i]), mensa: (i) => mensaLeft(D.mensas[i]), truck: (i) => truckLeft(RAW.trucks.visits[i]),
  places: (b) => lastLeft(inB("study", b).filter((s) => !closedAt(s)).map(placeLeft)),
  mensas: (b) => lastLeft(inB("mensa", b).filter((m) => eatOpen(m)).map(mensaLeft)),
};
// The spot for a label. It is drawn empty, or with what stands there otherwise (was), so a page stays the same from minute to
// minute; paintClosing fills it in. how: "pic" on a photo, "both" in a popup with the time
const closing = (kind, i, how = "", was = "") => `<span class="soon ${how}" data-soon="${kind}:${i}">${was && `<span class="was">${was}</span>`}</span>`;
const closingTag = (el) => {
  const [kind, i] = el.dataset.soon.split(":"), x = closingText(LEFT[kind](i), NOWD, kind.startsWith("mensa")); if (!x) return "";
  const text = el.matches(".both") ? `<span aria-hidden="true">${x.text}${x.more}</span>` : `<span class="l" aria-hidden="true">${x.text}</span><span class="s" aria-hidden="true">${x.short}</span>`;
  return `<span class="wtag ${x.tone}">${ic("clock")}<span class="vh">${x.say}</span>${text}</span>`;
};
const painted = new WeakMap(); // the label each spot has
// Brings the labels up to date, nothing else is touched. True if something has closed since
const paintClosing = (root = document) => {
  let shut = false; said?.paint(root); // at the same moments: when something was drawn, and every minute
  for (const el of $$("[data-soon]", root)) {
    const tag = closingTag(el), was = painted.get(el) || "", over = !!was && !tag && showsNow(), html = over ? shutTag({ to: null }) : tag;
    shut ||= over && was !== html; if (html === was) continue;
    painted.set(el, html); el.classList.toggle("on", !!html);
    $(":scope > :not(.was)", el)?.remove(); el.insertAdjacentHTML("beforeend", html);
  }
  return shut;
};
// For what the site suggests, sorted by "by": without the places that close before you get there, and those that would be open
// for less than half an hour then come last
const inTime = (L, left, b, by) => {
  const late = new Map(L.map((x) => [x, tooLate(left(x), walk(S.at, b(x)))]));
  return L.filter((x) => late.get(x) < 2).sort((x, y) => late.get(x) - late.get(y) || by(x, y));
};
const placesInTime = (L, by) => inTime(L, placeLeft, (s) => s.b, by);

// Lists put the closed ones last, whatever they are sorted by; shut says if one is closed
const closedLast = (L, shut, by) => { const c = new Map(L.map((x) => [x, !!shut(x)])); return [...L].sort((a, b) => c.get(a) - c.get(b) || by(a, b)); };
const shutTag = (c) => `<span class="shuttag">${ic("clock")}<span class="shutis"><b>${c.word || tx("closed.word")}</b>${c.to ? ` ${untilText(c)}` : ""}${c.why ? ` <span class="shutwhy"><i>· </i>${esc(c.why)}</span>` : ""}</span></span>`;
const closedShort = (c) => closedText({ ...c, why: "" }); // for the lists
// The second line where there is room for it: "Opens 4 Jan, 08:00 to 20:00"
const opensLine = (c) => (c.reopen ? `<span class="opens">${esc(opensText(c))}</span>` : "");

/* ---- Where things are: walking times from the building you're at (80 m a minute, paths 1.3× the straight line) ---- */
const FAR = 9e9; // nobody knows where one of the two is
const straight = (p, q) => {
  const k = Math.PI / 180;
  if (!p || !q) return FAR;
  return Math.hypot((q.y - p.y) * k, (q.x - p.x) * k * Math.cos(p.y * k)) * 6371000;
};
const metres = (a, b) => straight(D.b[a], D.b[b]);
const walkMemo = {};
const walk = (a, b) => {
  if (walkMemo[a + b]) return walkMemo[a + b];
  const m = metres(a, b), w = a === b ? 1 : Math.max(1, Math.round((m * 1.3) / 80));
  if (m < FAR) walkMemo[a + b] = w; // else the buildings may still come
  return w;
};
const freeTo = (r, t, day = 0) => { const x = r.x[day] || []; for (let i = 0; i < x.length; i += 2) { if (x[i + 1] <= t) continue; return x[i] <= t ? 0 : x[i]; } return CLOSE; };
const freeFrom = (r, t, day = 0) => {
  const x = r.x[day] || [];
  for (let i = 0; i < x.length; i += 2) if (x[i] <= t && t < x[i + 1]) return x[i + 1] >= CLOSE ? null : x[i + 1];
  return t;
};
const pieces = (r, day = 0) => {
  const x = r.x[day] || [], out = [];
  let t = OPEN;
  for (let i = 0; i < x.length; i += 2) { if (x[i] > t) out.push([t, x[i], true]); out.push([Math.max(t, x[i]), x[i + 1], false]); t = x[i + 1]; }
  if (t < CLOSE) out.push([t, CLOSE, true]);
  return out;
};
const roomNo = (r) => (r.uni === "uzh" ? `${r.f}-${r.r}` : `${r.f} ${r.r}`);
const mapsAt = (pos) => `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${pos.join(",")}`;
const mapsTo = (b) => mapsAt([D.b[b].y, D.b[b].x]);

/* ---- What you chose: kept on this device (the names must stay, so nothing is lost) ---- */
// S.exam: the setting of exam mode; S.examsort, S.examsortm (map): the order while it is on, "exam" until another one is picked.
// The order picked for the rest of the year (S.sort) stays as it is
const uni0 = store.get("uni", "both");
const S = {
  mmv: store.get("mmv", "dishes"), tlive: "", tra: "", tb: "", tab: "", prev: "home", at: store.get("at", "HG"),
  uni: uni0 === "eth" || uni0 === "uzh" ? uni0 : "",
  area: "", sort: store.get("ssort", "near"), more: false, live: false, day: 0, from: 540, dur: 60, seats: 0, ra: "",
  rsort: store.get("rsort", "near"), open: new Set(), bmore: false, md: 0, exam: store.get("examMode", "auto"), examsort: "exam",
  examsortm: "exam",
  pg: [0, 1, 2].includes(store.get("priceGroup", 0)) ? store.get("priceGroup", 0) : 0,
  mmore: false, mra: "", msort: store.get("msort", "near"), meal: "lunch", mapc: "Zentrum", mapk: "study", mapb: null, mfirst: null,
  tr: "places", td: 60, t: 720, tday: 0, max: 100, maxp: 20, snow: store.get("snow", null), still: store.get("still", lessMotion()),
  seasons: store.get("seasons", true),
  wx: store.get("weather", !(lessMotion() && store.get("still", true))),
  fopen: "", geo: null, opts: false, saved: store.get("savedTab", "")
};
let favs = new Set(store.get("favs", []));
const sf = () => store.get("spaceF", {}) || {}, rf = () => store.get("roomF", {}) || {}, mh = () => { const { trucks, ...f } = store.get("mensaHide", {}) || {}; return f; }; // trucks: an older filter, now only the switch
const setF = (k, f) => { for (const [x, v] of Object.entries(f)) if (v === 0 || v === "" || v == null) delete f[x]; store.set(k, f); if (k === "mensaHide") bubbles(); };
// S.auto: the pages follow the clock. It is off only while a day or time picked by hand is shown.
const pickWhen = () => {
  tick(); const t0 = T0(), wk = weekDates();
  if (D?.days && RAW?.rooms && D.days[0] !== wk[0]) weekData(wk);
  S.auto = true; S.date = todayIso(); S.tday = WD; S.day = S.md = TD(); S.t = t0;
  S.from = WEEKEND() ? 540 : Math.min(1260, Math.max(480, t0)); S.meal = t0 < 900 ? "lunch" : "dinner";
};
// Every minute: move the shown time on with the clock. A picked time stays, until the next day;
// so does a meal chosen in the filters, until the next half hour changes it by itself.
const followClock = () => {
  const day = NOWD.toDateString(), t0 = T0(), meal = S.meal; tick();
  const newDay = NOWD.toDateString() !== day; if (!newDay && (!S.auto || T0() === t0)) return;
  pickWhen(); if (!newDay && (t0 < 900) === (S.t < 900)) S.meal = meal;
};
pickWhen();
// The minute and weekday the open mensas and free classrooms are for: now, or what was picked in the Today control.
// At the weekend S.date is today (study places), while classrooms and menus (S.day, S.md, D.days) show Monday.
const nowT = () => S.auto ? NOW : S.t, nowD = () => S.auto ? WD : S.md;
const roomT = () => !S.auto ? S.t : WEEKEND() ? OPEN : Math.max(OPEN, Math.min(CLOSE, NOW));
const roomsToday = () => D.days[S.day] === todayIso();
S.max = sf().full ?? 100; S.maxp = 20;
const ofUni = (x) => ofUniversity(x, S.uni);
const only = () => S.uni
  ? `<p class="only">${tx("page.onlyUni", { uni: S.uni.toUpperCase() })} <button type="button" data-act="both" data-k="both">${tx("page.bothUnis")}</button></p>`
  : "";
const bname = (b) => b === "HG" ? tx("place.mainBuilding") : D.b[b]?.n || tx("place.building", { b }), btitle = (b) => b === "HG" || D.b[b]?.n ? `${b}, ${bname(b)}` : bname(b);
const near = (b) => { const w = walk(S.at, b); return S.at === b ? tx("way.same") : w <= 30 ? tx("way.walk", { n: w }) : tx("way.km", { n: (metres(S.at, b) * 1.3 / 1000).toFixed(1) }); };
const nearLow = (b) => (S.at === b ? tx("way.sameLow") : near(b)); // in the middle of a line
const dist = (b) => metres(S.at, b);
// The same for a spot that isn't a building: { m: metres, text: "8 min", long: "8 min walk" }
const awayTo = ([y, x], from = S.at) => {
  const m = straight(D.b[from], { y, x }), w = Math.max(1, Math.round((m * 1.3) / 80)), km = (m * 1.3 / 1000).toFixed(1), isNear = w <= 30;
  if (m === FAR) return { m, text: "", long: "" };
  return { m, text: isNear ? tx("time.min", { n: w }) : `${km} km`, long: isNear ? tx("way.walk", { n: w }) : tx("way.km", { n: km }) };
};
const level = (p) => p == null ? ["", ""] : p >= 97 ? ["full", tx("full.full")] : p >= 80 ? ["full", tx("full.almost")] : p >= 50 ? ["busy", tx("full.filling")] : ["free", tx("full.room")];
const AREAS = [["ez", "ETH Zentrum"], ["hb", "Hönggerberg"], ["uz", "UZH Zentrum"], ["ir", "Irchel"], ["oe", "Oerlikon"]], AREA = Object.fromEntries(AREAS);
const areaOf = (b) => ({ Zentrum: D.b[b]?.u === "eth" ? "ez" : "uz", "Hönggerberg": "hb", Irchel: "ir", Oerlikon: "oe" })[D.b[b]?.c];
const FEAT = {
  wheel: ["step", tx("feature.wheel")], sockets: ["sock", tx("feature.sockets")], fewsockets: ["sock", tx("feature.fewsockets")], lively: ["loud", tx("feature.lively")],
  somenoise: ["loud", tx("feature.somenoise")], quiet: ["quiet", tx("feature.quiet")], sun: ["sun", tx("feature.sun")], cafe: ["cup", tx("feature.cafe")],
  mensa: ["fork", tx("feature.mensa")], group: ["group", tx("feature.group")], monitors: ["screen", tx("feature.monitors")],
};
const TEST = { live: isLive };
const wide = (t) => `<span class="wide">${t}</span>`;
const heart = (key, name, flat = "") => `<button class="heart ${flat}" type="button" data-save="${esc(key)}" aria-pressed="${favs.has(key)}" aria-label="${tx("common.saveName", { name: esc(name) })}">${ic("heart")}</button>`;
const opt = (list, v) => list.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(v) ? " selected" : ""}>${esc(t)}</option>`).join("");
const field = (label, key, list, v, cls = "") => `<label class="field ${cls}"><span>${label}</span><select data-set="${key}" data-k="${key}">${opt(list, v)}</select></label>`;
const subs = (label, key, list) => `<div class="subs" data-subs="${key}" role="group" aria-label="${label}">${list.map(([v, t, n]) => `<button type="button" data-sub="${key}:${v}" data-k="${key}:${v}" aria-pressed="${String(S[key]) === String(v)}">${t}${n == null ? "" : ` <span class="num">${n}</span>`}</button>`).join("")}</div>`;
const days = () => D.days.map((d, i) => [i, `${DAYS3[i]} ${+d.slice(8)}`]);
const dayWord = (i) => i === WD && (D.days[i] === todayIso() || (S.auto && WEEKEND())) ? tx("day.today") : tx("day.on", { day: DAYNAMES[i] });

/* ---- One shape for everything: the rounded bar that fills up, and the slider with the same shape ---- */
const tone3 = (p) => p == null ? "n" : p >= 80 ? "r" : p >= 50 ? "a" : "g";
const meter = (p, share) => `<span class="meter ${share ? "g" : tone3(p)}" style="--p:${((p ?? 0) / 100).toFixed(3)}" aria-hidden="true"><i></i></span>`;
// next to "% full": says when the number is not a live count (empty for now, unless the count is too old)
const upd = (s, t) => `<small class="upd">${isNow(t) ? (s.est ? tx("full.usually") : "") : t > T0() || !isToday() ? tx("full.predicted") : tx("full.usually")}</small>`;
const occ = (s, t = T0()) => {
  const p = pctAt(s, t);
  return `<div class="occ ${tone3(p)}" data-full="${s.i}" data-tour="count">${meter(p)}<b>${p == null ? tx("full.noCount") : tx("full.percent", { n: p })}</b>${p == null ? "" : upd(s, t)}</div>`;
};
const patchFull = (t) => {
  if ($$("#main .pc[data-id]").some((e) => e.classList.contains("off") !== !!closedAt(D.spaces[+e.dataset.id.slice(1)], t))) return fill();
  for (const e of $$("#main [data-full]")) {
    const s = D.spaces[+e.dataset.full], p = pctAt(s, t), m = $(".meter", e);
    e.className = `occ ${tone3(p)}`;
    m.className = `meter in ${tone3(p)}`;
    m.style.setProperty("--p", (p ?? 0) / 100);
    $("b", e).textContent = p == null ? tx("full.noCount") : tx("full.percent", { n: p });
    const note = $(".upd", e);
    if (note) note.outerHTML = p == null ? `<small class="upd"></small>` : upd(s, t);
  }
  paintClosing();
};
const SEATS = [0, 10, 20, 30, 60, 100, 150, 200], atNow = (t) => t === T0() && !WEEKEND() && NOW >= OPEN && NOW < CLOSE ? tx("time.nowAt", { time: hm(NOW) }) : hm(t);
const hoursLong = (v) => (v && v % 60 === 0 ? tx("time.hours", { n: v / 60 }) : dur(v));
const SAY = {
  t: atNow, mt: atNow, teaser: atNow, max: (v) => v >= 100 ? tx("filter.anyLevel") : tx("filter.upTo", { n: v }),
  from: (v) => S.day === WD && v === T0() ? tx("time.nowAt", { time: hm(NOW) }) : hm(v),
  dur: (v) => (v > 60 && v % 60 === 30 ? tx("time.halfHours", { n: Math.floor(v / 60) }) : hoursLong(v)),
  seats: (v) => SEATS[v] ? tx("filter.seatsMore", { n: SEATS[v] }) : tx("filter.anySize"),
  maxp: (v) => v >= 20 ? tx("filter.anyPrice") : `CHF ${(+v).toFixed(2)}`,
  td: (v) => hoursLong(v)
};
const HOURT = () => {
  const a = T0(), L = [[a, a === T0() && !WEEKEND() && NOW >= OPEN && NOW < CLOSE ? tx("time.now") : hm(a)]];
  for (let h = Math.ceil((a + 90) / 120) * 2; h * 60 <= 1290; h += 2) L.push([h * 60, `${h}:00`]);
  return L;
};
// Nothing moves. While the guided tour is on it says so itself (tourUi.calm), so that the map goes along with the tour that runs
let tourCalm = null;
const calm = { get matches() { return tourCalm ?? !!S.still; } };
const showCalm = () => { document.documentElement.classList.toggle("still", calm.matches); if (E3) { E3.o.calm = calm.matches; E3.dirty = true; } };
document.documentElement.classList.toggle("still", !!S.still);
const scrolling = () => (calm.matches || store.trial ? "auto" : "smooth"); // in the tour at once: it measures where things are
// The device limits motion, and Animations wasn't switched on by hand (in the tour: the short one runs): nothing falls on the map by itself
const isLimited = () => lessMotion() && calm.matches;
// So are the weather effects, until they are set by hand
const wxFollows = () => { S.wx = store.get("weather", !isLimited()); };
// Until Animations is set by hand, it follows the device
motion.addEventListener("change", () => {
  if (store.get("still", null) != null) return;
  S.still = lessMotion(); wxFollows(); showCalm();
});
const seen = new IntersectionObserver((L) => {
  for (const e of L) if (e.isIntersecting) { seen.unobserve(e.target); if (e.target.dataset.n) countUp(e.target); else e.target.classList.add("in"); }
}, { threshold: .2 });
const countUp = (e) => {
  const n = +e.dataset.n;
  if (calm.matches || n < 3) return;
  const t0 = performance.now(),
    f = (t) => { const k = Math.min(1, (t - t0) / 800); e.textContent = Math.round(n * (1 - (1 - k) ** 3)); if (k < 1 && e.isConnected) requestAnimationFrame(f); };
  requestAnimationFrame(f);
};
const watch = (root, still) => {
  still ||= !!store.trial; // in the tour nothing fills up or counts up
  photosIn(root); paintClosing(root);
  for (const m of $$(".meter", root)) still ? m.classList.add("in") : seen.observe(m);
  if (!still) $$("[data-n]:not(.stars)", root).forEach((e) => seen.observe(e));
};
const glide = (q, fn) => {
  if (calm.matches) return fn();
  const was = new Map($$(q).map((e) => [e.dataset.id, e.getBoundingClientRect()]));
  fn();
  for (const e of $$(q)) {
    const a = was.get(e.dataset.id), b = e.getBoundingClientRect();
    if (b.top > innerHeight + 300 || b.bottom < -300) continue;
    if (!a) e.animate([{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 350, easing: "cubic-bezier(.2,.8,.2,1)" });
    else if (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) > 1) e.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
};

/* ---- Filters: a button that opens the choices; each tag is tapped once for "only these", twice for "not these" ---- */
const SF = [
  ["open", tx("filter.open"), "clock", (s) => openAt(s, S.t, viewDate()) === true && !closedAt(s)],
  ["live", tx("filter.live"), "live", isLive],
  ["calm", tx("filter.calm"), "quiet", (s) => !s.keys.has("um.laut")],
  ["sockets", tx("filter.sockets"), "sock", (s) => s.keys.has("aus.stromviel")],
  ["food", tx("filter.food"), "fork", (s) => s.keys.has("food.mensa") || s.keys.has("food.cafeteria")],
  ["sun", tx("filter.sun"), "sun", (s) => s.keys.has("aus.fenster")],
  ["group", tx("filter.group"), "group", (s) => s.keys.has("work.coworking") || s.keys.has("work.gruppe")],
  ["wheel", tx("filter.wheel"), "step", (s) => s.keys.has("aus.rollstuhl")],
  ["h24", tx("filter.h24"), "card", (s) => s.n],
  ["fav", tx("filter.saved"), "heart", (s) => favs.has(s.key)]
];
const RF = [
  ["lecture", tx("filter.lecture"), "board", (r) => r.type === "lecture"],
  ["seminar", tx("filter.seminar"), "group", (r) => r.type === "seminar"],
  ["flex", tx("filter.flex"), "chair", (r) => r.flex],
  ["fav", tx("filter.saved"), "heart", (r) => favs.has(r.key)]
];
const MTAG = {
  vegan: ["🌱", "#1f9d55"], vegi: ["🥦", "#5aa832"], beef: ["🐄", "#b5523b"], pork: ["🐖", "#d9738f"], poultry: ["🐔", "#d79a2b"],
  game: ["🦌", "#8a5a3c"], fish: ["🐟", "#2f7fc1"], soup: ["🍲", "#c77b30"], dessert: ["🍰", "#b65fc2"], buffet: ["🥗", "#6b7280"],
  trucks: ["🚚", "#7c6f5a"]
};
const { tri } = mensa;
const triOk = (v, has) => v === 1 ? has : v === -1 ? !has : true;
// The state is behind the name: a check (only these) or an x (not these)
const tchip = (store_, k, t, i, v) => `<button class="chip tchip${v === -1 ? " out" : ""}" type="button" data-tchip="${store_}:${k}" data-k="${store_}:${k}"${k === "beef" ? ' data-tour="beef"' : ""} aria-pressed="${v === 1 ? "true" : v === -1 ? "mixed" : "false"}" aria-label="${v === 1 ? tx("filter.only", { name: t }) : v === -1 ? tx("filter.without", { name: t }) : t}" title="${v === 1 ? tx("filter.only", { name: t }) : v === -1 ? tx("filter.without", { name: t }) : t}">${!i ? "" : i.length > 2 ? ic(i) : `<span class="emo">${i}</span>`}${t}${v ? `<i class="tmark">${ic(v === 1 ? "check" : "x")}</i>` : ""}</button>`;
const PRICEGROUPS = [tx("dish.students"), tx("dish.staff"), tx("dish.guests")];
const DISHTYPES = ["beef", "pork", "poultry", "fish", "vegi", "vegan", "buffet", "soup", "dessert", "game"], dishName = (k) => k === "buffet" ? tx("dish.buffet") : mensa.TAG_LABEL[k];
// The chips of the Mensa filters: what a dish is, and the allergens to leave out (allergens.js)
const DISHCHIPS = DISHTYPES.map((x) => [x, dishName(x), MTAG[x][0]]), ALLCHIPS = ALLERGENS.map(([id, name]) => [keyOf(id), name, ""]);
const chipsOf = (st) => ({ spaceF: SF, roomF: RF, mensaHide: [...DISHCHIPS, ...ALLCHIPS] })[st];
// The filters set on a page, as plain values: what the button counts and a profile keeps. "Also hide traces" does nothing without an allergen
const mtags = (f) => [...chipsOf("mensaHide").map(([x]) => x), ...(leftOut(f).length ? [TRACES] : [])];
const filtersOf = (k) => {
  const f = k === "study" ? sf() : k === "rooms" ? rf() : mh(), tags = k === "trends" ? [] : k === "mensa" ? mtags(f) : (k === "study" ? SF : RF).map(([x]) => x);
  const more = {
    study: { seats: f.seats, full: S.max < 100 && S.max },
    rooms: { dur: S.dur !== 60 && S.dur, big: S.seats },
    mensa: { words: (f.words || "").trim() },
    trends: { td: S.td !== 60 && S.td, tlive: S.tlive }
  }[k];
  return Object.fromEntries([...tags.map((x) => [x, tri(f[x])]), ...Object.entries(more)].filter(([, v]) => v));
};
const useFilters = (k, p) => {
  if (k === "study") { setF("spaceF", { ...p }); S.max = p.full || 100; }
  else if (k === "rooms") { const { dur, big, ...f } = p; setF("roomF", f); Object.assign(S, { dur: dur || 60, seats: big || 0 }); }
  else if (k === "mensa") { const f = mh(); setF("mensaHide", { ...keptBy(p, f), ...p, mx: f.mx }); }
  else Object.assign(S, { td: p.td || 60, tlive: p.tlive || "" });
};
const fcount = (k) => Object.keys(filtersOf(k)).length + (k === "mensa" && mh().min ? 1 : 0);
const fcnt = () => $$(".fbtn2").forEach((x) => { const n = fcount(x.dataset.for); x.innerHTML = `${ic("filter")}${tx("common.filters")}${n ? `<b>${n}</b>` : ""}`; });

document.addEventListener("click", (e) => {
  const c = e.target.closest?.(".li.on");
  if (!c || e.target.closest("a,button,input,label,select,.act,.rlist,.drow,.dc")) return;
  pick(c.dataset.li, "list");
});
/* ---- Pictures with a fallback: a photo that doesn't load becomes the model of the building, then a plain tile ---- */
const img = (src, fb, cls = "", eager = false, w = 640, h = 480) => src
  ? `<img${cls ? ` class="${cls}"` : ""} src="${esc(src)}"${fb && fb !== src ? ` data-fb="${esc(fb)}"` : ""} width="${w}" height="${h}" alt=""${eager ? "" : ' loading="lazy"'} decoding="async">`
  : "";
const bpic = (b, cls = "") => render3(b) ? img(render3(b), "", cls) : bfill(b, cls);
const modelOf = (b) => render3(b) || render3(CAMPUS_PIC[D.b[b]?.c] || "HG");
const spic = (s, eager) => s.pic ? img(s.pic, modelOf(s.b), "", eager) : bpic(s.b);

/* ---- Start page ---- */
const V = {}, R = {};
// Shown only after some seconds (style.css): what is loading takes long
const slowly = () => `<span class="slowly"><span>${tx("offline.takesLong")}</span><button class="btn ghost" type="button" data-act="reload">${ic("refresh")}${tx("common.tryAgain")}</button></span>`;
// today in steps of 2 hours, a rough overview: full bars were measured, hatched ones are the forecast
const avg5 = (L) => { const V = L.filter((v) => v != null); return V.length ? Math.round(V.reduce((a, b) => a + b, 0) / V.length / 5) * 5 : null; };
const dayBars = (s) => {
  const H = [8, 10, 12, 14, 16, 18, 20].map((h) => {
    const K = [0, 1, 2, 3].map((i) => h * 2 + i), was = avg5(K.map((k) => k === NS ? (isLive(s) ? s.pct : null) : k < NS ? s.today?.[k] : null));
    return { h, fc: was == null, v: was ?? avg5(K.map((k) => usual(s, k * 30))) };
  });
  if (H.every((x) => x.v == null)) return "";
  const say = H.filter((x) => x.v != null).map((x) => `${x.h}:00 ${x.v}%${x.fc ? ` ${tx("home.expected")}` : ""}`).join(", ");
  return `<div class="day2"><div class="dl"><b>${tx("day.todayTitle")}</b><span><i class="swa"></i>${tx("full.measured")}</span><span><i class="swa fc"></i>${tx("full.forecast")}</span></div>
    <div class="hrs" role="img" aria-label="${say}">${H.map((x) => `<div class="${x.fc ? "fc" : ""}"><span><i style="height:${x.v ?? 0}%"></i></span><small>${String(x.h).padStart(2, "0")}</small></div>`).join("")}</div></div>`;
};
const card = (s, eager, big) => {
  const t = S.t, p = pctAt(s, t), c = closedAt(s, t);
  return `<article class="card pc${big ? " big1" : ""}${c ? " off" : ""}" data-id="s${s.i}" data-tour="place${c ? " closed" : ""}"><div class="ph">${spic(s, eager)}${heart(s.key, s.name)}${c ? "" : closing("place", s.i, "pic")}${saidSpot("stars", s.key)}</div>
    <div class="pb"><h3><a href="#place-${s.i}">${esc(s.name)}</a></h3><p class="line"><span>${esc(s.sub)}</span><span class="wl">${near(s.b)}</span></p>${saidSpot("short", s.key)}
    ${c ? "" : holidayLine("study", s.uni, viewDate())}${c ? shutLine(s, c) : s.pct != null || (!isNow(t) && p != null) ? examLine(s) + occ(s, t) : noLive(s)}${big ? dayBars(s) : ""}</div></article>`;
};
// card without a count: opening hours and seats, and a quiet "No live data" label instead of an empty bar
// empty state buttons: clear the filters; "Reset to now" when another day or time is picked
const resetBtn = () => S.auto ? "" : `<button class="btn ghost" type="button" data-act="whennow">${ic("refresh")}${tx("common.resetNow")}</button>`;
const noneBtns = (act) => `<div class="nyb"><button class="btn main" type="button" data-act="${act}" data-k="clear">${tx("filter.clear")}</button>${resetBtn()}</div>`;
const dayHours = (s) => hoursOf(s, viewDate());
const examTxt = (s) => { const x = lineHours(s, viewDate()) ? null : examHours(s, viewDate()); return x ? examHoursText(x) : ""; };
const examLine = (s) => { const t = examTxt(s); return t ? `<div class="nolive"><span class="xh">${ic("clock")}${t}</span></div>` : ""; }; // above a count
const hoursTxt = (s) => {
  if (s.n) return tx("hours.dayNight");
  const h = dayHours(s); return examTxt(s) || (h ? `${hm(h[0])}–${hm(h[1])}` : h === null ? tx("hours.closedThatDay") : "");
};
const noLive = (s) => `<div class="nolive">${hoursTxt(s) ? `<span${examTxt(s) ? ` class="xh"` : ""}>${ic("clock")}${hoursTxt(s)}</span>` : ""}${s.s ? `<span>${ic("chair")}${tx("common.seats", { n: s.s })}</span>` : ""}<small data-tour="no-count">${tx("full.noLive")}</small></div>`;
// Closed right now: when it opens again, or in the exam session its hours that day
const shutHours = (s, c) => {
  const t = c.to || (s.closed && isToday()) ? "" : examTxt(s);
  return t ? `<span class="opens">${t}</span>` : opensLine(c);
};
const shutLine = (s, c) => `<div class="nolive">${shutTag(c)}${shutHours(s, c)}${s.s ? `<span>${ic("chair")}${tx("common.seats", { n: s.s })}</span>` : ""}</div>`;
const hist = (s, from) => {
  const T = [];
  for (let t = from; t <= 1290; t += 30) if (full(s, t) != null) T.push(t);
  if (!T.length) return `<p class="none-yet-s">No usual level for the rest of today yet.</p>`;
  return `<div class="hist" role="img" aria-label="${T.map((t) => `${hm(t)} ${full(s, t)}%`).join(", ")}">${T.map((t, j) => `<div class="${tone3(full(s, t))}${t === from ? " on" : ""}" title="${hm(t)}, ${full(s, t)}% full" style="--p:${Math.max(.1, full(s, t) / 100)};--j:${j}"><i></i></div>`).join("")}</div><div class="axis" aria-hidden="true"><span>${hm(T[0])}</span><span>${hm(T[T.length >> 1])}</span><span>${hm(T.at(-1))}</span></div>`;
};
const eatOpen = (m, t = nowT(), day = nowD()) => { const h = m.hd[day]; return day < 5 && !!h && t >= h[0] && t < h[1]; };
const roomsNow = () => nowD() > 4 || nowT() >= CLOSE ? [] : freeRooms(S.day, roomT(), 60).filter((r) => !roomsShut(r.b, D.days[S.day], false));
// "Closed until 3 Jan", when everything of a kind is closed that day, else ""
const allShut = (c) => (c && !c.none ? closedShort(c) : "");
const placesNone = () => allShut(allClosed(D.spaces.filter(ofUni).map((s) => closedAt(s))));
const mensasNone = () => allShut(mensasShut(mealMensas()));
// start page: an empty list is left out, unless another day or time is picked: then it offers the way back
const homeNone = (title, text, unknown = false) => S.auto && !unknown ? "" : `<div class="head sec0"><h2>${title}</h2></div><div class="none-yet"><p>${text}</p><div class="nyb">${resetBtn()}</div></div>`;
V.home = () => {
  const when = joined(dayWord(S.tday), hm(S.t)), eatWhen = D.days[S.md] === todayIso() ? "" : tx("day.on", { day: DAYNAMES[S.md] }), dinner = S.meal === "dinner";
  const live = D.spaces.filter((s) => ofUni(s) && pctAt(s) != null && !closedAt(s)),
    by = (s) => pctAt(s) + Math.min(60, walk(S.at, s.b)) * 3, [one, ...more] = placesInTime(live, (a, b) => by(a) - by(b)),
    rest = placesInTime(more, (a, b) => dist(a.b) - dist(b.b) || pctAt(a) - pctAt(b)).filter((s, i, A) => A.findIndex((x) => x.b === s.b) === i).slice(0, 4);
  const roomy = live.filter((s) => pctAt(s) < 50).length, allRooms = D.rooms.filter(ofUni),
    openRooms = allRooms.filter((r) => !bShut(r.b)), free = roomsNow(), time = roomT(),
    mensasToday = D.mensas.filter((m) => ofUni(m) && nowD() < 5 && m.hd[nowD()]),
    mensasOpen = mensasToday.filter((m) => eatOpen(m)).length;
  const noRooms = isPoor() && nowD() < 5 && D.runknown[nowD()], noMenus = nowD() < 5 && D.munknown[nowD()], unknown = tx("offline.unknown");
  const tile = (h, i, t, n, of, what, none) => `<a href="#${h}"><span class="t">${ic(i)}${t}</span>${of ? `<p>${tx(what, { n: `<b data-n="${n}">${n}</b>`, of })}</p>${meter(n / of * 100, 1)}` : `<p>${none}</p>`}</a>`;
  const nearest = [...new Set(free.map((r) => r.b))].sort((a, b) => dist(a) - dist(b))[0],
    rooms = free.filter((r) => r.b === nearest).sort((a, b) => freeTo(b, time, S.day) - freeTo(a, time, S.day)).slice(0, 4),
    eat = plates(S.md, S.meal).slice(0, 4);
  return `<div class="wrap view">${store.trial ? "" : addBanner}${pals() ? pals().cards() : ""}<div class="now">${tile("study", "book", tx("page.study"), roomy, live.length, live.length && !live.some(isLive) && isNow(S.t) ? "home.placesUsually" : "home.placesFree", placesNone() || tx("home.noCounts"))}${tile("rooms", "board", tx("page.rooms"), free.length, noRooms || nowD() > 4 || nowT() >= CLOSE ? 0 : openRooms.length, S.auto ? "home.roomsFree" : "home.roomsFreeThen", nowD() > 4 ? tx("home.weekendRooms") : allShut(roomsClosed(allRooms)) || (noRooms ? unknown : tx("home.closing")))}${tile("mensa", "fork", tx("page.mensa"), mensasOpen, mensasToday.length, S.auto ? "home.mensasOpen" : "home.mensasOpenThen", nowD() > 4 ? tx("home.weekendMenus") : mensasNone() || (noMenus ? unknown : null) || tx(S.auto ? "home.noMenusToday" : "home.noMenusThen"))}</div>${only()}
    ${one ? `<div class="head sec0"><h2>${S.auto && !one.est ? tx("home.best") : tx("home.bestAt", { when })}</h2><a class="btn sm" href="#study">${tx("home.allPlaces")}</a></div><div class="duo">${card(one, 1, 1)}${rest.map((s) => card(s, 1)).join("")}</div>` : `<div class="none-yet"><h2>${placesNone() || (live.length ? tx("home.closeBefore") : tx("home.noCountNow"))}</h2><p>${live.length ? "" : META.updated ? tx("home.lastCount", { time: `${hm(minsOf(META.updated))}${META.updated.toDateString() === NOWD.toDateString() ? "" : `, ${dateText(META.updated)}`}` }) : tx("home.countsFailed")} ${tx("home.placesStill")}</p><div class="nyb"><a class="btn main" href="#study">${tx("home.lookPlaces")}</a>${resetBtn()}</div></div>`}
    ${store.trial || store.get("quickHid", false) ? "" : quickSection(S.uni)}
    ${bandHtml()}
    ${eat.length ? `<div class="head sec0"><h2>${eatWhen ? tx(dinner ? "home.dinnerOn" : "home.lunchOn", { when: eatWhen }) : tx(dinner ? "home.dinner" : "home.lunch")}</h2><a class="btn sm" href="#mensa">${tx("home.allDishes")}</a></div><div class="grid few">${eat.map((d) => dish(d, 1)).join("")}</div>` : homeNone(tx(dinner ? "home.dinner" : "home.lunch"), mensasNone() ? sentence(mensasNone()) : D.munknown[S.md] ? unknown : tx("home.noPhotos"), D.munknown[S.md])}
    ${rooms.length ? `<div class="head sec0"><h2>${tx("home.roomsNear")}</h2><a class="btn sm" href="#rooms">${tx("home.allRooms")}</a></div><section class="bld" style="margin-top:0"><header>${bpic(nearest, "thumb")}<div><h3>${esc(btitle(nearest))}</h3><p>${near(nearest)}, <strong>${tx("rooms.nFree", { n: free.filter((r) => r.b === nearest).length })}</strong></p></div></header><ul class="rows"><li class="row ticks" aria-hidden="true">${ticks}</li>${rooms.map((r) => row(r, time, S.day, 1)).join("")}</ul></section>` : homeNone(tx("home.roomsNear"), noRooms ? unknown : allShut(roomsClosed(allRooms)) ? tx("home.roomsClosed") : tx("home.noRoom"), noRooms)}</div>`;
};

/* ---- Study places ---- */
const order = {
  near: (a, b) => dist(a.b) - dist(b.b) || b.s - a.s,
  empty: (a, b) => (full(a, S.t) ?? 200) - (full(b, S.t) ?? 200) || dist(a.b) - dist(b.b),
  seats: (a, b) => b.s - a.s || dist(a.b) - dist(b.b),
  fav: (a, b) => favs.has(b.key) - favs.has(a.key) || dist(a.b) - dist(b.b),
  exam: (a, b) => byQuiet(a, b) || dist(a.b) - dist(b.b)
};
const byQuiet = quietFirst((s) => pctAt(s));
const studyBase = () => {
  const f = sf();
  return D.spaces.filter((s) => ofUni(s) && SF.every(([k, , , test]) => triOk(tri(f[k]), test(s))) && (!f.seats || s.s >= f.seats) && (S.max >= 100 || (!closedAt(s) && (full(s, S.t) ?? 101) <= S.max)));
};
// The places without a count, and the closed ones after them
const restNote = (L) => {
  const n = L.filter((s) => closedAt(s)).length;
  return tx(!n ? "study.noCount" : n < L.length ? "study.noCountClosed" : isNow(S.t) ? "study.closedNow" : "study.closedThen");
};
R.study = () => {
  const list = closedLast(studyBase().filter((s) => (!S.area || areaOf(s.b) === S.area) && (!S.bf || s.b === S.bf)), closedAt, order[S[sortsOf("study")[0]]] || order.near),
    where = S.area ? tx("study.at", { area: AREA[S.area] }) : "", live = list.filter((s) => pctAt(s) != null && !closedAt(s)),
    now = isNow(S.t) && (!live.length || live.some(isLive)), rest = list.filter((s) => !live.includes(s)), n = S.more ? rest.length : 8, all = S.live || fcount("study") || S.area || S.max < 100;
  const updated = META.updated ? hm(minsOf(META.updated)) : "";
  return `${live.length ? `<div class="head"><h2>${now ? tx("study.now", { where }) : tx("study.usual", { time: hm(S.t), where })}</h2><p data-tour="counted">${!now ? tx("study.fromCounts") : updated ? tx("study.countedAt", { time: updated }) : tx("study.counted")}</p></div><div class="grid">${live.slice(0, all ? 999 : 8).map((s, i) => card(s, i < 4)).join("")}</div>${live.length > 8 && !all ? `<p class="more"><button class="btn ghost" type="button" data-act="live" data-k="live">${tx("study.allCounted", { n: live.length })}</button></p>` : ""}` : ""}
    ${rest.length ? `<div class="head sec0"><h2>${where ? tx(live.length ? "study.moreAt" : "study.placesAt", { where }) : tx(live.length ? "study.more" : "study.places")}</h2><p>${restNote(rest)}</p></div><div class="grid">${rest.slice(0, n).map((s) => card(s)).join("")}</div>${rest.length > n ? `<p class="more"><button class="btn ghost" type="button" data-act="more" data-k="more">${tx("study.showAll", { n: rest.length })}</button></p>` : ""}` : ""}
    ${list.length ? "" : `<div class="none-yet"><h2>${tx("study.none")}</h2><p>${tx("study.noneHint")}</p>${noneBtns("clear")}</div>`}`;
};

/* ---- Page controls (Filters button, sort row with favourites-first heart, campus card) and bottom sheets ---- */
const MAPSORT = { study: ["near", "free", "quiet", "long"], rooms: ["near", "free"], mensa: ["near", "cheap", "rating"] };
// Where the picked order of a list is kept in S, and its choices. Exam mode has one more for the study places and keeps its own pick
const EXAMSORT = ["exam", tx("sort.quiet"), "quiet", "vi"];
const sortsOf = (k) => {
  const [sk, all] = SORTS[k], L = k === "map" ? all.filter(([v]) => MAPSORT[S.mapk].includes(v)) : all;
  const places = k === "study" || (k === "map" && S.mapk === "study");
  return places && examOn() ? [k === "map" ? "examsortm" : "examsort", [EXAMSORT, ...L]] : [sk, L];
};
const sortOf = (k) => { const [sk, L] = sortsOf(k); return L.find(([v]) => v === S[sk]) || L[0]; };
const SORTS = {
  study: ["sort", [["near", tx("sort.near"), "nav", "gr"], ["empty", tx("sort.free"), "group", "bl"], ["seats", tx("sort.seats"), "chair", "vi"]]],
  rooms: ["rsort", [["near", tx("sort.near"), "nav", "gr"], ["most", tx("sort.free"), "board", "bl"], ["seats", tx("sort.biggest"), "group", "vi"]]],
  map: ["msortm", [
    ["near", tx("sort.near"), "nav", "gr"], ["free", tx("sort.free"), "group", "bl"], ["quiet", tx("sort.quietest"), "quiet", "vi"],
    ["long", tx("sort.longest"), "clock", "or"], ["cheap", tx("sort.cheap"), "coin", "pk"], ["rating", tx("sort.rating"), "star", "bl"]
  ]],
  mensa: ["msort", [["near", tx("sort.near"), "nav", "gr"], ["cheap", tx("sort.cheap"), "coin", "pk"], ["rating", tx("sort.rating"), "star", "bl"]]]
};
const CAMPK = { study: "area", rooms: "ra", mensa: "mra", trends: "tra", at: "pka" }, BFK = { study: "bf", rooms: "rbf", mensa: "mbf", trends: "tb", at: "at" };
const AREAPIC = { ez: "HG", hb: "HPH", uz: "KOL", ir: "Y15", oe: "OCT" };
const campLabel = (k) => {
  const a = AREAS.find(([x]) => x === S[CAMPK[k]]), b = k === "at" ? "" : S[BFK[k]];
  return b ? `${a ? a[1] : D.b[b]?.c || ""} · ${b}` : a ? a[1] : tx("common.all");
};
// every building of the chosen universities; the ones on another campus stay hidden until you search
const pkList = (k) => {
  const src = k === "rooms" ? D.rooms : k === "mensa" ? D.mensas : k === "at" ? Object.keys(D.b).map((b) => ({ b })) : D.spaces;
  const L = [...new Set(src.filter(ofUni).map((x) => x.b))].filter((b) => D.b[b]);
  return L.sort((x, y) => (!render3(y) - !render3(x)) || x.localeCompare(y));
};
const pkCount = (n) => tx(n > 12 ? "pick.countMore" : "pick.count", { n });
const pkHtml = (k) => {
  const ak = S.pka ?? S[CAMPK[k]] ?? "", cur = k === "at" ? S.at : S[BFK[k]], L = pkList(k), here = (b) => !ak || areaOf(b) === ak;
  return `<div class="pkh"><h3>${k === "at" ? tx("pick.title") : tx("pick.campus")}</h3><button type="button" class="pkx" data-act="pkclose" data-tour="close" aria-label="${tx("common.close")}">${ic("x")}</button></div><p class="pkcur">${esc(k === "at" ? tx("pick.now", { name: btitle(S.at) }) : campLabel(k))}</p><div class="pkuni" data-tour="university" role="group" aria-label="${tx("common.university")}">${[["", tx("pick.both")], ["eth", "ETH"], ["uzh", "UZH"]].map(([v, t]) => `<button type="button" data-act="pkuni" data-v="${v}" data-for="${k}" aria-pressed="${S.uni === v}">${t}</button>`).join("")}</div><div class="pkcamp">${[["", tx("common.all")], ...AREAS].filter(([v]) => !v || !S.uni || L.some((b) => areaOf(b) === v)).map(([v, t]) => `<button type="button" data-act="pkarea" data-for="${k}" data-v="${v}" aria-pressed="${ak === v}"><span class="pp">${v ? img(render3(AREAPIC[v]) || render3("HG"), "", "") : `<span class="c4">${["HG", "HPH", "Y15", "OCT"].map((b) => `<img src="${render3(b)}" alt="">`).join("")}</span>`}</span><small>${t}</small></button>`).join("")}</div><label class="pks" data-tour="building-search">${ic("find")}<input id="pksearch" type="search" placeholder="${tx("pick.search")}" autocomplete="off" data-for="${k}"></label><div class="pkgrid" id="pkgrid">${L.map((b) => `<button type="button" data-act="pkb" data-for="${k}" data-v="${b}" data-q="${esc((b + " " + bname(b)).toLowerCase())}" data-here="${here(b)}"${here(b) ? "" : " hidden"} aria-pressed="${cur === b}">${render3(b) ? `<img src="${render3(b)}" alt="" loading="lazy">` : bfill(b)}<b>${esc(b)}</b></button>`).join("")}</div><p class="pkn" id="pkn">${pkCount(L.filter(here).length)}</p>`;
};
// Page title: icon, name and the campus and building button (Study places, Classrooms, Mensa, Trends)
const titleRow = (k, icon, name) => {
  const b = S[BFK[k]], area = AREA[S[CAMPK[k]]] || "", place = b || area;
  return `<div class="tl1${area && !b && name.length > 8 ? " long" : ""}${name.length > 13 ? " xlong" : ""}">${ic(icon)}<h1 aria-level="2">${name}</h1><span class="in onlyd">${tx("page.in")}</span>
      <button type="button" class="cmp" data-act="campsheet" data-tour="campus" data-for="${k}" aria-label="${tx("page.campusIs", { name: esc(place || tx("pick.all")) })}">${ic("pin")}<span class="onlyd">${esc(b && k === "trends" ? btitle(b) : place || tx("pick.allCampuses"))}</span><span class="onlyp">${esc(place || tx("common.all"))}</span>${ic("down")}</button></div>`;
};
const filterBtn = (k) => {
  const n = fcount(k);
  return `<button type="button" class="fbtn3${n ? " on" : ""}" data-act="fsheet" data-tour="filters" data-for="${k}" aria-label="${n ? tx("filter.nOn", { n }) : tx("common.filters")}">${ic("filter")}<span class="ft">${tx("common.filters")}</span>${n ? `<b>${n}</b>` : ""}</button>`;
};
const sortBox = (k) => {
  const [sk] = sortsOf(k), cur = sortOf(k), fav = S[sk] === "fav";
  return `<div class="sortpill"><button type="button" class="fh" data-act="favfirst" data-for="${k}" aria-pressed="${fav}" aria-label="${tx("sort.favFirst")}">${ic("heart")}</button><span class="sep"></span><button type="button" class="sm" data-act="sortmenu" data-for="${k}"><small>${tx("sort.sort")}</small>${ic(fav ? "heart" : cur[2])}<span>${fav ? tx("sort.fav") : cur[1]}</span>${ic("down")}</button></div>`;
};
// Classrooms: shorter / longer, the same steps as in the filters
const DURS = [60, 120, 180, 240];
const durStep = (n, label) => {
  const v = n < 0 ? DURS.filter((x) => x < S.dur).at(-1) : DURS.find((x) => x > S.dur);
  return `<button type="button" class="cb${n > 0 ? " flip" : ""}" data-act="durstep" data-v="${v ?? S.dur}" data-k="dur${n}" aria-label="${label}"${v ? "" : ` aria-disabled="true"`}>${ic("left")}</button>`;
};
const durPick = () => `<div class="wk2 onlyd" role="group" aria-label="${tx("rooms.freeFor")}">${durStep(-1, tx("rooms.shorter"))}<div class="wt"><small>${tx("rooms.freeForCaps")}</small><b aria-live="polite">${SAY.dur(S.dur)}</b></div>${durStep(1, tx("rooms.longer"))}</div>`;
const PAGE = { study: ["book", tx("page.study")], rooms: ["board", tx("page.rooms")], mensa: ["fork", tx("page.mensa")] };
const ctlHead = (k, note = "", tabs = "") => `<div class="trh pgh">${titleRow(k, ...PAGE[k])}
    <div class="tr2">${k === "rooms" ? durPick() : ""}${tabs}${sortBox(k)}${filterBtn(k)}</div></div>${note ? `<div class="pgn">${note}</div>` : ""}`;
const SX = `<button class="bsx" type="button" data-act="sheetx" data-tour="close" aria-label="${tx("common.close")}">${ic("x")}</button>`;
const sheetIn = (html) => `<i class="grab"></i>${/class="(pkx|mpx)"/.test(html) ? "" : SX}${html}`;
const sheetFill = (html) => { const b = $("#bsheet"); if (b) keepFocus(b, () => { b.innerHTML = sheetIn(html); }); };
const sheetOpen = (html, cls = "", at) => {
  sheetClose();
  const an = at && !smallMap();
  document.body.insertAdjacentHTML("beforeend", `<div class="bsback${an ? " clear" : ""}" id="bsback"></div><div class="bsheet ${cls}${an ? " anch" : ""}" id="bsheet" data-tour="sheet" role="dialog" aria-modal="true">${sheetIn(html)}</div>`);
  popAt = an ? at : null;
  if (an) { placePop(); popInView(); }
  sheetFocus(at);
};
// By keyboard: the focus goes into the popup, and back to where it was when the popup closes
let popBack = null;
const sheetFocus = (from) => {
  const el = $("#bsheet"), was = from instanceof Element ? from : document.activeElement;
  popBack = was && was !== document.body ? trace(was) : null;
  el.setAttribute("aria-label", $("h2, h3", el)?.textContent || tx("common.options"));
  el.tabIndex = -1; el.focus({ preventScroll: true });
};
const sheetLeft = () => { if (document.activeElement === document.body) popBack?.()?.focus({ preventScroll: true }); popBack = null; };
// A popup hangs under its button. In the page it scrolls along with the button; from the fixed top bar it stays where it is
let popAt = null;
const popBtn = () => popAt?.isConnected ? popAt : popAt && $(`[data-act="${popAt.dataset.act}"][data-for="${popAt.dataset.for}"]`); // the page may have been drawn again
const fixedIn = (e) => !!e && (getComputedStyle(e).position === "fixed" || fixedIn(e.parentElement));
const placePop = () => {
  const el = $("#bsheet.anch"), at = popBtn(); if (!el || !at) return;
  const r = at.getBoundingClientRect(), w = el.offsetWidth, page = !fixedIn(at), right = at.matches(".fbtn3") || r.left + w > innerWidth - 12;
  el.classList.toggle("page", page);
  el.style.left = `${Math.round(right ? Math.max(12, r.right - w) : r.left)}px`;
  el.style.top = `${Math.round(page ? r.bottom + 8 + scrollY : Math.min(r.bottom + 8, innerHeight - el.offsetHeight - 12))}px`;
};
// Too low to see all of it: the page scrolls up, as far as the button stays visible
const popInView = () => {
  const el = $("#bsheet.page"), at = popBtn(); if (!el || !at) return;
  const r = at.getBoundingClientRect(), by = Math.min(r.bottom + 8 + el.offsetHeight + 12 - innerHeight, r.top - 84);
  if (by > 0) scrollBy({ top: by, behavior: scrolling() });
};
addEventListener("resize", () => { if (!popAt) return; if (!smallMap()) placePop(); else sheetClose(); });
// After a page change the photo at the top still shrinks or grows for a moment: the popup goes along with its button
new ResizeObserver(() => { if (popAt) placePop(); }).observe($("#hero"));
const sheetClose = () => {
  const add = $("#bsheet.addhow");
  popAt = null;
  for (const id of ["bsheet", "bsback"]) { const e = $(`#${id}`); if (e) e.outerHTML = ""; }
  sheetLeft();
  if (add) addApp.closed();
};
/* ---- Filter popup: profiles, then a section per filter, Clear filters at the bottom right ---- */
const fsec = (title, body, hint = "") => `<section><small class="cap">${title}${hint ? ` <em>${hint}</em>` : ""}</small>${body}</section>`;
const fseg = (k2, L, v) => `<div class="fseg">${L.map(([x, t]) => `<button type="button" data-act="fset" data-k2="${k2}" data-v="${x}" data-k="${k2}:${x}" aria-pressed="${String(v) === String(x)}">${t}</button>`).join("")}</div>`;
const fchips = (st, f, L) => `<div class="chips">${L.map(([x, t, i]) => tchip(st, x, t, i, tri(f[x]))).join("")}</div>`;
// Next to the title: Save as profile once a filter is set, Delete profile while a saved one is on. Up here nothing below moves
const fspot = (k) => {
  const now = filtersOf(k), on = store.trial ? null : profileOn(k, now);
  if (on && !lacksAllergens(now, on.filters)) return `<button type="button" class="chip del" data-act="profdel" data-v="${esc(on.name)}" data-k="profspot">${ic("trash")}${tx("profile.delete")}</button>`;
  return Object.keys(now).length ? `<button type="button" class="chip new" data-act="profnew" data-k="profspot">${ic("plus")}${tx("profile.save")}</button>` : "";
};
const fprofs = (k) => {
  const L = store.trial ? [] : profiles(k), on = profileOn(k, filtersOf(k))?.name; if (!L.length) return "";
  return fsec(tx("profile.caps"), `<div class="chips prof">${L.map((p, i) => `<button type="button" class="chip" data-act="prof" data-v="${i}" data-k="prof:${i}" aria-pressed="${p.name === on}">${esc(p.name)}</button>`).join("")}</div>`);
};
const ffoot = (k) => {
  const n = fcount(k);
  return `<div class="ffoot"><button type="button" class="btn main onlyp" data-act="sheetdone">${tx("filter.show")}</button><span class="fon onlyd">${n ? tx("filter.count", { n }) : tx("filter.noneOn")}</span><button type="button" class="btn clrf" data-act="${FCLEAR[k]}" data-k="clear"${n ? "" : " disabled"}>${tx("filter.clear")}</button></div>`;
};
const FCLEAR = { study: "clear", rooms: "clearrooms", mensa: "clearmensa", trends: "cleartrends" };
const FSECS = {
  study: () => fsec(tx("filter.capsPlace"), fchips("spaceF", sf(), SF)) + fsec(tx("filter.capsFull"), fseg("max", [...[25, 50, 75].map((n) => [n, tx("filter.upTo", { n })]), [100, tx("filter.anyLevel")]], S.max))
    + fsec(tx("filter.capsSeats"), fseg("sseats", [[0, tx("filter.anyLevel")], [10, "10+"], [20, "20+"], [50, "50+"], [100, "100+"]], sf().seats || 0)),
  rooms: () => fsec(tx("filter.capsRoom"), fchips("roomF", rf(), RF)) + fsec(tx("rooms.freeForCaps"), fseg("dur", [60, 120, 180, 240].map((m) => [m, dur(m)]), S.dur))
    + fsec(tx("filter.capsSeats"), fseg("seats", [[0, tx("filter.anyLevel")], [3, "30+"], [5, "100+"], [7, "200+"]], S.seats)),
  trends: () => fsec(tx("filter.capsStay"), fseg("td", [30, 60, 120, 240].map((m) => [m, dur(m)]), S.td)) + fsec(tx("filter.capsShow"), fseg("tlive", [["", tx("filter.allPlaces")], ["1", tx("filter.countedOnly")]], S.tlive || "")),
  mensa: () => `<div class="fpair">${fsec(tx("filter.capsMeal"), fseg("meal", [["lunch", tx("mensa.lunch")], ["dinner", tx("mensa.dinner")]], S.meal))}${fsec(tx("filter.capsTrucks"), `<label class="ftog"><span class="emo">${MTAG.trucks[0]}</span>${tx("common.show")}<input type="checkbox" class="switch" data-trucks aria-label="${tx("filter.trucks")}"${trucksOn() ? " checked" : ""}></label>`)}</div>`
    + fsec(tx("filter.capsDish"), fchips("mensaHide", mh(), DISHCHIPS), tx("filter.tapDish"))
    + fsec(tx("filter.capsAllergens"), `${fchips("mensaHide", mh(), ALLCHIPS)}<label class="ftog ftrace">${tx("filter.traces")}<input type="checkbox" class="switch" data-traces${mh()[TRACES] ? " checked" : ""}></label><p class="fnote">${tx("filter.allergenNote")}</p>`, tx("filter.tapAllergen"))
    + fsec(tx("filter.capsWords"), `<label class="pks"><input type="text" data-words value="${esc(mh().words || "")}" placeholder="${tx("filter.wordsExample")}" autocomplete="off" aria-label="${tx("filter.words")}"></label>`)
    + (Object.values(mh().mx || {}).some(Boolean)
      ? `<p class="fnote">${tx("filter.mensasOut")} <button type="button" class="linkish" data-act="mxclear">${tx("filter.everyMensa")}</button></p>`
      : ""),
};
const fsheetHtml = (k) => `<div class="fhd"><h3>${tx("common.filters")}</h3><div id="fspot">${fspot(k)}</div></div><div class="fbody"><div id="fprofs">${fprofs(k)}</div>${FSECS[k]()}</div>${ffoot(k)}`;
// After a word or a switch: only what stands around it, so it keeps the focus
const fsheetEdge = (k) => { if (!$("#fprofs")) return; $("#fspot").innerHTML = fspot(k); $("#fprofs").innerHTML = fprofs(k); $("#bsheet .ffoot").outerHTML = ffoot(k); fbtnNew(k); };
const fbtnNew = (k) => { const b = $(`.fbtn3[data-for="${k}"]`); if (b) b.outerHTML = filterBtn(k); placePop(); };
// After a tap: the popup shows the new state, at the same scroll position and with the same button focused
const fsheetNew = (k, focus) => {
  const b = $("#bsheet"), top = $(".fbody", b).scrollTop; sheetFill(fsheetHtml(k)); $(".fbody", b).scrollTop = top;
  if (focus) $(`[data-k="${CSS.escape(focus)}"]`, b)?.focus({ preventScroll: true }); fbtnNew(k);
};
document.addEventListener("click", (e) => {
  const k = $("#bsheet")?.dataset.k, b = e.target.closest?.("#bsheet :is([data-tchip],[data-act^=clear],[data-act=fset],[data-act=prof],[data-act=profdel],[data-act=mxclear])");
  if (e.target.id === "bsback") { sheetClose(); if (k) render(); }
  else if (k && b) setTimeout(() => $("#bsheet") && fsheetNew(k, b.dataset.k), 30);
  else if ($("#bsheet.page") && e.target.closest?.("#nav")) sheetClose();
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "pform") return;
  e.preventDefault();
  const k = $("#bsheet")?.dataset.k, name = $("input", e.target).value.trim();
  if (!k || !name) return $("input", e.target).focus();
  saveProfile(k, name, filtersOf(k)); fsheetNew(k); toast(tx("profile.saved", { name }));
});
document.addEventListener("keydown", (e) => {
  const el = $("#bsheet"); if (!el || $("dialog[open]")) return;
  if (e.key === "Escape") sheetClose(); else if (e.key === "Tab") stayInside(el, e);
});

V.study = () => {
  const base = studyBase();
  return `<div class="wrap view">${ctlHead("study", examOn() ? wknote(tx(sortOf("study") === EXAMSORT ? "study.examQuiet" : "study.exam")) : "")}${only()}${pals() ? pals().cards() : ""}<div id="res">${R.study()}</div></div>`;
};

/* ---- Classrooms ---- */
const pct = (m) => ((m - OPEN) / (CLOSE - OPEN) * 100).toFixed(2);
const bar = (r, day, at) => `<span class="day" aria-hidden="true">${pieces(r, day).filter((p) => p[2]).map(([a, b]) => `<i class="${at != null && a <= at && b > at ? "now" : ""}" style="left:${pct(a)}%;width:calc(${(pct(b) - pct(a)).toFixed(2)}% - 2px)"></i>`).join("")}${at == null || at < OPEN || at > CLOSE ? "" : `<s style="left:${pct(at)}%"></s>`}</span>`;
const noBar = `<span class="day" aria-hidden="true"></span>`; // a closed building: no free time
const HOURS = [7, 10, 13, 16, 19, 22], ticks = `<div class="ticks">${HOURS.map((h) => `<i style="left:${pct(h * 60)}%">${h}:00</i>`).join("")}</div>`;
const rname = (r) => `${r.b} ${roomNo(r)}`;
const row = (r, t = S.from, day = S.day, noHeart) => {
  const c = roomsShut(r.b, D.days[day], false), e = freeTo(r, t, day), n = e ? 0 : freeFrom(r, t, day);
  return `<li class="row" data-id="r${r.i}"><a href="#room-${r.i}">${esc(rname(r))}${r.s ? `<span class="st"> ${tx("common.seats", { n: r.s })}</span>` : ""}</a><span class="st">${r.s ? tx("common.seats", { n: r.s }) : ""}</span>${c ? noBar : bar(r, day, t)}<span class="till">${c ? `<b>${c.word || tx("closed.word")}</b><small>${untilText(c)}</small>` : `<b>${e ? tx("rooms.until", { time: hm(e) }) : n ? tx("rooms.from", { time: hm(n) }) : tx("rooms.bookedToday")}</b><small>${e ? tx("rooms.freeForTime", { time: dur(e - t) }) : tx("rooms.bookedNow")}</small>`}</span>${noHeart ? "" : heart(r.key, rname(r), "flat")}${saidSpot("short", r.key)}</li>`;
};
// share of the rest of the day (t to closing) that a room is free, 0..100
const restFree = (r, t, day) => pieces(r, day).filter((p) => p[2]).reduce((n, [a, b]) => n + Math.max(0, Math.min(b, CLOSE) - Math.max(a, t)), 0) / Math.max(1, CLOSE - t) * 100;
const roomTile = (r, e, t, d, c) => {
  if (c) return `<li><p class="rch"><a href="#room-${r.i}">${esc(rname(r))}</a><small>${r.s || ""}</small></p>${meter(0)}<em class="n">${tx(c.word ? "offline.unknownShort" : "rooms.closed")}</em></li>`;
  const ok = e - t >= 30, f = ok ? 0 : freeFrom(r, t, d), tone = ok ? "g" : f ? "a" : "r";
  const txt = ok ? (e >= CLOSE ? tx("rooms.freeAllDay") : tx("rooms.freeUntil", { time: hm(e) })) : f ? tx("rooms.freeFrom", { time: hm(f) }) : tx("rooms.booked");
  return `<li><p class="rch"><a href="#room-${r.i}">${esc(rname(r))}</a><small>${r.s || ""}</small></p>${meter(restFree(r, t, d), 1).replace("meter g", `meter ${tone}`)}<em class="${tone}">${txt}</em></li>`;
};
const freeRooms = (day, t, min = 60) => D.rooms.filter((r) => ofUni(r) && freeTo(r, t, day) - t >= min);
const bShut = (b) => roomsShut(b, D.days[S.day], false); // on the day picked for the classrooms
// What fits the filters: the rooms that are free, and those of closed buildings, whatever their bookings say
const roomHits = () => {
  const f = rf(), free = new Set(freeRooms(S.day, S.from, S.dur));
  return D.rooms.filter((r) => ofUni(r) && (free.has(r) || bShut(r.b)) && r.s >= SEATS[S.seats] && RF.every(([k, , , test]) => triOk(tri(f[k]), test(r))));
};
const RSORT = {
  near: (a, b) => dist(a) - dist(b),
  most: (a, b, g) => g[b].length - g[a].length || dist(a) - dist(b),
  seats: (a, b, g) => Math.max(...g[b].map((r) => r.s)) - Math.max(...g[a].map((r) => r.s)) || dist(a) - dist(b),
  fav: (a, b, g) => g[b].some((r) => favs.has(r.key)) - g[a].some((r) => favs.has(r.key)) || dist(a) - dist(b)
};
// Closed buildings are listed, but nothing is free: is everything that fits closed that day, or are the others booked?
const roomsNone = () => {
  const open = D.rooms.some((r) => ofUni(r) && (!S.ra || areaOf(r.b) === S.ra) && (!S.rbf || r.b === S.rbf) && !bShut(r.b)), day = dayWord(S.day);
  return tx(open ? "rooms.someClosed" : "rooms.allClosed", { when: day });
};
R.rooms = () => {
  const hits = roomHits().filter((r) => (!S.ra || areaOf(r.b) === S.ra) && (!S.rbf || r.b === S.rbf)), g = {}; hits.forEach((r) => (g[r.b] ??= []).push(r));
  const B = closedLast(Object.keys(g), bShut, (a, b) => (RSORT[S.rsort] || RSORT.near)(a, b, g)), show = S.bmore ? B : B.slice(0, 5);
  if (!D.rooms.length) return `<div class="none-yet"><h2>${tx("rooms.failed")}</h2><p>${tx("common.tryAgainSoon")}</p></div>`;
  const shut = D.runknown[S.day] && roomsClosed(D.rooms.filter(ofUni));
  if (D.runknown[S.day] && (!shut || shut.word)) return `<div class="none-yet"><h2>${isPoor() ? tx("offline.unknown") : tx("rooms.noBookings", { day: DAYNAMES[S.day] })}</h2><p>${tx(isPoor() ? "offline.notCovered" : "rooms.weekAhead")}</p><div class="nyb">${resetBtn()}</div></div>`;
  const n = hits.filter((r) => !bShut(r.b)).length, key = n ? `<div class="key"><span><i class="a0"></i>${tx("rooms.keyFree")}</span><span><i></i>${tx("rooms.keyBooked")}</span></div>` : `<p>${roomsNone()}</p>`;
  return `${hits.length ? `<div class="head"><h2>${tx("rooms.count", { n })}</h2>${key}</div>` : `<div class="none-yet"><h2>${tx("rooms.none")}</h2><p>${tx("rooms.noneHint")}</p>${noneBtns("clearrooms")}</div>`}
    ${show.map((b, i) => { const L = g[b].sort((x, y) => favs.has(y.key) - favs.has(x.key) || freeTo(y, S.from, S.day) - freeTo(x, S.from, S.day) || y.s - x.s), few = L.length > 5 ? 4 : 5, all = S.open.has(b) ? L : L.slice(0, few), c = bShut(b); return `<section class="bld${c ? " off" : ""}"${i ? "" : ' style="margin-top:0"'}><header class="bhd">${bpic(b, "thumb")}<div><h3><a href="#bld-${b}">${esc(btitle(b))}</a></h3><p>${near(b)}${c ? "" : `, <strong>${tx("rooms.nFree", { n: L.length })}</strong>`}</p>${c ? "" : holidayLine("rooms", D.b[b].u, D.days[S.day])}</div>${c ? `<span class="bshut">${shutTag(c)}${opensLine(c)}</span>` : ""}<a class="btn ghost" href="#map-rooms-${b}" data-act="showmap">${ic("map")}<span>${tx("common.onMap")}</span></a><span class="bgo" aria-hidden="true">${ic("left")}</span></header>
      ${c ? "" : `<ul class="rows"><li class="row ticks" aria-hidden="true">${ticks}</li>${all.map((r) => row(r)).join("")}</ul>`}${L.length > few && !c ? `<button class="all" type="button" data-act="open" data-b="${b}" data-k="open${b}">${S.open.has(b) ? tx("common.fewer") : tx("rooms.allIn", { n: L.length, b })}</button>` : ""}</section>`; }).join("")}
    ${B.length > show.length ? `<p class="more"><button class="btn ghost" type="button" data-act="bmore" data-k="bmore">${tx("rooms.moreBuildings", { n: B.length - show.length })}</button></p>` : ""}`;
};
V.rooms = () => `<div class="wrap view">${ctlHead("rooms", WEEKEND() && S.auto ? wknote(tx("rooms.weekend")) : "")}${only()}<div id="res">${R.rooms()}</div></div>`;

/* ---- Mensa ---- */
const price = (d, g = S.pg) => d.p?.[g] == null ? "" : d.p[g].toFixed(2);
const money = (d) => price(d) ? `<span class="num">${price(d)}${d.w ? ` <small>${tx("mensa.per", { amount: esc(d.w) })}</small>` : ""}</span>` : `<small>${tx("mensa.priceCounter")}</small>`;
const dtag = (d, small) => {
  const k = d.tags[0];
  if (!k) return "";
  const [e, c] = MTAG[k] || ["", "#888"];
  return `<span class="diet dt" style="--tc:${c}"><span class="emo">${e}</span>${small ? "" : mensa.TAG_LABEL[k]}</span>`;
};
const me = (d) => RAW.menus ? mensa.mineFor(d.raw, RAW.menus) : { fav: false, r: 0 };
const dheart = (d, flat = "") => `<button class="heart ${flat}" type="button" data-dfav="${d.id}" aria-pressed="${me(d).fav}" aria-label="${tx("mensa.heart", { name: esc(d.n) })}">${ic("heart")}</button>`;
const stars = (d) => { const r = me(d).r; return r ? `<span class="rated" aria-label="${tx("mensa.yourRatingOf", { n: r })}">${"★".repeat(r)}</span>` : ""; };
const mopen = (m) => {
  const h = m.hd[S.md];
  return !h
    ? tx("hours.closedThatDay")
    : S.md === WD && eatOpen(m)
    ? tx("mensa.openUntil", { time: hm(h[1]) })
    : S.md === WD && NOW >= h[1]
    ? tx("mensa.closedToday", { from: hm(h[0]), to: hm(h[1]) })
    : tx("time.span", { from: hm(h[0]), to: hm(h[1]) });
};
const dish = (d) => dcard(d);
const dishClosing = (d, how) => (D.days[d.i] === todayIso() ? closing("mensa", d.m, how) : ""); // of its mensa, on a dish of today
const plain = (d, pics) => `<li style="--tc:${MTAG[d.tags[0]]?.[1] || "transparent"}">${pics ? (d.pic ? `<img src="${esc(d.pic)}" width="64" height="64" alt="" loading="lazy">` : `<span class="ic">${ic("fork")}</span>`) : ""}<div><a href="#dish-${d.id}">${esc(d.n)}</a><p>${esc(d.d)}</p>${algTag(d)}${dishClosing(d)}</div><div class="pr">${money(d)}${stars(d)}${dtag(d, 1)}</div>${dheart(d, "flat")}</li>`;
const mxOut = (m) => { const x = mh().mx || {}, on = Object.keys(x).filter((k) => x[k] === 1); return on.length ? !on.includes(m.raw.name) : x[m.raw.name] === -1; };
// The dish filters, for every list of dishes. Without room for the label of a dish that isn't sure (pins, plates at the top): surely
const fits = (d) => !mensa.hiddenDish(d.raw, { hide: mh(), group: S.pg });
const allerg = (d) => allergenNote(d.raw, mh(), d.pred), unsure = (d) => !!allerg(d), surely = (d) => fits(d) && !unsure(d);
// "Allergens not known", or on a dish that shows although the filters hide it "Contains milk"; nothing while no allergen is left out
const algTag = (d) => { const a = allerg(d); return a ? `<span class="algtag${a.out ? " out" : ""}">${ic(a.out ? "x" : "alert")}<span>${esc(a.text)}</span></span>` : ""; };
// In a dish's own popup, which opens whatever the filters say
const hiddenTag = (d) => algTag(d) || (fits(d) ? "" : `<span class="wknote">${ic("filter")}<span>${tx("mensa.leftOut")}</span></span>`);
const eats = (d) => { const m = D.mensas[d.m]; return ofUni(m) && d.meal === S.meal && !mxOut(m) && fits(d); };
const cost = (d) => d.p?.[S.pg] ?? 99,
  menu = (day) => D.dishes.filter((d) => d.i === day && eats(d) && (!S.mra || areaOf(D.mensas[d.m].b) === S.mra) && (!S.mbf || D.mensas[d.m].b === S.mbf));
const MSORT = {
  near: (a, b) => dist(D.mensas[a.m].b) - dist(D.mensas[b.m].b) || cost(a) - cost(b),
  cheap: (a, b) => cost(a) - cost(b) || dist(D.mensas[a.m].b) - dist(D.mensas[b.m].b),
  fav: (a, b) => me(b).fav - me(a).fav || me(b).r - me(a).r || dist(D.mensas[a.m].b) - dist(D.mensas[b.m].b),
  rating: (a, b) => (score(b)?.v || 0) - (score(a)?.v || 0) || (score(b)?.n || 0) - (score(a)?.n || 0) || cost(a) - cost(b)
};
// Served for today: its dishes aren't suggested any more
const mensaOver = (m, day) => showsNow() && D.days[day] === todayIso() && !!m.hd[day] && NOW >= m.hd[day][1];
const plates = (day, meal = S.meal) => {
  const was = S.meal;
  S.meal = meal;
  const L = menu(day).filter((d) => d.pic && !d.w && cost(d) >= 4 && (S.msort !== "near" || walk(S.at, D.mensas[d.m].b) <= 15) && !mensaOver(D.mensas[d.m], day));
  S.meal = was;
  return closedLast(inTime(L, (d) => mensaLeft(D.mensas[d.m]), (d) => D.mensas[d.m].b, MSORT[S.msort] || MSORT.near), unsure, () => 0).filter((d, i, A) => A.findIndex((x) => x.n === d.n) === i).slice(0, 8);
};
// The mensas of this meal that fit the filters for places: all of them, also those that have nothing to show
const mealMensas = () => D.mensas.filter((m) => m.meal === S.meal && ofUni(m) && !mxOut(m) && (!S.mra || areaOf(m.b) === S.mra) && (!S.mbf || m.b === S.mbf));
// The food trucks (trucks.js): on, unless somebody switched them off
const trucksOn = () => store.get("showTrucks", true);
// The campus and building its place counts as in the filters
const truckArea = (p) => ({ Zentrum: p.uni === "eth" ? "ez" : "uz", "Hönggerberg": "hb", Irchel: "ir" })[p.campus], truckAt = (p) => p.building || "ZB";
const noAllergens = () => algTag({ raw: {} }); // nobody publishes the allergens of the trucks
trucks.startTrucks({
  data: () => RAW.trucks, on: trucksOn, date: () => D.days[S.md], today: todayIso, meal: () => S.meal,
  moment: () => ({ date: S.auto ? todayIso() : S.date, t: nowT() }),
  filters: () => ({
    uni: S.uni, hide: mh(), area: S.mra || (S.mbf ? areaOf(S.mbf) : ""),
    inPlace: (p) => (!S.mra || truckArea(p) === S.mra) && (!S.mbf || truckAt(p) === S.mbf),
  }),
  closure: (v) => truckShut(v), closedUni: (uni, date) => closureOf(date, { b: "", uni }), closedTag: (c) => shutTag(c),
  closing: (v, how, was) => closing("truck", RAW.trucks.visits.indexOf(v), how, was),
  holiday: (uni, date) => holidayLine("trucks", uni, date),
  heart: (...a) => heart(...a), share: shareButton, isSaved: (key) => favs.has(key), away: awayTo, allergens: noAllergens, scrolling: () => scrolling(),
});
// Mensa: "Dishes only" (cards) or "Mensas" (one box per mensa that opens to its dishes)
// Diet tag tone: fish blue, pork pink, other meat orange, everything else green
const ttone = (k) => k === "fish" ? "t-fish" : k === "pork" ? "t-pork" : ["beef", "poultry", "game"].includes(k) ? "t-meat" : "";
const dtag2 = (d) => {
  const k = d.tags[0];
  if (!k) return "";
  const [e] = MTAG[k] || [""];
  return `<span class="dt2 ${ttone(k)}"><span class="emo">${e}</span>${esc(mensa.TAG_LABEL[k])}</span>`;
};
// Ratings: the average of everyone's stars from the sync service (GET /ratings), else your own stars; "Rate" when none
const RAT = {};
// Asked for on every visit, then every 10 minutes at most while the site is open
let ratingsAt = 0;
const ratingsOld = () => Math.abs(nowMs() - ratingsAt) >= 10 * 60e3;
const loadRatings = async () => {
  const hadForm = feedbackOn();
  await askRatings(); serviceAnswered(hadForm);
};
const askRatings = async () => {
  if (!sync.SYNC_URL) return;
  ratingsAt = nowMs();
  const { answer } = await askService("/ratings");
  if (!answer?.ratings || typeof answer.ratings !== "object") { keptAnswer(); useLogin().catch((e) => console.warn(e)); return; } // the service has no ratings: your own stars
  store.set("service", answer); takeAnswer(answer);
};
// What the service said last, for when it can't be reached: the averages, and that there are stars and a form at all
const keptAnswer = () => { const kept = isPoor() && !serviceSaid ? store.get("service", null) : null; if (kept?.ratings) takeAnswer(kept); };
const takeAnswer = (answer) => {
  for (const k of Object.keys(RAT)) delete RAT[k];
  Object.assign(RAT, answer.ratings); learnFeatures(answer);
  usePlaces(answer.places).catch((e) => console.warn(e)); useLogin().catch((e) => console.warn(e));
};
const devId = () => {
  let v = store.get("dev", "");
  if (!/^[a-z0-9]{16,40}$/.test(v)) { v = [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(36).padStart(2, "0")).join(""); store.set("dev", v); }
  return v;
};
// Written down first, then sent: without internet it waits (js/offline/outbox.js)
const pushRating = (key, r) => {
  if (!sync.SYNC_URL || !key) return;
  outbox.later("dish", key, r); sendWaiting();
};
const sendWaiting = () => outbox.flush({
  device: devId,
  arrived(what, key, answer) {
    if (what !== "dish") return said?.arrived(what, key, answer);
    if (answer?.rating) RAT[key] = answer.rating; else delete RAT[key];
  },
}).catch((e) => console.warn(e));
const score = (d) => { const c = RAT[d.key], r = me(d).r; return Array.isArray(c) && c[1] > 0 ? { v: c[0], n: c[1], r } : r ? { v: r, n: 0, r } : null; };
const rate2 = (d) => {
  const s = score(d), id = RAW.menus ? d.id : "";
  return `<button type="button" class="rt${s ? "" : " none"}${s?.r ? " mine" : ""}" data-rate="${esc(id)}" aria-label="${s ? (s.n ? tx("mensa.ratedBy", { stars: s.v.toFixed(1), n: s.n }) : tx("mensa.ratedByYou", { stars: s.v.toFixed(1) })) : tx("mensa.rateName", { name: esc(d.n) })}" title="${s ? (s.n ? tx("mensa.fromRatings", { stars: s.v.toFixed(1), n: s.n }) : tx("mensa.yourRating")) : tx("mensa.rateDish")}">${s ? `<span class="stars" data-n="${s.v.toFixed(1).replace(".0", "")}">${[1, 2, 3, 4, 5].map((n) => n <= Math.round(s.v) ? ic("star") : ic("star").replace('class="i"', 'class="i o"')).join("")}</span>` : `${ic("star")}<span>${tx("mensa.rate")}</span>`}</button>`;
};
// Five stars to tap, the first r of them lit
const starBtns = (r, attrs) => `<div class="dstars" role="group" aria-label="${tx("mensa.yourRating")}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" ${attrs(n)} aria-pressed="${n <= r}" aria-label="${tx("common.stars", { n })}">${ic("star")}</button>`).join("")}</div>`;
const dpill = (d, cls) => {
  const k = d.tags[0];
  if (!k) return "";
  const [e] = MTAG[k] || [""];
  return `<span class="${cls || "dt2"} ${ttone(k)}"><span class="emo">${e}</span>${esc(mensa.TAG_LABEL[k])}</span>`;
};
const drow = (d, sel) => {
  const f = me(d).fav;
  return `<li class="drow${f ? " fav" : ""}${sel ? " sel" : ""}" data-msel="${d.id}"><span class="dp">${d.pic ? `<img src="${esc(d.pic)}" width="80" height="68" alt="" loading="lazy">` : `<span class="nopic">${ic("fork")}</span>`}${dheart(d, "mini")}</span><div class="dn"><a href="#dish-${d.id}">${esc(d.n)}</a><p>${dtag2(d)}${d.l ? `<span class="ln">${esc(d.l)}</span>` : ""}</p>${algTag(d)}</div><div class="dr">${rate2(d)}<b>${price(d) || "–"}</b></div></li>`;
};
// Walking time without the words around it: "8 min", "3.0 km"
const nearS = (b) => { const w = walk(S.at, b); return S.at === b ? tx("way.same") : w <= 30 ? tx("time.min", { n: w }) : `${(metres(S.at, b) * 1.3 / 1000).toFixed(1)} km`; };
const dtags = (d) => d.tags.map((k) => `<span class="chip tag ${ttone(k)}"><span class="emo">${(MTAG[k] || [""])[0]}</span>${esc(mensa.TAG_LABEL[k])}</span>`).join("");
const mlink = (m) => `<a class="ml" href="#map-mensa-${m.b}" data-mfirst="${m.i}">${ic("pin")}<span>${esc(m.n)}</span></a>`;
const dprice = (d) => { const pz = price(d); return `<b class="price">${pz ? `CHF ${pz}` : tx("mensa.priceCounter")}${d.w ? ` <small>${tx("mensa.per", { amount: esc(d.w) })}</small>` : ""}</b>`; };
// The photo of a dish with the diet tag and the heart; a plain tile with a fork when there is none (or it doesn't load)
const noPic = `<span class="nopic">${ic("fork")}</span>`;
const dphoto = (d) => `<div class="ph">${d.pic ? img(d.pic, "", "", false, 480, 360) : noPic}${dheart(d)}${dpill(d, "chip tag")}${dishClosing(d, "pic")}</div>`;
// Grids with room: name; mensa, walk and counter; description; rating and price
const dcard = (d) => {
  const m = D.mensas[d.m];
  return `<article class="card dc" data-id="d${d.id}" data-tour="dish">
    ${dphoto(d)}
    <div class="db">
      <h3><a href="#dish-${d.id}">${esc(d.n)}</a></h3>
      <div class="r1"><span class="loc">${mlink(m)}<i class="sep"></i><span class="wk" aria-label="${esc(near(m.b))}">${ic("walk")}${esc(nearS(m.b))}</span></span>${d.l ? `<span class="cnt" title="${esc(d.l)}"><span>${esc(d.l)}</span></span>` : ""}</div>
      <p class="ds">${d.d && d.d.length > 2 ? esc(d.d) : "&nbsp;"}</p>
      ${algTag(d)}
      <div class="fo">${rate2(d)}${dprice(d)}</div>
    </div></article>`;
};
// The map panel (.b2): small cards, two side by side
const dmini = (d) => {
  const m = D.mensas[d.m];
  return `<article class="card dc b2" data-id="d${d.id}" data-tour="dish">
    ${dphoto(d)}
    <div class="db">
      <h3><a href="#dish-${d.id}">${esc(d.n)}</a></h3>
      <p class="lo">${mlink(m)}<span>· ${esc(nearS(m.b))}</span></p>
      ${algTag(d)}
      <div class="fo">${rate2(d)}${dprice(d)}</div>
    </div></article>`;
};
const mprev = (d) => {
  if (!d) return "";
  const m = D.mensas[d.m], h = m.hd[S.md], op = eatOpen(m, S.t, S.md);
  return `${dcard(d)}<div class="mpinfo"><span class="sic gr">${ic("clock")}</span><span class="st"><b>${esc(m.n)}</b><small class="${op ? "g" : ""}">${h ? (op ? tx("mensa.openUntil", { time: hm(h[1]) }) : tx("time.span", { from: hm(h[0]), to: hm(h[1]) })) : tx("hours.closedThatDay")} · ${esc(near(m.b))}</small></span><a class="btn ghost" href="#map-mensa-${m.b}" data-mfirst="${m.i}">${ic("map")}${tx("common.onMap")}</a></div>`;
};
const mview = () => S.mview || "mensas";
const mensaTabs = () => `<div class="vsw" role="group" aria-label="${tx("mensa.view")}">${[["dishes", tx("mensa.dishes")], ["mensas", tx("mensa.mensas")]].map(([v, t]) => `<button type="button" data-act="mview" data-v="${v}" aria-pressed="${mview() === v}">${t}</button>`).join("")}</div>`;
// One mensa of the Mensas view: building picture, name, walk, number of dishes, hours; then its dishes
const mensaBlock = ([m, i, L]) => {
  const h = m.hd[S.md], dot = `<span class="mu">·</span>`;
  return `<div class="mh">${bpic(m.b)}<div class="sp"><h3>${esc(m.n)}</h3><small>${ic("walk")}${esc(nearS(m.b))}${dot}<span class="cg">${tx("mensa.count", { n: L.length })}</span>${h ? `${dot}${closing("mensa", m.i, "", `${hm(h[0])}–${hm(h[1])}`)}` : ""}</small>${h ? holidayLine("mensa", m.u, D.days[S.md]) : ""}</div><a class="btn sm" href="#map-mensa-${m.b}" data-mfirst="${m.i}" aria-label="${tx("common.onMapName", { name: esc(m.n) })}">${ic("map")}<span>${tx("common.onMap")}</span></a></div>
    <div class="grid dgrid">${L.map(dcard).join("")}</div>`;
};
// Sort "Rating" in the Mensas view: the mensa with the best rated dish first, its best rated dishes first
const topRated = (L) => Math.max(0, ...L.map((d) => score(d)?.v || 0));
const noDishes = () => D.munknown[S.md] && !mensasNone() ? `<div class="none-yet"><h2>${tx("offline.unknown")}</h2><p>${tx("offline.notCovered")}</p><div class="nyb">${resetBtn()}</div></div>` : `<div class="none-yet"><h2>${mensasNone() || tx("mensa.nothing", { when: dayWord(S.md) })}</h2><p>${D.dishes.some((d) => d.i === S.md) ? tx("mensa.nothingHint") : mensasNone() ? tx("mensa.closedHint") : tx("mensa.notPublished")}</p>
  <div class="nyb"><button class="btn main" type="button" data-act="clearmensa" data-k="clear">${tx("filter.clear")}</button>${resetBtn()}</div></div>`;
// Under the dishes: the mensas without any, closed ones last. Before the menus of a week are out, only those that are closed
const mensasRest = () => {
  const L = mealMensas().filter((m) => !hasMenu(m, S.md)).map((m) => [m, mensaShut(m)]).filter(([m, c]) => !c.none || m.out[S.md]);
  if (!L.length) return "";
  const li = ([m, c]) => `<li class="drow${c.none ? "" : " off"}"><span class="dp">${bpic(m.b)}</span><div class="dn"><a href="#map-mensa-${m.b}" data-mfirst="${m.i}">${esc(m.n)}</a>
      <p>${esc(near(m.b))}${m.hd[S.md] ? `, ${closing("mensa", m.i, "", tx("time.span", { from: hm(m.hd[S.md][0]), to: hm(m.hd[S.md][1]) }))}` : ""}</p>${shutTag(c)}${c.none ? holidayLine("mensa", m.u, D.days[S.md]) : ""}</div></li>`;
  L.sort(([a, c], [b, d]) => !!d.none - !!c.none || dist(a.b) - dist(b.b));
  return `<div class="head sec0"><h2>${tx("mensa.without", { when: dayWord(S.md) })}</h2></div><section class="mbox on"><ul class="drows">${L.map(li).join("")}</ul></section>`;
};
R.mensa = () => {
  if (!RAW.menus) return `<div class="none-yet"><h2>${tx("mensa.failed")}</h2><p>${tx("common.checkConnection")}</p></div>`;
  const list = menu(S.md),
    M = closedLast(D.mensas.map((m, i) => [
      m, i,
      closedLast(list.filter((d) => d.m === i), unsure, (a, b) => (S.msort === "rating" ? MSORT.rating(a, b) : 0) || me(b).fav - me(a).fav || !!b.pic - !!a.pic)
    ]).filter((x) => x[2].length), (x) => x[2].every(unsure), (a, b) => (S.msort === "rating" ? topRated(b[2]) - topRated(a[2]) : 0) || (S.msort === "fav"
      ? b[2].some((d) => me(d).fav) - a[2].some((d) => me(d).fav)
      : 0) || (S.msort === "cheap" ? Math.min(...a[2].map(cost)) - Math.min(...b[2].map(cost)) : 0) || dist(a[0].b) - dist(b[0].b)),
    show = S.mmore ? M : M.slice(0, 8);
  S.mopen ??= new Set(M[0] ? [M[0][1]] : []);
  const body = mview() === "dishes" ? `<div class="grid dgrid">${closedLast(list.filter((d) => !d.w || d.pic), unsure, MSORT[S.msort] || MSORT.near).map(dcard).join("")}</div>`
    : `<div class="mv">${show.map(mensaBlock).join("")}${M.length > show.length ? `<p class="more"><button class="btn ghost" type="button" data-act="mmore" data-k="mmore">${tx("mensa.more", { n: M.length - show.length })}</button></p>` : ""}</div>`;
  return `${M.length ? body : trucks.anyThere() ? "" : noDishes()}
    ${trucks.sectionHtml(mview() === "dishes" ? "cards" : "rows", dayWord(S.md))}
    ${mensasRest()}`;
};
V.mensa = () => `<div class="wrap view">${ctlHead("mensa", WEEKEND() && S.auto ? wknote(tx("mensa.weekend")) : "", RAW.menus ? mensaTabs() : "")}${only()}<div id="res">${R.mensa()}</div></div>`;

/* ---- Trends: from the counts of the past weeks ---- */
// How full it gets at most from t on for d minutes, on the day shown. A gap in the counts is only a gap where there is a usual level
const stay = (s, t, d) => {
  const T = []; for (let m = t; m < Math.min(1320, t + d); m += 30) T.push(m);
  return stayLevel(T.map((m) => full(s, m)), T.map((m) => !!fcOn(s, viewDate())?.n?.[S.tday] && openAt(s, m, viewDate())));
};
const ranked = () => D.spaces.filter((s) => ofUni(s) && (s.fc || s.pct != null) && !closedAt(s)).map((s) => [s, stay(s, S.t, S.td)]).filter((x) => x[1] != null).sort((a, b) => a[1] - b[1] || dist(a[0].b) - dist(b[0].b));
// Heat cells: one deep-green ramp, q1 quiet … q5 full
const heatCell = (p) => p == null ? "q0" : `q${Math.min(5, 1 + Math.floor(p / 20))}`;
const pctOr = (v) => v == null ? "–" : Math.round(v);
const range30 = (a, b) => Array.from({ length: Math.floor((b - a) / 30) + 1 }, (_, i) => a + i * 30);

// The days shown on the Trends page: Mon–Sun of the chosen week (classrooms: Mon–Fri, there are no bookings at weekends)
const trendDays = () => (S.tr === "rooms" ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6]).map((wd) => {
  const d = new Date(`${D.days[0]}T12:00`); d.setDate(d.getDate() + wd);
  return { wd, iso: iso(d), day: d.getDate(), date: dateText(d, { day: "numeric", month: "short" }), rel: Math.sign(ddays(iso(d), iso(NOWD))) };
});
// The day the big graph is for: classrooms have no weekend
const trendWd = () => S.tr === "rooms" ? S.day : S.tday, trendDate = () => S.tr === "rooms" ? D.days[S.day] : S.date;
const inTrends = (b) => S.tb ? b === S.tb : !S.tra || areaOf(b) === S.tra;
// How many percent of these classrooms are taken at minute t: not free for the next hour (or until closing)
const booked = (L, t, wd) => L.length ? L.filter((r) => freeTo(r, t, wd) - t < Math.min(60, CLOSE - t)).length / L.length * 100 : null;
// Without the places or classrooms closed on that date: nobody in them would look like a quiet day
const openOn = (L, date) => L.filter((x) => !(S.tr === "rooms" ? roomsShut(x.b, date, false) : placeClosure(x, date)));
// d: a day of trendDays()
const trendAt = (L, t, d) => S.tr === "rooms" ? booked(L, t, d.wd) : avgOf(L, (s) => levelOn(s, t, d.wd, d.iso));
const trendMean = (L, a, b, d) => { const O = openOn(L, d.iso); return avgOf(range30(a, b), (t) => trendAt(O, t, d)); };
// The phone leaves out the weekend, unless it was switched on in the menu at the top right
const weekendOn = () => store.get("trendWeekend", false);
const shownDays = () => trendDays().filter((d) => d.wd < 5 || !smallMap() || weekendOn());
// What solid (past) and hatched (ahead) stand for
const pastWord = (W) => {
  const rooms = S.tr === "rooms", real = W.every((d) => d.rel >= 0 || (rooms ? !D.rpred?.[d.wd] : counted(d.iso)));
  return tx(!real ? "trends.usually" : rooms ? "trends.booked" : "trends.measured");
};
const aheadWord = (W) => S.tr === "rooms" && W.every((d) => d.rel <= 0 || !D.rpred?.[d.wd]) ? tx("trends.bookedAhead") : tx("trends.forecast");

// Go now: the best pick and two more (.go3 .gc)
const BUSY = 50;
const quietTill = (s) => {
  const T = range30(S.t, 1290).map((t) => [t, full(s, t)]).filter(([, v]) => v != null);
  if (!T.length) return "";
  if (T[0][1] >= BUSY) return level(T[0][1])[1].toLowerCase();
  const end = T.find(([, v]) => v >= BUSY);
  return end ? tx("trends.quietUntil", { time: hm(end[0]) }) : tx("trends.quietAllDay");
};
const miniBars = (s) => [0, 60, 120, 180].map((d) => full(s, S.t + d)).filter((v) => v != null)
  .map((v) => `<i class="${heatCell(v)}" style="height:${Math.round(8 + v * .16)}px"></i>`).join("");
const goCard = ([s, p], i) => {
  const till = quietTill(s), way = near(s.b);
  return `<article class="gc${i ? "" : " best-p"}" data-id="k${s.i}">
    <div class="tp">${i ? `<span>0${i + 1}</span>` : `<span class="bp">${tx("trends.bestPick")}</span>`}<span class="way">${ic("walk")}${way}</span></div>
    <div class="ttl"><h3><a href="#place-${s.i}">${esc(s.name)}</a></h3><small>${esc(s.sub || s.b)}<span class="onlyp"> · ${way}${till ? ` · ${till}` : ""}</span></small>${closing("place", s.i)}</div>
    <div class="bt"><div class="pct" title="${tx("trends.atMost")}">${p}<small>%</small>${s.est && isNow(S.t) ? `<em>${tx("full.usually")}</em>` : ""}</div><div><span class="mini" aria-hidden="true">${miniBars(s)}</span>${till}</div></div></article>`;
};
// Nothing to suggest: every place is closed then, or none was counted for so long
const goNone = () => {
  const c = allClosed(tspaces().map((s) => closedAt(s)));
  const [title, text] = c ? [closedText(c), tx("trends.allClosed")]
    : [tx("trends.nothing"), tx("trends.nothingHint")];
  return `<div class="none-yet"><h2>${esc(title)}</h2><p>${text}</p></div>`;
};
const goNow = () => {
  const all = ranked().filter(([s]) => inTrends(s.b) && (!S.tlive || isLive(s)));
  const close = all.filter(([s]) => walk(S.at, s.b) <= 15), L = inTime(close.length ? close : all, ([s]) => placeLeft(s), ([s]) => s.b, () => 0).slice(0, 3);
  const title = isNow(S.t) && !L.some(([s]) => s.est) ? tx("trends.goNow") : tx("trends.bestPicks", { when: dayWord(S.tday), time: hm(S.t) });
  return `<div class="head sec0"><h2>${title}</h2><small>${tx("trends.fromHere", { b: esc(S.at) })}</small></div>
    ${L.length ? `<div class="go3">${L.map(goCard).join("")}</div>${goBasis(L.map(([s]) => s))}` : goNone()}`;
};
// Under the picks: what their forecast is made of, if other days had to help out. Not for a time that was counted
const goBasis = (L) => {
  const date = viewDate(), was = counted(date) || (date === todayIso() && S.t + S.td <= NOW), m = was ? null : madeOf(L.map((s) => fcOn(s, date)), S.tday);
  return m?.marks ? `<p class="gobasis">${tx("trends.basis", { n: m.days, marks: m.marks })}</p>` : "";
};

// Legend: the heat scale, and what is counted or predicted
const legend = (cls, W) => `<div class="lgd ${cls}"><span>${tx("trends.scaleQuiet")} <span class="scale">${[1, 2, 3, 4, 5].map((i) => `<i class="q${i}"></i>`).join("")}</span> ${tx("trends.scaleFull")}</span>
  <span><i class="swa"></i>${pastWord(W)}</span><span><i class="swa fc"></i>${aheadWord(W)}</span></div>`;

// This week: a row for each place (classrooms: each building) near you, am / pm / eve for each day (.hm; phone: .hmp)
const SLOTS = [[tx("trends.am"), 480, 690, 600], [tx("trends.pm"), 720, 990, 840], [tx("trends.eve"), 1020, 1260, 1140]], ALLDAY = tx("trends.allDay");
const heatRows = () => {
  const shut = (x) => !openOn([x], trendDate()).length;
  if (S.tr === "places") return closedLast(tspaces(), shut, (a, b) => dist(a.b) - dist(b.b)).slice(0, 6).map((s) => ({ name: s.name, sub: s.sub || s.b, L: [s] }));
  const by = {}; for (const r of trooms()) (by[r.b] ??= []).push(r);
  return closedLast(Object.keys(by).filter((b) => by[b].length > 2), (b) => shut({ b }), (a, b) => dist(a) - dist(b)).slice(0, 6).map((b) => ({
    name: btitle(b), sub: tx("rooms.nRooms", { n: by[b].length }), L: by[b]
  }));
};
const chosen = (d) => d.iso === trendDate();
const cell = (r, d, [slot, a, b, at]) => {
  // past days and today in full color, the days ahead hatched
  const v = trendMean(r.L, a, b, d);
  const on = chosen(d) && (slot === ALLDAY || (S.t >= a && S.t <= b));
  const cls = [heatCell(v), d.rel > 0 && v != null ? "fc" : "", d.rel ? "" : "td"].filter(Boolean).join(" "), none = openOn(r.L, d.iso).length ? tx("trends.noData") : tx("rooms.closed");
  const say = `${r.name}, ${DAYNAMES[d.wd]} ${slot}: ${v == null ? none : `${pctOr(v)}%`}`;
  return `<button type="button" class="hc ${cls}" data-wk="${d.iso}|${at}" aria-pressed="${on}" title="${esc(say)}" aria-label="${esc(say)}"><span>${pctOr(v)}</span></button>`;
};
const weekGrid = () => {
  const rows = heatRows(), week = trendDays(), phoneDays = shownDays(); if (!rows.length) return "";
  const groups = (days, names) => [-1, 0, 1].map((rel, i) => {
    const n = days.filter((d) => d.rel === rel).length;
    return n ? `<div class="${["", "t", "f"][i]}" style="grid-column:span ${n}"><span>${names[i].toUpperCase()}</span><i></i></div>` : "";
  }).join("");
  const day = [ALLDAY, 480, 1260, 720], title = week.some((d) => !d.rel) ? tx("day.thisWeek") : tx("day.week", { n: weekNo(D.days[0]) });
  return `<div class="head sec0"><h2>${title}</h2>${legend("onlyd", week)}</div>
    <div class="hm onlyd" style="--d:${week.length}"><div class="r gh"><span></span>${groups(week, [pastWord(week), tx("day.today"), aheadWord(week)])}</div>
      <div class="r dhs"><div class="nm"><small>${SLOTS.map(([name]) => name).join(" · ")}</small></div>${week.map((d) => `<div class="dh${d.rel ? "" : " t"}${chosen(d) ? " on" : ""}">${DAYS3[d.wd]}<small>${d.day}</small></div>`).join("")}</div>
      ${rows.map((r) => `<div class="r"><div class="nm"><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div>${week.map((d) => `<div class="d">${SLOTS.map((x) => cell(r, d, x)).join("")}</div>`).join("")}</div>`).join("")}</div>
    <div class="hmp onlyp" style="--d:${phoneDays.length}"><div class="hmp-r gh">${groups(phoneDays, [tx("trends.past"), tx("trends.nowDay"), tx("trends.forecast")])}</div><div class="hmp-r hmp-h">${phoneDays.map((d) => `<span${chosen(d) ? ` class="on"` : ""}>${weekdayName(d.wd, "narrow")}</span>`).join("")}</div>
      ${rows.map((r) => `<div class="hmr"><b>${esc(r.name)}</b><div class="hmp-r">${phoneDays.map((d) => cell(r, d, day)).join("")}</div></div>`).join("")}</div>
    ${legend("onlyp", phoneDays)}`;
};

// How sure the usual level is (scripts/certainty.py): a percentage (.cert, a bar for every 20%), and the past days it is made of
const certainty = (L, wd, date) => avgOf(L, (s) => fcOn(s, date)?.certainty?.[wd] ?? null);
const certPill = (c) => {
  const bars = [5, 6.5, 8, 9.5, 11].map((h, i) => `<i${c != null && c > i * 20 ? "" : ` class="o"`} style="height:${h}px"></i>`).join("");
  return `<span class="cert"${c == null ? ` title="${tx("trends.tooFew")}"` : ""}><span aria-hidden="true">${bars}</span>${tx("trends.certainty", { value: c == null ? "–" : `${Math.round(c)}%` })}</span>`;
};
const cert = (L, { wd, iso: date }) => {
  if (S.tr === "rooms") return `<span class="cert">${tx("trends.fromBookings")}</span>`;
  if (counted(date)) return `<span class="cert">${tx("full.measured")}</span>`;
  const m = madeOf(L.map((s) => fcOn(s, date)), wd); if (!m) return "";
  return `<span class="certs">${certPill(certainty(L, wd, date))}<small>${tx("trends.fromDays", { n: m.days, marks: m.marks, a: '<span class="from">', z: "</span>" })}</small></span>`;
};

// Calmest day: the day with the lowest level from 8 to 20, its hours, and all days next to each other
const calmestDay = () => {
  const L = S.tr === "rooms" ? trooms() : tspaces(), W = shownDays().map((d) => ({ ...d, v: trendMean(L, 480, 1200, d) })), known = W.filter((d) => d.v != null);
  if (known.length < 2) return "";
  const c = known.reduce((a, b) => b.v < a.v ? b : a), O = openOn(L, c.iso),
    H = range30(480, 1260).filter((t) => t % 60 === 0).map((t) => [t, trendAt(O, t, c), c.rel > 0 || (!c.rel && t > NOW)]);
  // the phone's bars are small, so there the busiest hour reaches at least 72% of the height
  const zoom = Math.max(1, 72 / Math.max(1, ...H.map(([, v]) => v ?? 0)));
  return `<div class="head sec0"><h2>${tx("trends.calmest")}</h2></div>
    <div class="calm"><div class="l"><div class="dn">${DAYNAMES[c.wd]}</div><div class="dd">${c.date}</div><div class="p">${pctOr(c.v)}<small>%</small></div><div>${cert(O, c)}</div></div>
      <div class="hrs" style="--k:${zoom.toFixed(2)}" role="img" aria-label="${tx("trends.byHour", { day: DAYNAMES[c.wd] })}">${H.map(([t, v, ahead]) => `<div${ahead ? ` class="fc"` : ""} title="${hm(t)}: ${pctOr(v)}%"><span>${v == null ? "" : `<i style="--v:${pctOr(v)}%"></i>`}</span><small>${hm(t).slice(0, 2)}</small></div>`).join("")}</div></div>
    <div class="days">${W.map((d) => `<button type="button" class="${d === c ? "on" : ""}" data-wk="${d.iso}|${S.t}" aria-pressed="${chosen(d)}"><span>${DAYS3[d.wd]}</span><span class="t ${heatCell(d.v)}${d.rel > 0 ? " fc" : ""}"><i style="height:${pctOr(d.v ?? 0)}%"></i></span><b>${pctOr(d.v)}${d.v == null ? "" : "%"}</b></button>`).join("")}</div>`;
};
R.trends = () => {
  if (S.tr === "places") return goNow() + weekGrid() + calmestDay();
  const date = D.days[S.day], mine = D.rooms.filter(ofUni), hi = openOn(mine, date).length, off = mine.length - hi;
  const T = []; for (let h = 8; h <= 21; h++) T.push(h * 60); const N = T.map((t) => openOn(freeRooms(S.day, t, 60), date).length);
  const L = mine.map((r) => [r, D.days.reduce((a, day, d) => a + (roomsShut(r.b, day, false) ? [] : pieces(r, d)).filter((p) => p[2]).reduce((x, [f, t]) => x + Math.max(0, Math.min(t, 1080) - Math.max(f, 480)), 0), 0) / 30]).filter(([r, p]) => r.s >= 20 && p > 0).sort((a, b) => b[1] - a[1] || dist(a[0].b) - dist(b[0].b)).slice(0, 8);
  return `<div class="head"><h2>${tx("trends.freeOn", { day: DAYNAMES[S.day] })}</h2><p>${off && !hi ? tx("trends.allRoomsClosed") : tx(off ? "trends.outOfOpen" : "trends.outOf", { n: hi })}</p></div><div class="panel"><div class="cols">${T.map((t, i) => `<button class="col" type="button" data-hour="${t}" aria-label="${tx("trends.hourFree", { time: hm(t), n: N[i] })}" style="--p:${(N[i] / (hi || 1)).toFixed(3)}">${N[i]}<span class="v"><i></i></span><small>${t / 60}</small></button>`).join("")}</div></div>
    <div class="head sec0"><h2>${tx("trends.alwaysFree")}</h2><p>${tx("trends.shareFree")}</p></div><ol class="rank">${L.map(([r, p], i) => `<li><span class="no">${i + 1}</span><span class="ic">${ic("board")}</span><div><a href="#room-${r.i}">${esc(rname(r))}</a><small>${tx("common.seats", { n: r.s })}, ${nearLow(r.b)}</small></div>${meter(p, 1)}<em class="g">${tx("trends.percentFree", { n: Math.round(p) })}</em></li>`).join("")}</ol>${weekGrid()}${calmestDay()}`;
};

// Arrive by: the last half hour before a library is usually full, for the saved places, otherwise the main libraries
const MAIN_LIBS = ["HG", "GLC", "ZB"], FULL_AT = 90; // FULL in scripts/forecast.py
const arriveLibs = () => {
  const shut = (s) => placeClosure(s, viewDate()), L = D.spaces.filter((s) => ofUni(s) && s.fc), mine = L.filter((s) => favs.has(s.key));
  const main = () => MAIN_LIBS.map((b) => closedLast(L.filter((s) => s.b === b), shut, (x, y) => y.s - x.s)[0]).filter(Boolean);
  return mine.length ? closedLast(mine, shut, (a, b) => dist(a.b) - dist(b.b)) : closedLast(main(), shut, () => 0);
};
// The minute it usually gets full: when the usual level reaches 90%, or the usual time of the first full count
const fullFrom = (s, wd, date) => {
  const level = range30(OPEN, CLOSE - 30).find((t) => usual(s, t, wd, date) >= FULL_AT), t = Math.min(level ?? CLOSE, mins(fcOn(s, date)?.full?.[wd]?.by) ?? CLOSE);
  return t < CLOSE ? t : null;
};
// [the time or a short word, why]
const arriveBy = (s) => {
  const date = viewDate(), c = placeClosure(s, date); if (c) return [tx("closed.word"), untilText(c)];
  const wd = S.tday, isT = wd === WD && isToday(), hours = s.n ? [0, 1440] : hoursOf(s, date), from = fullFrom(s, wd, date), until = mins(fcOn(s, date)?.full?.[wd]?.until);
  if (hours === null || (isT && (s.closed || (hours && NOW >= hours[1])))) return [tx("closed.word"), ""];
  if (isT && isLive(s) && s.pct >= FULL_AT) return [tx("arrive.fullNow"), until > NOW ? tx("arrive.roomFrom", { time: hm(until) }) : ""];
  if (from == null) return [tx("arrive.anyTime"), tx("arrive.neverFull")];
  const by = Math.max(Math.ceil(from / 30) * 30 - 30, hours?.[0] ?? OPEN), why = tx("arrive.fullFrom", { time: hm(from) });
  if (!isT || NOW <= by) return [hm(by), why];
  if (until && until <= NOW) return [tx("arrive.anyTime"), tx("arrive.roomSince", { time: hm(until) })];
  if (isLive(s)) return [tx("time.now"), `${tx("full.percent", { n: s.pct })}, ${why}`];
  return [until ? tx("arrive.after", { time: hm(until) }) : "–", why];
};
const arriveRow = (s, i) => {
  const [when, why] = arriveBy(s);
  return `<li><span class="no">${i + 1}</span>${s.pic ? img(s.pic, modelOf(s.b)) : `<span class="ic">${ic("book")}</span>`}<div><a href="#place-${s.i}">${esc(s.name)}</a><small>${near(s.b)}${why ? ` · ${why}` : ""}</small>${closing("place", s.i)}</div><b>${when}</b></li>`;
};

/* ---- Predictions: what the counts of the past weeks say about today ---- */
const predictBody = () => {
  const L = D.spaces.filter((s) => ofUni(s) && s.fc), soon = (s, h) => usual(s, Math.min(1290, NOW + h * 60), WD);
  const room = WEEKEND()
    ? []
    : D.spaces.filter((s) => ofUni(s) && isLive(s) && s.pct < 60 && !closedAt(s, T0(), todayIso()) && !closedAt(s)).map((s) => [s, Math.max(s.pct, soon(s, 1) ?? 0, soon(s, 2) ?? 0)]).filter((x) => x[1] < 75);
  const go = inTime(room, ([s]) => placeLeft(s), ([s]) => s.b, (a, b) => dist(a[0].b) - dist(b[0].b) || a[1] - b[1]).slice(0, 4);
  const fills = L.map((s) => [s, fcOn(s, todayIso())?.full?.[WD]]).filter(([s, f]) => f?.by && mins(f.by) > NOW && !placeClosure(s, todayIso())).sort((a, b) => mins(a[1].by) - mins(b[1].by)).slice(0, 8);
  const libs = arriveLibs(), mine = libs.some((s) => favs.has(s.key));
  const sec = (h, p, body) => `<div class="head sec0"><h2>${h}</h2><p>${p}</p></div>${body}`;
  return `<div class="tbody"><p class="only">${tx("predict.note")}</p>
    ${go.length ? sec(tx("trends.goNow"), tx("predict.goText"), `<div class="grid">${go.map(([s, p]) => card(s, 1).replace("</article>", `<p class="why">${ic("spark")}${tx("predict.why", { n: s.pct, most: p, time: hm(Math.min(1320, NOW + Math.min(120, placeLeft(s) ?? 120))) })}</p></article>`)).join("")}</div>`) : sec(tx("trends.goNow"), "", `<p class="none-yet-s">${WEEKEND() ? tx("predict.weekend") : tx("predict.none")}</p>`)}
    ${fills.length ? sec(tx("predict.fills"), tx("predict.fillsText", { day: DAYNAMES[WD] }), `<ul class="fills">${fills.map(([s, f]) => `<li><a href="#place-${s.i}">${esc(s.name)}</a><span>${tx(f.until ? "predict.fullUntil" : "predict.fullBy", { by: esc(f.by), until: esc(f.until) })}</span></li>`).join("")}</ul>`) : ""}
    ${sec(tx("arrive.title"), tx(mine ? "arrive.saved" : "arrive.libraries", { when: dayWord(S.tday) }), libs.length ? `<ol class="rank arrive">${libs.map(arriveRow).join("")}</ol>` : `<p class="none-yet-s">${tx("arrive.notEnough")}</p>`)}</div>`;
};


// the weekend is left out by width, so follow a turned phone or a resized window
matchMedia("(max-width: 760px)").addEventListener("change", () => { if (S.tab === "trends") fill(); });

/* ---- Trends and Prediction: one page, a switch, one graph ---- */
const tspaces = () => D.spaces.filter((s) => ofUni(s) && s.fc && (!S.tlive || isLive(s)) && inTrends(s.b));
const trooms = () => D.rooms.filter((r) => ofUni(r) && inTrends(r.b));
const avgOf = (L, fn) => { const v = L.map(fn).filter((x) => x != null); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
// The minute the graphs stop at: now, or the time set in the Today control
const cutTime = () => isNow(S.t) ? Math.min(CLOSE, Math.max(OPEN, NOW)) : S.t;

// What comes after minute t, in words: the next peak or low of the day
const trendNext = (pts, t) => {
  const P = pts.filter(([m, v]) => v != null && m >= t), i = P.findIndex(([, v]) => Math.abs(v - P[0][1]) >= 5);
  if (P.length < 2) return "";
  if (i < 0) return `→ ${tx("trends.same")}`;
  const up = P[i][1] > P[0][1]; let top = P[i];
  for (const p of P.slice(i)) { if (up ? p[1] > top[1] : p[1] < top[1]) top = p; else if (Math.abs(p[1] - top[1]) >= 5) break; }
  return `${up ? "↗" : "↘"} ${tx(up ? "trends.busier" : "trends.quieter", { time: hm(top[0]) })}`;
};
// ISO week number: the week of the year its Thursday is in
const weekNo = (d) => {
  const x = new Date(`${d}T12:00`);
  x.setDate(x.getDate() + 3 - wdOf(d));
  return Math.ceil((Math.round((x - new Date(x.getFullYear(), 0, 1, 12)) / 864e5) + 1) / 7);
};

// The week with its arrows: they keep the weekday and the time
const weekStep = (n, label) => `<button type="button" class="cb${n > 0 ? " flip" : ""}" data-act="trendweek" data-v="${n}" data-k="wk${n}" aria-label="${label}">${ic("left")}</button>`;
// A week of the Lernphase or the exam session says so
const PHASES = { lernphase: tx("trends.lernphase"), exam: tx("study.exam") };
const weekPick = (W) => {
  const w = weekNo(D.days[0]), dates = `${W[0].date} – ${W.at(-1).date}`, phase = W.map((d) => PHASES[phaseOn(RAW.fc, d.iso)]).find(Boolean);
  return `<div class="wk2">${weekStep(-7, tx("trends.weekBefore"))}<div class="wt"><small class="onlyd">${tx("day.week", { n: w }).toUpperCase()}${phase ? ` · ${phase.toUpperCase()}` : ""}</small><b><span class="onlyp">${tx("day.weekShort", { n: w })} · </span>${dates}</b>${phase ? `<small class="onlyp">${phase}</small>` : ""}</div>${weekStep(7, tx("trends.weekAfter"))}</div>`;
};
// Page title: name, campus and building, Study places / Classrooms, the week, filters
const trendTop = (pred) => {
  const W = trendDays();
  return `<div class="trh">${titleRow("trends", pred ? "spark" : "trend", pred ? tx("page.predict") : tx("page.trends"))}
    <div class="tr2"><div class="seg2" role="group" aria-label="${tx("trends.for")}">${[["places", tx("page.study")], ["rooms", tx("page.rooms")]].map(([v, t]) => `<button type="button" data-sub="tr:${v}" data-k="tr:${v}" aria-pressed="${S.tr === v}">${t}</button>`).join("")}</div>
      ${weekPick(W)}
      ${filterBtn("trends")}</div></div>`;
};

// 01: the big number at the chosen time, next to the graph of the day
const trendDay = (pred) => {
  const rooms = S.tr === "rooms", wd = trendWd(), date = trendDate(), all = rooms ? trooms() : tspaces(), L = openOn(all, date),
    off = all.length - L.length, today = date === todayIso(), shownTime = cutTime(), times = range30(OPEN, CLOSE);
  const at = rooms ? (t) => booked(L, t, wd) : (t) => avgOf(L, (s) => full(s, t, wd));
  const day = [...new Set([...times, shownTime, ...(today && NOW > OPEN && NOW < CLOSE ? [NOW] : [])])].sort((a, b) => a - b).map((t) => [t, at(t)]);
  const v = day.find(([t]) => t === shownTime)?.[1], daytime = day.filter(([t, x]) => x != null && t >= 480 && t <= 1260);
  const busiest = daytime.reduce((a, b) => !a || b[1] > a[1] ? b : a, null), quietest = daytime.reduce((a, b) => !a || b[1] < a[1] ? b : a, null);
  const stat = (h, x) => `<div><small>${h}</small><b>${x ? `${Math.round(x[1])}% <span>${hm(x[0])}</span>` : "–"}</b></div>`;
  const word = rooms ? tx("trends.percentBooked", { n: pctOr(v) }) : { g: tx("trends.quiet"), a: tx("trends.moderate"), r: tx("trends.busy") }[tone3(v)], where = S.tb || (S.tra ? AREA[S.tra] : tx("pick.allCampuses"));
  // bookings are known ahead (o.next says so), unless they were taken over from another week
  const known = rooms && !D.rpred?.[wd], past = isPast(date), was = !rooms && counted(date);
  const solid = rooms ? (known ? tx("rooms.keyBooked") : tx("full.usuallyTitle")) : today ? tx("trends.todayMeasured") : was ? tx("full.measured") : tx("full.usuallyTitle");
  return `<div class="head"><h2 tabindex="-1">${today ? tx("day.todayTitle") : `${DAYNAMES[wd]} ${+date.slice(8)}`}</h2><div class="tswitch" role="tablist"><a href="#trends" role="tab" aria-selected="${!pred}">${tx("page.trends")}</a><a href="#predict" role="tab" aria-selected="${pred}">${tx("page.predict")}</a></div></div>
  <div class="nowbox"><div class="l"><div class="kl">${today && isNow(S.t) && (rooms || L.some(isLive)) ? tx("time.now").toUpperCase() : today ? tx("day.todayTitle").toUpperCase() : DAYNAMES[wd].toUpperCase()} · ${hm(shownTime)}</div>
      <div class="huge">${pctOr(v)}${v == null ? "" : "<small>%</small>"}</div>
      ${v == null ? "" : `<div class="lv"><span class="lvl ${heatCell(v)}">${word}</span><b>${trendNext(day, shownTime)}</b></div>`}
      <div class="who">${esc(where)} · ${tx(rooms ? "rooms.nRooms" : "trends.nPlaces", { n: L.length })}${off ? `, ${tx("trends.nClosed", { n: off })}` : ""}</div>
      <div class="ce">${cert(L, { wd, iso: date })}</div>
      <div class="pq onlyd">${stat(tx("trends.peak"), busiest)}${stat(tx("trends.quietest"), quietest)}</div></div>
    ${lchart(day, { meas: today ? NOW : past ? CLOSE : null, cut: shownTime, usual: (today && !rooms) || was ? times.map((t) => [t, avgOf(L, (s) => usual(s, t, wd, date))]) : null, word: solid, next: known ? tx("trends.bookedNext") : tx("full.forecast"), none: off && !L.length ? tx("trends.closedThat") : "", label: tx("trends.chart") })}</div>`;
};
V.trends = () => {
  const pred = S.tab === "predict";
  return `<div class="wrap view trendsv">${trendTop(pred)}${trendDay(pred)}${pred ? predictBody() : `<div class="tbody">${only()}<div id="res">${R.trends()}</div></div>`}</div>`;
};
V.predict = V.trends;

/* ---- Lab: ideas to compare with the current design, on the same real data ---- */
const LB = { day: null, area: "", t: null, list: false };
const labRes = () => {
  const day = LB.day ?? TD(), t = LB.t ?? (day === WD ? Math.max(OPEN, NS * 30) : 600),
    n = freeRooms(day, t, 60).filter((r) => !LB.area || areaOf(r.b) === LB.area).length,
    P = D.spaces.filter((s) => ofUni(s) && (!LB.area || areaOf(s.b) === LB.area));
  return `<p class="labout">${ic("spark")}<b>${n}</b> classrooms free for an hour ${dayWord(day)} at ${hm(t)}${LB.area ? ` at ${AREA[LB.area]}` : ""}, <b>${P.length}</b> study places there.</p>`;
};
V.lab = () => {
  const day = LB.day ?? TD(), d = days(), cnt = (k) => D.spaces.filter((s) => ofUni(s) && (!k || areaOf(s.b) === k)).length, A = [["", "All"], ...AREAS];
  const L = D.spaces.filter((s) => ofUni(s) && isLive(s)).sort((a, b) => dist(a.b) - dist(b.b)).slice(0, 6),
    rm = roomsNow().sort((a, b) => dist(a.b) - dist(b.b))[0], eat = plates(TD())[0];
  return `<div class="wrap view lab"><p class="only">A place to try new ideas next to the current design. Everything here uses the real data. Tell me which ones to keep.</p>
    <div class="labgrid">
    <section class="panel"><h3>1. Day picker that folds away</h3><p class="fnote">Instead of five buttons in a row: one button with the day, tap to open.</p><details class="fold"><summary>${ic("clock")}<b>${d[day][1]}${day === WD ? " · today" : ""}</b>${ic("down")}</summary><div class="foldin">${d.map(([i, t]) => `<button type="button" data-lab="day:${i}" aria-pressed="${i === day}">${t}</button>`).join("")}</div></details></section>
    <section class="panel"><h3>2. Place picker that folds away</h3><p class="fnote">Instead of “All · ETH Zentrum · Hönggerberg …” side by side.</p><details class="fold"><summary>${ic("pin")}<b>${LB.area ? AREA[LB.area] : tx("pick.allCampuses")}</b><span class="num">${cnt(LB.area)}</span>${ic("down")}</summary><div class="foldin col">${A.map(([k, t]) => `<button type="button" data-lab="area:${k}" aria-pressed="${k === LB.area}">${t}<span class="num">${cnt(k)}</span></button>`).join("")}</div></details></section>
    <section class="panel"><h3>3. Day stepper</h3><p class="fnote">One day at a time, arrows left and right. Takes the least room on a phone.</p><div class="stepper"><button type="button" data-lab="day:${Math.max(0, day - 1)}" aria-label="Day before"${day === 0 ? " disabled" : ""}>${ic("left")}</button><b>${DAYNAMES[day]} ${+D.days[day].slice(8)}</b><button type="button" data-lab="day:${Math.min(4, day + 1)}" aria-label="Next day"${day === 4 ? " disabled" : ""} class="flip">${ic("left")}</button></div></section>
    <section class="panel"><h3>4. Time chips instead of a slider</h3><p class="fnote">Quick steps for the most common choices.</p><div class="chips">${[["now", tx("time.now")], [60, "In 1 h"], [120, "In 2 h"], [1080, "Evening"]].map(([k, t]) => { const v = k === "now" ? null : k === 1080 ? 1080 : Math.min(1290, Math.max(OPEN, NS * 30) + k); return `<button class="chip" type="button" data-lab="t:${v ?? ""}" aria-pressed="${(LB.t ?? null) === v}">${t}</button>`; }).join("")}</div></section>
    </div>
    <div id="labres">${labRes()}</div>
    <div class="head sec0"><h2>5. One line for right now</h2><p>The three answers on a single line, for a quick look</p></div>
    <div class="glance"><a href="#study">${ic("book")}<span>${L[0] ? `${esc(L[0].name)}: <b class="${tone3(L[0].pct)}">${L[0].pct}%</b>` : "No live count"}</span></a><a href="#rooms">${ic("board")}<span>${rm ? `${esc(rname(rm))} free until <b>${hm(freeTo(rm, NOW, WD))}</b>` : "No free classroom now"}</span></a><a href="#mensa">${ic("fork")}<span>${eat ? `${esc(eat.n)}, <b>${price(eat) || "–"}</b>` : "No menu now"}</span></a></div>
    <div class="head sec0"><h2>6. ${tx("page.study")} as a short list</h2><p>Rows instead of cards: more places on one screen</p></div>
    <section class="bld" style="margin-top:0"><ul class="mini2 pl">${L.map((s) => `<li><a href="#place-${s.i}">${esc(s.name)}</a><span class="occ ${tone3(s.pct)}">${meter(s.pct)}<b>${s.pct}%</b></span><small>${near(s.b)}</small></li>`).join("") || "<li>No live count right now</li>"}</ul></section>
    <div class="head sec0"><h2>7. Bottom sheet for choices (phones)</h2><p>All filters in a sheet that slides up, so the list stays big</p></div>
    <p><button class="btn main" type="button" data-act="labsheet">${ic("filter")}Open the sheet</button></p></div>`;
};

/* ---- Saved: a tab for each kind, shown once it has something ---- */
V.saved = () => {
  const P = closedLast(D.spaces.filter((s) => favs.has(s.key)), closedAt, () => 0),
    Q = closedLast(D.rooms.filter((r) => favs.has(r.key)), (r) => roomsShut(r.b, D.days[S.day], false), () => 0),
    E = RAW.menus ? D.dishes.filter((d) => D.days[d.i] >= todayIso() && me(d).fav).filter((d, i, A) => A.findIndex((x) => x.n === d.n && x.m === d.m) === i) : [];
  const names = [...Object.values(mensa.mine()), ...Object.values(store.get("dishesAt", {}))].filter((v) => v.fav).map((v) => v.name),
    off = [...new Set(names)].filter((n) => !E.some((d) => d.n === n));
  const T = [["study", tx("page.study"), P.length], ["rooms", tx("page.rooms"), Q.length], ["dishes", tx("mensa.dishes"), E.length + off.length], ["trucks", tx("saved.trucks"), trucks.savedTrucks().length]].filter((x) => x[2]);
  if (!T.length) return `<div class="wrap view"><div class="none-yet"><h2>${tx("saved.none")}</h2><p>${tx("saved.noneHint")}</p><a class="btn main" href="#study">${tx("home.lookPlaces")}</a></div></div>`;
  if (!T.some((x) => x[0] === S.saved)) S.saved = T[0][0];
  const body = S.saved === "study" ? `<div class="grid">${P.map((s) => card(s, 1)).join("")}</div>` : S.saved === "rooms" ? `<section class="bld" style="margin:0"><ul class="rows"><li class="row ticks" aria-hidden="true">${ticks}</li>${Q.map((r) => row(r, Math.min(CLOSE - 30, roomT()), S.day)).join("")}</ul></section>`
    : S.saved === "trucks" ? trucks.savedHtml()
    : `${E.length ? `<section class="bld" style="margin:0"><ul class="plain">${E.map((d) => plain(d, E.some((x) => x.pic)).replace("<p>", `<p>${D.days[d.i] === todayIso() ? tx("day.todayTitle") : DAYNAMES[d.i]}, ${esc(D.mensas[d.m].n)}. `)).join("")}</ul></section>` : ""}${off.length ? `<div class="head sec0"><h2>${tx("saved.offMenu")}</h2></div><section class="bld" style="margin:0"><ul class="mini2 pl">${off.map((n) => `<li><span>${esc(n)}</span><span class="r">♥</span></li>`).join("")}</ul></section>` : ""}`;
  return `<div class="wrap view"><div class="tune" style="margin:0 0 18px">${subs(tx("page.saved"), "saved", T)}</div>${body}</div>`;
};

/* ---- Map: the campus as a 3D model ---- */
const LAND = { Zentrum: "zentrum", "Hönggerberg": "hoenggerberg", Irchel: "irchel", Oerlikon: "oerlikon" },
  C3 = { g: ["#1fb573", "#4fe39b"], a: ["#f6a93b", "#ffb84d"], r: ["#ef6a50", "#ff6a52"], n: ["#b4bac6", "#c9d2e4", null, .3] };
// What the season turns on in the 3D campus (seasons.js) on the day the page shows. Nothing when it is switched off in the
// settings, unless one was picked by hand (?season=, test mode)
const shownDay = () => S.auto && weekdayPage() ? D.days[S.day] || todayIso() : viewDate();
const look3 = (day = shownDay()) => S.seasons || pickedSeason() ? seasonLook(new Date(`${day}T12:00`)) : {};
// The weather for the map: only for the current half hour of today, else null. The box always says it; what the 3D
// scene makes of it (mapWeather) can be switched off in the settings
const measured = () => isNow(S.t) ? weatherNow(RAW.weather, S.mapc) : null;
const mapWeather = () => S.wx || forcedSky() ? measured() : null;
// The light of the 3D scene at minute t of a day (now: this very moment): sun, dusk, street lights and weather
const light3 = (now, day, t, weather, fresh) => {
  const [y, m, d] = day.split("-").map(Number), sky = skyAt(now ? NOWD : new Date(y, m - 1, d, 0, t)), dark = document.documentElement.dataset.mode === "dark";
  E3.sky(sky, weather?.sky, fresh); E3.night = dark ? .84 + sky.dark * .16 : 0; E3.lights = sky.lamps;
};
// Falling snow: as set by hand, else as measured now, else by the season
const snowOn = () => {
  const w = mapWeather(); if (w?.forced) return w.sky === "snow";
  return S.snow ?? (w?.sky || w?.rain === 0 ? w.sky === "snow" : !!look3().snowfall && !isLimited());
};
// The labels on the map are placed again: something they keep clear of has another size
const replacePins = () => { force3 = 1; if (E3) E3.dirty = true; };
// The weather next to the "Outside" button (js/weather-box.js)
const wxBox = () => {
  const el = $("#wxbox"), w = measured(); if (!el) return;
  if (drawWeather(el, w, w && hm(minsOf(new Date(w.time))))) replacePins();
};
const inB = (kind, b) => kind === "study"
  ? D.spaces.filter((s) => s.b === b && ofUni(s))
  : kind === "rooms"
  ? D.rooms.filter((r) => r.b === b && ofUni(r))
  : D.mensas.filter((m) => m.b === b && m.meal === S.meal && ofUni(m));
const mday = () => S.md, noMenu = () => tx("mensa.noMenuOn", { when: dayWord(S.md) });
const cheap = (b) => {
  const p = inB("mensa", b).flatMap((m) => D.dishes.filter((d) => d.i === mday() && d.m === m.i && !d.w && d.p?.[S.pg] > 4 && surely(d)).map((d) => d.p[S.pg]));
  return p.length ? Math.min(...p) : null;
};
const favAt = (b) => RAW.menus ? inB("mensa", b).flatMap((m) => D.dishes.filter((d) => d.i === mday() && d.m === m.i && me(d).fav && surely(d))) : [];
// What a building says at the chosen time: [tone, bar 0 to 100 or null, short label, longer line, closed?]
const spotShut = (b) => S.mapk === "study" ? allClosed(inB("study", b).map((s) => closedAt(s))) : S.mapk === "rooms" ? roomsShut(b) : mensasShut(inB("mensa", b));
const state = (b, t = S.t) => {
  const c = spotShut(b), unknown = c?.word === UNKNOWN.word;
  if (c?.to || unknown || (c && S.mapk !== "mensa")) return ["n", null, untilText(c) || tx(unknown ? "offline.unknownShort" : "closed.word"), closedText(c), true];
  if (S.mapk === "study") {
    const L = inB("study", b).filter((s) => !closedAt(s)), lives = isNow(t) && L.some(isLive), P = (lives ? L.filter(isLive) : L).map((s) => pctAt(s, t)).filter((x) => x != null),
      p = P.length ? Math.min(...P) : null, seats = L.reduce((a, s) => a + s.s, 0);
    return p == null
      ? [
        "n", null,
        seats ? tx("common.seats", { n: seats }) : L.length > 1 ? tx("map.nPlaces", { n: L.length }) : tx("full.noCount"),
        joined(tx("map.nPlaces", { n: L.length }), seats ? tx("common.seats", { n: seats }) : "", nearLow(b))
      ]
      : isNow(t) && !lives ? [tone3(p), p, tx("offline.usually", { n: p }), tx("place.usualNow", { n: p })] : [tone3(p), p, `${p}%`, L.length === 1 ? tx("full.percent", { n: p }) : P.length < L.length ? tx("map.oneIs", { n: p }) : tx("map.fromFull", { n: p })];
  }
  if (S.mapk === "rooms") {
    const L = inB("rooms", b), n = L.filter((r) => freeTo(r, S.from, S.day) - S.from >= 30).length;
    return [n === 0 ? "r" : n / L.length < .25 ? "a" : "g", n / L.length * 100, tx("rooms.nFree", { n }), tx("map.nOfFree", { n, of: L.length })];
  }
  const m = inB("mensa", b), o = m.filter((x) => eatOpen(x, t)), from = cheap(b), h = m.map((x) => x.hd[mday()]).filter(Boolean)[0];
  return o.length
    ? ["g", null, from ? tx("map.fromPrice", { price: from.toFixed(2) }) : tx("map.open"), tx("mensa.openUntil", { time: hm(Math.max(...o.map((x) => x.hd[mday()][1]))) })]
    : ["n", null, tx("closed.word"), h ? `${D.days[mday()] === todayIso() ? "" : `${DAYNAMES[mday()]} `}${tx("time.span", { from: hm(h[0]), to: hm(h[1]) })}` : "", true];
};
const spots = () => {
  const L = (S.mapk === "study" ? D.spaces : S.mapk === "rooms" ? D.rooms : D.mensas.filter((m) => m.meal === S.meal)).filter(ofUni);
  const here = [...new Set(L.map((x) => x.b))].filter((b) => D.b[b]?.c === S.mapc);
  return closedLast(here, spotShut, (a, b) => (S.mfav ? hasFav(b) - hasFav(a) : 0) || mOrder(a, b) || dist(a) - dist(b));
};
const hasFav = (b) => S.mapk === "mensa" ? favAt(b).length > 0 : S.mapk === "study" ? inB("study", b).some((s) => favs.has(s.key)) : inB("rooms", b).some((r) => favs.has(r.key));
// Exam mode: a building comes where the first of its places would
const examFirst = (b) => inB("study", b).filter((s) => !closedAt(s)).sort(byQuiet)[0];
const mOrder = (a, b) => {
  const o = sortOf("map")[0], st = (x) => state(x)[1];
  if (o === "exam") { const [x, y] = [a, b].map(examFirst); return x && y ? byQuiet(x, y) : 0; }
  if (o === "free" || o === "quiet") return (S.mapk === "rooms" ? (st(b) ?? -1) - (st(a) ?? -1) : (st(a) ?? 200) - (st(b) ?? 200));
  if (o === "cheap") return (cheap(a) ?? 99) - (cheap(b) ?? 99);
  if (o === "long" && S.mapk === "study") { const c = (x) => Math.max(0, ...inB("study", x).map((s) => (s.n ? 1440 : dayHours(s)?.[1] || 0))); return c(b) - c(a); }
  return 0;
};
const campusShut = () => allShut(mensasShut(D.mensas.filter((m) => m.meal === S.meal && ofUni(m) && D.b[m.b].c === S.mapc)));
const NOFIT = tx("map.noDishFits");
// A mensa's dishes on the day shown, ♥ first
const dishesOf = (m) => closedLast(D.dishes.filter((d) => d.i === mday() && d.m === m.i && fits(d)), unsure, (a, b) => me(b).fav - me(a).fav);
const mapDishes = () => {
  const B = new Set(spots()), here = (d) => d.meal === S.meal && B.has(D.mensas[d.m].b),
    L = closedLast(menu(S.md).filter(here), unsure, (a, b) => (S.mfav ? me(b).fav - me(a).fav : 0) || (S.msortm === "cheap"
      ? cost(a) - cost(b)
      : S.msortm === "rating"
      ? MSORT.rating(a, b)
      : dist(D.mensas[a.m].b) - dist(D.mensas[b.m].b)));
  return L.length
    ? `<div class="mdl">${L.map(dmini).join("")}</div>`
    : `<p class="none-yet-s">${sentence(campusShut() ? tx("map.mensasShut", { closed: campusShut() }) : D.dishes.some((d) => d.i === S.md && here(d)) ? NOFIT : tx(S.meal === "dinner" ? "map.noDinner" : "map.noLunch", { when: dayWord(S.md) }))}</p>${spots().map(li).join("")}`;
};
const reMapList = () => {
  const tmp = document.createElement("div");
  tmp.innerHTML = V.map();
  for (const s of [".mnear", "#mlist", ".camp", ".mdock"]) { const o = $(s), n = $(s, tmp); if (o && n) o.replaceWith(n); }
  paintClosing(); if (E3) { drawPins(); }
};
const spotName = (b) => S.mapk === "mensa"
  ? inB("mensa", b).map((m) => m.n).join(", ")
  : S.mapk === "study" && inB("study", b).length === 1
  ? inB("study", b)[0].name
  : bname(b) === tx("place.irchel")
  ? btitle(b)
  : bname(b);
// The short name on a chosen label and in its card: the building's code, the same in every language
const spotCode = (b) => `<span translate="no">${esc(b)}</span>`;
// What a screen reader says of a label: "HG, Main building", in a mensa's building "MM, Polyterrasse, Mensa Polyterrasse"
const spotLong = (b) => [...new Set([btitle(b), ...(spotName(b) === bname(b) ? [] : [spotName(b)])])].join(", ");
const mdish = (d) => `<li class="md">${d.pic ? `<img src="${esc(d.pic)}" width="48" height="48" alt="" loading="lazy">` : `<span class="ic">${ic("fork")}</span>`}<a href="#dish-${d.id}">${esc(d.n)}</a><span class="num">${price(d) || "–"}</span>${dtag(d, 1)}</li>`;
const inside = (b) => S.mapk === "study" ? closedLast(inB("study", b), closedAt, (a, c) => (full(a, S.t) ?? 200) - (full(c, S.t) ?? 200)).map((s) => {
  const c = closedAt(s), p = c ? null : pctAt(s);
  return `<li><a href="#place-${s.i}">${esc(s.name)}</a><span class="${tone3(p)}">${c ? closedShort(c) : p == null ? (s.s ? tx("common.seats", { n: s.s }) : tx("full.noCount")) : s.est && isNow(S.t) ? tx("offline.usually", { n: p }) : tx("full.percent", { n: p })}</span>${c ? "" : closing("place", s.i)}</li>`;
}).join("")
  : S.mapk === "rooms" ? inB("rooms", b).map((r) => [r, freeTo(r, S.from, S.day)]).sort((a, c) => c[1] - a[1]).map(([r, e]) => `<li><a href="#room-${r.i}">${esc(rname(r))}</a><span class="${e - S.from >= 30 ? "g" : ""}">${e - S.from >= 30 ? tx("rooms.until", { time: hm(e) }) : tx("rooms.keyBooked")}</span></li>`).join("")
  : inB("mensa", b).sort((x, y) => (y.i === S.mfirst) - (x.i === S.mfirst)).map((m) => {
    const L = dishesOf(m), h = m.hd[mday()];
    return `<li class="mg"><b>${esc(m.n)}</b><small>${h ? tx("time.span", { from: hm(h[0]), to: hm(h[1]) }) : tx("closed.word")}</small></li>${L.map(mdish).join("") || `<li class="md"><span>${h ? noMenu() : closedShort(mensaShut(m))}</span></li>`}`;
  }).join("");
const spotPic = (b) => { const s = S.mapk === "study" && inB("study", b).find((x) => x.photo); return s ? s.pic : render3(b); };
const busyAt = (L, t) => { const P = L.map((s) => pctAt(s, t)).filter((x) => x != null); return P.length ? P.reduce((x, y) => x + y, 0) / P.length : null; };
const openTxt = (L) => {
  const H = L.map(dayHours).filter(Boolean);
  return L.some((s) => s.n) ? tx("map.openAlways") : H.length ? tx("map.openFrom", { from: hm(Math.min(...H.map((h) => h[0]))), to: hm(Math.max(...H.map((h) => h[1]))) }) : "";
};
const tile = (i, k, v, x = "") => `<div class="tile"><small>${ic(i)}${k}</small><b>${v}</b>${x}</div>`;
// A place with live counting, also while it is closed or no number comes in: then it has a forecast or numbers of today
const isCounted = (s) => s.pct != null || !!s.fc || !!s.today;
// "120 seats" are all seats, not the free ones: why there is no percentage, for the card. L: the places of a building, open: those open now
const seatsWhy = (L, open) => {
  const counted = L.filter(isCounted), shut = counted.filter((s) => !open.includes(s));
  if (!counted.length && Object.keys(RAW.fc.spaces || {}).length) return tx("map.seats.nobody"); // without the forecast nothing says who counts
  if (shut.length < counted.length) return isNow(S.t) ? tx("map.seats.notNow") : tx("map.seats.notThen");
  return shut.length === 1 && /bibliothek|librar|info-zentrum/i.test(shut[0].name) ? tx("map.seats.libraryShut") : tx("map.seats.placeShut", { n: shut.length });
};
const spark = (L) => {
  const V = [];
  for (let t = Math.max(480, S.t - 120); t <= Math.min(1320, S.t + 180); t += 30) V.push(busyAt(L, t) ?? 0);
  const m = Math.max(1, ...V);
  return `<svg class="spk" viewBox="0 0 64 16" aria-hidden="true"><path d="${V.map((v, i) => `${i ? "L" : "M"}${(i * 64 / Math.max(1, V.length - 1)).toFixed(1)} ${(14 - v / m * 12).toFixed(1)}`).join("")}"/></svg>`;
};
const cardBtns = (b, key, name) => `<div class="act">${E3 ? `<button class="btn main grow" type="button" data-act="stroll">${ic("walk")}${tx("map.walkThere")}</button>` : ""}<a class="btn dir grow" href="${mapsTo(b)}" target="_blank" rel="noopener">${ic("go")}${tx("map.directions")}</a>${key ? heart(key, name, "sq") : ""}</div>`;
const xcard = (b) => {
  const photo = spotPic(b), places = S.mapk === "study" ? inB("study", b) : [], c = spotShut(b),
    hours = c?.to ? "" : S.mapk === "study" ? openTxt(places) : S.mapk === "rooms" ? "" : "",
    title = spotName(b) === btitle(b) ? bname(b) : spotName(b); // the short name is right before it
  let top = `<div class="xph" data-tour="building-photo">${photo ? img(photo, modelOf(b), "", false, 640, 400) : bfill(b)}<span class="chip onp">${ic("walk")}${esc(near(b))}</span>${shareButton(sharing.card(b), "shr")}</div><div class="bd"><div class="xh"><b><span class="xcode">${spotCode(b)}</span>${esc(title)}</b>${hours ? `<small>${closing("places", b, "", `${ic("clock")}${hours}`)}</small>` : ""}</div>${title === bname(b) ? "" : `<p class="xs">${esc(bname(b))}</p>`}${outsideLine(b)}`;
  if (!c && S.mapk !== "mensa") top += holidayText(S.mapk, D.b[b].u, S.mapk === "study" ? viewDate() : D.days[S.day], places.length === 1 ? places[0].u : "");
  if (c && S.mapk !== "mensa") return `${top}<div class="xshut">${shutTag(c)}${places.length === 1 && places[0].s ? `<span>${tx("common.seats", { n: places[0].s })}</span>` : ""}${opensLine(c)}</div>${places.length > 1 ? `<ul class="mini2">${inside(b)}</ul>` : ""}${cardBtns(b, places.length === 1 ? places[0].key : "", spotName(b))}</div>`;
  if (S.mapk === "study") {
    const openPlaces = places.filter((s) => !closedAt(s)), p = busyAt(openPlaces, S.t),
      sum = (L, of) => L.reduce((x, s) => x + of(s), 0), all = p == null ? sum(openPlaces, (s) => s.s) : 0, // free seats only where somebody counts
      counted = openPlaces.filter((s) => pctAt(s) != null), seats = sum(counted, (s) => s.s), free = Math.round(sum(counted, (s) => s.s * (1 - pctAt(s) / 100)));
    let busiestAt = 0, busiest = -1;
    for (let t = 480; t <= 1260; t += 30) { const v = busyAt(openPlaces, t); if (v != null && v > busiest) { busiest = v; busiestAt = t; } }
    const later = busyAt(openPlaces, S.t + 60), trend = p == null || later == null ? tx("full.noCount") : later > p + 4 ? tx("full.filling") : later < p - 4 ? tx("map.emptying") : tx("map.steady");
    const tags = [...new Set(places.flatMap((s) => s.q || []))].filter((q) => FEAT[q]).slice(0, 4);
    return `${top}${p == null ? "" : `<div class="xbar ${tone3(p)}">${meter(p)}<b>${isNow(S.t) && !openPlaces.some(isLive) ? tx("offline.usually", { n: Math.round(p) }) : `${Math.round(p)}%`}</b></div>`}<div class="tiles">${all ? tile("group", tx("map.allSeats"), tx("map.inTotal", { n: all })) : tile("group", tx("map.freeSeats"), seats ? tx("map.nOf", { n: free, of: seats }) : "–")}${tile("clock", tx("map.busiest"), busiest < 0 ? "–" : hm(busiestAt))}${tile("up", tx("map.trend"), trend, spark(openPlaces))}</div>${all ? `<p class="xs xwhy">${seatsWhy(places, openPlaces)}</p>` : ""}${tags.length ? `<div class="feats">${tags.map((q) => `<span>${ic(FEAT[q][0])}${FEAT[q][1]}</span>`).join("")}</div>` : ""}${places.length > 1 ? `<ul class="mini2">${inside(b)}</ul>` : ""}${cardBtns(b, places.length === 1 ? places[0].key : "", spotName(b))}</div>`;
  }
  if (S.mapk === "rooms") {
    const t = S.from, rooms = inB("rooms", b).map((r) => [r, freeTo(r, t, S.day)]).sort((x, y) => y[1] - x[1]), n = rooms.filter(([, e]) => e - t >= 30).length;
    return `${top}<div class="xbar ${n === 0 ? "r" : n / rooms.length < .25 ? "a" : "g"}">${meter(n / rooms.length * 100, 1)}<b>${tx("map.nOfFree", { n, of: rooms.length })}</b></div><ul class="rlist">${rooms.slice(0, 6).map(([r, e]) => `<li><i class="dot ${e - t >= 30 ? "g" : "r"}"></i><a href="#room-${r.i}">${esc(rname(r))}</a><small>${r.s ? tx("common.seats", { n: r.s }) : ""}</small><em>${e - t >= 30 ? tx("rooms.freeUntil", { time: hm(e) }) : tx("rooms.booked")}</em></li>`).join("")}</ul>${cardBtns(b)}</div>`;
  }
  return `${top}${inB("mensa", b).map((m) => { const L = dishesOf(m), h = m.hd[mday()], ms = mensaShut(m); const opens = !L.length && hasMenu(m, mday()) ? `<li class="drow"><span></span><div class="dn">${NOFIT}</div></li>` : ms?.reopen ? `<li class="drow"><span></span><div class="dn">${opensLine(ms)}</div></li>` : ""; return `<p class="mgh"><b>${esc(m.n)}</b><small>${h ? closing("mensa", m.i, "", tx("time.span", { from: hm(h[0]), to: hm(h[1]) })) : ""}</small>${ms ? shutTag(ms) : ""}</p>${h ? holidayText("mensa", m.u, D.days[mday()], m.link) : ""}<ul class="drows">${L.map(drow).join("") || opens}</ul>`; }).join("")}${cardBtns(b)}</div>`;
};
const li = (b) => {
  const [k, p, short, long] = state(b), sp = spotPic(b), on = S.mapb === b, c = spotShut(b);
  return `<div class="li${on ? " on" : ""}${S.mapk === "mensa" ? " mk" : ""}${c ? " off" : ""}" data-li="${b}" data-tour="building${c ? " closed" : ""}"><button type="button" data-pin="${b}" aria-expanded="${on}">${sp ? img(sp, modelOf(b)) : bfill(b)}<span class="lt"><b>${esc(spotName(b))}</b><small>${esc(near(b))}${S.mapk === "mensa" && long && !c?.to ? ` · ${k === "g" ? closing("mensas", b, "", `<em class="g">${esc(long)}</em>`) : `<em class="${k}">${esc(long)}</em>`}` : ""}${S.mapk === "study" && !c ? closing("places", b) : ""}</small>${c ? shutTag(c) : S.mapk === "mensa" ? "" : `<span class="occ ${k}"${p == null ? "" : ' data-tour="count"'}>${p == null ? "" : meter(p, S.mapk === "rooms")}<b>${esc(S.mapk === "rooms" ? long : short)}</b></span>`}</span><span class="cv">${ic("down")}</span></button><div class="in"><div>${on ? xcard(b) : ""}</div></div></div>`;
};
const pinIn = (b) => {
  const [k, p, short, long] = state(b), F = S.mapk === "mensa" ? favAt(b) : [], f = F.find((d) => d.pic) || F[0];
  return `${f ? `<span class="fd">${f.pic ? `<img src="${esc(f.pic)}" alt="">` : `<span>${ic("heart")}</span>`}<small>${esc(f.n.length > 22 ? f.n.slice(0, 21) + "…" : f.n)}</small></span>` : ""}<span class="b">${p == null ? "" : meter(p, S.mapk === "rooms").replace('class="meter g"', `class="meter ${k}"`)}<span>${S.mapb === b ? spotCode(b) : esc(short)}</span><small>${esc(long)}</small></span>`;
};
const pinClass = (b) => { const [k, , , , off] = state(b); return `pin ${k}${off ? " off" : ""}${S.mapb === b ? " on" : ""}`; };
const MDOCK = { study: [tx("page.study"), "map.nPlaces"], rooms: [tx("page.rooms"), "pick.count"], mensa: [tx("page.mensa"), "map.nMensas"] };
// Phone: the title row of the collapsed sheet
const mdock = () => {
  const [t, count] = MDOCK[S.mapk], n = spots().length;
  return `<div class="mdock"><span class="tx"><b>${t}</b><small>${tx(count, { n })} · ${esc(S.mapc)}</small></span></div>`;
};
const LEG = {
  study: [["g", "Room"], ["a", "Filling up"], ["r", "Full"], ["n", tx("full.noCount")]],
  rooms: [["g", "Many free"], ["a", "A few"], ["r", "None"]],
  mensa: [["g", "Open"], ["n", tx("closed.word")]]
};
const FIG = `<svg viewBox="0 0 38 56" aria-hidden="true"><ellipse cx="19" cy="51" rx="13" ry="4" fill="rgba(16,19,27,.3)"/><path d="M19 22c-7 0-9 12-10 27 5 3 15 3 20 0-1-15-3-27-10-27z" fill="#12a066" class="fo" stroke-width="2.500"/><circle cx="19" cy="13" r="9.500" fill="#12a066" class="fo" stroke-width="2.500"/></svg>`;
V.map = () => `<div class="mapv" id="mv" data-tour="map"><h1 class="vh">${tx("map.title")}</h1><div class="gl" id="gl"></div><div class="pins" id="pins"></div><div class="mload" id="mload"><svg class="logo" aria-hidden="true"><use href="#logo"/></svg><span class="meter g in" style="--p:.5"><i></i></span><p>${tx("map.building")}</p>${slowly()}</div><p class="osm">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></p><p class="savedat"${savedFrom ? "" : " hidden"}>${savedLine()}</p><div class="wxout"><div class="wxbox" id="wxbox" role="group" aria-label="${tx("map.weather")}" hidden></div>${outsideBtn()}</div>
  <div class="mside" data-tour="panel"><button class="mhide" data-tour="handle" type="button" data-act="mhide" aria-label="${tx("map.hidePanel")}" aria-expanded="true">${ic("left")}<span class="mhl"><span class="t1">${ic("map")}${tx("map.full")}</span><span class="t2">${ic("list")}${tx("map.list")}</span></span></button><div class="msin" data-tour="buildings"><div class="mtop"><div class="seg3" role="group" aria-label="${tx("map.showOn")}">${[["study", tx("page.study"), "book"], ["rooms", tx("page.rooms"), "board"], ["mensa", tx("page.mensa"), "fork"]].map(([v, t, i]) => `<button type="button" data-sub="mapk:${v}" data-k="mapk:${v}" aria-pressed="${S.mapk === v}">${ic(i)}<span>${t}</span></button>`).join("")}</div><div class="camp" role="group" aria-label="${tx("map.campus")}">${CAMPUSES.map((c) => `<button type="button" data-sub="mapc:${c}" data-k="mapc:${c}" aria-pressed="${S.mapc === c}">${img(campPic(c), "", "", true, 400, 300)}<span>${c}</span></button>`).join("")}</div></div><div class="mlow"><div class="mnear${S.mapk === "mensa" ? " mm" : ""}">${S.mapk === "mensa" ? `<div class="seg2" role="group" aria-label="${tx("common.show")}">${[["dishes", tx("mensa.dishes"), "fork"], ["mensas", tx("mensa.mensas"), "house"]].map(([v, t, i]) => `<button type="button" data-act="mmv" data-v="${v}" aria-pressed="${S.mmv === v}">${ic(i)}<span>${t}</span></button>`).join("")}</div>` : `<span class="sic gr">${ic("nav")}</span><div class="st"><b>${tx("map.nearest")}</b><small>${S.geo ? tx("map.live") : tx("map.home")}</small></div>`}<span class="sp2"></span><div class="spill"><button type="button" class="fh" data-act="mfav" aria-pressed="${!!S.mfav}" aria-label="${tx("sort.favFirst")}">${ic("heart")}</button><span class="sep"></span><button type="button" class="sm" data-act="sortmenu" data-for="map">${ic("nav")}${sortOf("map")[1]}${ic("down")}</button></div></div>${only()}<div class="mlist" id="mlist">${S.mapk === "mensa" && S.mmv === "dishes" ? mapDishes() : spots().map(li).join("") || `<p class="none-yet-s">${tx("map.nothing")}</p>`}</div></div></div>${mdock()}</div>
  <div class="mzoom"><button type="button" data-zoom="1.5" aria-label="${tx("map.zoomIn")}">${ic("plus")}</button><button type="button" data-zoom="0.667" aria-label="${tx("map.zoomOut")}">${ic("minus")}</button><button type="button" data-zoom="turn" aria-label="${tx("map.turn")}">${ic("turn")}</button><button type="button" data-zoom="me" aria-label="${tx("map.toMe")}">${ic("me")}</button></div></div>`;
const againBtn = () => `<button class="btn ghost" type="button" data-act="mapagain">${ic("refresh")}${tx("common.tryAgain")}</button>`;
let E3 = null, cv3 = null, raf3 = 0, seq3 = 0; const smallMap = () => innerWidth <= 760, jsFile = {};
const script = (src) => jsFile[src] ??= new Promise((ok, no) => {
  const s = document.createElement("script");
  s.src = src + (window.pickedWords?.stamp ?? ""); // the version of the page: sw.js gives the file that belongs to it
  s.onload = ok;
  s.onerror = () => { delete jsFile[src]; no(new Error(src)); };
  document.head.append(s);
});
// The 3D map: what draws it, and the model of a campus
const loadMap3 = (model) => Promise.all([script("vendor/three.min.js"), import("./map3d.js"), script(`img/model/${model}.js`)]);
// Swiss coordinates (LV95) from GPS, swisstopo's short formulas: the model is laid out in them
const lv95 = (lat, lon) => {
  const p = (lat * 3600 - 169028.66) / 1e4, l = (lon * 3600 - 26782.5) / 1e4;
  return [2600072.37 + 211455.93 * l - 10938.51 * l * p - .36 * l * p * p - 44.54 * l ** 3, 1200147.07 + 308807.95 * p + 3745.25 * l * l + 76.63 * p * p - 194.56 * l * l * p + 119.79 * p ** 3];
};
const edgeAt = (lat, lon) => {
  const M = E3.q.M, [e, n] = lv95(lat, lon), mx = M.w / 2 - 60, my = M.d / 2 - 60;
  return [Math.max(-mx, Math.min(mx, e - M.e)), Math.max(-my, Math.min(my, n - M.n))];
};
const homeDoor = () => { const h = D.b[S.at] ? S.at : "HG"; return D.b[h]?.c === S.mapc ? E3.door(h) : D.b[h] ? edgeAt(D.b[h].y, D.b[h].x) : null; };
const spotAt = (lat, lon) => { const [e, n] = lv95(lat, lon); return E3.point(e - E3.q.M.e, n - E3.q.M.n); }; // on the screen
const geoDoor = () => {
  if (!S.geo || !E3?.q) return null;
  const M = E3.q.M, [e, n] = lv95(...S.geo), x = e - M.e, y = n - M.n;
  return Math.abs(x) < M.w / 2 - 40 && Math.abs(y) < M.d / 2 - 40 ? [x, y] : null;
};
const fit = (L) => {
  const P = L.map((b) => E3.q.M.spots[b]).filter(Boolean), mid = (i) => P.map((p) => p[i]).sort((a, b) => a - b)[P.length >> 1],
    m = P.length ? [mid(0), mid(1)] : [0, 0], N = P.filter((p) => Math.hypot(p[0] - m[0], p[1] - m[1]) < 620), x = N.map((p) => p[0]),
    y = N.map((p) => p[1]), w = Math.max(...x) - Math.min(...x), h = Math.max(...y) - Math.min(...y), s = smallMap();
  if (s && D.b[S.at]?.c === S.mapc && door3) { const a = door3; return { x: a[0] + 60, y: a[1] - 40, d: 1750, az: 20, tilt: 52 }; }
  return N.length
    ? {
      x: (Math.max(...x) + Math.min(...x)) / 2, y: (Math.max(...y) + Math.min(...y)) / 2,
      d: Math.min(s ? 2700 : 2000, Math.max(850, Math.hypot(w, h) * (s ? 2.7 : 1.75) + 260)),
      az: 20, tilt: s ? 52 : 46
    }
    : { x: 0, y: 0, d: 1800, az: 20, tilt: 46 };
};
// The view on one spot, for a food truck
const closeTo = (pos) => { const [x, y] = edgeAt(...pos); return { x, y, d: 800, az: 20, tilt: 46 }; };
let cardH = 92;
const sizeMap = (el = $("#gl")) => {
  if (!el || !E3) return;
  E3.size(el.clientWidth, el.clientHeight, smallMap() ? [0, Math.round((170 - 206 - cardH) / 2)] : [el.clientWidth > 900 ? 195 : 0, -24]);
};
const paintMap = (fresh) => {
  const t = {};
  for (const b of spots().sort((a, b) => (state(b)[0] === "n") - (state(a)[0] === "n"))) {
    const [k, p] = state(b);
    t[b] = [C3[k][0], C3[k][1], p == null ? null : p / 100, C3[k][3]];
  }
  E3.tint(t, fresh);
  E3.wear(look3(), !isLimited());
  light3(isNow(S.t), S.date || todayIso(), S.t, mapWeather(), fresh);
  E3.snowy = snowOn() ? 1 : 0;
  wxBox();
  if (E3.q?.life) E3.q.life.busy = S.t < 480 ? .5 : S.t < 780 ? 1 : S.t < 1080 ? .8 : Math.max(.2, 1.05 - (S.t - 1080) / 240);
  if (calm.matches) { E3.N.value = E3.night; E3.L.value = E3.lights; E3.snow.value = E3.snowy; }
};
let truckPins = ""; // as they were drawn last
const drawPins = () => {
  const el = $("#pins");
  if (!el) return;
  truckPins = S.mapk === "mensa" ? trucks.pinsHtml(S.mapc) : "";
  el.innerHTML = spots().map((b) => `<button class="${pinClass(b)}" type="button" data-pin="${b}" aria-label="${esc(`${spotLong(b)}: ${state(b)[3]}`)}">${pinIn(b)}</button>`).join("") + truckPins + (door3
    ? `<div class="me" data-tour="me">${FIG}<b></b></div><div class="rl" data-r="307"><span>${tx("way.walk5")}</span></div><div class="rl" data-r="615"><span>${tx("way.walk10")}</span></div>`
    : "") + (pals()?.pins(S.mapc) || "");
  $$(".meter", el).forEach((m) => m.classList.add("in"));
  wide3 = null;
  placePins();
};
let wide3 = null, door3 = null;
// where a label may go when its own spot is taken: a little up or sideways first, then further
const NUDGE = [[0, 0], [0, -16], [-.3, 0], [.3, 0], [-.3, -16], [.3, -16], [0, -32], [-.6, 0], [.6, 0], [-.6, -32], [.6, -32], [0, -56]];
// The figure of yourself: at your building, or on its way. Gives where it stands on the screen
const placeMe = (el = $("#pins")) => {
  const me = el && $(".me", el); if (!me || !door3) return null;
  const walker = S.mapb && D.b[S.at]?.c === S.mapc ? E3.walker() : null, [x, y] = E3.point(...(walker ? walker.at : door3));
  if (walker) {
    me.classList.toggle("go", walker.k < 1);
    me.classList.toggle("there", walker.k >= 1);
    const n = walk(S.at, S.mapb), v = tx("time.min", { n: Math.max(1, Math.round(n * walker.k)) }), label = $("b", me);
    if (label.textContent !== v) label.textContent = v;
  } else me.className = "me";
  me.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  return { me, x, y };
};
const placePins = () => {
  const el = $("#pins");
  if (!el || !E3?.q) return;
  const pins = $$(".pin", el);
  wide3 ??= new Map(pins.map((p) => { p.classList.remove("mini"); return [p, $(".b", p).offsetWidth || 40]; }));
  const used = [];
  const wx = $(".wxout");
  if (wx?.offsetWidth) used.push([wx.offsetLeft - 4, -99, wx.offsetLeft + wx.offsetWidth + 24, wx.offsetTop + wx.offsetHeight + 4]); // labels keep clear of the weather and "Outside", and don't move up behind the header
  const mine = placeMe(el);
  if (mine) {
    const { me, x, y } = mine;
    for (const r of $$(".rl", el)) {
      const q = E3.point(door3[0] + +r.dataset.r * .707, door3[1] - +r.dataset.r * .707);
      r.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`;
    }
    // the live marker comes first: no label may cover it
    if (x > -40 && y > -60 && x < innerWidth + 40 && y < innerHeight + 60) used.push([x - 22, y - (me.classList.contains("go") ? 96 : 62), x + 22, y + 4]);
  }
  pals()?.placePins(el, spotAt, used);
  const spotOn = (p) => (p.dataset.spot ? spotAt(...p.dataset.spot.split(",").map(Number)) : E3.at(p.dataset.pin));
  const placed = pins.map((p) => [p, spotOn(p)]).sort((a, b) => b[0].classList.contains("on") - a[0].classList.contains("on") || a[0].classList.contains("off") - b[0].classList.contains("off") || a[0].classList.contains("n") - b[0].classList.contains("n"));
  const over = (B, q) => B.some((u) => q[0] < u[2] && q[2] > u[0] && q[1] < u[3] && q[3] > u[1]), lines = [];
  for (const [p, at] of placed) {
    if (!at) { p.hidden = true; continue; }
    p.hidden = false;
    const [x, y] = at, half = wide3.get(p) / 2 + 3, on = p.classList.contains("on"), empty = !$(".b", p).textContent.trim();
    p.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    // the line or dot that leads from a label to its building. Closed places come last and keep clear of these too: they can be many
    const lead = (dx, dy) => dx ? [x - 5, y - 10, x + 5, y] : [x - 2, y - 7 + dy, x + 2, y], off = p.classList.contains("off");
    const hits = (q, dx, dy) => over(used, q) || (off && (over(lines, q) || over(used, lead(dx, dy))));
    // try the label where it belongs, then a little higher, then to the sides: only when nothing fits does it shrink to a dot
    let pick = null;
    if (!empty) for (const [fx, dy] of on ? [[0, 0], [0, -16], [-.3, 0], [.3, 0], [0, -32], [-.6, 0], [.6, 0]] : NUDGE) {
      const dx = fx * half * 2, q = [x - half + dx, y - (on ? 51 : 41) + dy, x + half + dx, y - 7 + dy];
      if (!hits(q, dx, dy)) { pick = [dx, dy, q]; break; }
    }
    if (on && !pick) pick = [0, 0, [x - half, y - 51, x + half, y - 7]];
    p.classList.toggle("mini", !pick);
    p.classList.toggle("sh", !!pick && pick[0] !== 0);
    p.classList.toggle("far", !!pick && pick[1] < -32); // above another label
    p.style.setProperty("--dx", `${pick ? pick[0].toFixed(0) : 0}px`);
    p.style.setProperty("--dy", `${pick ? pick[1] : 0}px`);
    if (pick) { used.push(pick[2]); lines.push(lead(...pick)); } else used.push([x - 9, y - 18, x + 9, y]);
  }
  outLayer?.draw($("#gl"), used);
};
// Phones with 120 pictures a second: 60 are enough for the map, and half the work. Says whether one is due
const sixty = () => {
  let next = 0;
  return (t) => { if (!smallMap()) return true; if (t < next - 2) return false; next = Math.max(next + 1000 / 60, t); return true; };
};
const loop3 = () => {
  cancelAnimationFrame(raf3);
  let t0 = performance.now(), walked = false;
  const due = sixty();
  const f = () => {
    if (S.tab !== "map" || !$("#gl")) return;
    raf3 = requestAnimationFrame(f);
    const t = performance.now(); if (!due(t)) return;
    const dt = Math.max(0, Math.min(.05, (t - t0) / 1000));
    t0 = t;
    if (document.hidden || !E3 || (smallMap() && (sheet.open || prefs.open))) return; // on a phone these cover it
    const c = { ...E3.c };
    if (E3.step(dt)) {
      const n = E3.c;
      if (Math.abs(c.x - n.x) + Math.abs(c.y - n.y) + Math.abs(c.d - n.d) + Math.abs(c.az - n.az) + Math.abs(c.tilt - n.tilt) > .02 || force3 || (E3.walking && !store.trial)) {
        placePins();
        force3 = 0;
      } else if (E3.walking || walked) placeMe(); // in the tour the labels stay while he walks
      walked = E3.walking;
    }
  };
  raf3 = requestAnimationFrame(f);
};
let force3 = 0, mapView = null;
// home: the whole campus as a 3D model, tinted by how full the study buildings are at the time on the slider
const bandT0 = () => (WEEKEND() ? 720 : Math.min(1260, Math.max(480, Math.ceil(T0() / 30) * 30)));
const bandLab = (t) => WEEKEND() ? `${DAYS3[0]}, ${hm(t)}` : t === bandT0() ? tx("time.nowAt", { time: hm(T0()) }) : hm(t);
const BANDEND = 1290;
const bandTicks = (t0) => [t0, ...[840, 960, 1080, 1200].filter((t) => t > t0 + 45)].map((t) => `<span style="--x:${(t - t0) / (BANDEND - t0)}">${t === t0 && !WEEKEND() ? tx("time.now") : hm(t)}</span>`).join("");
const bandHtml = () => {
  const t0 = bandT0(), dir = document.documentElement.dataset.mode === "dark" ? "bd" : "b";
  return `<section class="band"><div class="tx">
    <h2>${tx("band.title")}</h2><p>${tx(WEEKEND() ? "band.monday" : "band.later")}</p>
    <div class="sl" style="--v:0"><div class="slh"><label for="bandT">${tx("band.time")}</label><output id="bandL">${bandLab(t0)}</output></div>
      <div class="slt"><i></i><input type="range" id="bandT" min="${t0}" max="${BANDEND}" step="30" value="${t0}" aria-valuetext="${bandLab(t0)}"></div>
      <div class="slk" aria-hidden="true">${bandTicks(t0)}</div></div>
    <a class="btn main" href="#map">${ic("map")}${tx("band.open")}</a></div>
    <a class="pic" id="band3" href="#map" aria-label="${tx("band.openCampus")}"><img src="img/${dir}/HG.webp" alt="" loading="lazy" onerror="this.src='img/b/HG.webp'"></a></section>`;
};
// a building's color: green when empty, orange half full, red from 80% on (80% is "full" everywhere)
const mixHex = (a, b, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("")}`;
const heat3 = (p, j) => p < 50 ? mixHex(C3.g[j], C3.a[j], p / 50) : mixHex(C3.a[j], C3.r[j], Math.min(1, (p - 50) / 30)); // j: 0 by day, 1 lit at night
let bandRaf = 0, bandSeen = null, bandShown = true;
const bandEye = "IntersectionObserver" in window && new IntersectionObserver((es) => { bandShown = es.at(-1).isIntersecting; }); // scrolled away: it stands still
// how full a building is at a time: its emptiest open place. Now: the live count; later: the forecast from the counts of the past weeks
const bandFull = (b, t, wd) => {
  const date = WEEKEND() ? plusDays(todayIso(), 7 - WD) : todayIso(); // at the weekend it shows Monday
  const now = t === bandT0() && !WEEKEND(), P = inB("study", b).filter((s) => !closedAt(s, t, date)).map((s) => now ? s.pct : usual(s, t, wd, date)).filter((v) => v != null);
  return P.length ? Math.min(...P) : null;
};
const bandPaint = (fresh) => {
  if (!E3?.q || E3.key !== "zentrum") return;
  const el = $("#bandT"), t = el ? +el.value : bandT0(), wd = WEEKEND() ? 0 : WD, tint = {};
  for (const b of new Set(D.spaces.filter((x) => D.b[x.b]?.c === "Zentrum").map((x) => x.b))) {
    const p = bandFull(b, t, wd);
    tint[b] = p == null ? C3.n : [heat3(p, 0), heat3(p, 1), p / 100];
  }
  const day = D.days[wd] || todayIso(); E3.wear(look3(day)); // like the snow, petals and leaves don't fall here
  E3.tint(tint, fresh); E3.way(); E3.rings(null); light3(t === bandT0() && !WEEKEND(), day, t, null, fresh); };
const bandLoop = () => {
  cancelAnimationFrame(bandRaf);
  let t0 = performance.now(); const due = sixty();
  const f = () => {
    const box = $("#band3");
    if (S.tab !== "home" || !box || !cv3 || cv3.parentNode !== box) return;
    bandRaf = requestAnimationFrame(f);
    const t = performance.now(); if (!due(t)) return;
    const dt = Math.max(0, Math.min(.05, (t - t0) / 1000));
    t0 = t;
    if (!document.hidden && E3 && bandShown) E3.step(dt);
  };
  bandRaf = requestAnimationFrame(f);
};
const bandSize = () => { const box = $("#band3"); if (box && E3 && cv3?.parentNode === box) { E3.size(box.clientWidth, box.clientHeight, [0, 0]); E3.dirty = true; } };
// One canvas for the map and the start page: the 3D model stays on it
const newMap = () => {
  if (E3) return;
  cv3 = document.createElement("canvas");
  cv3.setAttribute("tabindex", "0");
  cv3.setAttribute("role", "img");
  cv3.setAttribute("aria-label", tx("map.model"));
  E3 = new window.MAP3D(cv3, { small: smallMap(), calm: calm.matches, season: look3(), rest: !!store.trial });
};
const bandStart = async () => {
  const box = $("#band3"); if (!box || box.dataset.on) return; box.dataset.on = "1";
  try {
    await loadMap3("zentrum"); if (S.tab !== "home" || !$("#band3")) return;
    newMap();
    if (smallMap()) Object.keys(E3.S).forEach((k) => k !== "zentrum" && E3.free(k));
    await E3.load("zentrum", window.MODEL.zentrum);
    const b2 = $("#band3");
    if (S.tab !== "home" || !b2) return;
    b2.append(cv3);
    cv3.tabIndex = -1; /* the picture is one link here */
    b2.classList.add("live");
    if (bandEye) { bandEye.disconnect(); bandEye.observe(b2); }
    bandSize();
    const h = E3.q.M.spots.HG || [0, 0], u = E3.q.M.spots.KOL || h;
    E3.up.value = 1;
    E3.snowy = 0;
    E3.snow.value = 0;
    E3.fly({ x: (h[0] * 2 + u[0]) / 3, y: (h[1] * 2 + u[1]) / 3, d: smallMap() ? 1300 : 1050, az: 24, tilt: 50 }, true);
    bandPaint(true);
    E3.N.value = E3.night;
    E3.L.value = E3.lights;
    bandLoop();
  } catch (e) { console.warn(e); }
};
const bandWatch = () => {
  const box = $("#band3");
  if (!box || store.trial) return; // in the tour it would only take time from it
  bandSeen?.disconnect();
  if (!("IntersectionObserver" in window)) { bandStart(); return; }
  bandSeen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { bandSeen.disconnect(); bandStart(); } }, { rootMargin: "300px" });
  bandSeen.observe(box);
};
document.addEventListener("input", (e) => {
  if (e.target.id !== "bandT") return;
  const el = e.target, t = +el.value;
  el.closest(".sl").style.setProperty("--v", (t - el.min) / (el.max - el.min));
  el.setAttribute("aria-valuetext", bandLab(t));
  $("#bandL").textContent = bandLab(t);
  bandPaint(false);
});
addEventListener("resize", () => { if (S.tab === "home") bandSize(); });
// Its files aren't on the device and can't be loaded: something else than a device that can't show it
const lacksMap = (e) => /^(vendor|img)\//.test(e.message) || /dynamically imported|module script/i.test(e.message);
const startMap = async () => {
  wxBox();
  const run = ++seq3, mv = $("#mv"), key = LAND[S.mapc]; mv.classList.remove("ready");
  try {
    await Promise.all([loadMap3(key), document.fonts.load("800 20px Nunito")]); if (run !== seq3) return;
    newMap();
    const first = !E3.S[key];
    $("#gl").append(cv3);
    cv3.tabIndex = 0;
    if (smallMap()) Object.keys(E3.S).forEach((k) => k !== key && E3.free(k));
    await E3.load(key, window.MODEL[key]);
    if (run !== seq3 || !$("#gl")) return;
    E3.o.calm = calm.matches;
    sizeMap();
    door3 = S.geo ? geoDoor() : homeDoor();
    const b = S.mapb, spot = S.mapspot, view = spot ? closeTo(spot) : fit(spots()); S.mapspot = null;
    E3.fly(view, true);
    if (first && !calm.matches) { E3.up.value = 0; Object.assign(E3.c, { d: view.d * 1.5, az: view.az - 34, tilt: 32 }); } else E3.up.value = 1;
    E3.way();
    E3.rings(D.b[S.at]?.c === S.mapc || geoDoor() ? door3 : null, [307, 615]);
    E3.snowy = snowOn() ? 1 : 0;
    if (calm.matches) E3.snow.value = E3.snowy;
    paintMap(true);
    E3.N.value = E3.night;
    E3.L.value = E3.lights;
    drawPins(); showOutside();
    mv.classList.add("ready");
    loop3();
    force3 = 1;
    if (b) { const only = S.showOnly && smallMap(); pick(b, only ? "show" : "open"); }
    if (mapView) E3.fly(mapView, true); // back from the tour
    mapView = null;
    if (spot && smallMap() && !mv.classList.contains("sidehid")) ACT.mhide($(".mhide")); // the panel would cover it
    S.showOnly = false;
  } catch (e) { if (run === seq3 && $("#mload")) $("#mload").innerHTML = lacksMap(e) ? `<p>${tx("offline.noMap")}</p>${againBtn()}` : `<p>${tx("map.no3d")}</p>`; showOutside(); console.warn(e); }
};
// The panel has moved in or out: the map takes the room
const panelMoved = () => { listHeight(); if (E3) { sizeMap(); E3.dirty = true; force3 = 1; } };
const listHeight = () => {
  const L = $("#mlist");
  if (L && smallMap()) {
    const h = Math.max(64, $(".mside")?.offsetHeight || 92) + ($("#addstrip")?.offsetHeight || 0);
    $("#mv").style.setProperty("--lh", `${h}px`);
    if (h !== cardH) { cardH = h; sizeMap(); force3 = 1; if (E3) E3.dirty = true; }
  }
};
const walkable = (b) => !!b && !(S.geo && !geoDoor()) && D.b[S.at]?.c === S.mapc && b !== S.at && walk(S.at, b) <= 15;
// Desktop panel: once a card has folded out, scroll it into view, as much of it as fits
const showCard = (b) => {
  const box = $("#mv .msin"), el = $(`#mlist .li.on[data-li="${b}"]`); if (!box || !el || smallMap()) return;
  const c = el.getBoundingClientRect(), v = box.getBoundingClientRect(), pad = 12, up = c.top - v.top - pad, down = c.bottom - v.bottom + pad;
  const by = up < 0 || c.height > v.height - 2 * pad ? up : Math.max(0, down);
  if (Math.abs(by) > 1) box.scrollBy({ top: by, behavior: scrolling() });
};
// Runs fn when the card's fold-out animation is over (or after a second, if there is none)
const whenOpen = (el, fn) => {
  const fold = $(":scope>.in", el); let t = 0;
  if (store.trial || getComputedStyle(fold).transitionDuration === "0s") return fn(); // in the tour it is open at once
  const end = (e) => { if (e && e.propertyName !== "grid-template-rows") return; clearTimeout(t); fold.removeEventListener("transitionend", end); fn(); };
  fold.addEventListener("transitionend", end); t = setTimeout(end, 1000);
};
const pick = (b, from) => {
  if (S.mapb === b && (from === "list" || from === "pin") && !(smallMap() && !$("#bsheet.mpop"))) b = null;
  S.mapb = b || null;
  const unfold = !smallMap();
  for (const e of $$("#mlist [data-li]")) if (e.classList.contains("on") || e.dataset.li === b) {
    const on = e.dataset.li === b;
    let h = "";
    if (on && unfold) { const tmp = document.createElement("div"); tmp.innerHTML = li(e.dataset.li); h = $(".in>div", tmp).innerHTML; }
    $(".in>div", e).innerHTML = h;
    e.classList.toggle("on", on);
    $("button", e).setAttribute("aria-expanded", on && unfold);
  }
  requestAnimationFrame(() => { $$("#mlist .li.on .meter").forEach((m) => m.classList.add("in")); listHeight(); }); setTimeout(listHeight, 420);
  if (from === "show") {
    const mv = $("#mv");
    if (mv && !mv.classList.contains("sidehid")) {
      mv.classList.add("sidehid");
      const handle = $(".mhide");
      if (handle) { handle.setAttribute("aria-expanded", "false"); handle.setAttribute("aria-label", tx("map.showPanel")); }
      setTimeout(panelMoved, 380);
    }
  } else if (b && smallMap() && from !== "swipe") {
    sheetOpen(`<button type="button" class="mpx" data-act="pkclose" aria-label="${tx("common.close")}">${ic("x")}</button>${shareButton(sharing.card(b), "mps shr")}<div class="mpop li on" data-li="${b}">${xcard(b)}</div>`, "mpop");
    $("#bsheet").setAttribute("aria-label", spotName(b));
    requestAnimationFrame(() => $$("#bsheet .meter").forEach((m) => m.classList.add("in")));
  } else if (!b && smallMap() && $("#bsheet.mpop")) sheetClose();
  paintClosing();
  const el = $(`[data-li="${b}"]`), box = $("#mlist");
  if (el && from !== "swipe") {
    if (smallMap()) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: scrolling() }); else whenOpen(el, () => showCard(b));
  }
  if (!E3?.q) return;
  E3.follow = null;
  for (const p of $$(".pin")) {
    const on = p.dataset.pin === b;
    if (on || p.classList.contains("on")) { p.classList.toggle("on", on); p.innerHTML = pinIn(p.dataset.pin); $$(".meter", p).forEach((m) => m.classList.add("in")); }
  }
  wide3 = null;
  if (b) {
    const s = E3.q.M.spots[b];
    E3.hop(b);
    E3.way(walkable(b) ? S.at : null, b);
    if (s) {
      const way = E3.q.way, a = way && way.n < 900 && door3 ? door3 : s, far = Math.hypot(a[0] - s[0], a[1] - s[1]);
      const share = smallMap() ? .72 : .5;
      E3.fly({ x: s[0] * share + a[0] * (1 - share), y: s[1] * share + a[1] * (1 - share), d: Math.max(smallMap() ? 1150 : 760, far * (smallMap() ? 5 : 2.5) + 420) });
    }
    // a place without a count: the little figure walks there and the card says how long it takes and how many seats there are
    if (from === "pin" && S.mapk === "study" && state(b)[0] === "n" && !spotShut(b) && E3.q.way && !calm.matches) setTimeout(() => S.mapb === b && stroll(), 450);
  } else { E3.way(); E3.fly(fit(spots())); }
  force3 = 1; E3.dirty = true;
};
const mapTime = () => {
  if ($$("#mlist .li").some((e) => e.classList.contains("off") !== !!spotShut(e.dataset.li))) reMapList();
  for (const b of spots()) {
    const e = $(`[data-li="${b}"] .occ`), [k, p, short, long] = state(b), text = S.mapk === "rooms" ? long : short;
    if (e) {
      e.className = `occ ${k}`;
      const m = $(".meter", e);
      if (m && p != null) { m.className = `meter in ${k}`; m.style.setProperty("--p", p / 100); }
      else if (!!m !== (p != null)) e.innerHTML = `${p == null ? "" : meter(p, S.mapk === "rooms").replace('"meter', '"meter in')}<b>${esc(text)}</b>`;
      $("b", e).textContent = text;
    }
    const n = $(`.pin[data-pin="${b}"]`);
    if (n) { n.className = pinClass(b); n.innerHTML = pinIn(b); $$(".meter", n).forEach((x) => x.classList.add("in")); }
  }
  if (S.mapb) { const u = $(`[data-li="${S.mapb}"] .mini2`); if (u) u.innerHTML = inside(S.mapb); }
  paintClosing();
  if (E3?.q && S.mapk === "mensa" && trucks.pinsHtml(S.mapc) !== truckPins) drawPins();
  if (E3?.q) { paintMap(); wide3 = null; force3 = 1; E3.dirty = true; }
};
const hitAt = (x, y) => {
  const L = spots(), far = (b) => { const p = E3.at(b); return Math.hypot(p[0] - x, p[1] - y); };
  return E3.pick(x, y)?.filter((b) => L.includes(b) && E3.at(b)).sort((a, b) => far(a) - far(b))[0];
};
const stroll = () => {
  const b = S.mapb;
  if (!b || !E3?.q) return;
  if (!walkable(b) || calm.matches) { open(mapsTo(b), "_blank", "noopener"); return; }
  if (!E3.q.way) E3.way(S.at, b);
  if (!E3.q.way) return;
  E3.stroll(() => {
    if (S.mapb !== b || S.tab !== "map") return;
    const s = E3.q.M.spots[b];
    E3.hop(b);
    E3.fly({ x: s[0], y: s[1], d: 620, tilt: 40 });
    const seats = S.mapk === "study" ? inB("study", b).filter((x) => !closedAt(x)).reduce((n, x) => n + x.s, 0) : 0;
    toast([tx("map.youreAt", { name: spotName(b), n: walk(S.at, b) }), ...(seats ? [tx("map.seatsInAll", { n: seats })] : [])].join(", "));
  });
  $("#mlist")?.blur();
};
const fingers = new Map(); let moved = 0, onPin = false, spin = false, hov = "";
document.addEventListener("pointerdown", (e) => {
  const el = e.target.closest?.("#gl,.pin");
  if (!el || !E3?.q) return;
  onPin = el.id !== "gl";
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  try { e.target.setPointerCapture(e.pointerId); } catch { /* fine without */ }
  if (fingers.size === 1) { moved = 0; E3.follow = null; spin = e.button === 2 || e.ctrlKey || e.shiftKey; }
});
document.addEventListener("pointermove", (e) => {
  const was = fingers.get(e.pointerId), el = $("#gl"); if (!el || !E3?.q) return; const r = el.getBoundingClientRect(), now = [e.clientX, e.clientY];
  if (!was) {
    if (e.pointerType === "mouse" && e.target.closest?.("#gl")) {
      const h = outLayer?.over(now[0] - r.left, now[1] - r.top) ? "outside" : hitAt(now[0] - r.left, now[1] - r.top) || "";
      if (h !== hov) { hov = h; el.classList.toggle("over", !!h); }
    }
    return;
  }
  if (fingers.size === 2) {
    const o = [...fingers].find(([id]) => id !== e.pointerId)[1], gap = (a) => Math.hypot(a[0] - o[0], a[1] - o[1]), angle = (a) => Math.atan2(a[1] - o[1], a[0] - o[0]);
    let turn = (angle(now) - angle(was)) * 180 / Math.PI;
    if (turn > 180) turn -= 360;
    if (turn < -180) turn += 360;
    E3.zoom(gap(now) / Math.max(1, gap(was)), (now[0] + o[0]) / 2 - r.left, (now[1] + o[1]) / 2 - r.top);
    E3.fly({ az: E3.g.az - turn, tilt: E3.g.tilt + (now[1] - was[1]) * .06 });
  } else if (spin) E3.fly({ az: E3.g.az + (now[0] - was[0]) * .28, tilt: E3.g.tilt + (now[1] - was[1]) * .2 });
  else E3.pan(was[0] - r.left, was[1] - r.top, now[0] - r.left, now[1] - r.top);
  moved += Math.hypot(now[0] - was[0], now[1] - was[1]); fingers.set(e.pointerId, now); el.classList.add("drag"); force3 = 1;
});
// a tap on an empty spot closes the card, except a mensa's: that one stays until it's closed
for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, (e) => {
  const was = fingers.get(e.pointerId);
  fingers.delete(e.pointerId);
  if (!fingers.size) $("#gl")?.classList.remove("drag");
  if (was && t === "pointerup" && moved < 7 && !spin && !onPin && $("#gl")) {
    const r = $("#gl").getBoundingClientRect(); if (outLayer?.tap(e.clientX - r.left, e.clientY - r.top)) return;
    const b = hitAt(e.clientX - r.left, e.clientY - r.top);
    if (b) pick(b, "pin"); else if (S.mapb && S.mapk !== "mensa") pick(null);
  }
});
document.addEventListener("contextmenu", (e) => { if (e.target.closest?.("#gl")) e.preventDefault(); });
document.addEventListener("wheel", (e) => {
  const el = e.target.closest?.("#gl,.pins");
  if (!el || !E3?.q) return;
  E3.follow = null;
  e.preventDefault();
  const r = el.getBoundingClientRect();
  E3.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0016)), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });
document.addEventListener("keydown", (e) => {
  if (e.target !== cv3 || !E3?.q) return;
  const s = E3.g.d * .09, a = E3.g.az * Math.PI / 180,
    go = (x, y) => E3.fly({ x: E3.g.x + x * Math.cos(a) + y * Math.sin(a), y: E3.g.y - x * Math.sin(a) + y * Math.cos(a) }),
    K = {
      ArrowLeft: () => go(-s, 0), ArrowRight: () => go(s, 0), ArrowUp: () => go(0, s), ArrowDown: () => go(0, -s), "+": () => E3.zoom(1.4),
      "=": () => E3.zoom(1.4), "-": () => E3.zoom(1 / 1.4), q: () => E3.fly({ az: E3.g.az - 30 }), e: () => E3.fly({ az: E3.g.az + 30 })
    }[e.key];
  if (K) { e.preventDefault(); K(); }
});
let swipe = 0, byHand = false; document.addEventListener("touchstart", (e) => { if (e.target.closest?.("#mlist")) byHand = true; }, { passive: true });
document.addEventListener("scroll", (e) => {
  if (e.target.id !== "mlist" || !smallMap() || !byHand) return;
  clearTimeout(swipe);
  swipe = setTimeout(() => {
    byHand = false;
    const L = e.target, c = L.scrollLeft + L.clientWidth / 2,
      n = $$(".li", L).sort((a, b) => Math.abs(a.offsetLeft + a.offsetWidth / 2 - c) - Math.abs(b.offsetLeft + b.offsetWidth / 2 - c))[0];
    if (n && n.dataset.li !== S.mapb) pick(n.dataset.li, "swipe");
  }, 160);
}, true);
// Your location: the nearest building becomes "I'm at", and on the map the figure stands where you are
const BLIST = () => [...new Set([...D.spaces, ...D.rooms, ...D.mensas].map((x) => x.b))].filter((b) => D.b[b]);
const youAre = ({ coords }, quiet) => {
  S.geo = [coords.latitude, coords.longitude];
  store.set("geoOk", true);
  const k = Math.PI / 180,
    d = (b) => Math.hypot((D.b[b].y - S.geo[0]) * k, (D.b[b].x - S.geo[1]) * k * Math.cos(S.geo[0] * k)) * 6371000,
    b = BLIST().sort((a, c) => d(a) - d(c))[0];
  if (b && d(b) < 700) { if (!quiet) toast(tx("map.youreNear", { name: bname(b) })); moveTo(b, true); }
  else { const h = store.get("at", "HG") || "HG"; if (S.at !== h && D.b[h]) moveTo(h); else render(); }
};
let foundLate = null; // where you are, if that was only known during the tour: it counts afterwards
const locate = (quiet) => {
  if (!navigator.geolocation) return toast(tx("location.cant"));
  navigator.geolocation.getCurrentPosition((p) => {
    if (store.trial) foundLate = () => youAre(p, quiet);
    else youAre(p, quiet);
  }, () => { if (!quiet) toast(tx("location.denied")); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
};

/* ---- Details: one panel for a place, a classroom or a dish ---- */
const fact = (i, t) => `<li>${ic(i)}<span>${t}</span></li>`;
const saveBtn = (key, name) => `<button class="btn ghost" type="button" data-save="${esc(key)}" data-word aria-pressed="${favs.has(key)}" aria-label="${tx("common.saveName", { name: esc(name) })}">${ic("heart")}<span>${favs.has(key) ? tx("page.saved") : "Save"}</span></button>`;
const route = (b) => `<a class="btn dir" href="${mapsTo(b)}" target="_blank" rel="noopener">${ic("go")}${tx("map.directions")}</a>`;
const bigPic = (src, fb, alt, cap) => src ? `<figure class="big">${img(src, fb, "", true).replace('alt=""', `alt="${esc(alt)}"`)}<figcaption>${cap}</figcaption></figure>` : "";
// The value of a line at minute t, on the straight line between its two nearest points
const lcAt = (P, t) => {
  const j = P.findIndex(([m]) => m >= t); if (j < 0) return null;
  const [m1, v1] = P[j]; if (m1 === t) return v1; if (!j) return null;
  const [m0, v0] = P[j - 1]; return v0 + (v1 - v0) * (t - m0) / (m1 - m0);
};
// The part of a line from a to b, with a point exactly at both ends, so it never stops short
const lcPart = (P, a, b) => {
  const ends = [a, b].map((t) => [t, lcAt(P, t)]).filter(([, v]) => v != null);
  return [...P.filter(([t]) => t > a && t < b), ...ends].sort((x, y) => x[0] - y[0]).filter(([t], i, L) => !i || t !== L[i - 1][0]);
};
/* The day as a line (.chart): solid and full color up to o.meas (now; past days: all of it), after that dashed
   with a lighter area (o.word, o.next: their names in the legend). o.cut: a marker at now, or at the time in the Today control.
   o.usual: the usual level, muted. */
const LCW = 600, LCH = 240;
const lchart = (pts, o) => {
  const P = pts.filter(([, v]) => v != null), U = (o.usual || []).filter(([, v]) => v != null);
  if (P.length < 2) return `<div class="chart"><p class="none-yet-s">${o.none || tx("trends.noCounts")}</p></div>`;
  const x0 = Math.min(o.cut, P[0][0], ...U.slice(0, 1).map((p) => p[0])), x1 = Math.max(o.cut, P.at(-1)[0], ...U.slice(-1).map((p) => p[0]));
  const X = (t) => (t - x0) / (x1 - x0) * LCW, Y = (v) => LCH - v / 100 * (LCH - 12), pc = (t) => (t - x0) / (x1 - x0) * 100, xc = X(o.cut);
  const xy = (Q) => Q.map(([t, v]) => `${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join(" "), line = (Q, cls) => Q.length > 1 ? `<polyline class="${cls}" points="${xy(Q)}"/>` : "";
  const area = (Q, cls) => Q.length > 1 ? `<polygon class="${cls}" points="${X(Q[0][0]).toFixed(1)},${LCH} ${xy(Q)} ${X(Q.at(-1)[0]).toFixed(1)},${LCH}"/>` : "";
  const m = Math.min(x1, Math.max(x0, o.meas ?? x0)), past = lcPart(P, x0, m), next = lcPart(P, m, x1), dot = lcAt(P, o.cut);
  const was = lcPart(U, x0, m); // after now the usual level is the forecast itself
  const svg = `<svg viewBox="0 0 ${LCW} ${LCH}" preserveAspectRatio="none" role="img" aria-label="${esc(past.length > 1 && next.length > 1 ? tx("trends.chartParts", { label: o.label, time: hm(m) }) : o.label)}">
    ${[0, 25, 50, 75, 100].map((v) => `<line class="gl" x1="0" x2="${LCW}" y1="${Y(v)}" y2="${Y(v)}"/>`).join("")}${line(was, "us")}
    ${area(past, "ar")}${area(next, "ar fc")}${line(past, "ln")}${line(next, "ln fc")}
    <line class="cutl" x1="${xc}" x2="${xc}" y1="0" y2="${LCH}"/></svg>`;
  const end = (p) => p < 4 ? " a" : p > 96 ? " z" : "", tick = (t, cls, s) => `<span class="${cls}${end(pc(t))}" style="left:${pc(t).toFixed(2)}%">${s}</span>`;
  const hours = []; for (let h = Math.ceil(x0 / 60); h * 60 <= x1; h++) if (h % 2 && Math.abs(h * 60 - o.cut) >= 75) hours.push(tick(h * 60, "", String(h).padStart(2, "0")));
  const key = [
    o.word && past.length > 1 ? `<span><i class="swa day"></i>${o.word}</span>` : "",
    next.length > 1 ? `<span><i class="swa day fc"></i>${o.next || tx("full.forecast")}</span>` : "",
    was.length > 1 ? `<span><i class="swa us"></i>${tx("full.usuallyTitle")}</span>` : ""
  ].join("");
  return `<div class="chart"><div class="plot">${svg}<span class="ya" style="top:${Y(100) / LCH * 100}%">100%</span><span class="ya" style="top:${Y(50) / LCH * 100}%">50%</span>
    ${dot == null ? "" : `<i class="cutd" style="left:${pc(o.cut).toFixed(2)}%;top:${(Y(dot) / LCH * 100).toFixed(2)}%"></i>`}</div>
    <div class="ax">${hours.join("")}${tick(o.cut, "cg", hm(o.cut))}</div><div class="lgd">${key}</div></div>`;
};
const gk = (i, t, s) => `<li><span class="sic gr">${ic(i)}</span><div><b>${t}</b>${s ? `<small>${s}</small>` : ""}</div></li>`;
// The buttons at the bottom of a popup: they stay in place while the .pd above them scrolls
const pfoot = (b, key, name, kind) => `<div class="pfoot"><a class="btn main" href="#map-${kind}-${b}" data-act="showmap">${ic("map")}${tx("common.onMap")}</a><a class="btn dir" href="${mapsTo(b)}" target="_blank" rel="noopener">${ic("go")}${tx("map.directions")}</a>${key ? heart(key, name, "sq") : ""}</div>`;
// The graph in a study place's popup: the same as on the Trends page, for one place
const placeChart = (s, T, C, U) => {
  const isT = isToday() && S.tday === WD, live = isT && full(s, NOW) != null && NOW > OPEN && NOW < CLOSE;
  const pts = [...T.map((t, j) => [t, C[j]]).filter(([t]) => t !== NOW || !live), ...(live ? [[NOW, full(s, NOW)]] : [])].sort((a, b) => a[0] - b[0]);
  const was = counted(S.date, s);
  return lchart(pts, {
    meas: isT ? NOW : isPast(S.date) ? CLOSE : null,
    cut: cutTime(),
    usual: isT || was ? T.map((t, j) => [t, U[j]]) : null,
    word: isT ? tx("day.todayTitle") : was ? tx("full.measured") : tx("full.usuallyTitle"),
    label: tx("place.howFull")
  });
};
// Classroom popups: the study places in the same building, at the time the classrooms are shown for (closed ones last)
const placesIn = (b, t, d) => {
  const date = D.days[d];
  const L = D.spaces.filter((s) => s.b === b && ofUni(s)).map((s) => { const c = closedAt(s, t, date); return { s, c, p: c ? null : levelOn(s, t, d, date) }; });
  L.sort((x, y) => !!x.c - !!y.c || (x.p ?? 200) - (y.p ?? 200) || y.s.s - x.s.s);
  const li = ({ s, c, p }) => {
    const tone = tone3(p), txt = c ? closedShort(c) : p != null ? tx("full.percent", { n: p }) : s.s ? tx("common.seats", { n: s.s }) : tx("full.noCount");
    return `<li><i class="dot ${tone}"></i><a href="#place-${s.i}">${esc(s.name)}</a><small>${tx("way.same")}</small><em class="${tone}">${txt}</em>${c ? "" : closing("place", s.i)}</li>`;
  };
  return L.length ? `<h3 class="gkh">${tx("place.inBuilding")}</h3><ul class="rlist">${L.map(li).join("")}</ul>` : "";
};
/* ---- "When it's on" in a dish's popup (dish-when.js): what the published menus say is a fact, the rest is marked as a prediction ---- */
const dayText = (date, o = { weekday: "short", day: "numeric", month: "short" }) => dateText(new Date(`${date}T12:00`), o);
const shortDay = (date) => dayText(date, { day: "numeric", month: "short" });
const daysTo = (date) => Math.round((new Date(`${date}T12:00`) - new Date(`${todayIso()}T12:00`)) / 864e5);
const agoText = (date) => {
  const n = -daysTo(date);
  return n <= 0 ? relDay(date) : n === 1 ? tx("day.yesterday") : n < 14 ? tx("day.daysAgo", { n }) : tx("day.weeksAgo", { n: Math.round(n / 7) });
};
const relDay = (date) => ({ 0: tx("day.todayTitle"), 1: tx("day.tomorrow") })[daysTo(date)] || dayText(date);
const everyText = ({ every, daily }) => (!every ? tx("when.early") : every > 1 ? tx("when.weeks", { n: every }) : daily ? tx("when.weekMost") : tx("when.week"));
// "Not again this or next week": the weeks from the day of the popup on whose menus are out and don't have it
const notText = (m, date) => {
  const day = (n) => iso(new Date(+new Date(`${todayIso()}T12:00`) + n * 864e5)), later = date && wkOf(date) > wkOf(todayIso());
  const [now, next] = [0, 7].map((n) => RAW.plan.isOut(m.id, day(n)) && !(later && !n));
  return tx(`when.${now || next ? `${date ? "notAgain" : "not"}${now && next ? "Both" : now ? "This" : "Next"}` : "unknown"}`);
};
const wkOf = (date) => weekDates(date)[0];
function nextHtml(w, m, date) {
  if (w.next) return `<b>${relDay(w.next)}</b><span class="wtag fact">${ic("check")}${tx("when.onMenu")}</span>`;
  if (w.due) return `<b>${tx("when.weekOf", { day: shortDay(w.due) })}</b><span class="wtag guess">${ic("spark")}${tx("page.predict")}</span>`;
  return `<b>${notText(m, date)}</b>`;
}
function whenNote(w, m, date) {
  if (w.next) return "";
  const later = tx("when.laterMenus");
  if (!w.due) return sentences(later, tx(w.every ? "when.notBack" : "when.tooRare"));
  return sentences(notText(m, date), later, tx("when.guess", { n: w.times, day: shortDay(RAW.plan.since) }));
}
function dishWhenHtml(d) {
  const m = D.mensas[d.m], { plan } = RAW; if (!RAW.hist || !plan.since) return "";
  const date = d.pred ? null : D.days[d.i];
  const w = dishWhen({
    days: plan.dates(m.id, (key) => mensa.sameDish(key, d.key)),
    date, today: todayIso(), open: (week) => plan.opens(m.id, week), isOut: (week) => plan.isOut(m.id, week)
  });
  const last = w.last ? `<b>${agoText(w.last)}</b><small class="wsub">${dayText(w.last)}</small>` : `<b>${tx("when.first")}</b><small class="wsub">${tx("when.since", { day: shortDay(plan.since) })}</small>`,
    note = whenNote(w, m, date);
  return `<h3 class="gkh">${tx("when.title", { name: esc(m.n) })}</h3><div class="tcard"><div class="when"><div><small>${tx("when.next")}</small>${nextHtml(w, m, date)}</div><div><small>${tx("when.last")}</small>${last}</div><div><small>${tx("when.every")}</small><b>${everyText(w)}</b></div></div>${note ? `<p class="xs">${note}</p>` : ""}</div>`;
}
// The history comes after the page: a popup that is already open gets its panel then
const showDishWhen = () => { const el = $("#dwhen"), id = sheet.dataset.dish, d = id && dishAt(id); if (el && d) el.innerHTML = dishWhenHtml(d); };

// What the share buttons share (js/share.js): { title, text, link }. The text is the name and where it is, never how full it is now
const inBuilding = (name, b) => { const n = bname(b), code = n.endsWith(b) ? "" : ` (${b})`; return n === name ? name + code : joined(name, n + code); };
const sharing = {
  place: (s) => ({ title: s.name, text: inBuilding(joined(s.name, s.uni === "eth" && s.name !== s.t ? s.t : ""), s.b), link: placeLink(s) }),
  room: (r) => ({ title: rname(r), text: inBuilding(`${tx("rooms.room")} ${rname(r)}`, r.b), link: roomLink(r) }),
  building: (b) => ({ title: bname(b), text: `${tx("page.rooms")}: ${inBuilding(bname(b), b)}`, link: `bld-${b}` }),
  mensa: (m) => ({ title: m.n, text: inBuilding(m.n, m.b), link: mensaLink(m) }),
  // The price for students, whatever price is chosen in Settings: that one is about who shares
  dish(d) {
    const m = D.mensas[d.m], date = D.days[d.i], price = d.p?.[0], day = dayText(date);
    const cost = price == null ? "" : `${tx("share.price", { price: price.toFixed(2) })}${d.w ? ` ${tx("mensa.per", { amount: d.w })}` : ""}`;
    return { title: d.n, text: joined(d.n, `${m.n} (${m.b})`, d.pred ? `${day} (${tx("page.predict")})` : day, cost), link: dishLink(d, m, date, D.dishes) };
  },
  // A card on the map: the only place or mensa in the building, else the building with all of them
  card(b) {
    const L = S.mapk === "rooms" ? [] : inB(S.mapk, b);
    if (L.length === 1) return S.mapk === "mensa" ? sharing.mensa(L[0]) : sharing.place(L[0]);
    return { title: spotName(b), text: `${MDOCK[S.mapk][0]}: ${inBuilding(spotName(b), b)}`, link: `map-${S.mapk}-${b}` };
  },
};
const DETAIL = {
  place(i) {
    const s = D.spaces[i];
    if (!s) return "";
    const now = isNow(S.t), at = (o) => (now ? o.pct : full(o, S.t)), c = closedAt(s), p = at(s), was = now ? full(s, NS * 30 - 30) : null, times = [];
    for (let t = 420; t <= 1320; t += 30) times.push(t);
    const levels = times.map((t) => full(s, t)), usualLevels = times.map((t) => usual(s, t, S.tday, viewDate())),
      also = closedLast(placesInTime(D.spaces.filter((o) => o !== s && ofUni(o)), (a, b) => metres(s.b, a.b) - metres(s.b, b.b) || (at(a) ?? 200) - (at(b) ?? 200)), closedAt, () => 0).slice(0, 4);
    let best = null;
    times.forEach((t, j) => {
      const v = usualLevels[j] ?? levels[j];
      if (v != null && t >= Math.max(480, isToday() ? NOW : 0) && t <= 1260 && (!best || v < best[1])) best = [t, v];
    });
    const later = usual(s, NOW + 30),
      note = !now || s.est
        ? `${!now && counted(S.date) ? tx("full.measured") : tx("full.usuallyTitle")} ${dayLab(S.date)}, ${hm(S.t)}`
        : p == null || later == null
        ? ""
        : later > p + 3
        ? tx("place.filling", { n: Math.round(later - p) })
        : later < p - 3
        ? tx("place.emptying", { n: Math.round(p - later) })
        : tx("place.steady");
    const hours = s.hours.filter((h) => !/24-hour/i.test(h)), w = near(s.b), thatDay = lineHours(s, viewDate()),
      extraHours = [...(thatDay ? [`${dayLab(viewDate())}: ${tx("time.span", { from: hm(thatDay[0]), to: hm(thatDay[1]) })}`] : []), ...(S.exam === "off" || s.n
        ? []
        : examLines(RAW.examHours, viewDate(), s).map(examLineText))];
    return `${shareButton(sharing.place(s))}<div class="pd"><div class="xph">${spic(s, true)}<span class="wpill">${ic("walk")}${esc(w)}</span></div>
      <div class="pdh"><h2 id="st" tabindex="-1">${esc(s.name)}</h2>${s.u ? `<a class="btn web" href="${esc(s.u)}" target="_blank" rel="noopener">${ic("globe")}<span>${tx("common.website")}</span></a>` : ""}</div><p class="xs">${esc(s.sub || s.b)} · ${esc(bname(s.b))}</p>
      ${c ? "" : closing("place", s.i, "both")}${c ? "" : holidayText("study", s.uni, viewDate(), s.u)}
      ${c ? `<div class="xshut">${shutTag(c)}${s.s ? `<span>${tx("common.seats", { n: s.s })}</span>` : ""}${opensLine(c)}</div>` : p == null ? `<div class="big3 n"><b>${s.s ? tx("common.seats", { n: s.s }) : tx("place.notCounted")}</b></div><p class="xs">${sentences(tx(!now ? "place.noUsual" : s.uni === "uzh" && s.t === "Zentralbibliothek" ? "place.zbNone" : "place.nobodyCounts"), now && usual(s, NOW) != null && tx("place.usualNow", { n: usual(s, NOW) }))}</p>`
        : `<div class="big3 ${tone3(p)}"><b>${tx("trends.percentFree", { n: 100 - p })}</b><small>${note}</small></div><div class="xbar ${tone3(p)}">${meter(p)}</div><p class="xs">${sentences(s.s && tx("place.seatsFree", { n: Math.round(s.s * (1 - p / 100)), of: s.s }), was != null && tx("place.was", { n: was, time: hm(NS * 30 - 30) }))}</p>`}
      ${saidSpot("note", s.key)}
      ${!c?.to && (levels.some((v) => v != null) || usualLevels.some((v) => v != null)) ? `<div class="tcard"><div class="tch"><b>${tx("place.trend", { when: isToday() ? tx("day.today") : dayWord(S.tday) })}</b>${best ? `<small>${tx("place.bestTime", { time: hm(best[0]) })}</small>` : ""}</div>${placeChart(s, times, levels, usualLevels)}</div>` : ""}
      ${saidSpot("box", s.key)}
      <h3 class="gkh">${tx("place.goodToKnow")}</h3><ul class="gk">${gk("clock", c ? closedShort(c) : tx("place.hours"), hours.length ? [...hours.map(hoursText), ...extraHours].map(esc).join("<br>") + (s.n ? `<br>${tx("place.withCard")}` : "") : [...extraHours.map(esc), tx("place.onItsPage")].join("<br>"))}${s.s ? gk("chair", tx("common.seats", { n: s.s }), "") : ""}${s.q.filter((q) => FEAT[q]).map((q) => gk(FEAT[q][0], FEAT[q][1], "")).join("")}</ul>
      ${also.length ? `<h3 class="gkh">${tx("place.closeTo")}</h3><ul class="rlist">${also.map((x) => [x, closedAt(x) ? null : at(x), closedAt(x)]).map(([x, xp, xc]) => `<li><i class="dot ${tone3(xp)}"></i><a href="#place-${x.i}">${esc(x.name)}</a><small>${esc(near(x.b))}</small><em class="${tone3(xp)}">${xc ? closedShort(xc) : xp == null ? (x.s ? tx("common.seats", { n: x.s }) : "") : tx("trends.percentFree", { n: 100 - xp })}</em>${xc ? "" : closing("place", x.i)}</li>`).join("")}</ul>` : ""}
      </div>${pfoot(s.b, s.key, s.name, "study")}`;
  },
  room(i) {
    const r = D.rooms[i];
    if (!r) return "";
    const c = roomsShut(r.b), d = S.day, t = roomT(), live = S.auto && roomsToday(), on = `${DAYNAMES[d]}, ${hm(t)}`,
      until = freeTo(r, t, d), freeAgain = freeFrom(r, t, d),
      more = D.rooms.filter((o) => o !== r && o.b === r.b).map((o) => [o, freeTo(o, t, d)]).filter((x) => x[1] - t >= 30).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return `${shareButton(sharing.room(r))}<div class="pd"><div class="xph">${bpic(r.b)}<span class="wpill">${ic("walk")}${esc(near(r.b))}</span></div>
      <div class="pdh"><h2 id="st" tabindex="-1">${esc(rname(r))}</h2>${r.link ? `<a class="btn web" href="${esc(r.link)}" target="_blank" rel="noopener">${ic("globe")}<span>${tx("common.website")}</span></a>` : ""}</div><p class="xs">${r.type === "lecture" ? tx("filter.lecture") : r.type === "seminar" ? tx("filter.seminar") : tx("rooms.room")} · ${esc(bname(r.b))}</p>
      ${c ? "" : holidayText("rooms", r.uni, D.days[d], r.link)}
      ${c ? `<div class="xshut">${shutTag(c)}${opensLine(c)}</div>` : `<div class="big3 ${until ? "g" : "r"}"><b>${until ? (until >= CLOSE ? tx("rooms.freeAllDayTitle") : tx("rooms.freeUntilTitle", { time: hm(until) })) : freeAgain ? tx("rooms.bookedUntil", { time: hm(freeAgain) }) : tx(live ? "rooms.bookedToday" : "rooms.bookedThatDay")}</b><small>${!live ? on : until ? tx("rooms.fromNow", { time: dur(until - t) }) : freeAgain ? tx("rooms.freeAgain", { time: hm(freeAgain) }) : ""}</small></div>`}
      <p class="xs">${r.s ? `${tx("rooms.seatsSentence", { n: r.s })} ` : ""}${r.flex ? tx("rooms.tables") : ""}</p>${saidSpot("note", r.key)}
      <div class="tcard"><div class="tch"><b>${D.days.includes(todayIso()) ? tx("day.thisWeek") : tx("day.week", { n: weekNo(D.days[0]) })}</b></div><div class="week">${ticks}${D.days.map((date, k) => roomsShut(r.b, date, false) ? `<b>${DAYS3[k]}</b><span class="day shutday">${roomsShut(r.b, date, false).word || tx("closed.word")}</span>` : `<b>${DAYS3[k]}</b><span>${bar(r, k, date === todayIso() ? NOW : null).replace(/class=""/g, 'class="now"')}<span class="vh">${tx("rooms.freeTimes", { times: pieces(r, k).filter((p) => p[2]).map(([a, b]) => tx("time.span", { from: hm(a), to: hm(b) })).join(", ") || tx("rooms.never") })}</span></span>`).join("")}</div><p class="key2"><span><i class="td"></i>${tx("rooms.keyFree")}</span><span><i></i>${tx("rooms.keyBooked")}</span></p></div>
      ${saidSpot("box", r.key)}
      ${more.length && !c ? `<h3 class="gkh">${live ? tx("rooms.alsoNow", { b: r.b }) : tx("rooms.alsoOn", { b: r.b, when: tx("day.on", { day: DAYNAMES[d] }) })}</h3><ul class="rlist">${more.map(([o, x]) => `<li><i class="dot g"></i><a href="#room-${o.i}">${esc(rname(o))}</a><small>${o.s ? tx("common.seats", { n: o.s }) : ""}</small><em>${tx("rooms.freeUntil", { time: hm(x) })}</em></li>`).join("")}</ul>` : ""}
      ${placesIn(r.b, t, d)}</div>${pfoot(r.b, r.key, rname(r), "rooms")}`;
  },
  bld(b) {
    if (!D.b[b]) return "";
    const c = roomsShut(b, D.days[S.day]), d = S.day, t = S.from,
      rooms = D.rooms.filter((r) => r.b === b && ofUni(r)).map((r) => [r, freeTo(r, t, d)]).sort((x, y) => (y[1] - t >= 30) - (x[1] - t >= 30) || y[1] - x[1] || y[0].s - x[0].s);
    const free = rooms.filter(([, e]) => e - t >= 30).length, share = rooms.length ? free / rooms.length * 100 : 0,
      tone = free === 0 ? "r" : share < 25 ? "a" : "g", when = `${roomsToday() ? tx("day.todayTitle") : DAYNAMES[d]}, ${hm(t)}`;
    return `${shareButton(sharing.building(b))}<div class="pd"><div class="xph">${bpic(b)}<span class="wpill">${ic("walk")}${esc(near(b))}</span></div>
      <div class="pdh"><h2 id="st" tabindex="-1">${esc(bname(b))}</h2></div><p class="xs">${esc(b)} · ${esc(D.b[b].c)} · ${D.b[b].u === "uzh" ? "UZH" : "ETH"}</p>${outsideLine(b)}
      ${c ? "" : holidayText("rooms", D.b[b].u, D.days[d])}
      ${c ? `<div class="xshut">${shutTag(c)}${opensLine(c)}</div>` : `<div class="big3 ${tone}"><b>${tx("map.nOfFree", { n: free, of: rooms.length })}</b><small>${esc(when)}</small></div><div class="xbar ${tone}">${meter(share, 1).replace("meter g", `meter ${tone}`)}</div><p class="xs">${tx("rooms.freeMeans", { time: hm(t) })}</p>`}
      <h3 class="gkh">${tx("page.rooms")}</h3><ul class="rlist rl2">${rooms.map(([r, e]) => roomTile(r, e, t, d, c)).join("") || `<li class="none">${tx("rooms.noneListed")}</li>`}</ul>
      ${placesIn(b, t, d)}</div>${pfoot(b, "", bname(b), "rooms")}`;
  },
  dish(i) {
    const d = dishAt(i);
    if (!d) return "";
    const m = D.mensas[d.m], h = m.hd[d.i],
      rest = closedLast(D.dishes.filter((o) => o !== d && o.i === d.i && o.m === d.m && o.meal === d.meal && fits(o)), unsure, () => 0).slice(0, 8),
      mine = me(d), id = d.id, everyone = score(d);
    return `${shareButton(sharing.dish(d))}<div class="pd dd"><div class="xph">${d.pic ? `<img src="${esc(d.pic)}" alt="${tx("dish.photo", { name: esc(d.n) })}">` : `<span class="nopic">${ic("fork")}</span>`}<span class="wpill">${ic("walk")}${esc(near(m.b))}</span></div>
      <div class="pdh"><h2 id="st" tabindex="-1">${esc(d.n)}</h2></div>
      <div class="dmeta">${dtags(d)}${mlink(m)}${d.l ? `<span class="cnt">${esc(d.l)}</span>` : ""}${hiddenTag(d)}${dishClosing(d, "both")}</div>
      <p class="xs">${DAYNAMES[d.i]}, ${tx(d.meal === "dinner" ? "mensa.dinnerLow" : "mensa.lunchLow")}${h ? ` ${hm(h[0])}–${hm(h[1])}` : ""}</p>
      ${h ? holidayText("mensa", m.u, D.days[d.i], m.link) : ""}
      ${d.d && d.d.length > 2 ? `<p class="ddesc">${esc(d.d)}</p>` : ""}
      <div class="fo">${dprice(d)}${rate2(d)}</div>
      <div class="tcard"><div class="tch"><b>${tx("mensa.yourRating")}</b><small>${everyone?.n ? tx("dish.average", { stars: everyone.v.toFixed(1), n: everyone.n }) : tx("dish.synced")}</small></div>${starBtns(mine.r, (n) => `data-drate="${n}" data-dish="${esc(id)}"`)}<p class="xs">${mine.r ? sentence(`${STARWORD[mine.r]}, ${mine.rScope === "here" ? tx("dish.onlyAt", { name: esc(m.n) }) : tx("dish.everywhere")}${mine.from ? ` (${tx("dish.fromOther", { name: esc(mine.from) })})` : ""}`) : tx("dish.tapStar")}</p></div>
      ${d.p?.some((x) => x != null) ? `<h3 class="gkh">${tx("dish.price")}${d.w ? ` ${tx("mensa.per", { amount: esc(d.w) })}` : ""}</h3><div class="prc">${PRICEGROUPS.map((g, j) => d.p[j] == null ? "" : `<div${j === S.pg ? ' class="on"' : ""}><small>${j === S.pg ? tx("dish.yourGroup", { group: g }) : g}</small><b>${d.p[j].toFixed(2)}</b></div>`).join("")}</div>` : ""}
      <div id="dwhen">${dishWhenHtml(d)}</div>
      <h3 class="gkh">${tx("place.goodToKnow")}</h3><ul class="gk">${gk("clock", atStart(joined(DAYNAMES[d.i], tx(d.meal === "dinner" ? "mensa.dinnerLow" : "mensa.lunchLow"))), h ? tx("dish.serves", { name: esc(m.n), from: hm(h[0]), to: hm(h[1]) }) : tx("hours.closedThatDay"))}${d.raw.orig ? gk("leaf", tx("dish.origin"), esc(d.raw.orig)) : ""}${d.raw.allerg?.length ? gk("list", tx("dish.allergens"), joined(sayNames(d.raw.allerg).map(esc))) : ""}${m.link ? `<li><span class="sic gr">${ic("globe")}</span><div><b><a class="where" href="${esc(m.link)}" target="_blank" rel="noopener">${tx("dish.ownPage", { name: esc(m.n) })}</a></b></div></li>` : ""}</ul>
      ${rest.length ? `<h3 class="gkh">${tx("dish.more", { name: esc(m.n) })}</h3><ul class="rlist">${rest.map((o) => `<li><i class="dot" style="background:${MTAG[o.tags[0]]?.[1] || "var(--text-muted)"}"></i><a href="#dish-${o.id}">${esc(o.n)}</a><small>${algTag(o) || (o.l ? esc(o.l) : "")}</small><em>${price(o) ? `CHF ${price(o)}` : ""}</em></li>`).join("")}</ul>` : ""}
      </div><div class="pfoot"><a class="btn main" href="#map-mensa-${m.b}" data-mfirst="${m.i}" data-act="showmap" data-k="mensa" data-b="${m.b}">${ic("map")}${tx("common.onMap")}</a><a class="btn dir" href="${mapsTo(m.b)}" target="_blank" rel="noopener">${ic("go")}${tx("map.directions")}</a><button class="heart sq" type="button" data-dfav="${esc(id)}" aria-pressed="${mine.fav}" aria-label="${tx("mensa.heart", { name: esc(d.n) })}">${ic("heart")}</button></div>`;
  },
};

DETAIL.truck = trucks.popupHtml;
DETAIL.out = (n) => outLayer?.popup(n) || "";

/* ---- Search: places, classrooms, dishes, mensas, food trucks and buildings in one field ---- */
const plainText = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""), tight = (s) => plainText(s).replace(/[^a-z0-9]/g, "");
let INDEX = [];
// The right side of a result: its value in the colour of its level, under a Closed badge when the place is closed
const hitEnd = (text, tone = "", shut = null) => `<em${tone ? ` class="${tone}"` : ""}>${shut ? shutTag({ word: shut.word }) : ""}${text ? `<span>${esc(text)}</span>` : ""}</em>`;
const placeEnd = (s) => { const p = pctAt(s), c = closedAt(s); return c ? hitEnd(untilText(c), "", c) : hitEnd(p == null ? "" : tx(s.est && isNow(S.t) ? "offline.usually" : "full.percent", { n: p }), tone3(p)); };
const roomEnd = (r) => {
  const e = freeTo(r, roomT(), S.day), c = roomsShut(r.b);
  return c ? hitEnd(untilText(c), "", c) : hitEnd(e ? tx("rooms.freeUntilTitle", { time: hm(e) }) : tx("rooms.keyBooked"), e ? "g" : "r");
};
const mensaEnd = (m) => { const c = mensaShut(m); return hitEnd(c?.to ? untilText(c) : near(m.b), "", c); };
const index = () => {
  INDEX = [
  ...D.spaces.map((s) => ({
    h: `#place-${s.i}`, n: s.name,
    s: tx("search.place", { name: s.photo ? s.sub : bname(s.b) }),
    e: () => placeEnd(s), soon: () => closing("place", s.i), img: s.pic || render3(s.b), fb: modelOf(s.b), b: s.b, u: s.uni,
    w: `${s.name} ${s.t} ${s.b} ${D.b[s.b].n} ${/UB |Biblio|Library|MathBib/.test(s.t + s.d) ? "library Bibliothek" : ""}`,
    r: 3
  })),
  ...[...new Map([...D.mensas.filter((m) => m.meal !== S.meal), ...D.mensas.filter((m) => m.meal === S.meal)].map((m) => [m.n, m])).values()].map((m) => ({
    h: `#map-mensa-${m.b}`, n: m.n,
    s: `${tx("page.mensa")}${m.hd[S.md] ? `, ${tx("time.span", { from: hm(m.hd[S.md][0]), to: hm(m.hd[S.md][1]) })}` : ""}`,
    e: () => mensaEnd(m), soon: () => closing("mensa", m.i), ic: "fork", b: m.b, u: m.u, w: `${m.n} mensa ${m.b}`, r: 4
  })),
  ...D.dishes.filter((d) => d.i === S.md).map((d) => ({
    h: `#dish-${d.id}`, dish: d, n: d.n,
    s: [D.mensas[d.m].n, d.d].filter(Boolean).join(", "),
    e: () => hitEnd(price(d) && `CHF ${price(d)}`),
    img: d.pic, ic: "fork", b: D.mensas[d.m].b, u: D.mensas[d.m].u,
    w: `${d.n} ${d.d} ${d.tags.map((k) => mensa.TAG_LABEL[k]).join(" ")}`,
    r: 2
  })),
  ...trucks.searchEntries(hitEnd),
  ...D.rooms.map((r) => ({ h: `#room-${r.i}`, n: rname(r), s: `${tx("rooms.room")}${r.s ? `, ${tx("common.seats", { n: r.s })}` : ""}`, e: () => roomEnd(r), ic: "board", b: r.b, u: r.uni, w: rname(r), r: 1 })),
  ...[...new Set([...D.spaces, ...D.rooms].map((x) => x.b))].map((b) => ({
    h: `#map-study-${b}`, n: btitle(b), s: tx("search.building", { campus: D.b[b].c }), e: () => hitEnd(near(b)), img: render3(b), ic: "pin", b, u: D.b[b].u,
    k: tight(b),
    w: `${b} ${bname(b)} ${b === "HG" || b === "KOL" ? "Hauptgebäude" : ""}`,
    r: 0
  })),
].map((x) => ({ ...x, a: tight(x.n), p: plainText(x.n), t: plainText(x.w), c: tight(x.w) }));
};
// The filters can change after the index was made. Dishes that aren't sure come after everything else
const shows = (x) => !x.dish || fits(x.dish), later = (x) => !!x.dish && unsure(x.dish);
const lookUp = (q) => {
  const t = tight(q), W = plainText(q).split(/[^a-z0-9]+/).filter(Boolean); if (!t) return [];
  const all = (text) => W.every((w) => new RegExp(`(^|[^a-z0-9])${w}`).test(text));
  const found = INDEX.filter((x) => !S.uni || x.u === S.uni || x.u === "both").map((x) => {
    const v = x.a === t || x.k === t ? 100 : x.a.startsWith(t) ? 70 : all(x.p) ? 55 : all(x.t) ? 35 : t.length > 2 && x.c.includes(t) ? 15 : 0;
    return [x, v && v + x.r];
  })
    .filter((x) => x[1] && shows(x[0]));
  return closedLast(found, (x) => later(x[0]), (a, b) => b[1] - a[1] || dist(a[0].b) - dist(b[0].b)).slice(0, 8).map((x) => x[0]);
};
// The full-screen search before you type: what you opened last, then what is open and has room near you
const hitKey = (x) => `${x.h.split("-")[0]}|${x.n}`; // the numbers in the links change with the data, the names don't
const recent = () => (store.get("recent", []) || []).map((k) => INDEX.find((x) => hitKey(x) === k)).filter((x) => x && shows(x)).slice(0, 3);
const remember = (x) => store.set("recent", [hitKey(x), ...(store.get("recent", []) || []).filter((k) => k !== hitKey(x))].slice(0, 6));
const closest = (L, n) => L.filter(ofUni).sort((a, b) => dist(a.b) - dist(b.b)).slice(0, n);
const ideas = () => {
  const hit = (type) => (x) => INDEX.find((y) => y.h === `#${type}-${x.i}`);
  const last = recent(), room = D.spaces.filter((s) => ofUni(s) && !closedAt(s) && pctAt(s) != null && pctAt(s) < 80), places = placesInTime(room, (a, b) => dist(a.b) - dist(b.b)).slice(0, 4);
  const rooms = closest(D.rooms.filter((r) => !roomsShut(r.b) && freeTo(r, roomT(), S.day)), 3);
  return [[tx("search.last"), last], [tx("search.places"), places.map(hit("place"))], [tx("search.rooms"), rooms.map(hit("room"))]]
    .map(([title, L]) => [title, L.filter((x) => x && (L === last || !last.includes(x)))]).filter(([, L]) => L.length);
};
// The field sits in the header picture; from the menu it floats over the page, and on a phone it fills the screen
const ask = $("#ask"), q = $("#q"), hits = $("#hits"); let found = [], on = -1;
const askFull = () => { ask.classList.add("full"); document.body.classList.add("asking"); fitHits(); showHits(); };
const unfloat = () => {
  ask.classList.remove("full"); document.body.classList.remove("asking");
  if (ask.classList.contains("float")) { ask.classList.remove("float"); $("#askhome").append(ask); }
};
// The list ends above the edge of the window (phone: above the tab bar or the keyboard) and scrolls inside
const fitHits = () => {
  const view = visualViewport?.height || innerHeight;
  ask.style.setProperty("--kb", `${Math.max(0, Math.round(document.documentElement.clientHeight - view))}px`);
  if (ask.classList.contains("full")) return;
  const r = ask.getBoundingClientRect(), edge = smallMap() ? 100 : 16, want = 330, room = view - r.bottom - 10 - edge;
  const up = ask.classList.contains("float") || room >= want ? 0 : Math.max(0, Math.min(want - room, r.top - 84));
  if (up) scrollBy(0, up); hits.style.maxHeight = `${Math.round(Math.max(180, Math.min(430, room + up)))}px`;
};
const hitRow = (x, i) => `<li role="option" id="hit${i}" data-hit="${i}" aria-selected="${i === on}">${x.img ? img(x.img, x.fb, "", true, 48, 48) : `<span class="ic">${ic(x.ic)}</span>`}<span class="ht"><b>${esc(x.n)}</b><small>${esc(x.s)}</small>${x.dish ? algTag(x.dish) : x.truck ? noAllergens() : ""}${x.soon?.() || ""}</span>${x.e()}</li>`;
const showHits = () => {
  const typed = !!tight(q.value), groups = typed ? [["", lookUp(q.value)]] : ask.classList.contains("full") ? ideas() : [], was = !hits.hidden;
  found = groups.flatMap(([, L]) => L); on = typed && found.length ? 0 : -1; let i = 0;
  hits.hidden = !typed && !found.length; q.setAttribute("aria-expanded", !hits.hidden); if (!hits.hidden && !was) fitHits();
  hits.innerHTML = groups.map(([title, L]) => (title ? `<li class="hg" role="presentation">${title}</li>` : "") + L.map((x) => hitRow(x, i++)).join("")).join("") || `<li class="none" role="option" aria-disabled="true">${tx("search.nothing")}</li>`;
  paintClosing(hits); mark();
};
const mark = () => {
  $$("[data-hit]", hits).forEach((li, i) => li.setAttribute("aria-selected", i === on));
  on >= 0 && !hits.hidden ? q.setAttribute("aria-activedescendant", `hit${on}`) : q.removeAttribute("aria-activedescendant");
  $(`#hit${on}`)?.scrollIntoView({ block: "nearest" });
};
const shut = () => { hits.hidden = true; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); };
const take = (i) => { const x = found[i]; if (!x) return; remember(x); shut(); q.value = ""; unfloat(); $("#main").focus({ preventScroll: true }); go(x.h); };
q.addEventListener("input", showHits); q.addEventListener("focus", () => { if (smallMap()) askFull(); else if (q.value) showHits(); });
addEventListener("resize", () => { if (!hits.hidden) fitHits(); }); visualViewport?.addEventListener("resize", () => { if (ask.classList.contains("full")) fitHits(); });
q.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (hits.hidden) return showHits();
    if (found.length) { on = (on + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length; mark(); }
  } else if (e.key === "Escape") { if (!hits.hidden) { e.preventDefault(); shut(); } else unfloat(); }
});
$("#ask").addEventListener("submit", (e) => { e.preventDefault(); if (on >= 0) take(on); else if (ask.classList.contains("full")) q.blur(); else q.focus(); });
document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#ask,#bsheet,#bsback")) { shut(); if (!e.target.closest("[data-act=find]")) unfloat(); } });
$("#ask").addEventListener("focusout", (e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && !ask.classList.contains("full")) shut(); });

/* ---- Details open out of the picture that was tapped (a slower, softer landing than before) ---- */
const sheet = $("#sheet"), prefs = $("#prefs"), scope = $("#scope"), X0 = `<button class="close" type="button" data-act="close" data-tour="close" aria-label="${tx("common.close")}">${ic("x")}</button>`; let tapped = null;
// The address of an open popup is the one to share, also for the browser's own share button. at: whose popup it is (tidy)
const keepAddress = (kind, id) => {
  const link = { place: () => placeLink(D.spaces[id]), room: () => roomLink(D.rooms[id]), dish: () => sharing.dish(dishAt(id)).link }[kind]?.();
  if (link && !store.trial) { try { history.replaceState(null, "", `#${link}`); } catch { /* the number does too */ } }
  Object.assign(sheet.dataset, { at: location.hash, dish: kind === "dish" ? id : "" });
};
const openSheet = (kind, id) => {
  const html = DETAIL[kind](kind === "bld" || kind === "truck" ? id : +id); if (!html) return false; const from = tapped?.isConnected ? tapped : null; tapped = null;
  const put = () => {
    if (from) from.style.viewTransitionName = "";
    sheet.innerHTML = X0 + html;
    keepAddress(kind, id);
    if (!sheet.open) sheet.showModal();
    $("#st").focus({ preventScroll: true });
    watch(sheet);
  };
  if (!from || sheet.open || !document.startViewTransition || calm.matches) { put(); return true; }
  from.style.viewTransitionName = "pic";
  const v = document.startViewTransition(() => { put(); const im = $(".big img", sheet); if (im) im.style.viewTransitionName = "pic"; });
  v.finished.finally(() => { const im = $(".big img", sheet); if (im) im.style.viewTransitionName = ""; });
  v.ready.catch(() => {});
  return true;
};
// Closed: its address goes too, but not the one of a popup that is about to open
const tidy = () => { if (!sheet.open && location.hash === sheet.dataset.at) { try { history.replaceState(null, "", `#${S.tab}`); } catch { location.hash = S.tab; } } };
const closeSheet = () => {
  if (!sheet.open) return;
  if (calm.matches || !sheet.animate) { sheet.close(); return tidy(); }
  sheet.classList.add("bye");
  setTimeout(() => { sheet.classList.remove("bye"); sheet.close(); tidy(); }, 220);
};
sheet.addEventListener("pointerover", (e) => { const d = e.target.closest("[data-tip]"), t = $(".tip", sheet); if (t) t.textContent = d ? d.dataset.tip : t.dataset.was; });

/* ---- Hearts and ratings for dishes: only at this mensa, or at every mensa; synced like saved places ---- */
// The popup after tapping ♥ or ★: the dish, then where it counts. A tap only picks; Save keeps it
const STARWORD = ["", tx("dish.star1"), tx("dish.star2"), tx("dish.star3"), tx("dish.star4"), tx("dish.star5")];
const scopeOpt = (sc, icon, t, s, on, off) => `<button type="button" class="scopt ${sc}" data-scope="${sc}" aria-pressed="${on}"${off ? " disabled" : ""}><span class="sic">${ic(icon)}</span><span class="st"><b>${t}</b><small>${s}</small></span><span class="rad">${on ? ic("check") : ""}</span></button>`;
const scopeStars = (v) => `<div><div class="scstars" role="group" aria-label="${tx("mensa.yourRating")}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-scstar="${n}" aria-pressed="${n <= v}" aria-label="${tx("common.stars", { n })}">${ic("star")}</button>`).join("")}</div><p class="scn">${v ? tx("dish.where", { word: STARWORD[v] }) : tx("dish.tapWhere")}</p></div>`;
const scopeBox = (raw, field, pick, v) => {
  const m = RAW.menus.mensas[raw.m] || {}, mine = mensa.mineFor(raw, RAW.menus), fav = field === "fav", kept = fav ? mine.fav : mine.r, off = !fav && !v;
  const loc = `${m.name || ""}${m.building ? `, ${(m.uni || uniOf(m.building)) === "uzh" ? "UZH" : "ETH"} ${m.building}` : ""}`;
  return `<div class="scin"><button class="schx" type="button" data-act="close" aria-label="${tx("common.close")}">${ic("x")}</button>
    <div class="sch"><span class="scp">${raw.img ? `<img src="${esc(smaller(raw.img))}" alt="" width="72" height="72">` : ic("fork")}</span><div class="st"><h2 id="scopeTitle">${esc(raw.name)}</h2><p class="scl">${esc(loc)}</p></div>${fav ? `<span class="sch1${pick ? " on" : ""}">${ic("heart")}</span>` : ""}</div>
    ${fav ? "" : scopeStars(v)}
    ${scopeOpt("here", "pin", tx("dish.onlyAtTitle", { name: esc(m.name || mine.at) }), tx("dish.onlyHere"), pick === "here", off)}${scopeOpt("all", fav ? "heart" : "star", tx("dish.everywhereTitle"), tx("dish.wherever"), pick === "all", off)}
    ${kept || pick ? `<div class="scft">${kept ? `<button type="button" class="scrm" data-scope="remove">${ic("trash")}${tx("common.remove")}</button>` : ""}<button type="button" class="scok" data-scope="save"${pick && !off ? "" : " disabled"}>${tx("common.save")}</button></div>` : ""}</div>`;
};
// By the number of the dish on the page: a past or predicted menu has dishes that are not in this week's menus
const rawDish = (id) => RAW.menus && dishAt(id)?.raw;
const scopeDish = () => rawDish(scope.dataset.dish);
const scopeDraw = () => {
  const d = scopeDish(), s = scope.dataset, at = document.activeElement?.dataset?.scope;
  if (!d) return scope.close();
  scope.innerHTML = scopeBox(d, s.field, s.pick, +s.value || 0);
  if (at) $(`[data-scope="${at}"]`, scope)?.focus();
};
const openScope = (id, field, value) => {
  const d = rawDish(id); if (!d) return; const mine = mensa.mineFor(d, RAW.menus);
  if (field === "r" && value == null) value = mine.r || 0;
  Object.assign(scope.dataset, { dish: id, field, value: String(value ?? ""), pick: (field === "fav" ? mine.fav && mine.favScope : mine.r && mine.rScope) || "" });
  scopeDraw(); if (!scope.open) scope.showModal();
};
// sc: "here", "all" or "remove"
const keepScope = (d, field, sc) => {
  const at = RAW.menus.mensas[d.m]?.name, value = sc === "remove" ? null : field === "fav" ? true : +scope.dataset.value;
  const before = sync.dishSnapshot(); mensa.setFor(d, RAW.menus, field, value, sc); if (field === "r") pushRating(d.key, value || 0);
  sync.dishesChanged(before, d.name).then((ch) => { if (ch) quiet(); }).catch((x) => console.warn(x));
  const said = field === "fav" ? "heart" : "rating"; toast(!value ? tx(`dish.${said}Removed`) : sc === "here" ? tx(`dish.${said}Here`, { name: at }) : tx(`dish.${said}All`));
  scope.close(); badge(); const open = sheet.dataset.dish; if (sheet.open && open) { sheet.innerHTML = X0 + DETAIL.dish(+open); }
  for (const x of $$("[data-dfav]")) { const y = dishAt(x.dataset.dfav); if (y) x.setAttribute("aria-pressed", me(y).fav); } // the same dish may be there twice
  if (S.tab === "saved" || S.tab === "predict" || (S.tab === "mensa" && (S.msort !== "near" || field === "r"))) fill();
  else if (S.tab === "map") { if (field === "r" && S.mapk === "mensa") reMapList(); mapTime(); } else if (S.tab === "home" && field === "r") render();
};
scope.addEventListener("click", (e) => {
  if (e.target === scope || e.target.closest("[data-act=close]")) return scope.close();
  const st = e.target.closest("[data-scstar]"), sc = e.target.closest("[data-scope]")?.dataset.scope, s = scope.dataset, d = scopeDish(); if (!d) return scope.close();
  if (st) { s.value = st.dataset.scstar; return scopeDraw(); }
  if (sc === "here" || sc === "all") { s.pick = sc; return scopeDraw(); }
  if (sc === "save" && s.pick) keepScope(d, s.field, s.pick); else if (sc === "remove") keepScope(d, s.field, sc);
});

/* ---- Header, tabs and moving between pages ---- */
const TABS = [
  ["study", "book", tx("page.study"), tx("page.studyShort")], ["rooms", "board", tx("page.rooms"), tx("page.roomsShort")], ["mensa", "fork", tx("page.mensa"), tx("page.mensa")],
  ["map", "map", tx("page.map"), tx("page.map")], ["trends", "trend", tx("page.trends"), tx("page.trends")]
];
const HEAD = {
  home: tx("head.home"), study: tx("head.study"), rooms: tx("head.rooms"),
  mensa: () => tx(S.meal === "dinner" ? "head.dinner" : "head.lunch", { when: dayWord(S.md) }),
  map: tx("map.title"), trends: tx("head.trends"), predict: tx("head.predict"), lab: "", saved: tx("page.saved"), timetable: tx("head.timetable"), dayplan: tx("head.dayplan")
};
const sub = () => {
  const places = D.spaces.filter(ofUni), live = places.filter((s) => TEST.live(s) && !closedAt(s, T0(), todayIso())),
    roomy = live.filter((s) => s.pct < 50), close = roomy.filter((s) => walk(S.at, s.b) <= 15).length,
    mensasOpen = D.mensas.filter((m) => ofUni(m) && eatOpen(m)).length;
  if (!META.loaded) return tx("common.loading");
  if (!S.auto && ["home", "rooms", "mensa"].includes(S.tab)) {
    const when = atStart(joined(dayLab(S.date), hm(S.t)));
    return S.tab === "rooms" ? tx("head.roomsThen", { when, n: roomsNow().length }) : S.tab === "mensa" ? tx("head.mensasThen", { when, n: mensasOpen }) : tx("head.homeThen", { when });
  }
  return {
    home: live.length ? tx(close ? "head.roomNear" : "head.room", { n: close || roomy.length }) : tx("head.noCounts"),
    study: tx("head.studySub", { n: places.length, uni: S.uni ? S.uni.toUpperCase() : tx("head.bothUnis"), live: live.length }),
    rooms: WEEKEND()
      ? tx("head.roomsWeekend")
      : allShut(roomsClosed(D.rooms.filter(ofUni)))
      ? sentence(allShut(roomsClosed(D.rooms.filter(ofUni))))
      : tx("head.roomsSub", { n: roomsNow().length }),
    mensa: WEEKEND()
      ? tx("head.mensaWeekend")
      : mensasNone()
      ? sentence(mensasNone())
      : D.munknown[nowD()] ? sentence(tx("offline.unknown")) : tx("head.mensaSub", { n: mensasOpen }),
    trends: tx("head.trendsSub"),
    predict: tx("head.predictSub"),
    lab: "",
    saved: tx("head.savedSub"),
    timetable: tx("head.timetableSub"),
    dayplan: tx("head.dayplanSub"),
    map: ""
  }[S.tab];
};
$("#tabs").innerHTML = `<i class="pill"></i>` + TABS.map(([k, i, n, s]) => `<a href="#${k}" data-tab="${k}">${ic(i)}<span><span class="lg">${n}</span><span class="sh" aria-hidden="true">${s}</span></span></a>`).join("");
const pill = () => {
  const a = $("#tabs a[aria-current]"), p = $(".pill");
  p.style.opacity = a ? 1 : 0;
  if (a) { p.style.width = `${a.offsetWidth}px`; p.style.transform = `translateX(${a.offsetLeft}px)`; }
};
const PICS = { home: "home", study: "study", rooms: "rooms", mensa: "mensa", trends: "study", predict: "home", lab: "rooms", saved: "home", timetable: "rooms", dayplan: "study" };
const pics = $("#pics"); pics.innerHTML = Object.keys(PICS).map((k) => `<img data-pic="${k}" alt="">`).join("");
const heroPic = (name) => `img/h/${name}-s.webp`;
const loadPic = (k) => { const im = $(`[data-pic="${k}"]`); if (im && !im.src) im.src = heroPic(PICS[k]); };
// the 3 plates at the top right: the meal being served now (lunch until 15:00, then dinner); a favourite dish served today comes first, with a small heart.
// Only a wide screen shows them, on Mensa: elsewhere "lazy" keeps their photos from being loaded
const bubbles = () => {
  const meal = NOW < 900 ? "lunch" : "dinner",
    F = RAW.menus ? D.dishes.filter((d) => d.i === S.md && d.pic && me(d).fav && surely(d)) : [],
    P = [...F, ...plates(S.md, meal).filter(surely)].filter((d, i, A) => A.findIndex((x) => x.n === d.n) === i).slice(0, 3);
  $("#plates").innerHTML = P.map((d) => `<span class="pl"><img src="${esc(d.pic)}" alt="" title="${esc(d.n)}" loading="lazy">${me(d).fav ? `<i class="hf">${ic("heart")}</i>` : ""}</span>`).join("");
  $("#plates").hidden = P.length < 3;
};
const closeMenu = () => {
  const m = $("#dmenu"), b = $("#menuBtn"); b?.setAttribute("aria-expanded", "false"); if (!m) return;
  if (m.contains(document.activeElement)) b.focus({ preventScroll: true });
  m.outerHTML = "";
};
document.addEventListener("click", (e) => {
  if ($("#dmenu") && !e.target.closest?.("#menuBtn") && (!e.target.closest?.("#dmenu") || e.target.closest?.("[role=menuitem]"))) {
    if (e.target.closest?.("#dmenu")) $("#menuBtn").focus({ preventScroll: true }); /* a popup that opens now gives the focus back to it */
    setTimeout(closeMenu);
  }
}, true);
document.addEventListener("keydown", (e) => {
  const m = $("#dmenu"); if (!m) return;
  if (e.key === "Escape" || e.key === "Tab") closeMenu(); else moveInMenu(m, e);
});
const nsaved = () => (store.trial ? 0 : favs.size + mensa.favDishes());
const badge = () => {
  const b = $("#nsaved"), n = nsaved();
  b.hidden = !n;
  b.textContent = n;
  $("#savedBtn").setAttribute("aria-label", n ? tx("saved.count", { n }) : tx("page.saved"));
  $("#savedBtn").setAttribute("aria-pressed", S.tab === "saved");
};
const focusOn = (k) => k && (document.querySelector(`#main [data-k="${CSS.escape(k)}"]`) || $("#main")).focus({ preventScroll: true });
const head = () => {
  try { topChips(); } catch { /* not ready yet */ }
  const h = HEAD[S.tab];
  $("#h1").textContent = typeof h === "function" ? h() : h;
  $("#sub").innerHTML = esc(sub()) ;
};
// What was drawn last, and for which page
const drawn = new WeakMap(); let shownTab = "";
const render = (focus, note) => {
  const scrolled = $$("#main [data-subs]").map((e) => [e.dataset.subs, e.scrollLeft]), again = !!focus, html = V[S.tab](), put = () => { $("#main").innerHTML = html; savedNote(savedFrom); };
  if (focus || shownTab !== S.tab) put(); else keepFocus($("#main"), put);
  drawn.set($("#main"), html);
  shownTab = S.tab;
  for (const [k, left] of scrolled) { const e = $(`[data-subs="${k}"]`); if (e) e.scrollLeft = left; }
  if (again) $("#main .view")?.style.setProperty("animation", "none");
  watch($("#main"), again);
  if (S.tab === "map") startMap();
  if (S.tab === "home") bandWatch();
  focusOn(focus);
  if (note) $("#say").textContent = note;
};
const fill = (how) => {
  const el = $("#res");
  if (!el || !R[S.tab]) return S.tab === "map" || !$("#main").firstChild ? null : render("-");
  const html = R[S.tab](), put = () => { keepFocus(el, () => { el.innerHTML = html; }); drawn.set(el, html); watch(el, true); };
  how ? glide("#res [data-id]", put) : put();
};
const show = (tab) => {
  const first = !$("#main").firstChild, same = S.tab === tab;
  stopPlay();
  if (S.tab === "map" && tab !== "map") { seq3++; S.mapb = null; S.opts = false; }
  if (tab !== "saved") S.prev = tab;
  S.tab = tab; pageOpened(tab);
  leaveWeekend();
  S.fopen = "";
  unfloat();
  $$("#tabs a").forEach((a) => a.getAttribute("href") === `#${tab === "predict" ? "trends" : tab}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  pill();
  badge();
  const map = tab === "map", hero = $("#hero"), lead = $(".lead");
  document.body.classList.toggle("mapon", map); document.body.classList.toggle("ttpage", ["timetable", "dayplan"].includes(tab));
  window.setLook();
  hero.hidden = map;
  $("#foot").hidden = map;
  hero.classList.toggle("tall", tab === "home");
  hero.classList.toggle("eat", tab === "mensa");
  head(); if (!same) { lead.classList.remove("swap"); void lead.offsetWidth; lead.classList.add("swap"); }
  loadPic(tab);
  $$("img", pics).forEach((im) => im.classList.toggle("on", im.dataset.pic === tab));
  render();
  if (!same) scrollTo({ top: 0, behavior: "instant" });
  seek();
  if (!first && !same && document.activeElement === document.body) $("#main").focus({ preventScroll: true });
};
const go = (h) => { if (location.hash === h) read(); else location.hash = h; };
/* ---- Links with a fixed address (js/links.js) ---- */
const PAGE_OF = { place: "study", room: "rooms", dish: "mensa", mensa: "mensa", bld: "rooms", truck: "mensa" };
// What the link is about isn't there: its page, with a line at the top that says so. The address stays while the data couldn't be loaded
const lost = (kind, note = tx(`share.gone.${kind}`)) => {
  const page = PAGE_OF[kind], isLoaded = { place: D.spaces, room: D.rooms, truck: Object.keys(RAW.trucks?.trucks || {}), bld: Object.keys(D.b) }[kind] || D.mensas;
  sheetClose(); if (sheet.open) sheet.close();
  if (isLoaded.length) history.replaceState(null, "", `#${page}`);
  show(page); if (!isLoaded.length) return;
  $("#main .view").insertAdjacentHTML("afterbegin", `<p class="wknote hnote lostnote">${ic("spark")}<span>${esc(note)}</span></p>`);
  $("#say").textContent = note; scrollTo({ top: 0, behavior: "instant" });
};
// What somebody was sent shows although "Only ETH" is chosen here: both, until the page loads again. Settings keep what was chosen
const seeAll = (uni) => { if (!ofUni({ uni })) { S.uni = ""; index(); } };
const openPopupOf = (kind, id) => { if (!$("#main").firstChild) show(PAGE_OF[kind]); openSheet(kind, id); };
// A mensa has its popup on the map, as in the search
const openMensa = (m) => {
  S.mfirst = m.i; S.mmv = "mensas"; seeAll(m.u); if (m.meal !== S.meal) { S.meal = m.meal; index(); bubbles(); }
  history.replaceState(null, "", `#map-mensa-${m.b}`); read();
};
// A dish: only on its day. A day that is over has its line, another week comes with its menus
const openDish = (link) => {
  const m = mensaOf(link, D.mensas), { date } = link; if (!m || !date || !link.dish) return lost("dish");
  if (date < todayIso()) {
    const was = RAW.menus.dishes.find((d) => d.date === date && slug(d.name) === link.dish)?.name || wordsOf(link.dish);
    return lost("dish", tx("share.wasOn", { dish: was, mensa: m.n, day: dayText(date) }));
  }
  if (!D.days.includes(date) && ddays(date, todayIso()) < 28 && wdOf(date) < 5) { putWhen(date, m.meal === "dinner" ? 1080 : 720); index(); topChips(); }
  const d = dishOf(link, D.dishes, D.mensas.find((x) => x.id === m.id), D.days.indexOf(date));
  return d ? openPopupOf("dish", d.id) : lost("dish", tx("share.notOn", { mensa: m.n, day: dayText(date) }));
};
const openLink = (link) => {
  if (link.kind === "dish") return openDish(link);
  const x = link.kind === "place" ? placeOf(link, D.spaces) : link.kind === "room" ? roomOf(link, D.rooms) : mensaOf(link, D.mensas, S.meal);
  if (!x) return lost(link.kind);
  return link.kind === "mensa" ? openMensa(x) : openPopupOf(link.kind, x.i);
};
const read = () => {
  if (!META.loaded) return;
  if (location.hash === "#feedback") { history.replaceState(null, "", `#${S.tab || "home"}`); read(); feedbackLink(); return; }
  if (location.hash === "#tour") { history.replaceState(null, "", `#${S.tab || "home"}`); read(); ACT.tour(); return; }
  const link = readLink(location.hash); if (link) return openLink(link);
  const m = location.hash.slice(1).match(/^(home|study|rooms|mensa|map|trends|predict|lab|saved|timetable|dayplan)$|^(place|room|dish|bld|truck)-([\w-]+)$|^map-(study|rooms|mensa)-(\w+)$|^map-out-(\d+)$/);
  if (m?.[2]) { if (!$("#main").firstChild) show(PAGE_OF[m[2]]); if (m[2] === "bld" && D.b[m[3]]) seeAll(D.b[m[3]].u); if (openSheet(m[2], m[3])) return; return lost(m[2]); }
  if (m?.[6]) { sheetClose(); if (S.tab === "map" && openSheet("out", m[6])) return; }
  if (sheet.open) sheet.close();
  if (m?.[4] && D.b[m[5]]) { seeAll(D.b[m[5]].u); if (m[4] === "mensa" && !$("#main").firstChild) S.mmv = "mensas"; /* from outside: its card, not all dishes */ S.mapk = m[4]; S.mapc = D.b[m[5]].c; S.mapb = m[5]; show("map"); return; }
  if (m?.[4]) return lost("bld");
  const t = m?.[6] ? "map" : m?.[1] === "lab" ? "trends" : m?.[1] || "home"; if (t !== S.tab || !$("#main").firstChild) show(t);
};
sheet.addEventListener("close", () => { tidy(); outLayer?.closed(); });
for (const d of [sheet, prefs]) d.addEventListener("click", (e) => { if (e.target === d) d === sheet ? closeSheet() : d.close(); });
sheet.addEventListener("cancel", (e) => { e.preventDefault(); closeSheet(); });
addEventListener("hashchange", read);
const seek = () => $("#nav").classList.toggle("seek", S.tab === "map" || scrollY > 360); addEventListener("scroll", seek, { passive: true });

/* ---- Controls ---- */
const count = () => S.tab === "study" ? tx("study.shown", { n: $$("#res .card").length }) : S.tab === "rooms" ? $("#res h2")?.textContent : "";
let toastT = 0; const toast = (t) => {
  const e = $("#toast");
  e.textContent = t;
  e.classList.add("on");
  clearTimeout(toastT);
  toastT = setTimeout(() => e.classList.remove("on"), 2200);
  $("#say").textContent = t;
};
// hearts on places and classrooms: kept on this device and sent to the sync service (sync.js), as before
const save = (key) => {
  const on = !favs.has(key); on ? favs.add(key) : favs.delete(key); store.set("favs", [...favs]); badge();
  for (const b of $$(`[data-save="${CSS.escape(key)}"]`)) {
    b.setAttribute("aria-pressed", on);
    b.classList.toggle("pop", on);
    if ("word" in b.dataset) $("span", b).textContent = on ? tx("saved.added") : tx("common.save");
  }
  if (!sheet.open) toast(on ? tx("saved.added") : tx("saved.removed")); if (S.tab === "saved" && !sheet.open) render("saved");
  sync.changed(key, on).then((ch) => { if (ch) { favs = new Set(store.get("favs", [])); quiet(); } }).catch((e) => console.warn(e));
};
const NUM = new Set(["day", "md", "from", "dur", "seats", "pg", "td", "t", "max", "maxp", "tday"]);
// The other pages (and Trends for classrooms) have no weekend
const weekdayPage = () => S.tab === "rooms" || S.tab === "mensa" || (S.tab === "map" && S.mapk !== "study") || (S.tab === "trends" && S.tr === "rooms");
const weekendPage = () => ["study", "map", "trends", "predict"].includes(S.tab) && !weekdayPage();
const leaveWeekend = () => { if (!S.auto && wdOf(S.date) > 4 && !weekendPage()) putWhen(noWeekend(S.date), S.t); topChips(); };
const set = (k, v) => {
  S[k] = NUM.has(k) ? +v : v;
  if (k === "area") S.more = false;
  if (k === "uni") { S.area = S.ra = S.mra = S.tra = S.bf = S.rbf = S.mbf = S.tb = ""; store.set("uni", v || "both"); index(); }
  if (k === "pg") store.set("priceGroup", +v);
  if (k === "md") S.mmore = false;
  if (k === "day" || k === "ra") S.bmore = false;
  if (k === "mapc" || k === "mapk") S.mapb = null;
  if (k === "tr" || k === "mapk") leaveWeekend();
  if (k === "exam") store.set("examMode", v);
  if (k === "lang") return speak(v);
  if (k === "sort") store.set("ssort", v);
  if (k === "rsort") store.set("rsort", v);
  if (k === "msort") store.set("msort", v);
  if (k === "saved") store.set("savedTab", v);
  if (k === "meal" || k === "uni" || k === "pg") { if (k === "meal") index(); head(); bubbles(); }
};
const lookIcon = () => {
  const d = document.documentElement.dataset.mode === "dark", b = $("#look");
  if (!b) return;
  b.innerHTML = ic(d ? "sun" : "moon");
  b.setAttribute("aria-label", tx(d ? "look.lightMode" : "look.darkMode"));
};
const look = (v, from) => {
  const put = () => { store.set("theme", v || "auto"); window.setLook(); }; if (!from || !document.startViewTransition || calm.matches) return put();
  const r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, root = document.documentElement;
  root.classList.add("swapping");
  const t = document.startViewTransition(put);
  t.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px at ${x}px ${y}px)`] }, {
    duration: 620, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)"
  })).catch(() => {});
  t.finished.finally(() => root.classList.remove("swapping"));
};
new MutationObserver(() => { lookIcon(); if (S.tab === "map" && E3?.q) { paintMap(); E3.dirty = true; } }).observe(document.documentElement, { attributeFilter: ["data-mode"] }); lookIcon();

/* ---- Settings: your building, which university, prices, look, map, food trucks, sync and the data ---- */
const stamp = (d) => d
  ? `${d.toDateString() === NOWD.toDateString() ? tx("day.today") : dateText(d, { weekday: "short", day: "numeric", month: "short" })} ${hm(minsOf(d))}`
  : tx("sync.never");
let syncErr = "", vers = [];
const kv = (k, v) => `<div class="kv"><span>${k}</span><span>${v}</span></div>`;
// A new code, or one of another device: only with internet, and it says so like the Legi
const needsNet = (text) => (isOff() ? tx("legi.offline") : text), offAttr = () => (isOff() ? " disabled" : "");
const syncAgain = () => { const b = $("[data-act=syncnew]", prefs); if (prefs.open && b && b.disabled !== isOff() && !typing()) reprefs(); };
const syncHtml = () => {
  if (!sync.SYNC_URL) return "";
  const code = sync.syncCode(), h = sync.history().slice(0, 5), name = (k) => esc(k.slice(k.indexOf(":") + 1));
  return `<section class="pg" data-pg="sync" id="syncsec"><div class="psh"><h3>${tx("settings.sync")}</h3>${code ? `<span class="ok2"><i></i>${tx("sync.connected")}</span>` : ""}</div>${code ? `<small class="cap">${tx("sync.capsCode")}</small><div class="codebox"><code>${esc(code)}</code><button class="btn blt" type="button" data-act="copycode">${ic("card")}${tx("sync.copy")}</button></div>${kv(tx("sync.last"), sync.lastSynced() ? stamp(new Date(sync.lastSynced())) : tx("sync.notYet"))}<p class="fnote">${tx("sync.codeNote")}</p>
    ${h.length ? `<small class="cap">${tx("sync.capsChanges")}</small><div class="kvl">${h.map((e) => kv(`${e.from === "here" ? "" : `${tx("sync.otherDevice")} `}${e.note ? esc(e.note) : [...e.add.map((k) => tx("sync.favorited", { name: name(k) })), ...e.del.map((k) => tx("sync.removed", { name: name(k) }))].join(", ")}`, stamp(new Date(e.t)))).join("")}</div>` : ""}
    <div class="pbtns">${vers.length ? `<button class="btn blt" type="button" data-act="undo"${offAttr()}>${ic("refresh")}${needsNet(tx("sync.undo"))}</button>` : ""}${loginOn() && loginPart?.isIn() ? "" : `<button class="btn ort" type="button" data-act="syncoff">${ic("x")}${tx("sync.stop")}</button>`}</div>`
  : `<p class="fnote">${tx("sync.what")}</p><div class="pbtns"><button class="btn main" type="button" data-act="syncnew"${offAttr()}>${ic("refresh")}${needsNet(tx("sync.create"))}</button></div><form class="join" data-join><label class="pks"><input name="code" placeholder="${tx("sync.placeholder")}" autocomplete="off" autocapitalize="none" spellcheck="false"${offAttr()}></label><button class="btn blt" type="submit"${offAttr()}>${needsNet(tx("sync.connect"))}</button></form>`}${syncErr ? `<p class="err">${esc(syncErr)}</p>` : ""}${loginPart && loginOn() ? loginPart.html() : ""}</section>`;
};
// What the update couldn't get (data/health.json), without its reasons
const dataProblems = () => {
  const L = (META.health?.problems || []).map((p) => String(p).split(",")[0]);
  return L.length ? `<p class="fnote" role="note">${tx("data.missing", { what: esc(L.join("; ")) })}</p>` : "";
};
const dataHtml = () => `<small class="cap">${tx("data.caps")}</small><div class="kvl">${kv(tx("data.counts"), stamp(META.updated))}${kv(tx("page.rooms"), stamp(META.roomsAt))}${kv(tx("data.menus"), stamp(META.menusAt))}${META.run ? kv(tx("data.run"), stamp(META.run)) : ""}</div>${dataProblems()}<p class="fnote">${tx("data.note")}</p><div class="pbtns"><button class="btn blt" type="button" data-act="update">${ic("refresh")}${tx("data.update")}</button></div>`;
const privacyRow = () => `<a class="srow" href="privacy.html"><span class="sic bl">${ic("lock")}</span><span class="st"><b>${tx("settings.privacy")}</b><small>${tx("settings.privacyText")}</small></span>${ic("go")}</a>`;
// Counting visits (js/hits/): only while the service does it. Nothing to switch when the browser already asks sites not to
const countRow = () => {
  if (!features().hits) return "";
  const no = counting.asksNotTo(), text = tx(no ? "settings.countOff" : "settings.countText");
  return `<button type="button" class="srow" role="switch" data-act="counted" data-k="counted" aria-checked="${counting.isOn()}"${no ? ' aria-disabled="true"' : ""}><span class="sic gr">${ic("trend")}</span><span class="st"><b>${tx("settings.count")}</b><small>${text}</small></span><i class="sw2"></i></button>`;
};
/* ---- ETH card (Legi): only a link to ETH's own page, where people log in. Nothing of the card or the login is shown or kept here ---- */
const LEGI = "https://eduapp.ethz.ch/eth-card";
// Without a connection it leads nowhere and says so. In: "row" (Settings) or "menu"
const legi = (where) => {
  if (S.uni === "uzh") return "";
  const on = !isOff(), lines = on ? [tx("legi.opens"), tx("legi.for")] : [tx("legi.offline")];
  const way = on ? ` href="${LEGI}" target="_blank" rel="noopener noreferrer"` : ' aria-disabled="true" tabindex="0"';
  return where === "menu" ? `<a role="menuitem" data-legi="menu" data-k="legi"${way}>${ic("card")}<span>${tx("legi.title")}</span>${on ? ic("go") : `<em>${lines[0]}</em>`}</a>`
    : `<a class="srow"${on ? "" : ' role="link"'} data-legi="row" data-k="legi"${way}><span class="sic gr">${ic("card")}</span><span class="st"><b>${tx("legi.title")}</b>${lines.map((t) => `<small>${t}</small>`).join("")}</span>${on ? ic("go") : ""}</a>`;
};
const legiAgain = () => $$("[data-legi]").filter((e) => e.hasAttribute("href") === isOff()).forEach((e) => keepFocus(e.parentElement, () => { e.outerHTML = legi(e.dataset.legi); }));
const aboutHtml = () => `<div class="about">${$$("#foot [data-about]").map((p) => `<p>${p.innerHTML}</p>`).join("")}${feedbackOn() ? `<p>${tx("settings.questions", { a: '<a href="#feedback">', z: "</a>" })}</p>` : ""}</div>`;
const PPAGES = [
  ["sync", tx("settings.sync"), "refresh"], ["buddy", tx("settings.buddy"), "group"], ["look", tx("settings.look"), "sun"], ["loc", tx("settings.location"), "pin"],
  ["map", tx("page.map"), "map"], ["timetable", tx("page.timetable"), "cal"], ["dayplan", tx("page.dayplan"), "clock"], ["links", tx("links.title"), "link"], ["share", tx("settings.share"), "share"], ["feedback", tx("settings.feedback"), "msg"], ["about", tx("settings.about"), "spark"]
];
const hasPpage = (k) => (k !== "sync" || !!sync.SYNC_URL) && (k !== "buddy" || !!buddy) && (k !== "feedback" || feedbackOn());
const srow = (i, tone, t, right = "", act = "", sub = "") => `<${act ? `button type="button" data-act="${act}"` : "div"} class="srow"><span class="sic ${tone}">${ic(i)}</span><span class="st"><b>${t}</b>${sub ? `<small>${sub}</small>` : ""}</span>${right}</${act ? "button" : "div"}>`;
const sgrp = (h, rows, id = "") => `<section class="sgrp"${id ? ` id="${id}"` : ""}><h3>${h}</h3><div class="scard">${rows}</div></section>`;
const sw = (on) => `<i class="sw2" aria-hidden="true"></i>`.replace("sw2", `sw2${on ? " on" : ""}`);
const psel = (k, options) => `<span class="psel"><select data-set="${k}" data-k="${k}">${options}</select>${ic("down")}</span>`;
// Phones only: how to add the app, and a switch for the banner, strips and pop-up that remind of it
const remindRow = () => `<button type="button" class="srow" role="switch" data-act="addremind" aria-checked="${addApp.reminds()}"><span class="sic or">${ic("bell")}</span><span class="st"><b>${tx("settings.remind")}</b><small>${tx("settings.remindText")}</small></span><i class="sw2"></i></button>`;
const appRows = () => `<div class="scard">${srow("phone", "gr", tx("settings.addApp"), ic("go"), "addhow")}${addApp.inApp() ? "" : remindRow()}</div>`;
/* ---- The language (js/i18n.js), in Settings and in the menu: only those that are complete. The page loads again in the other one ---- */
const languages = () => Object.entries(LANGUAGES).filter(([k]) => READY.includes(k) || k === lang);
const languageSelect = () => languages().length < 2 ? "" : flagSelect(languages().map(([k]) => k), lang, ic("down"));
const languageRow = () => languageSelect() && `<label class="srow"><span class="sic bl">${ic("globe")}</span><span class="st"><b>${tx("look.language")}</b></span>${languageSelect()}</label>`;
// say: shows a message, leave: what is left to do before the page loads again. False if it stays in the old language
async function speak(language, { say = toast, leave = () => {} } = {}) {
  if (language === lang || !LANGUAGES[language]) return false;
  // its file first: without a connection the page would come back empty
  const there = await fetch(`i18n/${language}.json${window.pickedWords?.stamp ?? ""}`).then((res) => res.ok, () => false);
  if (!there) { say(tx(isPoor() ? "legi.offline" : "common.checkConnection")); if (prefs.open) reprefs(); return false; }
  store.set("lang", language); leave(); location.reload(); return true;
}
const shareHtml = () => {
  const address = siteAddress(), btn = (act, icon, text, cls, more = "") => `<button class="btn ${cls}" type="button" data-act="${act}"${more}>${ic(icon)}<span>${text}</span></button>`;
  return `<div class="shset">${btn("shareapp", "share", tx("settings.shareText"), "main shbig")}<div class="shtwo">${btn("copylink", "link", tx("share.copy"), "blt")}${btn("qr", "qr", tx("settings.qr"), "blt", ' aria-expanded="false" aria-controls="qrbox"')}</div>
    <p class="fnote"><a class="shlink" translate="no" href="${esc(address)}" target="_blank" rel="noopener">${esc(address.replace(/^https?:\/\//, ""))}</a></p></div><div class="qrbox" id="qrbox" hidden></div>`;
};
const prefsHtml = () => {
  const B = BLIST().filter((b) => D.b[b].n || D.spaces.some((s) => s.b === b)).sort((a, b) => btitle(a).localeCompare(btitle(b))),
    th = store.get("theme", "auto") || "auto", n = nsaved(), pg = S.ppage && hasPpage(S.ppage) ? S.ppage : sync.SYNC_URL ? "sync" : "look";
  const sec = (id, h, body) => `<section class="pg" id="p${id}" data-pg="${id}"><div class="psh"><h3>${h}</h3></div>${body}</section>`;
  return `<div class="in pset" data-on="${pg}" tabindex="-1">${X0}<nav class="pnav"><h2 id="pt">${tx("settings.title")}</h2>${PPAGES.filter(([k]) => hasPpage(k)).map(([k, t, i]) => `<button type="button" data-act="ppage" data-v="${k}" aria-pressed="${pg === k}">${ic(i)}${t}</button>`).join("")}</nav><div class="pbody"><h2 class="pt2">${tx("settings.title")}</h2><form method="dialog" onsubmit="return false">
  ${sec("look", tx("settings.look"), `<small class="cap">${tx("look.caps")}</small><div class="scard">${srow("moon", "vi", tx("look.theme"), `<span class="seg" role="group" aria-label="${tx("look.theme")}">${[["auto", "refresh", tx("look.auto")], ["light", "sun", tx("look.light")], ["dark", "moon", tx("look.dark")]].map(([v, i, t]) => `<button type="button" data-act="theme" data-v="${v}" aria-label="${t}" aria-pressed="${th === v}">${ic(i)}</button>`).join("")}</span>`)}${languageRow()}</div>
    <small class="cap">${tx("filter.capsShow")}</small><div class="scard"><label class="srow"><span class="sic gr">${ic("book")}</span><span class="st"><b>${tx("settings.universities")}</b></span>${psel("uni", opt([["", tx("head.bothUnis")], ["eth", tx("settings.onlyEth")], ["uzh", tx("settings.onlyUzh")]], S.uni))}</label><label class="srow"><span class="sic vi">${ic("quiet")}</span><span class="st"><b>${tx("settings.exam")}</b><small>${tx("settings.examText")}</small></span>${psel("exam", opt([["auto", tx("settings.auto")], ["on", tx("settings.on")], ["off", tx("settings.off")]], S.exam))}</label><label class="srow"><span class="sic or">${ic("coin")}</span><span class="st"><b>${tx("settings.prices")}</b></span>${psel("pg", opt(PRICEGROUPS.map((g, i) => [i, g]), S.pg))}</label><label class="srow"><span class="sic or">${ic("fork")}</span><span class="st"><b>${tx("settings.trucks")}</b></span><input type="checkbox" class="switch" data-trucks${trucksOn() ? " checked" : ""}></label></div>
    <small class="cap">${tx("settings.capsFavorites")}</small><div class="scard">${srow("heart", "pk", tx("sort.fav"), `${n ? `<em class="cnt">${n}</em>` : ""}${ic("go")}`, "saved")}</div>${S.uni === "uzh" ? "" : `<small class="cap">${tx("settings.capsLegi")}</small><div class="scard">${legi("row")}</div>`}`)}
  ${smallMap() ? sec("app", tx("settings.phoneApp"), appRows()) : ""}
  ${sec("loc", tx("settings.location"), `<div class="scard">${srow("pin", "gr", tx("settings.useLocation"), sw(!!S.geo), "locate")}<label class="srow"><span class="sic bl">${ic("house")}</span><span class="st"><b>${tx("map.home")}</b><small>${tx("settings.homeText")}</small></span>${psel("at", CAMPUSES.map((c) => `<optgroup label="${c}">${opt(B.filter((b) => D.b[b].c === c).map((b) => [b, btitle(b)]), S.at)}</optgroup>`).join(""))}</label></div>`)}
  ${sec("map", tx("page.map"), `<div class="scard"><button type="button" class="srow" role="switch" data-act="snow" aria-checked="${snowOn()}"><span class="sic bl">${ic("flake")}</span><span class="st"><b>${tx("settings.snow")}</b></span><i class="sw2"></i></button><button type="button" class="srow" role="switch" data-act="still" aria-checked="${!S.still}"><span class="sic gr">${ic("still")}</span><span class="st"><b>${tx("settings.animations")}</b><small>${tx("settings.animationsText")}</small></span><i class="sw2"></i></button><button type="button" class="srow" role="switch" data-act="wx" aria-checked="${!!S.wx}"><span class="sic bl">${ic("rain")}</span><span class="st"><b>${tx("settings.weather")}</b><small>${tx("settings.weatherText")}</small></span><i class="sw2"></i></button><button type="button" class="srow" role="switch" data-act="seasons" aria-checked="${!!S.seasons}"><span class="sic gr">${ic("leaf")}</span><span class="st"><b>${tx("settings.seasons")}</b><small>${tx("settings.seasonsText")}</small></span><i class="sw2"></i></button></div>`)}</form>
  ${sec("timetable", tx("page.timetable"), `<div class="scard">${tableRow()}</div>`)}
  ${sec("dayplan", tx("page.dayplan"), `<div class="scard">${srow("clock", "bl", tx("head.dayplan"), ic("go"), "dayplan", tx("settings.dayplanText"))}</div>`)}
  ${syncHtml()}${buddy ? buddy.panel() : ""}
  ${sec("links", tx("links.title"), `${quickLinks(S.uni)}<div class="scard"><button type="button" class="srow" role="switch" data-act="quickstart" data-k="quickstart" aria-checked="${!store.get("quickHid", false)}"><span class="sic gr">${ic("house")}</span><span class="st"><b>${tx("links.onStart")}</b></span><i class="sw2"></i></button></div>`)}
  ${sec("share", tx("settings.share"), shareHtml())}
  ${feedbackOn() ? sec("feedback", tx("settings.feedback"), `<div class="scard">${feedbackRow()}</div>`) : ""}
  ${sec("about", tx("settings.about"), `<div class="scard">${srow("nav", "gr", tx("settings.tour"), ic("go"), "tour", tx("settings.tourText"))}${privacyRow()}${countRow()}</div>${aboutHtml()}<small class="cap">${tx("offline.caps")}</small><div class="scard">${offline.rowHtml()}</div>${dataHtml()}`)}</div></div>`;
};
const openPrefs = (to) => {
  if (to === "syncsec") S.ppage = "sync";
  loginPart?.closePanel(); // the same fields are in Settings
  prefs.innerHTML = prefsHtml();
  if (!prefs.open) { prefs.showModal(); $(".pset", prefs).focus({ preventScroll: true }); /* not the X: iPhones draw a ring around it */ }
  if (to) $(`#${to}`, prefs)?.scrollIntoView({ block: "start" });
  offline.look();
  if (buddy) buddy.opened();
  if (loginPart) loginPart.opened();
  if (sync.syncOn()) sync.versions().then((v) => {
    vers = v || [];
    if (vers.length && !$("[data-act=undo]", prefs)) reprefs();
  }).catch(() => {});
};
const reprefs = () => { if (prefs.open) { const y = prefs.scrollTop; keepFocus(prefs, () => { prefs.innerHTML = prefsHtml(); }); prefs.scrollTop = y; } };
prefs.addEventListener("submit", async (e) => {
  if (!e.target.matches("[data-join]")) return; e.preventDefault(); const code = sync.cleanCode(e.target.elements.code.value);
  if (!sync.validCode(code)) { syncErr = tx("sync.notACode"); return reprefs(); }
  try { await sync.connect(code); syncErr = ""; favs = new Set(store.get("favs", [])); toast(tx("sync.synced")); quiet(); } catch (err) {
    syncErr = err.code === "unknown"
      ? tx("sync.unknown")
      : tx("sync.failed");
  }
  reprefs();
});

/* ---- Every button ---- */

/* ---- Top bar: "Today" (date and time for every page) and the location control ---- */
const homeMode = () => !S.geo && store.get("homeMode", false);
const dayLab = (d) => d === iso(NOWD) ? tx("day.todayTitle") : `${DAYS3[wdOf(d)]} ${+d.slice(8)}`;
// Following the clock: "Today" (at the weekend classrooms and menus are Monday's, and the chip says so)
const whenLabel = () => S.auto ? dayLab(weekdayPage() ? D.days[S.day] : S.date) : `${dayLab(S.date)}, ${hm(S.t)}`;
const plusDays = (date, n) => { const d = new Date(`${date}T12:00`); d.setDate(d.getDate() + n); return iso(d); };
// Only study places have a level at weekends (Trends page); classrooms and menus then stay on Friday
const putWhen = (date, t) => {
  const week = weekDates(date), wd = wdOf(date); if (D.days[0] !== week[0]) weekData(week);
  S.date = date; S.tday = wd; S.day = S.md = Math.min(4, wd);
  S.t = Math.min(1320, Math.max(420, t)); S.auto = false; S.from = Math.min(1260, Math.max(480, S.t)); S.meal = S.t < 900 ? "lunch" : "dinner";
};
const noWeekend = (date) => {
  if (wdOf(date) < 5) return date;
  toast(tx("when.weekendMonday")); return plusDays(date, 7 - wdOf(date));
};
// A day (and time) picked on the Trends page: weekends count too, and the graph of that day comes into view
const pickTrendDay = (date, t) => {
  setWhen(date, t);
  const h = $(".trendsv .head"); if (!h) return;
  if (h.getBoundingClientRect().top < 0) h.scrollIntoView({ block: "start", behavior: scrolling() });
  $("h2", h).focus({ preventScroll: true });
};
const showWhen = () => { index(); head(); bubbles(); if (S.tab === "map" && E3) { paintMap(); drawPins(); reMapList(); } else render(); };
const setWhen = (date, t) => {
  if (date === todayIso() && t === T0()) pickWhen(); else putWhen(weekendPage() ? date : noWeekend(date), t);
  showWhen();
};
const topChips = () => {
  const l = $("#todayL");
  if (l) l.textContent = whenLabel();
  $("#todayBtn")?.classList.toggle("set", !S.auto);
  const nb = $("#nowBtn");
  if (nb) nb.hidden = S.auto;
  const b = $("#liveBtn");
  if (!b) return;
  const m = S.geo ? "live" : homeMode() ? "home" : "off";
  b.dataset.m = m;
  b.innerHTML = `${ic(m === "home" ? "house" : m === "off" ? "pinoff" : "pin")}<span>${m === "live" ? tx("location.live") : m === "home" ? `${tx("location.home")} · ${esc(S.at)}` : tx("location.off")}</span>${m === "live" ? '<i class="ldot"></i>' : ""}`;
  b.setAttribute("aria-label", m === "live" ? tx("map.live") : m === "home" ? tx("location.homeBase", { b: S.at }) : tx("location.off"));
};
const nextDays = () => {
  const o = [], d = new Date(NOWD);
  d.setHours(12, 0, 0, 0);
  if (!WEEKEND() || weekendPage()) o.push(iso(d));
  while (o.length < 5) { d.setDate(d.getDate() + 1); if ((d.getDay() + 6) % 7 < 5) o.push(iso(d)); }
  return o;
};
const TDW = { d: "", t: 0 };
// Under the days: "Holiday: ETH and UZH are closed until 3 Jan" on a day a whole university is closed
const tdHoliday = (date) => {
  const C = [["ETH", closureOf(date, { uni: "eth" })], ["UZH", closureOf(date, { uni: "uzh" })]].filter(([, c]) => c); if (!C.length) return "";
  const same = C.length > 1 && C.every(([, c]) => c.to === C[0][1].to);
  const text = same ? tx("closed.bothUnis", { until: untilText(C[0][1]) }) : C.map(([uni, c]) => tx("closed.oneUni", { uni, until: untilText(c) })).join(lang === "zh" ? "，" : ", ");
  return `<p class="wknote hnote" role="note">${ic("cal")}<span>${tx("closed.holiday", { text: esc(text) })}</span></p>`;
};
const tdBody = () => {
  const T = TDW, L = nextDays(), act = tx("when.show", { when: joined(dayLab(T.d), hm(T.t)) });
  return `<div class="tdc" data-tour="days"><h3>${tx("when.dateTime")}</h3><small class="cap">${tx("when.capsDay")}</small><div class="tdays">${L.map((d) => `<button type="button" class="chip" data-act="tdday" data-v="${d}" aria-pressed="${T.d === d}">${dayLab(d)}</button>`).join("")}<label class="chip ical${L.includes(T.d) ? "" : " on"}" title="${tx("when.pick")}">${ic("cal")}<input type="date" id="tdcal" value="${T.d}" aria-label="${tx("when.pick")}"></label></div><div id="tdh" aria-live="polite">${tdHoliday(T.d)}</div><div class="tdrow"><small class="cap">${tx("when.capsTime")}</small><button type="button" class="tnow" data-act="whennow">${ic("refresh")}${tx("time.now")}</button></div><b class="tbig2" id="tdt">${hm(T.t)}</b><div class="tdsl"><button type="button" class="tpm" data-act="tdstep" data-v="-15" aria-label="${tx("when.earlier")}">${ic("minus")}</button><div class="tdr"><input type="range" id="tdr" min="420" max="1320" step="15" value="${T.t}" aria-label="${tx("band.time")}" style="--p:${(T.t - 420) / 900}"><div class="tdk">${[420, 600, 780, 960, 1140, 1320].map((m) => `<span>${String(m / 60).padStart(2, "0")}</span>`).join("")}</div></div><button type="button" class="tpm" data-act="tdstep" data-v="15" aria-label="${tx("when.later")}">${ic("plus")}</button></div><p class="tdn">${tx("when.steps")}</p><button type="button" class="btn main tgo" data-act="tdgo" id="tdgo">${act}</button></div>`;
};
const tdSync = () => {
  const r = $("#tdr");
  if (r) { r.value = TDW.t; r.style.setProperty("--p", (TDW.t - 420) / 900); }
  const a = $("#tdt");
  if (a) a.textContent = hm(TDW.t);
  const x = $("#tdh");
  if (x && x.dataset.d !== TDW.d) { x.dataset.d = TDW.d; x.innerHTML = tdHoliday(TDW.d); }
  const g = $("#tdgo");
  if (g) g.textContent = tx("when.show", { when: joined(dayLab(TDW.d), hm(TDW.t)) });
  for (const b of $$(".tdays [data-act=tdday]")) b.setAttribute("aria-pressed", b.dataset.v === TDW.d);
  $(".tdays .ical")?.classList.toggle("on", !nextDays().includes(TDW.d));
  const field = $("#tdcal"); if (field && field.value !== TDW.d) field.value = TDW.d; // or choosing the day it had before wouldn't change anything
};
document.addEventListener("input", (e) => { if (e.target.id === "tdr") { TDW.t = +e.target.value; tdSync(); } });
// The buttons with a calendar (here .ical, in the day plan .dppick): a label with the browser's own date field in it, which can't be seen.
// They open it themselves: the browser only does that on a part of the field. If it can't or won't, the click goes its normal way
const openCalendar = (e) => {
  const field = e.target.closest?.(".ical, .dppick")?.querySelector("input[type=date]");
  if (!field?.showPicker) return;
  try { field.focus({ preventScroll: true }); field.showPicker(); } catch { return; }
  e.preventDefault(); // or the field would open or close it once more
};
// A phone opens its own calendar by itself
document.addEventListener("click", (e) => { if (!matchMedia("(pointer: coarse)").matches) openCalendar(e); });
document.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) openCalendar(e); });
document.addEventListener("change", (e) => { if (e.target.id === "tdcal" && e.target.value) { TDW.d = e.target.value; tdSync(); } });
const locHtml = () => `<div class="slist loc"><button type="button" data-act="locate" aria-pressed="${!!S.geo}"><span class="sic gr">${ic("pin")}</span><span><b>${tx("map.live")}</b><small>${S.geo ? tx("location.using") : tx("location.share")}</small></span>${S.geo ? `<svg class="i ok" aria-hidden="true"><use href="#check"/></svg>` : ""}</button><button type="button" data-act="usehome" aria-pressed="${homeMode()}"><span class="sic bl">${ic("house")}</span><span><b>${tx("location.homeIs", { b: esc(S.at) })}</b><small>${tx("location.homeText")}</small></span>${homeMode() ? `<svg class="i ok" aria-hidden="true"><use href="#check"/></svg>` : ""}</button><button type="button" data-act="campsheet" data-for="at"><span class="sic">${ic("find")}</span><span><b>${tx("pick.title")}</b><small>${tx("location.search")}</small></span></button></div>`;
// A switch in Settings and in the menu, by the action it has
const showSwitch = (act, on) => $$(`[data-act=${act}]`).forEach((x) => x.setAttribute("aria-checked", on));
const ACT = {
  look(b) { look(document.documentElement.dataset.mode === "dark" ? "light" : "dark", b); },
  stroll, unpick() { pick(null); },
  stalehide() { S.staleHid = META.run || META.updated; stale(); },
  truckmap(b) {
    const spot = trucks.spotOf(b.dataset.v, b.dataset.date); if (!spot) return;
    Object.assign(S, { mapk: "mensa", mapc: spot.campus, mapb: null, mapspot: spot.pos });
    if (spot.date !== D.days[S.md]) putWhen(spot.date, spot.t); // so that its pin is there
    if (sheet.open) sheet.close();
    if (S.tab === "map") show("map"); else go("#map");
  },
  truckphoto: trucks.turnPhoto,
  async outside(b) { const layer = await wantOutside(); if (layer && b.isConnected) sheetOpen(layer.switches(), "outsheet", b); else if (!layer) toast(tx("common.notNow")); },
  outswitch(b) { outLayer.turn(b.dataset.v); $(".outbtn").outerHTML = outsideBtn(); replacePins(); },
  wxsay() { sayWeather(); },
  showmap() { S.showOnly = smallMap(); if (sheet.open && !smallMap()) closeSheet(); },
  snow() {
    S.snow = !snowOn();
    store.set("snow", S.snow);
    if (E3) { E3.snowy = S.snow ? 1 : 0; if (calm.matches) E3.snow.value = E3.snowy; E3.dirty = true; }
    showSwitch("snow", snowOn());
  },
  wx() {
    S.wx = !S.wx;
    store.set("weather", S.wx);
    if (E3 && S.tab === "map") paintMap();
    showSwitch("wx", S.wx);
    showSwitch("snow", snowOn());
    toast(S.wx ? tx("settings.weatherOn") : tx("settings.weatherOff"));
  },
  seasons() {
    S.seasons = !S.seasons; store.set("seasons", S.seasons);
    if (E3?.q) { if (S.tab === "map") paintMap(); else if (S.tab === "home") bandPaint(); }
    showSwitch("seasons", S.seasons); showSwitch("snow", snowOn());
    toast(S.seasons ? tx("settings.seasonsOn") : tx("settings.seasonsOff"));
  },
  counted() {
    if (counting.asksNotTo()) return;
    counting.turn(!counting.isOn()); showSwitch("counted", counting.isOn());
    toast(counting.isOn() ? tx("settings.counted") : tx("settings.notCounted"));
  },
  still() {
    S.still = !S.still;
    store.set("still", S.still); wxFollows();
    showCalm(); if (E3?.q && S.tab === "map") paintMap(); // what falls, falls or stops at once
    showSwitch("still", !S.still); showSwitch("wx", S.wx); showSwitch("snow", snowOn());
    toast(S.still ? tx("settings.animationsOff") : tx("settings.animationsOn"));
  },
  both() { set("uni", ""); render("both", tx("page.bothShown")); head(); },
  askx() { shut(); q.value = ""; q.blur(); unfloat(); },
  find() { if (ask.classList.contains("float")) return unfloat(); document.body.append(ask); ask.classList.add("float"); q.focus(); },
  saved() { if (prefs.open) { prefs.close(); go("#saved"); } else if (S.tab === "saved") go(`#${S.prev || "home"}`); else go("#saved"); },
  theme(b) { look(b.dataset.v === "auto" ? "" : b.dataset.v); setTimeout(reprefs, 50); },
  durstep(b) { set("dur", b.dataset.v); render(b.dataset.k, tx("rooms.freeForSaid", { label: tx("rooms.freeFor"), time: SAY.dur(S.dur) })); },
  fsheet(b) { const k = b.dataset.for; sheetOpen(fsheetHtml(k), "fs", b); $("#bsheet").dataset.k = k; },
  sheetdone() { sheetClose(); render(); },
  favfirst(b) { const [sk, L] = sortsOf(b.dataset.for); set(sk, S[sk] === "fav" ? L[0][0] : "fav"); render(); },
  sortmenu(b) {
    const k = b.dataset.for, [sk, L] = sortsOf(k);
    sheetOpen(`<h3>${tx("sort.by")}</h3><div class="slist">${L.map(([v, t, i, c]) => `<button type="button" data-act="sortpick" data-k2="${sk}" data-v="${v}" aria-pressed="${S[sk] === v}"><span class="sic ${c}">${ic(i)}</span><span>${t}</span>${S[sk] === v ? `<svg class="i ok" aria-hidden="true"><use href="#check"/></svg>` : ""}</button>`).join("")}</div>`, "sm", b);
  },
  mmv(b) { S.mmv = b.dataset.v; store.set("mmv", S.mmv); reMapList(); },
  sortpick(b) { set(b.dataset.k2, b.dataset.v); if (b.dataset.k2 === "msort") store.set("msort", b.dataset.v); sheetClose(); if (S.tab === "map") { reMapList(); } else render(); },
  mfav() { S.mfav = !S.mfav; reMapList(); },
  campsheet(b) {
    const k = b.dataset.for;
    S.pka = k === "at" ? areaOf(S.at) ?? "" : S[CAMPK[k]] ?? "";
    sheetOpen(pkHtml(k), "pk", b.closest("#bsheet") ? $("#liveBtn") : b);
    $("#bsheet").dataset.pk = k;
  },
  pkclose() { sheetClose(); },
  sheetx() { const k = $("#bsheet")?.dataset.k; sheetClose(); if (k) render(); },
  pkuni(b) { set("uni", b.dataset.v); S.pka = ""; sheetFill(pkHtml(b.dataset.for)); render(); },
  pkarea(b) { const k = b.dataset.for; S.pka = b.dataset.v; if (k !== "at") { set(CAMPK[k], b.dataset.v); S[BFK[k]] = ""; render(); } sheetFill(pkHtml(k)); },
  pkb(b) {
    const k = b.dataset.for, v = b.dataset.v;
    if (k === "at") { store.set("homeMode", true); sheetClose(); moveTo(v); topChips(); return; } else { S[CAMPK[k]] = areaOf(v) || ""; S[BFK[k]] = S[BFK[k]] === v ? "" : v; }
    sheetClose();
    if (S.tab === "map" && E3) { door3 = null; startMap(); } else render();
  },
  mhide(b) {
    const h = $("#mv").classList.toggle("sidehid");
    b.setAttribute("aria-expanded", !h);
    b.setAttribute("aria-label", h ? tx("map.showPanel") : tx("map.hidePanel"));
    setTimeout(panelMoved, 380);
  },
  menu(b) {
    if ($("#dmenu")) return closeMenu();
    const r = b.getBoundingClientRect(), n = nsaved(), dark = document.documentElement.dataset.mode === "dark",
      row = (act, i, t, x = "", st = "") => `<button type="button" role="menuitem" data-act="${act}"${st}>${ic(i)}<span>${t}</span>${x}</button>`,
      tog = (act, i, t, on) => `<button type="button" role="menuitemcheckbox" aria-checked="${on}" data-act="${act}">${ic(i)}<span>${t}</span><i class="sw"></i></button>`;
    document.body.insertAdjacentHTML("beforeend", `<div class="dmenu" id="dmenu" data-tour="menu" role="menu" aria-label="${tx("common.menu")}" style="top:${Math.round(r.bottom + 12)}px;right:${Math.round(innerWidth - r.right)}px">${row("find", "find", tx("common.search"))}${row("saved", "heart", tx("sort.fav"), n ? `<em class="cnt">${n}</em>` : "", ' class="fav"')}${row("look", dark ? "sun" : "moon", tx("look.theme"))}${languages().length < 2 ? "" : row("language", "globe", tx("look.language"), `<em class="lnow">${flag(lang)}${LANGUAGES[lang]}</em>`, ' data-for="menu"')}${S.tab === "map" ? `<div class="sep"></div><small>${tx("page.map")}</small>${tog("snow", "flake", tx("settings.snowShort"), snowOn())}${tog("wx", "rain", tx("settings.weather"), S.wx)}${tog("still", "still", tx("settings.animations"), !S.still)}` : ""}${S.tab === "trends" && S.tr === "places" && smallMap() ? `<div class="sep"></div><small>${tx("page.trends")}</small>${tog("trendwe", "cal", tx("settings.weekend"), weekendOn())}` : ""}<div class="sep"></div>${legi("menu")}${row("prefs", "gear", tx("settings.title"))}${row("shareapp", "share", tx("settings.share"))}${row("tour", "nav", tx("settings.tour"))}${row("about", "spark", tx("settings.about"))}</div>`);
    b.setAttribute("aria-expanded", "true");
    $("#dmenu button").focus({ preventScroll: true });
  },
  prefs() { openPrefs(); },
  language() { sheetOpen(`<h3>${tx("look.language")}</h3><div class="slist langs">${languages().map(([k, name]) => `<button type="button" data-act="speak" data-v="${k}" lang="${k === "zh" ? "zh-Hans" : k}" aria-pressed="${k === lang}"><span class="sic">${flag(k)}</span><span><b>${name}</b></span>${k === lang ? `<svg class="i ok" aria-hidden="true"><use href="#check"/></svg>` : ""}</button>`).join("")}</div>`, "sm", $("#menuBtn")); },
  speak(b) { sheetClose(); speak(b.dataset.v); },
  about() { S.ppage = "about"; openPrefs("pabout"); },
  ppage(b) {
    S.ppage = b.dataset.v;
    const p = $(".pset", prefs);
    if (p) { p.dataset.on = S.ppage; $$(".pnav button", prefs).forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === S.ppage)); }
  }, pclose() { prefs.close(); }, syncnow() { openPrefs("syncsec"); },
  async syncnew() { try { await sync.create(); syncErr = ""; } catch (e) { syncErr = tx("sync.unreachableAgain"); } reprefs(); head(); },
  ...shareActions,
  quickhide() { store.set("quickHid", true); render(); $("#main").focus({ preventScroll: true }); toast(tx("links.hidden")); },
  quickstart() { const hide = !store.get("quickHid", false); store.set("quickHid", hide); showSwitch("quickstart", !hide); if (S.tab === "home") render("-"); },
  async qr(b) {
    const box = $("#qrbox"), url = siteAddress(); if (!box) return;
    b.setAttribute("aria-expanded", box.hidden);
    if (!box.hidden) { box.hidden = true; return; }
    try {
      await script("vendor/qrcode.js");
      const q = window.qrcode(0, "M");
      q.addData(url);
      q.make();
      box.innerHTML = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true, alt: tx("share.qrAlt") }) + `<p class="fnote">${tx("settings.scan")}</p>`;
      box.hidden = false; box.scrollIntoView({ block: "nearest" });
    } catch { b.setAttribute("aria-expanded", "false"); toast(tx("share.failed")); }
  },
  async copycode() { try { await navigator.clipboard.writeText(sync.syncCode()); toast(tx("sync.copied")); } catch { toast(sync.syncCode()); } },
  syncoff() { sync.disconnect(); vers = []; reprefs(); head(); },
  async undo() {
    const v = vers[0];
    if (!v) return;
    try {
      await sync.restore(v.favs, stamp(new Date(v.updated > 1e14 ? v.updated / 1000 : v.updated)));
      favs = new Set(store.get("favs", []));
      vers = await sync.versions().catch(() => []);
      toast(tx("sync.undone"));
      quiet();
      reprefs();
    } catch { syncErr = tx("sync.unreachable"); reprefs(); }
  },
  livechip(b) { sheetOpen(locHtml(), "sm lc", b); $("#bsheet").setAttribute("aria-label", tx("settings.location")); },
  today(b) { Object.assign(TDW, { d: wdOf(S.date) > 4 && !weekendPage() ? D.days[S.day] : S.date, t: Math.round(S.t / 15) * 15 }); sheetOpen(tdBody(), "td", b); },
  tdday(b) { TDW.d = b.dataset.v; tdSync(); },
  tdstep(b) { TDW.t = Math.min(1320, Math.max(420, TDW.t + +b.dataset.v)); tdSync(); },
  tdgo() { setWhen(TDW.d, TDW.t); sheetClose(); },
  trendwe(b) { store.set("trendWeekend", !weekendOn()); b.setAttribute("aria-checked", weekendOn()); fill(); },
  trendweek(b) { setWhen(plusDays(S.auto && WEEKEND() ? D.days[0] : S.date, +b.dataset.v), S.t); focusOn(b.dataset.k); },
  whennow() { pickWhen(); showWhen(); sheetClose(); },
  usehome() { S.geo = null; store.set("homeMode", true); sheetClose(); topChips(); if (S.tab === "map" && E3) { drawPins(); reMapList(); } else render(); },
  update(b) {
    b.disabled = true;
    refresh().then(() => { toast(!isPoor() && (META.run || META.updated) ? tx("data.upToDate") : tx("data.failed")); reprefs(); });
  },
  locate() { sheetClose(); store.set("homeMode", false); locate(); },
  close(b) { const d = b.closest("dialog"); if (d && d !== sheet) d.close(); else closeSheet(); }, more() { S.more = true; fill(1); }, live() { S.live = true; fill(1); },
  clear() { store.set("spaceF", {}); S.area = S.bf = ""; S.max = 100; render("fpanel", tx("filter.cleared")); },
  clearrooms() { store.set("roomF", {}); Object.assign(S, { dur: 60, seats: 0, ra: "", rbf: "" }); render("fpanel", tx("filter.cleared")); },
  bmore() { S.bmore = true; fill(1); }, mmore() { S.mmore = true; fill(1); },
  fset(b) {
    const k = b.dataset.k2, v = b.dataset.v;
    if (k === "max") { const f = sf(); f.full = +v; setF("spaceF", f); S.max = +v; } else if (k === "sseats") { const f = sf(); f.seats = +v; setF("spaceF", f); } else set(k, v);
    if (k === "pg" || k === "meal") { head(); bubbles(); }
    if (S.tab === "trends") render("-"); else fill(1);
  },
  // a profile that is on goes off again: none of its filters
  prof(b) {
    const k = $("#bsheet").dataset.k, p = profiles(k)[+b.dataset.v];
    if (!p) return;
    useFilters(k, profileOn(k, filtersOf(k))?.name === p.name ? Object.fromEntries(Object.keys(p.filters).map((x) => [x, 0])) : p.filters);
    if (S.tab === "trends") render("-"); else fill(1);
  },
  profnew(b) {
    const eg = tx(`profile.example.${$("#bsheet").dataset.k}`);
    b.outerHTML = "";
    $("#bsheet .fhd").insertAdjacentHTML("afterend", `<form class="pform" id="pform"><input type="text" maxlength="24" placeholder="${tx("profile.name", { name: eg })}" aria-label="${tx("profile.nameLabel")}" autocomplete="off" enterkeyhint="done"><button class="btn main">${tx("common.save")}</button></form>`);
    $("#pform input").focus();
    placePop();
  },
  profdel(b) { dropProfile($("#bsheet").dataset.k, b.dataset.v); toast(tx("profile.deleted", { name: b.dataset.v })); },
  cleartrends() { S.td = 60; S.tlive = ""; render("-", tx("filter.cleared")); },
  mview(b) { S.mview = b.dataset.v; $$("[data-act=mview]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.v === S.mview)); fill(); },
  mtog(b) { const i = +b.dataset.v; S.mopen.has(i) ? S.mopen.delete(i) : S.mopen.add(i); fill(); },
  clearmensa() { setF("mensaHide", { mx: mh().mx }); S.maxp = 20; S.mra = S.mbf = ""; render("fpanel", tx("filter.cleared")); },
  mxclear() { setF("mensaHide", { ...mh(), mx: null }); render("fpanel"); },
  open(b) { const id = b.dataset.b; S.open.has(id) ? S.open.delete(id) : S.open.add(id); fill(1); focusOn("open" + id); }, play(b) { playT ? stopPlay() : play(b.dataset.for); },
  labsheet() {
    prefs.innerHTML = `<div class="in">${X0}<h2 id="pt">${tx("common.filters")} in a sheet</h2><p>On a phone this slides up from the bottom and keeps the list big behind it.</p>${slider("t", "When are you going?", T0(), 1290, 30, S.t, HOURT())}<div class="chips">${SF.slice(0, 6).map(([x, t, i]) => tchip("spaceF", x, t, i, tri(sf()[x]))).join("")}</div><p><a class="btn main" href="#study" data-act="pclose">Show study places</a></p></div>`;
    prefs.classList.add("bottom");
    prefs.showModal();
    prefs.addEventListener("close", () => prefs.classList.remove("bottom"), { once: true });
  },
};
/* sliders */
const knob = (e) => {
  const sl = e.closest(".sl"), k = e.dataset.range, v = +e.value;
  sl.style.setProperty("--v", (v - e.min) / (e.max - e.min));
  $("output", sl).textContent = SAY[k](v);
  e.setAttribute("aria-valuetext", SAY[k](v));
  return v;
};
let due = 0; const soon = (f) => { cancelAnimationFrame(due); due = requestAnimationFrame(f); };
const slide = (e) => {
  const k = e.dataset.range, v = knob(e);
  if (k === "mt") { if (S.t !== v) { S.t = v; soon(mapTime); } return; }
  if (S[k] === v) return; S[k] = v;
  if (k === "max") { const f = sf(); f.full = v >= 100 ? null : v; setF("spaceF", f); }
  if (k === "maxp") { const f = mh(); f.max = v >= 20 ? null : v; setF("mensaHide", f); }
  if (k === "t" && S.tab === "study") soon(() => patchFull(v)); else if (prefs.open) { /* the sheet in the Lab */ } else soon(() => fill(S.tab === "trends"));
};
document.addEventListener("input", (e) => {
  if (e.target.dataset?.range) { if (e.isTrusted) stopPlay(); slide(e.target); }
  if (e.target.matches?.("[data-words]")) {
    clearTimeout(slide.w);
    slide.w = setTimeout(() => { const f = mh(); f.words = e.target.value; setF("mensaHide", f); fill(); fsheetEdge("mensa"); }, 400);
  }
});
/* play the day */
let playT = 0; const stopPlay = () => {
  if (!playT) return;
  clearInterval(playT);
  playT = 0;
  const b = $(".play");
  if (b) { b.innerHTML = ic("play"); b.setAttribute("aria-label", tx("play.start")); }
};
const play = (k) => {
  const e = $(`[data-range="${k}"]`), b = $(".play");
  if (!e) return;
  if (+e.value >= +e.max) { e.value = e.min; slide(e); }
  b.innerHTML = ic("pause");
  b.setAttribute("aria-label", tx("play.stop"));
  playT = setInterval(() => { if (!e.isConnected || +e.value >= +e.max) return stopPlay(); e.value = +e.value + +e.step; slide(e); }, 620);
};
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href^='#place-'],a[href^='#room-'],a[href^='#dish-'],a[href^='#truck-']"); if (a) tapped = $("img", a.closest(".card,li,.li") || a);
  const mf = e.target.closest("[data-mfirst]"); if (mf) S.mfirst = +mf.dataset.mfirst;
  const b = e.target.closest("[data-act],[data-sub],[data-tchip],[data-save],[data-dfav],[data-drate],[data-rate],[data-pin],[data-zoom],[data-hit],[data-hour],[data-wk],[data-lab],[data-msel],[data-truck]");
  if (!b) return;
  const d = b.dataset;
  if (d.msel != null && !d.rate && !d.dfav) {
    if (e.target.closest("a,button")) return;
    if (innerWidth >= 1000 && $("#mprev")) {
      S.msel = +d.msel;
      const x = dishAt(S.msel);
      $("#mprev").innerHTML = mprev(x);
      $$(".drow.sel").forEach((r) => r.classList.remove("sel"));
      b.classList.add("sel");
    } else go(`#dish-${d.msel}`);
    return;
  }
  if (d.truck) { // a row, or a pin that wasn't dragged
    if (!e.target.closest("a") && !(e.detail && moved > 7 && b.matches(".pin"))) go(`#truck-${d.truck}`);
    return;
  }
  if (d.rate != null) { e.preventDefault(); if (d.rate) openScope(d.rate, "r", null); }
  else if (d.save) { e.preventDefault(); save(d.save); }
  else if (d.dfav) { e.preventDefault(); openScope(d.dfav, "fav"); }
  else if (d.drate) openScope(d.dish, "r", +d.drate);
  else if (d.act) { if (ACT[d.act]) ACT[d.act](b); }
  else if (d.hit) take(+d.hit);
  else if (d.hour) { setWhen(D.days[S.day], +d.hour); S.dur = 60; S.seats = 0; S.ra = ""; go("#rooms"); }
  else if (d.wk) { const [date, t] = d.wk.split("|"); pickTrendDay(date, +t); }
  else if (d.lab) {
    const [k, v] = d.lab.split(":");
    LB[k] = k === "area" ? v : v === "" ? null : +v;
    if (k === "day") LB.t = null;
    render();
    const det = b.closest("details");
    if (det) det.open = false;
  } else if (d.sub) {
    const [k, v] = d.sub.split(":");
    if (String(S[k]) === v) return;
    set(k, v);
    if (R[S.tab] && !["tr", "meal", "saved", "pg"].includes(k) && !(S.tab === "trends" && k === "tday" && S.tr === "places")) {
      for (const x of $$(`[data-subs="${k}"] button`)) x.setAttribute("aria-pressed", x === b);
      b.scrollIntoView({ block: "nearest", inline: "center", behavior: scrolling() });
      if (k === "day") { if (S.day === WD) S.from = Math.max(480, Math.min(1260, T0())); const s = $("#sl-from"); if (s) { s.value = S.from; knob(s); } }
      if (k === "tday" && S.tr === "rooms") fillCols(); else fill(1);
      $("#say").textContent = count() || "";
    } else render(d.k);
  } else if (d.tchip) {
    const [st, k] = d.tchip.split(":"), f = store.get(st, {}) || {}, v = tri(f[k]), [, name, icon] = chipsOf(st).find((x) => x[0] === k);
    f[k] = isAllergenKey(k) ? (v ? 0 : -1) : v === 0 ? 1 : v === 1 ? -1 : 0;
    setF(st, f);
    b.outerHTML = tchip(st, k, name, icon, tri(f[k]));
    if (prefs.open) return;
    fill(1);
    fcnt();
    if (S.tab === "study") numbers();
    $("#say").textContent = count() || "";
  } else if (d.pin) { if (e.detail && moved > 7 && b.matches(".pin")) return; pick(d.pin, b.closest("#mlist") ? "list" : "pin"); }
  else if (d.zoom && E3?.q) {
    E3.follow = null;
    if (d.zoom === "turn") E3.fly({ az: E3.g.az + 45 });
    else if (d.zoom === "me") {
      if (door3) E3.fly({ x: door3[0], y: door3[1], d: 900, az: 20, tilt: 46 });
      else if (!S.geo && D.b[S.at] && D.b[S.at].c !== S.mapc) { S.mapc = D.b[S.at].c; S.mapb = null; render(); }
    } else E3.zoom(+d.zoom);
  }
});
const numbers = () => {
  const base = studyBase();
  for (const b of $$('[data-subs="area"] button')) { const k = b.dataset.sub.slice(5), n = base.filter((s) => !k || areaOf(s.b) === k).length; $(".num", b).textContent = n; }
};
const fillCols = () => {
  const old = $$(".col").map((c) => c.style.getPropertyValue("--p"));
  fill();
  const C = $$(".col"), to = C.map((c) => c.style.getPropertyValue("--p"));
  C.forEach((c, i) => c.style.setProperty("--p", old[i]));
  void document.body.offsetWidth;
  C.forEach((c, i) => c.style.setProperty("--p", to[i]));
};
document.addEventListener("change", (e) => {
  const k = e.target.dataset?.set, r = e.target.dataset?.range;
  if (r === "max" || (r === "t" && S.tab === "study")) { fill(1); numbers(); }
  if (e.target.matches("[data-trucks]")) {
    store.set("showTrucks", e.target.checked); index();
    if (S.tab === "mensa") fill(); else if (S.tab === "map") mapTime();
    return;
  }
  if (e.target.matches("[data-traces]")) { setF("mensaHide", { ...mh(), [TRACES]: e.target.checked ? -1 : 0 }); if (S.tab === "mensa") fill(1); fsheetEdge("mensa"); return; }
  if (e.target.matches("[data-still]")) { if (e.target.checked !== S.still) ACT.still(); return; }
  if (!k) return;
  if (k === "look") return look(e.target.value === "auto" ? "" : e.target.value);
  
  if (k === "sseats") { const f = sf(); f.seats = +e.target.value; setF("spaceF", f); fill(1); fcnt(); return; }
  if (k === "pmin") { const f = mh(); f.min = e.target.value === "" ? null : +e.target.value; setF("mensaHide", f); fill(1); return; }
  set(k, e.target.value); if (k === "at") moveTo(S.at); else if (prefs.open) { render("-"); head(); if (k === "uni") reprefs(); } else fill(1);
});
const atLabel = () => { $("#at b").textContent = bname(S.at); };
const moveTo = (b, geo) => {
  S.at = b;
  atLabel();
  if (!hits.hidden) showHits();
  if (!geo) store.set("at", b);
  if (!geo) S.geo = null;
  head();
  if (S.tab === "map") { S.mapc = D.b[b].c; S.mapb = null; }
  bubbles();
  render(S.tab === "map" ? undefined : "-", tx("way.from", { name: bname(b) }));
};
addEventListener("resize", () => { pill(); if (S.tab === "map") { sizeMap(); force3 = 1; } }); document.fonts.ready.then(pill);
// a photo that doesn't load: a dish's as it was before it was made smaller, else its fallback (the model of the building), else nothing
document.addEventListener("error", (e) => {
  const t = e.target;
  if (t.tagName !== "IMG" || trucks.picGone(t)) return;
  if (asItWas(t.src)) t.src = asItWas(t.src);
  else if (t.dataset.fb) { t.src = t.dataset.fb; delete t.dataset.fb; }
  else if (t.closest(".osm2")) t.closest(".osm2").classList.add("off");
  else if (t.closest(".dc .ph, .dp, .dd .xph")) t.outerHTML = noPic;
  else if (t.closest(".hits")) t.outerHTML = `<span class="ic">${ic(found[t.closest("[data-hit]")?.dataset.hit]?.ic || "fork")}</span>`; else if (t.closest(".scp")) t.outerHTML = ic("fork"); else t.style.visibility = "hidden";
}, true);

/* ---- Fresh data every minute; another device's hearts come in with it ---- */
const quiet = () => { if (paused) { dropped = true; return; } badge(); head(); if (sheet.open || prefs.open || $(".sl input:active") || playT) return; const main = $("#main");
  if (S.tab === "map") return keepFocus(main, mapTime);
  if (S.tab === "timetable") return timetable?.tick();
  if (S.tab === "dayplan") return dayPlanPart?.tick();
  if (["home", "saved", "predict", "lab"].includes(S.tab)) { if (drawn.get(main) !== V[S.tab]()) render(); else if (S.tab === "home") bandPaint(false); }
  else if (S.tab === "study" && !!$(".pgn") !== examOn()) render("-"); // a new day began or ended exam mode
  else if (!$("#res") || drawn.get($("#res")) !== R[S.tab]()) fill();
};
const wknote = (t) => `<span class="wknote">${ic("cal")}<span>${t}</span></span>`;
// Old data or offline: a bell with a badge next to Today, the note in its popover
// TODO(data): a "New version available" item needs a signal from the service worker
const stale = () => {
  const el = $("#stale"), bell = $("#bellBtn"), t = META.run || META.updated, old = t && nowMs() - t > 60 * 60e3, off = isPoor() && !store.trial;
  const show = (old || off) && !(old && !off && S.staleHid === t);
  bell.hidden = !show;
  if (!show && el.matches(":popover-open")) el.hidePopover();
  document.body.classList.toggle("hasstale", show);
  el.innerHTML = `<div class="pv"><button type="button" class="pvx" popovertarget="stale" popovertargetaction="hide" aria-label="${tx("common.close")}">${ic("x")}</button><div class="pvh"><b>${tx("stale.title")}</b>${off ? "" : `<button type="button" data-act="stalehide">${tx("stale.dismiss")}</button>`}</div><div class="nti"><div><span class="ic">${ic(off ? "cloud" : "clock")}</span><span class="tx"><b>${off ? tx(isOff() ? "stale.offline" : "offline.slow") : tx("stale.old")}</b><small>${off ? tx("stale.offlineText", { time: stamp(t) }) : tx("stale.oldText", { time: stamp(t) })}</small></span><i class="nd"></i></div>${off ? "" : `<button type="button" class="nb" data-act="update">${ic("refresh")}${tx("stale.refresh")}</button>`}</div></div>`;
  savedNote(off || old ? t : null); legiAgain(); syncAgain();
};
// The quiet line on the page: from when the numbers are, as long as they are saved ones
const WITHOUT_NUMBERS = ["timetable"];
const savedLine = (t = savedFrom) => (t ? `${ic("cloud")}<span>${tx("offline.savedFrom", { time: stamp(t) })}</span>` : "");
let savedFrom = null;
const savedNote = (t) => {
  savedFrom = t;
  if (t && S.tab !== "map" && !$("#main > .savedat") && $("#main").firstChild) $("#main").insertAdjacentHTML("beforeend", `<p class="savedat wrap" hidden></p>`);
  for (const el of $$(".savedat")) { const html = store.trial || WITHOUT_NUMBERS.includes(S.tab) ? "" : savedLine(); if (el.innerHTML !== html) el.innerHTML = html; el.hidden = !html; }
};
let syncFailedAt = 0; // when the sync service couldn't be reached the last time, for the account's panel (js/login/panel.js)
const pullFavs = async () => {
  try { const ch = await sync.pull(); if (ch) favs = new Set(store.get("favs", [])); return ch; } catch (e) {
    if (e.code === "gone") { syncErr = tx("sync.gone"); loginPart?.opened(); } /* perhaps the login is over too */ else syncFailedAt = realMs();
    return false;
  } finally { loginPart?.drawSync(); }
};
const refresh = async () => {
  if (await load()) { index(); bubbles(); stale(); quiet(); }
  if (isOff() || store.trial) return;
  sendWaiting(); await Promise.all([pullFavs(), ratingsOld() && loadRatings()]); quiet();
};
// Answers that came late are on the device now (sw.js): shown without asking again
let lateCame = false;
const showLate = async () => {
  if (!META.loaded) { lateCame = true; return; }
  if (store.trial || !await load(true)) return;
  index(); bubbles(); stale(); quiet();
};
// Offline the pages say at once what they don't know any more; back online there are new numbers without a tap
for (const net of ["online", "offline"]) addEventListener(net, () => { stale(); if (META.loaded && !store.trial) refresh(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && META.loaded && !store.trial) refresh(); });

// The labels "Closes in 25 min" on the full minute, and at once when the phone is unlocked or the page comes back: without the
// network, and without drawing the page again. Only when something has closed or the half hour changed the page itself follows
const minute = () => {
  if (document.hidden || !META.loaded || store.trial) return; // the tour isn't disturbed
  const t = S.t; followClock();
  if (paintClosing() || S.t !== t) { index(); quiet(); }
};
const everyMinute = () => { minute(); setTimeout(everyMinute, 60e3 - (realMs() % 60e3) + 20); };
document.addEventListener("visibilitychange", minute); addEventListener("pageshow", minute);

/* ---- Add the app to your phone (addapp.js) ---- */
const typing = () => document.activeElement?.matches("input:not([type=range],[type=checkbox],[type=radio]), textarea, select");
// Something is open or being used: nothing may come up by itself then
const inTheWay = () => !!$("dialog[open], #bsheet, #dmenu, :popover-open, .ask:is(.full, .float), input:active") || typing() || fingers.size > 0;
const addApp = initAddApp({
  open(html) {
    if (prefs.open) prefs.close();
    sheetOpen(html, "addhow");
    const el = $("#bsheet");
    el.setAttribute("aria-label", tx("settings.addTitle"));
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  },
  refill: sheetFill,
  close() { if ($("#bsheet.addhow")) sheetClose(); },
  busy: inTheWay,
  changed: listHeight,
});
Object.assign(ACT, addApp.actions);

/* ---- Study buddy (buddy.js): null while it is switched off, then nothing of it is loaded or shown ---- */
let buddy = null;
const pals = () => (store.trial ? null : buddy); // not in the tour
const buddyUi = {
  S, esc, ic, near, dist, toast,
  data: () => D,
  busy: () => !!store.trial, // the tour isn't disturbed
  pinsChanged() { if (S.tab === "map" && E3?.q) drawPins(); },
};
const useBuddy = async () => {
  buddy = await startBuddy(buddyUi); if (!buddy) return;
  Object.assign(ACT, buddy.actions); buddyUi.pinsChanged();
};

/* ---- Stars and reports for places (js/places/): loaded once the service says that it has them, null until then ---- */
let said = null;
const usePlaces = async (now) => {
  if (features().places && !said) {
    said = (await import("./js/places/main.js")).start({
      esc, ic, stars: starBtns, device: devId, busy: () => !!store.trial,
      today: (key) => (key.startsWith("room:") ? D.days[S.day] : viewDate()) === todayIso(), // which day the page shows it for
    });
    Object.assign(ACT, said.actions);
  }
  said?.learn(features().places ? now : null);
};

/* ---- Login by email (js/login/), in Settings, Sync, and behind the account button in the top bar: null while LOGIN in js/service.js is off or
   the service doesn't have it, then nothing of it is loaded or shown. Who is logged in keeps the button while the service can't be reached ---- */
let loginPart = null, loginComes = null; // loginComes: while it is loaded, so that it starts only once
const useLogin = async () => {
  if (loginPart) return loginPart.drawButton();
  if (!loginOn() && !(loginMayBeOn() && localStorage.getItem("login"))) return;
  await (loginComes ??= startLogin().finally(() => { loginComes = null; }));
};
const startLogin = async () => {
  loginPart = await (await import("./js/login/main.js")).start({
    esc, ic, stamp, typing, isPhone: smallMap, toast: (t) => toast(t), changed: () => reprefs(), settings: () => openPrefs("syncsec"),
    syncFailed: () => isOff() || syncFailedAt > sync.lastSynced(),
    synced(done = true) { if (done) { syncErr = ""; vers = []; } favs = new Set(store.get("favs", [])); quiet(); head(); },
  });
  Object.assign(ACT, loginPart.actions); if (!typing()) reprefs();
};

/* ---- Feedback (js/feedback/): a form, loaded when somebody opens it in Settings or by the link #feedback (privacy.html). Nothing of it
   shows until the service has said that it takes messages ---- */
let messageForm = null, serviceSaid = false, linkWaits = false; // serviceSaid: it has answered, or can't be reached
const feedbackOn = () => !!features().feedback;
const feedbackRow = () => srow("msg", "vi", tx("feedback.write"), ic("go"), "feedback", store.get("feedback", null) ? tx("feedback.unsent") : tx("feedback.kinds"));
const feedbackUi = {
  esc, ic, toast: (t) => toast(t), changed: () => reprefs(),
  phone: smallMap,
};
ACT.feedback = async () => {
  try {
    messageForm ??= (await import("./js/feedback/main.js")).start(feedbackUi);
    Object.assign(ACT, messageForm.actions); messageForm.open();
  } catch (e) { console.warn(e); toast(tx("feedback.formFailed")); }
};
// The link may be opened before the service has said what it has
const feedbackLink = () => {
  linkWaits = !serviceSaid; if (linkWaits) return;
  if (feedbackOn()) ACT.feedback(); else toast(tx("feedback.closed"));
};
const serviceAnswered = (hadForm) => {
  serviceSaid = true;
  if (feedbackOn() !== hadForm && !typing()) reprefs();
  if (linkWaits) feedbackLink();
};

/* ---- Timetable (js/timetable/): a page of its own behind Settings, loaded when it is opened. It is only in this browser: nothing of it is
   synced, sent or counted ---- */
let timetable = null, tableWait = null, tableFailed = false;
const tableRow = () => srow("cal", "gr", tx("head.timetable"), ic("go"), "timetable", store.get("lessons", null) ? tx("timetable.row") : tx("timetable.rowNone"));
// "HG E 3" → the addresses of the room, its building and the building on the map, "" for what the site doesn't know
const roomAt = (text) => {
  const same = (t) => t.toUpperCase().replace(/[\s-]+/g, " ").trim(), wanted = same(text), room = D.rooms.find((r) => same(r.title) === wanted), b = wanted.split(" ")[0];
  return { href: room ? `#room-${room.i}` : "", building: D.b[b] ? `#bld-${b}` : "", map: D.b[b] ? `#map-rooms-${b}` : "" };
};
const tableUi = {
  toast: (t) => toast(t), say: (t) => { $("#say").textContent = t; }, isPhone: smallMap, isStill: () => calm.matches,
  roomAt, roomNames: () => D.rooms.map((r) => r.title),
};
const wantTable = () => tableWait ??= import("./js/timetable/main.js").then((m) => m.start(tableUi)).then((part) => { timetable = part; Object.assign(ACT, part.actions); })
  .catch((e) => { tableWait = null; tableFailed = true; console.warn(e); }).then(() => { if (S.tab === "timetable") render(); });
V.timetable = () => {
  if (timetable) return timetable.html();
  if (!tableFailed) wantTable();
  return `<div class="wrap view"><div class="none-yet"><p>${tableFailed ? tx("timetable.failed") : tx("common.loading")}</p>${tableFailed ? `<button class="btn main" type="button" data-act="timetable">${tx("common.tryAgain")}</button>` : slowly()}</div></div>`;
};
ACT.timetable = () => { if (prefs.open) prefs.close(); tableFailed = false; if (S.tab === "timetable") render(); else go("#timetable"); };

/* ---- Day plan (js/dayplan/): the second page behind Settings, made out of the timetable and what the pages show. Loaded when it is opened;
   nothing of it is sent or counted either ---- */
let dayPlanPart = null, planWait = null, planFailed = false, planPopup = false; // planPopup: a popup was opened for another time than now
const planUi = {
  ...tableUi, today: todayIso, minute: () => NOW, raw: () => RAW, uni: () => S.uni, filters: () => mh(), trucksOn: () => trucksOn(),
  places: () => D.spaces, mensas: () => D.mensas, hasBuilding: (b) => !!D.b[b], uniOfRoom: (r) => r.uni || uniOf(r.building), ofUni, walk, dishKey,
  hoursOf, placeClosure, usual, truckShut, roomsShut: (b, date) => roomsShut(b, date, false), uniClosed: (uni, date) => closureOf(date, { uni }),
  mayDiffer: (date) => ["eth", "uzh"].some((uni) => ofUniversity({ uni }, S.uni) && (mayDiffer("study", uni, date) || mayDiffer("mensa", uni, date))),
  mensaOut: (m) => mxOut(m), fits: (d) => fits({ raw: d }), unsure: (d) => unsure({ raw: d, pred: false }), hidesAllergens: () => !!noAllergens(),
  // A popup shows the time the pages show: that of the plan while it is open. A page keeps it, with "Back to now" at the top
  open(address, date, minute) {
    if (date !== todayIso() || Math.abs(minute - NOW) > 30) { putWhen(date, Math.floor(minute / 30) * 30); index(); planPopup = !/^#(map|mensa)/.test(address); topChips(); }
    go(address.startsWith("dish:") ? `#dish-${dishNo(address.slice(5))}` : address);
  },
};
sheet.addEventListener("close", () => { if (!planPopup) return; planPopup = false; if (S.tab === "dayplan") { pickWhen(); index(); topChips(); } });
const wantPlan = () => planWait ??= import("./js/dayplan/main.js").then((m) => m.start(planUi)).then((part) => { dayPlanPart = part; Object.assign(ACT, part.actions); })
  .catch((e) => { planWait = null; planFailed = true; console.warn(e); }).then(() => { if (S.tab === "dayplan") render(); });
V.dayplan = () => {
  if (dayPlanPart) return dayPlanPart.html();
  if (!planFailed) wantPlan();
  return `<div class="wrap view"><div class="none-yet"><p>${planFailed ? tx("dayplan.failed") : tx("common.loading")}</p>${planFailed ? `<button class="btn main" type="button" data-act="dayplan">${tx("common.tryAgain")}</button>` : slowly()}</div></div>`;
};
ACT.dayplan = () => { if (prefs.open) prefs.close(); planFailed = false; if (S.tab === "dayplan") render(); else go("#dayplan"); };

/* ---- "Outside" on the map: velo parking, fountains, shared bikes (js/outdoor/). Loaded only once somebody taps the button or has left
   a switch on: until then this is all there is of it. What it gets here is all it knows of the map ---- */
let outLayer = null, outsideWait = null;
const outsideOn = () => store.get("outside", []) || [];
const outsideBtn = () => {
  const n = outsideOn().length;
  return `<button type="button" class="outbtn${n ? " set" : ""}" data-act="outside" data-for="map" data-k="outside" aria-haspopup="dialog" aria-label="${n ? tx("outside.nOn", { n }) : tx("outside.title")}">${ic("leaf")}<span>${tx("outside.title")}</span>${n ? `<em>${n}</em>` : ""}</button>`;
};
const outsideLine = (b) => { const text = outLayer?.line(b) || ""; return `<p class="xs oline" data-oline="${b}"${text ? "" : " hidden"}>${text}</p>`; };
const VIEW_ANGLE = 28 * Math.PI / 180; // of the camera in map3d.js
const outsideUi = {
  esc, ic, go, keepFocus, away: awayTo, route: mapsAt, from: () => bname(S.at), list: (html) => sheetOpen(html, "outsheet"),
  phone: /android/i.test(navigator.userAgent) ? "android" : /iPhone|iPad/.test(navigator.userAgent) ? "ios" : "",
  saved: outsideOn, keep: (on) => store.set("outside", on), campus: () => S.mapc,
  visible: () => S.tab === "map" && !document.hidden && !store.trial, // the tour isn't disturbed
  redraw() { if (S.tab === "map" && $("#gl")) outLayer?.draw($("#gl")); },
  // metres east and north
  flat([lat, lon]) { const [x, y] = lv95(lat, lon); return { x, y }; },
  onMap([lat, lon]) {
    const M = window.MODEL?.[LAND[S.mapc]], [e, n] = lv95(lat, lon);
    return !!M && Math.abs(e - M.e) < M.w / 2 - 30 && Math.abs(n - M.n) < M.d / 2 - 30;
  },
  view: () => E3?.q && E3.key === LAND[S.mapc] ? { w: E3.w, h: E3.h, scale: E3.h / (2 * Math.tan(VIEW_ANGLE / 2) * E3.c.d), project: ([lat, lon]) => spotAt(lat, lon) } : null,
  // Goes there, near enough to tell things apart that are some metres away from each other. False if it can't
  closer(pos, metres) {
    if (metres < 8 || E3.g.d < 270) return false;
    const [x, y] = edgeAt(...pos); E3.fly({ x, y, d: Math.min(E3.g.d / 1.6, metres * E3.h / 30) }); return true;
  },
};
const wantOutside = () => outsideWait ??= import("./js/outdoor/main.js").then((m) => (outLayer = m.start(outsideUi)))
  .catch((e) => { outsideWait = null; console.warn(e); return null; });
const showOutside = () => { if (outLayer || outsideOn().length) wantOutside().then((layer) => layer?.shown()); };

/* ---- Guided tour: tour.js, loaded when it is needed. When it comes by itself: tour-due.js ---- */
// What the tour changes to show the pages as a new visitor sees them: no filters, every campus, at the ETH main building
const TRIED = ["uni", "area", "bf", "mra", "mbf", "max", "maxp", "meal", "more", "live", "mmore", "mapk", "mapc", "mapb", "prev", "auto", "date", "t", "day", "md", "tday", "from",
  "at", "geo", "sort", "msort", "mmv", "exam", "pg", "snow", "wx"];
const NEWCOMER = { uni: "", area: "", bf: "", mra: "", mbf: "", max: 100, maxp: 20, more: false, live: false, mmore: false, mapk: "study", mapc: "Zentrum", mapb: null,
  at: "HG", geo: null, sort: "near", msort: "near", mmv: "dishes", exam: "auto", pg: 0, snow: null };
// Its content is always the same (js/tour/content.js): the live data waits meanwhile. Without it the tour shows the live data
// On an iPhone or iPad (each browser there is Safari inside) the tour runs on pictures of the pages, where it is shown as on a phone
const isIOS = () => /iPhone|iPod|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const tourPictures = () => { const kind = globalThis.testMode?.tour(); return kind ? kind === "pictures" : isIOS() && smallMap(); };
// The pages stay as they are under the pictures: nothing of them is updated or drawn meanwhile
let paused = false;
// What came while the tour was running: newer data, and where you are
const catchUp = () => {
  const late = foundLate; foundLate = null; late?.();
  if (dropped) { dropped = false; refresh(); }
};
const tourPause = () => {
  tourUndo = ({ to, left } = {}) => {
    tourUndo = null; store.trial = null; paused = false; tourUi.calm(null); favs = new Set(store.get("favs", [])); badge(); E3?.still(false);
    if (to) { history.replaceState(null, "", `#${to}`); show(to); scrollTo({ top: 0, behavior: "instant" }); }
    if (left) showWhen(); // the browser's Back drew another page under them
    catchUp();
  };
  store.trial = new Map(); paused = true; loads++; E3?.still(true);
  return tourUndo;
};
let tourUndo = null;
const tourBegin = async () => {
  const shows = await (await import("./js/tour/content.js")).tourContent();
  const was = Object.fromEntries(TRIED.map((k) => [k, S[k]])), live = { D, RAW, meta: { ...META } };
  const page = { tab: S.tab, hash: location.hash, top: scrollY, side: !!$("#mv.sidehid"), view: S.tab === "map" && E3?.q ? { ...E3.g } : null };
  tourUndo = (how) => { tourUndo = null; tourEnd(was, live, page, how); };
  store.trial = new Map([["showTrucks", !shows]]); favs = new Set(); E3?.still(true);
  Object.assign(S, NEWCOMER, { wx: !isLimited() });
  if (shows) { showMoment(shows.moment); files = shows; RAW = {}; await load(); }
  pickWhen();
  // no dishes for this meal, e.g. late on a Friday: the other one
  const [meal, other] = S.meal === "lunch" ? ["lunch", "dinner"] : ["dinner", "lunch"];
  if (!menu(S.md).length) { S.meal = other; if (!menu(S.md).length) S.meal = meal; }
  index();
  return tourUndo;
};
// Everything as it was. drawn: the tour showed pages; to: another page than the old one; left: the browser's Back was used
const tourEnd = (was, live, { tab, hash, top, side, view }, { to, drawn, left }) => {
  store.trial = null; favs = new Set(store.get("favs", [])); warming = null;
  showMoment(null); files = SITE_FILES; loads++;
  ({ D, RAW } = live); Object.assign(META, live.meta);
  document.documentElement.classList.remove("tour-shows"); E3?.still(false); tourUi.calm(null);
  if (was.auto) pickWhen(); else { tick(); putWhen(was.date, was.t); }
  const { date, t, day, md, tday } = S; // following the clock: now, not the time the tour began
  Object.assign(S, was, was.auto ? { date, t, day, md, tday } : {});
  index(); bubbles(); badge(); stale(); atLabel(); // the plates at the top by your own filters again
  catchUp();
  if (left) return showWhen();
  if (!drawn && !to) return null;
  history.replaceState(null, "", to ? `#${to}` : hash || location.pathname + location.search);
  mapView = to ? null : view;
  show(to || tab);
  S.prev = was.prev;
  scrollTo({ top: to ? 0 : top, behavior: "instant" });
  if (side && !to) tourUi.panel(false);
  return null;
};
// Shows a page or a popup without a new entry in the browser's history
const visit = (hash) => { history.replaceState(null, "", hash); read(); };
// The map is built and drawn once at its real size before anybody sees it, so that nothing is left to do when it opens
let warming = null;
// What takes longer than a picture on the screen is done while the tour stands still
const tourStands = async () => { while ($("#tour.busy") && S.tab !== "map") await new Promise((ok) => setTimeout(ok, 100)); };
// false: not now, the map is on the page. Then again with the next page, see show()
const warmMap = async () => {
  const key = LAND[S.mapc], late = () => !store.trial || S.tab === "map";
  await Promise.all([loadMap3(key), document.fonts.load("800 20px Nunito")]);
  if (late()) return false;
  newMap(); E3.o.wait = tourStands;
  await E3.load(key, window.MODEL[key]); await tourStands();
  if (late() || cv3.isConnected) return false; // the start page shows it already
  sizeMap(document.documentElement); door3 = homeDoor();
  E3.up.value = 1; E3.fly(fit(spots()), true); E3.way(); E3.rings(door3, [307, 615]); paintMap(true);
  E3.N.value = E3.night; E3.L.value = E3.lights; E3.step(0);
  return true;
};
// From its first page on: what the page behind the welcome card doesn't need yet
const tourShows = () => { document.documentElement.classList.add("tour-shows"); atLabel(); badge(); stale(); };
const tourUi = {
  S,
  minutes: (b) => walk(S.at, b),
  map3d: () => E3, // for scripts/render_tour.mjs
  begin: tourBegin, pause: tourPause, pictures: tourPictures,
  // While the welcome card is read
  ahead() {
    if (thrifty()) return;
    fetchPhotos([...firstPhotos("study"), ...["study", "mensa", "home"].map(heroPic), ...firstPhotos("mensa")]);
    tourUi.warm();
  },
  warm() {
    if (warming) return;
    const mine = warming = warmMap().catch((e) => { console.warn(e); return false; }).then((done) => { if (!done && warming === mine) warming = null; });
  },
  started: tourStarted,
  // The language on the welcome card. again(card): the card comes back once the page is loaded in the new one
  languageSelect, speak, again: comeAgain,
  // What decides which tour runs (js/tour/motion.js): Animations, if it was ever set by hand, and Reduce Motion on the device, asked again each time
  motion: () => { const still = store.get("still", null); return { byHand: still == null ? null : !still, device: matchMedia(motion.media).matches }; },
  onMotion: (then, signal) => motion.addEventListener("change", then, { signal }),
  // That tour runs now: true is the one for Reduce Motion. null: no tour any more
  calm(is) { tourCalm = is; showCalm(); },
  // The map wears the season (false: switched off in Settings), for the pictures
  wearsSeason: () => { const picked = pickedSeason(); return picked ? picked !== "none" : S.seasons; },
  has: () => ({ places: D.spaces.length > 0, dishes: menu(S.md).length > 0 }),
  redraw() { tourShows(); showWhen(); },
  show(page) {
    tourShows(); store.set("mensaHide", {}); visit(`#${page}`);
    if (page !== "map" && !thrifty()) tourUi.warm(); // it couldn't be done yet if the page before showed the map
  },
  open(link) { visit(link.getAttribute("href")); },
  shut() { sheetClose(); closeMenu(); if (sheet.open) sheet.close(); },
  panel(up) { const b = $(".mhide"); if (b && $("#mv").classList.contains("sidehid") === up) ACT.mhide(b); },
  unpick() { if (S.mapb) pick(null); },
  clean() {
    if (!Object.keys(mh()).length) return;
    store.set("mensaHide", {});
    if (S.tab === "mensa") render("-");
  },
};
// again: the welcome card as it was before the page loaded in another language. Then it was already counted
const openTour = async (again) => {
  if (prefs.open) prefs.close();
  tourUi.shut(); addApp.later(); if (!again) tourShown();
  try { await (await import("./tour.js")).startTour(tourUi, again); } catch (e) {
    tourUndo?.({}); console.warn(e); toast(tx("tour.failed"));
  }
};
ACT.tour = () => { if (isOff() && tourPictures()) toast(tx("legi.offline")); else openTour(); }; // its pictures aren't on the device
// By itself only on the start page, with internet, once its data is there and nothing else is open. "Add to phone" lets it go first
const tourComes = () => isTourDue() && !isPoor() && !linkWaits && !document.hidden && S.tab === "home" && D.spaces.length > 0 && innerHeight >= 480;
const offerTour = (tries = 20) => {
  if (!tourComes()) return;
  if (!inTheWay()) openTour(); else if (tries) setTimeout(offerTour, 1000, tries - 1);
};
const visitTour = () => {
  lookIn(); if (!tourComes()) return;
  addApp.later(); setTimeout(offerTour, 600);
};
document.addEventListener("visibilitychange", () => { if (document.hidden) lookAway(); else visitTour(); });

/* ---- On the device for offline (js/offline/keep.js, sw.js) ---- */
// The campuses somebody uses: the one they are at or have chosen, and those of the rooms in their timetable
const myCampuses = () => {
  const kept = store.get("lessons", null), rooms = [...(kept?.slots || []), ...(kept?.own || [])].map((x) => String(x?.room || "").trim().split(/[\s-]/)[0].toUpperCase());
  return [...new Set([S.at, ...rooms.filter((b) => BUILDINGS[b])].map(campusOf).filter((c) => LAND[c]))];
};
const picturesOf = (campus) => [...RENDERS].filter((b) => campusOf(b) === campus || CAMPUS_PIC[campus] === b).map(render3);
const offlineUi = {
  lang, ic, stamp, toast: (text) => toast(text), fresh: () => showLate().catch((e) => console.warn(e)),
  needs: () => ({
    campuses: myCampuses(), all: CAMPUSES, filesOf: (c) => [`img/model/${LAND[c]}.js`, ...picturesOf(c)],
    always: ["vendor/three.min.js", ...CAMPUSES.map(campPic), ...new Set(Object.values(PICS).map(heroPic))],
  }),
};
Object.assign(ACT, offline.actions, { reload() { location.reload(); }, mapagain() { $("#mload").innerHTML = `<p>${tx("map.building")}</p>`; startMap(); } });

/* ---- Photos (photos.js) ---- */
// Loaded ahead: what Study places and Mensa show first, then the pictures at the top of the pages
const firstPhotos = (tab) => {
  const page = document.createElement("template");
  page.innerHTML = R[tab](); // in a template nothing is loaded yet
  return $$("img", page.content).slice(0, innerWidth < 760 ? 8 : 12).map((im) => im.getAttribute("src"));
};
const photosAhead = () => [
  ...["study", "mensa"].filter((tab) => tab !== S.tab).flatMap(firstPhotos),
  ...new Set(Object.values(PICS).map(heroPic)),
];
// The servers of the photos the page starts with
const photoServers = () => {
  const page = location.hash.slice(1);
  if (/^(mensa|dish|truck)/.test(page)) return ["https://idapps.ethz.ch", "https://app.food2050.ch"];
  return /^(home|study|place|$)/.test(page) ? [ETH] : [];
};

/* ---- Start ---- */
// The page opens on the map: its files come together with the data, not after it
const mapFirst = () => {
  const at = location.hash.match(/^#map(?:-(?:study|rooms|mensa)-(\w+))?$/); if (!at) return;
  const campus = campusOf(at[1] || S.at);
  loadMap3(LAND[campus]).catch(() => { /* the map says so itself */ });
};
(async () => {
  const again = cardAgain();
  mapFirst(); openWay(photoServers()); startPhotos(); offline.listen(offlineUi);
  await load();
  index();
  if (!D.b[S.at]) S.at = "HG";
  atLabel();
  S.mapc = D.b[S.at]?.c || "Zentrum";
  bubbles();
  badge();
  stale();
  read(); if (lateCame) offlineUi.fresh();
  if (again) openTour(again);
  visitTour();
  addApp.start();
  useBuddy().catch((e) => console.warn(e));
  // TEST MODE: what its panel (js/test/) may use of the app; nothing without it
  globalThis.testMode?.connect({ S, ACT, SEASONS, data: () => D, map3d: () => E3, refresh, showWhen, render, go, toast });
  if (isPoor()) keptAnswer();
  if (store.get("service", null)?.features?.login) useLogin().catch((e) => console.warn(e)); // who is logged in doesn't wait for the service
  loadRatings().then(() => { if (Object.keys(RAT).length) quiet(); });
  sendWaiting(); pullFavs().then((changed) => { if (changed) quiet(); });
  if (store.get("geoOk", false) && navigator.permissions) navigator.permissions.query({ name: "geolocation" }).then((p) => { if (p.state === "granted") locate(true); }).catch(() => {});
  everyMinute();
  setInterval(() => { if (!document.hidden && !store.trial) refresh(); }, 60e3); // the tour isn't disturbed
  offline.start();
  if (await loadAhead(photosAhead)) Object.keys(PICS).forEach(loadPic);
})();

document.addEventListener("input", (e) => {
  if (e.target.id !== "pksearch") return;
  const q = e.target.value.trim().toLowerCase();
  let n = 0;
  for (const x of $$("#pkgrid button")) { const ok = q ? x.dataset.q.includes(q) : x.dataset.here === "true"; x.hidden = !ok; n += ok; }
  const p = $("#pkn");
  if (p) p.textContent = pkCount(n);
});
