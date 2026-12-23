// Small shelters at the tram and bus stops, beside the street and facing it.
import { dist, heading, pointAt } from "./geometry.js";
import { boxes } from "./mesh.js";

const APART = 24; // a stop has several points in the data: one shelter for those close together
const SIZE = [6, 2.9, 1.9]; // length, height, depth

// Where they fit: [x, y, direction]. Right of the way of a vehicle, clear of houses, water, tracks and streets
export function shelterSpots(M, routes, { houses, water, rails, roads }) {
  const out = [];
  for (const stop of M.life?.stops || []) {
    if (out.some((s) => dist(s, stop) < APART)) continue;
    const spot = besideStop(stop, routes, (x, y) => !houses.near(x, y, .3) && !water.hit(x, y) && !rails.near(x, y, .8) && !roads.near(x, y, .2));
    if (spot && !out.some((s) => dist(s, spot) < APART)) out.push(spot);
  }
  return out;
}

function besideStop(stop, routes, free) {
  for (const r of routes) {
    let best = 22, at = 0;
    r.p.forEach((q, i) => { if (Math.abs(q[0] - stop[0]) < best && Math.abs(q[1] - stop[1]) < best && dist(q, stop) < best) { best = dist(q, stop); at = r.s[i]; } });
    if (best === 22) continue;
    for (const move of [0, 8, -8, 16, -16, 24, -24]) for (let off = 4.5; off < 15; off += 1.5) {
      const q = pointAt(r, at + move), h = heading([pointAt(r, at + move - 3), q, pointAt(r, at + move + 3)], 1), x = q[0] + h[1] * off, y = q[1] - h[0] * off;
      const corners = [-1, 0, 1].flatMap((u) => [-1, 1].map((v) => [x + h[0] * u * SIZE[0] / 2 + h[1] * v * SIZE[2] / 2, y + h[1] * u * SIZE[0] / 2 - h[0] * v * SIZE[2] / 2]));
      if (corners.every((c) => free(...c))) return [x, y, Math.atan2(h[1], h[0])];
    }
  }
  return null;
}

export class Shelters {
  constructor(scene, M, high, around, routes) {
    const [l, t, d] = SIZE, list = [];
    this.spots = shelterSpots(M, routes, around);
    for (const [x, y, yaw] of this.spots) {
      const h = high(x, y), bx = Math.sin(yaw) * (d / 2 - .1), by = -Math.cos(yaw) * (d / 2 - .1); // the back wall is away from the street
      list.push({ x, y, h: h + t - .25, yaw, size: [l + .6, .25, d + .5], color: "#8d93a0" }, { x: x + bx, y: y + by, h, yaw, size: [l, t - .25, .15], color: "#b9d3e2" });
      for (const u of [-1, 1]) list.push({ x: x + Math.cos(yaw) * u * l / 2, y: y + Math.sin(yaw) * u * l / 2, h, yaw, size: [.15, t - .25, d], color: "#b9d3e2" });
    }
    this.mesh = boxes(scene, list);
    if (this.mesh) { this.mesh.material.emissive.set("#ffd9a0"); this.mesh.material.emissiveIntensity = 0; }
  }
  step(on) { if (this.mesh) this.mesh.material.emissiveIntensity = on * .16; }
}
