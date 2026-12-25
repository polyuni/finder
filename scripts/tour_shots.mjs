// For render_tour.mjs: the live tour on a phone with nothing moving, what is where on its pages and popups, and pictures of every part.
import { NODRAW, clockAt } from "./tour_site.mjs";

export const WIDTH = 390, HEIGHTS = [640, 800, 960], HIGH = HEIGHTS.at(-1); // the last one is the one the pictures are made at
const SHARP = 3, QUALITY = .4; // so sharp that a lower quality can't be seen, and a phone loads about 1.1 MB
// What stays where it is while the page scrolls
export const FIXED = { brand: ".brand", tools: ".tools", bar: "#tabs", wx: ".wxout", osm: ".osm", zoom: "#mv .mzoom", dock: "#mv.sidehid .mside", handle: "#mv.sidehid .mhide" };
const SCROLLS = "#hero, #main, #foot";

/* ---- The photos of ETH's study places and dishes: each is asked for once ---- */
const photos = new Map();
export const photosMissing = () => [...photos.values()].filter((x) => x.failed).length;
function photo(url) {
  if (!photos.has(url)) {
    const kept = { failed: false };
    kept.answer = fetch(url, { signal: AbortSignal.timeout(20e3) }).then(async (r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return { contentType: r.headers.get("content-type") || "image/jpeg", body: Buffer.from(await r.arrayBuffer()) };
    }).catch(() => { kept.failed = true; return null; });
    photos.set(url, kept);
  }
  return photos.get(url).answer;
}

/* ---- The live tour at its first step ---- */
// season: what it shows (site/js/tour/season.js), wears: false when the seasons are switched off. sharp: for pictures, else only to measure.
// draws: the 3D map is drawn, else only its labels are there. photos: ETH's photos, else the buildings and the plain tile
export async function openTour(browser, root, { height = HIGH, mode = "dark", language = "en", season, wears = true, sharp = false, draws = false, withPhotos = false }) {
  const context = await browser.newContext({ viewport: { width: WIDTH, height }, isMobile: true, hasTouch: true, deviceScaleFactor: sharp ? SHARP : 1, reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "Europe/Zurich" });
  await context.addInitScript(`globalThis.tourAtOnce = true; ${clockAt(noonOf(season))}`); // each step is there at once
  await context.addInitScript(draws ? SAME : NODRAW);
  await context.route((url) => !url.href.startsWith(root), async (route) => { // nothing else is asked for a picture
    const url = route.request().url(), body = withPhotos && /(^|\.)ethz\.ch$/.test(new URL(url).hostname) ? await photo(url) : null;
    return body ? route.fulfill(body) : route.abort();
  });
  await context.route("**/js/test/load.js", (route) => route.abort()); // its line in the menu
  const page = await context.newPage(), t = { page, sharp, end: () => context.close(), error: null };
  page.on("pageerror", (e) => { t.error ??= e; });
  await page.goto(`${root}robots.txt`);
  await page.evaluate((kept) => { for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, JSON.stringify(v)); }, { at: "HG", theme: mode, lang: language, tour: { done: true } });
  await page.goto(`${root}#home`);
  await page.waitForFunction(() => document.querySelector("#main")?.firstChild).catch(() => { throw t.error || new Error("the start page never got ready"); });
  await page.evaluate(async () => {
    window.wait = async (ok) => { for (const end = Date.now() + 40e3; !ok();) { if (Date.now() > end) throw new Error(`waited too long for ${ok}`); await new Promise((go) => { setTimeout(go, 20); }); } };
    window.steps = await import("./js/tour/steps.js"); await document.fonts.ready;
    document.head.insertAdjacentHTML("beforeend", "<style>.tour { visibility: hidden !important; } #pins .me { visibility: hidden !important; } *, ::before, ::after { transition: none !important; }</style>");
  });
  await begin(t, season, wears);
  return t;
}
// Trees, people and trams are where they were in the last pictures: chance always gives the same numbers, and the map's own time stands still
const SAME = "{ let n = 1; Math.random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; }";
const noonOf = (season) => Date.parse(`${season.day}T12:00:00+01:00`);
// The tour begins, or once more in another season: that is much quicker than another page
export async function begin(t, season, wears = true) {
  await t.page.evaluate(async ([moment, isWorn, ratio]) => {
    const click = (q) => document.querySelector(q).click(), { wait } = window;
    if (window.stage) { window.stage.app.end(); await wait(() => !document.querySelector("#tour")); }
    window.setClock(moment); click('[data-act="menu"]'); click('#dmenu [data-act="tour"]');
    await wait(() => document.querySelector("#tour[data-step='0']:not(.busy)"));
    const { stage } = document.querySelector("#tour"); Object.assign(window, { stage, sharp: ratio });
    Object.assign(stage.ui.S, { seasons: isWorn, wx: true }); // the weather is on the map, as for nearly everybody
    click('#tour [data-a="start"]'); await wait(() => document.querySelector("#tour:not([data-step='0'], .busy)"));
    stage.quiet = true; stage.fs = stage.gs = null;
  }, [noonOf(season), wears, t.sharp ? SHARP : 0]);
  if (t.error) throw t.error;
}
// Everything has arrived. t.quick: not needed now, only what it says is looked at (see photograph in render_tour.mjs)
export const settled = ({ page, quick }) => page.evaluate(async (isQuick) => {
  if (isQuick) { await new Promise((go) => { setTimeout(go, 60); }); return; }
  const slow = Date.now() + 5000;
  await window.wait(() => Date.now() > slow || [...document.images].every((im) => im.complete || im.loading === "lazy"));
  await new Promise((go) => { setTimeout(go, 300); });
}, !!quick);
// A page of the tour, without a popup, scrolled to where step n begins
export async function openPage(t, name, n) {
  await t.page.evaluate(async ([to, step, isQuick]) => {
    const { stage } = window;
    stage.gone(); if (stage.ui.S.tab !== to) stage.ui.show(to);
    stage.cs = stage.steps[step]; stage.ui.clean(); stage.arrange(stage.cs);
    if (to !== "map") { stage.scrollNow(stage.restY(stage.cs)); return; }
    await window.wait(() => document.querySelector("#mv.ready"));
    const E = stage.ui.map3d();
    Object.defineProperty(E, "clock", { get: () => 100, set() {}, configurable: true });
    if (window.sharp && E.o.ratio !== window.sharp) { E.o.ratio = window.sharp; E.size(E.w, E.h, E.shift); }
    if (!isQuick) await new Promise((go) => { setTimeout(go, 700); });
  }, [name, n, !!t.quick]);
  await settled(t);
}
export async function openPopup(t, n) {
  await t.page.evaluate((step) => {
    const { stage } = window; stage.open(stage.steps[step]); if (stage.pe) stage.pe.style.translate = "";
    // Nothing moves here, so the menu has this one switched off. On the picture it is as nearly everybody has it: on
    document.querySelector('#dmenu [data-act="still"]')?.setAttribute("aria-checked", "true");
  }, n);
  await settled(t);
}
export async function tap(t, n, i) {
  await t.page.evaluate(([step, at]) => { const { stage } = window; stage.tap(stage.steps[step].acts[at], at); }, [n, i]);
  await settled(t);
}
// What each step is, as far as the pictures need it. missing: the mark that isn't on its page. fit: see steps.js
export const stepsIn = ({ page }) => page.evaluate(() => {
  const { stage, steps } = window;
  return { fit: steps.fitOf(stage.steps), steps: stage.steps.map((s, n) => s && { n, page: s.page, taps: (s.acts || []).length, half: s.pop?.half, covered: (s.c ?? "sheet") === "sheet", opens: !!s.pop, q: s.pop && steps.nameOf(s.pop.q), kind: s.drag ? "panel" : s.pop?.k }).slice(1) };
});
export const missingOnPage = ({ page }, n) => page.evaluate((step) => { const { stage, steps } = window; return stage.missing(steps.needsOnPage(stage.steps[step])) || null; }, n);
export const missingInPopup = ({ page }, n) => page.evaluate((step) => { const { stage, steps } = window; return stage.missing(steps.needsInPopup(stage.steps[step])) || null; }, n);

/* ---- Where things are, in the window, for the page and the popup that are open ---- */
export const survey = ({ page }, name) => page.evaluate(([tab, parts]) => {
  const { stage, steps } = window, box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
  const names = new Map(stage.steps.filter((s) => s?.page === tab).flatMap((s) => steps.spotsOf(s)).map((q) => [steps.nameOf(q), q]));
  if (tab === "map") names.set("handle", "handle").set("panel", "panel").set("me", "me"); // the free part of the map, and the figure on it
  const pop = stage.pe, marks = { page: {}, pop: {}, nav: {}, dock: {} };
  const isInPop = (e) => pop?.contains(e) && e !== pop;
  for (const [k, q] of names) {
    const e = stage.find(q); if (!e?.getClientRects().length || e === pop) continue;
    marks[isInPop(e) ? "pop" : e.closest(".tools") ? "nav" : e.closest(".mside") ? "dock" : "page"][k] = box(e);
  }
  const dishes = stage.dishes(); if (dishes.length) marks.page.dishes = dishes.slice(0, 6).map(box);
  const seen = (q) => { const e = document.querySelector(q); return e?.getClientRects().length && getComputedStyle(e).visibility !== "hidden" ? box(e) : null; };
  const css = pop && getComputedStyle(pop);
  return {
    y: scrollY, high: document.documentElement.scrollHeight, marks,
    fixed: Object.fromEntries(Object.entries(parts).map(([k, q]) => [k, seen(q)])),
    pop: pop && { box: box(pop), handle: (pop.matches(".mside") && seen("#mv .mhide")) || null, round: ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((c) => parseFloat(css[`border${c}Radius`]) || 0) },
  };
}, [name, FIXED]);
// What a part says and looks like, to compare it between two seasons: no numbers of the data, and only the pictures that are shown
export const htmlOf = ({ page }, q) => page.evaluate((sel) => {
  const attributes = ["style", "aria-pressed", "aria-checked", "aria-selected", "hidden"];
  const say = (e) => {
    if (e.nodeType === 3) return e.data;
    if (e.nodeType !== 1 || e.matches("[data-pic]:not(.on)") || !e.getClientRects().length) return "";
    const more = attributes.map((name) => e.getAttribute(name)).join(), picture = e.dataset.src || e.getAttribute("src") || e.getAttribute("href")?.match(/^#[a-z]+$/) || "";
    return `<${e.localName} ${e.getAttribute("class") || ""} ${more} ${picture}>${[...e.childNodes].map(say).join("")}`;
  };
  return (sel ? [...document.querySelectorAll(sel)] : [window.stage.pe]).filter(Boolean).map(say).join("");
}, q);
export const pageHtml = (t, name) => htmlOf(t, name === "map" ? "#pins" : SCROLLS);

/* ---- Pictures ---- */
export const whole = ([x, y, w, h]) => { const l = Math.floor(x), t = Math.floor(y); return [l, t, Math.min(WIDTH, Math.ceil(x + w)) - l, Math.min(HIGH, Math.ceil(y + h)) - t]; };
const HIDE = ".nav, #tabs, #bsheet, #bsback, #dmenu, #sheet { visibility: hidden !important; } dialog::backdrop { display: none !important; }";
const SCENE = ".nav, #tabs, #mv > :not(.gl) { visibility: hidden !important; }";
// Only this one thing, with nothing behind it
const only = (q) => `html, body, main, .mapv { background: none !important; } body * { visibility: hidden !important; } ${q}, ${q} * { visibility: visible !important; } ${q} { box-shadow: none !important; } #pins .me, #pins .me * { visibility: hidden !important; } dialog::backdrop { display: none !important; }`;
async function shoot({ page }, css, [x, y, width, height], isLoose) {
  await page.evaluate((text) => document.head.insertAdjacentHTML("beforeend", `<style id="shoot">${text}</style>`), css);
  const png = await page.screenshot({ clip: { x, y, width, height }, omitBackground: !!isLoose, animations: "allow" });
  await page.evaluate(() => document.querySelector("#shoot").remove());
  return png;
}
export const shootThing = (t, q, box) => shoot(t, only(q), box, true);
export async function shootPopup(t, box) {
  await t.page.evaluate(() => { window.stage.pe.dataset.shoot = ""; });
  const png = await shoot(t, only("[data-shoot]"), box, true);
  await t.page.evaluate(() => { delete window.stage.pe.dataset.shoot; });
  return png;
}
export const shootList = (t) => shoot(t, HIDE, [0, 0, WIDTH, HIGH - 320]);
export const shootScene = (t, box) => shoot(t, SCENE, box);
// A part of a page that scrolls. box: in px of the page
export async function shootPart(t, [x, y, w, h]) {
  await t.page.evaluate((to) => scrollTo({ top: to, behavior: "instant" }), y); await settled(t);
  return shoot(t, HIDE, [x, y - await t.page.evaluate(() => scrollY), w, h]);
}

/* ---- What is done with the pictures afterwards, in a page of its own ---- */
export async function darkroom(browser) {
  const context = await browser.newContext(), page = await context.newPage();
  await page.evaluate(() => {
    window.read = async (data) => { const im = new Image(); im.src = `data:image/png;base64,${data}`; await im.decode(); return im; };
    window.pixels = (im) => { const c = Object.assign(document.createElement("canvas"), { width: im.width, height: im.height }), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
  });
  return {
    end: () => context.close(),
    // PNG → WebP, or only a part of it. box in px of the page
    webp: (png, box) => page.evaluate(async ([data, part, quality]) => {
      const im = await window.read(data), [x, y, w, h] = part || [0, 0, im.width, im.height], c = Object.assign(document.createElement("canvas"), { width: w, height: h });
      c.getContext("2d").drawImage(im, -x, -y); return c.toDataURL("image/webp", quality).split(",")[1];
    }, [png.toString("base64"), box && box.map((v) => v * SHARP), QUALITY]).then((data) => Buffer.from(data, "base64")),
    // The part in which two pictures differ, in px of the page; null if they are the same
    change: (a, b) => page.evaluate(async ([p, q, k]) => {
      const A = window.pixels(await window.read(p)), B = window.pixels(await window.read(q)); let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
      for (let i = 0; i < A.data.length; i += 4) {
        if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) <= 6) continue;
        const n = i / 4, x = n % A.width, y = (n / A.width) | 0;
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
      if (x1 < 0) return null;
      const lo = (v) => Math.max(0, Math.floor(v / k) - 1), l = lo(x0), t = lo(y0), end = (v, all) => Math.min(all / k, Math.ceil((v + 1) / k) + 1);
      return [l, t, end(x1, A.width) - l, end(y1, A.height) - t];
    }, [a.toString("base64"), b.toString("base64"), SHARP]),
  };
}
