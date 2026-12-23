// The guided tour: a little green figure walks from one part of the site to the next, jumps on the real buttons, and a text
// box says what they are for. The page stays the real one. The tour lies over it in a dialog of its own, measures the
// elements it frames and clicks the buttons itself, so it can't be used by accident. app.js loads it when it is needed and
// hands over what it may use of the app (ui, see startTour). When it comes by itself: tour-due.js. Its look: tour.css.
// The figure, the way everything moves and all numbers were tuned by hand in a clickable reference: keep them.

/* ==================== THE VALUES: tuned by hand, use them exactly ==================== */
const V = {
  walkSpeed: 700,        // px per second, desktop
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
  pageTime: 900,         // ms, the next page slides in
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

/* ==================== DRAWINGS ==================== */
const ARM = (x) => `<g class="arm" style="display:none"><path d="M${x} 28v14" stroke="var(--fo)" stroke-width="9.500" stroke-linecap="round"/><path d="M${x} 28v14" stroke="var(--t-green)" stroke-width="4.800" stroke-linecap="round"/></g>`;
const FIG = `<svg viewBox="0 0 38 56" aria-hidden="true"><ellipse class="sh" cx="19" cy="51" rx="13" ry="4" fill="rgba(0,0,0,.35)"/><g class="bd">${ARM(13.5)}${ARM(24.5)}
  <path d="M19 22c-7 0-9 12-10 27 5 3 15 3 20 0-1-15-3-27-10-27z" fill="var(--t-green)" stroke="var(--fo)" stroke-width="2.500"/><circle cx="19" cy="13" r="9.500" fill="var(--t-green)" stroke="var(--fo)" stroke-width="2.500"/></g></svg>`;
const STAR = "M0-9 2.600-2.900 9-2.500 4 1.700 5.700 8 0 4.500-5.700 8-4 1.700-9-2.500-2.600-2.900Z";

/* ==================== FINDING THINGS ON THE PAGE ==================== */
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const find = (q) => (typeof q === "function" ? q() : $(q));
const shown = (e) => !!e?.getClientRects().length;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// A spot is what gets a frame. q: the element (a selector or a function; a list of them gets one frame around all),
// pad: the space around it in px (left, top, right, bottom, or one number for all), r: the radius of the corners.
// The page draws itself again now and then, so a spot looks for its element each time it is measured.
const spot = (q, pad, r, more) => ({ q: [q].flat(), pad: typeof pad === "number" ? [pad, pad, pad, pad] : pad, r, ...more });

const liveCards = () => $$("#res .pc:not(.off)").filter((e) => $(".occ", e));
const firstCard = () => liveCards()[0] || $("#res .pc:not(.off)") || $("#res .pc");
const countedLine = () => (liveCards().length ? $("#res .head p") : null);
const noCount = () => $$("#res .pc:not(.off)").find((e) => $(".nolive small", e));
// The place with a count above the first one without
const liveAbove = () => {
  const x = noCount()?.getBoundingClientRect().left,
    L = liveCards();
  return L.filter((e) => Math.abs(e.getBoundingClientRect().left - x) < 4).at(-1) || L.at(-1);
};
const countAbove = () => {
  const e = liveAbove();
  return e && $(".occ", e);
};
// On the map's list: a building with a count, 3 to 4 minutes away: so there is a way to show, and the figure walks next to the
// open card. choose() picks it when the map is drawn, and scrolls the list to it; from then on it stays that one
const listCard = (minutes) => {
  let id = "";
  const best = () => {
    const L = $$("#mlist .li:not(.off)").filter((e) => minutes(e.dataset.li) > 1),
      near = L.filter((e) => [3, 4].includes(minutes(e.dataset.li)));
    return near.find((e) => $(".occ .meter", e)) || near[0] || L[0] || $("#mlist .li");
  };
  return Object.assign(() => (id && $(`#mlist [data-li="${id}"]`)) || best(), {
    choose() {
      id = "";
      const row = best();
      id = row?.dataset.li || "";
      row?.scrollIntoView({ block: "center", behavior: "instant" });
    },
  });
};
// It has folded out, and the list has scrolled until all of it shows (or its top, if it is too high)
const cardShown = () => {
  const c = $("#mlist .li.on")?.getBoundingClientRect(),
    list = $("#mv .msin")?.getBoundingClientRect();
  return !!c && c.height > 120 && (c.bottom <= list.bottom + 2 || c.top <= list.top + 14);
};
const dishes = () => $$("#res .card.dc").filter(shown);

/* ==================== STEPS: the texts and the order of the reference, the boxes from the real elements ====================
   page and rest: which page, and where on it: the element whose top is that many px below the top of the window
   s spot, g a second one next to it, b button he jumps on, tp where on it, x where he closes it, what its name
   pre a first spot shown before (no extra Next), acts taps inside the popup, list what the taps change
   pop k: how it opens, q: what opens. solo: the button gets no frame of its own. c, c0: where the text box is (c0: until it opens) */
const TAPS = `<div class="t-taps">
  <div class="t-tp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 13 5 5L20 6"/></svg><small>Tap once</small><b>Only beef</b><u></u></div>
  <div class="t-tp no2"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg><small>Tap twice</small><b>No beef</b><u></u></div></div>`;
const NL = "“No\u00a0live\u00a0data”";
const BEEF = "#bsheet [data-tchip='mensaHide:beef']";
const CAMPUS = ".trh .cmp",
  FILTERS = ".trh [data-act=fsheet]";

const desktopSteps = (inList) => [null,
  { p: "Study places", h: "See how full it is", t: `Only a few libraries have sensors that count people live. Green has plenty of room, orange is filling up. All other places say ${NL}.`,
    page: "study", rest: [CAMPUS, 95], pre: { s: spot(firstCard, 10, 26), g: spot(countedLine, [10, 11, 11, 11], 14) }, scroll: 1, s: spot(noCount, 10, 26), g: spot(liveAbove, 10, 26) },
  { p: "Study places", h: "Choose your campus", t: "Tap “All campuses” to see one campus, only ETH or only UZH. Or search for a building.",
    page: "study", rest: [CAMPUS, 95], s: spot("#bsheet", 8, 28), b: spot(CAMPUS, [10, 3, 9, 7], 20), x: "#bsheet .pkx", what: "campus list", pop: { k: "pop", q: "#bsheet" } },
  { p: "Study places", h: "Open a place", t: "Tap any card to see more: free seats, the trend today and the way there.",
    page: "study", rest: [CAMPUS, 95], s: spot("#sheet", 3, 30), b: spot(firstCard, 10, 26), solo: 1, x: "#sheet [data-act=close]", c: "bl", what: "place", pop: { k: "side", q: "#sheet" } },
  { p: "Mensa", h: "See today’s menu and filter it", t: "Every dish with its price and mensa. In Filters, tap a dish type:", x2: TAPS,
    page: "mensa", rest: [FILTERS, 87.5], pre: { s: spot(() => dishes()[0], 10, 30), wait: "s4Menu" }, s: spot("#bsheet", 4, 26), b: spot(FILTERS, 6, 26), x: "#bsheet .bsx", c: "mid", what: "filters",
    list: 30, pop: { k: "pop", q: "#bsheet" }, acts: [{ q: BEEF, wait: "s4Once" }, { q: BEEF, wait: "s4Twice" }] },
  { p: "Map", h: "See it all on the map", t: "The number shows how full a building is. Tap one in the list for its free seats and the way there.",
    page: "map", pre: { s: spot("#mv", 0, 26, { map: 1 }), wait: "s5Map", meet: 1 }, s: spot(inList, 6, 26), b: spot(inList, 6, 24), solo: 1, x: "#mlist .li.on .xph", what: "card", pop: { k: "expand", q: "#mlist .li.on" } },
  { p: "Map", h: "Find more settings here", t: "Some pages have extra settings in the ⋮ menu. On the map, you can turn snow and animations on or off.",
    page: "map", s: spot("#dmenu", 4, 24), b: spot("#menuBtn", [8, 7, 8, 5], 25), what: "menu", pop: { k: "pop", q: "#dmenu" } },
  { p: "Every page", h: "Plan for later", t: "Tap Today to pick another day or time. Every page then shows how it will be.",
    page: "home", s: spot("#bsheet", [5, 2, 5, 5], 26), b: spot("#todayBtn", 6, 25), x: "#bsheet .bsx", what: "date and time", pop: { k: "pop", q: "#bsheet" } },
];
/* step 4 on phone: the sheet only opens halfway, so the dishes behind it stay visible */
const phoneSteps = () => [null,
  { p: "Study places", h: "See how full it is", t: `Only a few libraries have sensors that count people live. Green has room, orange is filling up. The others say ${NL}.`,
    page: "study", rest: [CAMPUS, 84], pre: { s: spot(firstCard, 8, 24), g: spot(countedLine, [8, 8, 10, 5], 12), st: (b) => [b[0] + b[2] + 23, b[1] + b[3] - 5] }, scroll: 1, s: spot(noCount, 8, 24), g: spot(countAbove, [10, 9, 10, 9], 14) },
  { p: "Study places", h: "Choose your campus", t: "Tap “All” to see one campus, only ETH or only UZH. You can also search for a building.",
    page: "study", rest: [CAMPUS, 84], s: spot(["#bsheet .pkuni", "#bsheet .pks"], [8, 7, 8, 10], 24), b: spot(CAMPUS, 4, 26), solo: 1, x: "#bsheet .pkx", what: "campus list", pop: { k: "sheet", q: "#bsheet" } },
  { p: "Study places", h: "Open a place", t: "Tap any card to see more: free seats, the trend today and the way there.",
    page: "study", rest: [CAMPUS, 84], s: spot("#sheet", [-4, -3, -4, -4], 28), b: spot(firstCard, 8, 24), solo: 1, x: "#sheet [data-act=close]", what: "place", pop: { k: "sheet", q: "#sheet" } },
  { p: "Mensa", h: "See today’s menu and filter it", t: "In Filters, tap a dish type:", x2: TAPS,
    page: "mensa", rest: [FILTERS, 97], pre: { s: spot(() => dishes()[0], [8, 8, 8, 4], 26), wait: "s4Menu" }, s: spot("#bsheet", [-5, 2, -5, -4], 28), b: spot(FILTERS, 4, 24), solo: 1, c: 12, c0: "sheet", x: "#bsheet .bsx",
    end: (b) => [b[0] + b[2] - 33, b[1] + 2], what: "filters", list: 24, pop: { k: "sheet", q: "#bsheet", half: 368 }, acts: [{ q: BEEF, wait: "s4Once" }, { q: BEEF, wait: "s4Twice" }] },
  { p: "Map", h: "See it all on the map", t: "The number shows how full a building is. Pull up the panel for the list and other campuses.",
    page: "map", pre: { s: spot("#mv", 0, 26, { map: 1 }), wait: "s5Map", meet: 1 }, s: spot("#mv .mside", [-5, -5, -5, -5], 26), b: spot(["#mv .mhide", "#mv .mside"], [-4, 3, -4, -3], 26), solo: 1, tp: "#mv .mhide", drag: 1, x: "#mv .mhide", c: 12, what: "panel",
    pop: { k: "sheet", q: "#mv .mside" } },
  { p: "Map", h: "Find more settings here", t: "Some pages have extra settings in the ⋮ menu. Here you can turn snow and animations off.",
    page: "map", s: spot("#dmenu", 4, 24), b: spot("#menuBtn", [8, 7, 8, 5], 25), what: "menu", pop: { k: "pop", q: "#dmenu" } },
  { p: "Every page", h: "Plan for later", t: "Tap the calendar at the top to pick another day or time, on every page.",
    page: "home", s: spot("#bsheet", [-5, 6, -5, -5], 28), b: spot("#todayBtn", 6, 25), c: 74, x: "#bsheet .bsx", what: "date and time", pop: { k: "sheet", q: "#bsheet" } },
];
const N = 7,
  END = N + 1,
  SHUT = N + 2,
  QUICKSTEPS = [1, 4, 5];
const ORDER = ["home", "study", "rooms", "mensa", "map", "trends", "predict", "saved"]; // which side the next page comes from

/* ==================== MOTION HELPERS ==================== */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, p) => a + (b - a) * p;
const mixA = (a, b, p) => a.map((v, i) => mix(v, b[i], p));
const part = (p, a, b) => clamp((p - a) / (b - a));
const arc = (p) => Math.sin(p * Math.PI);
const even = (p) => p;
const out = (p) => 1 - (1 - p) ** 3,
  soft = (p) => 1 - (1 - p) ** 5,
  inn = (p) => p * p;
const io = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const IO = "cubic-bezier(.65,0,.35,1)"; // io, for what the browser moves by itself
const el = (t, c, p) => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (p) p.append(e);
  return e;
};
const sv = (t, a, p) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", t);
  for (const k in a) e.setAttribute(k, a[k]);
  if (p) p.append(e);
  return e;
};
const near = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 0.5);

/* one little person: feet at x,y. hop up in px, rot in degrees, q squash 0..1, la/ra arm angles (0 = hidden, 180 = straight up) */
class Person {
  constructor(parent, u) {
    this.u = u;
    this.e = el("div", "t-ptr", parent);
    this.e.innerHTML = `<div class="t-fig">${FIG}</div>`;
    this.bd = $(".bd", this.e);
    this.sh = $(".sh", this.e);
    this.arms = $$(".arm", this.e);
  }
  set({ x, y, hop = 0, rot = 0, q = 0, la = 0, ra = 0, o = 1, s = 1 }) {
    this.e.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    this.e.style.opacity = o;
    this.bd.setAttribute(
      "transform",
      `translate(19 ${51 - hop / this.u}) rotate(${rot}) scale(${1 + 0.6 * q} ${1 - q}) translate(-19 -51)`,
    );
    const f = clamp(1 - hop / 140, 0.35);
    this.sh.setAttribute("rx", 13 * f * (1 + 0.5 * Math.abs(Math.sin((rot * Math.PI) / 180))));
    this.sh.setAttribute("opacity", f);
    [
      [la, 13.5, 1],
      [ra, 24.5, -1],
    ].forEach(([a, c, d], i) => {
      const g = this.arms[i];
      g.style.display = a ? "" : "none";
      if (a) g.setAttribute("transform", `rotate(${a * d} ${c} 28)`);
    });
  }
}

/* ==================== STEP 5: THE HIGH FIVE ====================
   S.W is the tour's walker, S.M the one from the map. X and Y are the feet of M, g the distance between them */
const highFive = (S, X, Y, g) => {
  const u = S.u * S.k,
    h = S.u;
  let hit = 0;
  return S.tw(V.s5Scene, even, (p) => {
    const up = io(part(p, 0.05, 0.24)) * (1 - io(part(p, 0.68, 0.84))),
      dip = arc(part(p, 0.14, 0.34)) * 0.2 + arc(part(p, 0.6, 0.72)) * 0.22,
      j = arc(part(p, 0.32, 0.62));
    const joy = p > 0.84 ? Math.abs(Math.sin(part(p, 0.84, 1) * Math.PI * 2)) * 9 * h : 0,
      arm = 130 * up,
      hop = j * 34 * h + joy,
      close = 0.5 * u * j;
    S.W({ x: X + g - close, y: Y, hop, rot: -3 * j, q: dip, la: arm, ra: joy ? 120 * arc(part(p, 0.84, 1)) : 0 });
    S.M({ x: X + close, y: Y, hop, rot: 3 * j, q: dip, ra: arm, la: joy ? 120 * arc(part(p, 0.84, 1)) : 0 });
    if (p > 0.45 && !hit) {
      hit = 1;
      if (p < 0.9) {
        S.spark(X + g / 2, Y - 34 * u - 34 * h, 0.6);
        S.ring(X + g / 2, Y - 34 * u - 34 * h);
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
    this.tok = 0;
    this.n = -1;
    this.steps = this.ph ? phoneSteps() : desktopSteps(listCard(ui.minutes));
    dlg.classList.toggle("t-phone", this.ph);
    this.W0 = dlg.clientWidth;
    this.H0 = dlg.clientHeight;
    this.k = 1;
    this.matePos = [0, 0];
    this.bigger = 1.6;
    this.root = el("div", "t-stage", dlg);
    const w = (this.world = el("div", "t-world", this.root));
    w.setAttribute("aria-hidden", "true");
    this.mate = el("div", "t-mate", w);
    this.m = new Person(this.mate, this.u);
    this.draws(w);
    this.fl = el("div", "t-flash", w);
    this.dot = el("div", "t-dot", w);
    el("i", "", this.dot);
    this.w = new Person(w, this.u);
    this.X = null;
    this.xo = 0;
    this.dk = 0;
    this.fx = sv("svg", { width: "100%", height: "100%", class: "t-fx" }, w);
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
    this.dimA = 0;
    this.pose();
    this.paint();
    this.colour();
  }
  /* everything outside the frame gets darker: a mask with one hole for the frame and one for the second spot */
  draws(w) {
    const id = `tour-mask${++uid}`,
      big = { x: -3000, y: -3000, width: 12000, height: 12000 };
    const g = (this.svg = sv("svg", { width: "100%", height: "100%", class: "t-dim" }, w)),
      m = sv("mask", { id, maskUnits: "userSpaceOnUse", ...big }, sv("defs", {}, g));
    sv("rect", { ...big, fill: "#fff" }, m);
    this.h1 = sv("rect", { fill: "#000" }, m);
    this.h2 = sv("rect", { fill: "#000" }, m);
    this.shade = sv("rect", { ...big, class: "t-shade", mask: `url(#${id})` }, g);
    this.dots = sv("g", { class: "t-way" }, g);
    this.r1 = sv("rect", { class: "t-ring", pathLength: 1 }, g);
    this.r2 = sv("rect", { class: "t-ring" }, g);
  }
  get still() {
    return this.ui.still();
  }

  /* --- one clock for everything, so pressing Next early can finish every running movement at once --- */
  tw(ms, ease, fn, delay = 0) {
    return new Promise((res) => {
      const o = {
        t: -delay,
        end: () => {
          this.live.delete(o);
          fn(1);
          res();
        },
      };
      this.live.add(o);
      if (this.still || this.quiet || (ms <= 0 && delay <= 0)) {
        o.end();
        return;
      }
      fn(ease(0));
      let last = performance.now();
      const f = (now) => {
        if (!this.live.has(o)) return;
        o.t += Math.min(50, now - last);
        last = now;
        if (o.t >= ms) return o.end();
        if (o.t > 0) fn(ease(o.t / ms));
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
  }
  wait(ms) {
    return this.tw(ms, even, () => {});
  }
  finish() {
    this.vt?.skipTransition();
    this.vt = null;
    for (const o of [...this.live]) o.end();
  }
  paint() {
    const set = (e, b, x = 0) => {
      const w = Math.max(0, b[2] - 2 * x),
        h = Math.max(0, b[3] - 2 * x);
      e.setAttribute("x", b[0] + x);
      e.setAttribute("y", b[1] + x);
      e.setAttribute("width", w);
      e.setAttribute("height", h);
      e.setAttribute("rx", Math.max(0, Math.min(b[4] - x, w / 2, h / 2)));
    };
    set(this.h1, this.F);
    set(this.r1, this.F, 1.5);
    this.r1.setAttribute("opacity", this.draw > 0.001 ? this.ring1 : 0);
    this.draw < 1 ? this.r1.setAttribute("stroke-dasharray", `${this.draw} 1.1`) : this.r1.removeAttribute("stroke-dasharray");
    const g = this.G || [0, 0, 0, 0, 0];
    set(this.h2, g);
    set(this.r2, g, 1.5);
    this.r2.setAttribute("opacity", this.G ? 1 : 0);
    this.shade.setAttribute("opacity", this.dimA);
  }
  colour() {
    this.dimMax = document.documentElement.dataset.mode === "light" ? 0.6 : 0.68;
  }

  /* --- where things are: [left, top, width, height, radius] of a spot in the window --- */
  // While the page scrolls, where it will be when it has arrived; while a popup opens, where it will be when it is open
  measure(s) {
    const L = s.q.map(find).filter(shown);
    if (!L.length) return null;
    const R = this.flat(() => L.map((e) => e.getBoundingClientRect())),
      side = (k, f) => f(...R.map((r) => r[k]));
    const dy = this.goal != null && !L[0].closest(".nav, dialog, #dmenu, #mv, #bsheet:not(.page)") ? scrollY - this.goal : 0;
    const [l, t, r, b] = s.pad,
      x = side("left", Math.min) - l,
      y = side("top", Math.min) - t;
    return [x, y + dy, side("right", Math.max) + r - x, side("bottom", Math.max) + b - y, s.r];
  }
  box(s) {
    if (s.map) return this.mapBox(s);
    const b = this.measure(s);
    if (b) s.last = this.cut(b);
    return s.last || [this.W0 / 2 - 20, this.H0 / 2 - 20, 40, 40, 20];
  }
  // The part of the map between the text box, the panel and the edges
  mapBox(s) {
    const panel = $("#mv .mside")?.getBoundingClientRect(),
      tab = $("#mv .mhide")?.getBoundingClientRect(),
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
  // Runs fn with the popup where it will be at the end of its movement
  flat(fn) {
    const e = this.pe;
    if (!e || !this.moving) return fn();
    const was = e.style.getPropertyValue("transform");
    e.style.setProperty("transform", this.down ? `translateY(${this.down}px)` : "none", "important");
    try {
      return fn();
    } finally {
      e.style.setProperty("transform", was, "important");
    }
  }
  // Frames and figure stay on their spots when the page scrolls, is drawn again or its pictures arrive
  follow() {
    if (this.fs) {
      const b = this.box(this.fs);
      if (!near(b, this.F)) {
        this.F = b;
        this.paint();
        if (this.xs) {
          this.X = this.xs();
          this.pose();
        }
      }
    }
    if (this.gs) {
      const b = this.box(this.gs);
      if (!near(b, this.G)) {
        this.G = b;
        this.paint();
      }
    }
    if (!this.hit.hidden) this.place(this.hit, this.box(this.cs.b));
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
    this.w.set({ ...o, s: (o.s || 1) * this.k });
  }
  // The map's own figure is smaller than the tour's on a desktop: it grows while the two come together
  M(o) {
    const [x, y] = this.matePos;
    this.m.set({ x, y, ...o, s: (o.s || 1) * mix(1 / this.u, this.bigger, part(this.k, 1, this.bigger)) });
  }
  pose(hop = 0, rot = 0) {
    this.w.set({
      x: this.X?.[0] || 0,
      y: this.X?.[1] || 0,
      hop,
      rot,
      q: (this.dk * V.squash) / 100,
      o: this.X ? this.xo : 0,
      s: this.k,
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
  leap(to, ms = V.jumpTime, h = V.jumpHeight * (this.ph ? 0.73 : 1)) {
    const a = this.X ? [...this.X] : [to[0], to[1] - 140],
      o = this.xo;
    return this.tw(ms, even, (p) => {
      this.X = mixA(a, to, io(p));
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
  async walk(to, each = () => {}) {
    const k = this.tok,
      x0 = [...this.X],
      c = this.curve(x0, to, 120),
      d = Math.hypot(to[0] - x0[0], to[1] - x0[1]),
      ms = this.walkMs(d),
      n = Math.max(2, Math.round(d / V.stepLength)),
      J = Math.max(2, Math.round(d / V.dotGap));
    this.dots.replaceChildren();
    const ds = [...Array(J)].map((_, i) => {
      const q = c((i + 0.5) / J);
      return sv("circle", { cx: q[0], cy: q[1], r: this.ph ? 3 : 4.2, opacity: 0 }, this.dots);
    });
    await this.tw(
      ms,
      (p) => p * p * (3 - 2 * p),
      (p) => {
        this.X = c(p);
        const e = p < 1 ? 1 : 0;
        this.pose(Math.abs(Math.sin(p * n * Math.PI)) * V.stepHeight * e, Math.sin(p * n * Math.PI) * V.lean * e);
        ds.forEach((q, i) => q.setAttribute("opacity", (i + 0.5) / J < p ? 0.95 : 0));
        each(p);
      },
    );
    if (k !== this.tok) {
      this.dots.replaceChildren();
      return;
    }
    this.tw(V.dotsFade, even, (p) => {
      ds.forEach((e, i) => e.setAttribute("opacity", 0.95 * clamp(1 - (p * 2 - i / J))));
      if (p === 1) ds.forEach((e) => e.remove());
    });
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
    return [b[2] < 100 ? b[0] + b[2] / 2 : t !== null && t > b[0] + b[2] / 2 ? b[0] + 34 : b[0] + b[2] - 34, Math.max(b[1] + 2, tall)];
  }
  chip(a) {
    const b = this.box(spot(a.q, 0, 16));
    return { b, p: [b[0] + b[2] * 0.54, b[1] + b[3] * 0.68] };
  }
  beside(a) {
    const { b } = this.chip(a);
    return [b[0] + b[2] + (this.ph ? 26 : 34), b[1] + b[3] + 2];
  }

  /* --- the green frame, with him walking to the next one. there: the page that has it is drawn --- */
  async frame(to, there) {
    const k = this.tok,
      set = (f) => {
        this.F = f;
        this.paint();
      };
    this.fs = this.xs = null;
    const a = [...this.F];
    if (a[2] >= this.W0 || !this.X) {
      await there;
      if (k !== this.tok) return;
      if (a[2] >= this.W0) this.draw = 0;
      this.X = null;
      this.leap(this.stand(to), 620, 0);
      await this.tw(650, io, (p) => {
        if (this.draw < 1 || p === 1) this.draw = p;
        set(mixA(a, this.box(to), p));
      });
    } else {
      const R = this.ph ? 38 : 50,
        lamp = () => [this.X[0] - R, this.X[1] - (this.ph ? 26 : 34) - R, 2 * R, 2 * R, R],
        l0 = lamp(),
        o0 = this.xo;
      await Promise.all([
        there,
        this.tw(V.frameClose, io, (p) => {
          this.xo = mix(o0, 1, p);
          this.pose();
          this.draw = 1 - p;
          set(mixA(a, l0, p));
        }),
      ]);
      if (k !== this.tok) return;
      await this.walk(this.stand(to), () => set(lamp()));
      if (k !== this.tok) return;
      const l1 = lamp();
      await this.tw(V.frameOpen, io, (p) => {
        this.draw = p;
        set(mixA(l1, this.box(to), p));
      });
    }
    if (k === this.tok) this.settle(to);
  }
  settle(to, stay) {
    this.fs = to;
    this.xs = stay ? null : () => this.stand(to);
  }
  /* the frame grows from the button to the popup while he jumps off */
  async grow(to, s) {
    this.fs = this.xs = null;
    const k = this.tok,
      a = [...this.F],
      x = [...this.X],
      tap = s.acts && to === s.s,
      goal = tap ? this.beside(s.acts[0]) : this.stand(to),
      h = s.drag ? 0 : V.jumpHeight * 0.73;
    await this.tw(s.drag ? this.popMs(s) : V.backTime, io, (p) => {
      this.X = mixA(x, goal, p);
      this.pose(arc(p) * h);
      this.F = mixA(a, this.box(to), p);
      this.paint();
    });
    if (k === this.tok) this.settle(to, tap);
  }
  gTo(b, s) {
    this.gs = null;
    const k = this.tok,
      a = this.G ? [...this.G] : [b[0] + b[2] / 2, b[1] + b[3] / 2, 0, 0, b[4]];
    return this.tw(480, io, (p) => {
      this.G = mixA(a, b, p);
      this.paint();
    }).then(() => {
      if (k === this.tok && s) this.gs = s;
    });
  }

  /* --- from one page to the next: the app changes it, the new page comes in over the old one --- */
  // change: draws the new page. There: it is drawn. Done: it has slid in
  slide(from, to, change) {
    const root = document.documentElement,
      dir = ORDER.indexOf(to) >= ORDER.indexOf(from) ? 1 : -1,
      s = this.ps,
      pop = s && s.pop.k !== "expand" && !s.drag ? this.pe : null,
      at = pop && this.away();
    if (this.still || this.quiet || !document.startViewTransition) {
      change();
      return { there: Promise.resolve(), done: Promise.resolve() };
    }
    root.classList.add("tour-slide");
    if (pop) pop.style.viewTransitionName = "tour-pop";
    const vt = (this.vt = document.startViewTransition(change)),
      over = () => {
        if (this.vt === vt) this.vt = null;
        if (!this.vt) root.classList.remove("tour-slide");
      };
    vt.ready
      .then(() => {
        root.animate(
          { clipPath: [`inset(0 ${dir < 0 ? 100 : 0}% 0 ${dir > 0 ? 100 : 0}%)`, "inset(0)"] },
          { duration: V.pageTime, easing: IO, pseudoElement: "::view-transition-new(root)" },
        );
        if (pop)
          root.animate(at, {
            duration: V.popClose,
            easing: IO,
            fill: "forwards",
            pseudoElement: "::view-transition-old(tour-pop)",
          });
      })
      .catch(() => {
        /* Next was pressed again: no slide */
      });
    return { there: vt.updateCallbackDone.catch(() => {}), done: vt.finished.then(over, over) };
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
    return this.slide(from, s.page, () => {
      this.gone();
      this.ui.show(s.page);
      this.arrange(s);
    });
  }
  arrange(s) {
    if (s.page === "map") {
      if (this.ph) this.ui.panel(false);
      else this.steps[5].b.q[0].choose();
      return;
    }
    this.goal = null;
    this.scrollNow(this.restY(s));
    this.scrollNow(this.yFor(s.pre?.s || s.b, s));
  }
  scrollNow(y) {
    scrollTo({ top: y, behavior: "instant" });
  }
  maxY() {
    return document.documentElement.scrollHeight - innerHeight;
  }
  restY(s) {
    const e = s.rest && $(s.rest[0]);
    return e ? clamp(scrollY + e.getBoundingClientRect().top - s.rest[1], 0, this.maxY()) : 0;
  }
  // The page's place for this step, scrolled further if the spot wouldn't be in sight there
  yFor(to, s) {
    const b = this.measure(to),
      rest = this.restY(s);
    if (!b || !s.rest || to.q[0] === s.rest[0]) return rest;
    const y = b[1] + scrollY - rest,
      low = this.ph && this.cd?.key === "sheet" ? this.cb[1] - 5 : this.H0 - 8;
    return clamp(rest + clamp(y + b[3] - low, 0, Math.max(0, y - 72)), 0, this.maxY());
  }
  // Step 1: far enough down that the first place without a count is just above the text box
  yEnd(to) {
    const b = this.measure(to),
      low = this.ph ? this.cb[1] - 10 : this.H0 - 19;
    return b ? clamp(scrollY + b[1] + b[3] - low, 0, this.maxY()) : scrollY;
  }
  scrollTo(y) {
    const a = scrollY;
    if (Math.abs(a - y) < 1) return null;
    this.goal = y;
    return this.tw(V.s1Scroll, io, (p) => {
      this.scrollNow(mix(a, y, p));
      if (p === 1) this.goal = null;
    });
  }

  /* --- the click: the frame pulses, he jumps, lands, rings spread --- */
  dotOn(pt) {
    const d = this.dot.style;
    d.left = `${pt[0]}px`;
    d.top = `${pt[1]}px`;
    this.dv = 1;
    return this.tw(320, out, (p) => {
      d.opacity = p;
      d.transform = `scale(${2.2 - 1.2 * p})`;
    });
  }
  dotOff() {
    this.dot.classList.remove("idle");
    if (!this.dv) return;
    this.dv = 0;
    const d = this.dot.style;
    this.tw(200, out, (p) => {
      if (!this.dv) d.opacity = 1 - p;
    });
  }
  ring(x, y, delay = 0) {
    const r = el("div", "t-rip", this.world);
    r.style.left = `${x}px`;
    r.style.top = `${y}px`;
    this.tw(
      V.ringTime,
      out,
      (p) => {
        r.style.opacity = p <= 0 ? 0 : 1 - p * p;
        r.style.transform = `scale(${0.16 + 0.84 * p})`;
        if (p === 1) r.remove();
      },
      delay,
    );
  }
  clickFx(pt, b) {
    if (b) {
      const f = this.fl.style;
      f.cssText = `left:${b[0]}px;top:${b[1]}px;width:${b[2]}px;height:${b[3]}px;border-radius:${b[4]}px`;
      this.tw(620, out, (p) => {
        f.opacity = 0.6 * (1 - p);
      });
    }
    this.ring(...pt);
    this.ring(...pt, 150);
  }
  async press(pt, b, { pulse, hold = V.jumpPause } = {}) {
    const k = this.tok,
      dead = () => k !== this.tok;
    this.dotOff();
    this.xs = null;
    if (pulse && hold > 0) {
      const f = [...this.F];
      this.fs = null;
      this.tw(hold, even, (p) => {
        const g = 7 * arc(p);
        this.F = p === 1 ? f : [f[0] - g, f[1] - g, f[2] + 2 * g, f[3] + 2 * g, f[4] + g];
        this.paint();
      });
    }
    await this.wait(hold);
    if (dead()) return false;
    const low = this.ph ? 50 : 66,
      y = Math.max(pt[1], low);
    await this.leap([pt[0], y], V.jumpTime, clamp(V.jumpHeight * (this.ph ? 0.73 : 1), 0, Math.max(8, y - low - 4)));
    if (dead()) return false;
    await this.tw(110, io, (p) => {
      this.dk = p;
      this.pose();
    });
    if (dead()) {
      this.dk = 0;
      return false;
    }
    this.clickFx(pt, b);
    this.tw(240, out, (p) => {
      this.dk = 1 - p;
      this.pose();
    });
    await this.wait(140);
    return !dead();
  }

  /* --- the reminder: he waves and Next wiggles --- */
  async nudge(k) {
    for (let i = 0; i < 4; i++) {
      await this.wait(V.remindAfter);
      if (k !== this.tok || this.still || !this.X || this.X[0] === undefined) return;
      const b = this.cd && $(".t-go", this.cd.e),
        x = [...this.X];
      if (b) {
        b.classList.remove("t-wig");
        void b.offsetWidth;
        b.classList.add("t-wig");
      }
      await this.tw(1500, even, (p) => {
        const a = io(part(p, 0, 0.15)) * (1 - io(part(p, 0.85, 1)));
        this.w.set({
          x: x[0],
          y: x[1],
          hop: Math.abs(Math.sin(p * Math.PI * 3)) * 14 * this.u * a,
          ra: (150 + 24 * Math.sin(p * 30)) * a,
          la: (150 - 24 * Math.sin(p * 30)) * a,
          o: this.xo,
        });
      });
      if (k !== this.tok) return;
    }
  }
  /* --- the party behind the last card --- */
  party(m) {
    const e = el("div", "t-party");
    e.setAttribute("aria-hidden", "true");
    m.before(e);
    const ph = this.ph,
      W = this.W0,
      H = this.H0,
      top = ph ? H - m.offsetHeight : parseFloat(m.style.top),
      cx = W / 2,
      u = this.u,
      z = ph ? 1.35 : 1.5,
      a = new Person(e, u),
      b = new Person(e, u),
      d = ph ? 62 : 88;
    this.tw(3600, even, (p) => {
      const up = soft(part(p, 0.08, 0.2)),
        arms = io(part(p, 0.14, 0.22)),
        beat = p * Math.PI * 11,
        on = 1 - io(part(p, 0.86, 1));
      [a, b].forEach((q, i) =>
        q.set({
          x: cx + (i ? d : -d),
          y: top + 10 + (1 - up) * 80 * u,
          s: z,
          o: up > 0 ? 1 : 0,
          hop: Math.abs(Math.sin(beat + (i ? 0.8 : 0))) * 12 * u * arms * on,
          rot: Math.sin(beat + (i ? 0.8 : 0)) * 9 * on,
          la: (135 + 18 * Math.sin(beat * 1.5)) * arms,
          ra: (135 - 18 * Math.sin(beat * 1.5)) * arms,
        }),
      );
    });
    const c = sv("svg", { class: "t-con", width: W, height: H }, e),
      n = ph ? 60 : 110,
      rnd = (i) => {
        const v = Math.sin(i * 127.1 + 3.7) * 43758.5453;
        return v - Math.floor(v);
      };
    const L = [...Array(n)].map((_, i) => [
      sv("rect", { x: -5, y: -3.5, width: 10, height: 7, rx: 1.5, fill: `var(--t-c${(i % 5) + 1})` }, c),
      rnd(i) * W,
      rnd(i + 500),
      rnd(i + 900),
    ]);
    this.tw(4200, even, (p) => {
      L.forEach(([q, x, v, w], i) => {
        const t = clamp((p - v * 0.35) / 0.65),
          y = -20 + t * (H + 60) * (0.75 + 0.5 * w);
        q.setAttribute(
          "transform",
          `translate(${x + Math.sin(t * 9 + i) * 26} ${y}) rotate(${t * 900 * (w - 0.5) + i * 40}) scale(1 ${Math.cos(t * 16 + i)})`,
        );
        q.setAttribute("opacity", t <= 0 || t >= 1 ? 0 : 1);
      });
      if (p === 1) c.remove();
    });
    this.pt = e;
  }

  /* --- popups, sheets, side panels, cards: the site's own, opened by a click on the real button --- */
  // How far it still has to go: 0 closed, 1 open. The list card folds out by itself
  popAt(a) {
    const s = this.ps,
      p = s.pop,
      e = this.pe,
      put = (k, v) => e.style.setProperty(k, v, "important");
    if (p.k === "expand") return;
    this.moving = a < 1;
    const rest = this.down || 0;
    if (s.drag) {
      put("transform", `translateY(${(1 - a) * this.far}px)`);
      put("opacity", clamp(a * 7));
    } else if (p.k === "sheet") put("transform", `translateY(${rest + (1 - a) * (this.far - rest)}px)`);
    else if (p.k === "side") put("transform", `translateX(${(1 - a) * this.far}px)`);
    else {
      put("transform-origin", "50% 0");
      put("opacity", clamp(a * 3));
      put("transform", a < 1 ? `perspective(1400px) rotateX(${(a - 1) * 88}deg)` : "none");
    }
    if (a >= 1 && !rest) for (const k of ["transform", "transform-origin", "opacity"]) e.style.removeProperty(k);
  }
  // The same, for a popup that closes while the next page slides in
  away() {
    const k = this.ps.pop.k,
      far = this.far || 0;
    if (k === "sheet") return { transform: ["translateY(0)", `translateY(${far - (this.down || 0)}px)`] };
    if (k === "side") return { transform: ["translateX(0)", `translateX(${far}px)`] };
    return {
      transformOrigin: ["50% 0", "50% 0"],
      opacity: [1, 1, 0],
      transform: ["perspective(1400px) rotateX(0deg)", "perspective(1400px) rotateX(-88deg)"],
    };
  }
  popMs(s) {
    return V.popOpen * (s.drag ? 1.5 : s.pop.k === "pop" ? 1 : 1.2);
  }
  open(s) {
    const was = s.drag && $(s.pop.q)?.getBoundingClientRect(),
      b = find(s.tp || s.b.q[0]);
    if (s.pop.k === "expand") $("[data-pin]", b)?.click();
    else if (s.pop.q === "#sheet") this.ui.open($("a[href^='#']", b));
    else b?.click();
    this.raise();
    const e = (this.pe = $(s.pop.q));
    this.ps = s;
    this.down = 0;
    if (!e) return null;
    this.isOpen = true;
    const r = e.getBoundingClientRect();
    this.far = s.drag ? was.top - r.top : s.pop.k === "side" ? r.width + 30 : r.height + 34;
    if (s.pop.half) this.down = this.halfway(s, r);
    return this.tw(this.popMs(s), s.drag ? io : soft, (v) => {
      if (this.pe === e) this.popAt(v);
    });
  }
  // Step 4 on phone: how far the sheet stays down, so that the dishes above it and the tapped chip in it can both be seen
  halfway(s, r) {
    const chip = $(s.acts[0].q).getBoundingClientRect(),
      card = this.cardSize(s, s.c),
      low = this.H0 - (chip.bottom - r.top) - 40;
    return Math.max(0, Math.min(low, Math.max(this.H0 - s.pop.half, 12 + card + 120)) - r.top);
  }
  async close() {
    this.isOpen = false;
    const e = this.pe,
      s = this.ps;
    if (!e) return;
    if (s.pop.k === "expand") this.ui.unpick();
    await this.tw(V.popClose, io, (p) => {
      if (this.pe === e) this.popAt(1 - p);
    });
    if (this.pe === e) this.gone();
  }
  // Really closed, and nothing of the tour left on it
  gone() {
    const e = this.pe,
      s = this.ps;
    this.pe = this.ps = null;
    this.isOpen = this.moving = false;
    this.down = 0;
    if (e) {
      if (s.drag) this.ui.panel(false);
      for (const k of ["transform", "transform-origin", "opacity", "view-transition-name"]) e.style.removeProperty(k);
    }
    this.ui.shut();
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
      const u = $("u", e).style;
      u.transform = "scaleX(0)";
      if (i !== j) return;
      this.tw(ms, even, (p) => {
        u.transform = `scaleX(${p})`;
      });
      const g = $("svg", e).style;
      this.tw(420, even, (p) => {
        g.transform = `scale(${1 + 0.35 * arc(p)})`;
      });
    });
  }
  // Step 4 on small phones: the page scrolls a little further, so that enough of the dishes shows between text box and sheet
  dishesUp(s) {
    const top = dishes()[0]?.getBoundingClientRect().top,
      low = this.cb[1] + this.cb[3],
      pop = this.box(s.s)[1];
    if (!top) return null;
    return this.scrollTo(clamp(scrollY + clamp(170 - (pop - 6 - top + 11), 0, Math.max(0, top - low - 17)), 0, this.maxY()));
  }
  // The dishes that the filter changes: the first row, as far as the popup and the text box leave it free. Nothing if there is no room
  listBox(s) {
    const L = dishes().map((e) => e.getBoundingClientRect()),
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
      const { p, b } = this.chip(a);
      if (!(await this.press(p, b, { hold: i ? 0 : V.jumpPause }))) return;
      $(a.q)?.click();
      this.mark(i, V[a.wait]);
      this.leap(this.beside(a), V.backTime * 0.75, V.jumpHeight * (this.ph ? 0.4 : 0.5));
      await this.wait(V[a.wait]);
      if (dead()) return;
    }
    this.hitbox(s);
    await this.leap(this.stand(s.s), V.backTime * 1.1, V.jumpHeight * (this.ph ? 0.6 : 0.8));
    if (!dead()) this.settle(s.s);
  }

  /* --- step 5: the meeting --- */
  spark(x, y, z = 1) {
    const g = sv("g", {}, this.fx),
      u = this.u * this.k;
    const L = [...Array(10)].map((_, i) =>
        sv(
          "line",
          {
            stroke: i % 2 ? "var(--t-spark)" : "var(--t-white)",
            "stroke-width": i % 2 ? 5 * u : 4 * u,
            "stroke-linecap": "round",
          },
          g,
        ),
      ),
      B = sv("path", { d: STAR, fill: "var(--t-c2)", stroke: "var(--t-ink)", "stroke-width": 1.2 }, g);
    this.tw(520, out, (p) => {
      L.forEach((l, i) => {
        const a = (i * Math.PI) / 5,
          r0 = (13 + 26 * p) * u,
          r1 = (19 + 38 * p) * u;
        l.setAttribute("x1", x + Math.cos(a) * r0);
        l.setAttribute("y1", y + Math.sin(a) * r0);
        l.setAttribute("x2", x + Math.cos(a) * r1);
        l.setAttribute("y2", y + Math.sin(a) * r1);
      });
      B.setAttribute("transform", `translate(${x} ${y}) scale(${(1.2 + 0.9 * p) * u * z}) rotate(${40 * p})`);
      g.setAttribute("opacity", 1 - p * p * p);
      if (p === 1) g.remove();
    });
  }
  // Waits until an element has arrived (ok) and stood still for a moment: the site's own movements take their time, also with reduced motion
  async steady(q, ok) {
    const k = this.tok;
    let was = null;
    for (let i = 0; i < 18 && k === this.tok; i++) {
      const r = find(q)?.getBoundingClientRect(),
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
      const e = $("#mv.ready #pins .me"),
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
      [X, Y] = this.matePos,
      g = this.ph ? 36 : 47;
    const big = (this.bigger = this.ph ? 1 + (V.s5Size / 100 - 1) * 0.5 : V.s5Size / 100),
      G = g * big;
    this.xs = null;
    this.M({});
    this.mateOn(true);
    await this.walk([X + G, Y], (p) => {
      this.k = mix(1, big, io(part(p, 0.45, 1)));
      this.M({});
    });
    if (dead()) return;
    this.mate.classList.add("busy");
    await highFive(this, X, Y, G);
    this.M({});
    this.pose();
    if (dead()) return;
    await this.wait(V.s5After);
    if (dead()) return;
    await this.tw(260, io, (p) => {
      this.k = mix(big, 1, p);
      this.X = [X + mix(G, g, p), Y];
      this.M({});
      this.pose();
    });
    if (dead()) return;
    /* the other one waves goodbye, and is the map's own figure again */
    this.tw(1300, even, (p) => {
      const a = io(part(p, 0, 0.2)) * (1 - io(part(p, 0.8, 1)));
      this.M({ ra: (150 + 24 * Math.sin(p * 26)) * a });
      if (p === 1) this.mateOn(false);
    });
  }

  /* --- the text box --- */
  cardHtml(n) {
    const s = this.steps[n],
      route = this.app.route,
      no = route.indexOf(n) + 1;
    const bars = route
      .map(
        (i, j) =>
          `<button type="button" class="t-bb" data-a="go" data-n="${i}" aria-label="Step ${j + 1}: ${this.steps[i].h}"${i === n ? ' aria-current="step"' : ""}><s>${j < no ? "<u></u>" : ""}</s></button>`,
      )
      .join("");
    return `<div class="t-in"><div class="t-bars">${bars}</div><p class="t-k">${s.p}, step ${no} of ${route.length}</p><h2 id="tour-h">${s.h}</h2><p class="t-t" id="tour-t">${s.t}</p>${s.x2 || ""}
      <div class="t-row"><button type="button" class="t-no" data-a="skip">Skip</button><span></span>${n !== route[0] ? '<button type="button" data-a="back">Back</button>' : ""}<button type="button" class="t-go" data-a="next"><b>${n === route.at(-1) ? "Finish" : "Next"}</b></button></div></div>`;
  }
  // Where it stands: on phones at the bottom ("sheet") or so many px from the top, on wider screens in one of three places
  cardAt(e, key, width = 380) {
    const c = e.style;
    if (!this.ph)
      c.cssText = `width:${width}px;bottom:24px;border-radius:26px;left:${key === "bl" ? 24 : key === "mid" ? this.midX() : this.W0 - 24 - width}px`;
    else if (key === "sheet") c.cssText = "left:0;right:0;bottom:0;border-radius:28px 28px 0 0;border-width:1px 0 0";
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
    if (!old || old.n < n)
      this.tw(600, out, (p) => {
        bar.style.transform = `scaleX(${p * half})`;
      });
    else bar.style.transform = `scaleX(${half})`;
    const words = () => {
      if (!moved)
        txt.forEach((t, i) => {
          const d = old && old.n > n ? -1 : 1;
          this.tw(
            T,
            out,
            (p) => {
              t.style.opacity = p;
              t.style.transform = `translateX(${(1 - p) * 24 * d}px)`;
            },
            T && 100 + i * 70,
          );
        });
    };
    if (old && (old.key === key || !ph)) {
      const h0 = old.e.offsetHeight,
        h1 = e.offsetHeight,
        l0 = old.e.offsetLeft,
        l1 = e.offsetLeft;
      old.e.remove();
      words();
      return this.tw(l0 === l1 ? T : T * 1.5, io, (v) => {
        c.height = v === 1 ? "" : `${mix(h0, h1, v)}px`;
        if (l0 !== l1) c.left = `${mix(l0, l1, v)}px`;
      });
    }
    const from = ph && key !== "sheet" ? -1 : 1;
    if (old) {
      const q = old.e;
      this.tw(240, inn, (p) => {
        q.style.opacity = 1 - p;
        q.style.transform = `translateY(${p * 30 * (old.key === "sheet" ? 1 : -1)}px)`;
        if (p === 1) q.remove();
      });
    }
    words();
    const far = ph && key === "sheet" ? e.offsetHeight : 40;
    return this.tw(
      460,
      soft,
      (v) => {
        c.opacity = clamp(v * 1.5);
        c.transform = `translateY(${(1 - v) * far * from}px)`;
      },
      old ? 220 : 160,
    );
  }
  dropCard() {
    const c = this.cd,
      q = c?.e;
    this.cd = this.cb = null;
    if (!q) return;
    const y = this.ph ? (c.key === "sheet" ? q.offsetHeight : -60) : 20;
    this.tw(260, inn, (p) => {
      q.style.opacity = 1 - p * p;
      q.style.transform = `translateY(${p * y}px)`;
      if (p === 1) q.remove();
    });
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
  modal(end) {
    const m = (this.md = el("div", "t-modal", this.hud)),
      ph = this.ph,
      { full, quick, route } = this.app,
      more = full.length - quick.length;
    const steps = (n) => `${n} step${n === 1 ? "" : "s"}`,
      ic = (d) =>
        `<svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
    for (const [k, v] of [
      ["role", "dialog"],
      ["aria-labelledby", "tour-h"],
      ["aria-describedby", "tour-t"],
    ])
      m.setAttribute(k, v);
    m.innerHTML = end
      ? `<svg aria-hidden="true" width="64" height="64" viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="32" fill="var(--selected)"/><path d="m21 33 8 8 15-17" stroke="var(--accent)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1"/></svg>
      <h2 id="tour-h">That’s it, you’re ready</h2><p id="tour-t">To see the tour again, open the ⋮ menu and tap “Take the tour”.</p><button type="button" class="t-go" data-a="find">Find a place to study</button>
      ${route === quick && more ? `<button type="button" class="t-full" data-a="rest">Show me the other ${steps(more)}</button>` : ""}<button type="button" class="t-no" data-a="start">Start again</button>`
      : `<svg aria-hidden="true" width="64" height="64" viewBox="-3 -3 54 54"><circle cx="24" cy="24" r="27" fill="var(--accent)"/><g class="t-lens" transform="translate(1 1)"><circle cx="19" cy="19" r="11" stroke-width="3.5"/><path d="M28.1 28.2 37.5 37.2" stroke-width="6"/></g></svg>
      <h2 id="tour-h">Welcome to Room Finder</h2><p id="tour-t">A one-minute tour shows you how to find:</p>
      <ul><li>${ic("M12 6.6C10.3 5.2 7.7 4.7 3.5 4.9v13.3c4.2-.2 6.8.3 8.5 1.7 1.7-1.4 4.3-1.9 8.5-1.7V4.9c-4.2-.2-6.8.3-8.5 1.7ZM12 6.6v13.3")}A free seat</li><li>${ic("M4.500 3v5.200a3 3 0 0 0 6 0V3M7.500 3v18M17.500 14V3c-2 1.300-3.300 4.200-3.300 8 0 1.900 1.200 3 3.300 3Zm0 0v7")}Lunch</li><li>${ic("M9 4.2 3.2 6.4v13.4L9 17.6l6 2.2 5.8-2.2V4.2L15 6.4 9 4.2ZM9 4.2v13.4M15 6.4v13.4")}The way there</li></ul>
      ${quick.length ? `<button type="button" class="t-go" data-a="quick">Quick tour, ${steps(quick.length)}</button>` : ""}<button type="button" class="t-full" data-a="start">Full tour, ${steps(full.length)}</button><button type="button" class="t-no" data-a="done">Skip</button>`;
    const h = m.offsetHeight;
    if (!ph) {
      m.style.left = `${(this.W0 - m.offsetWidth) / 2}px`;
      m.style.top = `${(this.H0 - h) / 2}px`;
    }
    $("[data-a]", m).focus({ preventScroll: true });
    if (end) {
      const c = $("path", m);
      this.tw(
        460,
        out,
        (p) => {
          c.style.strokeDashoffset = 1 - p;
        },
        300,
      );
    }
    this.mv = (a) => {
      const s = m.style;
      if (ph) {
        s.transform = `translateY(${(1 - a) * h}px)`;
        s.boxShadow = "0 60px 0 var(--surface)";
        return;
      }
      s.opacity = clamp(a * 2);
      s.transform = a < 1 ? `perspective(1400px) rotateX(${(a - 1) * 70}deg)` : "";
    };
    if (end && !this.quiet && !this.still) this.party(m);
    return this.tw(520, soft, (v) => this.mv(v));
  }
  dropModal() {
    const m = this.md,
      f = this.mv,
      q = this.pt;
    this.md = null;
    this.pt = null;
    if (q)
      this.tw(240, out, (p) => {
        q.style.opacity = 1 - p;
        if (p === 1) q.remove();
      });
    if (!m) return null;
    $$("[id]", m).forEach((x) => x.removeAttribute("id"));
    return this.tw(300, io, (p) => {
      f(1 - p);
      if (p === 1) m.remove();
    });
  }

  /* --- Next: busy while he moves, with a guess of how long it takes, then done --- */
  walkMs(d) {
    return Math.max(200, (d / (this.ph ? V.walkSpeedPhone : V.walkSpeed)) * 1000);
  }
  guess(s, slid) {
    const far = (a, b) => this.walkMs(Math.hypot(a[0] - b[0], a[1] - b[1])),
      fr = (x, to) => V.frameClose + far(x, this.stand(to)) + V.frameOpen,
      pre = s.pre,
      first = pre ? pre.s : s.pop ? s.b : s.s,
      jump = V.jumpTime + 250;
    let t = 0,
      x = this.X;
    t = Math.max(x && this.F[2] < this.W0 ? fr(x, first) : 650, slid ? V.pageTime : 0, this.pe ? V.popClose : 0);
    x = this.stand(first);
    if (pre) {
      t += pre.g ? V.s1Card + 480 + V.s1Live : V[pre.wait];
      if (pre.meet) {
        const to = this.ph ? [this.W0 * 0.42, this.H0 * 0.43] : [this.W0 * 0.55, this.H0 * 0.44];
        t += 800 + far(x, to) + V.s5Scene + 260 + V.s5After;
        x = to;
      }
      t += s.scroll ? Math.max(V.s1Scroll, fr(x, s.s)) + 480 : fr(x, s.b);
    }
    if (s.pop) {
      t += V.jumpPause + jump + Math.max(this.popMs(s), s.drag ? 0 : V.backTime);
      if (s.acts) t += 480 + V.s4Open + V.jumpPause + 2 * jump + V.s4Once + V.s4Twice + V.backTime * 1.1;
    }
    return t;
  }
  setBusy(ms) {
    if (this.still || this.quiet) {
      this.dlg.classList.add("busy");
      return;
    }
    const k = (this.bk = (this.bk || 0) + 1),
      put = (p) => this.hud.style.setProperty("--pr", p);
    let t = 0,
      last = performance.now();
    this.dlg.classList.add("busy");
    put(0);
    if (!ms) return;
    const f = (now) => {
      if (this.bk !== k) return;
      t += Math.min(50, now - last);
      last = now;
      put(Math.min(0.97, t / Math.max(1, ms)));
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }
  setDone() {
    this.bk = (this.bk || 0) + 1;
    const was = this.dlg.classList.contains("busy");
    this.dlg.classList.remove("busy");
    const b = this.cd && $(".t-go", this.cd.e);
    if (b && was && !this.still && !this.quiet)
      b.animate([{ transform: "scale(1)" }, { transform: "scale(1.09)" }, { transform: "scale(1)" }], {
        duration: 320,
        easing: "ease-out",
      });
  }

  /* --- go to a step: 0 welcome, 1 to N, END, SHUT = closed --- */
  async go(n) {
    const k = this.tok + 1;
    await this.run(n);
    if (k !== this.tok) return false;
    this.setDone();
    if (n > 0 && n <= N && !this.quiet) this.nudge(k);
    return true;
  }
  async run(n) {
    const k = ++this.tok,
      dead = () => k !== this.tok;
    this.finish();
    await 0;
    if (dead()) return;
    this.finish();
    const prev = this.n,
      was = prev > 0 && prev <= N;
    this.n = n;
    this.dlg.dataset.step = n;
    this.want = true;
    this.hit.hidden = true;
    this.dk = 0;
    this.k = 1;
    this.fs = this.gs = this.xs = null;
    this.goal = null;
    this.pose();
    this.mateOn(false);
    this.fx.replaceChildren();
    this.dotOff();
    if (!(n > 0 && n <= N)) return this.outside(n);
    const s = (this.cs = this.steps[n]),
      pre = s.pre,
      first = pre ? pre.s : s.pop ? s.b : s.s,
      moves = this.ui.S.tab !== s.page;
    if (!was) {
      this.dropModal();
      const o = +this.ov.style.opacity || 0;
      this.tw(420, out, (p) => {
        this.ov.style.opacity = o * (1 - p);
      });
      this.F = [-40, -40, this.W0 + 80, this.H0 + 80, 40];
    }
    this.G = null;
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
        if (!first.map && !this.measure(first)) return;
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
    if (!first.map && !this.measure(first)) return this.app.missing(n);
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
      o = +this.ov.style.opacity || 0,
      ring = this.ring1,
      full = [-40, -40, this.W0 + 80, this.H0 + 80, 40];
    this.cs = null;
    this.G = null;
    this.dropCard();
    this.dropModal();
    if (this.X) this.fade();
    const { done } = this.app.outside(n) || {};
    if (!done) this.close();
    this.tw(420, out, (p) => {
      this.F = mixA(f, full, p);
      this.dimA = d * (1 - p);
      this.ring1 = ring * (1 - p);
      this.draw = 1;
      this.paint();
    });
    const veil = this.tw(420, out, (p) => {
      this.ov.style.opacity = mix(o, n === SHUT ? 0 : 0.66, p);
    });
    return n === SHUT ? Promise.all([veil, done]) : this.modal(n === END);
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
    if (pre.meet && !this.still && !this.quiet && (await this.mapReady())) await this.meet();
    if (dead()) return false;
    const bar = this.bar,
      half = () =>
        this.tw(700, io, (p) => {
          bar.style.transform = `scaleX(${0.5 + 0.5 * p})`;
        });
    if (s.scroll) {
      if (!this.measure(s.s) || find(s.s.q[0]) === find(pre.s.q[0])) {
        half();
        return false;
      } // no place without a count today
      this.G = this.gs = null;
      this.paint();
      half();
      const y = Math.max(scrollY, this.yEnd(s.s));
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
      this.hit.setAttribute("aria-label", `${this.isOpen ? "Close" : "Open"} the ${s.what}`);
    }
  }
  async show(s) {
    const k = this.tok;
    this.mark(-1);
    if (!(await this.press(this.tp(s), this.box(s.b), { pulse: 1 }))) return;
    if (!s.solo) {
      this.G = [...this.box(s.b)];
      this.gs = s.b;
    }
    const o = this.open(s);
    if (!this.isOpen) {
      await this.grow(s.b, s);
      return;
    }
    this.hitbox(s);
    if (s.c0) this.card(this.n);
    else this.makeRoom(s.s);
    await Promise.all([o, s.acts && this.ph && this.dishesUp(s), this.grow(s.s, s)]);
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
    this.k = 1;
    this.mateOn(false);
    this.dk = 0;
    this.fs = this.gs = this.xs = null;
    if (this.want) return this.show(s);
    this.isOpen = false;
    if (this.pe && !(await this.press(s.x ? this.mid(s.x) : this.tp(s), null))) return;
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
      this.quiet = false;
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

/* ui, from app.js: S the app's state, minutes(building) how far to walk, has() what there is to show, still() nothing may move,
   begin() the pages as a new visitor sees them, always with the same content (it gives back a function that puts everything back), redraw(), show(page),
   open(link), shut() every popup, panel(up) and unpick() on the map, clean() the menu without filters, warm() the map's files,
   started() so that it doesn't come by itself again */
let starting = null;
export const startTour = (ui) => (starting ??= openTour(ui).finally(() => { starting = null; }));
async function openTour(ui) {
  if ($("#tour")) return;
  await css();
  const from = ui.S.tab,
    back = await ui.begin(),
    has = ui.has(),
    can = [1, 2, 3, 4, 5, 6, 7].filter((n) => (n === 4 ? has.dishes : n > 5 || has.places));
  const dlg = el("dialog", "tour", document.body),
    over = new AbortController(),
    on = (type, fn, where = window) => where.addEventListener(type, fn, { capture: true, passive: false, signal: over.signal });
  dlg.id = "tour";
  dlg.setAttribute("aria-label", "Guided tour");
  document.documentElement.classList.add("tour-on");
  dlg.showModal();
  const app = {
    full: can,
    quick: QUICKSTEPS.filter((n) => can.includes(n)),
    route: can,
    n: 0,
    stage: null,
    next(d) {
      const { route, n } = app,
        i = route.indexOf(n);
      return n === 0 ? (d > 0 ? route[0] : 0) : n >= END ? (d > 0 ? END : route.at(-1)) : (route[i + d] ?? (d > 0 ? END : 0));
    },
    go(n) {
      if (app.n === SHUT) return null;
      if (n > 0 && n <= N && !app.route.includes(n)) app.route = app.full;
      if (n > 0 && n <= N) {
        ui.started();
        if (app.route[app.route.indexOf(n) + 1] === 5) ui.warm();
      }
      app.n = n;
      return app.stage.go(n).catch((e) => {
        console.warn(e);
        app.stage.setDone();
      }); // Next and Skip still work
    },
    // A step whose spot isn't on the page after all is left out
    missing(n) {
      const at = app.route.indexOf(n);
      for (const k of ["full", "quick", "route"]) app[k] = app[k].filter((x) => x !== n);
      setTimeout(() => app.go(app.route[at] ?? END));
    },
    // Behind the welcome card is the page the tour was started on, behind the last one the start page
    outside(n) {
      const now = ui.S.tab,
        page = n === END ? "home" : from;
      if (n !== SHUT)
        return now === page
          ? null
          : app.stage.slide(now, page, () => {
              app.stage.gone();
              ui.show(page);
            });
      if (app.drawn && !app.left && now !== (app.to || from)) return app.stage.slide(now, app.to || from, app.undo);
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
  const finish = () => {
    cancelAnimationFrame(app.raf);
    app.stage.tok++;
    app.stage.finish();
    // the page doesn't come in once more now that its own animations are allowed again
    for (const e of $$("#main .view, #mv .mside")) e.style.animation = "none";
    $(".lead")?.classList.remove("swap");
    document.documentElement.classList.remove("tour-on", "tour-mate", "tour-slide");
    if (dlg.open) dlg.close();
    dlg.remove();
  };
  const leave = () => app.end();
  const nav = (d) => {
    if (app.n === 0 && d > 0) app.route = app.quick.length ? app.quick : app.full;
    app.go(app.next(d));
  };
  const build = (n) => {
    const s = new Stage(ui, app, dlg),
      old = app.stage;
    if (old) {
      old.tok++;
      old.finish();
      old.gone();
      old.root.remove();
    }
    app.stage = s;
    return n === undefined ? null : s.jump(n);
  };
  const DO = {
    go: (b) => app.go(+b.dataset.n),
    next: () => app.go(app.next(1)),
    back: () => app.go(app.next(-1)),
    hit: () => app.stage.toggle(),
    skip: leave,
    done: leave,
    find: () => app.end("study"),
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
  });
  on("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopPropagation();
    dlg.classList.add("t-keys");
    if (e.key === "Escape") {
      e.preventDefault();
      leave();
      return;
    }
    if (e.key === "ArrowRight" && app.n < END) nav(1);
    if (e.key === "ArrowLeft" && app.n > 0) nav(-1);
    if (e.key === "Tab") tab(e);
    else if (/^(Arrow|Page|Home|End)/.test(e.key) || (e.key === " " && !e.target.closest?.("button"))) e.preventDefault();
  });
  const tab = (e) => {
    const L = $$("button:not([hidden])", dlg).filter(shown),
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
      leave();
    }); // the browser's own Back: stay where it went
  let turn = 0;
  on("resize", () => {
    const s = app.stage,
      W = dlg.clientWidth,
      H = dlg.clientHeight;
    if (W === s.W0 && Math.abs(H - s.H0) < 120) {
      s.H0 = H;
      if (s.cd) s.cb = [s.cd.e.offsetLeft, s.cd.e.offsetTop, s.cd.e.offsetWidth, s.cd.e.offsetHeight];
      return;
    }
    clearTimeout(turn);
    turn = setTimeout(() => {
      if (app.n !== SHUT) build(app.n);
    }, 200);
  });
  build();
  const f = () => {
    app.stage.follow();
    app.raf = requestAnimationFrame(f);
  };
  app.raf = requestAnimationFrame(f);
  app.go(0);
}
