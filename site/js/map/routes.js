// From the lines of lines.js to the exact way each vehicle takes: smooth curves, apart from the vehicles coming the
// other way, at the right height, and where it can be seen (from the edge of the map, or from the wall of a building).
import { atOnce } from "./pieces.js";
import { average, clamp, dist, ease, heading, line, path, pointAt, RAIL, resample, toSegment } from "./geometry.js";
import { LINES } from "./lines.js";
import { Network, onlyOnPlate } from "./network.js";

export const STEP = 4; // metres between two points of a route
// l, w, h  size of one car in metres; cars, gap  how many, and how far apart; v  speed (faster than real, to be seen)
export const KINDS = {
  tram: { l: 12, w: 3.6, h: 4.6, cars: 4, gap: .8, v: 32, color: "#1f5fb8" },
  bus: { l: 10, w: 3.6, h: 4.6, cars: 2, gap: .6, v: 28, color: "#1f5fb8" },
  train: { l: 24, w: 3.8, h: 5, cars: 6, gap: 1, v: 52, color: "#d5353b" },
  fun: { l: 11, w: 4, h: 5, cars: 1, gap: 0, v: 14, color: "#d5232c" },
};
export const WIDEST = 1.35; // seen from far away the cars are drawn this much wider and higher
export const lengthOf = (kind) => { const k = KINDS[kind]; return k.cars * (k.l + k.gap) - k.gap; };
export const clearance = (a, b) => (KINDS[a].w + KINDS[b].w) / 2 * WIDEST + .3; // closer than this, two of them touch

const lowest = (a, r) => a.map((_, i) => Math.min(...a.slice(Math.max(0, i - r), i + r + 1)));
const highest = (a, r) => a.map((_, i) => Math.max(...a.slice(Math.max(0, i - r), i + r + 1)));

// Round corners: every point moves to the middle of its neighbours, the ends stay
function smooth(p, times = 10) {
  for (let k = 0; k < times; k++) p = p.map((q, i) => i && i < p.length - 1 ? [(p[i - 1][0] + 2 * q[0] + p[i + 1][0]) / 4, (p[i - 1][1] + 2 * q[1] + p[i + 1][1]) / 4] : q);
  return resample(p, STEP);
}

// Which points of which routes are around a place? around(q) gives [route, point] pairs up to 9 m away, and some more
export class Nearby {
  constructor(routes, size = 9) {
    this.size = size; this.cells = new Map();
    routes.forEach((r, a) => r.p.forEach(([x, y], i) => { const k = this.key(x, y); if (this.cells.has(k)) this.cells.get(k).push([a, i]); else this.cells.set(k, [[a, i]]); }));
  }
  key(x, y, i = 0, j = 0) { return (Math.floor(x / this.size) + i) * 8192 + Math.floor(y / this.size) + j; }
  * around([x, y]) {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = this.cells.get(this.key(x, y, i, j)); if (c) yield* c; }
  }
}

// How far a route has to move to its right (minus: left) so that it doesn't touch the ones coming the other way.
// Tracks are 3 to 4 m apart, the vehicles are drawn a bit wider than real; on a street both ways share one line.
function sideways(routes, a, nearby, together, houses) {
  const route = routes[a];
  const want = route.p.map((q, i) => {
    const h = heading(route.p, i);
    let best = 0;
    for (const [b, j] of nearby.around(q)) {
      if (a === b || together(a, b)) continue;
      const o = routes[b], need = clearance(route.kind, o.kind) + .2, dx = o.p[j][0] - q[0], dy = o.p[j][1] - q[1];
      if (Math.abs(dx) > need + STEP || Math.abs(dy) > need + STEP) continue;
      const g = heading(o.p, j);
      if (h[0] * g[0] + h[1] * g[1] > -.8) continue;
      const d = toSegment(...q, o.p[Math.max(0, j - 1)], o.p[Math.min(o.p.length - 1, j + 1)]);
      if (d >= need) continue;
      const side = h[0] * dy - h[1] * dx, move = (need - d) / 2 * (side < -.5 ? -1 : 1); // side > 0: the other one is on the left
      if (Math.abs(move) > Math.abs(best)) best = move;
    }
    return best;
  });
  const sign = Math.sign(want.reduce((x, y) => x + y, 0)) || 1; // one side for the whole route
  const by = average(highest(want.map((v) => Math.max(0, v * sign)), 3), 3).map((v) => v * sign);
  return betweenWalls(route, by, houses);
}

// Keeps the sideways steps `by` inside what the houses on both sides leave, and moves away from a wall that is too close
function betweenWalls(route, by, houses) {
  const half = KINDS[route.kind].w / 2 + .7, most = 3.5;
  const room = (way) => route.p.map((q, i) => {
    if (houses.hit(...q)) return most;
    const h = heading(route.p, i), hit = (e) => houses.hit(q[0] + h[1] * e * way, q[1] - h[0] * e * way);
    let free = most + half;
    for (let e = 0; e <= most + half; e += .3) if (hit(e)) { free = e - .3; break; }
    return Math.max(-most / 2, free - half);
  });
  const right = average(lowest(room(1), 4), 3), left = average(lowest(room(-1), 4), 3);
  return by.map((v, i) => right[i] < -left[i] ? (right[i] - left[i]) / 2 : clamp(v, -left[i], right[i]));
}
const shift = (p, by) => p.map((q, i) => { const h = heading(p, i); return [q[0] + h[1] * by[i], q[1] - h[0] * by[i]]; });

// The height a vehicle runs at: the ground, evened out over a car's length, but never below it on either side
function profile(p, kind, high) {
  const w = KINDS[kind].w * WIDEST / 2, ground = p.map((q, i) => { const h = heading(p, i); return Math.max(high(...q), high(q[0] + h[1] * w, q[1] - h[0] * w), high(q[0] - h[1] * w, q[1] + h[0] * w)); });
  const even = average(ground, 4), below = highest(ground.map((z, i) => Math.max(0, z - even[i])), 4);
  const lift = average(below, 3);
  return even.map((z, i) => z + lift[i] + .3);
}
export const heightAt = (r, d) => { const f = clamp(d, 0, r.n) / r.n * (r.z.length - 1), i = Math.min(f | 0, r.z.length - 2); return ease(r.z[i], r.z[i + 1], f - i); };

// Where along the route it can be seen: not inside a building at either end
function seen(r, houses) {
  const hidden = r.p.map((q) => !!houses.hit(...q));
  let a = 0, b = hidden.length - 1;
  while (a < b && hidden[a]) a++;
  while (b > a && hidden[b]) b--;
  const exact = (i, j) => { let u = i * r.n / (r.p.length - 1), v = j * r.n / (r.p.length - 1); for (let k = 0; k < 8; k++) { const m = (u + v) / 2; if (houses.hit(...pointAt(r, m))) u = m; else v = m; } return v; };
  return [a ? exact(a - 1, a) : 0, b < hidden.length - 1 ? exact(b + 1, b) : r.n];
}

// How fast it may go at each point: slowly in tight curves, and in front of a hall it drives into
function speeds(r) {
  const v = KINDS[r.kind].v;
  const max = r.p.map((_, i) => {
    const a = heading(r.p, Math.max(1, i - 2)), b = heading(r.p, Math.min(r.p.length - 2, i + 2)), turn = Math.acos(clamp(a[0] * b[0] + a[1] * b[1], -1, 1));
    const d = i * r.n / (r.p.length - 1), hall = r.kind === "train" && (r.see[0] > 0 && d < r.see[0] + 60 || r.see[1] < r.n && d > r.see[1] - 60);
    return Math.min(v, hall ? 20 : v, Math.sqrt(14 * 4 * STEP / Math.max(turn, .01)));
  });
  return max.map((_, i) => Math.max(7, Math.min(...max.slice(Math.max(0, i - 1), i + 2))));
}

// The stops a route passes, as distances from its start
function stopsOn(r, stops) {
  const at = [];
  for (const q of stops || []) {
    let best = 22, d = null;
    r.p.forEach((p, i) => { if (Math.abs(p[0] - q[0]) < best && Math.abs(p[1] - q[1]) < best && dist(p, q) < best) { best = dist(p, q); d = r.s[i]; } });
    if (d != null && d > r.see[0] + 60 && d < r.see[1] - 30 && !at.some((x) => Math.abs(x - d) < 130)) at.push(d);
  }
  return at.sort((a, b) => a - b);
}

// All routes of a campus: { routes, circuits }. A circuit is the routes one group of vehicles takes in turn.
export const buildRoutes = (M, high, around) => atOnce(planRoutes(M, high, around));
export function* planRoutes(M, high, { houses }) {
  const raw = [], circuits = [];
  const add = (kind, points) => raw.push({ kind, p: smooth(resample(points, STEP)) }) - 1;
  for (const [kind, { every, lines, oneway }] of Object.entries(LINES[M.key] || {})) {
    const rail = kind !== "bus", net = new Network((rail ? M.roads[RAIL] : M.roads.slice(0, 5).flat()).map(line), { oneway: rail });
    for (const l of lines) {
      yield;
      const ids = (oneway ? [l] : [l, [...l].reverse()]).map((q) => net.route(q)).filter(Boolean).map((p) => add(kind, onlyOnPlate(M, p)));
      const length = ids.reduce((s, i) => s + path(raw[i].p).n, 0);
      if (ids.length) circuits.push({ routes: ids, count: Math.max(1, Math.round(length / every)) });
    }
  }
  // Hauptbahnhof: each track is used both ways, a train leaves the hall the way it came
  if (M.key === "zentrum") for (const t of M.life?.train || []) { const p = line(t); circuits.push({ routes: [add("train", onlyOnPlate(M, [...p].reverse())), add("train", onlyOnPlate(M, p))], count: 1 }); }
  const alone = (a, b) => circuits.some((c) => c.count === 1 && c.routes.includes(a) && c.routes.includes(b) && raw[a].kind === "train");
  const nearby = new Nearby(raw), moved = [], routes = [];
  for (const [a, r] of raw.entries()) { yield; moved.push(shift(r.p, sideways(raw, a, nearby, alone, houses))); }
  for (const [i, r] of raw.entries()) { yield; routes.push(finish({ kind: r.kind, ...path(resample(moved[i], STEP)) }, high, houses, M.life?.stops)); }
  return { routes, circuits };
}

function finish(r, high, houses, stops) {
  r.z = profile(r.p, r.kind, high);
  r.see = seen(r, houses);
  r.max = speeds(r);
  r.stops = r.kind === "train" ? [] : stopsOn(r, stops);
  return r;
}

// A funicular is one track with a car at each end; where they meet, each keeps to its right
export function funicular(M, high, { houses }) {
  if (!M.life?.fun?.length) return null;
  const ends = [line(M.life.fun[0])[0], line(M.life.fun.at(-1)).at(-1)], way = new Network(M.roads[RAIL].map(line)).route(ends, 6) || line(M.life.fun[0]);
  return finish({ kind: "fun", ...path(smooth(resample(way, STEP))) }, high, houses);
}
