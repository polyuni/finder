// The steps of the guided tour, for both tours (the live one in tour.js, the one from pictures in pictures.js), and the marks on the
// pages they point at. To change a step or add one, this file and its texts in site/i18n/ are enough (README, "Guided tour").
import { t as tx } from "../i18n.js";

/* ==================== THE MARKS ====================
   Every element of the pages that the tour points at has data-tour="<mark>": classes change with the design, marks stay. All of them are
   listed here; scripts/test_tour_content.mjs compares the list with the pages. Some elements have a second word for their state: "place closed" */
export const MARKS = [
  // The bar at the top
  "when", // the button with the day and time
  "menu-button", // the ⋮ button
  "menu", // the ⋮ menu
  // Study places
  "campus", // the button that opens the campuses
  "counted", // the line that says when it was counted
  "place", // the card of a study place
  "count", // how full it is, on a card and in the list of the map
  "no-count", // “No live data” on a card
  "place-sheet", // the popup of a place
  // Mensa
  "filters", // the button that opens the filters
  "dish", // the card of a dish
  "beef", // the filter for beef
  // The popup under a button (campuses, filters, day and time), and what is in it
  "sheet", // the popup itself
  "close", // the X of a popup
  "university", // both, ETH or UZH
  "building-search", // the search for a building
  "days", // the days and the time
  // Map
  "map", // the map
  "me", // the figure on the map
  "panel", // the panel with the list
  "handle", // the handle of the panel
  "buildings", // what scrolls in the panel
  "building", // a building in the list
  "building-photo", // the photo of a building that is open in the list
  // A second word behind "place" and "building"
  "closed", // it is closed that day
];

/* ==================== FINDING THEM ==================== */
const shown = (e) => !!e?.getClientRects().length;
const has = (e, name) => !!e.querySelector(`[data-tour~="${name}"]`);
const isClosed = (e) => e.matches('[data-tour~="closed"]');
export const marked = (name, el = document) => [...el.querySelectorAll(`[data-tour~="${name}"]`)].filter(shown);
// q: a mark, or a function that picks one of several elements
export const findMark = (q) => (typeof q === "function" ? q() : marked(q)[0] || null);
export const nameOf = (q) => (typeof q === "function" ? q.name : q);

const openPlaces = () => marked("place").filter((e) => !isClosed(e));
const livePlaces = () => openPlaces().filter((e) => has(e, "count"));
const firstCard = () => livePlaces()[0] || openPlaces()[0] || marked("place")[0];
const countedLine = () => (livePlaces().length ? marked("counted")[0] : null);
const noCount = () => openPlaces().find((e) => has(e, "no-count"));
// The place with a count above the first one without
const liveAbove = () => {
  const x = noCount()?.getBoundingClientRect().left,
    L = livePlaces();
  return L.filter((e) => Math.abs(e.getBoundingClientRect().left - x) < 4).at(-1) || L.at(-1);
};
export const countAbove = () => {
  const e = liveAbove();
  return e && marked("count", e)[0];
};
const firstDish = () => marked("dish")[0];
// The building that is open in the map's list
export const openBuilding = () => marked("building-photo")[0]?.closest('[data-tour~="building"]') || null;
// On the map's list: a building with a count, 3 to 4 minutes away: so there is a way to show, and the figure walks next to the
// open card. choose() picks it when the map is drawn, and scrolls the list to it; from then on it stays that one
const listCard = (minutes) => {
  let id = "";
  const best = () => {
    const all = marked("building"),
      L = all.filter((e) => !isClosed(e) && minutes(e.dataset.li) > 1),
      near = L.filter((e) => [3, 4].includes(minutes(e.dataset.li)));
    return near.find((e) => has(e, "count")) || near[0] || L[0] || all[0];
  };
  const inList = () => (id && marked("building").find((e) => e.dataset.li === id)) || best();
  return Object.assign(inList, {
    choose() {
      id = "";
      const row = best();
      id = row?.dataset.li || "";
      row?.scrollIntoView({ block: "center", behavior: "instant" });
    },
  });
};

/* ==================== THE STEPS ====================
   One entry for each: what both tours share, then where everything is on a desktop and on a phone.
   page: the page it is on, at: how the text box calls that page, h: its heading, quick: also in the quick tour
   wants: "places" or "dishes", without any of them the step isn't in the tour
   t: the text, x2: what comes below it
   rest: where on the page it begins: the mark whose top is that many px below the top of the window
   s: the spot that gets the frame, g: a second one next to it (it may be missing)
   b: the button he jumps on, tp: where on it, x: where he closes it, what: its name for the button in the frame (tour.open, tour.close)
   needs: marks that have to be in the popup besides s and x
   pre: a first spot shown before (no extra Next), acts: taps inside the popup, list: what the taps change
   pop: k: how it opens, q: what opens. solo: the button gets no frame of its own. c, c0: where the text box is (c0: until it opens)
   A spot is what gets a frame. q: a mark or a function (a list of them gets one frame around all), pad: the space around it in px
   (left, top, right, bottom, or one number for all), r: the radius of the corners. The page draws itself again now and then, so a spot
   looks for its element each time it is measured. The tour from pictures finds it by its mark, or by the name of the function */
export const spot = (q, pad, r, more) => ({ q: [q].flat(), pad: typeof pad === "number" ? [pad, pad, pad, pad] : pad, r, ...more });

const TAPS = () => `<div class="t-taps">
  <div class="t-tp"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 13 5 5L20 6"/></svg><small>${tx("tour.tapOnce")}</small><b>${tx("tour.onlyBeef")}</b><u></u></div>
  <div class="t-tp no2"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg><small>${tx("tour.tapTwice")}</small><b>${tx("tour.noBeef")}</b><u></u></div></div>`;
const noLive = () => tx("full.noLive").replaceAll(" ", "\u00a0");
const BEEF = [{ q: "beef", wait: "s4Once" }, { q: "beef", wait: "s4Twice" }];

const steps = (inList) => [
  {
    page: "study", at: "page.study", h: "tour.s1", wants: "places", quick: true,
    desktop: { t: tx("tour.t1", { label: noLive() }), rest: ["campus", 95], pre: { s: spot(firstCard, 10, 26), g: spot(countedLine, [10, 11, 11, 11], 14) }, scroll: 1, s: spot(noCount, 10, 26), g: spot(liveAbove, 10, 26) },
    phone: { t: tx("tour.t1Phone", { label: noLive() }), rest: ["campus", 84], pre: { s: spot(firstCard, 8, 24), g: spot(countedLine, [8, 8, 10, 5], 12), st: (b) => [b[0] + b[2] + 23, b[1] + b[3] - 5] }, scroll: 1,
      s: spot(noCount, 8, 24), g: spot(countAbove, [10, 9, 10, 9], 14) },
  },
  {
    page: "study", at: "page.study", h: "tour.s2", wants: "places", what: "campus", needs: ["university", "building-search"], x: "close",
    desktop: { t: tx("tour.t2"), rest: ["campus", 95], s: spot("sheet", 8, 28), b: spot("campus", [10, 3, 9, 7], 20), pop: { k: "pop", q: "sheet" } },
    phone: { t: tx("tour.t2Phone"), rest: ["campus", 84], s: spot(["university", "building-search"], [8, 7, 8, 10], 24), b: spot("campus", 4, 26), solo: 1, pop: { k: "sheet", q: "sheet" } },
  },
  {
    page: "study", at: "page.study", h: "tour.s3", wants: "places", what: "place", x: "close",
    desktop: { t: tx("tour.t3"), rest: ["campus", 95], s: spot("place-sheet", 3, 30), b: spot(firstCard, 10, 26), solo: 1, c: "bl", pop: { k: "side", q: "place-sheet" } },
    phone: { t: tx("tour.t3"), rest: ["campus", 84], s: spot("place-sheet", [-4, -3, -4, -4], 28), b: spot(firstCard, 8, 24), solo: 1, pop: { k: "sheet", q: "place-sheet" } },
  },
  {
    page: "mensa", at: "page.mensa", h: "tour.s4", wants: "dishes", quick: true, what: "filters", x: "close", x2: TAPS(), acts: BEEF,
    desktop: { t: tx("tour.t4"), rest: ["filters", 87.5], pre: { s: spot(firstDish, 10, 30), wait: "s4Menu" }, s: spot("sheet", 4, 26), b: spot("filters", 6, 26), c: "mid", list: 30, pop: { k: "pop", q: "sheet" } },
    // the sheet only opens halfway, so the dishes behind it stay visible
    phone: { t: tx("tour.t4Phone"), rest: ["filters", 97], pre: { s: spot(firstDish, [8, 8, 8, 4], 26), wait: "s4Menu" }, s: spot("sheet", [-5, 2, -5, -4], 28), b: spot("filters", 4, 24), solo: 1, c: 12, c0: "sheet",
      end: (b) => [b[0] + b[2] - 33, b[1] + 2], list: 24, pop: { k: "sheet", q: "sheet", half: 368 } },
  },
  {
    page: "map", at: "page.map", h: "tour.s5", wants: "places", quick: true,
    desktop: { t: tx("tour.t5"), pre: { s: spot("map", 0, 26, { map: 1 }), wait: "s5Map", meet: 1 }, s: spot(inList, 6, 26), b: spot(inList, 6, 24), solo: 1, x: "building-photo", what: "card", pop: { k: "expand", q: openBuilding } },
    phone: { t: tx("tour.t5Phone"), pre: { s: spot("map", 0, 26, { map: 1 }), wait: "s5Map", meet: 1 }, s: spot("panel", [-5, -5, -5, -5], 26), b: spot(["handle", "panel"], [-4, 3, -4, -3], 26), solo: 1, tp: "handle", drag: 1, x: "handle",
      c: 12, what: "panel", pop: { k: "sheet", q: "panel" } },
  },
  {
    page: "map", at: "page.map", h: "tour.s6", what: "menu",
    desktop: { t: tx("tour.t6"), s: spot("menu", 4, 24), b: spot("menu-button", [8, 7, 8, 5], 25), pop: { k: "pop", q: "menu" } },
    phone: { t: tx("tour.t6Phone"), s: spot("menu", 4, 24), b: spot("menu-button", [8, 7, 8, 5], 25), pop: { k: "pop", q: "menu" } },
  },
  {
    page: "home", at: "tour.everyPage", h: "tour.s7", what: "when", needs: ["days"], x: "close",
    desktop: { t: tx("tour.t7"), s: spot("sheet", [5, 2, 5, 5], 26), b: spot("when", 6, 25), pop: { k: "pop", q: "sheet" } },
    phone: { t: tx("tour.t7Phone"), s: spot("sheet", [-5, 6, -5, -5], 28), b: spot("when", 6, 25), c: 74, pop: { k: "sheet", q: "sheet" } },
  },
];
// → [null, step 1, step 2, …] for this kind of device. minutes(building): how far it is to walk
export const stepsFor = (isPhone, minutes) =>
  [null, ...steps(listCard(minutes)).map(({ desktop, phone, at, h, ...both }) => ({ ...both, p: tx(at), h: tx(h), ...(isPhone ? phone : desktop) }))];

export const COUNT = steps(() => null).length;

/* ==================== WHAT A STEP NEEDS ==================== */
const names = (...list) => [...new Set(list.flat().filter(Boolean).map(nameOf))];
// On its page before he starts, and in the popup once it is open. If one of them isn't there the step is left out
export const needsOnPage = (s) => [...new Set([s.rest?.[0], s.pre?.s.q[0], ...(s.b || s.s).q, s.tp].flat().filter(Boolean))].filter((q) => !(s.scroll && q === s.s.q[0]));
export const needsInPopup = (s) => (s.pop ? [...new Set([s.pop.q, ...s.s.q, s.x, ...(s.needs || []), ...(s.acts || []).map((a) => a.q)].filter(Boolean))] : []);
// Everything it has a frame or a tap for, also what may be missing: the pictures need a place for each
export const spotsOf = (s) => [...new Set([...needsOnPage(s), ...needsInPopup(s), ...(s.pre?.g?.q || []), ...s.s.q, ...(s.g?.q || [])])];

// Do the pictures still belong to these steps? The same text here and in the set of pictures means yes: it has what the steps point at, how
// their popups open and what the text boxes say. How far a frame is from its element isn't in it, that doesn't change a picture
export const fitOf = (list) => {
  const text = JSON.stringify(list.slice(1).map((s) => [s.page, s.p, s.h, s.t, s.x2, names(needsOnPage(s)), names(needsInPopup(s)), names(spotsOf(s)), s.pop && [s.pop.k, nameOf(s.pop.q), s.pop.half], s.drag, (s.acts || []).length]));
  let sum = 5381;
  for (let i = 0; i < text.length; i++) sum = ((sum * 33) ^ text.charCodeAt(i)) >>> 0;
  return sum.toString(36);
};
