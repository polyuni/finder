// What the site knows of one day, in the shape the rules want (plan.js, "world"). All answers come from app.js, which already has them for any
// date: hours, closures, exam hours, levels, bookings, menus, trucks and the filters somebody has set. Nothing is guessed here: what isn't known
// for a day yet (bookings, menus, how full it gets) is left out, and facts says so.
import { BUILDINGS, openingStatus, phaseOn, roomTitle } from "../../logic.js";
import { truckState, truckVisits } from "../../trucks.js";
import { weekdayOf } from "../timetable/days.js";

const HALF = 30, DAY = 1440, OPEN = 420, CLOSE = 1320; // minutes. Bookings count from 7:00 to 22:00, as on the page of the classrooms
const UNKNOWN_HOURS = [480, 1080]; // where nobody knows the hours: in the daytime, and the plan says that they aren't known
export const buildingOf = (room) => { const b = String(room).toUpperCase().trim().split(/[\s-]+/)[0]; return b in BUILDINGS ? b : ""; };
const at = (date, minute) => new Date(+date.slice(0, 4), date.slice(5, 7) - 1, +date.slice(8), 0, minute);

/* ---- When a study place is open ---- */
// A place in a mensa is only for eating at meal times: those are cut out
function withoutMeals(s, date, [from, to]) {
  if (!s.hours.some((line) => /^Meal time/.test(line))) return [[from, to]];
  const spans = [];
  for (let t = from; t < to; t += 5) {
    if (openingStatus(s.hours, s.n, at(date, t)).mealNow) continue;
    const last = spans.at(-1); if (last && last[1] === t) last[1] = Math.min(t + 5, to); else spans.push([t, Math.min(t + 5, to)]);
  }
  return spans;
}
function spansOf(s, date, app) {
  if (app.placeClosure(s, date) || (s.closed && date === app.today())) return { spans: [], hoursKnown: true };
  const hours = s.n ? [0, DAY] : app.hoursOf(s, date);
  if (hours === undefined) return { spans: [UNKNOWN_HOURS], hoursKnown: false };
  return { spans: hours ? withoutMeals(s, date, hours) : [], hoursKnown: true };
}

/* ---- How full it gets ---- */
// The usual levels are those of the period we are in now, or of one that begins soon. A day in another period has none yet: the empty
// libraries of the holidays say nothing about a day in the semester
function hasLevels(s, date, app) {
  const { fc } = app.raw(); if (date === app.today() && fc?.generated && Math.abs(new Date(fc.generated) - at(date, app.minute())) < 2 * DAY * 60e3) return true;
  if (fc?.ahead?.some((p) => p.from <= date && date <= p.to && p.spaces[s.id])) return true;
  return fc?.spaces?.[s.id]?.basis_phase?.[weekdayOf(date)] === (phaseOn(fc, date) ?? "break");
}
const NONE = Array(DAY / HALF).fill(null);
const levelsOf = (s, date, app) => (hasLevels(s, date, app) ? NONE.map((_, k) => app.usual(s, k * HALF, weekdayOf(date), date)) : NONE);
const placesOn = (date, app) => app.places().filter(app.ofUni).map((s) => ({ id: s.i, name: s.name, b: s.b, room: s.t, ...spansOf(s, date, app), levels: levelsOf(s, date, app), now: date === app.today() && !s.est ? s.pct : null, link: `#place-${s.i}` }));

/* ---- Free classrooms ---- */
// What is left between the bookings, from 7:00 to 22:00
function freeOf(busy, date) {
  const day = (time) => (time.slice(0, 10) < date ? 0 : time.slice(0, 10) > date ? DAY : +time.slice(11, 13) * 60 + +time.slice(14, 16));
  const taken = (busy || []).filter(([a, b]) => a.slice(0, 10) <= date && b.slice(0, 10) >= date).map(([a, b]) => [day(a), day(b)]).sort((a, b) => a[0] - b[0]), spans = []; let t = OPEN;
  for (const [from, to] of taken) { if (from > t) spans.push([t, Math.min(from, CLOSE)]); t = Math.max(t, to); }
  if (t < CLOSE) spans.push([t, CLOSE]);
  return spans.filter(([from, to]) => to > from);
}
// The universities whose bookings of that date are out: a day without a single one isn't an empty day, it isn't known yet
const known = (rooms, date, app) => new Set(rooms.filter((r) => r.busy?.some(([a]) => a.startsWith(date))).map(app.uniOfRoom));
function roomsOn(date, app) {
  const all = app.raw().rooms?.rooms?.filter((r) => app.hasBuilding(r.building)) ?? [], out = known(all, date, app); if (!out.size) return null;
  return all.map((r, i) => ({ r, i, uni: app.uniOfRoom(r) })).filter(({ r, uni }) => out.has(uni) && app.ofUni({ uni, b: r.building }) && !app.roomsShut(r.building, date))
    .map(({ r, i, uni }) => ({ id: i, name: roomTitle({ ...r, uni }), b: r.building, seats: +r.seats || 0, spans: freeOf(r.busy, date), link: `#room-${i}` }));
}

/* ---- Lunch: mensas and food trucks that fit the filters ---- */
// A dish that says something about the place: a whole meal rather than a buffet by weight
const example = (dishes, app) => { const d = dishes.find((x) => !x.per && (x.p?.[0] ?? 0) >= 4) ?? dishes[0]; return { name: d.name, key: app.dishKey(d) }; };
function mensaOn(m, date, app) {
  const hours = app.raw().plan.hours(m.id, date); if (!hours) return null;
  const meal = { type: "mensa", id: m.id, name: m.n, b: m.b, from: hours[0], to: hours[1], dish: null };
  if (!app.raw().plan.isOut(m.id, date)) return { ...meal, state: "later" };
  const dishes = app.raw().plan.menu(date).list.filter((d) => d.m === m.id); if (!dishes.length) return { ...meal, state: "nomenu" };
  const fitting = dishes.filter(app.fits), sure = fitting.filter((d) => !app.unsure(d)); if (!fitting.length) return "filters";
  return { ...meal, state: sure.length ? "sure" : "unsure", dish: example(sure.length ? sure : fitting, app) };
}
function truckOn(v, app) {
  const { trucks } = app.raw(), state = truckState(v, { date: app.today(), t: app.minute() }, app.truckShut(v)); if (["closed", "cancelled", "sold", "gone"].includes(state.k)) return null;
  const minutes = (time) => +time.slice(0, 2) * 60 + +time.slice(3);
  return { type: "truck", id: v.t, name: trucks.trucks[v.t].name, b: trucks.places[v.place].building || "ZB", where: trucks.places[v.place].name, from: minutes(v.from), to: minutes(v.to), dish: null, state: state.k === "unsure" ? "unconfirmed" : app.hidesAllergens() ? "unsure" : "sure", link: `#truck-${v.t}` };
}
function mealsOn(date, app) {
  const mensas = app.mensas().filter((m) => m.meal === "lunch" && app.ofUni(m)), found = mensas.map((m) => { const meal = mensaOn(m, date, app); return meal && app.mensaOut(m) ? "filters" : meal; });
  const trucks = app.trucksOn() ? truckVisits(app.raw().trucks, { uni: app.uni(), hide: app.filters() }).filter((v) => v.date === date).map((v) => truckOn(v, app)) : [];
  const meals = [...found.filter((m) => m?.id), ...trucks.filter(Boolean)];
  return { meals, noMeals: meals.length ? "" : found.includes("filters") ? "filters" : "closed" };
}

/* ---- The day ---- */
// facts: what somebody should know about the day as a whole, for the lines above the plan
export function worldOf(date, app) {
  const isPast = date < app.today(), empty = { places: [], rooms: null, meals: [], noMeals: "" }, isToday = date === app.today(), base = { date, isPast, isToday, liveSlot: isToday ? Math.floor(app.minute() / HALF) : null, buildingOf: (room) => { const b = buildingOf(room); return b && app.hasBuilding(b) ? b : ""; /* without the file of the buildings nobody knows the way */ }, walk: app.walk };
  if (isPast) return { ...base, ...empty, facts: { shut: [], differs: false, noMenus: false, noRooms: false, noLevels: false } };
  const places = placesOn(date, app), rooms = roomsOn(date, app), { plan } = app.raw(), isWeek = weekdayOf(date) < 5, mensas = app.mensas().filter((m) => m.meal === "lunch" && app.ofUni(m));
  return {
    ...base, places, rooms, ...mealsOn(date, app),
    facts: {
      shut: ["eth", "uzh"].map((uni) => ({ uni, closure: app.uniClosed(uni, date) })).filter((x) => x.closure), differs: app.mayDiffer(date),
      noMenus: mensas.some((m) => plan.hours(m.id, date)) && !mensas.some((m) => plan.isOut(m.id, date)), noRooms: isWeek && !rooms, noLevels: !places.some((p) => p.levels.some((v) => v != null)),
    },
  };
}
