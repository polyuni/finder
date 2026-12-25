// node scripts/test_logic.mjs
import "./words.mjs";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { distance, roomStatus, dayTimeline, occupancyLevel, vsUsual, campusOf, campusLabel, campusLabelHtml, HOME_ICON, formatDistance, openingStatus, openSpan, shortStay, daySchedule, uniOf, ofUniversity, roomTitle, placeOrder, withExtra, parseClosures, closureOn, openingOn, hoursMayDiffer, MANY_CLOSED, closureWord, allClosed, closedText, opensText, untilText, parseExamHours, examLines, examHoursOn, examHoursText, examLineText, phaseOn, forecastOn, examModeOn, quietFirst, minutesLeft, closingText, tooLate, SOON } from "../site/logic.js";
import { dayNotes, searchEntries, sectionHtml, popupHtml, pinsHtml, sorted, startTrucks, thereAt, truckState, truckVisits } from "../site/trucks.js";
import { sortDishes, view as mensaView, setMine, sameDish, myEntry, mineFor, setFor, scopeHtml, hiddenDish, hideCount, mealsFor, meatOf, dietTags, filtered, priceRange, favsAt, mensaOpen, occHtml, hoursOn, dishesAt, miniCard } from "../site/mensa.js";
import { mensaPlan } from "../site/mensa-plan.js";
import { dishWhen } from "../site/dish-when.js";
import { popupDue } from "../site/addapp.js";
import { cardAgain, comeAgain, tourDue, visited } from "../site/tour-due.js";
import { deviceKind, isLimited, isReduced } from "../site/js/tour/motion.js";
import { closureLine, issueUrl, missing } from "../site/admin/closure-line.js";
import { darkness, lampLevel, sunPosition } from "../site/sun.js";
import { forcedSky, weatherNow, weatherTemp, weatherWord } from "../site/weather.js";

// HG -> CAB is ~220 m
const d = distance([47.37642, 8.547995], [47.37837, 8.548801]);
assert.ok(d > 200 && d < 240, `HG-CAB ${d}`);
assert.equal(campusOf("HG"), "Zentrum");
assert.equal(campusOf("HCI"), "Hönggerberg");
assert.deepEqual(["KOL", "Y15", "TFA", "BIN", "AFL", "ZB", "BOT", "nope"].map(campusOf),
  ["Zentrum", "Irchel", "Irchel", "Oerlikon", "Oerlikon", "Zentrum", "Zentrum", "Zentrum"]);
assert.equal(uniOf("HG"), "eth"); assert.equal(uniOf("KOL"), "uzh");
// Settings, Universities: as app.js has them, a study place with its web link in "u" (UZH's may have none), a classroom, a mensa, a building
const things = [{ uni: "eth", u: "https://ethz.ch/en/utils/location.html", b: "HG" }, { uni: "uzh", u: "https://www.ub.uzh.ch/", b: "RAA" }, { uni: "uzh", u: "", b: "ZB" },
  { uni: "eth", b: "ML" }, { uni: "uzh", b: "KOL" }, { u: "eth", b: "MM" }, { u: "uzh", b: "MEN" }, { b: "CAB" }, { b: "Y15" }];
const shownFor = (uni) => things.filter((x) => ofUniversity(x, uni)).map((x) => x.b).join(" ");
assert.equal(shownFor("eth"), "HG ML MM CAB"); assert.equal(shownFor("uzh"), "RAA ZB KOL MEN Y15"); assert.equal(shownFor(""), "HG RAA ZB ML KOL MM MEN CAB Y15");
assert.equal(roomTitle({ building: "HG", floor: "E", room: "5" }), "HG E 5");
assert.equal(roomTitle({ uni: "uzh", building: "KOL", floor: "F", room: "101" }), "KOL-F-101");
assert.equal(formatDistance(220), "220 m · 4 min walk");

const at = (h, m = 0) => new Date(2026, 10, 9, h, m); // Monday
const busy = [
  ["2026-11-09T10:15:00", "2026-11-09T12:00:00"],
  ["2026-11-09T12:00:00", "2026-11-09T13:00:00"], // back-to-back
  ["2026-11-09T15:00:00", "2026-11-09T16:00:00"],
];
let s = roomStatus(busy, at(9));
assert.equal(s.free, true); assert.equal(s.until.getHours(), 10); assert.equal(s.until.getMinutes(), 15);
s = roomStatus(busy, at(11));
assert.equal(s.free, false); assert.equal(s.nextFree.getHours(), 13);
s = roomStatus(busy, at(16, 30));
assert.equal(s.free, true); assert.equal(s.until.getHours(), 21);
assert.equal(s.next, null); // nothing booked before 21:00
assert.equal(roomStatus(busy, at(9)).next.getHours(), 10);
assert.equal(roomStatus(busy, at(22)).closed, true);
// Short stays: 10:15 booking seen at 10:05 is 10 min; with a 4-min walk, 6 min after arrival; at 9:00, fine.
assert.equal(shortStay(roomStatus(busy, at(10, 5)), at(10, 5)), 10);
assert.equal(shortStay(roomStatus(busy, at(10, 5)), at(10, 5), 4), 6);
assert.equal(shortStay(roomStatus(busy, at(10, 5)), at(10, 5), 15), -5);
assert.equal(shortStay(roomStatus(busy, at(9)), at(9)), null);
assert.equal(shortStay(roomStatus(busy, at(11)), at(11)), null); // booked now: nothing to warn about
assert.equal(roomStatus([["2026-11-09T00:00:00", "2026-11-09T23:59:00"]], at(12)).nextFree, null);

// Day schedule: gaps and bookings from 07 to 21, back-to-back bookings merged.
const hm = (d) => d.toTimeString().slice(0, 5);
assert.deepEqual(daySchedule(busy, at(9)).map(([a, b, x]) => `${hm(a)}-${hm(b)}${x ? "B" : ""}`),
  ["07:00-10:15", "10:15-13:00B", "13:00-15:00", "15:00-16:00B", "16:00-21:00"]);
assert.deepEqual(daySchedule([], at(9)).length, 1);
assert.equal(daySchedule([...busy, ["2026-11-10T08:00:00", "2026-11-10T09:00:00"]], at(9)).length, 5); // other days ignored
assert.deepEqual(daySchedule([["2026-11-09T06:00:00", "2026-11-09T08:00:00"], ["2026-11-09T07:30:00", "2026-11-09T09:00:00"]], at(9))
  .map(([a, b, x]) => `${hm(a)}-${hm(b)}${x ? "B" : ""}`), ["07:00-09:00B", "09:00-21:00"]);

const tl = dayTimeline(busy, at(9));
assert.equal(tl.length, 3);
assert.ok(Math.abs(tl[0][0] - 3.25 / 14) < 1e-9);

// Inside one building: tracked, then libraries, then small rooms; bigger first
const inHG = [
  { title: "HG J 60.0039", description: "Korridor HG J Nord", pct: null, seats: 10 },
  { title: "HG H 30.0059", description: "ETH-Bibliothek, Atrium Nord", pct: null, seats: 14 },
  { title: "HG E 20.0029", description: "Risalit HG E Nord", pct: null, seats: 30 },
  { title: "HG H 30.1", description: "ETH-Bibliothek, Lesesaal", pct: 80, seats: 100 },
  { title: "UB Law", description: "UZH library", pct: null, seats: 500 },
];
assert.deepEqual([...inHG].sort(placeOrder).map((s) => s.title), ["HG H 30.1", "UB Law", "HG H 30.0059", "HG E 20.0029", "HG J 60.0039"]);

assert.equal(occupancyLevel(null), "unknown");
assert.equal(occupancyLevel(40), "low");
assert.equal(occupancyLevel(90), "high");
// Opening hours. 2026-11-07 is a Saturday.
const lib = ["Sat - Sun: 08.00 - 17.00", "Mon - Fri: 08.00 - 22.00"];
assert.equal(openingStatus(lib, false, new Date(2026, 10, 7, 17, 21)).open, false); // the reported bug
assert.equal(openingStatus(lib, false, new Date(2026, 10, 7, 10)).open, true);
assert.equal(openingStatus(lib, false, new Date(2026, 10, 7, 10)).today, "08:00–17:00");
assert.equal(openingStatus(lib, false, at(21, 59)).open, true);
const cafe = ["Mon - Fri: 07.00 - 20.30", "Sat - Sun: Closed", "Meal time: Mon - Fri: 11.15 - 13.45", "24-hour access via ETH card"];
assert.equal(openingStatus(cafe, true, at(3)).open, true); // 24h card access
assert.equal(openingStatus(cafe, true, at(12)).open, false); // meal time
assert.equal(openingStatus(cafe, true, at(12)).mealNow, true);
assert.equal(openingStatus(cafe, false, new Date(2026, 10, 8, 12)).today, "Closed");
assert.equal(openingStatus(["Sun: 10.00 - 16.00"], false, at(12)).open, null); // no line for Monday
// The same over a day, to the half hour: from the first to the last one that is open outside meal times
assert.deepEqual(openSpan(["Mon - Fri: 07.15 - 21.00", "Sat: Closed"], 1), [450, 1260]);
assert.equal(openSpan(["Mon - Fri: 07.15 - 21.00", "Sat: Closed"], 6), null);
assert.equal(openSpan(["Mon - Fri: 07.15 - 21.00"], 0), null); // nothing said about Sunday
assert.deepEqual(openSpan(["Mon - Fri: 11.00 - 17.00", "Meal time: Mon - Fri: 11.00 - 14.00"], 1), [840, 1020]);
assert.equal(openSpan(["Mon - Fri: 07.15 - 21.00"], 1), openSpan(["Mon - Fri: 07.15 - 21.00"], 2 - 1)); // worked out once
// "Meal times" with lunch and dinner (Mensa Polyterrasse)
const poly = ["Mon - Fri: 06.00 - 21.00", "Sat - Sun: Closed", "Meal times: Mon - Fri: 11.15 - 14.00 and 17.30 - 19.30"];
assert.equal(openingStatus(poly, false, at(12)).open, false);
assert.equal(openingStatus(poly, false, at(12)).mealUntil, "14:00");
assert.equal(openingStatus(poly, false, at(15)).open, true);
assert.equal(openingStatus(poly, false, at(18)).mealUntil, "19:30");
assert.equal(openingStatus(poly, false, at(15)).mealText, "11:15–14:00, 17:30–19:30");
assert.equal(openingStatus(poly, false, at(20)).open, true);
// It closes after midnight: open until then, also in the first hours of the next day. The end is exact, the start to the half hour
const bar = ["Mon - Fri: 18.00 - 02.00", "Sat: 10.10 - 16.45", "Sun: Closed"];
assert.deepEqual([1, 5, 6, 0].map((day) => openSpan(bar, day)), [[1080, 1560], [1080, 1560], [630, 1005], null]);
assert.deepEqual([at(17), at(23, 30), new Date(2026, 10, 10, 1, 30), new Date(2026, 10, 10, 2), new Date(2026, 10, 14, 1, 59)].map((t) => openingStatus(bar, false, t).open), [false, true, true, false, true]);
assert.equal(openingStatus(bar, false, at(23)).today, "18:00–02:00");
assert.deepEqual(openSpan(["Mon: 00.00 - 24.00"], 1), [0, 1440]); assert.deepEqual(openSpan(["Mon: 00.00 - 00.00"], 1), [0, 1440]);
assert.deepEqual(openSpan(["Mon: 07.00 - 14.00", "Meal time: Mon: 11.15 - 14.00"], 1), [420, 675]);
{ // "Closes in 25 min": the one rule (minutesLeft), what it says and in which color. 18:00 is 1080, "at" is Monday 9 Nov 2026
  const DAYTIME = [480, 1080], left = (time, today = DAYTIME, before = null) => minutesLeft(today, before, time);
  const says = (...x) => { const t = closingText(left(...x), x[0]); return t && `${t.text} ${t.tone}`; };
  // 61, 60, 16, 15, 1 and 0 minutes; closed already, not open yet
  assert.deepEqual([at(16, 59), at(17), at(17, 44), at(17, 45), at(17, 59), at(18), at(18, 1), at(7, 59)].map((t) => left(t)), [61, 60, 16, 15, 1, null, null, null]);
  assert.deepEqual([at(16, 59), at(17), at(17, 44), at(17, 45), at(17, 59), at(18), at(7, 59)].map((t) => says(t)),
    [null, "Closes in 60 min guess", "Closes in 16 min guess", "Closes in 15 min no", "Closes in 1 min no", null, null]);
  assert.equal(left(at(8)), 600); assert.equal(SOON, 60); // open from the first minute
  // within a minute it says what the clock says: 17:35:59 is still 25 minutes
  const seconds = (s) => new Date(2026, 10, 9, 17, 35, s); assert.deepEqual([0, 1, 59].map((s) => left(seconds(s))), [25, 25, 25]);
  // the whole sentence, the time in a popup, the short one; a mensa serves
  const x = closingText(25, at(17, 35)), y = closingText(25, at(13, 5), true), one = closingText(1, at(17, 59));
  assert.deepEqual([x.text + x.more, x.short, x.say], ["Closes in 25 min, at 18:00", "25 min left", "Closes in 25 minutes, at 18:00"]);
  assert.deepEqual([y.text + y.more, y.short, y.say], ["Serves for 25 more min, until 13:30", "25 min left", "Serves for 25 more minutes, until 13:30"]);
  assert.equal(one.say, "Closes in 1 minute, at 18:00");
  // past midnight: nothing at 23:30 when it closes at 02:00, but at 01:30. Written either way, "to" above 1440 or not after "from"
  for (const night of [[1080, 1560], [1080, 120]]) {
    assert.deepEqual([left(at(23, 30), night), says(at(23, 30), night)], [150, null]);
    assert.deepEqual([at(0, 59), at(1, 30), at(1, 59), at(2)].map((t) => left(t, night, night)), [61, 30, 1, null]);
    assert.equal(left(at(1, 30), night, null), null); // it was closed the day before
  }
  assert.equal(closingText(30, at(1, 30)).more, ", at 02:00"); assert.equal(says(at(23, 30), [600, 1440]), "Closes in 30 min guess");
  // open day and night, hours nobody knows, closed all day
  assert.deepEqual([[0, 1440], [0, 0], undefined, null].map((hours) => left(at(23, 30), hours, hours)), [null, null, null, null]);
  // the day decides which hours count: a holiday, a closure, a line that opens it for some hours, exam hours, then the normal ones
  const lines = parseClosures("2026-11-09 ETH reason=holiday\n2026-11-09 HG open=10:00-16:00\n2026-11-10 2026-11-12 CAB reason=renovation"), exam = parseExamHours("2026-11-10 2026-11-10 LEE 08:00-20:00");
  const hoursOn = (date, place) => (closureOn(lines, date, place) ? null : openingOn(lines, date, place)?.hours ?? examHoursOn(exam, date, place)?.hours ?? DAYTIME);
  const on = (day, h, m, b) => left(new Date(2026, 10, day, h, m), hoursOn(`2026-11-${String(day).padStart(2, "0")}`, { b, uni: "eth" }));
  assert.equal(on(9, 17, 30, "LEE"), null); // the holiday: closed, whatever its normal hours say
  assert.deepEqual([on(9, 15, 30, "HG"), on(9, 17, 30, "HG")], [30, null]); // open until 16:00 on the holiday
  assert.deepEqual([on(10, 17, 30, "CAB"), on(13, 17, 30, "CAB")], [null, 30]); // the closure, and after it
  assert.deepEqual([on(10, 17, 30, "LEE"), on(10, 19, 30, "LEE"), on(11, 17, 30, "LEE")], [150, 30, 30]); // exam hours on the 10th only
  // a mensa with lunch and dinner: two entries, the break after lunch is its end
  const lunch = [675, 810], dinner = [1050, 1170];
  assert.deepEqual([at(13, 5), at(13, 30), at(15)].map((t) => left(t, lunch)), [25, null, null]); assert.deepEqual([at(15), at(19, 10)].map((t) => left(t, dinner)), [null, 20]);
  // the night the clock changes, in Zurich: at 01:30 on 28 March there are 30 minutes until 03:00, on 25 October 150
  const zone = process.env.TZ; process.env.TZ = "Europe/Zurich";
  const until3 = [1200, 1620], spring = new Date(2027, 2, 28, 1, 30), autumn = new Date(2026, 9, 25, 1, 30);
  assert.deepEqual([spring, autumn].map((t) => left(t, null, until3)), [30, 150]);
  assert.deepEqual([30, 150].map((n, i) => hm(new Date(+[spring, autumn][i] + n * 6e4))), ["03:00", "03:00"]);
  assert.equal(left(new Date(+autumn + 120 * 6e4), null, until3), 30); // 02:30 for the second time
  for (const [m, d] of [[2, 28], [9, 31]]) assert.equal(left(new Date(2027, m, d, 17, 35)), 25); // and the day after it
  if (zone == null) delete process.env.TZ; else process.env.TZ = zone;
  // suggestions: 30 minutes left after the walk or more, fewer (lower), closed before you get there (not at all); unknown hours stay
  assert.deepEqual([[40, 10], [39, 10], [10, 10], [9, 10], [null, 10], [90, 59]].map(([n, walk]) => tooLate(n, walk)), [0, 1, 1, 2, 0, 0]);
}
assert.equal(vsUsual(50, 40), "as busy as usual"); assert.equal(vsUsual(51, 40), "busier than usual");
assert.equal(vsUsual(29, 40), "less busy than usual"); assert.equal(vsUsual(50, null), null); assert.equal(vsUsual(null, 40), null);
// Infozentrum count fills in for ETH's feed (only when that has none, and only while fresh)
{
  const now = Date.parse("2026-12-11T10:00:00Z"), extra = { generated: "2026-12-11T09:55:00Z", places: {
    "HCIG5.1": { pct: 60, occupancy: 92, max: 153, trend: "increasing", closed: false }, CABF31: { pct: 5, occupancy: 1, max: 20, trend: "stable", closed: false } } };
  const live = withExtra(new Map([["HCIG5.1", { status: "unknown" }], ["CABF31", { status: "open", occupancyPercentage: 70 }]]), extra, now);
  assert.equal(live.get("HCIG5.1").occupancyPercentage, 60); assert.equal(live.get("HCIG5.1").maxPeople, 153);
  assert.equal(live.get("CABF31").occupancyPercentage, 70);
  assert.equal(withExtra(new Map(), extra, now + 3600e3).size, 0);
  assert.equal(withExtra(new Map(), null, now).size, 0);
}
// Campus display labels and SVG home icon
assert.deepEqual(["Zentrum", "Hönggerberg", "Irchel", "Oerlikon"].map(campusLabel),
  ["ETH & UZH Zentrum", "ETH Hönggerberg", "UZH Irchel", "ETH & UZH Oerlikon"]);
assert.equal(campusLabelHtml("Zentrum"), `<span class="cl-pre">ETH &#38; UZH </span>Zentrum`); // the prefix hides on phones
assert.ok(HOME_ICON.includes("<svg") && HOME_ICON.includes("home-ico"));

// Mensa sorting (including price_desc) and small-card heart button + rating rendering
{
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const today = new Date();
  const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const data = {
    mensas: {
      a: { name: "Mensa A", uni: "eth", campus: "Zentrum", building: "HG", hours: "11:00–13:30", link: "https://ethz.ch" },
      b: { name: "Mensa B", uni: "eth", campus: "Hönggerberg", building: "HCI", hours: "11:00–13:30", link: "https://ethz.ch" },
    },
    dishes: [
      { m: "a", date: isoToday, meal: "lunch", line: "Garden", key: "curry", name: "Veg Curry", p: [7.5, 11.5, 14.5], veg: 2 },
      { m: "b", date: isoToday, meal: "lunch", line: "Street", key: "burger", name: "Beef Burger", p: [12.5, 15.5, 18.5], veg: 0 },
      { m: "a", date: isoToday, meal: "lunch", line: "Buffet", key: "salad", name: "Salad", p: null, veg: 2 },
    ],
  };
  const ctx = { group: 0, pos: null, home: "Hönggerberg", uni: "both", campuses: [], vegi: false, vegan: false, q: "", history: {} };
  assert.deepEqual(sortDishes(data.dishes, data, { sort: "price" }, ctx).map((d) => d.key), ["curry", "burger", "salad"]);
  assert.deepEqual(sortDishes(data.dishes, data, { sort: "price_desc" }, ctx).map((d) => d.key), ["burger", "curry", "salad"]);
  setMine("burger", "Beef Burger", { r: 5, fav: true });
  assert.deepEqual(sortDishes(data.dishes, data, { sort: "rating" }, ctx).map((d) => d.key), ["burger", "curry", "salad"]);
  const html = mensaView(data, { view: "today", sort: "price_desc", favOnly: false, meal: "lunch", wday: "all", day: isoToday }, ctx);
  assert.ok(html.includes("highest price first"));
  assert.ok(html.includes('data-dish-fav="b|'));
  assert.ok(html.includes('aria-pressed="true"'));
  assert.ok(html.includes("★★★★★"));
  assert.ok(html.includes("☆ Rate"));
  // Same-dish matching excludes dietary tags: "Spinat Spätzli" must not match "Spätzli"
  assert.equal(sameDish("spatzli spinat vegi", "spatzli vegi"), false);
  assert.equal(sameDish("chicken masala tikka", "chicken masala rice tikka"), true);
  assert.equal(sameDish("ramen", "ramen vegi"), false);
  setMine("spatzli spinat vegi", "Spinat Spätzli", { r: 4, fav: true });
  assert.equal(myEntry("spatzli spinat vegi")[1]?.fav, true);
  assert.equal(myEntry("spatzli vegi")[1], null);

  // ♥ and stars only at one mensa, or at every mensa: the one kept for the mensa wins; choosing one scope clears the other
  const curryA = data.dishes[0], curryB = { ...curryA, m: "b" };
  data.dishes.push(curryB);
  setFor(curryA, data, "fav", true, "here");
  assert.deepEqual([mineFor(curryA, data).favScope, mineFor(curryB, data).fav], ["here", false]);
  setFor(curryA, data, "r", 4, "all");
  assert.deepEqual([mineFor(curryA, data).rScope, mineFor(curryB, data).r], ["all", 4]); // every mensa: B too
  setFor(curryA, data, "r", 2, "here");
  assert.deepEqual([mineFor(curryA, data).r, mineFor(curryA, data).rScope, mineFor(curryB, data).r], [2, "here", 0]);
  setFor(curryA, data, "fav", true, "all");
  assert.deepEqual([mineFor(curryA, data).favScope, mineFor(curryB, data).favScope], ["all", "all"]);
  setFor(curryA, data, "fav", null);
  assert.equal(mineFor(curryB, data).fav, false);
  const sv = mensaView(data, { view: "today", sort: "price", favOnly: false, meal: "lunch", wday: "all", day: isoToday }, ctx);
  assert.ok(sv.includes('class="scopetag">here<'), "a rating only for this mensa is marked");
  const pop = scopeHtml(curryA, data, "r", 3);
  assert.ok(pop.includes('data-scope="here"') && pop.includes("Only at Mensa A") && pop.includes('data-scope="remove"'));
  data.dishes.pop();

  // Hide filters and the meal
  const hide = (h, d) => hiddenDish(d, { ...ctx, hide: h });
  const soup = { name: "Tagessuppe", line: "TAGESSUPPE", p: [3.5], veg: 1 }, buffet = { name: "Salat Buffet", line: "FRESH", p: [2.5], per: "100 g", veg: 2 };
  assert.deepEqual([hide({ soup: true }, soup), hide({ soup: true }, data.dishes[1])], [true, false]);
  assert.deepEqual([hide({ vegi: true }, soup), hide({ vegan: true }, soup), hide({ vegan: true }, curryA)], [true, false, true]);
  assert.equal(hide({ buffet: true }, buffet), true);
  assert.equal(hide({ dessert: true }, { name: "Schokoladenmousse", line: "Tagesdessert", p: [1.8] }), true);
  assert.equal(hide({ words: "burger, foo" }, data.dishes[1]), true);
  assert.deepEqual([hide({ min: 7 }, curryA), hide({ min: 8 }, curryA), hide({ max: 10 }, data.dishes[1]), hide({ min: 7 }, data.dishes[2])], [false, true, true, true]);
  assert.equal(hideCount({ soup: true, words: " ", min: 7, max: "" }), 2);
  assert.deepEqual(mealsFor("week", data, null, null), ["lunch", "dinner"]);
  assert.deepEqual(mealsFor("today", data, isoToday, "both"), ["lunch", "dinner"]);
  assert.deepEqual(mealsFor("mine", data, null, "dinner"), ["dinner"]);
  const hv = mensaView(data, { view: "week", sort: "price", favOnly: false, meal: null, wday: "all" }, { ...ctx, hide: { min: 10 } });
  assert.ok(hv.includes("Beef Burger") && !hv.includes("Veg Curry"), "the price range applies to This week");

  // What a dish is, and the Filters' tags: 1 only these (within food, or within soup/dessert/buffet), -1 hide
  const dish = (name, desc = "", veg = 0, allerg) => ({ name, desc, veg, p: [8], allerg });
  const poulet = dish("Poulet Cordon Bleu", "Pommes"), lachs = dish("Lachsfilet", "Reis"), rind = dish("Rinds-Geschnetzeltes"), thai = dish("Red Curry", "", 0, ["Fisch"]);
  assert.deepEqual([meatOf(poulet), meatOf(lachs), meatOf(rind), meatOf(thai)], [["pork", "poultry"], ["fish"], ["beef"], ["fish"]]);
  // the declaration wins: "Paniertes Schnitzel" is pork by "Schwein CH"; "Wildschwein-Entrecôte" is game by "Wild"
  assert.deepEqual([meatOf({ ...dish("Paniertes Schnitzel"), orig: "Schwein CH" }), meatOf({ ...dish("Wildschwein-Entrecôte"), orig: "Wild (Spanien)" }), meatOf(dish("Lammcurry"))], [["pork"], ["game"], ["game"]]);
  assert.deepEqual([meatOf(dish("Chicken Burger")), meatOf(dish("BBQ Burger")), meatOf(dish("Chicken Bowl", "Sushireis"))], [["poultry"], ["beef"], ["poultry"]]);
  assert.deepEqual([dietTags(dish("Planted Chicken", "", 2)), dietTags(soup)], [["vegan"], ["vegi"]]);
  assert.deepEqual([hide({ beef: -1 }, rind), hide({ beef: -1 }, lachs), hide({ fish: 1 }, lachs), hide({ fish: 1 }, rind)], [true, false, false, true]);
  assert.deepEqual([hide({ fish: 1, vegan: 1 }, buffet), hide({ vegi: 1 }, buffet), hide({ vegi: -1 }, buffet)], [false, false, false]); // vegan is vegetarian too
  assert.deepEqual([hide({ soup: 1, vegi: 1 }, soup), hide({ soup: 1 }, rind), hide({ trucks: 1 }, rind)], [false, true, true]);
  assert.equal(hide({ soup: -1, beef: true }, rind), true); // older true: hide
  assert.equal(hideCount({ beef: 1, fish: -1, vegi: 0 }), 2);
  // Filters → Mensas (1 only, -1 hide), one mensa from the map, the price slider's ends, the map's ♥ dishes
  const names = (f) => filtered(data, {}, { ...ctx, ...f }).map((d) => data.mensas[d.m].name);
  assert.deepEqual([...new Set(names({ hide: { mx: { "Mensa B": -1 } } }))], ["Mensa A"]);
  assert.deepEqual([...new Set(names({ hide: { mx: { "Mensa B": 1 } } }))], ["Mensa B"]);
  assert.deepEqual([...new Set(names({ one: "Mensa B", hide: { mx: { "Mensa B": -1 } } }))], ["Mensa B"]);
  assert.equal(hideCount({ mx: { "Mensa A": 1, "Mensa B": -1 } }), 2);
  assert.deepEqual([priceRange(data, 0), priceRange(data, 2)], [[7.5, 12.5], [14.5, 18.5]]);
  assert.deepEqual(favsAt(data, "Mensa B").map((d) => d.key), ["burger"]);
  const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };
  assert.deepEqual([mensaOpen("11:15–13:30", at(12, 0)), mensaOpen("11:15–13:30", at(13, 30)), mensaOpen(null)], [true, false, null]);
  // official hours per day: a date that isn't listed is closed; no "days" (an older file): the usual hours
  const mm = { hours: "11:00–14:00", days: { "2026-12-14": "11:15–14:00" } };
  assert.deepEqual([hoursOn(mm, "2026-12-14"), hoursOn(mm, "2026-12-13"), hoursOn({ hours: "11:00–14:00" }, "2026-12-13")], ["11:15–14:00", null, "11:00–14:00"]);
  const day = dishesAt(data, "Mensa B");
  assert.ok(day.every((d) => data.mensas[d.m].name === "Mensa B"));
  if (day[0]) assert.ok(miniCard(day[0], data, 0).includes(`href="./#dish=`));
  assert.ok(occHtml({ pct: 30 }).includes("30% · quiet") && occHtml({ pct: 90 }).includes("full") && occHtml({ pct: null }) === "");
  delete globalThis.localStorage;
}
{ // food trucks (trucks.js)
  const place = (uni, campus, building = null) => ({ name: campus, uni, campus, building, addr: "", link: "https://plan.ch/" });
  const visit = (t, p, date, from, to, more) => ({ t, place: p, date, from, to, where: "", pos: [47.4, 8.5], ...more });
  const DAY = "2026-12-23", ft = {
    generated: `${DAY}T06:00:00+01:00`, season: { spans: { Zentrum: [["2026-09-14", "2026-12-18"]], "Hönggerberg": [["2026-08-03", "2026-12-18"]] } },
    places: { p: place("eth", "Zentrum", "HG"), z: place("both", "Zentrum"), i: place("uzh", "Irchel", "Y14") },
    trucks: {
      a: { name: "A <b>", what: "Kaffee", tags: ["vegan"], web: "javascript:alert(1)", photos: ["http://x.ch/1.jpg", "https://x.ch/2.jpg"], logo: "https://x.ch/l.jpg" },
      b: { name: "B", tags: [], menu: { source: "https://b.ch/menu", checked: "2026-12-01", dishes: [{ name: "Momo", price: "12.50", veg: "vegetarian" }, { name: "Curry", price: "ab 15.-" }] } },
      c: { name: "C", web: "https://c.ch/", pay: ["cash"] },
    },
    visits: [visit("a", "p", DAY, "08:00", "17:00"), visit("b", "z", DAY, "11:00", "14:00"), visit("c", "i", DAY, "11:30", "13:30", { unsure: "lectures" })],
  };
  const who = (f) => truckVisits(ft, f).map((v) => v.t).join("");
  assert.deepEqual([{}, { vegan: 1 }, { vegi: 1 }, { beef: 1 }, { soup: 1 }, { words: "kaffee" }, { mx: { "Mensa A": 1 } }].map((hide) => who({ hide })), ["abc", "a", "ab", "abc", "", "bc", ""]);
  assert.deepEqual([who({ uni: "eth" }), who({ uni: "uzh" }), who({ inPlace: (p) => p.campus === "Irchel" })], ["ab", "bc", "c"]); // the library belongs to both

  const at = (h, m = 0, date = DAY) => ({ date, t: h * 60 + m }), [coffee, lunch, maybe] = ft.visits;
  const text = (v, now, closed) => { const s = truckState(v, now, closed); return `${s.text}${s.here ? "" : " (off)"}`; };
  assert.deepEqual([at(10), at(11), at(13, 59), at(14)].map((now) => text(lunch, now)), ["Opens at 11:00", "Open until 14:00", "Open until 14:00", "Was here until 14:00 (off)"]);
  assert.deepEqual([at(12, 0, "2026-12-21"), at(12, 0, "2026-12-24")].map((now) => text(lunch, now)), ["11:00–14:00", "11:00–14:00 (off)"]);
  assert.deepEqual([{ sold: true }, { cancelled: true }, { off: "season" }].map((x) => text({ ...lunch, ...x }, at(12))), ["Sold out (off)", "Cancelled (off)", "Closed (off)"]);
  assert.deepEqual([text(maybe, at(12)), text(maybe, at(14)), text(maybe, at(12), { to: "2027-01-03" })], ["Not confirmed", "Not confirmed (off)", "Closed (off)"]);
  // lunch and dinner, or open right now
  assert.deepEqual([thereAt(coffee, "lunch", at(7)), thereAt(coffee, "dinner", at(12, 0, "2026-12-22")), thereAt(coffee, "dinner", at(15, 30)), thereAt(lunch, "dinner", at(18))], [true, false, true, false]);
  assert.equal(thereAt(visit("a", "p", DAY, "10:00", "18:00"), "dinner", at(9)), true);
  // hearts first, but not one that left; then open, opens later, not confirmed
  const order = (now, saved) => sorted(ft.visits, (v) => truckState(v, now), (v) => v.t === saved, () => 0).map((v) => v.t).join("");
  assert.deepEqual([order(at(10), ""), order(at(10), "c"), order(at(15), "b")], ["abc", "cab", "acb"]);

  // why there are none: the season, a closure, and the next day if it is known
  const shut = (from, to, uni) => (u, date) => (u === uni && from <= date && date <= to ? { to } : null), never = () => null;
  const notes = (date, f = {}, closed = never, list = [], season = ft.season) => dayNotes({ ...ft, season }, date, f, closed, list).join(" ");
  assert.equal(notes("2026-12-18"), "");
  assert.equal(notes(DAY), "The season at ETH ended on 18 Dec.");
  assert.equal(notes(DAY, { uni: "uzh" }), ""); // ETH's season doesn't count at Irchel
  assert.equal(notes(DAY, { area: "ir" }, never, [maybe]), "At Irchel not all come in the lecture-free time.");
  assert.equal(notes("2026-08-10"), "No food trucks at ETH Zentrum until 14 Sept.".replace("Sept", new Date("2026-09-14T12:00").toLocaleDateString("en-GB", { month: "short" })));
  assert.equal(notes("2026-08-10", { area: "hb" }), "");
  const next = { spans: { Zentrum: [["2026-09-14", "2026-12-18"], ["2027-02-22", "2027-06-04"]], "Hönggerberg": [["2027-02-22", "2027-06-04"]] } };
  assert.equal(notes(DAY, {}, never, [], next), "No food trucks at ETH until 22 Feb.");
  assert.equal(notes("2026-12-28", {}, shut("2026-12-24", "2027-01-03", "uzh"), [], next), "No food trucks at ETH until 22 Feb. Irchel is closed until 3 Jan.");
  assert.equal(notes("2027-03-26", {}, shut("2027-03-26", "2027-03-29", "eth"), [], next), "No food trucks at ETH until 30 Mar."); // a holiday inside the season

  // the page: escaped, https only, a menu with its source and date, one line when nothing is there
  let now = at(12), meal = "lunch", on = true, hide = {}, saved = "", today = DAY;
  startTrucks({ share: () => "",
    data: () => ft, on: () => on, date: () => now.date, today: () => today, meal: () => meal, moment: () => now, filters: () => ({ uni: "", hide, area: "", inPlace: () => true }),
    closure: never, closedUni: never, closedTag: () => "", closing: (v, how, was) => was, holiday: () => "", heart: (key) => `<button data-save="${key}"></button>`, isSaved: (key) => key === saved,
    away: () => ({ m: 1, text: "8 min", long: "8 min walk" }), allergens: () => "[allergens]", scrolling: () => "auto",
  });
  const page = (as = "cards") => sectionHtml(as, "today"), names = (html) => [...html.matchAll(/href="#truck-(\w)"/g)].map((m) => m[1]).join("");
  assert.equal(names(page()), "abc"); assert.equal(names(page("rows")), "abc"); saved = "truck:c"; assert.equal(names(page()), "cab");
  assert.ok(page().includes("A &#60;b&#62;") && !page().includes("A <b>") && page().includes("[allergens]") && page().includes("8 min"));
  assert.ok(page().includes('src="https://x.ch/2.jpg" data-logo="https://x.ch/l.jpg"') && !page().includes("http://") && page().includes("#truck\"/>")); // photo, logo, tile
  const [a, b, c] = ["a", "b", "c"].map(popupHtml);
  assert.ok(!a.includes("javascript:") && !a.includes("Their website") && !a.includes(">Menu<"));
  assert.ok(b.includes("CHF 12.50") && b.includes("ab 15.-") && b.includes("vegetarian") && b.includes('href="https://b.ch/menu" target="_blank" rel="noopener"') && b.includes('>their website</a>, checked on 1 Dec 2026, can differ'));
  assert.ok(c.includes("Their website") && c.includes("cash") && c.includes("Not confirmed") && c.includes("destination=47.4,8.5"));
  today = "2027-04-01"; assert.ok(!popupHtml("b").includes("Momo") && popupHtml("b").includes("The menu on their website")); today = DAY; // over 3 months old
  assert.equal(popupHtml("unknown"), "");
  assert.equal([...pinsHtml("Zentrum").matchAll(/data-spot="47.4,8.5"/g)].length, 2); assert.equal(names(pinsHtml("Hönggerberg")), "");
  assert.ok(searchEntries(String).find((x) => x.truck === "b").w.includes("Momo"));
  hide = { soup: 1 }; assert.match(page(), /<p>The season at ETH ended on 18 Dec\.|<p>No food truck fits your filters today\./); assert.equal(names(page()), ""); hide = {};
  meal = "dinner"; now = at(19); assert.match(page(), /No food trucks for dinner today\./); assert.ok(!page().includes("drows") && !page().includes("dgrid"));
  meal = "lunch"; now = at(12, 0, "2027-01-20"); assert.match(page(), /The plan goes up to Tue,? 29 Dec\./);
  now = at(12); on = false; assert.equal(page(), ""); assert.equal(pinsHtml("Zentrum"), ""); assert.deepEqual(searchEntries(String), []);
}
{ // closures: the same cases as in test_closures.py, plus what the site shows
  const cases = JSON.parse(readFileSync(new URL("closure_cases.json", import.meta.url)));
  for (const [line, want] of cases.read) {
    const [c] = parseClosures(line);
    assert.deepEqual(c ? [c.from, c.to, c.who, c.uni, c.reason, c.reopen, c.note] : null, want, line);
  }
  const lines = parseClosures(cases.lines.join("\n"));
  assert.equal(lines.length, cases.lines.length);
  for (const [name, day, [id, b, uni], , shown] of cases.closed) {
    const c = closureOn(lines, day, { id, b, uni });
    assert.equal(c && closedText(c), shown, name);
  }
  // lines that open a place while others are closed, and a line by hand against an automatic one
  for (const [line, want] of cases.open) assert.equal(parseClosures(line)[0].open, want, line);
  const opening = parseClosures(cases.opening.join("\n"));
  for (const [name, day, [id, b, uni], , shown, then] of cases.opened) {
    const c = closureOn(opening, day, { id, b, uni }), o = openingOn(opening, day, { id, b, uni });
    assert.equal(c && closedText(c), shown, name); assert.equal(!!o, !c, name);
    assert.equal(c ? opensText(c) : o.hours?.join("-") || "usual", then, name);
  }
  assert.equal(closureOn([], "2026-12-24", { id: "HGF30.1", b: "HG", uni: "eth" }), null);
  assert.equal(parseClosures(undefined).length, 0);

  assert.deepEqual(["", " src=auto"].map((src) => openingOn(parseClosures(`2027-03-25 HG open=08:00-16:30${src}`), "2027-03-25", { b: "HG", uni: "eth" })), [{ hours: [480, 990], auto: false }, { hours: [480, 990], auto: true }]);

  // the owner's example, and the day it opens again; the end of a chain brings its own hours
  const at = (text, day, place = {}) => closureOn(parseClosures(text), day, { id: "HGF30.1", b: "HG", uni: "eth", ...place });
  const said = (c) => c && [closedText(c), opensText(c), untilText(c)];
  const xmas = "2026-12-24 2027-01-03 ETH reason=holiday reopen=08:00-20:00 Christmas";
  assert.deepEqual(said(at(xmas, "2026-12-30")), ["Closed until 3 Jan · Christmas", "Opens 4 Jan, 08:00 to 20:00", "until 3 Jan"]);
  assert.deepEqual(said(at(`${xmas}\n2027-01-04 2027-01-08 HG reason=renovation`, "2026-12-30")), ["Closed until 8 Jan", "", "until 8 Jan"]);
  assert.deepEqual(said(at(`${xmas}\n2027-01-04 2027-01-31 HG reopen=10:00-18:00 Christmas`, "2026-12-30")), ["Closed until 31 Jan · Christmas", "Opens 1 Feb, 10:00 to 18:00", "until 31 Jan"]);

  // open day and night with a card: only a line for the place or its building closes it
  assert.equal(at(xmas, "2026-12-30", { own: true }), null);
  assert.equal(at("2026-12-24 2027-01-03 ALL Christmas\n2026-12-24 2027-01-03 ETH uni=all Christmas", "2026-12-30", { own: true }), null);
  assert.equal(at(`${xmas}\n2026-12-29 2026-12-30 HG Paint`, "2026-12-29", { own: true }).to, "2026-12-30");
  assert.equal(at(`${xmas}\n2026-12-29 2026-12-30 HGF30.1 Paint`, "2026-12-29", { own: true }).to, "2026-12-30");

  // the word after the date: the note, shortened if it can be, else the reason; nothing long
  const word = (text) => closureWord(parseClosures(`2026-12-24 2027-01-03 ETH ${text}`)[0]);
  for (const [text, want] of [["Christmas", "Christmas"], ["closed over Christmas and New Year", "Christmas and New Year"], ["Closed for the exams", "Exams"], ["closed", ""],
    ["closed reason=holiday", "Holiday"], ["reason=renovation", "Renovation"], ["reason=exam", "Exams"], ["reason=other", ""], ["", ""],
    ["ETH library, reading room, over Christmas and New Year", ""], ["reason=renovation New windows on all of the floors", "Renovation"]]) assert.equal(word(text), want, text);

  // a building: closed when all its places are; the first one to open again counts, and only what they agree on
  const [a, b] = [at(xmas, "2026-12-30"), at("2026-12-24 2027-01-10 HG Paint", "2026-12-30")];
  assert.equal(allClosed([]), null); assert.equal(allClosed([a, null]), null);
  assert.deepEqual(said(allClosed([b, a])), said(a));
  assert.deepEqual(said(allClosed([a, { ...a, why: "Paint", reopen: null }])), ["Closed until 3 Jan", "", "until 3 Jan"]);
  assert.equal(closedText(allClosed([a, { to: null }])), "Closed"); // one of them only for the night
  assert.equal(closedText(allClosed([{ word: "No menu", to: null }, { word: "No menu", to: null }])), "No menu");
}

{ // "Holiday: opening hours may differ": for the closed university, or for everybody when many places of a kind are closed by lines
  const places = [...Array(6).fill("eth"), ...Array(4).fill("uzh")].map((uni, i) => ({ id: `P${i}`, b: `B${i}`, uni }));
  const differs = (text, uni, date = "2027-05-06", L = places) => hoursMayDiffer(parseClosures(text), date, uni, L);
  const both = (text, ...more) => [differs(text, "eth", ...more), differs(text, "uzh", ...more)];
  assert.equal(MANY_CLOSED, 0.3);
  assert.deepEqual(both(""), [false, false]); // a normal day
  assert.deepEqual(both("2027-05-06 ALL uni=all reason=holiday src=auto Ascension"), [true, true]); // a public holiday
  assert.deepEqual(both("2027-05-06 ALL uni=all reason=holiday", "2027-05-07"), [false, false]); // the day after
  assert.deepEqual(both("2027-05-06 UZH uni=uzh reason=holiday"), [true, true]); // UZH is closed: 4 of 10, so ETH's hours may differ too
  // ETH only has 4 of 20 places: not many. For ETH itself it counts anyway
  const few = [...places.slice(0, 4), ...Array.from({ length: 16 }, (_, i) => ({ id: `U${i}`, b: "KOL", uni: "uzh" }))];
  assert.deepEqual(both("2027-05-06 ETH uni=eth reason=holiday", "2027-05-06", few), [true, false]);
  // single places: from 30 % on, with the ones the usual closing times close not counted
  const lines = (n) => Array.from({ length: n }, (_, i) => `2027-05-06 P${i} reason=renovation`).join("\n");
  assert.deepEqual([both(lines(2)), both(lines(3)), both(lines(3), "2027-05-06", [])], [[false, false], [true, true], [false, false]]);
  // a line by hand says that the university is open: no holiday any more. Places that a card opens aren't closed
  assert.deepEqual(both("2027-05-06 ALL uni=all reason=holiday src=auto\n2027-05-06 ALL open=yes"), [false, false]);
  assert.equal(differs("2027-05-06 ETH reason=holiday", "uzh", "2027-05-06", places.map((p) => ({ ...p, own: true }))), false);
}

{ // Mensas: hours and menus of a day (site/mensa-plan.js). A predicted menu shows only where it would be served, and opens nothing
  const M = { // today is Monday 7 Dec 2026; the menus of this week are out, for both universities
    "eth:1:lunch": { name: "A", uni: "eth", building: "MM", hours: "11:15–13:30" },
    "eth:1:dinner": { name: "A", uni: "eth", building: "MM", hours: "17:30–19:30" },
    "eth:2:lunch": { name: "B", uni: "eth", building: "HG", hours: "11:00–14:00" }, // a standing plan: never "official"
    "uzh:c:lunch": { name: "C", uni: "uzh", building: "MEN", hours: "11:00–14:30" },
    "uzh:c:dinner": { name: "C", uni: "uzh", building: "MEN", hours: "17:00–19:00", off: [["2026-12-21", "2027-02-19"]] }, // no dinner between the semesters
  };
  const week = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"], ids = Object.keys(M);
  const days = (id, L = week) => Object.fromEntries(L.map((d) => [d, M[id].hours]));
  const dish = (m, date, name = m) => ({ m, date, name, key: name, meal: m.split(":")[2], line: "", p: [6], veg: 0 });
  const menus = ({ on = {}, hours = {}, official = {} } = {}) => ({
    mensas: Object.fromEntries(ids.map((id) => [id, { ...M[id], days: days(id, hours[id]), official: official[id] ?? on[id] ?? (id.startsWith("eth:2") ? [] : week) }])),
    dishes: ids.flatMap((id) => (on[id] ?? week).map((d) => dish(id, d))),
  });
  const plan = (text = "", { history = {}, today = "2026-12-07", ...more } = {}) => {
    const lines = parseClosures(text);
    return mensaPlan({
      menus: menus(more), history, today, closed: (place, date) => closureOn(lines, date, place), opening: (place, date) => openingOn(lines, date, place),
      normal: (date) => !["eth", "uzh"].some((uni) => closureOn(lines, date, { uni })),
    });
  };
  const on = (p, date) => { const { list, predicted } = p.menu(date); return `${predicted ? "predicted" : "published"}: ${list.map((d) => d.m).join(" ")}`.trim(); };
  const time = (x) => x && x.map((m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`).join("-");
  const all = ids.join(" ");

  // a published menu shows, with that day's hours; a normal day whose menus aren't out yet gets the last week's, on the usual hours
  const normal = plan();
  assert.equal(on(normal, "2026-12-08"), `published: ${all}`); assert.equal(time(normal.hours("eth:1:lunch", "2026-12-08")), "11:15-13:30");
  assert.equal(on(normal, "2026-12-15"), `predicted: ${all}`); assert.equal(time(normal.hours("eth:1:lunch", "2026-12-15")), "11:15-13:30");
  assert.ok(normal.menu("2026-12-15").list.every((d) => d.date === "2026-12-15"));

  // closed that day: a holiday for both, for one of them, a line for the building only, an automatic line. Then no predicted menu, and no hours
  const eth = "eth:1:lunch eth:1:dinner eth:2:lunch", uzh = "uzh:c:lunch uzh:c:dinner";
  for (const [text, left] of [["2026-12-15 ALL uni=all reason=holiday", ""], ["2026-12-15 ETH reason=holiday Christmas", uzh], ["2026-12-15 UZH uni=uzh reason=holiday src=auto", eth],
    ["2026-12-14 2026-12-16 MM reason=renovation", `eth:2:lunch ${uzh}`]]) {
    const p = plan(text); assert.equal(on(p, "2026-12-15"), `predicted: ${left}`.trim(), text);
    for (const id of ids) assert.equal(!!p.hours(id, "2026-12-15"), left.includes(id), `${text}: ${id}`);
  }
  // the day before and after are normal ones; and a closed day is never the model for another one
  const xmas = "2026-12-15 2026-12-16 ALL uni=all reason=holiday Christmas";
  assert.equal(on(plan(xmas), "2026-12-17"), `predicted: ${all}`);
  const once = { history: { goose: [["2026-12-08", "eth:1:lunch", "Goose"]], soup: [["2026-12-01", "eth:1:lunch", "Soup"]] }, on: Object.fromEntries(ids.map((id) => [id, []])), hours: {} };
  assert.deepEqual(plan("", { ...once, today: "2026-12-14" }).menu("2026-12-15").list.map((d) => d.name), ["Goose"]);
  assert.deepEqual(plan("2026-12-08 ETH reason=holiday", { ...once, today: "2026-12-14" }).menu("2026-12-15").list.map((d) => d.name), ["Soup"]);

  // it doesn't serve that meal: no dinner between the semesters, none on a weekday it never does, nothing at the weekend
  assert.equal(on(plan("", { today: "2026-12-18" }), "2026-12-22"), "predicted: eth:1:lunch eth:1:dinner eth:2:lunch uzh:c:lunch");
  const noFriday = { on: { "eth:1:dinner": week.slice(0, 4) }, hours: { "eth:1:dinner": week.slice(0, 4) } };
  assert.equal(on(plan("", noFriday), "2026-12-18"), "predicted: eth:1:lunch eth:2:lunch uzh:c:lunch uzh:c:dinner"); assert.equal(plan("", noFriday).hours("eth:1:dinner", "2026-12-18"), null);
  assert.equal(on(plan(), "2026-12-19"), "published:"); assert.equal(plan().hours("eth:1:lunch", "2026-12-19"), null);
  const saturday = { history: { x: [["2026-12-05", "eth:1:lunch", "X"]] } };
  assert.equal(on(plan("", saturday), "2026-12-19"), "predicted:");

  // the menus of its week are out and say nothing for that day: nothing served, whatever was on last week. Open or closed by its hours
  const gap = week.filter((d) => d !== "2026-12-09"), last = { history: Object.fromEntries(ids.map((id) => [`old ${id}`, [["2026-12-02", id, "Old"]]])) };
  const none = { on: Object.fromEntries(ids.map((id) => [id, gap])), official: Object.fromEntries(ids.map((id) => [id, week])), ...last };
  assert.equal(on(plan("", none), "2026-12-09"), "predicted:"); assert.equal(time(plan("", none).hours("eth:1:lunch", "2026-12-09")), "11:15-13:30");
  assert.equal(plan("", { ...none, hours: { "eth:1:lunch": gap } }).hours("eth:1:lunch", "2026-12-09"), null);
  // only one university's menus are out: the other's may be predicted
  const half = { on: { ...Object.fromEntries(ids.map((id) => [id, []])), "uzh:c:lunch": ["2026-12-10"] }, official: Object.fromEntries(ids.map((id) => [id, id.startsWith("uzh") ? ["2026-12-10"] : []])), hours: Object.fromEntries(ids.map((id) => [id, []])), ...last };
  assert.equal(on(plan("", half), "2026-12-09"), "predicted: eth:1:lunch eth:1:dinner eth:2:lunch");

  // an official menu or official hours for that very day keep a mensa open while its university is closed. A standing plan doesn't, and
  // no menu helps against a line for its building
  const day = "2026-12-08", holiday = `${day} ALL uni=all reason=holiday Holiday`;
  assert.equal(on(plan(holiday), day), "published: eth:1:lunch eth:1:dinner uzh:c:lunch uzh:c:dinner"); assert.equal(plan(holiday).hours("eth:2:lunch", day), null);
  assert.equal(time(plan(holiday, none).hours("eth:1:lunch", day)), "11:15-13:30");
  const quiet = { on: { "eth:1:lunch": [] }, official: { "eth:1:lunch": [day], "eth:1:dinner": [] } };
  assert.equal(on(plan(holiday, quiet), day), "published: uzh:c:lunch uzh:c:dinner"); assert.equal(time(plan(holiday, quiet).hours("eth:1:lunch", day)), "11:15-13:30"); // hours, no menu
  assert.equal(on(plan(`${holiday}\n${day} MM reason=renovation`), day), "published: uzh:c:lunch uzh:c:dinner");

  // a line that opens its building, with hours
  assert.equal(time(plan(`2026-12-15 ALL reason=holiday\n2026-12-15 MM open=12:00-20:00`).hours("eth:1:lunch", "2026-12-15")), "12:00-13:30");
  assert.equal(plan(`2026-12-15 ALL reason=holiday\n2026-12-15 MM open=10:00-16:00`).hours("eth:1:dinner", "2026-12-15"), null);

  // closed until: the end of the closure, or of the time it doesn't serve this meal, or the day before it serves again
  const said = (p, id, date) => { const c = p.shut(id, date); return c && closedText(c); };
  assert.equal(said(plan(), "eth:1:lunch", day), null);
  assert.equal(said(plan("2026-12-14 2026-12-16 ETH reason=holiday Christmas"), "eth:1:lunch", "2026-12-15"), "Closed until 16 Dec · Christmas");
  assert.equal(said(plan(), "uzh:c:dinner", "2026-12-22"), "Closed until 19 Feb"); assert.equal(said(plan("2026-12-24 2027-01-03 UZH Christmas"), "uzh:c:dinner", "2026-12-28"), "Closed until 19 Feb");
  const serves = (...L) => ({ hours: { "eth:1:lunch": L }, on: { "eth:1:lunch": L } });
  assert.equal(said(plan("", serves("2026-12-07", "2026-12-10")), "eth:1:lunch", day), "Closed until 9 Dec");
  assert.equal(said(plan("", serves("2026-12-07")), "eth:1:lunch", day), "Closed"); // nobody knows yet
  assert.equal(said(plan("2026-12-12 2026-12-20 ETH reason=holiday", serves("2026-12-07")), "eth:1:lunch", day), "Closed until 20 Dec");
  // nothing loaded, or an older file without "official" and "days": the days with dishes count
  // the days a mensa has a dish: from the history and the published menus, not on a closed day, not at another mensa
  const past = { goose: [["2026-12-01", "eth:1:lunch", "Goose"], ["2026-12-02", "eth:2:lunch", "Goose"]] }, goose = (k) => k === "goose";
  assert.deepEqual(plan("", { history: past }).dates("eth:1:lunch", goose), ["2026-12-01"]);
  assert.deepEqual(plan("2026-12-01 ETH reason=holiday", { history: past }).dates("eth:1:lunch", goose), []);
  assert.deepEqual(plan().dates("eth:1:lunch", (k) => k === "eth:1:lunch"), week);
  assert.equal(plan("", { history: past }).since, "2026-12-01"); assert.equal(plan().since, null);

  const empty = mensaPlan({ menus: null, history: null, today: day, closed: () => null, opening: () => null, normal: () => true });
  assert.deepEqual(empty.menu(day), { list: [], predicted: false });
  const old = menus(); for (const m of Object.values(old.mensas)) { delete m.official; delete m.days; }
  const lines = parseClosures(holiday), older = mensaPlan({ menus: old, history: null, today: day, closed: (p, d) => closureOn(lines, d, p), opening: () => null, normal: () => true });
  assert.equal(on(older, day), `published: ${all}`); assert.equal(on(older, "2026-12-15"), `predicted: ${all}`);
}

{ // the form for a closure (site/admin): its line, what is missing, the address of the issue
  const { form } = JSON.parse(readFileSync(new URL("closure_cases.json", import.meta.url)));
  const empty = { who: "", from: "", to: "", reason: "holiday", opens: "", closes: "", src: "poster", note: "" };
  for (const [fields, line] of form) {
    const f = { ...empty, ...fields };
    assert.equal(closureLine(f), line); assert.deepEqual(missing(f), [], line);
  }
  const ready = { ...empty, who: "HG", from: "2026-12-24" }, wrong = (more) => missing({ ...ready, ...more });
  assert.deepEqual(missing(empty), ["Choose what is closed.", "Fill in the first closed day."]);
  for (const [more, want] of [[{ to: "2026-12-23" }, "before the first"], [{ opens: "08:00" }, "both times"], [{ closes: "20:00" }, "both times"], [{ opens: "20:00", closes: "08:00" }, "close later"],
    [{ opens: "08:00", closes: "08:00" }, "close later"], [{ note: "x".repeat(25) }, "25 characters"], [{ from: "12026-12-24" }, "can't read"],
    ...["a # b", "color=red", "`x`", "<b>", "a|b", "@someone"].map((note) => [{ note }, "simple punctuation"])]) {
    assert.equal(wrong(more).length, 1, want); assert.ok(wrong(more)[0].includes(want), wrong(more)[0]);
  }
  const url = new URL(issueUrl({ ...ready, to: "2027-01-03", note: "Christmas & New Year" }, "HG, Main building")), q = url.searchParams;
  assert.equal(url.origin + url.pathname, "https://github.com/polyuni/finder/issues/new"); assert.equal(q.get("labels"), "closure");
  assert.equal(q.get("title"), "Closure: HG, Main building, 24 Dec to 3 Jan");
  assert.equal(q.get("body").split("```")[1], "\n2026-12-24 2027-01-03 HG reason=holiday src=poster Christmas & New Year\n");
  assert.ok(new URL(issueUrl(ready, "HG")).searchParams.get("title").endsWith("HG, 24 Dec"));
}

{ // exam hours: on their days they take the place of the normal ones
  const math = "2027-01-09 2027-02-14 uzh:MathBib 09:00-17:00 days=sat-sun math.ethz.ch", place = { id: "uzh:MathBib", b: "HG" };
  const on = (text, day, p = place) => { const x = examHoursOn(parseExamHours(text), day, p); return x && examHoursText(x); };
  assert.equal(on(math, "2027-01-30"), "Exam hours 09:00 to 17:00"); assert.equal(on(math, "2027-02-14"), "Exam hours 09:00 to 17:00");
  for (const day of ["2027-01-29", "2027-01-08", "2027-01-03", "2027-02-20"]) assert.equal(on(math, day), null, day); // a weekday, before, after
  assert.equal(on(math, "2027-01-30", { id: "HGH30.1", b: "HG" }), null);
  // the days of the week, and lines that make no sense: left out, never "every day" instead
  const days = (text) => parseExamHours(`2027-01-25 2027-02-19 HG 08:00-22:00 ${text}`).map((x) => x.days.join(""))[0];
  assert.deepEqual(["", "days=mon-fri", "days=sat-sun", "days=sat", "days=mon,wed", "days=Mon-Wed,sat", "days=sun,mon,mon", "a note"].map(days), ["0123456", "01234", "56", "5", "02", "0125", "06", "0123456"]);
  assert.deepEqual(["days=", "days=fri-mon", "days=weekend", "days=mon-tue-wed"].map(days), Array(4).fill(undefined));
  for (const bad of ["", "# 2027-01-25 2027-02-19 HG 08:00-22:00", "2027-01-25 2027-02-19 HG", "2027-01-25 2027-02-19 HG 8:00-22:00", "2027-01-25 2027-02-19 HG 22:00-08:00", "2027-01-25 2027-02-30 HG 08:00-22:00", "2027-02-19 2027-01-25 HG 08:00-22:00"])
    assert.deepEqual(parseExamHours(bad), [], bad);
  assert.equal(on("2027-01-30 HG 10:00-14:00 one day", "2027-01-30"), "Exam hours 10:00 to 14:00"); assert.deepEqual(parseExamHours(undefined), []);
  // the same cases as in test_closures.py, whose --check looks through the file
  for (const [line, ok] of JSON.parse(readFileSync(new URL("closure_cases.json", import.meta.url))).exam) assert.equal(parseExamHours(line).length, +ok, line);
  // several lines: the place before its building, then the one for fewer days; not for a whole university
  const many = `2027-01-25 2027-02-19 HG 06:00-23:00\n${math}\n2027-02-06 2027-02-07 uzh:MathBib 10:00-14:00\n2027-01-25 2027-02-19 ETH 05:00-23:00`;
  assert.deepEqual(["2027-01-29", "2027-01-30", "2027-02-06"].map((d) => on(many, d)), ["06:00 to 23:00", "09:00 to 17:00", "10:00 to 14:00"].map((t) => `Exam hours ${t}`));
  assert.equal(on(many, "2027-01-30", { id: "CABF31", b: "CAB" }), null);
  // in a popup: every line of these weeks, on any day of the week
  const lines = (text, day) => examLines(parseExamHours(text), day, place).map(examLineText);
  assert.deepEqual(lines(math, "2027-01-27"), ["Exam hours until 14 Feb, Sat - Sun: 09:00 to 17:00"]); assert.deepEqual(lines(math, "2026-12-22"), []);
  assert.deepEqual(lines("2027-01-25 2027-02-19 HG 08:00-22:00\n2027-01-25 2027-02-05 HG 08:00-23:00 days=mon,wed\n2027-01-25 2027-02-06 HG 09:00-23:00 days=sat", "2027-01-27"),
    ["Exam hours until 5 Feb, Mon, Wed: 08:00 to 23:00", "Exam hours until 6 Feb, Sat: 09:00 to 23:00", "Exam hours until 19 Feb: 08:00 to 22:00"]);
  // the real file: every line that isn't a comment can be read
  const file = readFileSync(new URL("exam_hours.txt", import.meta.url), "utf8"), real = file.split("\n").filter((l) => l && !l.startsWith("#"));
  assert.equal(parseExamHours(file).length, real.length); assert.ok(real.length > 0);
}
{ // exam mode: on in the exam session, or by hand; quiet places first, then the emptier ones
  const fc = { periods: [{ from: "2027-01-04", to: "2027-01-22", kind: "lernphase" }, { from: "2027-01-25", to: "2027-02-19", kind: "exam" }] };
  assert.deepEqual(["2027-01-22", "2027-01-23", "2027-01-25", "2027-01-31", "2027-02-19", "2027-02-20"].map((d) => phaseOn(fc, d)), ["lernphase", null, "exam", "exam", "exam", null]);
  assert.equal(phaseOn(undefined, "2027-01-25"), null); assert.equal(phaseOn({ spaces: {} }, "2027-01-25"), null); // a file from before
  assert.deepEqual(["auto", "on", "off", null, "?"].map((m) => [examModeOn(m, "exam"), examModeOn(m, "semester"), examModeOn(m, null)].map(Number).join("")), ["100", "111", "000", "100", "100"]);
  const L = [["loud, empty", "um.laut", 0], ["some, 20", "um.normal", 20], ["unknown, empty", "food.mensa", 0], ["quiet, no count", "um.ruhig", null], ["quiet, 80", "um.ruhig", 80], ["quiet, 30", "um.ruhig", 30], ["some, 10", "um.normal", 10]]
    .map(([name, key, level]) => ({ name, level, keys: new Set([key]) }));
  assert.deepEqual([...L].sort(quietFirst((s) => s.level)).map((s) => s.name), ["quiet, 30", "quiet, 80", "quiet, no count", "some, 10", "some, 20", "loud, empty", "unknown, empty"]);
}
{ // the usual levels of the period a day is in. Here only the name of the curve, on a Thursday in the last week of the Lernphase
  const next = { days: ["exam", "exam", "exam", "lern", "lern", "gap", "gap"], basis_phase: ["exam", "exam", "exam", "lernphase", "lernphase", "break", "break"] };
  const fc = { spaces: { A: next, B: {} }, periods: [{ from: "2027-01-04", to: "2027-01-22", kind: "lernphase" }, { from: "2027-01-25", to: "2027-02-19", kind: "exam" }, { from: "2027-02-22", to: "2027-06-04", kind: "semester" }],
    ahead: [{ phase: "break", from: "2027-01-23", to: "2027-01-24", spaces: { A: { days: "ahead: gap" } } }, { phase: "exam", from: "2027-01-25", to: "2027-02-19", spaces: { A: { days: "ahead: exam" } } }, { phase: "semester", from: "2027-02-22", to: "2027-06-04", spaces: { A: { days: "ahead: semester" } } }] };
  const at = (date) => forecastOn(fc, "A", date).days;
  assert.equal(at("2027-01-21"), next.days); assert.equal(at("2027-01-22"), next.days); assert.equal(at("2027-01-24"), "ahead: gap");
  assert.equal(at("2027-01-25"), "ahead: exam"); assert.equal(at("2027-02-06"), "ahead: exam"); assert.equal(at("2027-03-01"), "ahead: semester");
  // a Monday that is no exam day never gets the exam session's level, in the past or far ahead; a Thursday has a normal one
  assert.equal(at("2027-01-18"), "ahead: semester"); assert.equal(at("2027-07-05"), "ahead: semester"); assert.equal(at("2027-07-08"), next.days);
  const upTo = (n, date) => forecastOn({ ...fc, ahead: fc.ahead.slice(0, n) }, "A", date)?.days;
  assert.equal(upTo(2, "2027-03-01"), "ahead: gap"); assert.equal(upTo(0, "2027-03-01"), undefined); assert.equal(upTo(0, "2027-03-04"), next.days); // nothing better: no level at all
  assert.equal(forecastOn(fc, "B", "2027-02-01"), fc.spaces.B); assert.equal(forecastOn(fc, "C", "2027-02-01"), undefined); // no level of its own there
  assert.equal(forecastOn({ spaces: { A: { days: 1 } } }, "A", "2027-02-01").days, 1); assert.equal(forecastOn(undefined, "A", "2027-02-01"), undefined); // an older file, or none
}

// filter profiles: on when the same filters are set; words only count when the profile has some
import { sameFilters } from "../site/profiles.js";
assert.ok(sameFilters({ vegan: 1 }, { vegan: 1 }));
assert.ok(!sameFilters({ vegan: 1, pork: -1 }, { vegan: 1 }));
assert.ok(sameFilters({ vegan: 1, words: "curry" }, { vegan: 1 }));
assert.ok(!sameFilters({ vegan: 1 }, { vegan: 1, words: "curry" }));
assert.ok(!sameFilters({}, { calm: 1, full: 50 }));
// Add to phone: again an hour after closing, after a day away, once an hour at most, never once installed
const H1 = 3600e3, T1 = 1e12;
assert.equal(popupDue({}, T1), false);
assert.equal(popupDue({ lastSeen: T1 - 23 * H1 }, T1), false);
assert.equal(popupDue({ lastSeen: T1 - 24 * H1 }, T1), true);
assert.equal(popupDue({ lastClosed: T1 - H1 + 1 }, T1), false);
assert.equal(popupDue({ lastClosed: T1 - H1 }, T1), true);
assert.equal(popupDue({ lastClosed: T1 - 5 * H1, lastShown: T1 - H1 + 1 }, T1), false);
assert.equal(popupDue({ lastClosed: T1 - 48 * H1, installed: true }, T1), false);
assert.equal(popupDue({ lastClosed: T1 - 48 * H1, off: true }, T1), false);
// Guided tour: for a new visitor, once more on the third visit if it wasn't started, then never by itself
const tourOf = (s) => tourDue({ visits: 1, seen: T1, asked: 0, ...s });
assert.equal(tourDue(null), false); // somebody who knows the app: nothing is kept
assert.equal(tourOf({}), true); // new
assert.equal(tourOf({ visits: 2 }), false); // it couldn't come on the first visit
assert.equal(tourOf({ asked: 1 }), false); // said no, still the same visit
assert.equal(tourOf({ asked: 1, visits: 2 }), false);
assert.equal(tourOf({ asked: 1, visits: 3 }), true);
assert.equal(tourOf({ asked: 1, visits: 4 }), true); // the third visit began on another page
assert.equal(tourOf({ asked: 2, visits: 3 }), false); assert.equal(tourOf({ asked: 2, visits: 30 }), false); // said no twice
for (const s of [{}, { asked: 1, visits: 3 }]) assert.equal(tourOf({ ...s, done: true }), false); // started or finished
// Which tour runs: the switch on the welcome card, then Animations if it was set by hand, then the device
for (const [all, byHand, device, reduced, box] of [
  [false, null, false, false, false], [false, null, true, true, true], [true, null, true, false, true], [false, true, true, false, false],
  [false, false, true, true, false], [false, false, false, true, false], [false, true, false, false, false], [true, false, true, false, false],
]) { assert.equal(isReduced({ all, byHand, device }), reduced, `${[all, byHand, device]}`); assert.equal(isLimited({ byHand, device }), box, `${[byHand, device]}`); }
for (const [userAgent, maxTouchPoints, kind] of [
  ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", 5, "ios"], ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", 5, "ios"],
  ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", 0, "mac"], ["Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile", 5, "android"],
  ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36", 10, "windows"], ["Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36", 0, "unknown"],
]) assert.equal(deviceKind({ userAgent, maxTouchPoints }), kind, userAgent);
{ // the welcome card after a change of the language: only for the one time the page loads again
  const kept = new Map(), had = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) } });
  assert.equal(cardAgain(), null); comeAgain({ all: true }); assert.deepEqual(cardAgain(), { all: true }); assert.equal(cardAgain(), null); assert.equal(kept.size, 0);
  if (had) Object.defineProperty(globalThis, "sessionStorage", had); else delete globalThis.sessionStorage;
}
// a visit: opened again after at least 30 minutes away
assert.deepEqual(visited({ visits: 1, seen: T1, asked: 1 }, T1 + H1 / 2 - 1), { visits: 1, seen: T1 + H1 / 2 - 1, asked: 1 });
assert.deepEqual(visited({ visits: 1, seen: T1, asked: 1 }, T1 + H1 / 2), { visits: 2, seen: T1 + H1 / 2, asked: 1 });
// Seasons: what the map shows on the days around every change, with the same call as look3() in app.js; 2028 has a 29 February
import { SEASONS, pickedSeason, seasonInAddress, seasonsOn, seasonLook } from "../site/seasons.js";
const mapOn = (day, year = 2028) => seasonLook(new Date(`${year}-${day}T12:00`));
const EFFECTS = ["petals", "leaves", "bare", "warm", "lake", "snowGround", "snowfall"];
for (const [day, id, effects] of [
  ["02-28", "winter", "snowGround snowfall"], ["02-29", "winter", "snowGround snowfall"],
  ["03-01", "early-spring", ""], ["03-14", "early-spring", ""],
  ["03-15", "spring", "petals"], ["04-30", "spring", "petals"],
  ["05-01", "late-spring", ""], ["05-31", "late-spring", ""],
  ["06-01", "summer", "warm lake"], ["08-31", "summer", "warm lake"],
  ["09-01", "early-autumn", ""], ["09-30", "early-autumn", ""],
  ["10-01", "autumn", "leaves"], ["11-25", "autumn", "leaves"],
  ["11-26", "late-autumn", "bare"], ["11-30", "late-autumn", "bare"],
  ["12-01", "winter", "snowGround snowfall"], ["12-31", "winter", "snowGround snowfall"], ["01-01", "winter", "snowGround snowfall"],
]) {
  assert.deepEqual(seasonsOn(new Date(`2028-${day}T12:00`)).map((s) => s.id), [id], day);
  assert.equal(EFFECTS.filter((k) => mapOn(day)[k]).join(" "), effects, day);
}
assert.ok(mapOn("02-28", 2027).snowGround); assert.ok(!mapOn("03-01", 2027).snowGround); // a year without 29 February
// one season on every day, no gaps
for (let d = new Date(2027, 0, 1, 12); d.getFullYear() < 2029; d.setDate(d.getDate() + 1)) assert.equal(seasonsOn(d).length, 1, String(d));
assert.equal(new Set(SEASONS.map((s) => s.id)).size, SEASONS.length);
// an event on top: both count, the event wins
const party = [...SEASONS, { id: "party", name: "Party", start: "10-30", end: "10-31", on: { tree: "pink" } }];
assert.equal(seasonLook(new Date(2027, 9, 31), party).tree, "pink"); assert.ok(seasonLook(new Date(2027, 9, 31), party).leaves);
assert.equal(seasonsOn(new Date(2027, 10, 1), party).length, 1);
// ?season= shows one on any day
assert.equal(seasonInAddress("?season=autumn"), "autumn"); assert.equal(seasonInAddress("?test=1&season=none"), "none");
assert.equal(seasonInAddress("?season=fall"), null); assert.equal(seasonInAddress(""), null); assert.equal(pickedSeason(), null);
globalThis.location = { search: "?season=late-autumn" }; assert.ok(mapOn("07-01").bare);
globalThis.testMode = { season: () => "summer" }; assert.ok(mapOn("01-01").lake); assert.ok(!mapOn("01-01").snowGround); // its menu goes before the address
globalThis.testMode = { season: () => "none" }; assert.deepEqual(mapOn("01-01"), {});
delete globalThis.testMode;
delete globalThis.location;

// The trees: each one keeps its color, all colors are used about as often, petals fall from trees in blossom only
import { colorsOf } from "../site/js/map/trees.js";
import { amountOf, shedding } from "../site/js/map/falling.js";
const { tree: leaves } = mapOn("10-15"), { tree: spring, petals } = mapOn("04-01"), foliage = colorsOf(3000, leaves);
assert.deepEqual(foliage, colorsOf(3000, leaves)); assert.deepEqual(foliage.slice(0, 50), colorsOf(50, leaves));
for (const c of leaves) assert.ok(Math.abs(foliage.filter((x) => x === c).length / 3000 - 1 / leaves.length) < .04, c);
const inBloom = colorsOf(3000, spring); assert.ok(shedding(inBloom, petals).every((i) => petals.includes(inBloom[i])));
assert.equal(shedding(["pink", "pink"], petals).length, 2); // an event recolored them: from any tree
for (const kind of ["petals", "leaves"]) for (const n of [600, 3900]) { assert.ok(amountOf(kind, n, true) < amountOf(kind, n, false) / 2); assert.ok(amountOf(kind, n, true) > 50); }

// Snowmen and Christmas trees: two to one on every campus, fewer on a phone, the same places every time, and the snowmen
// look in all directions. That they are in nobody's way is measured by check_paths.mjs, here only the worst of it
import { heights, surroundings } from "../site/js/map/geometry.js";
import { RADIUS, winterSpots } from "../site/js/map/snowmen.js";
globalThis.window = {};
for (const [key, onComputer, onPhone] of [["zentrum", 15, 9], ["hoenggerberg", 12, 6], ["irchel", 12, 6], ["oerlikon", 9, 6]]) {
  (0, eval)(readFileSync(new URL(`../site/img/model/${key}.js`, import.meta.url), "utf8"));
  const M = window.MODEL[key], around = surroundings(M), high = heights(M), places = (small) => winterSpots(M, high, around, [], [], small); M.key = key;
  const all = places(false), men = all.filter((o) => o.kind === "snowman"), phone = places(true);
  assert.equal(all.length, onComputer, key); assert.equal(phone.length, onPhone, key); assert.equal(men.length, onComputer / 3 * 2, key);
  assert.deepEqual(places(false), all); assert.deepEqual(phone, all.slice(0, onPhone));
  for (const { x, y, kind } of all) for (const what of Object.values(around)) assert.ok(!what.near(x, y, RADIUS[kind]), `${key}: a ${kind} at ${x}, ${y} stands in something`);
  const turns = men.map((o) => o.yaw).sort((a, b) => a - b), gaps = turns.map((a, i) => (turns[i + 1] ?? turns[0] + 2 * Math.PI) - a);
  assert.ok(Math.max(...gaps) < Math.PI * .6, `${key}: no snowman looks to one side`);
}
delete globalThis.window;

// The sun. Known values: the worked example of NREL's Solar Position Algorithm (table A5.1), and noon in Zurich on the
// longest day, when it stands 90° - 47.37° + 23.44° high, due south
const near2 = (a, b, by) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const golden = sunPosition(new Date("2003-10-17T19:30:30Z"), [39.742476, -105.1786]);
near2(golden.azimuth, 194.34, .02); near2(golden.elevation, 39.872, .02);
const noon = sunPosition(new Date("2026-06-21T11:27:30Z"));
near2(noon.azimuth, 180, .3); near2(noon.elevation, 66.07, .02);
near2(sunPosition(new Date("2026-12-21T15:37:00Z")).elevation, -.83, .1); // sunset in the almanac: 16:37
assert.equal(lampLevel(20), 0); assert.equal(lampLevel(-2), 1); assert.equal(darkness(5), 0); assert.equal(darkness(-10), 1);

// What the usual level is made of, in words. One entry of forecast.json for each place; here only Mondays
import { madeOf, stayLevel } from "../site/logic.js";
const fc = (n, neff, basis = "weekday", mixed = false) => ({ n: [n], neff: [neff], basis: [basis], mixed: [mixed] });
const words = (...F) => { const m = madeOf(F, 0); return m && m.days + m.marks; };
assert.equal(words(fc(12, 12)), "12"); assert.equal(words(fc(3, 3)), "3, early");
assert.equal(words(fc(6, 4, "weekday", true)), "6, including normal-period days");
assert.equal(words(fc(6, 3, "days", true)), "6, including normal-period days and other weekdays, early");
assert.equal(words({ ...fc(6, 3, "days", true), basis_phase: ["exam"] }), "6, including non-exam days and other weekdays, early");
assert.equal(words(fc(5, 4, "days")), "5, including other weekdays"); assert.equal(words(fc(8, 4, "any")), "8, including days of other periods");
// many places: more than half of them decide, those without a level that day don't count
assert.equal(words(fc(6, 4, "days", true), fc(4, 4), fc(0, 0, null)), "5"); assert.equal(words(fc(6, 4, "days", true), fc(6, 4, "days"), fc(9, 9)), "7, including other weekdays");
assert.equal(words(fc(0, 0, null), undefined), null); assert.equal(madeOf([], 0), null);
assert.equal(words({ n: [7], basis: ["days"] }), "7, including other weekdays"); // a forecast.json from before the certainty

// The best picks: a gap in the counts doesn't hide a place that is open, but a closed or uncounted one stays out
assert.equal(stayLevel([20, 40], [true, true]), 40); assert.equal(stayLevel([null, 40], [true, true]), 40); assert.equal(stayLevel([0, null], [true, true]), 0);
assert.equal(stayLevel([20, null], [true, false]), null); assert.equal(stayLevel([20, null], [true, null]), null); // closed then, or nobody knows
assert.equal(stayLevel([null, null], [true, true]), null); assert.equal(stayLevel([], []), null);
assert.equal(stayLevel([null, null, 30, null], [true, true, true, true]), null); // most of it unknown

// The weather
const wxAt = Date.parse("2026-12-22T19:00:00Z"), wxFile = { generated: "2026-12-22T18:45:00Z", temp: 6.1, rain: .2, sky: "rain", time: "2026-12-22T18:40:00Z", areas: { "Hönggerberg": { temp: -.4, rain: .2, sky: "snow" } } };
const wxText = (w) => `${weatherTemp(w)}|${weatherWord(w)}`;
const wx = (file, area = "Zentrum", more = {}) => weatherNow(file, area, { now: wxAt, forced: null, ...more });
assert.equal(wxText(wx(wxFile)), "6 °C|Light rain");
assert.equal(wxText(wx(wxFile, "Hönggerberg")), "0 °C|Snow");
assert.equal(wx({ ...wxFile, generated: "2026-12-22T18:29:00Z" }), null); // older than 30 minutes
assert.equal(wx(null), null); assert.equal(wx({}), null);
assert.equal(wxText({ temp: -3.6, rain: 0, sky: null }), "−4 °C|Dry"); assert.equal(wxText({ temp: 3, rain: null, sky: null }), "3 °C|"); assert.equal(wxText({ temp: null, sky: "fog" }), "|Possible fog");
assert.equal(wxText({ temp: 9, rain: 1.2, sky: "rain" }), "9 °C|Rain");
assert.equal(wx(null, "Zentrum", { forced: "fog" }).sky, "fog");
assert.equal(forcedSky("?weather=heavy_rain"), "heavy_rain"); assert.equal(forcedSky("?weather=hail"), null); assert.equal(forcedSky(""), null);
{ // the privacy page names everything the site keeps in the browser (test mode's "test:…" keys are temporary and not on it)
  const site = new URL("../site/", import.meta.url), textOf = (file) => readFileSync(new URL(file, site), "utf8");
  // the owner's page (admin/dashboard*) keeps the owner's key, nothing of a visitor
  const files = readdirSync(site, { recursive: true }).filter((f) => /\.(js|html)$/.test(f) && !/^((data|vendor|js\/test)\/|admin\/dashboard)/.test(f));
  const page = textOf("privacy.html"), named = new Set([...page.matchAll(/class="stored">(\w+)</g)].map((m) => m[1])), kept = new Map();
  for (const file of files) {
    const code = textOf(file), keep = (list) => { for (const [, key] of list) kept.set(key, file); };
    keep(code.matchAll(/\b(?:store\.(?:get|set)|read|write|localStorage\.\w+Item)\("([^"]+)"/g));
    if (/Storage\./.test(code)) keep((code.match(/const KEY = (\{[^}]*\}|"[^"]*")/)?.[1] ?? "").matchAll(/"(\w+)"/g));
    // reached in another way: then the lines above don't see the key
    for (const [all, how] of code.matchAll(/(?:local|session)Storage([.[].{0,24})/g)) assert.match(how, /^\.(length\b|(get|set|remove)Item\(("|k\b|key\b|KEY\b))/, `${file}: ${all}`);
  }
  assert.ok(kept.size > 40 && ["favs", "mprof", "tour", "syncCode", "buddyMe", "wifiTestSamples"].every((key) => kept.has(key)), [...kept.keys()].join(" "));
  assert.deepEqual([...kept].filter(([key]) => !named.has(key)).map((x) => x.join(" in ")), [], "kept, but not on site/privacy.html");
  // the offline copy: its name, and that "Delete everything" finds it
  const copies = [...textOf("sw.js").matchAll(/\b(APP|DATA|STATE|PHOTOS|BEFORE) = "([^"]+)"/g)].map((m) => m[2]); assert.equal(copies.length, 5);
  for (const copy of copies) assert.ok(copy.startsWith("rf-") && page.includes(`<code>${copy}${copy === "rf-app-" ? "…" : ""}</code>`), `${copy}: not on site/privacy.html`);
}
{ // index.html asks ahead of time for exactly what app.js imports, also what those files import, and the deploy step stamps these addresses too
  const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const found = new Set(), follow = (file) => {
    for (const [, from] of read(`site/${file}`).matchAll(/^import .* from "(\.[^"]+)";$/gm)) {
      const next = new URL(from, `http://x/${file}`).pathname.slice(1); if (!found.has(next)) { found.add(next); follow(next); }
    }
  };
  follow("app.js"); const imported = [...found, "app.js"].sort(); // app.js itself is loaded by js/start.js, once the texts are there
  const asked = [...read("site/index.html").matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]).sort();
  assert.ok(imported.length > 5); assert.deepEqual(asked, imported, "site/index.html: modulepreload");
  assert.match(read(".github/workflows/update.yml"), /rel=\\"modulepreload\\"/);
  // the address of every module gets the version when the site is published: the pattern there finds each of them, also with digits ("i18n.js")
  const steps = read(".github/workflows/update.yml"), pattern = "from \\\"(\\.\\.?/[a-z0-9./-]+\\.js)\\\"", folders = [...steps.matchAll(/_site\/((?:[a-z]+\/)*)\*\.js/g)].map((m) => m[1]); assert.equal(steps.split(pattern).length, 3, "the pattern for imports in update.yml");
  for (const file of readdirSync(new URL("../site/", import.meta.url), { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith(".js") && !/^(vendor|data|img)\//.test(f))) {
    const own = [...read(`site/${file}`).matchAll(/^(?:import|export)\b.* from "(\.[^"]+)"/gm)].map((m) => m[1]); if (!own.length) continue;
    assert.ok(folders.includes(file.replace(/[^/]*$/, "")), `update.yml doesn't stamp the imports of site/${file}`); for (const at of own) assert.match(at, /^\.\.?\/[a-z0-9./-]+\.js$/, `site/${file}`);
  }
}
{ // When a dish is on (site/dish-when.js). Today is Wednesday 9 Dec 2026, the menus are out until 20 Dec
  const ask = (days, more = {}) => dishWhen({ days, date: "2026-12-09", today: "2026-12-09", open: () => true, isOut: (w) => w <= "2026-12-14", ...more });
  // published: a fact, never a prediction
  let w = ask(["2026-11-25", "2026-12-09", "2026-12-17"]); assert.deepEqual([w.next, w.due, w.last], ["2026-12-17", null, "2026-11-25"]);
  // not published: the week it is due in, never one whose menu is out
  w = ask(["2026-10-28", "2026-11-18", "2026-12-09"]); assert.deepEqual([w.next, w.due, w.last, w.every], [null, "2026-12-28", "2026-11-18", 3]);
  assert.equal(ask(["2026-12-02", "2026-12-09"]).due, "2026-12-21");
  // served once: the first time, nothing to predict from. All days of one week are still one time
  for (const days of [["2026-12-09"], ["2026-12-07", "2026-12-08", "2026-12-09"]]) { w = ask(days); assert.deepEqual([w.next, w.due, w.every], [null, null, null]); }
  assert.equal(ask(["2026-12-09"]).last, null);
  // a dish that didn't come back when it was due isn't predicted any more
  assert.equal(ask(["2026-11-16", "2026-11-23"], { date: null }).due, null);
  // closed weeks don't count, and nothing is predicted in one
  const open = (week) => !["2026-12-21", "2026-12-28"].includes(week);
  assert.equal(ask(["2026-12-02", "2026-12-09"], { open }).due, "2027-01-04");
  assert.equal(ask(["2026-12-16", "2027-01-06"], { open }).every, 1);
  // the popup of a past or a predicted day looks from today; the one of a coming day looks from that day
  w = ask(["2026-12-07", "2026-12-09"], { date: "2026-12-07" }); assert.deepEqual([w.next, w.last], ["2026-12-09", "2026-12-07"]);
  w = ask(["2026-12-09", "2026-12-15", "2026-12-16"], { date: "2026-12-15" }); assert.deepEqual([w.next, w.last], ["2026-12-16", "2026-12-09"]);
  assert.ok(ask(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]).daily);
}
console.log("logic ok");
