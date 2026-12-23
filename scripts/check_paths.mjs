// Checks everything that moves on the 3D map, without a browser:  node scripts/check_paths.mjs [campus]
//   vehicles  outlines inside a building or under the ground, cars that jump or appear in the middle of the map,
//             two vehicles in the same place, anyone waiting for long (half an hour of traffic per campus)
//   people    on every way between two buildings, and in summer by the lake: visible inside a wall, in the water or (by stepping aside) on a track
//   boats     on land, also those that only come in summer
//   lamps     on a street, a junction, a track, in water or in a building; and shelters at the stops, the same
//   winter    snowmen and Christmas trees closer than CLEAR to anything that stands or drives, people walking through
//             them, too few of them, and snowmen that are taller than the smaller trees
// Exits with 1 when something is wrong. VERBOSE=1 lists where.
import { readFileSync } from "node:fs";
import { crowns, dist, drawnHeights, footprint, heights, line, onPlate, pointAt, ROAD_WIDTH, surroundings, toSegment } from "../site/js/map/geometry.js";
import { buildRoutes, funicular, KINDS } from "../site/js/map/routes.js";
import { carsOf, Funicular, Traffic } from "../site/js/map/traffic.js";
import { pose } from "../site/js/map/vehicles.js";
import { lampSpots } from "../site/js/map/lamps.js";
import { moreBoats, shorePaths } from "../site/js/map/lakeside.js";
import { shelterSpots } from "../site/js/map/shelters.js";
import { onWalkway, walkway } from "../site/js/map/people.js";
import { HEIGHT, RADIUS, winterSpots } from "../site/js/map/snowmen.js";

const CAMPUSES = ["zentrum", "hoenggerberg", "irchel", "oerlikon"], MINUTES = +process.env.MINUTES || 30, STEP = 1 / 20;
const UNDER = .35; // metres a wheel may be below the drawn ground: the grid is coarser than the street
const LONGEST_WAIT = 60; // seconds
const TOUCH = .2; // metres a side of a car may graze a wall in a tight curve
const CLEAR = 1.9; // metres of free ground around a snowman or a Christmas tree
const PERSON = 1.3; // half the width of a person
globalThis.window = {};
let wrong = 0;

// Always the same "random" numbers, so that a problem can be looked at again
const seeded = (a) => () => (a = a * 16807 % 2147483647) / 2147483647;
const place = (q) => q.map(Math.round).join(",");
function report(what, bad, total) {
  const spots = [...new Set(bad.map(place))];
  if (bad.length) wrong++;
  console.log(`  ${bad.length ? "WRONG" : "ok   "} ${what}: ${bad.length} of ${total}${bad.length ? ` at ${spots.slice(0, process.env.VERBOSE ? 60 : 4).join("  ")}` : ""}`);
}

// The four corners of a car, as [x, y, height of its bottom]
function corners(kind, at, length) {
  const w = KINDS[kind].w - 2 * TOUCH, c = Math.cos(at.yaw), s = Math.sin(at.yaw), out = [];
  for (const u of [-length / 2, 0, length / 2]) for (const v of [-w / 2, w / 2]) out.push([at.x + u * c - v * s, at.y + u * s + v * c, at.z + u * Math.tan(at.pitch)]);
  return out;
}

function checkRoutes(routes, houses, ground) {
  const inHouse = [], under = []; let n = 0;
  for (const r of routes) {
    const { l } = KINDS[r.kind], [lo, hi] = r.see;
    for (let d = lo; d <= hi; d += 2) {
      const a = Math.max(lo, d - l / 2), b = Math.min(hi, d + l / 2);
      for (const [x, y, z] of corners(r.kind, pose(r, (a + b) / 2, b - a), (b - a) * .98)) { n++; if (houses.hit(x, y)) inHouse.push([x, y]); if (ground(x, y) - z > UNDER) under.push([x, y]); }
    }
  }
  report("cars inside a building", inHouse, n);
  report("cars under the ground", under, n);
}

function checkTraffic(plan) {
  const T = new Traffic(plan, seeded(7)), jumps = [], crashes = [], stuck = []; let n = 0, before = T.vehicles.map(() => []);
  for (let t = 0; t < MINUTES * 60 / STEP; t++) {
    T.step(STEP);
    const now = T.vehicles.map((v) => v.r ? carsOf(v).map((c) => c && [...pointAt(v.r, c[0]), v.r, c]) : []);
    now.forEach((cars, i) => cars.forEach((c, k) => {
      const was = before[i][k]; n++;
      if (c && was && c[2] === was[2] && dist(c, was) > 60 * STEP) jumps.push(c); // faster than anything drives
      if (c && !was && c[3][1] > 60 * STEP + .5) jumps.push(c); // a whole car out of nowhere
    }));
    T.vehicles.forEach((v) => { if (v.r && v.stuck > LONGEST_WAIT) stuck.push(pointAt(v.r, v.d)); });
    if (t % 10 === 0) crashes.push(...overlaps(T.vehicles, now));
    before = now;
  }
  report("cars that jump or pop up", jumps, n);
  report("vehicles in each other", crashes, n);
  report(`vehicles waiting more than ${LONGEST_WAIT} s`, stuck, n);
}
// The two cars of a funicular pass each other in the middle
function checkRope(r) {
  const rope = new Funicular(r), bad = []; let n = 0;
  for (let t = 0; t < 120 / STEP; t++) { rope.step(STEP); n++; const [a, b] = rope.cars().map(([d, side]) => pose(r, d, KINDS.fun.l, side)); if (dist([a.x, a.y], [b.x, b.y]) < KINDS.fun.w) bad.push([a.x, a.y]); }
  report("funicular cars in each other", bad, n);
}
function overlaps(vehicles, now) {
  const spots = now.flatMap((cars, i) => cars.filter(Boolean).flatMap((c) => [-.35, 0, .35].map((f) => ({ i, at: pointAt(c[2], c[3][0] + c[3][1] * f), w: KINDS[c[2].kind].w })))), bad = [];
  for (let a = 0; a < spots.length; a++) for (let b = a + 1; b < spots.length; b++) if (spots[a].i !== spots[b].i && dist(spots[a].at, spots[b].at) < (spots[a].w + spots[b].w) / 2) bad.push(spots[a].at);
  return bad;
}

function checkPeople(who, routes, around, winter) {
  const walls = [], wet = [], tracks = [], bumps = []; let n = 0;
  for (const way of Object.values(routes).map((s) => walkway(line(s), around))) for (const lane of [0, .5, 1]) for (let d = 0; d < way.n; d += 3) {
    const [x, y, seen] = onWalkway(way, d, lane), middle = pointAt(way, d);
    if (seen < .02) continue;
    n++;
    if (around.houses.hit(x, y)) walls.push([x, y]);
    if (around.water.hit(x, y) && !around.water.near(...middle, 3)) wet.push([x, y]);
    if (around.rails.near(x, y) && !around.rails.near(...middle, 4)) tracks.push([x, y]);
    if (winter?.some((o) => dist([o.x, o.y], [x, y]) < RADIUS[o.kind] + PERSON)) bumps.push([x, y]);
  }
  report(`${who} inside a wall`, walls, n);
  report(`${who} in the water`, wet, n);
  report(`${who} on a track`, tracks, n);
  if (winter) report(`${who} through a snowman or a Christmas tree`, bumps, n);
}

function checkBoats(boats, water) {
  const dry = []; let n = 0;
  for (const [x, y, r] of boats) for (let a = 0; a < 6.28; a += .1) { const q = [x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .55]; n++; if (!water.hit(...q)) dry.push(q); }
  if (n) report("boats on land", dry, n);
}

// Things that stand still: nowhere anybody drives, floats or lives. A junction is a street, so it is covered too.
function checkStanding(what, spots, { houses, water, rails, roads }) {
  const clear = ([x, y]) => !houses.hit(x, y) && !water.hit(x, y) && !rails.near(x, y) && !roads.near(x, y);
  report(`${what} in the way`, spots.filter((q) => !clear(q)), spots.length);
}

// Snowmen and Christmas trees: the distance to everything is measured here, not looked up like in snowmen.js
function checkWinter(M, all, phone, lamps, shelters, { houses, water }) {
  const closed = (rings) => rings.map((ring) => [...ring, ring[0]]), trees = crowns(M);
  const edges = [...M.houses.map(footprint), ...M.water.map((a) => a.map(line))].flatMap(closed).map((p) => [p, 0]);
  const streets = M.roads.flatMap((list, k) => list.map((s) => [line(s), ROAD_WIDTH[k] / 2]));
  const points = [...trees, ...lamps.map(([x, y]) => [x, y, .3]), ...shelters.map(([x, y]) => [x, y, 3.2])];
  const room = (o) => {
    const q = [o.x, o.y]; let least = houses.hit(...q) || water.hit(...q) || !onPlate(M, q, 20) ? 0 : Infinity;
    for (const [p, half] of [...edges, ...streets]) for (let i = 1; i < p.length; i++) least = Math.min(least, toSegment(...q, p[i - 1], p[i]) - half);
    for (const [x, y, r] of points) least = Math.min(least, dist(q, [x, y]) - r);
    for (const other of all) if (other !== o) least = Math.min(least, dist(q, [other.x, other.y]) - RADIUS[other.kind]);
    return least - RADIUS[o.kind];
  };
  const men = all.filter((o) => o.kind === "snowman"), low = trees.map((t) => t[2] * 2.27).sort((a, b) => a - b)[trees.length >> 2];
  report("snowmen and Christmas trees in the way", all.filter((o) => room(o) < CLEAR).map((o) => [o.x, o.y]), all.length);
  report("snowmen taller than the smaller trees", HEIGHT > low ? men.map((o) => [o.x, o.y]) : [], men.length);
  const enough = men.length === 2 * (all.length - men.length) && all.length >= 9 && phone.length < all.length && phone.every((o, i) => o.x === all[i].x && o.y === all[i].y);
  report("snowmen and Christmas trees that found no place", enough ? [] : [[0, 0]], all.length);
}

for (const key of process.argv[2] ? [process.argv[2]] : CAMPUSES) {
  (0, eval)(readFileSync(new URL(`../site/img/model/${key}.js`, import.meta.url), "utf8"));
  const M = window.MODEL[key]; M.key = key;
  const high = heights(M), around = surroundings(M), plan = buildRoutes(M, high, around), rope = funicular(M, high, around);
  console.log(`${M.name}: ${plan.routes.length} routes, ${plan.circuits.reduce((s, c) => s + c.count, 0)} vehicles, ${Object.keys(M.routes).length} footpaths`);
  checkRoutes(rope ? [...plan.routes, rope] : plan.routes, around.houses, drawnHeights(M, high));
  checkTraffic(plan);
  if (rope) checkRope(rope);
  const lamps = lampSpots(M, around), shelters = shelterSpots(M, plan.routes, around), winter = winterSpots(M, high, around, lamps, shelters);
  checkPeople("people", M.routes, around, winter);
  const shore = shorePaths(M, around);
  if (Object.keys(shore).length) checkPeople("people by the lake", shore, around);
  checkBoats([...M.life?.boats || [], ...moreBoats(M, around)], around.water);
  checkStanding("lamps", lamps, around);
  checkStanding("shelters", shelters, around);
  checkWinter(M, winter, winterSpots(M, high, around, lamps, shelters, true), lamps, shelters, around);
}
console.log(wrong ? `${wrong} checks failed` : "all paths ok");
process.exit(wrong ? 1 : 0);
