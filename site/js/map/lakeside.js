// Summer at the lake: a few more boats, and people on the paths along the shore. Only the model of the city has a lake.
import { Areas, FOOTPATH, line, onPlate, path } from "./geometry.js";
import { discard } from "./mesh.js";
import { People } from "./people.js";

const SHORE = 40; // metres from the water that still count as by the lake
const LONG = [100, 900]; // metres: the paths people walk up and down
const BOATS = 5, ROUND = 70; // how many more, and how big their round is; like the model's, it is an ellipse
const APART = 12; // metres between two rounds, and to the shore
const wide = (r) => r * .8 + APART / 2, deep = (r) => r * .55 + APART / 2;

// The lake is the water the model's boats are on
function lakeOf(M, { water }) {
  const rings = M.life?.boats?.length && water.hit(M.life.boats[0][0], M.life.boats[0][1]);
  return rings ? new Areas([rings]) : null;
}

// Rounds for more boats, [x, y, radius] like the ones in the model: clear of those, from the city's end of the lake on
export function moreBoats(M, around) {
  const lake = lakeOf(M, around), out = [];
  if (!lake) return out;
  const wet = (x, y) => lake.hit(x, y) && onPlate(M, [x, y], 10), r = ROUND;
  const clear = (x, y) => [...M.life.boats, ...out].every(([u, v, q]) => Math.abs(x - u) > wide(r) + wide(q) || Math.abs(y - v) > deep(r) + deep(q));
  const inLake = (x, y) => Array.from({ length: 24 }, (_, i) => i * Math.PI / 12).every((a) => wet(x + Math.cos(a) * wide(r), y + Math.sin(a) * deep(r)));
  for (let y = M.d / 2; y > -M.d / 2; y -= 20) for (let x = -M.w / 2; x < M.w / 2; x += 20) {
    if (out.length < BOATS && wet(x, y) && clear(x, y) && inLake(x, y)) out.push([x, y, r]);
  }
  return out;
}

// The footpaths by the lake as ways for people.js. Each has two ends of its own, so whoever arrives turns around
export function shorePaths(M, around) {
  const lake = lakeOf(M, around), out = {};
  if (lake) M.roads[FOOTPATH].forEach((s, i) => {
    const p = line(s), { n } = path(p);
    if (n > LONG[0] && n < LONG[1] && p.every(([x, y]) => lake.near(x, y, SHORE) && !lake.hit(x, y))) out[`a${i} b${i}`] = s;
  });
  return out;
}

export class Lakeside {
  constructor(scene, M, high, around, small) {
    this.people = new People(scene, { ...M, routes: shorePaths(M, around) }, high, around, small ? 18 : 40);
  }
  step(dt, E) {
    const { people } = this;
    if (!people.folk) return;
    people.busy = E.q.life.people.busy; // as many as elsewhere at this time of the day
    people.step(dt, E.clock, E.c.d, false);
    for (const m of people.materials) { m.emissive.set("#8f9ab0"); m.emissiveIntensity = E.L.value * .42; } // seen at night too
  }
  remove() { for (const m of [this.people.folk, this.people.hats]) if (m) discard(m); }
}
