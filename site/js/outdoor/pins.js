// The pins of "Outside": all of them on one canvas under the labels of the buildings, so they never cover one, and hundreds
// cost about as much as one. Close ones are joined into one pin with a number.
import { ICONS } from "./icons.js";

export const GAP = 54; // px: two pins closer than this are joined
const SIZE = 20, REACH = 22; // px: how high a pin is, and how far from its middle a tap still counts

// Points { x, y } in metres → pins { x, y, items }, no two closer than gap metres. A pin stands where its first item is
export function join(points, gap) {
  const cells = new Map(), pins = [], at = (v) => Math.floor(v / gap);
  for (const p of points) {
    const cx = at(p.x), cy = at(p.y); let into = null, best = gap;
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cy - 1; j <= cy + 1; j++) for (const pin of cells.get(`${i} ${j}`) || []) {
      const d = Math.hypot(pin.x - p.x, pin.y - p.y);
      if (d < best) { best = d; into = pin; }
    }
    if (into) { into.items.push(p); continue; }
    const pin = { x: p.x, y: p.y, pos: p.pos, items: [p] }, cell = `${cx} ${cy}`;
    pins.push(pin); if (cells.has(cell)) cells.get(cell).push(pin); else cells.set(cell, [pin]);
  }
  return pins;
}
// How far the items of a pin are from it, in metres
export const spread = (pin) => Math.max(...pin.items.map((p) => Math.hypot(p.x - pin.x, p.y - pin.y)));

/* ---- How a pin looks: drawn once, then only copied. Smaller and quieter than the labels of the buildings ---- */
const looks = new Map();
function look(icon, n, on, dpr) {
  const dark = document.documentElement.dataset.mode === "dark", key = [icon, n, on, dark, dpr].join(); if (looks.has(key)) return looks.get(key);
  const css = getComputedStyle(document.documentElement), color = (name) => css.getPropertyValue(name).trim(), label = n > 1 ? String(n) : "";
  const cv = document.createElement("canvas"), c = cv.getContext("2d"), font = `800 11px ${color("--font")}`;
  c.font = font;
  const wide = SIZE + (label ? Math.ceil(c.measureText(label).width) + 5 : 0), pad = 1;
  cv.width = (wide + 2 * pad) * dpr; cv.height = (SIZE + 2 * pad) * dpr; c.scale(dpr, dpr); c.translate(pad, pad);
  c.beginPath(); c.roundRect(0, 0, wide, SIZE, SIZE / 2); c.fillStyle = color(on ? "--accent" : "--surface-2"); c.fill();
  const ink = color(on ? "--on-accent" : "--text-muted");
  c.beginPath(); c.roundRect(.5, .5, wide - 1, SIZE - 1, SIZE / 2 - .5); c.strokeStyle = color(on ? "--accent" : "--border"); c.lineWidth = 1; c.stroke();
  if (label) { c.font = font; c.fillStyle = ink; c.textBaseline = "middle"; c.fillText(label, SIZE - 3, SIZE / 2 + .5); }
  c.translate(3.5, 3.5); c.scale(13 / 24, 13 / 24); c.strokeStyle = ink; c.lineWidth = 2.2; c.lineCap = c.lineJoin = "round"; c.stroke(new Path2D(ICONS[icon]));
  const made = { cv, w: wide + 2 * pad, h: SIZE + 2 * pad };
  looks.set(key, made); return made;
}
const iconOf = (pin) => (pin.items.every((p) => p.kind === pin.items[0].kind) ? pin.items[0].icon : "many");

/* ---- The canvas ---- */
// map: { w, h, scale: pixels per metre, project([lat, lon]) → [x, y, in front?] }
export class Pins {
  constructor() { this.cv = Object.assign(document.createElement("canvas"), { className: "outpins" }); this.cv.setAttribute("aria-hidden", "true"); this.points = []; this.shown = []; }
  // under: the element right below it
  put(under) { if (this.cv.previousElementSibling !== under) under.after(this.cv); }
  remove() { this.cv.remove(); this.shown = []; }
  set(points) { this.points = points; this.step = null; }
  // labels: the boxes [x0, y0, x1, y1] of the buildings' labels. A pin whose middle is under one is left out: it couldn't be tapped
  draw(map, chosen, labels = []) {
    const under = (x, y) => labels.some(([x0, y0, x1, y1]) => x > x0 && x < x1 && y > y0 && y < y1);
    const { cv } = this, dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(map.w * dpr), h = Math.round(map.h * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    // joined again only when the zoom has changed by a good bit: while the map moves, the pins stay the same
    const step = Math.round(Math.log2(map.scale) * 3);
    if (step !== this.step) { this.step = step; this.pins = join(this.points, GAP / 2 ** (step / 3)); }
    const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, map.w, map.h);
    this.shown = [];
    for (const pin of this.pins) {
      const [x, y, front] = map.project(pin.pos); if (!front || x < -30 || y < -20 || x > map.w + 30 || y > map.h + 20 || under(x, y)) continue;
      const on = !!chosen && pin.items.some((p) => p.key === chosen), { cv: im, w: iw, h: ih } = look(iconOf(pin), pin.items.length, on, dpr);
      c.drawImage(im, Math.round(x - iw / 2), Math.round(y - ih / 2), iw, ih);
      this.shown.push([x, y, iw / 2, pin]);
    }
  }
  // The pin at a point of the screen, or null
  at(x, y) {
    let best = null, near = REACH;
    for (const [px, py, half, pin] of this.shown) {
      const d = Math.hypot(Math.max(0, Math.abs(px - x) - half + SIZE / 2), py - y);
      if (d < near) { near = d; best = pin; }
    }
    return best;
  }
}
