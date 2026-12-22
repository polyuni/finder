// Trams, trains, buses and funiculars as numbers: where each one is, how fast, and who waits for whom.
// No drawing here (vehicles.js does that), so scripts/check_paths.mjs can run hours of traffic and look for overlaps.
//
// Three rules keep them apart:
//   1. Following: a vehicle brakes gently behind the one in front of it, also one of another line on the same track.
//   2. Junctions: wherever two routes meet or cross there is a zone. A vehicle enters it only when the zone, and room
//      for its whole length behind it, is free, and keeps it until it is through. So nobody ever stops on a crossing.
//   3. A line starts and ends out of sight: at the edge of the map, or inside the station hall.
import { heading, toSegment } from "./geometry.js";
import { clearance, KINDS, lengthOf, Nearby, STEP, WIDEST } from "./routes.js";

const SPEEDUP = 9, BRAKE = 13; // m/s²
const ROOM = 5; // metres kept to the one in front
const MARGIN = 10; // metres before a junction where a waiting vehicle stops
const LOOK = 1.15; // how far ahead a vehicle looks, as a share of its braking distance

export class Traffic {
  constructor({ routes, circuits }, random = Math.random) {
    this.random = random;
    this.routes = routes.map((r) => ({ ...r, len: lengthOf(r.kind), hits: [], zones: [], on: [] }));
    this.mates = circuits.filter((c) => c.count === 1).map((c) => c.routes); // one vehicle alone never meets itself
    this.findMeetings();
    this.vehicles = circuits.flatMap((c) => this.fill(c));
  }

  // hits[i]: which points of which other routes are too close to point i of this one, as [route, from, to]
  findMeetings() {
    const alone = (a, b) => this.mates.some((m) => m.includes(a) && m.includes(b)), nearby = new Nearby(this.routes);
    this.routes.forEach((r, a) => {
      r.hits = r.p.map((q, i) => {
        if (!visible(r, i)) return [];
        const L = [];
        for (const [b, j] of nearby.around(q)) {
          if (a === b || alone(a, b)) continue;
          const o = this.routes[b], near = clearance(r.kind, o.kind), p = o.p[j];
          if (Math.abs(p[0] - q[0]) < near + STEP && Math.abs(p[1] - q[1]) < near + STEP && visible(o, j) && toSegment(...q, p, o.p[Math.min(j + 1, o.p.length - 1)]) < near) L.push([b, j]);
        }
        L.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        const found = [];
        for (const [b, j] of L) { const last = found.at(-1); if (last?.[0] === b && j - last[2] < 4) last[2] = j; else found.push([b, j, j]); }
        return found;
      });
    });
    this.routes.forEach((r, a) => { r.zones = this.zonesOf(r, a); });
  }

  // Where a route meets another one: the whole crossing, or only the point where two become one track
  zonesOf(r, a) {
    const zones = [];
    for (let b = 0; b < this.routes.length; b++) {
      const at = r.hits.map((h, i) => h.some((x) => x[0] === b) ? i : -1).filter((i) => i >= 0);
      for (let k = 0; k < at.length;) {
        let e = k; while (e + 1 < at.length && at[e + 1] - at[e] < 4) e++;
        const together = this.sameWay(r, b, at[k], at[e]) && at[e] - at[k] > 10;
        zones.push([at[k], together ? at[k] + 4 : at[e]]); k = e + 1;
      }
    }
    zones.sort((x, y) => x[0] - y[0]);
    const joined = [], room = Math.ceil((r.len + 12) / STEP);
    for (const z of zones) { const last = joined.at(-1); if (last && z[0] - last[1] < room) last[1] = Math.max(last[1], z[1]); else joined.push([...z]); }
    return joined.map(([x, y]) => [r.s[x], r.s[y]]);
  }
  sameWay(r, b, from, to) {
    let same = 0, n = 0;
    for (let i = from; i <= to; i++) for (const [o, j0, j1] of r.hits[i]) if (o === b) { const h = heading(r.p, i), g = heading(this.routes[b].p, (j0 + j1) >> 1); n++; if (h[0] * g[0] + h[1] * g[1] > .7) same++; }
    return same > n * .8;
  }

  // The vehicles of one circuit, sent off one after the other
  fill({ routes, count }) {
    return Array.from({ length: count }, (_, i) => ({ circuit: routes, leg: i % routes.length, r: null, d: 0, v: 0, wait: (i + this.random()) * 12, hold: 0, done: -1, stuck: 0 }));
  }

  step(dt) { for (const v of this.vehicles) if (v.r) this.drive(v, dt); else this.start(v, dt); }

  // Off the map: comes in on its next route once there is room
  start(v, dt) {
    v.wait -= dt;
    if (v.wait > 0) return;
    const id = v.circuit[v.leg], r = this.routes[id], hidden = r.see[0] > 0, d = hidden ? Math.min(r.len, r.see[0] - 2) : 0;
    const first = r.zones.find((z) => z[0] < d + 60), need = first ? first[1] + r.len + ROOM : d + r.len;
    if (!this.isFree(id, hidden ? r.see[0] : 0, need, v)) return;
    Object.assign(v, { id, r, d, v: hidden ? 0 : r.max[0] * .6, hold: first ? need : 0, done: -1, stuck: 0 });
    r.on.push(v);
  }
  leave(v) {
    v.r.on = v.r.on.filter((o) => o !== v);
    Object.assign(v, { r: null, leg: (v.leg + 1) % v.circuit.length, wait: 4 + this.random() * 8 });
  }

  // Is [from, to] of a route free of everybody else, and of what they have reserved?
  isFree(id, from, to, me) {
    const r = this.routes[id];
    for (const o of r.on) if (o !== me && back(o) < to && front(o) > from) return false;
    for (let i = Math.max(0, Math.floor(from / r.n * (r.p.length - 1))); i < r.p.length && r.s[i] <= to; i++)
      for (const [b, j0, j1] of r.hits[i]) { const w = this.routes[b]; for (const o of w.on) if (o !== me && back(o) - STEP < w.s[j1] && front(o) + STEP > w.s[j0]) return false; }
    return true;
  }

  // The distance to the next vehicle on the way
  gapAhead(v, look) {
    let gap = Infinity;
    const r = v.r;
    for (const o of r.on) if (o !== v && o.d > v.d) gap = Math.min(gap, back(o) - v.d);
    for (let i = Math.ceil(v.d / r.n * (r.p.length - 1)); i < r.p.length && r.s[i] < v.d + look && r.s[i] - v.d < gap; i++)
      for (const [b, j0, j1] of r.hits[i]) { const w = this.routes[b]; for (const o of w.on) if (o !== v && back(o) - STEP < w.s[j1] && o.d > w.s[j0]) gap = Math.min(gap, r.s[i] - v.d); }
    return gap - ROOM;
  }

  drive(v, dt) {
    const r = v.r;
    if (v.wait > 0) { v.wait -= dt; return; }
    const look = v.v * v.v / (2 * BRAKE) * LOOK + 25;
    let way = this.gapAhead(v, look);
    const stop = r.stops.findIndex((s, i) => i > v.done && s >= v.d - .5);
    if (stop >= 0) way = Math.min(way, r.stops[stop] - v.d);
    for (const [from, to] of r.zones) {
      if (from > v.d + look) break;
      if (from - MARGIN < v.d - .5 || v.hold >= to + r.len) continue;
      if (this.isFree(v.id, from, to + r.len + ROOM, v)) v.hold = to + r.len + ROOM; else { way = Math.min(way, from - v.d - MARGIN); break; }
    }
    way = Math.max(0, way);
    const max = r.max[Math.min(r.max.length - 1, Math.round(v.d / STEP))], ahead = r.max[Math.min(r.max.length - 1, Math.round((v.d + v.v) / STEP))];
    v.v = Math.min(v.v + SPEEDUP * dt, Math.sqrt(2 * BRAKE * way), Math.max(max, v.v - BRAKE * dt), Math.max(ahead, v.v - BRAKE * dt));
    v.d += Math.min(v.v * dt, way);
    v.stuck = v.v < .5 ? v.stuck + dt : 0;
    if (stop >= 0 && r.stops[stop] - v.d < .05) { v.wait = 2 + this.random() * 1.5; v.v = 0; v.done = stop; }
    // through: at the edge once its last car is over it, in the hall once it is all inside
    if (v.d >= (r.see[1] < r.n ? Math.min(r.n, r.see[1] + r.len + 2) : r.n + r.len)) this.leave(v);
  }
}

const visible = (r, i) => r.s[i] >= r.see[0] - 2 && r.s[i] <= r.see[1] + 2;
const back = (v) => v.d - v.r.len;
const front = (v) => Math.max(v.d + 1, v.hold);

// The cars of a vehicle as seen: [middle, length] along the route, cut off where the route goes out of sight
export function carsOf(v) {
  const { l, gap, cars } = KINDS[v.r.kind], [lo, hi] = v.r.see, out = [];
  for (let i = 0; i < cars; i++) { const f = v.d - i * (l + gap), a = Math.max(lo, f - l), b = Math.min(hi, f); out.push(b - a > .4 ? [(a + b) / 2, b - a] : null); }
  return out;
}

// A funicular: two cars on one rope, so one goes up while the other comes down. They pass each other in the middle.
export class Funicular {
  constructor(r) { this.r = r; this.t = 0; this.wait = 2; this.up = true; }
  step(dt) {
    if (this.wait > 0) { this.wait -= dt; return; }
    this.t = Math.min(1, this.t + dt * KINDS.fun.v / this.r.n);
    if (this.t === 1) { this.t = 0; this.wait = 4; this.up = !this.up; }
  }
  // both cars as [middle along the track, metres to the side]
  cars() {
    const { r } = this, { l, w } = KINDS.fun, lo = r.see[0] + l / 2 + 1, hi = r.see[1] - l / 2 - 1, k = this.t * this.t * (3 - 2 * this.t), d = lo + (hi - lo) * (this.up ? k : 1 - k);
    const apart = Math.abs(2 * d - lo - hi), side = (w * WIDEST / 2 + .2) * Math.min(1, Math.max(0, 1.6 - apart / 70)); // the passing loop
    return [[d, side], [lo + hi - d, -side]];
  }
}
