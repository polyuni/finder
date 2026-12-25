// The rules of the day plan (site/js/dayplan/plan.js) with invented days: lessons, places, mensas and trucks are made up, only the buildings are
// real ones, for their distances. No page, no clock:  node scripts/test_dayplan.mjs
import "./words.mjs";
import assert from "node:assert/strict";
import { BUILDINGS, distance } from "../site/logic.js";
import { MARGIN, dayPlan, wayBetween } from "../site/js/dayplan/plan.js";
import { worldOf } from "../site/js/dayplan/world.js";

const walk = (a, b) => (a === b ? 1 : Math.max(1, Math.round((distance(BUILDINGS[a], BUILDINGS[b]) * 1.3) / 80)));
const at = (text) => { const [h, m] = text.split(":"); return h * 60 + +m; }, clock = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const lesson = (from, to, room = "", more = {}) => ({ key: `${from} ${room}`, start: at(from), end: at(to), room, ...more });
const levels = (percent) => Array(48).fill(percent), OPEN = [[at("07:00"), at("22:00")]];
const place = (id, b, percent = 40, spans = OPEN, more = {}) => ({ id, name: id, b, spans, hoursKnown: true, levels: typeof percent === "number" || percent === null ? levels(percent) : percent, ...more });
const room = (id, b, spans = OPEN) => ({ id, name: id, b, seats: 40, spans });
const meal = (id, b, state = "sure", from = "11:00", to = "13:30", type = "mensa") => ({ id, name: id, b, state, from: at(from), to: at(to), type });
const day = (more = {}) => ({ isPast: false, buildingOf: (text) => { const b = text.split(" ")[0]; return BUILDINGS[b] ? b : ""; }, walk, places: [place("Reading room", "HG"), place("Quiet corner", "CAB"), place("Loft", "HCI")], rooms: null, meals: [], noMeals: "closed", ...more });
const kinds = ({ steps }) => steps.map((s) => s.kind).join(" "), only = (plan, kind) => plan.steps.filter((s) => s.kind === kind), first = (plan, kind) => only(plan, kind)[0], names = (step) => step.picks.map((p) => p.place.name);

/* ---- After a lesson: a study place near the last and the next room ---- */
{
  const plan = dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson("14:15", "16:00", "CAB G 61")], day({ places: [place("Far away", "HCI", 10), place("On the way", "CAB", 40), place("Behind", "HG", 40)] }));
  assert.equal(kinds(plan), "lesson study lunch lesson study"); // nothing to eat: the place is for the whole gap, and it is said once
  const step = first(plan, "study"), [best] = step.picks; assert.deepEqual([step.start, best.arrive, best.leave], [600, 600 + best.there.minutes, 855 - best.on.minutes]);
  assert.ok(["On the way", "Behind"].includes(best.place.name)); assert.equal(names(step).includes("Far away"), false, "another campus is no choice next to it");
  assert.equal(best.level, 40); assert.equal(best.closesAt, null); assert.equal(first(plan, "lunch").why, "closed");
}
{ // emptier wins, but not at any distance; from 80 % on a place comes after all others
  const go = (...places) => names(first(dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson("10:15", "11:00", "HG E 5"), lesson("15:15", "17:00", "HG E 3")], day({ places })), "study"))[0];
  assert.equal(go(place("a", "HG", 70), place("b", "HG", 30)), "b"); assert.equal(go(place("a", "HG", 50), place("b", "IFW", 40)), "a");
  assert.equal(go(place("a", "HG", 80), place("b", "IFW", 79)), "b"); assert.equal(go(place("a", "HG", 95)), "a", "full is still better than nothing");
  assert.equal(go(place("a", "HG", null), place("b", "HG", 50)), "b"); assert.equal(go(place("a", "HG", null), place("b", "HG", 70)), "a", "not counted: like 60 %");
  assert.equal(go(place("a", "HG", 50, OPEN, { hoursKnown: false }), place("b", "IFW", 70)), "b", "nobody knows its hours: after the others");
}
{ // how full it gets at most counts, not how full it is at the start
  const rising = levels(20).map((v, i) => (i >= 24 ? 90 : v)), plan = dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson("14:15", "16:00", "HG E 3")], day({ places: [place("Rises", "HG", rising), place("Steady", "HG", 60)] }));
  assert.equal(names(first(plan, "study"))[0], "Steady");
  // the count of this moment is for whoever gets there now, not for somebody who is there already
  const now = (liveSlot) => names(first(dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson("14:15", "16:00", "HG E 3")], day({ places: [place("Full today", "HG", 20, OPEN, { now: 95 }), place("Steady", "HG", 60)], liveSlot })), "study"))[0];
  assert.equal(now(20), "Steady"); for (const slot of [null, 17, 19, 21, 24]) assert.equal(now(slot), "Full today", `${slot}`);
}

/* ---- Enough time before it closes ---- */
{
  const go = (spans) => first(dayPlan([lesson("14:15", "16:00", "HG E 3")], day({ places: [place("Room", "HG", 40, spans)] })), "study");
  assert.equal(go([[420, at("16:30")]]), undefined, "29 minutes at the table aren't enough"); const step = go([[420, at("16:31")]]); assert.equal(step.picks[0].closesAt, at("16:31")); assert.equal(step.end, at("16:31"));
  assert.equal(go([]), undefined, "closed"); assert.equal(go([[at("17:00"), 1320]]), undefined, "opens later"); assert.equal(go(OPEN).isLast, true); assert.equal(go(OPEN).picks[0].closesAt, null);
  assert.equal(names(first(dayPlan([lesson("14:15", "16:00", "HG E 3")], day({ places: [place("Closes", "HG", 40, [[420, at("16:45")]]), place("Stays open", "HG", 40)] })), "study"))[0], "Stays open");
}

/* ---- Too short to go anywhere ---- */
{
  const same = dayPlan([lesson("08:15", "09:00", "HG E 3"), lesson("09:15", "10:00", "HG E 5")], day()); assert.equal(kinds(same), "lesson stay lesson study");
  const other = dayPlan([lesson("08:15", "09:00", "HG E 3"), lesson("09:15", "10:00", "CAB G 61")], day()), way = first(other, "way"); assert.equal(kinds(other), "lesson way lesson study"); assert.deepEqual([way.from, way.to, way.isRide, way.missing], ["HG", "CAB", false, 0]); assert.equal(way.minutes, walk("HG", "CAB"));
  const none = dayPlan([lesson("08:15", "09:00", "HG E 3"), lesson("09:00", "10:00", "CAB G 61")], day()); assert.equal(first(none, "way").missing, walk("HG", "CAB"), "no time at all for the way");
  assert.ok(walk("CAB", "ML") <= 2); assert.deepEqual(only(dayPlan([lesson("08:15", "09:00", "CAB G 61"), lesson("09:00", "10:00", "ML D 28")], day()), "way").map((s) => s.missing), [0], "two minutes late: nothing to warn of");
  assert.equal(kinds(dayPlan([lesson("08:15", "09:00", "HG E 3"), lesson("09:00", "10:00", "HG E 3")], day())), "lesson lesson study");
  const edge = (end) => kinds(dayPlan([lesson("08:15", "09:00", "HG E 3"), lesson(end, "10:20", "HG E 5")], day())); assert.equal(edge("09:31"), "lesson stay lesson study"); assert.equal(edge("09:32"), "lesson study lesson study", "1 minute there, 30 at the table, 1 back");
}

/* ---- Two campuses ---- */
{
  const ride = wayBetween(walk, "HG", "HCI"); assert.deepEqual(ride, { minutes: 25 + MARGIN, isRide: true }); assert.deepEqual(wayBetween(walk, "HCI", "HG"), ride); assert.equal(wayBetween(walk, "HG", "CAB").isRide, false); assert.equal(wayBetween(walk, "HCI", "HIL").isRide, false);
  for (const b of ["Y15", "BIN"]) assert.equal(wayBetween(walk, "HG", b).isRide, true);
  const go = (next) => dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson(next, "17:00", "HCI G 7")], day());
  const tight = first(go("10:15"), "way"); assert.deepEqual([tight.missing, tight.isRide, tight.to], [15, true, "HCI"]); assert.equal(first(go("10:29"), "way").missing, 1); assert.equal(first(go("10:30"), "way").missing, 0);
  const long = go("12:15"); assert.equal(kinds(long).includes("way"), true); const ways = only(long, "way"); assert.equal(ways.length, 1, "the ride is shown once"); assert.equal(ways[0].missing, 0);
  const there = dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson("13:15", "15:00", "HCI G 7")], day({ places: [place("Loft", "HCI")] })), [ride2, study2] = there.steps.slice(1); assert.deepEqual([ride2.kind, ride2.start, ride2.end, study2.kind, study2.start], ["way", 600, 630, "study", 630], "first the ride, then the place");
  const place1 = first(long, "study").picks[0]; assert.ok(place1.leave + (place1.on.isRide ? 30 : place1.on.minutes) <= at("12:15"));
}

/* ---- Lessons somebody doesn't go to: as if they weren't there ---- */
{
  const meals = [meal("Big mensa", "MM")], world = day({ meals, noMeals: "" }), off = (...x) => ({ ...lesson(...x), isSkipped: true }), A = ["08:15", "10:00", "HG E 3"], B = ["10:15", "12:00", "HCI G 7"], C = ["14:15", "16:00", "CAB G 61"], same = (skipped, without, what) => assert.deepEqual(dayPlan(skipped, world), dayPlan(without, world), what);
  same([lesson(...A), off(...B), lesson(...C)], [lesson(...A), lesson(...C)], "in the middle, on the other campus"); same([off(...A), lesson(...B), lesson(...C)], [lesson(...B), lesson(...C)], "at the start"); same([lesson(...A), lesson(...B), off(...C)], [lesson(...A), lesson(...B)], "at the end");
  const free = dayPlan([lesson(...A), off(...B), lesson(...C)], world); assert.equal(kinds(free), "lesson study lunch study lesson study"); assert.ok(!JSON.stringify(free).includes("HCI"), "nobody goes to its campus"); assert.equal(first(dayPlan([lesson(...A), lesson(...B), lesson(...C)], world), "way").isRide, true);
  assert.deepEqual(dayPlan([off(...A), off(...B), off(...C)], world).steps, [], "the whole day"); same([off("08:15", "10:00"), lesson(...C)], [lesson(...C)], "its room isn't missing"); same([off("14:15", "16:00", "HG E 3"), lesson(...C)], [lesson(...C)], "at the same time as one they go to: nothing clashes"); same([{ ...off(...A), allDay: true }, lesson(...C)], [lesson(...C)]);
}

/* ---- Lunch ---- */
{
  const meals = [meal("Big mensa", "MM"), meal("Small mensa", "CAB"), meal("Hill mensa", "HPH")], lessons = [lesson("08:15", "10:00", "HG E 3"), lesson("14:15", "16:00", "CAB G 61")], plan = dayPlan(lessons, day({ meals, noMeals: "" })), lunch = first(plan, "lunch");
  assert.equal(kinds(plan), "lesson study lunch study lesson study", "study, lunch, study"); assert.equal(only(plan, "lunch").length, 1); assert.equal(lunch.start, 720); assert.equal(lunch.end, 765); assert.equal(names(lunch).includes("Hill mensa"), false);
  const [before, after] = only(plan, "study"); assert.ok(before.picks[0].leave <= lunch.start && after.start === lunch.end); assert.ok(after.picks[0].leave <= at("14:15"));
  const go = (list, meals2, more = {}) => dayPlan(list, day({ meals: meals2, noMeals: "", ...more }));
  // only in the gap in which it is closest to noon
  const two = go([lesson("08:15", "10:00", "HG E 3"), lesson("10:15", "11:00", "HG E 3"), lesson("12:15", "13:00", "HG E 3"), lesson("14:15", "15:00", "HG E 3")], [meal("M", "HG", "sure", "11:00", "14:00")]); assert.deepEqual(only(two, "lunch").map((s) => clock(s.start)), ["11:01"], "too short to study before it: at once");
  // after the last lesson, too
  const last = go([lesson("08:15", "12:00", "HG E 3")], [meal("M", "HG")]); assert.equal(kinds(last), "lesson lunch study"); assert.equal(first(last, "lunch").start, 721);
  // what stops serving too early, opens too late or is too far doesn't come
  assert.equal(first(go([lesson("08:15", "13:00", "HG E 3")], [meal("M", "HG", "sure", "11:00", "13:15")]), "lunch").why, "far"); assert.equal(names(first(go([lesson("08:15", "13:00", "HG E 3")], [meal("M", "HG", "sure", "11:00", "13:16")]), "lunch"))[0], "M");
  assert.equal(first(go([lesson("08:15", "11:00", "HG E 3"), lesson("12:15", "14:00", "HG E 3")], [meal("Opens late", "HG", "sure", "11:45", "14:00")]), "lunch").why, "far", "29 minutes to eat");
  // what surely fits comes before what isn't sure, at the same distance
  const order = ["nomenu", "unconfirmed", "unsure", "later", "sure"]; assert.deepEqual(names(first(go([lesson("08:15", "12:00", "HG E 3")], order.map((state) => meal(state, "HG", state))), "lunch")), ["sure", "later", "unsure"]);
  assert.equal(names(first(go([lesson("08:15", "12:00", "HG E 3")], [meal("Truck", "HG", "sure", "11:00", "14:00", "truck"), meal("M", "HIL")]), "lunch"))[0], "Truck");
  // why there is nothing
  for (const why of ["closed", "filters"]) assert.equal(first(go([lesson("08:15", "11:00", "HG E 3"), lesson("13:15", "14:00", "HG E 3")], [], { noMeals: why }), "lunch").why, why);
  assert.equal(only(go([lesson("08:15", "10:00", "HG E 3"), lesson("15:15", "17:00", "HG E 3"), lesson("17:15", "18:00", "HG E 3")], []), "lunch").length, 1);
  // a day without any time for it
  const full = [lesson("08:15", "11:00", "HG E 3"), lesson("11:15", "13:00", "HG E 3"), lesson("13:15", "15:00", "HG E 3")]; assert.equal(go(full, meals).noLunch, true); assert.equal(only(go(full, meals), "lunch").length, 0); assert.equal(plan.noLunch, false); assert.equal(go([lesson("15:15", "17:00", "HG E 3")], meals).noLunch, false); assert.equal(only(go([lesson("15:15", "17:00", "HG E 3")], meals), "lunch").length, 0);
  // lunch and another campus: eat first or there, one ride, and in time
  const hill = go([lesson("08:15", "11:00", "HG E 3"), lesson("13:15", "15:00", "HCI G 7")], meals); assert.equal(only(hill, "way").filter((s) => s.isRide).length, 1, kinds(hill)); const ends = hill.steps.filter((s) => s.kind === "way" || s.kind === "lunch").map((s) => s.end); assert.ok(Math.max(...ends) <= at("13:15"));
}

/* ---- A choice of the person ---- */
{
  const lessons = [lesson("08:15", "10:00", "HG E 3"), lesson("11:15", "13:00", "HG E 3")], world = day({ places: [place("a", "HG", 20), place("b", "HG", 40), place("c", "CAB", 40), place("d", "HG", 60)], rooms: [room("HG D 1", "HG"), room("HG D 2", "HG", [[at("10:30"), 1320]])] });
  const plan = dayPlan(lessons, world), step = first(plan, "study"); assert.deepEqual(names(step), ["a", "b", "HG D 1"], "one free classroom is among the others");
  const other = first(dayPlan(lessons, world, { [step.id]: "place:b" }), "study"); assert.equal(other.id, step.id); assert.deepEqual(names(other), ["b", "a", "HG D 1"]); assert.equal(names(first(dayPlan(lessons, world, { [step.id]: "place:gone" }), "study"))[0], "a");
  assert.equal(names(first(dayPlan(lessons, day({ places: [place("a", "HG", 95)], rooms: [room("HG D 1", "HG")] })), "study"))[0], "HG D 1", "a free classroom rather than a full library");
  assert.equal(only(dayPlan(lessons, day({ places: [], rooms: [room("x", "HG", [[at("10:00"), at("10:20")]])] })), "study").length, 0, "booked again after 20 minutes");
}

/* ---- Rooms that aren't known ---- */
{
  const lessons = [lesson("08:15", "10:00", "HG E 3"), lesson("10:15", "12:00"), lesson("15:15", "17:00", "CAB G 61")], plan = dayPlan(lessons, day()); const step = plan.steps.find((s) => s.guess);
  assert.deepEqual(step.guess, { from: "last", b: "HG" }); assert.equal(step.start, at("12:00")); assert.equal(plan.steps.filter((s) => s.guess).length, 1);
  assert.deepEqual(dayPlan([lesson("08:15", "10:00"), lesson("12:15", "14:00", "CAB G 61")], day()).steps.find((s) => s.guess).guess, { from: "next", b: "CAB" });
  const three = [lesson("08:15", "09:00", "HG E 3"), lesson("09:15", "10:00", "CAB G 61"), lesson("10:15", "12:00"), lesson("15:15", "17:00", "HG E 3")]; assert.equal(dayPlan(three, day()).steps.find((s) => s.guess).guess.b, "CAB", "the last one, not the first one");
  assert.equal(kinds(dayPlan([lesson("08:15", "10:00"), lesson("12:15", "14:00", "Room at home")], day())), "lesson blind lesson"); assert.equal(kinds(dayPlan([lesson("08:15", "10:00")], day())), "lesson");
  const next = first(dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson("11:15", "12:00")], day()), "study").picks[0]; assert.equal(next.on.minutes, 5, "a few minutes for a way that nobody knows");
}

/* ---- Lessons at the same time; whole days; past days ---- */
{
  const plan = dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson("09:15", "11:00", "CAB G 61"), lesson("13:15", "14:00", "HG E 3")], day({ places: [place("Quiet corner", "CAB")] })), [block] = plan.steps; assert.equal(block.isClash, true); assert.equal(block.end, at("11:00")); assert.equal(only(plan, "lesson").length, 2);
  assert.equal(first(plan, "study").picks[0].there.minutes, 1, "from CAB, where the later one was: a place there"); assert.equal(kinds(dayPlan([lesson("08:15", "10:00", "HG E 3", { allDay: true })], day())), "");
  const past = dayPlan([lesson("08:15", "10:00", "HG E 3"), lesson("10:15", "12:00", "CAB G 61"), lesson("14:15", "15:00", "CAB G 61")], day({ isPast: true })); assert.equal(kinds(past), "lesson way lesson lesson"); assert.equal(past.noLunch, false);
}

/* ---- Whatever comes in, the plan never overlaps, never sends anybody too late, and nothing breaks ---- */
{
  let seed = 7; const pick = (list) => { seed = (seed * 48271) % 2147483647; return list[seed % list.length]; };
  const B = ["HG", "CAB", "ML", "CHN", "HCI", "HIL", "Y15", "BIN", ""];
  for (let i = 0; i < 3000; i++) {
    const lessons = []; let t = 480 + pick([15, 75, 135]);
    while (t < 1080 && lessons.length < 6) { const end = t + pick([45, 105, 165]); const b = pick(B); lessons.push({ key: `${i}-${t}`, start: t, end, room: b && `${b} E 1` }); t = end + pick([-30, 0, 15, 15, 75, 135, 195]); }
    const world = day({ places: B.filter(Boolean).map((b) => place(`p${b}`, b, pick([10, 50, 90, null]), pick([OPEN, [[600, 900]], []]))), rooms: pick([null, [room("r", "HG")]]), meals: B.filter(Boolean).map((b) => meal(`m${b}`, b, pick(["sure", "later", "unsure"]), "11:00", pick(["13:30", "14:00"]))), noMeals: "", ...(i % 7 ? {} : { meals: [], noMeals: "closed" }) });
    const { steps } = dayPlan(lessons, world), text = JSON.stringify(steps); assert.equal(/NaN|undefined/.test(text), false); assert.ok(steps.filter((s) => s.kind === "lunch").length <= 1);
    steps.forEach((s, k) => {
      assert.ok(s.end == null || s.end >= s.start, `${s.kind} ${clock(s.start)}`); const next = steps[k + 1]; if (next) assert.ok(s.start <= next.start, `${i}: ${kinds({ steps })}`);
      const lesson2 = steps.slice(k).find((x) => x.kind === "lesson" && x !== s); // whoever follows it is in time for the next lesson
      if (s.picks?.[0] && lesson2) assert.ok(s.picks[0].leave + (s.picks[0].on?.minutes ?? 0) <= lesson2.start);
      for (const p of s.picks ?? []) { if (s.kind === "study") assert.ok(p.until - p.arrive >= 30 && p.until <= Math.max(...p.place.spans.map((x) => x[1]))); else assert.ok(p.start >= p.place.from && p.start <= p.place.to - 15 && p.end - p.start >= 30); }
    });
  }
}
/* ---- What the site knows of a day (world.js), with a pretend site ---- */
{
  const DATE = "2027-04-13", space = (i, more = {}) => ({ i, id: `S${i}`, name: `Place ${i}`, t: `HG E ${i}`, b: "HG", uni: "eth", hours: [], n: false, pct: null, closed: false, ...more });
  const menu = { "eth:1:lunch": ["Fits"], "eth:2:lunch": ["Hidden"], "eth:3:lunch": ["Unsure"], "eth:4:lunch": [] }, mensa = (id, more = {}) => ({ id, n: id, b: "MM", u: "eth", meal: "lunch", ...more });
  const truck = (t, more = {}) => ({ t, place: "poly", date: DATE, from: "11:00", to: "14:00", ...more });
  const site = (more = {}) => {
    const own = {
      today: () => DATE, minute: () => 520, uni: () => "", filters: () => ({}), trucksOn: () => true, places: () => [], mensas: () => [], hasBuilding: (b) => b !== "NEW", uniOfRoom: (r) => r.uni ?? "eth", ofUni: () => true, walk, dishKey: (d) => `key of ${d.name}`,
      hoursOf: () => [480, 1200], placeClosure: () => null, usual: () => 40, truckShut: () => null, roomsShut: () => null, uniClosed: () => null, mayDiffer: () => false, mensaOut: () => false, fits: (d) => d.name !== "Hidden", unsure: (d) => d.name === "Unsure", hidesAllergens: () => false, ...more,
    };
    const plan = { hours: () => [675, 810], isOut: () => true, menu: () => ({ list: Object.entries(menu).flatMap(([m, L]) => L.map((name) => ({ m, name, p: [7] }))), predicted: false }), ...more.plan };
    const raw = { fc: { generated: `${DATE}T06:00:00`, spaces: {}, ahead: [], periods: [{ from: "2027-02-22", to: "2027-06-04", kind: "semester" }] }, rooms: { rooms: [] }, trucks: { places: { poly: { name: "Polyterrasse", uni: "eth", building: "HG" } }, trucks: { a: { name: "Truck A" }, b: { name: "Truck B" } }, visits: [] }, plan, ...more.raw };
    return { ...own, raw: () => raw };
  };
  const of = (more, date = DATE) => worldOf(date, site(more)), spans = (more, one = {}) => of({ places: () => [space(1, one)], ...more }).places[0];
  // a room whose building isn't on the site's list, or while that list is missing: nobody knows the way
  assert.deepEqual([of({}).buildingOf("HG E 3"), of({ hasBuilding: () => false }).buildingOf("HG E 3"), of({}).buildingOf("Room 5")], ["HG", "", ""]);
  // hours: usual ones, none, unknown, day and night, closed by a line, closed by the feed today only, and without the meal times of a mensa
  assert.deepEqual(spans({}).spans, [[480, 1200]]); assert.deepEqual(spans({ hoursOf: () => null }).spans, []); assert.deepEqual([spans({ hoursOf: () => undefined }).hoursKnown, spans({}).hoursKnown], [false, true]); assert.deepEqual(spans({}, { n: true }).spans, [[0, 1440]]);
  assert.deepEqual(spans({ placeClosure: () => ({ to: DATE }) }).spans, []); assert.deepEqual(spans({}, { closed: true }).spans, []); assert.equal(of({ places: () => [space(1, { closed: true })] }, "2027-04-14").places[0].spans.length, 1, "closed right now says nothing about tomorrow");
  assert.deepEqual(spans({}, { hours: ["Mon - Fri: 08.00 - 20.00", "Meal time: Mon - Fri: 11.15 - 14.00"] }).spans, [[480, 675], [840, 1200]]);
  // levels: only of the same period
  const known = (fc, date) => of({ places: () => [space(1)], raw: { fc: { periods: [{ from: "2027-02-22", to: "2027-06-04", kind: "semester" }], ...fc } } }, date).places[0].levels.some((v) => v != null), phase = (kind) => ({ spaces: { S1: { basis_phase: Array(7).fill(kind) } } });
  assert.equal(known(phase("semester"), "2027-05-04"), true); assert.equal(known(phase("break"), "2027-05-04"), false, "the levels of the holidays for a day in the semester"); assert.equal(known(phase("break"), "2027-06-20"), true); assert.equal(known({ ahead: [{ from: "2027-05-01", to: "2027-05-10", spaces: { S1: {} } }] }, "2027-05-04"), true); assert.equal(known({ ahead: [{ from: "2027-05-01", to: "2027-05-10", spaces: {} }] }, "2027-05-04"), false, "a place that isn't in it"); assert.equal(known({}, "2027-05-04"), false);
  assert.equal(known({ generated: `${DATE}T06:00:00` }, DATE), true); assert.equal(known({ generated: "2027-01-10T06:00:00", ...phase("break") }, DATE), false, "an old file today"); assert.equal(of({ places: () => [space(1)] }, "2027-05-04").facts.noLevels, true);
  // classrooms: free between the bookings, unknown on a day without any
  const rooms = (busy, more = {}) => of({ ...more, raw: { rooms: { rooms: [{ building: "HG", floor: "E", room: "3", seats: "120", busy }, { building: "NEW", floor: "E", room: "1", busy }] } } });
  const [r] = rooms([[`${DATE}T00:00:00`, `${DATE}T08:00:00`], [`${DATE}T10:15:00`, `${DATE}T12:00:00`], [`${DATE}T11:00:00`, `${DATE}T13:00:00`], [`${DATE}T11:15:00`, `${DATE}T12:00:00`], [`${DATE}T21:00:00`, "2027-04-14T02:00:00"]]).rooms;
  assert.deepEqual(rooms([[`${DATE}T23:00:00`, `${DATE}T23:59:00`]]).rooms[0].spans, [[420, 1320]]); assert.deepEqual([r.name, r.seats, r.spans, r.link], ["HG E 3", 120, [[480, 615], [780, 1260]], "#room-0"]);
  assert.equal(rooms([["2027-04-12T08:00:00", "2027-04-12T10:00:00"]]).rooms, null); assert.equal(rooms([["2027-04-12T08:00:00", "2027-04-12T10:00:00"]]).facts.noRooms, true); assert.deepEqual(rooms([[`${DATE}T08:00:00`, `${DATE}T10:00:00`]], { roomsShut: () => ({ to: DATE }) }).rooms, []);
  // lunch: what fits, what isn't sure, what the filters hide; no guessed menu
  const all = Object.keys(menu).map((id) => mensa(id)), meals = (more, date) => { const w = of({ mensas: () => all, ...more }, date); return [w.meals.map((m) => `${m.name.replace(/^eth:|:lunch$/g, "")} ${m.state}`).join(", "), w.noMeals]; };
  assert.deepEqual(meals({}), ["1 sure, 3 unsure, 4 nomenu", ""]); assert.equal(of({ mensas: () => all }).meals[0].dish.key, "key of Fits"); assert.deepEqual(meals({ fits: () => false, mensas: () => all.slice(0, 3) }), ["", "filters"]); assert.deepEqual(meals({ mensaOut: (m) => m.id !== "eth:3:lunch" }), ["3 unsure", ""]);
  assert.deepEqual(meals({ plan: { hours: () => null } }), ["", "closed"]); assert.deepEqual(meals({ plan: { hours: () => null }, mensaOut: () => true }), ["", "closed"], "closed counts, not the filters"); const later = of({ mensas: () => all, plan: { isOut: () => false } }); assert.deepEqual([later.meals.every((m) => m.state === "later" && !m.dish), later.facts.noMenus], [true, true]);
  assert.equal(of({ mensas: () => all, plan: { hours: () => null, isOut: () => false } }, "2027-04-17").facts.noMenus, false, "a Saturday"); assert.deepEqual(meals({ mensas: () => [mensa("eth:1:lunch", { meal: "dinner" })] }), ["", "closed"]);
  // trucks: only on their day, not when they are cancelled, sold out, gone or away; not sure while an allergen is left out
  const trucks = (visits, more = {}, date) => meals({ mensas: () => [], ...more, raw: { trucks: { places: { poly: { name: "Polyterrasse", uni: "eth", building: "HG" } }, trucks: { a: { name: "Truck A" }, b: { name: "Truck B" } }, visits } } }, date)[0];
  assert.equal(trucks([truck("a"), truck("b", { date: "2027-04-14" })]), "Truck A sure"); for (const no of [{ cancelled: true }, { sold: true }, { off: "season" }]) assert.equal(trucks([truck("a", no)]), ""); assert.equal(trucks([truck("a", { unsure: "lectures" })]), "Truck A unconfirmed"); assert.equal(trucks([truck("a")], { hidesAllergens: () => true }), "Truck A unsure");
  assert.equal(trucks([truck("a")], { truckShut: () => ({ to: DATE }) }), ""); assert.equal(trucks([truck("a")], { trucksOn: () => false }), ""); assert.equal(trucks([truck("a")], { minute: () => 845 }), "", "it has left"); assert.equal(trucks([truck("a", { date: "2027-04-14" })], { minute: () => 845 }, "2027-04-14"), "Truck A sure", "tomorrow it is there again");
  // a day that is over: nothing is worked out for it; a holiday
  const past = of({ places: () => [space(1)] }, "2027-04-12"); assert.deepEqual([past.isPast, past.places, past.facts.noLevels], [true, [], false]); assert.deepEqual(of({ uniClosed: (uni) => (uni === "eth" ? { to: DATE } : null) }).facts.shut.map((x) => x.uni), ["eth"]);
  // the clocks change on 28 March 2027 and 31 October 2027: a day still has its hours
  for (const date of ["2027-03-28", "2027-10-31"]) assert.deepEqual(of({ today: () => "2027-01-01", places: () => [space(1, { hours: ["Mon - Sun: 08.00 - 20.00", "Meal time: Mon - Sun: 11.15 - 14.00"] })] }, date).places[0].spans, [[480, 675], [840, 1200]]);
}
console.log("day plan ok");
