// The rules of the day plan: where to go after each lesson of a day. Lessons and what is known of that day go in, steps come out. No page, no
// clock and no words in here (view.js has those), so scripts/test_dayplan.mjs can try every rule with an invented day.
//
// dayPlan(lessons, world, chosen) → { steps, noLunch: the lessons leave no time for lunch }
//   lessons: those of js/timetable/data.js, in order: { key, start, end, room, allDay, noRoom, … }, minutes after midnight. The ones somebody
//            doesn't go to (isSkipped) are left out: their time is free, and their room is nowhere on the way
//   world:   what the site knows of that day, see world.js:
//     isPast            a day that is over: only its lessons and ways
//     buildingOf(room)  "HG E 3" → "HG", "" for a room the site can't find
//     walk(a, b)        minutes on foot between two buildings
//     places            study places [{ id, name, b, spans: [[from, to]], hoursKnown, levels: the usual ones, a number or null for each half hour, now: the count of this moment, … }]
//     liveSlot          the half hour that is now, null on another day
//     rooms             free classrooms [{ id, name, b, seats, spans }], null while that day has no bookings yet
//     meals             mensas and food trucks at lunch [{ id, name, b, from, to, state, … }], state as in MEAL_ORDER
//     noMeals           why there are none: "closed", "filters" or ""
//   chosen:  { id of a step: id of the suggestion that was picked instead of the first one }
//
// A step has a kind, an id, start and end:
//   lesson  lessons: those at the same time, isClash: more than one
//   study   picks: [the best one, others], until the way on begins; isLast: after the last lesson
//   lunch   picks, or none of them and why: "closed", "filters" or "far"
//   stay    too short to go somewhere
//   way     from, to, minutes, isRide: not on foot, missing: the minutes that are missing
//   blind   nobody knows where the lessons before and after are
// guess: the room before isn't known, so it was planned from another one: { from: "last" or "next", b }
import { campusOf, STAY, stayLevel } from "../../logic.js";

/* ---- From campus to campus, not on foot: minutes from door to door ----
   Zentrum and Hönggerberg: ETH's page says about 15 minutes for its shuttle (ethz.ch/en/campus/access/hoenggerberg.html, December 2026), and 10 are for
   the way to the stop and waiting. The others are estimates of the same kind: tram or bus, the way to the stop and waiting. MARGIN comes on top */
const RIDES = {
  "Hönggerberg Zentrum": 25, "Irchel Zentrum": 20, "Hönggerberg Irchel": 25, "Oerlikon Zentrum": 30, "Hönggerberg Oerlikon": 25, "Irchel Oerlikon": 20,
};
export const MARGIN = 5;
export function wayBetween(walk, a, b) {
  const ride = RIDES[[campusOf(a), campusOf(b)].sort().join(" ")], onFoot = walk(a, b);
  return ride && ride + MARGIN < onFoot ? { minutes: ride + MARGIN, isRide: true } : { minutes: onFoot, isRide: false };
}

const FULL = 80; // percent: "full" starts here, as everywhere on the site
const UNKNOWN_LEVEL = 60, ROOM_LEVEL = 70; // where nobody counts: as if it were this full
const PER_MINUTE = 3; // a minute of walking weighs as much as so many percent, as in "Best place right now"
const UNKNOWN_WAY = 5; // minutes to a next room that isn't known
const LATE = 2; // minutes late on foot: nothing to warn of
const OTHERS = 2; // suggestions next to the best one
const AFTER = 120; // minutes: how long somebody stays after the last lesson
const NOON = 720, LUNCH = [660, 870]; // when somebody likes to eat, and between when and when they can start
const EAT = 45, EAT_LEAST = 30, SERVED = 15, SOON = 30; // minutes: for lunch, at least, before a mensa stops serving, and before lunchtime
// What is surely right for somebody comes first. sure: a dish that fits, unsure: allergens not known, later: the menu isn't out yet,
// nomenu: open without a menu, unconfirmed: a food truck that may not come
const MEAL_ORDER = { sure: 0, later: 10, unsure: 25, unconfirmed: 30, nomenu: 40 };

/* ---- Lessons at the same time are one block ---- */
function blocksOf(lessons) {
  const blocks = [];
  for (const lesson of lessons) {
    const last = blocks.at(-1);
    if (last && lesson.start < last.end) { last.lessons.push(lesson); last.end = Math.max(last.end, lesson.end); } else blocks.push({ start: lesson.start, end: lesson.end, lessons: [lesson] });
  }
  return blocks;
}
// Where somebody has to be at its start, and where they are at its end
function spotsOf(block, world) {
  const at = (list) => list.map((l) => l.room && world.buildingOf(l.room)).find(Boolean) || "";
  return { first: at(block.lessons), last: at([...block.lessons].sort((a, b) => b.end - a.end)) };
}
// From where to where a gap goes. A room that isn't known: the last place that is, else the next one
function endsOf(spots, i) {
  const to = spots[i + 1]?.first ?? "", own = spots[i].last; if (own) return { from: own, to, guess: null };
  const before = spots.slice(0, i).reverse().map((s) => s.last || s.first).find(Boolean); if (before) return { from: before, to, guess: { from: "last", b: before } };
  const after = spots.slice(i + 1).map((s) => s.first || s.last).find(Boolean);
  return after ? { from: after, to, guess: { from: "next", b: after } } : { from: "", to, guess: null };
}

/* ---- Suggestions ---- */
// The ways to a place and on from it, and when somebody is there. end: null, nobody has to be anywhere afterwards
function visit(gap, b, world) {
  const there = wayBetween(world.walk, gap.from, b), on = gap.end == null ? null : gap.to ? wayBetween(world.walk, b, gap.to) : { minutes: UNKNOWN_WAY, isRide: false };
  return { there, on, arrive: gap.start + there.minutes, leave: gap.end == null ? gap.start + there.minutes + AFTER : gap.end - on.minutes };
}
const effort = ({ there, on }) => PER_MINUTE * (there.minutes + (on?.minutes ?? 0));
// How long it is open while somebody could be there: until when, null if that isn't long enough
function openUntil(spans, arrive, leave) {
  const span = spans.find(([from, to]) => from <= arrive && arrive < to), until = span ? Math.min(leave, span[1]) : 0;
  return until - arrive >= STAY ? until : null;
}
// The count of this moment is only for somebody who gets there now. Later on in a stay it doesn't matter any more: nobody should be sent away
function levelIn({ levels, now }, arrive, until, { liveSlot }) {
  const slot = Math.floor(arrive / 30), during = levels.slice(slot, Math.ceil(until / 30)); if (slot === liveSlot && now != null) during[0] = now;
  return stayLevel(during, during.map(() => true));
}
// A place or a classroom as a suggestion with its score (the lowest is the best), or null
function studyPick(place, isRoom, gap, world) {
  const at = visit(gap, place.b, world), until = openUntil(place.spans, at.arrive, at.leave); if (until == null) return null;
  const level = isRoom ? null : levelIn(place, at.arrive, until, world), isFull = level != null && level >= FULL;
  const score = (isRoom ? ROOM_LEVEL : Math.round((level ?? UNKNOWN_LEVEL) / 10) * 10) + effort(at) + (at.leave - until) + (isFull ? 1000 : 0) + (isRoom || place.hoursKnown ? 0 : 500);
  return { ...at, place, type: isRoom ? "room" : "place", id: `${isRoom ? "room" : "place"}:${place.id}`, until, closesAt: until < at.leave ? until : null, level, score };
}
const byScore = (a, b) => a.score - b.score;
// The best one first, or the one that was chosen. All on the same campus: the ways before and after are shown only once
function inOrder(picks, chosen) {
  const all = picks.filter(Boolean).sort(byScore), best = all.find((p) => p.id === chosen) ?? all[0]; if (!best) return [];
  const others = all.filter((p) => p !== best && campusOf(p.place.b) === campusOf(best.place.b)), room = best.type === "room" ? null : others.find((p) => p.type === "room");
  const near = others.filter((p) => p !== room && p.type !== "room").slice(0, room ? OTHERS - 1 : OTHERS);
  return [best, ...near, ...(room ? [room] : [])];
}
const studyPicks = (gap, world, chosen) => inOrder([...world.places.map((p) => studyPick(p, false, gap, world)), ...(world.rooms ?? []).map((r) => studyPick(r, true, gap, world))], chosen);

// Lunch at a mensa or a truck: as close to noon as the gap and its hours allow. wanted: when to eat
function mealPick(meal, gap, world, wanted) {
  const at = visit(gap, meal.b, world), first = Math.max(at.arrive, meal.from, LUNCH[0]), latest = Math.min(meal.to - SERVED, LUNCH[1]);
  const timeFor = (minutes) => Math.min(latest, gap.end == null ? latest : at.leave - minutes);
  if (first > timeFor(EAT_LEAST)) return null;
  const start = Math.min(Math.max(first, timeFor(EAT)), Math.max(first, wanted)), end = Math.min(start + EAT, gap.end == null ? start + EAT : at.leave);
  return { ...at, place: meal, type: meal.type, id: `${meal.type}:${meal.id}`, start, end, score: effort(at) + MEAL_ORDER[meal.state] + Math.abs(start - wanted) / PER_MINUTE };
}
const mealPicks = (gap, world, wanted, chosen) => inOrder(world.meals.map((m) => mealPick(m, gap, world, wanted)), chosen);
// Is the gap long enough for lunch, wherever that would be? After the last lesson only if that one ends at lunchtime or shortly before
const canEat = (gap) => (gap.end != null || gap.start >= LUNCH[0] - SOON) && Math.min(gap.end ?? 1440, LUNCH[1] + EAT_LEAST) - Math.max(gap.start, LUNCH[0]) >= EAT_LEAST + 2 * UNKNOWN_WAY;

/* ---- What to do in a gap ---- */
const studyStep = (gap, picks, name, isLast = false) => ({ kind: "study", id: name, start: gap.start, end: picks[0].until, picks, isLast });
// Between two campuses the way has a line of its own; on foot it is said at the suggestion
const rideStep = (from, to, way, start) => ({ kind: "way", id: `way-${start}`, from, to, start, end: start + way.minutes, minutes: way.minutes, isRide: way.isRide, missing: 0 });
function withRides(gap, step) {
  const [{ there, on, place, leave }] = step.picks, out = [there.isRide ? { ...step, start: gap.start + there.minutes } : step];
  if (there.isRide) out.unshift(rideStep(gap.from, place.b, there, gap.start));
  if (on?.isRide && gap.to) out.push(rideStep(place.b, gap.to, on, leave));
  return out;
}
function study(gap, world, chosen, name, isLast) {
  const picks = studyPicks(gap, world, chosen[name]);
  return picks.length ? withRides(gap, studyStep(gap, picks, name, isLast)) : null;
}
// Study, lunch, study: what is before and after lunch only if it is long enough
function lunchSteps(gap, world, chosen) {
  const name = `lunch-${gap.start}`; let picks = mealPicks(gap, world, NOON, chosen[name]);
  if (!picks.length) {
    const none = { kind: "lunch", id: name, start: Math.max(gap.start, LUNCH[0]), end: null, picks, why: world.noMeals || "far" };
    return [...(study(gap, world, chosen, `study-${gap.start}`, gap.end == null) ?? []), none].sort((a, b) => a.start - b.start);
  }
  const before = { from: gap.from, to: picks[0].place.b, start: gap.start, end: picks[0].start }, first = study(before, world, chosen, `study-${gap.start}`);
  if (!first) picks = mealPicks(gap, world, 0, picks[0].id); // too short to study before it: so eat at once
  const [lunch] = picks, after = { from: lunch.place.b, to: gap.to, start: lunch.end, end: gap.end };
  const step = { kind: "lunch", id: name, start: lunch.start, end: lunch.end, picks, why: "" }, rest = study(after, world, chosen, `study-${gap.start}-after`, gap.end == null);
  const [ways, on] = [!first && lunch.there.isRide ? [rideStep(gap.from, lunch.place.b, lunch.there, gap.start)] : [], !rest && lunch.on?.isRide && gap.to ? [rideStep(lunch.place.b, gap.to, lunch.on, lunch.leave)] : []];
  return [...(first ?? []), ...ways, step, ...(rest ?? on)];
}
// Nothing fits: only the way to the next room, or not even that
function shortSteps(gap) {
  const { from, to, start, end } = gap; if (end == null || end <= start) return [];
  return !to || from === to ? [{ kind: "stay", id: `stay-${start}`, start, end }] : [{ ...rideStep(from, to, gap.way, start), end }];
}
function gapSteps(gap, world, chosen, isLunch) {
  const missing = gap.to && gap.from !== gap.to && gap.end != null ? gap.way.minutes - (gap.end - gap.start) : 0;
  if (missing > 0) return [{ ...rideStep(gap.from, gap.to, gap.way, gap.start), end: gap.end, missing: gap.way.isRide || missing > LATE ? missing : 0 }];
  if (world.isPast) return gap.to && gap.from !== gap.to ? shortSteps(gap) : [];
  if (isLunch) return lunchSteps(gap, world, chosen);
  return study(gap, world, chosen, `study-${gap.start}`, gap.end == null) ?? shortSteps(gap);
}

/* ---- The whole day ---- */
// The gap in which lunch is closest to noon: -1 if there is none
function lunchGap(gaps, world) {
  const far = gaps.map((gap) => {
    if (!gap.from || !canEat(gap)) return Infinity;
    const [best] = mealPicks(gap, world, NOON);
    return best ? Math.abs(best.start - NOON) : 500 + Math.abs(Math.max(gap.start, LUNCH[0]) - NOON);
  });
  const least = Math.min(...far); return least === Infinity ? -1 : far.indexOf(least);
}
export function dayPlan(lessons, world, chosen = {}) {
  const blocks = blocksOf(lessons.filter((l) => !l.allDay && !l.isSkipped)), spots = blocks.map((b) => spotsOf(b, world));
  const gaps = blocks.map((block, i) => {
    const gap = { ...endsOf(spots, i), start: block.end, end: blocks[i + 1]?.start ?? null };
    return { ...gap, way: gap.from && gap.to ? wayBetween(world.walk, gap.from, gap.to) : null };
  });
  const lunch = world.isPast || !gaps.length ? -1 : lunchGap(gaps, world), steps = [];
  blocks.forEach((block, i) => {
    steps.push({ kind: "lesson", id: `lesson-${block.start}`, ...block, isClash: block.lessons.length > 1 });
    const gap = gaps[i], isOpen = gap.end == null;
    if (!gap.from) { if (!isOpen && !world.isPast && gap.end - gap.start >= STAY) steps.push({ kind: "blind", id: `blind-${gap.start}`, start: gap.start, end: gap.end }); return; }
    const found = gapSteps(gap, world, chosen, i === lunch);
    if (gap.guess && found.length) found[0] = { ...found[0], guess: gap.guess };
    steps.push(...found);
  });
  const noLunch = !world.isPast && lunch < 0 && blocks.length > 1 && blocks[0].start < NOON && blocks.at(-1).end > LUNCH[1] && gaps.every((g) => g.from);
  return { steps, noLunch };
}
