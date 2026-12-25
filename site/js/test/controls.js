// The rows of the panel. A new control is one entry in CONTROLS (a menu) or BUTTONS (something to fire).
//   id        where the choice is kept (state.js); the fakes read it with fake(id)
//   options   [value, text], the first one is the real thing; or a function of the app
//   then      what the app must do after a change: "data" load again, "reload" the page, or a function (app, value)
import { fake, now, iso, raw, appSet, appGet, appGone, appReal } from "./state.js";
import { SAMPLE_CODE } from "./network.js";
import { FRIEND } from "./buddy.js";
import { loginState } from "./login.js";
import { examSessions } from "./data.js";
import { askTimes, brokenFile, harmfulFile, newerFile, timetableAt } from "./timetable.js";
import { dayPlanAt } from "./dayplan.js";
import { effects, leaveOut, seasonEffects } from "./map.js";

const HOUR = 3600e3, DAY = 24 * HOUR;
const $ = (q) => document.querySelector(q);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/* ---- What some choices have to set up ---- */
// With a picked season the switch for falling snow is left alone: the season decides
export const seasonSnow = (app) => { app.S.snow = fake("season") ? null : appGet("snow", null); };
const ADDAPP = {
  first: () => ({}),
  hour: () => ({ lastClosed: now() - HOUR - 1000 }),
  day: () => ({ lastSeen: now() - DAY - 1000 }),
  installed: () => ({ installed: true }),
  off: () => ({ off: true }),
  "": () => JSON.parse(raw.get("addApp")) || {},
};
function addToPhone(app, v) {
  app.ACT.addclose(); appSet("addApp", ADDAPP[v]());
  document.dispatchEvent(new Event("visibilitychange")); // the app looks again, as when it comes back to the front
}
// The guided tour keeps what it knows of the visitor; the start page then does what it does for such a visitor.
// Without a choice here it never comes by itself in test mode (see boot.js)
const TOUR = {
  new: () => ({ visits: 1, seen: now(), asked: 0 }),
  third: () => ({ visits: 3, seen: now(), asked: 1 }),
  done: () => ({ done: true }),
  "": () => ({ done: true }),
};
function tour(app, v) { appSet("tour", TOUR[v]()); history.replaceState(null, "", "#home"); return "reload"; }
function saved(app, v) {
  const D = app.data(), KEYS = ["favs", "dishes", "dishesAt", "favsOps", "dishOps"], code = appGet("syncCode", "");
  if (code) raw.del(`test:sync:${code}`);
  if (!v) appReal(...KEYS);
  else {
    const some = v === "some", dishes = [...new Map(D.dishes.map((d) => [d.key, d])).values()].slice(0, 3);
    appSet("favs", some ? [...D.spaces.slice(0, 3), ...D.rooms.slice(0, 2)].map((x) => x.key) : []);
    appSet("dishes", some ? Object.fromEntries(dishes.map((d, i) => [d.key, { fav: true, r: 5 - i, name: d.n }])) : {});
    appSet("dishesAt", {}); appSet("favsOps", []); appSet("dishOps", []);
    if (code) raw.set(`test:sync:${code}`, JSON.stringify({ favs: appGet("favs", []), updated: now(), likes: { d: appGet("dishes", {}), at: {} } }));
  }
  location.reload();
}
function examMode(app, v) {
  if (v) appSet("examMode", v); else appReal("examMode");
  app.S.exam = appGet("examMode", "auto"); app.showWhen();
}
const SYNC = ["syncCode", "syncedAt", "syncLog", "favsRev", "favsOps", "dishOps", "likesSeeded"];
function syncState(app, v) {
  appReal(...SYNC); raw.del(`test:sync:${SAMPLE_CODE}`);
  if (v === "off") appGone(...SYNC);
  if (v === "on") {
    const place = app.data().spaces[0]?.key || "space:test";
    appSet("syncCode", SAMPLE_CODE); appSet("syncedAt", now()); appSet("favsRev", 1); appSet("likesSeeded", true); appSet("favsOps", []); appSet("dishOps", []);
    appSet("syncLog", [{ t: now() - HOUR, from: "other", add: [place], del: [] }, { t: now() - DAY, from: "here", add: [], del: [place] }]);
  }
  return app.refresh();
}
// The made-up friend's link is there or not, your own link stays as it is
function studyBuddy(app, v) {
  const others = appGet("buddies", []).filter((f) => f.view !== FRIEND), known = { view: FRIEND, name: "Kim", added: now() };
  if (v === "friend" || v === "paused") appSet("buddies", [known, ...others]); else appSet("buddies", others);
  return "reload";
}
// Refused: ask right away, so that the message shows. Anything else starts with the page.
const located = (app, v) => { if (!["denied", "unsupported"].includes(v)) return "reload"; app.S.geo = null; app.ACT.locate(); };
const trucks = (app, v) => { if (v) appSet("showTrucks", true); else if (!fake("trucks") && !fake("trucklook")) appReal("showTrucks"); return "data"; };
// Every switch of "Outside" on, else there is nothing to see; back to real: the switches as they were
const outside = (app, v) => { if (v) appSet("outside", ["velo", "water", "share"]); else appReal("outside"); return "reload"; };
const connection = (app, v) => { if (["saver", "slow"].includes(v)) return "reload"; dispatchEvent(new Event(navigator.onLine ? "online" : "offline")); };
const placesToBe = (app) => {
  const B = app.data().b, name = (b) => B[b].n ? `${b}, ${B[b].n}` : b;
  return [["", "Real"], ["denied", "Denied"], ["unsupported", "Not supported by the browser"], ["far", "Shared, far from campus"],
    ...Object.keys(B).sort().map((b) => [b, `At ${name(b)}`])];
};

export const CONTROLS = [
  { group: "Season or event" },
  { id: "season", label: "Season or event", options: (app) => [["", "Auto (by the date)"], ["none", "None"], ...app.SEASONS.map((s) => [s.id, s.name])], then: (app) => { seasonSnow(app); app.showWhen(); }, hint: "Auto follows the day the page shows, and so the clock above." },

  { group: "Data" },
  { id: "age", label: "Data files", options: [["", "Real"], ["fresh", "Fresh"], ["old", "Older than 1 hour"], ["missing", "Missing"], ["error", "Load error"], ["slow", "Slow (5 s, “Loading…”)"]], then: (app, v) => v === "slow" ? "reload" : "data" },
  { id: "only", label: "Applies to", options: [["", "All files"], ["counts", "Live counts (ETH)"], ["places", "Study places"], ["rooms", "Classroom bookings"], ["menus", "Menus"], ["forecast", "Forecast"], ["trucks", "Food trucks"], ["weather", "Weather"]], then: "data", hint: "The bell needs “All files”." },
  { id: "places", label: "Study places", options: [["", "Real"], ["full", "Full"], ["almost", "Almost full"], ["half", "Half full"], ["empty", "Empty"], ["none", "No live data"], ["closed", "Closed, no end date"], ["until", "Closed until a date"], ["reopen", "Closed, with reason and opening hours"]], then: "data", hint: "Outside its opening hours a place stays closed: set the clock to noon." },
  { id: "rooms", label: "Classrooms", options: [["", "Real"], ["free", "All free"], ["booked", "All booked"], ["until", "Closed until a date"], ["reopen", "Closed, with reason and opening hours"]], then: "data" },
  { id: "mensas", label: "Mensas", options: [["", "Real"], ["open", "Menus every day"], ["nomenu", "Open, no menus"], ["closed", "Closed, no end date"], ["until", "Closed until a date"], ["reopen", "Closed, with reason and opening hours"]], then: "data" },
  { id: "allergens", label: "Allergens", options: [["", "Real"], ["none", "Not given"], ["new", "A name nobody knows"]], then: "data", hint: "Shows while an allergen is left out in the filters." },
  { id: "dishwhen", label: "Dish: when it’s on", options: [["", "Real"], ["due", "Prediction (every 3 weeks)"], ["first", "First time, too early to say"]], then: "data", hint: "In the popup of a dish." },
  { id: "closures", label: "Closures", options: [["", "Real"], ["holiday", "Public holiday today"], ["except", "Holiday, HG open 10:00–16:00"], ["many", "Many places closed"], ["broken", "A source is broken"], ["none", "None"]], then: "data", hint: "Broken: the last good closures stay, Settings (About) says so." },
  { id: "trucks", label: "Food trucks", options: [["", "Real"], ["open", "Here now"], ["later", "Coming in an hour"], ["left", "Already left"], ["sold", "Sold out"], ["cancelled", "Cancelled"], ["unsure", "Not confirmed"], ["season", "Out of season (ETH)"], ["none", "None"]], then: trucks, hint: "Mensa page, map (Mensa) and search. Outside the week’s plan each day has the same trucks." },
  { id: "trucklook", label: "Food trucks: what is known", options: [["", "Real"], ["menu", "With a menu"], ["oldmenu", "With a menu read 4 months ago"], ["nomenu", "Without a menu"], ["bare", "No photo, website or menu"]], then: trucks, hint: "In the popup of a truck. The menu is made up." },
  { id: "forecast", label: "Forecast", options: [["", "Real"], ["none", "No usual levels"], ["fills", "Usually full 10:00–16:00"]], then: "data" },
  { id: "certainty", label: "Certainty", options: [["", "Real"], ["high", "High"], ["early", "Early"], ["mixed", "Mixed"], ["none", "Not known"]], then: "data", hint: "Of the forecast, on the Trends page." },
  { id: "examhours", label: "Exam hours", options: [["", "Real"], ["longer", "Some places open longer"], ["none", "None"]], then: "data", hint: "Shown unless exam mode is off." },
  { id: "closing", label: "Closing", options: [["", "Real"], ["50", "In 50 min"], ["10", "In 10 min"], ["closed", "Just closed"]], then: "data", hint: "Study places, mensas and food trucks. For the mensas set the clock to Weekday noon." },
  { id: "ratings", label: "Everyone’s ratings", options: [["", "Real"], ["none", "None"], ["some", "Every dish rated"]], then: "reload" },
  { id: "said", label: "Place ratings and reports", options: [["", "Real"], ["none", "None yet"], ["rated", "Every place rated"], ["one", "1 report (not shown yet)"], ["closed", "3 reported: closed"], ["full", "4 reported: full"], ["broken", "Reported: Wi-Fi, power, noise, other"], ["locked", "3 reported: room locked"], ["fails", "Sending fails"], ["many", "Limit reached"], ["off", "Service without it"]], then: "reload", hint: "Study places and classrooms, on their cards and in their popups. Only while they show today: set the clock to a weekday." },
  { id: "feedback", label: "Messages (Feedback)", options: [["", "Real"], ["on", "Sending works"], ["slow", "Sending takes 5 s"], ["fails", "Sending fails"], ["many", "Too many today"], ["off", "Service without it"]], then: "reload", hint: "Settings, Feedback, or #feedback. Nothing is ever sent. Real: there if the real service has it." },

  { group: "3D map" },
  { id: "weather", label: "Weather", options: [["", "Real"], ["clear", "Clear"], ["cloudy", "Cloudy"], ["rain", "Light rain"], ["heavy_rain", "Heavy rain"], ["snow", "Snow"], ["fog", "Possible fog"], ["stale", "Older than 30 minutes"], ["missing", "Missing"]], then: "data", hint: "On the map, for now only: not with another time picked." },
  { id: "outside", label: "Outside", options: [["", "Real"], ["many", "Many"], ["none", "None"], ["old", "Old data"], ["down", "Not available"]], then: outside, hint: "Velo parking, fountains, bikes and scooters on the map. Also turns their switches on." },
  { id: "effects", label: "Weather effects", options: [["", "Real"], ["on", "On"], ["off", "Off"]], then: effects },
  { id: "seasonfx", label: "Season effects", options: [["", "Real"], ["on", "On"], ["off", "Off"]], then: seasonEffects, hint: "Off only shows with the season on Auto." },
  { id: "sun", label: "Sun", options: [["", "Real (by the clock)"], ["midday", "Midday"], ["low", "Low, before sunset"], ["dusk", "Dusk"], ["night", "Night"]], then: (app) => app.showWhen() },
  { id: "lights", label: "Street lights and lit windows", options: [["", "Real (from sunset)"], ["on", "On"], ["off", "Off"]], then: (app) => app.showWhen() },
  { id: "parts", label: "Leave out", options: [["", "Nothing"], ["lamps", "Street lights"], ["stops", "Platforms and shelters"], ["vehicles", "Trams, trains, buses"], ["people", "People"], ["boats", "Boats"], ["falling", "Petals and leaves"], ["snowmen", "Snowmen and Christmas trees"]], then: leaveOut },

  { group: "You and your device" },
  { id: "location", label: "Location", options: placesToBe, then: located },
  { id: "offline", label: "Connection", options: [["", "Real"], ["1", "Offline"], ["bad", "Bad internet"], ["saver", "Data saver"], ["slow", "Very slow (2G)"]], then: connection },
  { id: "saved", label: "Saved (♥)", options: [["", "Real"], ["none", "Nothing saved"], ["some", "Some places and dishes"]], then: saved },
  { id: "sync", label: "Sync", options: [["", "Real"], ["off", "Not connected"], ["on", "Connected, with changes"], ["down", "Service can’t be reached"]], then: syncState },
  { id: "login", label: "Email login", options: [["", "Real"], ["on", "On"], ["sent", "Code sent"], ["wrong", "Code wrong"], ["tries", "Too many wrong codes"], ["expired", "Code too old"], ["limit", "No more codes today"], ["in", "Logged in"], ["other", "Logged in, another sync code"], ["ended", "Logged out elsewhere"], ["down", "Can’t be reached"]], then: loginState, hint: "Real: switched off for now. Settings, Sync. No email is sent; every code works but 000000." },
  { id: "buddy", label: "Study buddy", options: [["", "Real"], ["on", "On"], ["friend", "On, a friend is at a library"], ["paused", "On, the friend has paused"]], then: studyBuddy, hint: "Real: switched off for now. Settings, Study buddy; links made here only work here." },
  { id: "exam", label: "Exam mode", options: [["", "Real"], ["on", "On"], ["off", "Off"]], then: examMode, hint: "Real: as chosen in Settings. Automatic needs a day in an exam session, see Clock." },
  { id: "map3d", label: "3D map", options: [["", "Real"], ["1", "Can’t be shown"]], then: "reload" },
  { id: "motion", label: "Reduce motion", options: [["", "Real"], ["1", "On"]], then: "reload", hint: "The pages and the map stand still, and the guided tour moves only a little. Not if Animations was ever set by hand in Settings." },

  { group: "Timetable" },
  { id: "timetable", label: "Invented timetable", options: [["", "Real"], ["before", "Before the semester"], ["week", "In the semester, now a lesson"], ["skip", "Lectures somebody doesn’t go to"], ["free", "In the free week"], ["saturday", "A Saturday with a lesson"], ["ended", "After the semester"], ["none", "None yet"]], then: timetableAt, hint: "Opens an invented file on the page and sets the clock. Yours stays as it is." },
  { fire: "ttask", label: "Which exercise times?", run: askTimes },
  { fire: "ttnewer", label: "A newer file with changes", run: newerFile },
  { fire: "ttbroken", label: "A broken file", run: brokenFile },
  { fire: "ttharm", label: "A file that wants to do harm", run: harmfulFile },
  { id: "dayplan", label: "Day plan", options: [["", "Real"], ["day", "A day with time between"], ["over", "The same, at 12:25"], ["short", "Short breaks"], ["campus", "Two campuses, too little time"], ["noroom", "Rooms missing"], ["skip", "A lecture left out"], ["skipall", "Not going to any"], ["nomenu", "No menus"], ["closed", "Closed on that day"], ["far", "Far away: no menu, no bookings"], ["none", "No timetable"]], then: dayPlanAt, hint: "Opens an invented timetable, sets the clock and opens the plan. Yours stays as it is." },

  { group: "Add to phone" },
  { id: "addapp", label: "State", options: [["", "Real"], ["first", "First visit"], ["hour", "Dismissed 1 hour ago"], ["day", "1 day away"], ["installed", "Installed"], ["off", "Reminders switched off"]], then: addToPhone, hint: "Sets the state once, the app goes on from there. Only shown up to 760 px wide." },
  { id: "phone", label: "Phone", options: [["", "Real"], ["iphone", "iPhone"], ["android", "Android"]], then: () => {} },
  { fire: "addnow", label: "Show now", run: (app) => app.ACT.addhow() },

  { group: "Guided tour" },
  { id: "tour", label: "Tour", options: [["", "Real"], ["new", "New visitor"], ["third", "Said no, third visit"], ["done", "Finished"]], then: tour, hint: "Sets the state once and opens the start page. Real: it doesn’t come by itself in test mode." },
  { id: "tourpages", label: "Runs on", options: [["", "Automatic (iPhone: pictures)"], ["pictures", "Pictures of the pages"], ["live", "The real pages"]], then: () => {}, hint: "Counts for the next start. Pictures only in a window like a phone held upright." },
  { fire: "tournow", label: "Show now", run: (app) => app.ACT.tour() },
  { fire: "tourreset", label: "Forget the choice", run: (app) => { appSet("tour", TOUR.new()); app.toast("Forgotten: it comes again when the start page opens"); } },
];

/* ---- Things to fire ---- */
// Opens a page and clicks something on it, as a visitor would
async function press(app, hash, target) {
  if (hash && location.hash !== hash) app.go(hash);
  await wait(200);
  for (let i = 0; i < 20; i++) { const el = $(target); if (el) return el.click(); await wait(100); }
  app.toast("Nothing here to open with these fakes");
}
async function pickDay(app, hash, days, time = 720) {
  if (location.hash !== hash) app.go(hash);
  await wait(200);
  const d = new Date(now()); d.setDate(d.getDate() + days(d.getDay()));
  app.ACT.today($("#todayBtn")); app.ACT.tdday({ dataset: { v: iso(d) } });
  app.ACT.tdstep({ dataset: { v: -1440 } }); app.ACT.tdstep({ dataset: { v: time - 420 } }); // from the earliest time, 7:00
  app.ACT.tdgo();
}
// How many days until the next weekday in an exam session; 1 if none is on the list
async function daysToExam() {
  const exams = await examSessions(), d = new Date(now());
  for (let i = 1; i < 400; i++) { d.setDate(d.getDate() + 1); if (d.getDay() % 6 && exams.some((p) => p.from <= iso(d) && iso(d) <= p.to)) return i; }
  return 1;
}
const FILTERS = { "#study": ["spaceF", { seats: 99999 }], "#rooms": ["roomF", { lecture: 1, seminar: 1 }], "#mensa": ["mensaHide", { min: 999 }] };
async function noResults(app, hash) { appSet(...FILTERS[hash]); app.go(hash); await wait(200); app.render("-"); }
async function setFake(app, id, v) { await app.choose(id, v); await wait(100); if (!$("#stale").matches(":popover-open")) $("#bellBtn").click(); }
const toSaturday = (wd) => (6 - wd + 7) % 7 || 7;

export const BUTTONS = [
  ["Notifications", [
    ["bellold", "Data out of date", (app) => setFake(app, "age", "old")],
    ["belloff", "You’re offline", (app) => setFake(app, "offline", "1")],
    ["toast", "Short message", (app) => app.toast("This is a test message")],
    ["satmsg", "Weekend picked", (app) => pickDay(app, "#rooms", toSaturday)],
  ]],
  ["Popups", [
    ["today", "Date and time", (app) => press(app, "", "#todayBtn")],
    ["where", "Location", (app) => press(app, "", "#liveBtn")],
    ["build", "Pick a building", (app) => app.ACT.campsheet({ dataset: { for: "at" }, closest: () => $("#bsheet") })],
    ["menu", "Menu", (app) => press(app, "", "#menuBtn")],
    ["filter", "Filters", (app) => press(app, "#study", '[data-act="fsheet"]')],
    ["sort", "Sort by", (app) => press(app, "#study", '[data-act="sortmenu"]')],
    ["prefs", "Settings", (app) => app.ACT.prefs()],
    ["about", "About", (app) => app.ACT.about()],
    ["message", "Write a message", (app) => app.ACT.feedback()],
    ["place", "Study place", (app) => app.go("#place-0")],
    ["room", "Classroom", (app) => app.go("#room-0")],
    ["bld", "Building", (app) => app.go("#bld-HG")],
    ["dish", "Dish", (app) => press(app, "#mensa", '#main a[href^="#dish-"]')],
    ["rate", "Rate a dish", (app) => press(app, "#mensa", "#main [data-rate]")],
    ["heart", "Heart a dish", (app) => press(app, "#mensa", "#main [data-dfav]")],
    ["pin", "Building on the map", (app) => press(app, "#map", "#mlist [data-pin]")],
  ]],
  ["Another day", [
    ["tomorrow", "Next weekday (“Back to now”)", (app) => pickDay(app, "#study", (wd) => wd === 5 ? 3 : wd === 6 ? 2 : 1)],
    ["past", "A past day (“Measured”)", (app) => pickDay(app, "#trends", (wd) => wd === 1 ? -3 : wd === 0 ? -2 : -1)],
    ["examday", "An exam day (planning ahead)", async (app) => { const n = await daysToExam(); return pickDay(app, "#study", () => n); }],
    ["later", "In 3 weeks (predicted)", (app) => pickDay(app, "#rooms", (wd) => 22 - (wd || 7))],
    ["back", "Back to now", (app) => app.ACT.whennow()],
  ]],
  ["Empty lists", [
    ["nostudy", "Study places", (app) => noResults(app, "#study")],
    ["norooms", "Classrooms", (app) => noResults(app, "#rooms")],
    ["nomensa", "Dishes", (app) => noResults(app, "#mensa")],
    ["notrend", "Trends", async (app) => { app.go("#trends"); app.S.tr = "places"; app.S.tb = "TEST"; /* a building that has nothing */ await wait(200); app.render("-"); }],
    ["nohits", "Search", async (app) => { app.go("#home"); await wait(200); const q = $("#q"); q.focus(); q.value = "zzzz"; q.dispatchEvent(new Event("input", { bubbles: true })); }],
    ["filtersback", "My filters again", (app) => { appReal(...Object.values(FILTERS).map(([k]) => k)); app.S.tb = ""; app.render("-"); }],
  ]],
  ["Pictures", [
    ["photos", "Photos on this page fail", () => document.querySelectorAll("#main img, .bsheet img, dialog img, #plates img").forEach((x) => x.dispatchEvent(new Event("error")))],
  ]],
];
