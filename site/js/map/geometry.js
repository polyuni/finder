// Plain geometry of the 3D campus: decoding the model data, points along a path, what is inside what.
// No three.js here, so scripts/check_paths.mjs can use the same code to check every path without a browser.
import { clamp } from "../../sun.js";
export { clamp };

export const K = .25; // the model stores quarter metres
export const ease = (a, b, k) => a + (b - a) * k;
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Every number becomes the average of itself and up to r neighbours on each side
export const average = (a, r) => a.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - r); j <= Math.min(a.length - 1, i + r); j++) { s += a[j]; n++; } return s / n; });

// Packed numbers: like Google's polyline format ("!" stands for the backslash)
export function decode(s) {
  const out = [];
  let v = 0, shift = 0;
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c === 33) c = 92;
    c -= 63;
    v |= (c & 31) << shift;
    if (c < 32) { out.push(v & 1 ? ~(v >> 1) : v >> 1); v = shift = 0; } else shift += 5;
  }
  return out;
}

// A packed line as [[x, y], …] in metres, x to the east and y to the north, from the middle of the map
export function line(s) {
  const d = decode(s), p = [];
  let x = 0, y = 0;
  for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; p.push([x * K, y * K]); }
  return p;
}

// The height of the ground at any point: high(x, y)
export function heights(M) {
  const [nx, ny] = M.grid, g = decode(M.land), z = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const before = i ? z[j * nx + i - 1] : j ? z[(j - 1) * nx] : 0;
    z[j * nx + i] = g[j * nx + i] + before;
  }
  for (let i = 0; i < z.length; i++) z[i] *= K;
  return (x, y) => {
    const u = clamp((x + M.w / 2) / M.w * (nx - 1), 0, nx - 1.001), v = clamp((y + M.d / 2) / M.d * (ny - 1), 0, ny - 1.001);
    const i = u | 0, j = v | 0, a = u - i, q = j * nx + i;
    return ease(ease(z[q], z[q + 1], a), ease(z[q + nx], z[q + nx + 1], a), v - j);
  };
}

/* ---- Paths: points with the distance from the start ---- */
export function path(points) {
  const s = [0];
  for (let i = 1; i < points.length; i++) s.push(s[i - 1] + dist(points[i], points[i - 1]));
  return { p: points, s, n: s.at(-1) };
}

// The point at distance d along a path (never past its ends)
export function pointAt(w, d) {
  let a = 0, b = w.s.length - 1;
  d = clamp(d, 0, w.n);
  while (b - a > 1) { const m = a + b >> 1; if (w.s[m] <= d) a = m; else b = m; }
  const f = (d - w.s[a]) / (w.s[b] - w.s[a] || 1);
  return [ease(w.p[a][0], w.p[b][0], f), ease(w.p[a][1], w.p[b][1], f)];
}

// The same line with a point every `step` metres
export function resample(points, step) {
  const w = path(points), n = Math.max(1, Math.round(w.n / step));
  return Array.from({ length: n + 1 }, (_, i) => pointAt(w, w.n * i / n));
}

// The direction of travel at point i, as [x, y] of length 1
export function heading(p, i, reach = 1) {
  const a = p[Math.max(0, i - reach)], b = p[Math.min(p.length - 1, i + reach)], l = dist(a, b) || 1;
  return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
}

/* ---- Areas ---- */
export function inside(ring, x, y) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ay = ring[i][1], by = ring[j][1];
    if ((ay > y) !== (by > y) && x < (ring[j][0] - ring[i][0]) * (y - ay) / (by - ay) + ring[i][0]) c = !c;
  }
  return c;
}

export function toSegment(x, y, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1], t = clamp(((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1), 0, 1);
  return Math.hypot(a[0] + vx * t - x, a[1] + vy * t - y);
}

// Things on the map by grid square, so that "what is here?" only looks at a few of them
const NONE = [];
class Grid {
  constructor(size) { this.size = size; this.cells = new Map(); }
  put(item, x0, y0, x1, y1) {
    const s = this.size;
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) for (let j = Math.floor(y0 / s); j <= Math.floor(y1 / s); j++) {
      const k = i * 4096 + j;
      if (this.cells.has(k)) this.cells.get(k).push(item); else this.cells.set(k, [item]);
    }
  }
  at(x, y) { return this.cells.get(Math.floor(x / this.size) * 4096 + Math.floor(y / this.size)) || NONE; }
}

// Areas (each a list of rings, the first one the outline, the others holes): hit(x, y) is the one a point is in
export class Areas {
  constructor(list) {
    this.grid = new Grid(25);
    for (const rings of list) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of rings[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      this.grid.put({ rings, x0, y0, x1, y1 }, x0, y0, x1, y1);
    }
  }
  hit(x, y) {
    for (const a of this.grid.at(x, y)) {
      if (x < a.x0 || x > a.x1 || y < a.y0 || y > a.y1 || !inside(a.rings[0], x, y)) continue;
      if (!a.rings.some((hole, i) => i && inside(hole, x, y))) return a.rings;
    }
    return null;
  }
  // is the point inside, or closer to an area than r?
  near(x, y, r) {
    if (this.hit(x, y)) return true;
    for (let i = 0; i < 8; i++) if (this.hit(x + r * Math.cos(i * Math.PI / 4), y + r * Math.sin(i * Math.PI / 4))) return true;
    return false;
  }
  // is any edge of an area closer than r (up to 12)? Exact, where near() only looks in eight directions
  edge(x, y, r) {
    const here = [[-r, -r], [-r, r], [r, -r], [r, r]].flatMap(([u, v]) => this.grid.at(x + u, y + v));
    return here.some((a) => a.rings.some((ring) => ring.some((p, i) => toSegment(x, y, p, ring[(i + 1) % ring.length]) < r)));
  }
}

// Lines with a width (streets, tracks): near(x, y, r) says whether the point is on one, or closer than r to its edge
export class Lines {
  constructor(reach) { this.reach = reach; this.grid = new Grid(40); }
  add(points, half, tag) {
    const r = half + this.reach;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      this.grid.put({ a, b, half, tag }, Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r);
    }
    return this;
  }
  near(x, y, r = 0, not) { return this.grid.at(x, y).some((g) => (not === undefined || g.tag !== not) && toSegment(x, y, g.a, g.b) < g.half + r); }
}

/* ---- What the model has ---- */
// The width of each class of street as it is drawn: 0 to 4 streets from big to small, 5 footpaths, 6 rails
export const ROAD_WIDTH = [13, 11, 9, 6.4, 3.8, 1.9, 1.4];
export const RAIL = 6, FOOTPATH = 5;

// The outline of a house on the ground, with its courtyards
export const footprint = (h) => [h[6], ...h.slice(8)].map(line);
export const houseTop = (h) => (h[2] + h[3]) * K;

// The trees as [x, y, radius of the crown]
export function crowns(M) {
  const d = decode(M.trees), out = [];
  for (let i = 0, x = 0, y = 0; i < d.length; i += 3) { x += d[i] / 2; y += d[i + 1] / 2; out.push([x, y, d[i + 2] / 4]); }
  return out;
}

// Is the point on the plate (a rectangle with round corners), at least `edge` metres from its rim?
export function onPlate(M, [x, y], edge = 0) {
  const w = M.w / 2 - edge, h = M.d / 2 - edge, r = Math.max(0, M.r - edge), ax = Math.abs(x), ay = Math.abs(y);
  if (ax > w || ay > h) return false;
  return ax < w - r || ay < h - r || Math.hypot(ax - w + r, ay - h + r) <= r;
}

// Everything a path has to keep clear of: houses, water and tracks, and the streets for the lamps
export function surroundings(M) {
  const rails = new Lines(6), roads = new Lines(6);
  M.roads.forEach((list, k) => { for (const s of list) (k === RAIL ? rails : roads).add(line(s), ROAD_WIDTH[k] / 2, k); });
  return { houses: new Areas(M.houses.map((h) => Object.assign(footprint(h), { top: houseTop(h) }))), water: new Areas(M.water.map((a) => a.map(line))), rails, roads };
}

/* ---- The ground as it is drawn: a grid of triangles, a bit coarser than high() ---- */
export const LAND_COLS = 140;
export function landRows(M) {
  const h = M.d / 2, rows = Array.from({ length: 221 }, (_, j) => -h + M.d * j / 220);
  for (let a = 0; a <= 16; a++) { const y = h - M.r + M.r * Math.sin(a / 16 * Math.PI / 2); rows.push(y, -y); }
  return rows.sort((a, b) => a - b);
}
// The height of that ground at a point (away from the round corners)
export function drawnHeights(M, high) {
  const rows = landRows(M), w = M.w / 2, step = M.w / LAND_COLS;
  return (x, y) => {
    let j = 0, e = rows.length - 1;
    while (e - j > 1) { const m = j + e >> 1; if (rows[m] <= y) j = m; else e = m; }
    const i = clamp(Math.floor((x + w) / step), 0, LAND_COLS - 1), u = (x + w) / step - i, v = (y - rows[j]) / (rows[j + 1] - rows[j] || 1), at = (a, b) => high(-w + a * step, rows[b]);
    const a = at(i, j), c = at(i + 1, j + 1);
    return u >= v ? a + (at(i + 1, j) - a) * u + (c - at(i + 1, j)) * v : a + (at(i, j + 1) - a) * v + (c - at(i, j + 1)) * u;
  };
}
