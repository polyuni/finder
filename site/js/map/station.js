// Zürich Hauptbahnhof: the openings the trains disappear in, and the platforms in front of the hall.
import { dist, heading, line, RAIL, resample } from "./geometry.js";
import { boxes } from "./mesh.js";

const STEP = 5, LENGTH = 130; // metres of platform outside the hall
const TRACK = 2.7; // from the middle of a track to the edge of the platform
const GAP = [9, 17]; // tracks this far apart have a platform between them

// The tracks that leave the hall, each from the hall's wall outwards
export function tracksOut(M, houses) {
  const inside = M.life?.train?.length && houses.hit(...line(M.life.train[0])[0]);
  if (!inside) return [];
  const out = [];
  for (const p of M.roads[RAIL].map((s) => resample(line(s), 1))) for (const way of [p, [...p].reverse()]) {
    const i = way.findIndex((q, k) => k && houses.hit(...way[k - 1]) === inside && houses.hit(...q) !== inside);
    if (i > 0 && way.length - i > 30) out.push(way.slice(i));
  }
  return out;
}

// Platforms run between two neighbouring tracks, as long as these are far enough apart
export function platforms(tracks) {
  const parts = [], along = [...tracks].sort((a, b) => a[0][1] - b[0][1]);
  for (let t = 1; t < along.length; t++) for (let i = 0; i < Math.min(LENGTH, along[t].length - STEP); i += STEP) {
    const a = along[t][i], b = along[t - 1].reduce((x, q) => dist(q, a) < dist(x, a) ? q : x), gap = dist(a, b);
    if (gap < GAP[0] || gap > GAP[1]) break;
    const h = heading(along[t], i, 3);
    parts.push({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, yaw: Math.atan2(h[1], h[0]), width: gap - 2 * TRACK, from: i });
  }
  return parts;
}

export class Station {
  constructor(scene, M, high, { houses }) {
    const tracks = tracksOut(M, houses);
    this.meshes = [];
    if (!tracks.length) return;
    this.openings = new THREE.MeshLambertMaterial({ color: "#2b303b", emissive: new THREE.Color("#ffcf94"), emissiveIntensity: 0 });
    this.meshes.push(boxes(scene, tracks.map((p) => { const h = heading(p, 1), [x, y] = p[0]; return { x, y, h: high(x, y), yaw: Math.atan2(h[1], h[0]), size: [1.2, 5.4, 4.8] }; }), this.openings));
    const list = [];
    for (const { x, y, yaw, width, from } of platforms(tracks)) {
      const h = high(x, y);
      list.push({ x, y, h: h - .5, yaw, size: [STEP + .3, 1.4, width], color: "#d9dce2" });
      if (from > 95) continue; // the roof ends before the platform does
      list.push({ x, y, h: h + 4.6, yaw, size: [STEP + .3, .3, width * .8], color: "#9aa1ae" });
      if (from % 15 === 0) list.push({ x, y, h: h + .9, yaw, size: [.3, 3.7, .3], color: "#6b7280" });
    }
    this.meshes.push(boxes(scene, list));
  }
  step(on) { if (this.openings) this.openings.emissiveIntensity = on * .55; }
}
