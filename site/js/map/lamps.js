// Street lights, all year round: where they stand, the lamps themselves, and the light they throw on the ground.
import { dist, FOOTPATH, heading, line, Lines, onPlate, path, pointAt, RAIL, ROAD_WIDTH } from "./geometry.js";
import { many, put } from "./mesh.js";
import { atOnce } from "./pieces.js";

// Metres between two lamps for each class of street, from the big ones to the small ones; the last are footpaths,
// which only have lamps on campus
const SPACING = [46, 46, 48, 52, 62, 62];
const BESIDE = 1.1; // from the edge of the street to the pole
const CLEAR = 1; // a pole keeps this far from any other street or track
const CAMPUS = 130; // metres around a building of ETH or UZH whose footpaths are lit
const HEIGHT = 8;
const POOL = 15; // the radius of the light on the ground

// Every lamp as [x, y, direction to the street], checked against everything it could stand in or on
export const lampSpots = (M, around) => atOnce(findLamps(M, around));
export function* findLamps(M, { houses, water, rails }) {
  const streets = new Lines(4), all = [], lamps = [], cells = new Map(), spots = Object.values(M.spots || {});
  M.roads.forEach((list, k) => { if (k !== RAIL) for (const s of list) { const p = line(s); all.push({ p, k, id: all.length }); streets.add(p, ROAD_WIDTH[k] / 2, all.length - 1); } });
  const key = ([x, y], i = 0, j = 0) => (Math.floor(x / 48) + i) * 4096 + Math.floor(y / 48) + j;
  const crowded = (q, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if ((cells.get(key(q, i, j)) || []).some((o) => dist(o, q) < r)) return true; return false; };
  const fits = (q, id, apart, clear) => onPlate(M, q, 5) && !crowded(q, apart) && !houses.hit(...q) && !streets.near(...q, .4) && !streets.near(...q, clear + 1, id) && !rails.near(...q, clear) && !water.near(...q, clear) && !houses.near(...q, clear);
  const wanted = all.filter(({ p, k }) => k !== FOOTPATH || path(p).n > 30 && spots.some((s) => dist(s, p[p.length >> 1]) < CAMPUS)).sort((a, b) => a.k - b.k);
  // twice: first with room around every pole, then the gaps that are left, in narrow streets closer to the walls
  for (const tight of [false, true]) for (const { p, k, id } of wanted) {
    const w = path(p), space = SPACING[k], n = Math.max(1, Math.round(w.n / space));
    if (w.n < 8 || tight && k === FOOTPATH) continue;
    yield;
    const apart = tight || w.n < 18 ? space * .75 : Math.min(28, space * .55), off = ROAD_WIDTH[k] / 2 + (tight ? .6 : BESIDE);
    for (let i = 0; i < n; i++) {
      const spot = beside(w, (i + .5) * w.n / n, i % 2 ? 1 : -1, off, w.n / n / (tight ? 2 : 3), (q) => fits(q, id, apart, tight ? .3 : CLEAR));
      if (!spot) continue;
      lamps.push(spot);
      const c = key(spot); if (cells.has(c)) cells.get(c).push(spot); else cells.set(c, [spot]);
    }
  }
  return lamps;
}

// The free place next to a street closest to distance d, on the wanted side if possible
function beside(w, d, side, off, most, ok) {
  for (let move = 0; move <= most; move += 5) for (const at of move ? [d + move, d - move] : [d]) for (const s of [side, -side]) {
    const q = pointAt(w, at), h = heading([pointAt(w, at - 2), q, pointAt(w, at + 2)], 1), x = q[0] + h[1] * off * s, y = q[1] - h[0] * off * s;
    if (ok([x, y])) return [x, y, Math.atan2(h[0] * s, -h[1] * s)];
  }
  return null;
}

// The light on the ground as a picture of the whole map: a soft spot under each lamp. Cheaper than any lamp in the scene.
function pools(M, lamps, scale) {
  const cv = document.createElement("canvas"), c = cv.getContext("2d");
  cv.width = Math.round(M.w * scale); cv.height = Math.round(M.d * scale);
  c.fillStyle = "#000"; c.fillRect(0, 0, cv.width, cv.height);
  const r = POOL * scale, dot = document.createElement("canvas"), k = dot.getContext("2d"), size = Math.ceil(r * 2);
  dot.width = dot.height = size;
  const g = k.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, r);
  for (const [at, a] of [[0, 1], [.3, .72], [.6, .28], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`);
  k.fillStyle = g; k.fillRect(0, 0, size, size);
  c.globalCompositeOperation = "lighter";
  for (const [x, y, a] of lamps) c.drawImage(dot, (x + Math.cos(a) * 2 + M.w / 2) * scale - size / 2, (M.d / 2 - y - Math.sin(a) * 2) * scale - size / 2);
  return new THREE.CanvasTexture(cv);
}

export class Lamps {
  // spots: from findLamps
  constructor(scene, M, high, spots, small) {
    this.spots = spots;
    this.pools = pools(M, this.spots, (small ? .5 : .75) * Math.min(1, 2400 / M.w));
    this.lit = { value: 1 }; this.meshes = [];
    const n = this.spots.length;
    if (!n) return;
    // few triangles each: there are up to two thousand
    const poles = many(scene, new THREE.CylinderGeometry(.16, .26, HEIGHT, 3, 1, true).translate(0, HEIGHT / 2, 0), n, new THREE.MeshLambertMaterial({ color: "#4a5160" }));
    this.light = new THREE.MeshLambertMaterial({ color: "#f4f1e6", emissive: new THREE.Color("#ffc66b"), emissiveIntensity: 0 });
    const heads = many(scene, new THREE.BoxGeometry(2.6, .35, .6).translate(1.2, HEIGHT, 0), n, this.light);
    this.meshes.push(poles, heads);
    this.spots.forEach(([x, y, a], i) => { const h = high(x, y); put(poles, i, x, y, h, a); put(heads, i, x, y, h, a); });
  }
  // on: how much the lights are on, 0 to 1
  step(on) {
    if (!this.light || this.on === on) return;
    this.on = on;
    this.light.emissiveIntensity = on * 1.8;
    this.light.color.set(on > .5 ? "#fff3cf" : "#f4f1e6");
  }
}
