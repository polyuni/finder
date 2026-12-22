// People on the real footpaths between the buildings. They walk outside only: a way that goes through a building is
// left out there, they fade out at its door and come back at the next one.
import { clamp, ease, heading, line, path, resample } from "./geometry.js";
import { block, many, put } from "./mesh.js";

const STEP = 3; // metres between two points of a way
const BODY = 1.3; // half the width of a person as drawn (they are bigger than real, to be seen)
const REACH = 4; // tries to the left and right, BODY metres apart
const FADE = 5; // metres before a door in which they fade
const TONES = ["#2f6fd0", "#1b1d22", "#7a52c7", "#e0568f", "#2aa3b8", "#5a606b", "#f3f4f6"];
const average = (a, r) => a.map((_, i) => { const L = a.slice(Math.max(0, i - r), i + r + 1); return L.reduce((x, y) => x + y, 0) / L.length; });

// A way with, at each point, how far to the side there is room: no house, no water, no track
export function walkway(points, { houses, water, rails }) {
  const w = path(resample(points, STEP)), last = w.p.length - 1, inHouse = w.p.map((q) => !!houses.hit(...q));
  const side = w.p.map((_, i) => { const h = heading(w.p, i, 2); return [h[1], -h[0]]; });
  const room = w.p.map(([x, y], i) => {
    if (inHouse[i]) return [0, 0];
    const at = (k) => [x + side[i][0] * k * BODY, y + side[i][1] * k * BODY], bridge = !!water.hit(x, y), crossing = rails.near(x, y, BODY);
    const wall = [], free = [];
    for (let k = -REACH - 1; k <= REACH + 1; k++) wall.push(!!houses.hit(...at(k)));
    for (let k = -REACH; k <= REACH; k++) { const j = k + REACH + 1; free.push(!wall[j] && !wall[j - 1] && !wall[j + 1] && (bridge || crossing ? Math.abs(k) < 2 : !water.hit(...at(k)) && !rails.near(...at(k), BODY))); }
    return freeRange(free);
  });
  // the narrowest place nearby counts, and the change from one to the next is gradual
  const tight = (pick, k) => average(room.map((_, i) => pick(...room.slice(Math.max(0, i - 2), i + 3).map((r) => r[k]))), 2);
  const lo = tight(Math.max, 0), hi = tight(Math.min, 1);
  // between two points: is there a corner in the way?
  for (let i = 0; i < last; i++) for (const k of [.25, .5, .75]) for (const lane of [0, .5, 1]) {
    const u = 1 - k, a = ease(lo[i], hi[i], lane), b = ease(lo[i + 1], hi[i + 1], lane), mx = w.p[i][0] * u + w.p[i + 1][0] * k, my = w.p[i][1] * u + w.p[i + 1][1] * k;
    const x = mx + side[i][0] * a * u + side[i + 1][0] * b * k, y = my + side[i][1] * a * u + side[i + 1][1] * b * k;
    if (!houses.hit(x, y) && (!water.hit(x, y) || water.near(mx, my, 2))) continue;
    if (houses.hit(mx, my)) inHouse[i] = inHouse[i + 1] = true;
    lo[i] = hi[i] = lo[i + 1] = hi[i + 1] = 0;
  }
  // whoever is still too close to a wall counts as being at a door
  lo.forEach((_, i) => { for (const by of [lo[i], hi[i]]) if (houses.hit(w.p[i][0] + side[i][0] * by, w.p[i][1] + side[i][1] * by)) inHouse[i] = true; });
  // metres to the next door on the way (or its start or end)
  const door = inHouse.map((h, i) => h ? 0 : Math.min(i, last - i) * STEP);
  for (let i = 1; i <= last; i++) door[i] = Math.min(door[i], door[i - 1] + STEP);
  for (let i = last - 1; i >= 0; i--) door[i] = Math.min(door[i], door[i + 1] + STEP);
  return { ...w, side, lo, hi, door };
}

// Of the free places from left to right, the stretch closest to the middle, in metres
function freeRange(free) {
  let best = -1;
  free.forEach((f, i) => { if (f && (best < 0 || Math.abs(i - REACH) < Math.abs(best - REACH))) best = i; });
  if (best < 0) return [0, 0];
  let a = best, b = best;
  while (free[a - 1]) a--;
  while (free[b + 1]) b++;
  return [(a - REACH) * BODY, (b - REACH) * BODY];
}

// Someone at distance d on a way, walking at `lane` (0: as far left as there is room, 1: right): [x, y, how visible]
export function onWalkway(w, d, lane) {
  const f = clamp(d, 0, w.n) / w.n * (w.p.length - 1), i = Math.min(f | 0, w.p.length - 2), k = f - i;
  const mix = (a) => ease(a[i], a[i + 1], k), lo = mix(w.lo), hi = mix(w.hi), by = lo > hi ? (lo + hi) / 2 : ease(lo, hi, lane);
  const x = ease(w.p[i][0], w.p[i + 1][0], k) + ease(w.side[i][0], w.side[i + 1][0], k) * by, y = ease(w.p[i][1], w.p[i + 1][1], k) + ease(w.side[i][1], w.side[i + 1][1], k) * by;
  return [x, y, clamp((mix(w.door) - BODY) / FADE, 0, 1)];
}

export class People {
  constructor(scene, M, high, around, n) {
    this.M = M; this.high = high; this.around = around; this.ways = {}; this.from = {}; this.busy = 1;
    for (const r of Object.keys(M.routes)) { const [a, b] = r.split(" "); (this.from[a] ??= []).push([r, false]); (this.from[b] ??= []).push([r, true]); }
    this.homes = Object.keys(this.from);
    this.crowd = this.homes.length ? Array.from({ length: n }, () => ({ v: 7 + Math.random() * 6, sway: Math.random() * 6 })) : [];
    if (!this.crowd.length) return;
    // finding a way takes a moment, so at the start several people share one
    this.crowd.forEach((w, i) => { if (i < 30) this.next(w); else { const { way, back, to } = this.crowd[i % 30]; Object.assign(w, { way, back, to, lane: Math.random() }); } w.d = Math.random() * w.way.n; });
    const body = new THREE.ConeGeometry(.62, 1.6, 10), head = new THREE.SphereGeometry(.42, 12, 9), cap = new THREE.ConeGeometry(.47, .95, 14), bobble = new THREE.SphereGeometry(.17, 8, 6);
    this.folk = many(scene, block([[0, 0, 0, 0, .8, 0, "#ffffff", body], [0, 0, 0, 0, 1.75, 0, "#ffffff", head]]), n);
    this.hats = many(scene, block([[0, 0, 0, 0, 2.48, 0, "#d42a3c", cap], [0, 0, 0, 0, 2.97, 0, "#ffffff", bobble]]), n);
    this.folk.receiveShadow = this.hats.receiveShadow = true;
    this.crowd.forEach((_, i) => this.folk.setColorAt(i, new THREE.Color(TONES[i % TONES.length])));
    this.materials = [this.folk.material, this.hats.material];
  }

  // Sends someone on a way from a building (any one, if none is given)
  next(w, from) {
    for (let t = 0; t < 12; t++) {
      const L = this.from[from || this.homes[Math.random() * this.homes.length | 0]], [r, back] = L[Math.random() * L.length | 0], length = path(line(this.M.routes[r])).n;
      if ((length <= 40 || length >= 900) && t < 11) continue;
      const way = this.ways[r] ??= walkway(line(this.M.routes[r]), this.around);
      return Object.assign(w, { way, back, d: 0, to: r.split(" ")[back ? 0 : 1], lane: Math.random() });
    }
  }

  step(dt, clock, far, hats) {
    if (!this.folk) return;
    const size = 2 + Math.min(3.6, far / 480), shown = Math.round(this.crowd.length * Math.max(.2, this.busy));
    this.crowd.forEach((w, i) => {
      if (w.d >= w.way.n) this.next(w, w.to);
      const [x, y, seen] = onWalkway(w.way, w.back ? w.way.n - w.d : w.d, w.back ? 1 - w.lane : w.lane);
      w.d += w.v * dt * (seen ? 1 : 3); // no need to wait for someone inside
      const swing = Math.sin(clock * w.v * .55 + w.sway), s = i < shown ? size * Math.max(.001, seen) : .001, h = this.high(x, y) + Math.abs(swing) * s * .28;
      put(this.folk, i, x, y, h, 0, swing * .09, [s, s, s]);
      const cap = hats && i % 3 === 0 ? s : .001;
      put(this.hats, i, x, y, h, 0, swing * .09, [cap, cap, cap]);
    });
    this.folk.instanceMatrix.needsUpdate = this.hats.instanceMatrix.needsUpdate = true;
  }
}
