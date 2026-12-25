// The guided tour: a little green figure walks from one part of the site to the next, jumps on the real buttons, and a text
// box says what they are for. The page stays the real one. The tour lies over it in a dialog of its own, measures the
// elements it frames and clicks the buttons itself, so it can't be used by accident. app.js loads it when it is needed and
// hands over what it may use of the app (ui, see startTour). When it comes by itself: tour-due.js. Its look: tour.css.
// The figure, the way everything moves and all numbers were tuned by hand in a clickable reference: keep them.

import { lang, t as tx } from "./js/i18n.js";
import { isLimited, isReduced } from "./js/tour/motion.js";
import { tapsOutside } from "./js/tour/outside.js";
import { COUNT, countAbove, findMark, marked, needsInPopup, needsOnPage, nameOf, openBuilding, spot, stepsFor } from "./js/tour/steps.js";
import { boxHtml, languageHtml } from "./js/tour/welcome.js";

/* ==================== THE VALUES: tuned by hand, use them exactly ==================== */
const V = {
  walkSpeed: 750,        // px per second, desktop
  walkSpeedMap: 1100,     // px per second, desktop, in the steps on the map, where the ways are long
  walkSpeedPhone: 475,   // px per second, phone
  stepLength: 58,        // px, one step
  stepHeight: 11,        // px, how high each step bounces
  lean: 10,              // degrees he sways left and right
  dotGap: 26,            // px between the dots of his path
  dotsFade: 700,         // ms until the dots are gone
  jumpPause: 360,        // ms he waits before he jumps (the frame pulses)
  jumpTime: 440,         // ms
  jumpHeight: 60,        // px, 73% of it on phone
  squash: 30,            // % when he lands
  ringTime: 760,         // ms, the two rings of a click
  backTime: 460,         // ms, he jumps off the button again
  frameClose: 200,       // ms, the green frame closes into a circle around him
  frameOpen: 420,        // ms, it opens around the next spot
  popOpen: 460,          // ms, sheets and panels take 1.2 times as long, the pulled up map panel 1.5 times
  popClose: 360,         // ms
  pageOut: 200,          // ms, the page fades out before the next one is drawn
  pageIn: 420,           // ms, the next page fades in
  textTime: 420,         // ms, the text fades in
  s1Card: 100,           // ms, step 1: on the first library
  s1Live: 800,           // ms, step 1: on "Counted live"
  s1Scroll: 900,         // ms, step 1: scrolling down
  s4Menu: 700,           // ms, step 4: on the first dish
  s4Open: 300,           // ms, step 4: after the filters open
  s4Once: 1400,          // ms, step 4: after the first tap
  s4Twice: 1400,         // ms, step 4: after the second tap
  s5Map: 500,            // ms, step 5: on the map before he walks to the other one
  s5Scene: 1500,         // ms, step 5: the high five
  s5Size: 160,           // %, step 5: how big both get while they meet (half of the extra on phone)
  s5After: 500,          // ms, step 5: after the high five
  remindAfter: 5000,     // ms without a press until the reminder
};
/* The same tour with Reduce Motion: only short ways, no zoom, nothing tilts or turns. The pauses and all other times are those above */
const LESS = {
  walkIn: 40,            // px, so far before the next spot he appears. No way he goes while he can be seen is longer
  walkTime: 420,         // ms, for these last steps
  walkSteps: 3,          // steps
  figure: 200,           // ms, he fades out
  hopLength: 20,         // px, from next to the button onto it
  hopHeight: 20,         // px, also in the high five
  frameNear: 9,          // px, the frame closes the last bit around the next spot
  rise: 24,              // px, popups, sheets and cards come up while they fade in
  textSlide: 8,          // px, the lines of the text box
  ringFrom: 0.45,        // the rings of a click, 1: as big as they get in the other tour
  ringTo: 0.6,
  scrollTime: 700,       // ms, the page fades from one place to another instead of scrolling
  goodbye: 700,          // ms, step 5: the other one waves before he goes on
  cheer: 3000,           // ms, the two behind the end card
  paper: 2600,           // ms, the confetti
};

/* ==================== DRAWINGS ==================== */
const ARM = `<svg class="arm" viewBox="0 0 10 24" aria-hidden="true"><path d="M5 5v14" stroke="var(--fo)" stroke-width="9.500" stroke-linecap="round"/><path d="M5 5v14" stroke="var(--t-green)" stroke-width="4.800" stroke-linecap="round"/></svg>`;
const BODY = `<svg viewBox="0 0 38 56" aria-hidden="true"><path d="M19 22c-7 0-9 12-10 27 5 3 15 3 20 0-1-15-3-27-10-27z" fill="var(--t-green)" stroke="var(--fo)" stroke-width="2.500"/><circle cx="19" cy="13" r="9.500" fill="var(--t-green)" stroke="var(--fo)" stroke-width="2.500"/></svg>`;
const FIG = `<i class="sh"></i><div class="bd">${ARM}${ARM}${BODY}</div>`;
const STAR = "M0-9 2.600-2.900 9-2.500 4 1.700 5.700 8 0 4.500-5.700 8-4 1.700-9-2.500-2.600-2.900Z";

/* ==================== FINDING THINGS ON THE PAGE ==================== */
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const shown = (e) => !!e?.getClientRects().length;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// It has folded out, and the list has scrolled until all of it shows (or its top, if it is too high)
const cardShown = () => {
  const c = openBuilding()?.getBoundingClientRect(),
    list = findMark("buildings")?.getBoundingClientRect();
  return !!c && c.height > 120 && (c.bottom <= list.bottom + 2 || c.top <= list.top + 14);
};
const END = COUNT + 1,
  SHUT = COUNT + 2;
const isStep = (n) => n > 0 && n <= COUNT; // not the welcome card (0), the end card, or closed
// Something changes its size after the frame and he have arrived: how long they take to the new place at least, and how far he only glides
const GLIDE = 260, // ms
  TINY = 12; // px
const CALM = 200; // ms, until he stands upright when he is interrupted
const MAIN = ".t-go, .t-full"; // the button of the welcome and the end card that counts

/* ==================== MOTION HELPERS ==================== */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, p) => a + (b - a) * p;
const mixA = (a, b, p) => a.map((v, i) => mix(v, b[i], p));
const part = (p, a, b) => clamp((p - a) / (b - a));
const arc = (p) => Math.sin(p * Math.PI);
const even = (p) => p;
const out = (p) => 1 - (1 - p) ** 3,
  soft = (p) => 1 - (1 - p) ** 5;
const io = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
// The same for what the browser moves by itself (glide)
const IO = "cubic-bezier(.65,0,.35,1)",
  OUT = "cubic-bezier(.215,.61,.355,1)",
  SOFT = "cubic-bezier(.22,1,.36,1)",
  INN = "cubic-bezier(.55,.085,.68,.53)";
const el = (t, c, p) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (p) p.append(e);
  return e;
};
const same = (a, b) => a && b && a.every((v, i) => v === b[i]);
const near = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 0.5);
const wayTo = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
// A box with so many px more on each side
const around = ([x, y, w, h, r], by) => [x - by, y - by, w + 2 * by, h + 2 * by, r + by];

/* A box or a point on its way to a goal that may change meanwhile: it bends to the new one from the speed it has, so it never jumps */
class Follower {
  constructor(at) {
    this.snap(at);
  }
  // There at once
  snap(at) {
    this.v = [...at];
    this.goal = [...at];
    this.speed = at.map(() => 0);
    this.left = 0;
  }
  // The place itself has moved (the page scrolls): along with it at once, what is left of the way stays
  stick(goal) {
    this.v = goal.map((x, i) => x + this.v[i] - this.goal[i]);
    this.goal = [...goal];
  }
  to(goal, ms) {
    this.goal = [...goal];
    this.left = ms;
  }
  // So many ms further. A curve from here, with this speed, to a standstill at the goal
  go(dt) {
    const T = this.left;
    if (T <= 0) return;
    const s = Math.min(1, dt / T),
      e = 1 - s;
    this.left = Math.max(0, T - dt);
    this.v = this.v.map((x, i) => {
      const d = x - this.goal[i],
        v = this.speed[i] * T;
      this.speed[i] = (-6 * s * e * d + e * (1 - 3 * s) * v) / T;
      return this.goal[i] + (1 + 2 * s) * e * e * d + s * e * e * v;
    });
  }
}
// Where an element is laid out, without the movements (transform, translate) of anything around it. Only good to compare two of them
const laidOut = (e) => {
  let x = 0,
    y = 0;
  for (let p = e; p; p = p.offsetParent) {
    x += p.offsetLeft + (p === e ? 0 : p.clientLeft);
    y += p.offsetTop + (p === e ? 0 : p.clientTop);
  }
  return [x, y];
};
// How far everything around an element is scrolled, but for the page itself. end: up to this one
const scrolledIn = (e, end) => {
  let y = 0;
  for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
    y += p.scrollTop;
    if (p === end) break;
  }
  return y;
};

/* one little person: feet at x,y. hop up in px, rot in degrees, q squash 0..1, la/ra arm angles (0 = hidden, 180 = straight up).
   He is drawn twice as big and shown at half the size (tour.css), so he stays sharp when he grows. That is the 2 below */
class Person {
  constructor(parent) {
    this.e = el("div", "t-ptr", parent);
    this.e.innerHTML = `<div class="t-fig">${FIG}</div>`;
    this.bd = $(".bd", this.e);
    this.sh = $(".sh", this.e);
    this.arms = $$(".arm", this.e);
  }
  set({ x, y, hop = 0, rot = 0, q = 0, la = 0, ra = 0, o = 1, s = 1 }) {
    this.e.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    this.e.style.opacity = o;
    this.bd.style.transform = `translateY(${-2 * hop}px) rotate(${rot}deg) scale(${1 + 0.6 * q},${1 - q})`;
    const f = clamp(1 - hop / 140, 0.35);
    this.sh.style.transform = `scaleX(${f * (1 + 0.5 * Math.abs(Math.sin((rot * Math.PI) / 180)))})`;
    this.sh.style.opacity = f;
    [la, -ra].forEach((a, i) => {
      this.arms[i].style.opacity = a ? 1 : 0;
      if (a) this.arms[i].style.transform = `rotate(${a}deg)`;
    });
  }
}

/* ==================== STEP 5: THE HIGH FIVE ====================
   S.W is the tour's walker, S.M the one from the map (its feet: S.matePos), g the distance between them */
const highFive = (S, g) => {
  const u = S.u * S.k,
    h = S.less ? u : S.u,
    high = S.less ? LESS.hopHeight : 34 * h;
  let hit = 0;
  return S.move(V.s5Scene, even, (p) => {
    const [X, Y] = S.matePos;
    const up = io(part(p, 0.05, 0.24)) * (1 - io(part(p, 0.68, 0.84))),
      dip = arc(part(p, 0.14, 0.34)) * 0.2 + arc(part(p, 0.6, 0.72)) * 0.22,
      j = arc(part(p, 0.32, 0.62));
    const joy = p > 0.84 ? Math.abs(Math.sin(part(p, 0.84, 1) * Math.PI * 2)) * 9 * h : 0,
      arm = 130 * up,
      hop = j * high + joy,
      close = 0.5 * u * j;
    S.W({ x: X + g - close, y: Y, hop, rot: -3 * j, q: dip, la: arm, ra: joy ? 120 * arc(part(p, 0.84, 1)) : 0 });
    S.M({ x: X + close, y: Y, hop, rot: 3 * j, q: dip, ra: arm, la: joy ? 120 * arc(part(p, 0.84, 1)) : 0 });
    if (p > 0.45 && !hit) {
      hit = 1;
      if (p < 0.9) {
        S.spark(X + g / 2, Y - 34 * u - high, 0.6);
        S.ring(X + g / 2, Y - 34 * u - high);
      }
    }
  });
};

/* ==================== THE TOUR ==================== */
let uid = 0;
class Stage {
  constructor(ui, app, dlg) {
    this.ui = ui;
    this.app = app;
    this.dlg = dlg;
    this.ph = innerWidth <= 760;
    this.u = this.ph ? 1 : 50 / 38;
    this.live = new Set();
    this.quiet = this.atOnce = !!globalThis.tourAtOnce; // for scripts: each step is there at once, without its movements and pauses
    this.tok = 0;
    this.n = -1;
    this.steps = stepsFor(this.ph, ui.minutes);
    dlg.classList.toggle("t-phone", this.ph);
    this.W0 = dlg.clientWidth;
    this.H0 = dlg.clientHeight;
    this.k = 1;
    this.matePos = [0, 0];
    this.bigger = 1.6;
    this.root = el("div", "t-stage", dlg);
    const w = (this.world = el("div", "t-world", this.root));
    w.setAttribute("aria-hidden", "true");
    this.ground(w);
    this.mate = el("div", "t-mate", w);
    this.m = new Person(this.mate);
    this.veil = el("div", "t-veil", w);
    this.dim = this.canvas("t-dim", w, this.W0, this.H0);
    this.fl = el("div", "t-flash", w);
    this.dot = el("div", "t-dot", w);
    el("i", "", this.dot);
    this.w = new Person(w);
    this.X = null;
    this.xo = 0;
    this.dk = 0;
    this.fx = el("div", "t-fx", w);
    this.ov = el("div", "t-over", this.root);
    this.hit = el("button", "t-hit", this.root);
    this.hit.type = "button";
    this.hit.dataset.a = "hit";
    this.hit.hidden = true;
    this.hud = el("div", "t-hud", this.root);
    this.F = [0, 0, this.W0, this.H0, 0];
    this.ring1 = 0;
    this.draw = 1;
    this.G = null;
    this.see = this.seeG = 1; // how clear the frame (F) and the second one (G) are
    this.dimA = 0;
    this.way = []; // the dots of his way: [x, y, opacity]
    this.clock = 0; // ms, runs with the frames
    this.aims = {}; // where the frame (F), the second one (G), he (X) and the figure on the map (M) are going or stand, see aim()
    this.act = {}; // how he moves: hop, rot
    this.body = {}; // how he is drawn: the same with q, la, ra
    this.feet = new Follower([0]); // his steps when he goes along with a frame, a whole number: both feet are on the ground
    this.colour();
    this.pose();
    this.paint();
    this.beat = this.beat.bind(this);
    this.raf = requestAnimationFrame(this.beat);
  }
  // This stage is over (the window was turned, or the tour ends): nothing of it moves any more
  stop() {
    this.tok++;
    this.finish();
    cancelAnimationFrame(this.raf);
  }
  /* --- what has to be drawn at each step is drawn on canvases: that costs the page below nothing --- */
  canvas(cls, parent, w, h) {
    const c = el("canvas", cls, parent);
    return this.sizeOf({ c, g: c.getContext("2d") }, w, h);
  }
  // A canvas of this size. It is empty afterwards
  sizeOf(q, w, h) {
    const { c, g } = q,
      k = Math.min(devicePixelRatio || 1, 2);
    c.width = Math.round(w * k);
    c.height = Math.round(h * k);
    Object.assign(c.style, { width: `${w}px`, height: `${h}px` });
    g.scale(k, k);
    g.lineCap = "round";
    return Object.assign(q, { w, h });
  }
  // Which tour runs, for the next step: the switch and the settings may have changed. less: the one for Reduce Motion. Each kind of
  // movement has one place that knows how it looks in both
  decide() {
    this.less = isReduced({ all: this.app.all, ...this.ui.motion() });
    this.dlg.classList.toggle("t-less", this.less);
    this.ui.calm(this.less);
    if (this.less) this.draw = 1;
    else this.see = 1;
  }

  /* --- the page below. js/tour/pictures.js puts pictures of the pages in its place and changes only what is in this part --- */
  // The first layer, below everything of the tour
  ground() {}
  // The window got a little higher or lower
  sized() {}
  // Step n is done and is being read
  rested() {}
  find(q) {
    return findMark(q);
  }
  // The first of these spots that isn't there: then the step is left out
  missing(spots) {
    return spots.map((q) => (shown(this.find(q)) ? null : nameOf(q))).find(Boolean);
  }
  dishes() {
    return marked("dish");
  }
  // Does it scroll along with the page?
  scrolls(e) {
    return !e.closest(".nav, dialog, #dmenu, #mv, #bsheet:not(.page)");
  }
  top() {
    return scrollY;
  }
  scrollNow(y) {
    scrollTo({ top: y, behavior: "instant" });
  }
  // What scrolls, to fade it
  sheets() {
    return $$("#hero, #main, #foot");
  }
  maxY() {
    return document.documentElement.scrollHeight - innerHeight;
  }
  mode() {
    return document.documentElement.dataset.mode;
  }
  // The page of a step can be seen
  shows(s) {
    return s.page !== "map" || $("#mv.ready") || !$("#mload .meter");
  }
  // The click on the real button b
  click(s, b) {
    if (s.pop.k === "expand") this.unfold(b);
    else if (s.pop.q === "place-sheet") this.openLink($("a[href^='#']", b));
    else b?.click();
  }
  openLink(a) {
    if (a) this.ui.open(a);
  }
  // Step 4: one more tap on a dish type
  tap(a) {
    this.find(a.q)?.click();
    if (this.less) this.glide($("#res"), { opacity: [0, 1] }, 320);
  }

  /* --- one clock for everything, so pressing Next early can finish every running movement at once --- */
  beat(now) {
    this.raf = requestAnimationFrame(this.beat);
    const dt = clamp(now - (this.then ?? now), 0, 50);
    this.then = now;
    this.clock += dt;
    // ten times a second is enough while he stands still
    const still = (!this.live.size || this.waits) && !this.look && !Object.values(this.aims).some((a) => a.at.left > 0);
    if (!still || !(this.beats = ((this.beats || 0) + 1) % 6)) this.track(dt); // measured before anything is moved in this frame
    if (this.calming) this.pose(this.act.hop, this.act.rot);
    for (const o of [...this.live]) o.step?.(now);
    if (this.stale) this.drawDim();
  }
  // stays: when something else begins it stops where it is, instead of going to its end at once
  tw(ms, ease, fn, delay = 0, stays = false) {
    return new Promise((res) => {
      let last = performance.now();
      const o = {
        t: -delay,
        end: (cut) => {
          this.live.delete(o);
          if (!(stays && cut === true)) fn(1);
          res();
        },
        step: (now) => {
          if (!this.live.has(o)) return;
          o.t += clamp(now - last, 0, 50);
          last = Math.max(last, now);
          if (o.t >= ms) o.end();
          else if (o.t > 0) fn(ease(o.t / ms));
        },
      };
      this.live.add(o);
      if (this.quiet || (ms <= 0 && delay <= 0)) o.end();
      else fn(ease(0));
    });
  }
  // For the frame and the figures: they go on from where they are
  move(ms, ease, fn) {
    return this.tw(ms, ease, fn, 0, true);
  }
  // The same for an element that only moves or fades: the browser does it by itself, so it goes on while the page is busy. frames:
  // the keyframes (transform, translate, opacity). Afterwards the element is as its style says, so that has to be the end of it
  glide(e, frames, ms, easing = IO, delay = 0) {
    if (this.quiet || ms + delay <= 0) return Promise.resolve();
    return new Promise((res) => {
      const a = e.animate(frames, { duration: ms, easing, delay, fill: "both" }),
        o = {
          end: () => {
            if (!this.live.delete(o)) return;
            a.cancel();
            res();
          },
        };
      this.live.add(o);
      a.onfinish = o.end;
    });
  }
  // An element that goes, the way its frames say, and is removed
  async leave(e, frames, ms, easing) {
    await this.glide(e, frames, ms, easing);
    e.remove();
  }
  wait(ms) {
    return this.tw(ms, even, () => {});
  }
  finish() {
    for (const o of [...this.live]) o.end(!this.quiet);
  }
  paint() {
    this.stale = true;
  }
  // Everything outside the frame gets darker: a sheet over the window with one hole for the frame and one for the second spot,
  // the rings around them and the dots of his way
  drawDim() {
    this.stale = false;
    const { g, w, h } = this.dim,
      { shade, ring, way } = this.ink;
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, w, h);
    if (this.dimA > 0) {
      g.globalAlpha = this.dimA;
      g.fillStyle = shade;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "destination-out";
      for (const [b, clear] of [[this.F, this.see], [this.G, this.seeG]]) {
        g.globalAlpha = clear;
        if (b && clear > 0 && this.outline(b)) g.fill();
      }
      g.globalCompositeOperation = "source-over";
    }
    g.fillStyle = way;
    for (const [x, y, o] of this.way) {
      if (o <= 0) continue;
      g.globalAlpha = o;
      g.beginPath();
      g.arc(x, y, this.ph ? 3 : 4.2, 0, 2 * Math.PI);
      g.fill();
    }
    g.strokeStyle = ring;
    g.lineWidth = 3;
    g.lineCap = "butt";
    if (this.draw > 0.001 && this.ring1 * this.see > 0) {
      const long = this.outline(this.F, 1.5);
      g.globalAlpha = this.ring1 * this.see;
      if (this.draw < 1) g.setLineDash([this.draw * long, long * 1.1]);
      if (long) g.stroke();
      g.setLineDash([]);
    }
    g.globalAlpha = this.seeG;
    if (this.G && this.outline(this.G, 1.5)) g.stroke();
    g.globalAlpha = 1;
  }
  // The path around a box with round corners, x px inside it. Gives its length, 0 if nothing is left of it
  outline([l, t, w, h, r], x = 0) {
    const { g } = this.dim;
    (l += x), (t += x), (w -= 2 * x), (h -= 2 * x);
    if (w <= 0 || h <= 0) return 0;
    r = clamp(r - x, 0, Math.min(w, h) / 2);
    g.beginPath();
    g.moveTo(l + r, t);
    g.arcTo(l + w, t, l + w, t + h, r);
    g.arcTo(l + w, t + h, l, t + h, r);
    g.arcTo(l, t + h, l, t, r);
    g.arcTo(l, t, l + w, t, r);
    g.closePath();
    return 2 * (w + h) - (8 - 2 * Math.PI) * r;
  }
  colour() {
    const now = getComputedStyle(this.dlg),
      ink = (name) => now.getPropertyValue(name).trim();
    this.ink = { shade: ink("--t-dim"), ring: ink("--accent"), way: ink("--text"), spark: ink("--t-spark"), white: ink("--t-white"), star: ink("--t-c2"), line: ink("--t-ink"), paper: [1, 2, 3, 4, 5].map((i) => ink(`--t-c${i}`)) };
    this.dimMax = this.mode() === "light" ? 0.6 : 0.68;
    this.stale = true;
  }

  /* --- where things are: [left, top, width, height, radius] of a spot in the window --- */
  // While the page scrolls, where it will be when it has arrived. seen: how far it was scrolled and how big it was, for track()
  measure(s) {
    const L = s.q.map((q) => this.find(q)).filter(shown);
    if (!L.length) return null;
    const R = L.map((e) => this.rectOf(e)),
      side = (k, f) => f(...R.map((r) => r[k]));
    const onPage = this.scrolls(L[0]),
      dy = this.goal != null && onPage ? this.top() - this.goal : 0;
    const [l, t, r, b] = s.pad,
      x = side("left", Math.min) - l,
      y = side("top", Math.min) - t,
      w = side("right", Math.max) + r - x,
      h = side("bottom", Math.max) + b - y;
    s.seen = { top: scrolledIn(L[0]) + (onPage ? (this.goal ?? this.top()) : 0), size: [w, h] };
    return [x, y + dy, w, h, s.r];
  }
  // Where an element is. In a popup that opens or closes: where it will be then, at the size it has now
  rectOf(e) {
    const m = this.moving;
    if (!m?.box.contains(e) || !e.offsetParent && e !== m.box) return e.getBoundingClientRect();
    const [x0, y0] = laidOut(m.box),
      at = m.at || m.box.getBoundingClientRect(); // a list stays where it is, only its rows move
    let left = at.left,
      top = at.top,
      w = e.offsetWidth,
      h = e.offsetHeight;
    if (e === m.box) {
      left += x0 - m.x0;
      top += y0 - m.y0;
      w += at.width - m.w; // the browser rounds offsetWidth
      h += at.height - m.h;
    } else {
      const [x, y] = laidOut(e);
      left += x - x0;
      top += y - y0 - scrolledIn(e, m.box);
    }
    top += m.by;
    return { left, top, right: left + w, bottom: top + h };
  }
  // From here on the popup, or the rows of the list, aren't where they seem to be. by: so far below its open place it ends
  moves(box, rows, by = 0) {
    const [x0, y0] = laidOut(box);
    return (this.moving = { box, by, x0, y0, w: box.offsetWidth, h: box.offsetHeight, at: rows ? null : box.getBoundingClientRect() });
  }
  box(s) {
    if (s.map) return this.mapBox(s);
    const b = this.measure(s);
    if (b) s.last = this.cut(b);
    return s.last || [this.W0 / 2 - 20, this.H0 / 2 - 20, 40, 40, 20];
  }
  // The part of the map between the text box, the panel and the edges
  mapBox(s) {
    const panel = this.find("panel")?.getBoundingClientRect(),
      tab = this.find("handle")?.getBoundingClientRect(),
      nav = 74;
    if (!this.ph) {
      const x = panel?.width ? panel.right + 8 : 12;
      return [x, nav, this.W0 - 12 - x, this.H0 - 12 - nav, s.r];
    }
    const y = Math.max(262, (this.cb?.[1] || 0) + (this.cb?.[3] || 0) + 12),
      end = tab?.width ? tab.top - 13 : this.H0 - 86;
    return [6, y, this.W0 - 12, Math.max(80, end - y), s.r];
  }
  // A frame ends at the edge of the window, and where the text box begins
  cut([x, y, w, h, r]) {
    const x2 = Math.min(x + w, this.W0 - 4),
      y2 = Math.min(y + h, this.H0 - 4),
      c = this.cb;
    x = Math.max(4, x);
    y = Math.max(4, y);
    const b = [x, y, Math.max(0, x2 - x), Math.max(0, y2 - y), r],
      gap = this.ph ? 5 : 8;
    if (!c) return b;
    if (c[0] >= x2 || c[0] + c[2] <= x || c[1] >= y2 || c[1] + c[3] <= y) return b;
    const parts = [
      [x, y, b[2], c[1] - gap - y],
      [x, c[1] + c[3] + gap, b[2], y2 - c[1] - c[3] - gap],
      [x, y, c[0] - gap - x, b[3]],
      [c[0] + c[2] + gap, y, x2 - c[0] - c[2] - gap, b[3]],
    ];
    const best = parts.filter((p) => p[2] > 30 && p[3] > 30).sort((p, q) => q[2] * q[3] - p[2] * p[3])[0];
    return best ? [...best, r] : b;
  }
  /* The frame, the second one and he go to places that are measured again in each frame. While they move, a change bends their way and they
     arrive on time. Once they have arrived (fs, gs: the spot, xs: his place on it) they go along with it. All of them get the same
     measured size at the same moment and take the same time, so they stay together. When the page scrolls they stick to it */
  // name: F, G, X or M. get: where that is now. s: its spot. ms: until it is there
  aim(name, get, s, ms) {
    const at = new Follower(get());
    return (this.aims[name] = { get, s, at, until: this.clock + ms, seen: s?.seen });
  }
  track(dt, atOnce = this.quiet) {
    this.look = false;
    const changed = new Map();
    let ms = GLIDE;
    for (const a of Object.values(this.aims)) {
      const goal = a.get(),
        was = a.seen,
        now = (a.seen = a.s?.seen);
      ms = Math.max(ms, a.until - this.clock);
      if (atOnce) a.at.snap(goal);
      else if (was && now && was.top !== now.top && near(was.size, now.size)) a.at.stick(goal);
      else if (goal.some((v, i) => Math.abs(v - a.at.goal[i]) > 0.01)) changed.set(a, goal);
    }
    const { F, G, X, M } = this.aims;
    if (this.xs && changed.has(X)) ms = this.along(X, changed, ms);
    for (const [a, goal] of changed) a.at.to(goal, ms);
    for (const a of [...Object.values(this.aims), { at: this.feet }]) a.at.go(dt);
    if (M) this.matePos = M.at.v;
    if (this.fs && F && !same(F.at.v, this.F)) {
      this.F = F.at.v;
      this.paint();
    }
    if (this.gs && G && this.G && !same(G.at.v, this.G)) {
      this.G = G.at.v;
      this.paint();
    }
    if (this.xs && this.aims.X && !same(X.at.v, this.X)) {
      this.X = X.at.v;
      const p = this.feet.v[0] * Math.PI;
      this.pose(Math.abs(Math.sin(p)) * V.stepHeight, Math.sin(p) * V.lean);
    }
    if (!this.hit.hidden && (!this.live.size || this.waits)) this.place(this.hit, this.box(this.cs.b));
  }
  // He goes along with the frame: a little way he glides, a longer one takes some steps. With Reduce Motion he comes in again there if
  // it is far. Gives the time both take
  along(X, changed, ms) {
    const d = wayTo(X.at.v, changed.get(X)),
      s = this.feet;
    if (this.less && d > LESS.walkIn) {
      changed.delete(X);
      this.walk(X.get, X.s);
      return ms;
    }
    if (d > TINY) {
      ms = Math.max(ms, this.walkMs(d));
      s.to([Math.ceil(s.v[0] - 0.01 + Math.max(s.left ? 1 : 2, Math.round(d / this.stepLength())))], ms);
    } else if (s.left) s.to(s.goal, ms);
    return ms;
  }
  // The window has changed: they are there at once
  follow() {
    this.track(0, true);
  }
  place(e, b) {
    const s = `${b[0]}|${b[1]}|${b[2]}|${b[3]}`;
    if (e.at === s) return;
    e.at = s;
    Object.assign(e.style, { left: `${b[0]}px`, top: `${b[1]}px`, width: `${b[2]}px`, height: `${b[3]}px` });
  }

  /* --- the walker. X = where his feet are --- */
  W(o) {
    this.X = [o.x, o.y];
    this.shape(o);
  }
  // The map's own figure is smaller than the tour's on a desktop: it grows while the two come together. With Reduce Motion it stays as
  // it is, and the tour's comes in as small as that
  M(o) {
    const [x, y] = this.matePos,
      size = this.less ? 1 / this.u : mix(1 / this.u, this.bigger, part(this.k, 1, this.bigger));
    this.mateDoes = o;
    this.m.set({ x, y, ...o, s: (o.s || 1) * size });
  }
  pose(hop = 0, rot = 0) {
    const w = this.wave;
    this.act = { hop, rot };
    this.shape({ hop: hop + (w?.hop || 0), rot, q: (this.dk * V.squash) / 100, la: w?.la, ra: w?.ra });
  }
  // Draws him. calming: what is left of a movement that was interrupted
  shape({ hop = 0, rot = 0, q = 0, la = 0, ra = 0 }) {
    const c = this.calming,
      left = c ? 1 - io(clamp((this.clock - c.since) / CALM)) : 0;
    this.body = { hop, rot, q, la, ra };
    if (c) for (const key of Object.keys(this.body)) this.body[key] += c[key] * left;
    if (!left) this.calming = null;
    this.w.set({ x: this.X?.[0] || 0, y: this.X?.[1] || 0, ...this.body, o: this.X ? this.xo : 0, s: this.k });
  }
  // Something else begins: the frame and he stay where they are, he comes down to the ground, the dots fade, and the other one is the map's own again
  halt() {
    this.fs = this.gs = this.xs = this.does = this.wave = null;
    this.aims = {};
    this.feet.snap([0]);
    this.dk = 0;
    this.calming = !this.quiet && Object.values(this.body).some((v) => Math.abs(v) > 0.01) ? { ...this.body, since: this.clock } : null;
    this.pose();
    const ds = this.way.map((q) => [q, q[2]]);
    if (ds.length)
      this.tw(CALM, even, (p) => {
        for (const [q, o] of ds) q[2] = o * (1 - p);
        this.paint();
      });
    this.shrink();
  }
  // Both as big as they were before they met
  shrink() {
    const big = this.k,
      does = this.mateDoes || {},
      [x0, y0] = this.matePos;
    if ((this.less || big === 1) && !Object.keys(does).length) return this.mateOn(false);
    return this.move(CALM, out, (p) => {
      const left = 1 - p,
        part0 = (key) => (does[key] || 0) * left;
      if (!this.less) this.k = mix(big, 1, p);
      this.M(p === 1 ? {} : { x: x0 + ((does.x ?? x0) - x0) * left, y: y0, hop: part0("hop"), rot: part0("rot"), q: part0("q"), la: part0("la"), ra: part0("ra") });
      this.pose(this.act.hop, this.act.rot);
      if (p === 1) this.mateOn(false);
    });
  }
  curve(a, b, amt) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      d = Math.hypot(dx, dy) || 1,
      o = Math.min(amt, d * 0.18),
      mx = (a[0] + b[0]) / 2 + (dy / d) * o,
      my = (a[1] + b[1]) / 2 - (Math.abs(dx) / d) * o;
    return (p) => [(1 - p) ** 2 * a[0] + 2 * p * (1 - p) * mx + p * p * b[0], (1 - p) ** 2 * a[1] + 2 * p * (1 - p) * my + p * p * b[1]];
  }
  // He goes to get(), a place on spot s, in so many ms. fn(p, to) moves him, to: where that is by now. Then he stays with it
  async heads(get, s, ms, ease, fn) {
    const k = this.tok,
      mine = (this.does = {}); // what he does now. Another way that begins takes over
    this.xs = null;
    const { at } = this.aim("X", get, s, ms);
    await this.move(ms, ease, (p) => this.does === mine && fn(p, at.v));
    if (k !== this.tok || this.does !== mine) return;
    this.feet.snap([0]);
    this.xs = get;
  }
  leap(get, s, ms = V.jumpTime, h = V.jumpHeight * (this.ph ? 0.73 : 1)) {
    const to = get();
    if (this.less) {
      if (this.tooFar(to)) return this.walk(get, s);
      h = Math.min(h, LESS.hopHeight);
    }
    const a = this.X ? [...this.X] : [to[0], to[1] - 140],
      o = this.xo;
    return this.heads(get, s, ms, even, (p, at) => {
      this.X = mixA(a, at, io(p));
      this.xo = mix(o, 1, clamp(p * 4));
      this.pose(arc(p) * h);
    });
  }
  fade() {
    const o = this.xo;
    return this.tw(260, out, (p) => {
      this.xo = o * (1 - p);
      if (p === 1) this.X = null;
      this.pose();
    });
  }
  // each: what goes along with him, p: how much of the way he has gone. small: how big he is with Reduce Motion (the high five)
  async walk(get, s, each = () => {}, small = 1) {
    if (this.less) return this.comeIn(get, s, small);
    const k = this.tok,
      x0 = [...this.X],
      to = get(),
      d = wayTo(x0, to),
      n = Math.max(2, Math.round(d / this.stepLength())),
      J = Math.max(2, Math.round(d / V.dotGap));
    const ds = (this.way = this.dots(this.curve(x0, to, 120), J));
    await this.heads(
      get,
      s,
      this.walkMs(d),
      (p) => p * p * (3 - 2 * p),
      (p, at) => {
        const c = this.curve(x0, at, 120);
        this.X = c(p);
        const e = p < 1 ? 1 : 0;
        this.pose(Math.abs(Math.sin(p * n * Math.PI)) * V.stepHeight * e, Math.sin(p * n * Math.PI) * V.lean * e);
        ds.forEach((q, i) => {
          [q[0], q[1]] = c((i + 0.5) / J);
          q[2] = (i + 0.5) / J < p ? 0.95 : 0;
        });
        this.paint();
        each(p);
      },
    );
    if (k === this.tok) this.dotsOut(ds);
  }
  // The dots of a way c(0) to c(1), not to be seen yet; and how they go again
  dots(c, n) {
    return [...Array(n)].map((_, i) => [...c((i + 0.5) / n), 0]);
  }
  dotsOut(ds) {
    this.tw(V.dotsFade, even, (p) => {
      ds.forEach((q, i) => (q[2] = 0.95 * clamp(1 - (p * 2 - i / ds.length))));
      if (p === 1 && this.way === ds) this.way = [];
      this.paint();
    });
  }
  /* Reduce Motion: he fades out where he is, the dots show his way, and he comes in for its last steps */
  tooFar(to) {
    return !this.X || !this.xo || wayTo(this.X, to) > LESS.walkIn + 1;
  }
  vanish() {
    if (!this.X || !this.xo) return null;
    const o = this.xo;
    this.last = [...this.X];
    return this.move(LESS.figure, even, (p) => {
      this.xo = o * (1 - p);
      this.pose();
    });
  }
  // Where his last steps to a spot begin: on the side he comes from, more beside it than above or below, and inside the window
  lastSteps(from, to) {
    let dx = from ? to[0] - from[0] : 1,
      dy = from ? (to[1] - from[1]) * 0.3 : 0;
    if (Math.abs(dx) < 1) dx = to[0] < this.W0 / 2 ? -1 : 1;
    const d = Math.hypot(dx, dy) / LESS.walkIn,
      x = to[0] - dx / d;
    return [x < 24 || x > this.W0 - 24 ? to[0] + dx / d : x, to[1] - dy / d];
  }
  async comeIn(get, s, size) {
    const k = this.tok,
      mine = (this.does = {});
    this.xs = null;
    await this.vanish();
    if (k !== this.tok || this.does !== mine) return;
    const from = this.last,
      to = get(),
      a = this.lastSteps(from, to),
      d = from ? wayTo(from, to) : 0,
      n = Math.round(d / V.dotGap),
      ds = (this.way = d > LESS.walkIn ? this.dots(this.curve(from, to, 120), n) : []);
    this.last = null;
    this.k = size;
    await this.heads(get, s, LESS.walkTime, even, (p, at) => {
      const e = p < 1 ? 1 : 0,
        c = ds.length && this.curve(from, at, 120);
      this.X = [mix(a[0] + at[0] - to[0], at[0], p), mix(a[1] + at[1] - to[1], at[1], p)];
      this.xo = clamp(p * 2.5);
      this.pose(Math.abs(Math.sin(p * LESS.walkSteps * Math.PI)) * V.stepHeight * e, Math.sin(p * LESS.walkSteps * Math.PI) * V.lean * e);
      ds.forEach((q, i) => {
        [q[0], q[1]] = c((i + 0.5) / n);
        q[2] = 0.95 * this.xo;
      });
      this.paint();
    });
    if (k === this.tok) this.dotsOut(ds);
  }
  // Next to a point he jumps on, so close that a small hop is enough
  nextTo([x, y]) {
    return [x + (x > this.W0 / 2 ? -1 : 1) * LESS.hopLength, y];
  }
  // As high as he can stand without his head leaving the window
  low([x, y]) {
    return [x, Math.max(y, this.ph ? 50 : 66)];
  }
  // The point he jumps on, and the one where he closes it
  mid(q) {
    const b = this.box(spot(q, 0, 0));
    return [b[0] + b[2] / 2, b[1] + b[3] / 2];
  }
  tp(s) {
    if (s.tp) return this.mid(s.tp);
    const b = this.box(s.b);
    return [b[0] + b[2] / 2, b[1] + b[3] / 2];
  }
  stand(to) {
    const s = this.cs,
      b = this.box(to),
      tall = this.ph ? 56 : 74,
      t = s?.pop && to === s.s ? this.tp(s)[0] : null;
    const c = this.ph && this.cb,
      under = c && c[1] < b[1] && b[1] - c[1] - c[3] < tall - 12;
    if (under && b[1] > tall) return [b[0] + b[2] - 34, b[1] + b[3] - 4]; // no room for him between the text box and the frame: on its lower line, inside
    if (s?.pre?.st && to === s.pre.s) return s.pre.st(b);
    if (s?.end && to === s.s) return s.end(b);
    if (b[1] < tall && b[0] > 40) return [b[0] - 26, b[1] + b[3]];
    return [b[2] < 100 ? b[0] + b[2] / 2 : t !== null && t > b[0] + b[2] / 2 + 2 ? b[0] + 34 : b[0] + b[2] - 34, Math.max(b[1] + 2, tall)];
  }
  // Where he stops at a spot. With Reduce Motion right next to the button he is about to press
  arrive(to) {
    const s = this.cs;
    return this.less && this.want && s?.pop && to === s.b ? this.nextTo(this.low(this.tp(s))) : this.stand(to);
  }
  chip(a) {
    const b = this.box((a.spot ??= spot(a.q, 0, 16)));
    return { b, p: [this.less ? b[0] + b[2] - 16 : b[0] + b[2] * 0.54, b[1] + b[3] * 0.68] };
  }
  beside(a) {
    const { b } = this.chip(a);
    return [b[0] + b[2] + (this.less ? 18 : this.ph ? 26 : 34), b[1] + b[3] + 2];
  }

  /* --- the green frame, with him walking to the next one. there: the page that has it is drawn --- */
  // The frame goes to a spot in so many ms. fn(p, box): how it looks on the way, box: the spot by now. Then it stays with it
  async frameTo(to, ms, ease, fn) {
    const k = this.tok;
    this.fs = null;
    const { at } = this.aim("F", () => this.box(to), to, ms);
    await this.move(ms, ease, (p) => {
      this.F = fn(p, at.v);
      this.paint();
    });
    if (k === this.tok) this.fs = to;
  }
  async frame(to, there) {
    const k = this.tok,
      place = () => this.arrive(to);
    this.fs = this.xs = null;
    if (this.less) return this.swap(to, there);
    const a = [...this.F],
      drawn = this.draw;
    if (!this.X || !this.xo) {
      await there;
      if (k !== this.tok) return;
      const from = a[2] >= this.W0 ? 0 : drawn;
      this.X = null;
      this.leap(place, to, 620, 0);
      await this.frameTo(to, 650, io, (p, box) => {
        this.draw = mix(from, 1, p);
        return mixA(a, box, p);
      });
    } else {
      const R = this.ph ? 38 : 50,
        lamp = () => [this.X[0] - R, this.X[1] - (this.ph ? 26 : 34) - R, 2 * R, 2 * R, R],
        l0 = lamp(),
        o0 = this.xo;
      await Promise.all([
        there,
        this.move(V.frameClose, io, (p) => {
          this.xo = mix(o0, 1, p);
          this.pose();
          this.draw = drawn * (1 - p);
          this.F = mixA(a, l0, p);
          this.paint();
        }),
      ]);
      if (k !== this.tok) return;
      await this.walk(place, to, () => {
        this.F = lamp();
      });
      if (k !== this.tok) return;
      const l1 = lamp();
      await this.frameTo(to, V.frameOpen, io, (p, box) => {
        this.draw = p;
        return mixA(l1, box, p);
      });
    }
  }
  // The button in the frame was pressed: if the frame was still on its way to this spot, it gets there meanwhile
  finishFrame(to) {
    const a = [...this.F];
    this.see = 1;
    return this.frameTo(to, near(a, this.box(to)) ? 0 : V.frameClose, out, (p, box) => mixA(a, box, p));
  }
  // Reduce Motion: it fades out where it is, he comes in at the next spot, and there it closes the last bit around that. there: what has
  // to happen before; place, on: where he goes and the spot that is on, if it isn't beside the frame
  async swap(to, there, place = () => this.arrive(to), on = to) {
    const k = this.tok,
      was = this.F[2] >= this.W0 ? 0 : this.see;
    this.see = was;
    await Promise.all([
      there,
      this.fading,
      this.vanish(),
      was &&
        this.move(V.frameClose, even, (p) => {
          this.see = was * (1 - p);
          this.paint();
        }),
    ]);
    if (k !== this.tok) return;
    await this.walk(place, on);
    if (k !== this.tok) return;
    await this.frameTo(to, V.frameOpen, out, (p, box) => {
      this.see = p;
      return around(box, LESS.frameNear * (1 - p));
    });
  }
  /* the frame grows from the button to the popup while he jumps off */
  async grow(to, s) {
    this.fs = this.xs = null;
    const a = [...this.F],
      x = [...this.X],
      chip = to === s.s && s.acts?.[0], // he goes next to what he taps first
      place = chip ? () => this.beside(chip) : () => this.arrive(to),
      h = s.drag ? 0 : V.jumpHeight * 0.73,
      ms = s.drag ? this.popMs(s) : V.backTime;
    if (chip) this.chip(chip);
    const on = chip ? chip.spot : to;
    if (this.less) {
      // the list on the map still scrolls to the card that folds out: measured after that
      const folds = s.pop.k === "expand" && to === s.s;
      return this.swap(to, folds ? this.steady(s.pop.q, cardShown) : null, place, on);
    }
    await Promise.all([
      this.heads(place, on, ms, io, (p, at) => {
        this.X = mixA(x, at, p);
        this.pose(arc(p) * h);
      }),
      this.frameTo(to, ms, io, (p, box) => mixA(a, box, p)),
    ]);
  }
  // The second frame goes to a box, and stays on its spot s
  async gTo(b, s) {
    this.gs = null;
    const k = this.tok,
      a = this.G ? [...this.G] : [b[0] + b[2] / 2, b[1] + b[3] / 2, 0, 0, b[4]],
      ms = this.less ? 320 : 480;
    if (this.less && this.G)
      await this.tw(160, even, (p) => {
        this.seeG = 1 - p;
        this.paint();
      });
    if (k !== this.tok) return;
    const { at } = this.aim("G", s ? () => this.box(s) : () => b, s, ms);
    await this.move(ms, this.less ? out : io, (p) => {
      if (this.less) this.seeG = p;
      this.G = this.less ? around(at.v, LESS.frameNear * (1 - p)) : mixA(a, at.v, p);
      this.paint();
    });
    if (k === this.tok && s) this.gs = s;
  }

  /* --- from one page to the next: it fades out, the app draws the next one while nobody sees it, and that fades in --- */
  // change: draws the new page. There: it is drawn. Done: it has faded in. ready: what to wait for before it is shown
  slide(change, ready = () => null) {
    const v = this.veil,
      k = this.tok;
    if (this.quiet) {
      change();
      return { there: Promise.resolve(), done: Promise.resolve() };
    }
    const from = +v.style.opacity || 0;
    v.style.opacity = 1;
    const there = this.glide(v, { opacity: [from, 1] }, V.pageOut, "linear").then(async () => {
      change();
      await this.frames(2);
      await ready();
    });
    const done = there.then(() => {
      if (k !== this.tok && this.veiled !== there) return null; // the next page is already on its way
      v.style.opacity = 0;
      return this.glide(v, { opacity: [1, 0] }, V.pageIn, OUT);
    });
    this.veiled = there;
    return { there, done };
  }
  // Until the browser has drawn n times
  async frames(n) {
    for (let i = 0; i < n && !document.hidden; i++) await new Promise((ok) => requestAnimationFrame(ok));
  }
  // The app draws the page; then to where on it this step begins. A popup that is still open closes with it
  page(s) {
    const from = this.ui.S.tab,
      first = !this.app.drawn;
    this.app.drawn = true;
    if (from === s.page) {
      if (first) {
        this.ui.redraw();
        this.arrange(s);
      }
      return { there: null, done: null };
    }
    return this.slide(
      () => {
        this.gone();
        this.ui.show(s.page);
        this.arrange(s);
      },
      () => this.until(() => this.shows(s), 1200),
    );
  }
  // Waits until ok() is true, but not longer than so many ms
  async until(ok, ms) {
    for (const end = performance.now() + ms; performance.now() < end && !ok();) await sleep(50);
  }
  arrange(s) {
    if (s.page === "map") {
      if (this.ph) this.ui.panel(false);
      else for (const x of this.steps) x?.b?.q[0].choose?.();
      return;
    }
    this.goal = null;
    this.scrollNow(this.restY(s));
    this.scrollNow(this.yFor(s.pre?.s || s.b, s));
  }
  restY(s) {
    const e = s.rest && this.find(s.rest[0]);
    return e ? clamp(this.top() + e.getBoundingClientRect().top - s.rest[1], 0, this.maxY()) : 0;
  }
  // The page's place for this step, scrolled further if the spot wouldn't be in sight there
  yFor(to, s) {
    const b = this.measure(to),
      rest = this.restY(s);
    if (!b || !s.rest || to.q[0] === s.rest[0]) return rest;
    const y = b[1] + this.top() - rest,
      low = this.ph && this.cd?.key === "sheet" ? this.cb[1] - 5 : this.H0 - 8;
    return clamp(rest + clamp(y + b[3] - low, 0, Math.max(0, y - 72)), 0, this.maxY());
  }
  // Step 1: far enough down that the first place without a count is just above the text box
  yEnd(to) {
    const b = this.measure(to),
      low = this.ph ? this.cb[1] - 10 : this.H0 - 19;
    return b ? clamp(this.top() + b[1] + b[3] - low, 0, this.maxY()) : this.top();
  }
  scrollTo(y) {
    const a = this.top();
    if (Math.abs(a - y) < 1) return null;
    this.goal = y;
    if (this.less && Math.abs(a - y) > LESS.walkIn) return (this.fading = this.fadeTo(y));
    return this.tw(V.s1Scroll, io, (p) => {
      this.scrollNow(mix(a, y, p));
      if (p === 1) this.goal = null;
    });
  }

  // Reduce Motion: the page fades out, and in again at the other place
  fadeTo(y) {
    const all = this.sheets();
    return this.tw(LESS.scrollTime, even, (p) => {
      if (p >= 0.5 && this.goal != null) {
        this.scrollNow(y);
        this.goal = null;
      }
      for (const e of all) e.style.opacity = p === 1 ? "" : Math.abs(2 * p - 1);
    });
  }

  /* --- the click: the frame pulses, he jumps, lands, rings spread --- */
  dotOn(pt) {
    const d = this.dot.style;
    d.left = `${pt[0]}px`;
    d.top = `${pt[1]}px`;
    this.dv = 1;
    d.opacity = 1;
    return this.glide(this.dot, { opacity: [0, 1], transform: [this.less ? "none" : "scale(2.2)", "none"] }, 320, OUT);
  }
  dotOff() {
    this.dot.classList.remove("idle");
    if (!this.dv) return;
    this.dv = 0;
    this.dot.style.opacity = 0;
    this.glide(this.dot, { opacity: [1, 0] }, 200, OUT);
  }
  ring(x, y, delay = 0) {
    const r = el("div", "t-rip", this.world);
    r.style.left = `${x}px`;
    r.style.top = `${y}px`;
    const fades = Array.from({ length: 11 }, (_, i) => 1 - (i / 10) ** 2); // 1 - p * p
    const grow = this.less ? [`scale(${LESS.ringFrom})`, `scale(${LESS.ringTo})`] : ["scale(.16)", "none"];
    r.style.opacity = 0;
    this.glide(r, { opacity: fades, transform: grow }, V.ringTime, OUT, delay).then(() => r.remove());
  }
  clickFx(pt, b) {
    if (b) {
      const f = this.fl.style;
      f.cssText = `left:${b[0]}px;top:${b[1]}px;width:${b[2]}px;height:${b[3]}px;border-radius:${b[4]}px`;
      this.glide(this.fl, { opacity: [0.6, 0] }, 620, OUT);
    }
    this.ring(...pt);
    this.ring(...pt, 150);
  }
  // at: the point he jumps on, on spot s. flash: what lights up
  async press(at, s, { flash, pulse, hold = V.jumpPause } = {}) {
    const k = this.tok,
      dead = () => k !== this.tok,
      place = () => this.low(at());
    this.dotOff();
    if (this.less && this.tooFar(place())) {
      await this.walk(() => this.nextTo(place()), s);
      if (dead()) return false;
    }
    if (pulse && hold > 0 && this.fs) {
      const f = this.F,
        stays = this.fs;
      this.fs = null;
      this.move(hold, even, (p) => {
        this.F = around(this.aims.F?.at.v || f, 7 * arc(p));
        this.paint();
        if (p === 1) this.fs = stays;
      });
    }
    await this.wait(hold);
    if (dead()) return false;
    await this.leap(place, s, V.jumpTime, clamp(V.jumpHeight * (this.ph ? 0.73 : 1), 0, Math.max(8, place()[1] - (this.ph ? 50 : 66) - 4)));
    if (dead()) return false;
    await this.move(110, io, (p) => {
      this.dk = p;
      this.pose();
    });
    if (dead()) return false;
    this.clickFx(at(), flash?.());
    this.move(240, out, (p) => {
      this.dk = 1 - p;
      this.pose();
    });
    await this.wait(140);
    return !dead();
  }

  /* --- the reminder: he waves and Next wiggles, with Reduce Motion it lights up --- */
  async nudge(k) {
    for (let i = 0; i < 4; i++) {
      this.waits = true; // only the reminder waits: he stands still
      await this.wait(V.remindAfter);
      this.waits = false;
      if (k !== this.tok || !this.X || this.X[0] === undefined) return;
      const b = this.cd && $(".t-go", this.cd.e);
      if (b) {
        b.classList.remove("t-wig", "t-lit");
        void b.offsetWidth;
        b.classList.add(this.less ? "t-lit" : "t-wig");
      }
      await this.move(1500, even, (p) => {
        const a = io(part(p, 0, 0.15)) * (1 - io(part(p, 0.85, 1)));
        this.wave = { hop: Math.abs(Math.sin(p * Math.PI * 3)) * 14 * this.u * a, ra: (150 + 24 * Math.sin(p * 30)) * a, la: (150 - 24 * Math.sin(p * 30)) * a };
        this.pose(this.act.hop, this.act.rot);
      });
      if (k !== this.tok) return;
    }
  }
  /* --- the party behind the last card --- */
  party(m) {
    const e = el("div", "t-party");
    e.setAttribute("aria-hidden", "true");
    m.before(e);
    const { ph, less } = this,
      W = this.W0,
      H = this.H0,
      top = ph ? H - m.offsetHeight : parseFloat(m.style.top),
      cx = W / 2,
      u = this.u,
      z = ph ? 1.35 : 1.5,
      a = new Person(e),
      b = new Person(e),
      d = ph ? 62 : 88;
    this.tw(less ? LESS.cheer : 3600, even, (p) => {
      const up = soft(part(p, 0.08, 0.2)),
        arms = io(part(p, 0.14, 0.22)),
        beat = p * Math.PI * 11,
        on = 1 - io(part(p, 0.86, 1));
      [a, b].forEach((q, i) =>
        q.set({
          x: cx + (i ? d : -d),
          y: top + 10 + (1 - up) * (less ? LESS.rise : 80 * u),
          s: z,
          o: less ? up : up > 0 ? 1 : 0,
          hop: Math.abs(Math.sin(beat + (i ? 0.8 : 0))) * 12 * u * arms * on,
          rot: less ? 0 : Math.sin(beat + (i ? 0.8 : 0)) * 9 * on,
          la: (135 + 18 * Math.sin(beat * 1.5)) * arms,
          ra: (135 - 18 * Math.sin(beat * 1.5)) * arms,
        }),
      );
    });
    const { g, c } = this.canvas("t-con", e, W, H),
      n = ph ? 60 : 110,
      rnd = (i) => {
        const v = Math.sin(i * 127.1 + 3.7) * 43758.5453;
        return v - Math.floor(v);
      };
    const L = [...Array(n)].map((_, i) => [this.ink.paper[i % 5], rnd(i) * W, rnd(i + 500), rnd(i + 900)]);
    // one piece of paper, t: from 0 to 1. It falls and turns; with Reduce Motion it appears in its place and fades
    const falls = (t, i, w) => {
        g.translate(Math.sin(t * 9 + i) * 26, -20 + t * (H + 60) * (0.75 + 0.5 * w));
        g.rotate(((t * 900 * (w - 0.5) + i * 40) * Math.PI) / 180);
        g.scale(1, Math.cos(t * 16 + i));
      },
      fades = (t, i, w) => {
        g.globalAlpha = clamp(t * 6) * (1 - io(part(t, 0.45, 1)));
        g.translate(0, w * H * 0.95);
        g.rotate((i * 40 * Math.PI) / 180);
      };
    this.tw(less ? LESS.paper : 4200, even, (p) => {
      g.clearRect(0, 0, W, H);
      L.forEach(([color, x, v, w], i) => {
        const t = clamp((p - v * 0.35) / 0.65);
        if (t <= 0 || t >= 1) return;
        g.save();
        g.translate(x, 0);
        (less ? fades : falls)(t, i, w);
        g.fillStyle = color;
        g.fillRect(-5, -3.5, 10, 7);
        g.restore();
      });
      if (p === 1) c.remove();
    });
    this.pt = e;
  }

  /* --- popups, sheets, side panels, cards: the site's own, opened by a click on the real button --- */
  // Its way from closed (0) to open (1), for glide. Sheets and panels: translate, because the page's own style says "transform: none"
  way01(s = this.ps) {
    const far = this.far || 0,
      rest = this.down || 0;
    if (this.less) return [{ translate: `0 ${rest + LESS.rise}px`, opacity: 0 }, { translate: `0 ${rest}px`, opacity: 1 }];
    if (s.drag) return [{ translate: `0 ${far}px`, opacity: 0 }, { opacity: 1, offset: 1 / 7 }, { translate: "0 0", opacity: 1 }];
    if (s.pop.k === "sheet") return [{ translate: `0 ${far}px` }, { translate: `0 ${rest}px` }];
    if (s.pop.k === "side") return [{ translate: `${far}px 0` }, { translate: "0 0" }];
    const flat = (a) => `perspective(1400px) rotateX(${a}deg)`,
      from = { transformOrigin: "50% 0" };
    return [{ ...from, transform: flat(-88), opacity: 0 }, { opacity: 1, offset: 1 / 3 }, { ...from, transform: flat(0), opacity: 1 }];
  }
  // It comes up. Everything is measured before: from here on it isn't where it seems to be
  async swing(s) {
    if (!this.pe || s.pop.k === "expand") return;
    const e = this.pe;
    if (this.down) e.style.translate = `0 ${this.down}px`;
    const mine = this.moves(e);
    await this.glide(e, this.way01(s), this.popMs(s), s.drag ? IO : SOFT);
    if (this.moving === mine) this.moving = null;
  }
  popMs(s) {
    return V.popOpen * (s.drag ? 1.5 : s.pop.k === "pop" ? 1 : 1.2);
  }
  // The click on the real button. The popup is there at once, where it will be when it is open; then swing() moves it there
  open(s) {
    const was = s.drag && this.find(s.pop.q)?.getBoundingClientRect();
    this.click(s, this.find(s.tp || s.b.q[0]));
    this.raise();
    const e = (this.pe = this.find(s.pop.q));
    this.ps = s;
    this.down = 0;
    if (!e) return;
    this.isOpen = true;
    const r = e.getBoundingClientRect();
    this.far = s.drag ? was.top - r.top : s.pop.k === "side" ? r.width + 30 : r.height + 34;
    if (s.pop.half) this.down = this.halfway(s, r);
    if (this.down) e.style.translate = `0 ${this.down}px`;
  }
  // The card in the map's list folds out at once; what is around it moves to its new place from where it was, and the inside fades in
  unfold(b) {
    this.reorder(() => $("[data-pin]", b)?.click(), V.backTime);
    this.glide($(".in", b) || b, { opacity: [0, 0, 1] }, V.backTime, IO);
  }
  async reorder(change, ms) {
    const rows = $$("#mlist .li").map((e) => [e, e.getBoundingClientRect().top]);
    change();
    const moved = rows.map(([e, top]) => [e, top - e.getBoundingClientRect().top]),
      mine = this.moves($("#mlist"), true);
    await Promise.all(moved.filter(([, by]) => Math.abs(by) > 0.5).map(([e, by]) => this.glide(e, this.less ? { opacity: [0, 1] } : { transform: [`translateY(${by}px)`, "none"] }, ms, IO)));
    if (this.moving === mine) this.moving = null;
  }
  // Step 4 on phone: how far the sheet stays down, so that the dishes above it and the tapped chip in it can both be seen
  halfway(s, r) {
    const chip = this.find(s.acts[0].q)?.getBoundingClientRect();
    if (!chip) return 0;
    const card = this.cardSize(s, s.c),
      low = this.H0 - (chip.bottom - r.top) - 40;
    return Math.max(0, Math.min(low, Math.max(this.H0 - s.pop.half, 12 + card + 120)) - r.top);
  }
  async close() {
    this.isOpen = false;
    const e = this.pe,
      s = this.ps;
    if (!e) return;
    if (s.pop.k === "expand") {
      this.reorder(() => this.ui.unpick(), V.popClose);
      await this.wait(V.popClose);
    } else {
      this.moves(e, false, s.drag ? this.far : 0);
      const back = this.way01(s).reverse().map(({ offset, ...x }) => (offset ? { ...x, offset: 1 - offset } : x));
      await this.glide(e, back, V.popClose, IO);
    }
    if (this.pe === e) this.gone();
  }
  // Really closed, and nothing of the tour left on it
  gone() {
    const e = this.pe,
      s = this.ps;
    this.pe = this.ps = null;
    this.isOpen = false;
    this.moving = null;
    this.down = 0;
    if (e) {
      if (s.drag) this.ui.panel(false);
      e.style.translate = "";
    }
    this.ui.shut();
  }
  // A short message over everything of the tour. The site's own one is under it
  say(text) {
    const e = el("div", "toast", this.root);
    e.setAttribute("role", "alert");
    e.textContent = text;
    void e.offsetWidth;
    e.classList.add("on");
    setTimeout(() => e.classList.remove("on"), 2200);
    setTimeout(() => e.remove(), 2700);
  }
  // The site's own dialog opens on top of everything: the tour goes over it again in the same moment
  raise() {
    if ($$("dialog[open]").every((d) => d === this.dlg)) return;
    const on = document.activeElement;
    this.dlg.close();
    this.dlg.showModal();
    (this.dlg.contains(on) ? on : this.cd && $(".t-go", this.cd.e))?.focus({ preventScroll: true });
  }

  /* step 4: the two boxes in the text light up in the colour of the button */
  mark(i, ms) {
    if (!this.cd) return;
    $$(".t-tp", this.cd.e).forEach((e, j) => {
      e.classList.toggle("on", i === j);
      const u = $("u", e);
      u.style.transform = `scaleX(${i === j ? 1 : 0})`;
      if (i !== j) return;
      this.glide(u, { transform: ["scaleX(0)", "scaleX(1)"] }, ms, "linear");
      if (!this.less) this.glide($("svg", e), { transform: ["scale(1)", "scale(1.25)", "scale(1.35)", "scale(1.25)", "scale(1)"] }, 420, "linear");
    });
  }
  // Step 4 on small phones: the page scrolls a little further, so that enough of the dishes shows between text box and sheet
  dishesUp(s) {
    const top = this.dishes()[0]?.getBoundingClientRect().top,
      low = this.cb[1] + this.cb[3],
      pop = this.box(s.s)[1];
    if (!top) return null;
    return this.scrollTo(clamp(this.top() + clamp(170 - (pop - 6 - top + 11), 0, Math.max(0, top - low - 17)), 0, this.maxY()));
  }
  // The dishes that the filter changes: the first row, as far as the popup and the text box leave it free. Nothing if there is no room
  listBox(s) {
    const L = this.dishes().map((e) => e.getBoundingClientRect()),
      a = L[0],
      pop = this.box(s.s);
    if (!a) return null;
    const pad = this.ph ? 11 : 10;
    if (this.ph) {
      const y = Math.max(a.top - pad, this.cb[1] + this.cb[3] + 6),
        h = pop[1] - 6 - y;
      return h < 60 ? null : [8, y, this.W0 - 16, h, s.list];
    }
    const row = L.filter((r) => Math.abs(r.top - a.top) < 4 && r.right + pad < pop[0]),
      right = row.length ? row.at(-1).right + pad : pop[0] - 8;
    const b = this.cut([a.left - pad, a.top - pad, right - a.left + pad, 322, s.list]),
      whole = row.filter((r) => r.right + pad <= b[0] + b[2] + 1).at(-1);
    if (whole) b[2] = whole.right + pad - b[0];
    return b; // it ends with a whole card
  }
  async doActs(s) {
    const k = this.tok,
      dead = () => k !== this.tok,
      list = this.listBox(s);
    if (list) await this.gTo(list);
    if (dead()) return;
    await this.wait(V.s4Open);
    if (dead()) return;
    for (const [i, a] of s.acts.entries()) {
      const { b } = this.chip(a);
      if (!(await this.press(() => this.chip(a).p, a.spot, { flash: () => b, hold: i ? 0 : V.jumpPause }))) return;
      this.tap(a, i);
      this.mark(i, V[a.wait]);
      this.leap(() => this.beside(a), a.spot, V.backTime * 0.75, V.jumpHeight * (this.ph ? 0.4 : 0.5));
      await this.wait(V[a.wait]);
      if (dead()) return;
    }
    this.hitbox(s);
    await this.leap(() => this.arrive(s.s), s.s, V.backTime * 1.1, V.jumpHeight * (this.ph ? 0.6 : 0.8));
  }

  /* --- step 5: the meeting --- */
  spark(x, y, z = 1) {
    const u = this.u * this.k,
      R = Math.ceil(64 * u),
      { c, g } = this.canvas("t-spark", this.fx, 2 * R, 2 * R),
      star = new Path2D(STAR);
    c.style.transform = `translate(${x - R}px,${y - R}px)`;
    this.tw(520, out, (p) => {
      const r0 = (13 + 26 * p) * u,
        r1 = (19 + 38 * p) * u;
      g.clearRect(0, 0, 2 * R, 2 * R);
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        g.strokeStyle = i % 2 ? this.ink.spark : this.ink.white;
        g.lineWidth = i % 2 ? 5 * u : 4 * u;
        g.beginPath();
        g.moveTo(R + Math.cos(a) * r0, R + Math.sin(a) * r0);
        g.lineTo(R + Math.cos(a) * r1, R + Math.sin(a) * r1);
        g.stroke();
      }
      const k = (1.2 + 0.9 * p) * u * z;
      g.save();
      g.translate(R, R);
      g.scale(k, k);
      if (!this.less) g.rotate((40 * p * Math.PI) / 180);
      g.fillStyle = this.ink.star;
      g.fill(star);
      g.strokeStyle = this.ink.line;
      g.lineWidth = 1.2;
      g.stroke(star);
      g.restore();
      c.style.opacity = 1 - p * p * p;
      if (p === 1) c.remove();
    });
  }
  // Waits until an element has arrived (ok) and stood still for a moment: the site's own movements take their time, also with reduced motion
  async steady(q, ok) {
    const k = this.tok;
    let was = null;
    for (let i = 0; i < 18 && k === this.tok; i++) {
      const r = this.find(q)?.getBoundingClientRect(),
        now = r && [r.left, r.top, r.width, r.height];
      if (now && was && near(now, was) && ok()) return;
      was = now;
      await sleep(100);
    }
  }
  // The map loads for some seconds, then its camera flies in. True once the figure on it stands still where the two can meet
  async mapReady() {
    const k = this.tok;
    let was = null;
    for (let i = 0; i < 200 && k === this.tok; i++) {
      if (!$("#mload .meter") || !$("#mv")) return false; // no 3D in this browser
      const e = $("#mv.ready") && findMark("me"),
        r = e?.getBoundingClientRect(),
        now = r && [r.left, r.top];
      if (now && was && near(now, was)) return this.canMeet(now);
      if (!e && $("#mv.ready") && i > 5) return false; // the figure is on another campus
      was = now;
      await sleep(100);
    }
    return false;
  }
  canMeet(p) {
    const b = this.box(this.cs.pre.s),
      c = this.cb,
      u = this.u * 1.6;
    if (p[0] < b[0] + 20 * u || p[0] > b[0] + b[2] - 60 * u || p[1] < b[1] + 60 || p[1] > b[1] + b[3] - 8) return false;
    if (!this.ph && c && p[0] + 60 * u > c[0] && p[1] > c[1]) return false;
    this.matePos = p;
    return true;
  }
  mateOn(on) {
    document.documentElement.classList.toggle("tour-mate", on);
    this.mate.style.visibility = on ? "visible" : "";
    if (!on) this.mate.classList.remove("busy");
  }
  async meet() {
    const k = this.tok,
      dead = () => k !== this.tok,
      g = this.ph ? 36 : 47;
    // both get bigger while they meet. With Reduce Motion they are as big as the figure on the map
    const small = 1 / this.u,
      big = (this.bigger = this.ph ? 1 + (V.s5Size / 100 - 1) * 0.5 : V.s5Size / 100),
      G = g * (this.less ? small : big);
    this.xs = null;
    this.M({});
    this.mateOn(true);
    // should the map still move, both stay with its own figure
    this.aim("M", () => {
      const r = this.find("me")?.getBoundingClientRect();
      return r ? [r.left, r.top] : this.matePos;
    }, null, 0);
    const growing = (p) => {
      this.k = mix(1, big, io(part(p, 0.45, 1)));
      this.M({});
    };
    await this.walk(() => [this.matePos[0] + G, this.matePos[1]], null, growing, small);
    if (dead()) return;
    this.xs = null; // they move together now
    delete this.aims.X;
    this.mate.classList.add("busy");
    await highFive(this, G);
    if (dead()) return;
    this.M({});
    this.pose();
    await this.wait(V.s5After);
    if (dead()) return;
    if (!this.less)
      await this.move(260, io, (p) => {
        this.k = mix(big, 1, p);
        this.X = [this.matePos[0] + mix(G, g, p), this.matePos[1]];
        this.M({});
        this.pose();
      });
    if (dead()) return;
    /* the other one waves goodbye, and is the map's own figure again */
    this.move(1300, even, (p) => {
      const a = io(part(p, 0, 0.2)) * (1 - io(part(p, 0.8, 1)));
      this.M(p === 1 ? {} : { ra: (150 + 24 * Math.sin(p * 26)) * a });
      if (p < 1) return;
      delete this.aims.M;
      this.mateOn(false);
    });
    if (this.less) await this.wait(LESS.goodbye);
  }

  /* --- the text box --- */
  cardHtml(n) {
    const s = this.steps[n],
      route = this.app.route,
      no = route.indexOf(n) + 1;
    const bars = route
      .map(
        (i, j) =>
          `<button type="button" class="t-bb" data-a="go" data-n="${i}" aria-label="${tx("tour.stepName", { n: j + 1, name: this.steps[i].h })}"${i === n ? ' aria-current="step"' : ""}><s>${j < no ? "<u></u>" : ""}</s></button>`,
      )
      .join("");
    return `<i class="t-bg"></i><div class="t-in"><div class="t-bars">${bars}</div><p class="t-k">${tx("tour.progress", { page: s.p, n: no, of: route.length })}</p><h2 id="tour-h">${s.h}</h2><p class="t-t" id="tour-t">${s.t}</p>${s.x2 || ""}
      <div class="t-row"><button type="button" class="t-no" data-a="skip">${tx("tour.skip")}</button><span></span>${n !== route[0] ? `<button type="button" data-a="back">${tx("tour.back")}</button>` : ""}<button type="button" class="t-go" data-a="next"><u class="t-pr"></u><i class="t-on"></i><b>${n === route.at(-1) ? tx("tour.finish") : tx("tour.next")}</b></button></div></div>`;
  }
  // Where it stands: on phones at the bottom ("sheet") or so many px from the top, on wider screens in one of three places
  cardAt(e, key, width = 380) {
    const c = e.style;
    if (!this.ph)
      c.cssText = `width:${width}px;bottom:24px;border-radius:26px;left:${key === "bl" ? 24 : key === "mid" ? this.midX() : this.W0 - 24 - width}px`;
    else if (key === "sheet") c.cssText = "left:0;right:0;bottom:0;border-radius:28px 28px 0 0;--t-line:1px 0 0";
    else {
      c.cssText = `left:12px;right:12px;top:calc(${key}px + env(safe-area-inset-top, 0px));border-radius:24px`;
      e.classList.add("fl");
    }
  }
  // Step 4: left of the filters, which hang under their button at the right edge of the page
  midX() {
    return clamp((this.W0 + Math.min(1280, this.W0 - 48)) / 2 - 882, 24, this.W0 - 404);
  }
  // How high the text box of a step will be
  cardSize(s, key) {
    const e = el("div", "t-card", this.hud);
    this.cardAt(e, key);
    e.innerHTML = this.cardHtml(this.steps.indexOf(s));
    const h = e.offsetHeight;
    e.remove();
    return h;
  }
  card(n, key0, width) {
    const s = this.steps[n],
      ph = this.ph,
      old = this.cd,
      e = el("div", "t-card", this.hud),
      c = e.style,
      key = key0 ?? s.c ?? (ph ? "sheet" : "br"),
      moved = old && old.n === n;
    for (const [k, v] of [
      ["role", "dialog"],
      ["aria-labelledby", "tour-h"],
      ["aria-describedby", "tour-t"],
    ])
      e.setAttribute(k, v);
    const had = old && old.e.contains(document.activeElement) ? document.activeElement.dataset.a : null;
    if (old) $$("[id]", old.e).forEach((x) => x.removeAttribute("id"));
    this.cardAt(e, key, width);
    e.innerHTML = this.cardHtml(n);
    ((had && $(`[data-a=${had}]`, e)) || $(".t-go", e)).focus({ preventScroll: true });
    this.cd = { e, key, n, width };
    this.cb = [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight];
    const txt = $$(".t-k, h2, .t-t, .t-taps", e),
      bar = (this.bar = $$(".t-bars u", e).at(-1)),
      half = s.pre && !moved ? 0.5 : 1,
      T = V.textTime;
    bar.style.transform = `scaleX(${half})`;
    if (!old || old.n < n) this.glide(bar, { transform: ["scaleX(0)", `scaleX(${half})`] }, 600, OUT);
    this.fill();
    const words = () => {
      const d = old && old.n > n ? -1 : 1;
      const by = (this.less ? LESS.textSlide : 24) * d;
      if (!moved) txt.forEach((t, i) => this.glide(t, { opacity: [0, 1], transform: [`translateX(${by}px)`, "none"] }, T, OUT, T && 100 + i * 70));
    };
    if (old && (old.key === key || !ph)) {
      // The box is there at its new size at once: its paper stretches, and what is at the edge that moves goes along
      const top = e.classList.contains("fl"),
        h = old.e.offsetHeight / e.offsetHeight,
        up = e.offsetHeight - old.e.offsetHeight,
        side = old.e.offsetLeft - e.offsetLeft,
        ms = side ? T * 1.5 : T;
      if (this.less && (side || Math.abs(up) > LESS.walkIn)) {
        // that would be a long way: the new one fades in over the paper of the old one
        $(".t-in", old.e).style.visibility = "hidden";
        this.leave(old.e, { opacity: [1, 1, 0] }, T);
        words();
        return this.glide(e, { opacity: [0, 1], transform: [`translateY(${side ? LESS.rise : 0}px)`, "none"] }, T, OUT);
      }
      old.e.remove();
      words();
      if (side) this.glide(e, { transform: [`translateX(${side}px)`, "none"] }, ms, IO);
      if (!up) return this.wait(side ? ms : 0);
      this.glide($(top ? ".t-row" : ".t-bars", e), { transform: [`translateY(${top ? -up : up}px)`, "none"] }, ms, IO);
      return this.glide($(".t-bg", e), { transform: [`scaleY(${h})`, "none"] }, ms, IO);
    }
    const from = ph && key !== "sheet" ? -1 : 1;
    const away = this.less ? 0 : 30;
    if (old) this.leave(old.e, { opacity: [1, 0], transform: ["none", `translateY(${old.key === "sheet" ? away : -away}px)`] }, 240, INN);
    words();
    const far = this.less ? LESS.rise : ph && key === "sheet" ? e.offsetHeight : 40;
    return this.glide(e, [{ opacity: 0, transform: `translateY(${far * from}px)` }, { opacity: 1, offset: 2 / 3 }, { opacity: 1, transform: "none" }], 460, SOFT, old ? 220 : 160);
  }
  dropCard() {
    const c = this.cd,
      q = c?.e;
    this.cd = this.cb = null;
    if (!q) return;
    const y = this.less ? LESS.rise : this.ph ? (c.key === "sheet" ? q.offsetHeight : -60) : 20;
    this.leave(q, { opacity: [1, 0], transform: ["none", `translateY(${y}px)`] }, 260, INN);
  }
  // Narrow windows: another place for the text box, or a narrower one, if it would cover much of what is framed
  makeRoom(to) {
    if (this.ph || !this.cd) return;
    const b = this.measure(to),
      H = this.cb[3],
      W = this.W0;
    if (!b) return;
    const [x, y, w, h] = b,
      size = Math.min(w, W - 8) * Math.min(h, this.H0 - 8),
      free = ([l, wide]) => {
        const was = this.cb;
        this.cb = [l, this.H0 - 24 - (H * 380) / wide, wide, (H * 380) / wide];
        const c = this.cut(b);
        this.cb = was;
        return (c[2] * c[3]) / size;
      };
    if (free([this.cb[0], this.cb[2]]) > 0.9) return;
    const side = Math.max(x - 32, W - x - w - 32),
      wide = clamp(side, 280, 380),
      L = [["br", 380], ["bl", 380], ...(side >= 280 ? [[x - 32 >= side ? "bl" : "br", wide]] : [])];
    const best = L.map(([key, q]) => [key, q, free([key === "bl" ? 24 : W - 24 - q, q])]).sort((p, q) => q[2] - p[2])[0];
    if (best[2] > free([this.cb[0], this.cb[2]]) + 0.08) this.card(this.n, best[0], best[1]);
  }

  /* --- welcome and end --- */
  modal(end, there) {
    this.mdSince = performance.now();
    const m = (this.md = el("div", "t-modal", this.hud)),
      ph = this.ph,
      { full, quick, route } = this.app,
      more = full.length - quick.length;
    const ic = (d) =>
        `<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
    for (const [k, v] of [
      ["role", "dialog"],
      ["aria-labelledby", "tour-h"],
      ["aria-describedby", "tour-t"],
    ])
      m.setAttribute(k, v);
    m.innerHTML = end
      ? `<svg aria-hidden="true" width="64" height="64" viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="32" fill="var(--selected)"/><path d="m21 33 8 8 15-17" stroke="var(--accent)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1"/></svg>
      <h2 id="tour-h">${tx("tour.ready")}</h2><p id="tour-t">${tx("tour.readyText")}</p><button type="button" class="t-go" data-a="finish">${tx("tour.done")}</button>
      ${route === quick && more ? `<button type="button" class="t-full" data-a="rest">${tx("tour.others", { n: more })}</button>` : ""}<button type="button" class="t-no" data-a="start">${tx("tour.restart")}</button>`
      : `${languageHtml(this.app.languageSelect())}<svg aria-hidden="true" width="64" height="64" viewBox="-3 -3 54 54"><circle cx="24" cy="24" r="27" fill="var(--accent)"/><g class="t-lens" transform="translate(1 1)"><circle cx="19" cy="19" r="11" stroke-width="3.5"/><path d="M28.1 28.2 37.5 37.2" stroke-width="6"/></g></svg>
      <h2 id="tour-h">${tx("tour.welcome")}</h2><p id="tour-t" class="t-lead">${tx("tour.welcomeText")}</p>
      <ul><li>${ic("M12 6.6C10.3 5.2 7.7 4.7 3.5 4.9v13.3c4.2-.2 6.8.3 8.5 1.7 1.7-1.4 4.3-1.9 8.5-1.7V4.9c-4.2-.2-6.8.3-8.5 1.7ZM12 6.6v13.3")}${tx("tour.seat")}</li><li>${ic("M4.500 3v5.200a3 3 0 0 0 6 0V3M7.500 3v18M17.500 14V3c-2 1.300-3.300 4.200-3.300 8 0 1.900 1.200 3 3.300 3Zm0 0v7")}${tx("tour.lunch")}</li><li>${ic("M9 4.2 3.2 6.4v13.4L9 17.6l6 2.2 5.8-2.2V4.2L15 6.4 9 4.2ZM9 4.2v13.4M15 6.4v13.4")}${tx("tour.way")}</li></ul><section class="t-box" aria-live="polite" hidden></section>
      ${quick.length ? `<button type="button" class="t-go" data-a="quick">${tx("tour.quick", { n: quick.length })}</button>` : ""}<button type="button" class="t-full" data-a="start">${tx("tour.full", { n: full.length })}</button><button type="button" class="t-no" data-a="done">${tx("tour.skip")}</button>`;
    this.limitBox();
    this.centre();
    const h = m.offsetHeight;
    $(MAIN, m).focus({ preventScroll: true }); // the tour itself, not the language
    if (end) {
      this.glide($("path", m), { strokeDashoffset: [1, 0] }, 460, OUT, 300);
      // The party begins once the page behind it is drawn
      if (!this.quiet) Promise.resolve(there).then(() => this.md === m && this.party(m));
    }
    if (ph) m.style.boxShadow = "0 60px 0 var(--surface)";
    return this.glide(m, this.modalWay(h), 520, SOFT);
  }
  // How the welcome and the end card come. h: how high the card is
  modalWay(h) {
    const tilt = (a) => `perspective(1400px) rotateX(${a}deg)`;
    if (this.less) return [{ opacity: 0, transform: `translateY(${LESS.rise}px)` }, { opacity: 1, transform: "none" }];
    if (this.ph) return [{ transform: `translateY(${h}px)` }, { transform: "none" }];
    return [{ opacity: 0, transform: tilt(-70) }, { opacity: 1, offset: 0.5 }, { opacity: 1, transform: tilt(0) }];
  }
  // The box about Reduce Motion on the welcome card. Again when somebody comes back to it: then it only changes if that was changed on the
  // device. app.limited: undefined if it was never on, then there is no box; false if it was on and is off now
  limitBox() {
    const { app } = this,
      before = app.limited,
      now = isLimited(this.ui.motion()),
      box = this.md && $(".t-box", this.md);
    if (now || before) app.limited = now;
    if (!box || app.limited === undefined || (app.limited === before && box.innerHTML)) return;
    const was = box.contains(document.activeElement);
    box.hidden = false;
    box.innerHTML = boxHtml(app.limited, app.all);
    if (was) $(MAIN, this.md).focus({ preventScroll: true });
    this.fit();
  }
  // The welcome card with the box fits into the window without scrolling: first with smaller gaps, then without its list. How to turn it
  // off is closed while that is measured; open, the card may scroll
  fit() {
    const m = this.md,
      box = $(".t-box", m),
      how = $("#tour-how", m),
      closed = how?.hidden;
    m.classList.remove("t-tight", "t-short");
    if (how) how.hidden = true;
    for (const smaller of box && !box.hidden ? ["t-tight", "t-short"] : []) if (m.scrollHeight > m.clientHeight) m.classList.add(smaller);
    if (how) how.hidden = closed;
    this.centre();
  }
  // Wide windows: in the middle. On phones it stands at the bottom
  centre() {
    const m = this.md;
    if (this.ph) return;
    m.style.left = `${(this.W0 - m.offsetWidth) / 2}px`;
    m.style.top = `${(this.H0 - m.offsetHeight) / 2}px`;
  }
  // "How to turn it off" on the welcome card opens and closes
  how(b) {
    const how = $("#tour-how", this.md),
      open = how.hidden;
    how.hidden = !open;
    b.setAttribute("aria-expanded", open);
    this.centre();
    if (open) how.scrollIntoView({ block: "nearest" });
  }
  dropModal() {
    const m = this.md,
      q = this.pt;
    this.md = null;
    this.pt = null;
    if (q) this.leave(q, { opacity: [1, 0] }, 240, OUT);
    if (!m) return null;
    $$("[id]", m).forEach((x) => x.removeAttribute("id"));
    return this.leave(m, this.modalWay(m.offsetHeight).reverse(), 300, IO);
  }

  /* --- Next: busy while he moves, with a guess of how long it takes, then done --- */
  // How fast he walks in a step (the one that comes, or this one). On a desktop faster on the map
  speed(s = this.cs) {
    if (this.ph) return V.walkSpeedPhone;
    return s?.page === "map" ? V.walkSpeedMap : V.walkSpeed;
  }
  walkMs(d, s) {
    return Math.max(200, (d / this.speed(s)) * 1000);
  }
  // Where he walks faster his steps are longer, not quicker: so it looks as natural as elsewhere
  stepLength(s) {
    return this.ph ? V.stepLength : (V.stepLength * this.speed(s)) / V.walkSpeed;
  }
  guess(s, slid) {
    if (this.less) return this.guessLess(s, slid);
    const far = (a, b) => this.walkMs(Math.hypot(a[0] - b[0], a[1] - b[1]), s),
      fr = (x, to) => V.frameClose + far(x, this.stand(to)) + V.frameOpen,
      pre = s.pre,
      first = pre ? pre.s : s.pop ? s.b : s.s,
      jump = V.jumpTime + 250;
    let t = 0,
      x = this.X;
    t = Math.max(x && this.F[2] < this.W0 ? fr(x, first) : 650, slid ? V.pageOut + V.frameClose : 0, this.pe ? V.popClose : 0);
    x = this.stand(first);
    if (pre) {
      t += pre.g ? V.s1Card + 480 + V.s1Live : V[pre.wait];
      if (pre.meet) {
        const to = this.ph ? [this.W0 * 0.42, this.H0 * 0.43] : [this.W0 * 0.55, this.H0 * 0.44];
        t += 800 + far(x, to) + V.s5Scene + 260 + V.s5After;
        x = to;
      }
      t += s.scroll ? Math.max(V.s1Scroll, this.scrolled(s, () => fr(x, s.s))) + 480 : fr(x, s.b);
    }
    if (s.pop) {
      t += V.jumpPause + jump + Math.max(this.popMs(s), s.drag ? 0 : V.backTime);
      if (s.acts) t += 480 + V.s4Open + V.jumpPause + 2 * jump + V.s4Once + V.s4Twice + V.backTime * 1.1;
    }
    return t;
  }
  // Step 1 scrolls while he walks: f measures as if the page was there already (see measure)
  scrolled(s, f) {
    const was = this.goal;
    this.goal = null;
    this.goal = Math.max(this.top(), this.yEnd(s.s));
    const ms = f();
    this.goal = was;
    return ms;
  }
  // The same with Reduce Motion: there each way takes the same time
  guessLess(s, slid) {
    const { pre } = s,
      go = LESS.figure + LESS.walkTime,
      frame = go + V.frameOpen,
      jump = V.jumpTime + 250,
      scroll = this.goal != null ? LESS.scrollTime : 0; // the page is on its way to where the step begins
    let t = Math.max(frame - LESS.figure + Math.max(slid ? V.pageOut + 60 : LESS.figure, scroll), this.pe ? V.popClose : 0);
    if (pre) {
      t += pre.g ? V.s1Card + 480 + V.s1Live : V[pre.wait];
      if (pre.g) t -= 160; // the second frame was nowhere before
      if (pre.meet) t += 300 + go + V.s5Scene + V.s5After + LESS.goodbye;
      t += frame + (s.scroll ? LESS.scrollTime - LESS.figure + 320 : 0);
    }
    if (s.pop) {
      t += V.jumpPause + jump + Math.max(this.popMs(s), frame);
      if (s.acts) t += 480 + V.s4Open + V.jumpPause + 2 * jump + V.s4Once + V.s4Twice + go;
    }
    return t;
  }
  setBusy(ms) {
    this.dlg.classList.add("busy");
    if (this.quiet) return;
    this.busyFor = ms ? { ms, from: performance.now() } : null;
    this.fill();
  }
  // Next fills up while he moves. Also on a new text box in the middle of it
  fill() {
    const b = this.cd && $(".t-pr", this.cd.e),
      t = this.busyFor;
    this.filling?.cancel();
    this.filling = null;
    if (!b || !t || this.quiet) return;
    this.filling = b.animate({ transform: ["scaleX(0)", "scaleX(.97)"] }, { duration: Math.max(1, t.ms), fill: "forwards" });
    this.filling.currentTime = performance.now() - t.from;
  }
  setDone() {
    this.busyFor = null;
    const was = this.dlg.classList.contains("busy");
    this.dlg.classList.remove("busy");
    const b = this.cd && $(".t-go", this.cd.e);
    if (b && was && !this.less && !this.quiet)
      b.animate([{ transform: "scale(1)" }, { transform: "scale(1.09)" }, { transform: "scale(1)" }], {
        duration: 320,
        easing: "ease-out",
      });
  }

  /* --- go to a step: 0 welcome, 1 to COUNT, END, SHUT = closed --- */
  async go(n) {
    const k = this.tok + 1;
    await this.run(n);
    if (k !== this.tok) return false;
    this.setDone();
    this.rested(n);
    if (isStep(n) && !this.quiet) this.nudge(k);
    return true;
  }
  async run(n) {
    const k = ++this.tok,
      dead = () => k !== this.tok;
    this.finish();
    await 0;
    if (dead()) return;
    this.finish();
    this.decide();
    const prev = this.n,
      was = isStep(prev);
    this.n = n;
    this.dlg.dataset.step = n;
    this.want = true;
    this.hit.hidden = true;
    this.goal = null;
    this.halt();
    this.fx.replaceChildren();
    this.dotOff();
    if (!isStep(n)) return this.outside(n);
    const s = (this.cs = this.steps[n]),
      pre = s.pre,
      first = pre ? pre.s : s.pop ? s.b : s.s,
      moves = this.ui.S.tab !== s.page;
    if (!was) {
      this.dropModal();
      this.cover(0);
      this.F = [-40, -40, this.W0 + 80, this.H0 + 80, 40];
    }
    this.G = null;
    this.seeG = 1;
    this.card(n, s.c0);
    this.setBusy();
    const cl = moves ? null : this.close(),
      { there, done } = this.page(s),
      here = Promise.resolve(there).then(() => {
        if (dead()) return;
        this.colour();
        if (!moves) {
          this.ui.clean();
          if (s.rest) this.scrollTo(this.yFor(first, s));
        }
        if (this.missing(needsOnPage(s))) return;
        this.setBusy(this.guess(s, moves));
        const d0 = this.dimA,
          r0 = this.ring1;
        this.tw(360, out, (p) => {
          this.dimA = mix(d0, this.dimMax, p);
          this.ring1 = mix(r0, 1, p);
          this.paint();
        });
      });
    await here;
    if (dead()) return;
    const gone = this.missing(needsOnPage(s));
    if (gone) return this.app.leaveOut(n, gone);
    await Promise.all([cl, done, this.frame(first, here)]);
    if (dead()) return;
    if (pre && !(await this.before(s))) return;
    this.hitbox(s);
    if (s.pop) await this.show(s);
  }
  // The welcome card, the end card, or closing it all
  outside(n) {
    const f = this.F,
      d = this.dimA,
      ring = this.ring1,
      full = [-40, -40, this.W0 + 80, this.H0 + 80, 40];
    this.cs = null;
    this.G = this.last = null;
    this.dropCard();
    this.dropModal();
    if (this.X) this.fade();
    const { there, done } = this.app.outside(n) || {};
    if (!done) this.close();
    this.tw(420, out, (p) => {
      this.F = this.less && p < 1 ? f : mixA(f, full, p);
      this.dimA = d * (1 - p);
      this.ring1 = ring * (1 - p);
      this.draw = 1;
      this.paint();
    });
    const over = this.cover(n === SHUT ? 0 : 0.66);
    return n === SHUT ? Promise.all([over, done]) : this.modal(n === END, there);
  }
  // The page behind the welcome and the end card gets darker, or light again
  cover(to) {
    const was = +this.ov.style.opacity || 0;
    this.ov.style.opacity = to;
    return was === to ? Promise.resolve() : this.glide(this.ov, { opacity: [was, to] }, 420, OUT);
  }
  /* the first half of a combined step, then it goes on by itself. True if the second half follows */
  async before(s) {
    const k = this.tok,
      dead = () => k !== this.tok,
      pre = s.pre;
    if (pre.g) {
      await this.wait(V.s1Card);
      if (dead()) return false;
      if (this.measure(pre.g)) {
        await this.gTo(this.box(pre.g), pre.g);
        if (dead()) return false;
      }
      await this.wait(V.s1Live);
    } else await this.wait(V[pre.wait]);
    if (dead()) return false;
    if (pre.meet && !this.quiet && (await this.mapReady())) await this.meet();
    if (dead()) return false;
    const bar = this.bar,
      half = () => {
        bar.style.transform = "none";
        this.glide(bar, { transform: ["scaleX(.5)", "none"] }, 700, IO);
      };
    if (s.scroll) {
      if (!this.measure(s.s) || this.find(s.s.q[0]) === this.find(pre.s.q[0])) {
        half();
        return false;
      } // no place without a count today
      this.G = this.gs = null;
      this.paint();
      half();
      const y = Math.max(this.top(), this.yEnd(s.s));
      await Promise.all([this.scrollTo(y), this.frame(s.s)]);
      if (dead()) return false;
      const seen = (g) => this.measure(g)?.[1] > 62,
        g = [s.g, spot(countAbove, [10, 9, 10, 9], 14)].find(seen);
      if (g) await this.gTo(this.box(g), g); // the whole card, or its line with the count
      return false;
    }
    this.G = this.gs = null;
    this.paint();
    half();
    const y = s.rest && this.yFor(s.b, s);
    await Promise.all([s.rest && this.scrollTo(y), this.frame(s.b)]);
    return !dead();
  }
  hitbox(s) {
    this.hit.hidden = !s.pop;
    if (s.pop) {
      this.place(this.hit, this.box(s.b));
      this.hit.setAttribute("aria-label", tx(`tour.${this.isOpen ? "close" : "open"}.${s.what}`));
    }
  }
  async show(s) {
    const k = this.tok;
    this.mark(-1);
    if (!(await this.press(() => this.tp(s), s.b, { flash: () => this.box(s.b), pulse: 1 }))) return;
    this.open(s); // the page may scroll a little, so that there is room for the popup
    if (!s.solo) {
      this.G = [...this.box(s.b)];
      this.seeG = 1;
      this.aim("G", () => this.box(s.b), s.b, 0);
      this.gs = s.b;
    }
    const gone = this.missing(needsInPopup(s));
    if (gone) {
      this.G = this.gs = null;
      return this.app.leaveOut(this.n, gone);
    }
    this.hitbox(s);
    if (s.c0) this.card(this.n);
    else this.makeRoom(s.s);
    await Promise.all([s.acts && this.ph && this.dishesUp(s), this.grow(s.s, s), this.swing(s)]); // the first two measure at once, then it moves
    if (k !== this.tok) return;
    if (s.pop.k === "expand") await this.steady(s.pop.q, cardShown);
    if (s.acts) await this.doActs(s);
  }
  async toggle() {
    const s = this.steps[this.n];
    if (!s?.pop) return;
    this.want = !this.want;
    const k = ++this.tok,
      dead = () => k !== this.tok;
    this.setDone();
    this.finish();
    await 0;
    if (dead()) return;
    this.finish();
    this.halt();
    this.finishFrame(this.want || !this.pe ? s.b : s.s);
    if (this.want) return this.show(s);
    this.isOpen = false;
    if (this.pe && !(await this.press(() => (s.x ? this.mid(s.x) : this.tp(s)), null))) return;
    this.G = null;
    this.mark(-1);
    const c = this.close();
    this.hitbox(s);
    if (s.c0) this.card(this.n, s.c0);
    await Promise.all([c, this.grow(s.b, s)]);
    if (dead()) return;
    if (s.acts) this.ui.clean();
    this.dotOn(this.tp(s));
    await this.wait(340);
    if (!dead()) this.dot.classList.add("idle");
  }
  /* put a step on screen with no motion */
  async jump(n) {
    this.quiet = true;
    try {
      await this.go(n);
    } finally {
      this.quiet = this.atOnce;
    }
  }
}

/* ==================== THE BUTTONS, THE KEYS, AND WHAT HAPPENS TO THE PAGE ==================== */
const css = () =>
  document.querySelector("link[data-tour]")
    ? Promise.resolve()
    : new Promise((ok, no) => {
        // the same ?v= as this file (the deploy step stamps it)
        const l = Object.assign(document.createElement("link"), {
          rel: "stylesheet",
          href: new URL(`./tour.css${new URL(import.meta.url).search}`, import.meta.url).href,
        });
        l.dataset.tour = "";
        l.onload = ok;
        l.onerror = () => {
          l.remove();
          no(new Error("tour.css"));
        };
        document.head.append(l);
      });

/* ui, from app.js: S the app's state, minutes(building) how far to walk, has() what there is to show, motion() and onMotion() what says
   which tour runs (js/tour/motion.js), calm(is) the map under it moves less, too,
   begin() the pages as a new visitor sees them, always with the same content (it gives back a function that puts everything back), redraw(), show(page),
   open(link), shut() every popup, panel(up) and unpick() on the map, clean() the menu without filters, ahead() loads the pictures and
   builds the map while the welcome card is read, warm() only the map,
   languageSelect() and speak() the language, again() so that the welcome card comes back after it was changed,
   pictures() whether to try the tour from pictures, pause() the pages stay as they are (it gives back a function like begin()),
   started() so that it doesn't come by itself again */
let starting = null;
// again: the welcome card is there again after the language was changed on it (tour-due.js)
export const startTour = (ui, again) => (starting ??= openTour(ui, again).finally(() => { starting = null; }));
async function openTour(real, again) {
  if ($("#tour")) return;
  await css();
  // The pages the tour runs on: the real ones, or on an iPhone pictures of them (js/tour/pictures.js)
  let ui, from, back, set;
  const take = async (pictures) => {
    set = pictures;
    ui = set ? set.ui : real;
    back = await ui.begin();
    from = ui.S.tab;
  };
  const all = stepsFor(innerWidth <= 760, real.minutes),
    wants = all.map((s) => s?.wants);
  const steps = () => {
    const has = ui.has();
    return Array.from({ length: COUNT }, (_, i) => i + 1).filter((n) => !wants[n] || has[wants[n]]);
  };
  const pictures = real.pictures() && (await import("./js/tour/pictures.js").catch(() => null));
  await take(pictures && pictures.fits() ? pictures.pictureTour(Stage, real) : null);
  const can = steps();
  if (!can.length) throw new Error("Tour: nothing to show"); // app.js says so and puts everything back
  const dlg = el("dialog", "tour", document.body),
    over = new AbortController(),
    on = (type, fn, where = window) => where.addEventListener(type, fn, { capture: true, passive: false, signal: over.signal });
  dlg.id = "tour";
  dlg.setAttribute("aria-label", tx("tour.title"));
  document.documentElement.classList.add("tour-on");
  dlg.showModal();
  const app = {
    full: can,
    quick: can.filter((n) => all[n].quick),
    route: can,
    n: 0,
    stage: null,
    leftOut: [], // for the tests
    all: !!again?.all, // "All animations" on the welcome card, for this tour only
    languageSelect: real.languageSelect,
    next(d) {
      const { route, n } = app,
        i = route.indexOf(n);
      return n === 0 ? (d > 0 ? route[0] : 0) : n >= END ? (d > 0 ? END : route.at(-1)) : (route[i + d] ?? (d > 0 ? END : 0));
    },
    async go(n) {
      if (app.n === SHUT) return null;
      if (n > 0 && n < SHUT && app.wait) {
        // Started before the pictures were there: the welcome card stays until they are
        const k = (app.asked = (app.asked || 0) + 1);
        dlg.classList.add("t-loads");
        while (app.wait) await app.wait;
        dlg.classList.remove("t-loads");
        if (app.n === SHUT || k !== app.asked) return null;
      }
      if (isStep(n) && !app.route.includes(n)) app.route = app.full;
      if (isStep(n)) {
        ui.started();
        if (all[app.route[app.route.indexOf(n) + 1]]?.page === "map") ui.warm();
      }
      app.n = n;
      return app.stage.go(n).catch((e) => {
        console.warn(e);
        if (isStep(n) && app.n === n) app.leaveOut(n, null, e.message);
        else app.stage.setDone(); // Next and Skip still work
      });
    },
    // A step that points at something that isn't there is left out, and the tour goes on. mark: what is missing (js/tour/steps.js)
    leaveOut(n, mark, why = `data-tour="${mark}" isn't there`) {
      const at = app.route.indexOf(n);
      for (const k of ["full", "quick", "route"]) app[k] = app[k].filter((x) => x !== n);
      app.leftOut.push({ step: n, mark });
      console.warn(`Tour: step ${n} is left out, ${why}`);
      const said = globalThis.testMode?.tourLeftOut(n, why);
      if (said) app.stage.say(said);
      app.stage.tok++; // this step doesn't end any more, Next stays busy until the next one
      setTimeout(() => app.go(app.route[at] ?? END));
    },
    // Behind the welcome card is the page the tour was started on, behind the last one the start page
    outside(n) {
      const now = ui.S.tab,
        page = n === END ? "home" : from;
      if (n !== SHUT)
        return now === page
          ? null
          : app.stage.slide(() => {
              app.stage.gone();
              ui.show(page);
              app.drawn = true;
            });
      if (app.drawn && !app.left && now !== (app.to || from)) return app.stage.slide(app.undo);
      app.undo();
      return {};
    },
    undo() {
      app.stage.gone();
      back({ to: app.to, drawn: app.drawn, left: app.left });
    },
    // Closes the tour: everything as it was before, on the page it was started on, or on another one (to)
    async end(to) {
      if (app.n === SHUT) return;
      app.to = to;
      app.n = SHUT;
      over.abort();
      await app.stage.go(SHUT);
      finish();
    },
  };
  // Whoever uses the keyboard goes on at the ⋮ button, where the tour is started. Under the pictures it was hidden, and with Animations
  // off it takes a few frames until it can have the focus again
  const backToMenu = (tries) => {
    if (!tries || document.activeElement !== document.body) return;
    $("#menuBtn")?.focus({ preventScroll: true });
    requestAnimationFrame(() => backToMenu(tries - 1));
  };
  const finish = () => {
    app.stage.stop();
    // the page doesn't come in once more now that its own animations are allowed again
    for (const e of $$("#main .view, #mv .mside")) e.style.animation = "none";
    $(".lead")?.classList.remove("swap");
    document.documentElement.classList.remove("tour-on", "tour-mate");
    const keys = dlg.classList.contains("t-keys");
    if (dlg.open) dlg.close();
    dlg.remove();
    if (keys) backToMenu(20);
  };
  // Skip, Done, Escape, Android's back button, a tap next to a card: after the last card the start page, else the page it was started on
  const leave = () => app.end(app.n === END ? "home" : undefined);
  const nav = (d) => {
    if (app.n === 0 && d > 0) app.route = app.quick.length ? app.quick : app.full;
    app.go(app.next(d));
  };
  const build = (n) => {
    const s = new (set?.Stage || Stage)(ui, app, dlg),
      old = app.stage;
    if (old) {
      old.stop();
      old.gone();
      old.root.remove();
    }
    app.stage = dlg.stage = s; // dlg.stage: for the tests and scripts/render_tour.mjs
    return n === undefined ? null : s.jump(n);
  };
  const DO = {
    go: (b) => app.go(+b.dataset.n),
    next: () => app.go(app.next(1)),
    back: () => app.go(app.next(-1)),
    hit: () => app.stage.toggle(),
    skip: leave,
    done: leave,
    how: (b) => app.stage.how(b),
    finish: leave,
    quick() {
      app.route = app.quick;
      app.go(app.route[0]);
    },
    start() {
      app.route = app.full;
      app.go(app.route[0]);
    },
    rest() {
      app.route = app.full.filter((i) => !app.quick.includes(i));
      app.go(app.route[0]);
    },
  };
  // The app listens to clicks and keys on the whole page: it doesn't get to see the tour's own
  const ours = (e) => {
    if (!dlg.contains(e.target)) return false;
    e.stopPropagation();
    return true;
  };
  on("click", (e) => {
    if (!ours(e)) return;
    const b = e.target.closest("[data-a]");
    if (b) DO[b.dataset.a](b);
    else if (isTapOutside(e)) leave();
  });
  // A tap next to the welcome or the last card closes it (js/tour/outside.js)
  const isTapOutside = tapsOutside({ on, card: () => app.stage.md, since: () => app.stage.mdSince });
  // Another language on the welcome card: the page loads again, and this card with it
  const speak = async (select) => {
    const goes = await real.speak(select.value, { say: (text) => app.stage.say(text), leave: () => app.n !== SHUT && real.again({ all: app.all }) });
    if (!goes) select.value = lang;
  };
  on("change", (e) => {
    if (!ours(e)) return;
    if (e.target.matches("select")) speak(e.target);
    if (e.target.matches(".switch")) app.all = e.target.checked;
  });
  // Reduce Motion was changed in the device's settings. Some browsers only say so when somebody comes back to the page, or not at all
  const motionNow = () => app.n === 0 && app.stage.limitBox();
  real.onMotion(motionNow, over.signal);
  on("visibilitychange", motionNow, document);
  on("pageshow", motionNow);
  on("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation();
    dlg.classList.add("t-keys");
    if (e.key === "Escape") {
      e.preventDefault();
      leave();
      return;
    }
    if (e.key !== "Tab" && e.target.closest?.("select, input")) return; // its own keys
    if (e.key === "ArrowRight" && app.n < END) nav(1);
    if (e.key === "ArrowLeft" && app.n > 0) nav(-1);
    if (e.key === "Tab") tab(e);
    else if (/^(Arrow|Page|Home|End)/.test(e.key) || (e.key === " " && !e.target.closest?.("button"))) e.preventDefault();
  });
  const tab = (e) => {
    const L = $$("button:not([hidden]), select, input", dlg).filter(shown),
      i = L.indexOf(document.activeElement),
      to = i < 0 ? L[0] : L[(i + (e.shiftKey ? -1 : 1) + L.length) % L.length];
    e.preventDefault();
    to?.focus({ preventScroll: true });
  };
  on(
    "cancel",
    (e) => {
      e.preventDefault();
      leave();
    },
    dlg,
  ); // the back button on Android
  // Closed by something else: gone at once. (raise() closes it too, and opens it again)
  on(
    "close",
    () => {
      if (dlg.open || app.n === SHUT) return;
      app.n = SHUT;
      over.abort();
      app.undo();
      finish();
    },
    dlg,
  );
  // Swipe the text box
  let sw = null;
  const drop = () => {
    if (!sw) return;
    const { c, d } = sw;
    sw = null;
    if (Math.abs(d) > 45 && !(d > 0 && app.n === app.route[0])) nav(d < 0 ? 1 : -1);
    else c.animate([{ translate: c.style.translate || "0px 0" }, { translate: "0px 0" }], { duration: 200, easing: "ease-out" });
    c.style.translate = "";
  };
  on("pointerdown", (e) => {
    if (!ours(e)) return;
    dlg.classList.remove("t-keys");
    const c = e.target.closest(".t-card");
    if (c && !e.target.closest("button")) sw = { c, x: e.clientX, d: 0 };
  });
  on("pointermove", (e) => {
    if (!ours(e) || !sw) return;
    sw.d = e.clientX - sw.x;
    sw.c.style.translate = `${sw.d * 0.6}px 0`;
  });
  on("pointerup", (e) => {
    ours(e);
    drop();
  });
  on("pointercancel", (e) => {
    ours(e);
    drop();
  });
  // The page below stays where the tour put it
  for (const type of ["wheel", "touchmove"])
    on(type, (e) => {
      ours(e);
      const m = e.target.closest?.(".t-modal");
      if (!m || m.scrollHeight <= m.clientHeight) e.preventDefault();
    });
  on("touchstart", ours);
  for (const type of ["hashchange", "popstate"])
    on(type, () => {
      app.left = true;
      app.end();
    }); // the browser's own Back: stay where it went
  on("scroll", () => { if (app.stage) app.stage.look = true; });
  let turn = 0;
  on("resize", () => {
    const s = app.stage,
      W = dlg.clientWidth,
      H = dlg.clientHeight;
    if (W === s.W0 && Math.abs(H - s.H0) < 120) {
      s.H0 = H;
      if (H > s.dim.h) {
        s.sizeOf(s.dim, W, H); // or the lowest part would stay bright
        s.drawDim();
      }
      s.sized();
      if (s.md) s.fit();
      if (s.cd) s.cb = [s.cd.e.offsetLeft, s.cd.e.offsetTop, s.cd.e.offsetWidth, s.cd.e.offsetHeight];
      if (!dlg.classList.contains("busy")) s.follow();
      return;
    }
    clearTimeout(turn);
    turn = setTimeout(() => {
      if (app.n === SHUT) return;
      if (!set || pictures.fits()) return build(app.n);
      const there = live();
      if (app.wait) waitFor(there); // turned while the pictures were still coming: they aren't needed any more
    }, 200);
  });
  // The real pages after all: the pictures couldn't be loaded, or the phone was turned
  const live = async () => {
    back({});
    await take(null);
    if (app.n === SHUT) return;
    app.full = steps();
    app.drawn = false;
    await build(app.n);
    ui.ahead();
  };
  // Quick tour and Full tour wait for this
  const waitFor = (work) => {
    const mine = (app.wait = work
      .catch((e) => console.warn(e))
      .then(() => {
        if (app.wait === mine) app.wait = null;
      }));
  };
  build();
  if (set) {
    const mine = set;
    waitFor(
      set.ready.then(async (ok) => {
        if (app.n === SHUT || set !== mine) return; // closed, or turned: then the live tour is there already
        if (ok) app.stage.lay();
        else await live();
      }),
    );
  }
  (again ? app.stage.jump(0) : app.go(0))?.then(() => app.n !== SHUT && ui.ahead());
}
