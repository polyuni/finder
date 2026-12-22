// The tracks and streets of the model as a network, to find a real way through them.
// Tracks are one-way (the model stores them in the direction of travel), streets go both ways.
import { dist, heading, onPlate, resample } from "./geometry.js";

const STEP = 5; // metres between two points of the network
const JOIN = 18; // two tracks this close, in about the same direction, are connected
const SHARP = -.6; // the smallest cosine between two directions a tram can still turn into (gentle turns are preferred)

export class Network {
  constructor(lines, { oneway = true } = {}) {
    this.at = []; this.dir = []; this.next = []; this.cells = new Map();
    const ends = [];
    for (const l of lines) for (const p of oneway ? [l] : [l, [...l].reverse()]) ends.push(this.add(resample(p, STEP)));
    for (const [first, last] of ends) { this.join(last, 1); this.join(first, -1); }
  }

  add(p) {
    const first = this.at.length;
    p.forEach((q, i) => {
      const n = first + i, k = this.cell(q);
      this.at.push(q); this.dir.push(heading(p, i)); this.next.push(i < p.length - 1 ? [[n + 1, dist(q, p[i + 1])]] : []);
      if (this.cells.has(k)) this.cells.get(k).push(n); else this.cells.set(k, [n]);
    });
    return [first, this.at.length - 1];
  }

  cell([x, y], i = 0, j = 0) { return (Math.floor(x / 25) + i) * 4096 + Math.floor(y / 25) + j; }

  // every point of the network within r (up to 25 m)
  around(q, r) {
    const out = [];
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const n of this.cells.get(this.cell(q, i, j)) || []) if (dist(this.at[n], q) <= r) out.push(n);
    return out;
  }

  // Connects the end of a track (way 1) with the tracks going on from there, or its start (-1) with those leading to it
  join(n, way) {
    const h = this.dir[n], q = this.at[n];
    for (const m of this.around(q, JOIN)) {
      if (m === n) continue;
      const d = this.dir[m], ahead = ((this.at[m][0] - q[0]) * h[0] + (this.at[m][1] - q[1]) * h[1]) * way;
      if (h[0] * d[0] + h[1] * d[1] < SHARP || ahead < -1) continue;
      const cost = 1 + dist(q, this.at[m]) * 2 + 60 * (1 - h[0] * d[0] - h[1] * d[1]);
      if (way > 0) this.next[n].push([m, cost]); else this.next[m].push([n, cost]);
    }
  }

  // The shortest way past all the given places ([x, y], each to within r metres) as points; null if there is none.
  // A state of the search is a point of the network together with how many places are behind it; the ones closest to
  // the next place, as the crow flies, are looked at first (A*).
  route(stops, r = 25) {
    const N = this.at.length, goals = stops.map((q) => new Set(this.around(q, r))), last = stops.length;
    const cost = new Map(), back = new Map(), done = new Set(), open = [], after = Array(last + 1).fill(0);
    for (let k = last - 2; k >= 0; k--) after[k] = after[k + 1] + Math.max(0, dist(stops[k], stops[k + 1]) - 2 * r);
    const left = (n, k) => k === last ? 0 : Math.max(0, dist(this.at[n], stops[k]) - r) + after[k];
    const reach = (n, k, c, from) => {
      const state = (goals[k]?.has(n) ? k + 1 : k) * N + n;
      if (c >= (cost.get(state) ?? Infinity)) return;
      cost.set(state, c); back.set(state, from); push(open, [c + left(n, Math.floor(state / N)), state]);
    };
    for (const n of goals[0]) reach(n, 0, 0, null);
    while (open.length) {
      const state = pop(open)[1], n = state % N, k = Math.floor(state / N), c = cost.get(state);
      if (done.has(state)) continue;
      done.add(state);
      if (k === last) return this.trace(back, state).map((x) => this.at[x % N]);
      for (const [m, l] of this.next[n]) reach(m, k, c + l, state);
    }
    return null;
  }

  trace(back, state) {
    const way = [];
    for (let s = state; s != null; s = back.get(s)) way.push(s);
    return way.reverse();
  }
}

// A small binary heap of [cost, point]
function push(heap, item) {
  let i = heap.push(item) - 1;
  while (i > 0) { const up = (i - 1) >> 1; if (heap[up][0] <= heap[i][0]) break; [heap[up], heap[i]] = [heap[i], heap[up]]; i = up; }
}
function pop(heap) {
  const top = heap[0], last = heap.pop();
  if (!heap.length) return top;
  heap[0] = last;
  for (let i = 0; ;) {
    let m = i * 2 + 1;
    if (m >= heap.length) break;
    if (heap[m + 1]?.[0] < heap[m][0]) m++;
    if (heap[i][0] <= heap[m][0]) break;
    [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
  }
  return top;
}

// The part of a way that is on the plate, from the first point on it to the last
export function onlyOnPlate(M, p) {
  const on = p.map((q) => onPlate(M, q)), a = on.indexOf(true);
  return a < 0 ? [] : p.slice(a, on.lastIndexOf(true) + 1);
}
