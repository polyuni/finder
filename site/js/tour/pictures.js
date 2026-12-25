// The guided tour on an iPhone: Safari can't move the tour and the real pages (with the 3D map) smoothly at the same time, so it runs on
// pictures of them. The steps, texts, times and the figure are those of tour.js; only the page below is another one: Stage's part "the
// page below" is replaced here. scripts/render_tour.mjs makes the pictures from the live site and writes down where everything on them is.
// They are loaded with the welcome card, and never kept by sw.js.
//
// img/tour/<language>.json says which pictures there are. Each has the name of its content (<hash>.webp), so an old one is never taken for
// a new one, and languages and seasons share those that are the same. In it:
//   fit      which steps the pictures were made for (fitOf in steps.js). If the site has others by now, the live tour runs
//   files    what each page needs: { page: [name] }, img: { dark, light: { name: hash } }
//   seasons  { season: { dark, light: { name: hash } } }: what is another picture then (the weather, the days). Seasons: season.js
//   scenes   { season: { look, dark, light: [hash] } }: the 3D map, below the labels and buttons. "none": the seasons are switched off
//   pages    where everything is on them, pops: the same for the popup of each step
// The pictures are B.width (390) px wide and scaled to the width of the window. What is fixed to the top or the bottom of the window, or
// takes a share of its height (popups), has its place as [a, b]: a + b * the height of the window. The script measures that at several heights.
import { lang } from "../i18n.js";
import { seasonLook } from "../../seasons.js";
import { tourSeason } from "./season.js";
import { fitOf, nameOf, stepsFor } from "./steps.js";

const WAIT = 12e3; // ms: pictures that take longer than this aren't waited for
const MIN = 1.25; // height by width, from here on the window is high enough

const base = new URL("../../img/tour/", import.meta.url).href;
const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent?.append(e); return e; };
const sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

// A phone held upright, and not longer than the pictures (an iPad with two windows)
export const fits = () => innerWidth <= 760 && innerHeight / innerWidth >= MIN && innerHeight / innerWidth <= 960 / 390;

/* ---- Loading ---- */
// Light or dark: the page's own rule (index.html)
const modeOf = (page) => window.lookOf(`#${page}`);
// Loaded and ready to be painted. Some versions of Safari refuse to decode a picture that is fine: then it only has to be there
const there = (im) => new Promise((ok, no) => {
  const done = () => (im.naturalWidth ? ok() : no(new Error(`no picture: ${im.src}`)));
  if (im.complete) done(); else { im.onload = done; im.onerror = done; }
});
// The 3D map as it looks now, if there are pictures of just that. wears: the seasons aren't switched off
function sceneOf(B, season, wears) {
  const scene = B.scenes[wears ? season.id : "none"], look = wears ? seasonLook(new Date(`${season.day}T12:00`)) : {};
  if (!scene || !B.seasons[season.id] || scene.look !== JSON.stringify(look)) throw new Error(`no pictures of this season: ${season.id}`);
  return scene;
}
async function load(language, wears) {
  const answer = await fetch(`${base}${language}.json`, { cache: "no-cache" }); if (!answer.ok) throw new Error(`no pictures: ${answer.status}`);
  const B = await answer.json(), images = new Map(), season = tourSeason();
  if (B.fit !== fitOf(stepsFor(true, () => 0))) throw new Error("no pictures for these steps yet");
  const scene = sceneOf(B, season, wears);
  const get = async (name, hash) => {
    const im = Object.assign(new Image(), { alt: "", decoding: "sync", draggable: false, src: `${base}${hash}.webp` });
    images.set(name, im); await im.decode().catch(() => there(im));
  };
  await Promise.all(Object.entries(B.files).flatMap(([page, names]) => {
    const mode = modeOf(page), own = { ...B.img[mode], ...B.seasons[season.id][mode] };
    return [...names.map((name) => get(name, own[name])), ...(B.pages[page].scene || []).map(({ src }, i) => get(src, scene[mode][i]))];
  }));
  return { B, images };
}

/* ---- The stage ---- */
const stageOf = (Stage) => class extends Stage {
  ground(w) {
    this.ui.stage = this;
    this.land = el("div", "t-pages", w); this.over = el("div", "t-pops", w);
    this.page0 = this.pop = null;
    this.lay();
  }
  // The window got a little higher or lower (Safari's bars): only what hangs at the top or the bottom moves. What is open stays open
  sized() {
    if (!this.pages) return;
    this.H = this.H0 / this.z;
    for (const page of Object.values(this.pages)) { for (const f of page.fixed) this.hang(f); this.hangFoot(page.foot); }
    for (const pop of Object.values(this.pops)) this.hangPop(pop);
    if (this.page0 && this.y > this.maxY()) this.scrollNow(this.maxY());
  }

  // Puts everything in its place for this window. Again when its height changes
  lay() {
    const { pics } = this.ui; if (!pics) return;
    const { B } = pics, z = this.z = this.W0 / B.width, tab = this.ui.S.tab;
    this.used = new Set(); this.images = pics.images; this.H = this.H0 / z; this.y = 0;
    [this.sat, this.sab] = this.safe();
    this.land.replaceChildren(); this.over.replaceChildren();
    this.pages = Object.fromEntries(Object.entries(B.pages).map(([name, p]) => [name, this.layPage(p)]));
    this.pops = Object.fromEntries(Object.entries(B.pops).map(([n, p]) => [n, this.layPop(p)]));
    this.pop = null;
    if (this.pages[tab]) this.turn(tab);
  }
  // The notch and the line at the bottom, when the app was added to the Home Screen
  safe() {
    const probe = el("i", "t-safe", this.root), { paddingTop, paddingBottom } = getComputedStyle(probe); probe.remove();
    return [parseFloat(paddingTop) || 0, parseFloat(paddingBottom) || 0];
  }
  // [a, b] → px from the top. What hangs at the top or the bottom keeps clear of the notch and the line
  from([a, b]) { return (a + b * this.H) * this.z + (b < .05 ? this.sat : b > .95 ? -this.sab : 0); }
  hang(f) { const y = this.from(f.top); f.e.style.top = `${y}px`; f.last = f.top[1] > .95 && y + f.h * this.z; }
  hangFoot(e) { if (e) e.style.top = `${this.H0 - this.sab}px`; }
  hangPop({ e, p }) {
    const top = this.from(p.top), bottom = p.bottom ? this.from(p.bottom) : Infinity;
    Object.assign(e.style, { top: `${top}px`, height: `${Math.min(p.h * this.z, bottom - top, this.H0 - top)}px` });
  }
  put(e, [x, y, w, h]) { Object.assign(e.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); return e; }
  img(name, box, parent) {
    const im = this.images.get(name), mine = this.used.has(name) ? im.cloneNode() : im; this.used.add(name); // some are on several pages
    return parent.appendChild(this.put(mine, box.map((v) => v * this.z)));
  }
  // Where things are: empty elements with the name of a spot. marks: { name: box, or a list of boxes }
  spots(marks, parent) {
    const one = (box) => this.put(el("i", "t-mark", parent), box.map((v) => v * this.z));
    return Object.fromEntries(Object.entries(marks).map(([key, box]) => [key, Array.isArray(box[0]) ? box.map(one) : one(box)]));
  }
  // What changes on a picture after a tap: a second one over a part of it
  changes(list = [], parent) { return list.map(({ src, box }) => { const im = this.img(src, box, parent); im.style.opacity = 0; return im; }); }
  layPage(p) {
    const e = el("div", "t-page", this.land), long = el("div", "t-long", e);
    for (const { src, box } of [...(p.scene || []), ...p.slices]) this.img(src, box, long); // the 3D map is below its labels
    const marks = this.spots(p.marks, long), changed = this.changes(p.changes, long);
    const fixed = p.fixed.map(({ key, src, x, top, w, h, marks: m }) => {
      const f = { key, top, h, e: this.put(el("div", "t-fixed", e), [x * this.z, 0, w * this.z, h * this.z]) };
      if (src) this.img(src, [0, 0, w, h], f.e);
      Object.assign(marks, this.spots(m, f.e)); this.hang(f);
      return f;
    });
    // below the bar at the bottom: the space for the line, in the color of the bar
    const foot = this.sab ? this.put(el("div", "t-foot", e), [0, 0, this.W0, this.sab]) : null; this.hangFoot(foot);
    return { e, long, marks, changed, fixed, foot, p };
  }
  layPop(p) {
    const e = this.put(el("div", `t-pop ${p.kind}`, this.over), [p.x * this.z, 0, p.w * this.z, 0]), inner = el("div", "t-popin", e); this.hangPop({ e, p });
    e.style.borderRadius = inner.style.borderRadius = p.round.map((r) => `${r * this.z}px`).join(" ");
    for (const { src, box } of p.slices) this.img(src, box, inner);
    // what sticks out of it: the handle of the map's panel
    for (const { src, box } of p.out || []) this.img(src, box, e);
    return { e, marks: this.spots(p.marks, e), changed: this.changes(p.changes, inner), p };
  }

  /* ---- The pages, for pictureTour's ui ---- */
  turn(name) {
    const p = this.pages?.[name]; this.page0 = p || null;
    document.documentElement.classList.toggle("tour-pictures", !!p);
    if (!p) { delete this.dlg.dataset.mode; this.land.style.visibility = "hidden"; this.mate.style.visibility = ""; return; }
    this.dlg.dataset.mode = modeOf(name);
    this.land.style.visibility = "visible";
    for (const x of Object.values(this.pages)) x.e.classList.toggle("on", x === p);
    this.scrollNow(name === "map" ? this.mapTop(p) : 0);
    const me = p.marks.me?.getBoundingClientRect();
    this.mate.style.visibility = me ? "visible" : "";
    if (me) { this.matePos = [me.left, me.top]; this.k = 1; this.M({}); }
    // The popups of this page are already painted, but can't be seen yet
    for (const { e, p: { page } } of Object.values(this.pops)) e.classList.toggle("soon", page === name);
  }
  // The picture of the map is higher than the window: moved so that the figure on it stands in the free part
  mapTop(p) {
    const free = [262, (p.marks.handle?.getBoundingClientRect().top ?? this.H0 - 73) - 13], want = free[0] + (free[1] - free[0]) * .7;
    return Math.min(Math.max(0, (p.p.marks.me?.[1] ?? 0) * this.z - want), Math.max(0, p.p.h * this.z - this.H0));
  }
  wipe() { for (const x of [this.page0, this.pop]) for (const im of x?.changed || []) this.show1(im, 0, 200); }
  show1(im, to, ms) { const was = +im.style.opacity; im.style.opacity = to; if (was !== to) this.glide(im, { opacity: [was, to] }, ms, "ease-out"); }
  shut() { this.pop?.e.classList.remove("on"); for (const im of this.pop?.changed || []) im.style.opacity = 0; this.pop = null; this.dock(true); }
  // While the map's panel is up, what is left of it at the bottom isn't there
  dock(on) { for (const f of this.page0?.fixed || []) if (f.key === "dock") f.e.style.visibility = on ? "" : "hidden"; }

  // Safari keeps at most 128 MB of decoded pictures, the tour's are a little more: those of the next step are made ready again
  rested(n) {
    const s = this.steps[n + 1]; if (!s) return;
    for (const x of [this.pages?.[s.page], this.pops?.[n + 1]]) for (const im of x?.e.querySelectorAll("img") || []) im.decode().catch(() => { /* then it is decoded when it is painted */ });
  }

  /* ---- Stage's "the page below" ---- */
  find(q) {
    const key = nameOf(q), { pop, page0 } = this;
    if (pop && key === pop.p.q) return pop.e;
    const mark = pop?.marks[key] || page0?.marks[key];
    return Array.isArray(mark) ? mark[0] : mark || null;
  }
  dishes() { return this.page0?.marks.dishes || []; }
  scrolls(e) { return !!e.closest(".t-long"); }
  top() { return this.y; }
  scrollNow(y) { this.y = y; if (this.page0) this.page0.long.style.transform = `translateY(${this.sat - y}px)`; }
  sheets() { return this.page0 ? [this.page0.long] : []; }
  maxY() { return this.page0 ? Math.max(0, this.page0.p.h * this.z - this.H0) : 0; }
  restY(s) { return Math.max(0, super.restY(s) - this.sat); }
  mode() { return this.dlg.dataset.mode || super.mode(); }
  shows() { return true; }
  click(s) {
    this.pop = this.pops[this.steps.indexOf(s)];
    this.pop?.e.classList.add("on");
    if (s.drag) this.dock(false);
  }
  tap(a, i) { this.show1(this.pop.changed[i], 1, 180); if (this.page0.changed[i]) this.show1(this.page0.changed[i], 1, 320); }
  async mapReady() { return !!this.page0?.marks.me && this.canMeet(this.matePos); }
  mateOn(on) { if (!on) this.mate.classList.remove("busy"); } // the figure on the map is always the tour's own
};

/* ---- For tour.js ---- */
// real: what app.js gives to the live tour. → { ui: the same for these pages, Stage, ready: true once the pictures are there, or false }
export function pictureTour(Stage, real) {
  const ui = {
    S: { tab: "" }, // "": the real page
    pics: null, stage: null,
    motion: real.motion, started: real.started, minutes: real.minutes, calm() {}, warm() {}, ahead() {},
    has: () => ({ places: true, dishes: true }),
    begin() {
      const back = real.pause();
      return (how) => { ui.show(""); back(how); };
    },
    show(page) { ui.S.tab = page; ui.stage.turn(page); },
    redraw() {}, open() {}, unpick() {},
    shut() { ui.stage.shut(); }, panel() {}, clean() { ui.stage.wipe(); },
  };
  const ready = Promise.race([load(lang, real.wearsSeason()), sleep(WAIT)]).then((pics) => { ui.pics = pics || null; return !!pics; }, (e) => { console.warn(e); return false; });
  return { ui, Stage: stageOf(Stage), ready };
}
