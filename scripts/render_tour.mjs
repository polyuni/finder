// The pictures of the guided tour on iPhones (site/img/tour/<language>/, see README "Guided tour"). Opens the live tour on a phone in
// Chromium, takes every page and popup it shows apart, and writes down where everything on them is (boxes.json). Run it again after a
// change of the design, of the tour's steps or of its content, and look at the result:
//   node scripts/render_tour.mjs [language, "en" if left out]
// Needs Playwright. The photos of ETH's study places and dishes come from ETH's servers, as on the site; if they can't be reached, or with
// --no-photos behind the language, the buildings and the plain tile stand in their place.
import { createServer } from "node:http";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { extname, join } from "node:path";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"))); }

const LANGUAGE = process.argv[2] || "en", PHOTOS = !process.argv.includes("--no-photos");
const SITE = new URL("../site/", import.meta.url).pathname, OUT = join(SITE, "img/tour", LANGUAGE);
const WIDTH = 390, HEIGHTS = [640, 800, 960], HIGH = HEIGHTS.at(-1); // the last one is the one the pictures are made at
const SHARP = 3, QUALITY = .75, SLICE = 640; // pictures of at most so many px, so that the phone doesn't have to cut them up
const PAGES = { study: 1, mensa: 4, map: 5, home: 7 }; // each page, and a step that shows it
const NOTCH = 62; // so much more at the top, for when the app was added to the Home Screen
const TEXT = 190; // the tour's text box at the bottom covers at least so much: no picture is needed there
const NARROW = 320 / WIDTH; // the narrowest phone shows the most of what is high in px

/* ---- The site ---- */
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try {
    const body = await readFile(join(SITE, path.endsWith("/") ? `${path}index.html` : path));
    res.writeHead(200, { "Content-Type": TYPE[extname(path)] || (path.endsWith("/") ? "text/html" : "text/plain") }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
await new Promise((ok) => server.once("listening", ok));
const ROOT = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();

/* ---- The live tour at its first step, with nothing moving. sharp: for pictures, else only to measure ---- */
async function tour(height, mode, sharp) {
  const context = await browser.newContext({ viewport: { width: WIDTH, height }, isMobile: true, hasTouch: true, deviceScaleFactor: sharp ? SHARP : 1, reducedMotion: "reduce", serviceWorkers: "block" });
  await context.addInitScript("globalThis.tourAtOnce = true;"); // each step is there at once
  await context.route("**/js/test/load.js", (route) => route.abort()); // its line in the menu
  await context.route((url) => url.hostname !== "localhost" && !(PHOTOS && /(^|\.)ethz\.ch$/.test(url.hostname)), (route) => route.abort()); // nothing else is asked for a picture
  const page = await context.newPage();
  page.on("pageerror", (e) => { throw e; });
  await page.goto(`${ROOT}robots.txt`);
  await page.evaluate(([theme, language]) => { for (const [k, v] of Object.entries({ at: "HG", theme, lang: language })) localStorage.setItem(k, JSON.stringify(v)); }, [mode, LANGUAGE]);
  await page.goto(`${ROOT}#home`);
  await page.waitForFunction(() => document.querySelector("#main")?.firstChild);
  await page.evaluate(async (ratio) => {
    const click = (q) => document.querySelector(q).click(), wait = async (ok) => { while (!ok()) await new Promise((go) => setTimeout(go, 50)); };
    await document.fonts.ready; click("#menuBtn"); click('#dmenu [data-act="tour"]');
    await wait(() => document.querySelector("#tour[data-step='0']:not(.busy)")); click('#tour [data-a="start"]');
    await wait(() => document.querySelector("#tour[data-step='1']:not(.busy)"));
    const { stage } = document.querySelector("#tour"); stage.quiet = true; stage.fs = stage.gs = null; window.stage = stage; window.wait = wait; window.sharp = ratio;
    document.head.insertAdjacentHTML("beforeend", "<style>.tour { visibility: hidden !important; } #pins .me { visibility: hidden !important; } *, ::before, ::after { transition: none !important; }</style>");
  }, sharp ? SHARP : 0);
  return { page, end: () => context.close() };
}
const settled = (page) => page.evaluate(async () => {
  const slow = Date.now() + 5000;
  await window.wait(() => Date.now() > slow || [...document.images].every((im) => im.complete || im.loading === "lazy"));
  await new Promise((go) => setTimeout(go, 400));
});
// A page of the tour, without a popup, scrolled to where its step begins
async function open(page, name) {
  await page.evaluate(async ([to, n]) => {
    const { stage } = window; stage.gone(); if (stage.ui.S.tab !== to) stage.ui.show(to);
    stage.cs = stage.steps[n]; stage.ui.clean(); stage.arrange(stage.steps[n]);
    if (to !== "map") { stage.scrollNow(stage.restY(stage.steps[n])); return; }
    await window.wait(() => document.querySelector("#mv.ready"));
    const E = stage.ui.map3d();
    if (window.sharp && E.o.ratio !== window.sharp) { E.o.ratio = window.sharp; E.size(E.w, E.h, E.shift); }
    await new Promise((go) => setTimeout(go, 1500));
  }, [name, PAGES[name]]);
  await settled(page);
}
const popup = (page, n) => page.evaluate((k) => {
  const { stage } = window; stage.open(stage.steps[k]); stage.pe.style.translate = "";
  // Nothing moves here, so the menu has these two switched off. On the picture they are as nearly everybody has them: on
  for (const e of document.querySelectorAll('#dmenu [data-act="wx"], #dmenu [data-act="still"]')) e.setAttribute("aria-checked", "true");
}, n).then(() => settled(page));
const tap = (page, n, i) => page.evaluate(([k, j]) => { const { stage } = window; stage.tap(stage.steps[k].acts[j], j); }, [n, i]).then(() => settled(page));

// What stays where it is while the page scrolls
const FIXED = { brand: ".brand", tools: ".tools", bar: "#tabs", wx: "#wxbox", out: ".outbtn", osm: ".osm", zoom: "#mv .mzoom", dock: "#mv.sidehid .mside", handle: "#mv.sidehid .mhide" };
/* ---- Where things are, in the window, for the page and the popup that are open. Runs in the page ---- */
const survey = (page, name) => page.evaluate(([tab, parts]) => {
  const { stage } = window, box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, key = (q) => (typeof q === "function" ? q.name : q);
  const names = new Map(), add = (q) => { for (const x of [q].flat()) if (x) names.set(key(x), x); };
  for (const s of stage.steps.filter((x) => x?.page === tab)) for (const x of [s.rest?.[0], s.pre?.s?.q, s.pre?.g?.q, s.s?.q, s.g?.q, s.b?.q, s.tp, s.x, ...(s.acts || []).map((a) => a.q)]) add(x);
  if (tab === "map") add("#mv .mhide");
  const pop = stage.pe, marks = { page: {}, pop: {}, nav: {}, bar: {}, dock: {} };
  for (const [k, q] of names) {
    const e = stage.find(q); if (!e?.getClientRects().length || e === pop) continue;
    const where = pop?.contains(e) || (pop?.matches(".mside") && e.matches(".mhide")) ? "pop" : e.closest(".tools") ? "nav" : e.closest(".mside") ? "dock" : "page";
    marks[where][k] = box(e);
  }
  const dishes = stage.dishes(); if (dishes.length) marks.page.dishes = dishes.slice(0, 6).map(box);
  const me = document.querySelector("#pins .me"); if (me) marks.page[".me"] = box(me);
  const seen = (q) => { const e = document.querySelector(q); return e?.getClientRects().length && getComputedStyle(e).visibility !== "hidden" ? box(e) : null; };
  const css = pop && getComputedStyle(pop), tabUp = pop?.matches(".mside") && seen("#mv .mhide");
  return {
    y: scrollY, high: document.documentElement.scrollHeight, marks,
    fixed: Object.fromEntries(Object.entries(parts).map(([k, q]) => [k, seen(q)])),
    pop: pop && { box: box(pop), handle: tabUp || null, round: ["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((c) => parseFloat(css[`border${c}Radius`]) || 0) },
  };
}, [name, FIXED]);

async function measure(height) {
  const { page, end } = await tour(height, "dark"), out = { pages: {}, pops: {} };
  for (const name of Object.keys(PAGES)) {
    await open(page, name); out.pages[name] = await survey(page, name);
    const steps = await page.evaluate((tab) => window.stage.steps.map((s, i) => (s?.page === tab && s.pop ? { n: i, q: s.pop.q, kind: s.drag ? "panel" : s.pop.k, half: s.pop.half, covered: (s.c ?? "sheet") === "sheet" } : null)).filter(Boolean), name);
    for (const s of steps) { await open(page, name); await popup(page, s.n); out.pops[s.n] = { ...s, page: name, ...(await survey(page, name)) }; }
  }
  await end(); return out;
}

/* ---- Three heights → where it is in a window of any height ---- */
const round = (v) => Math.round(v * 100) / 100, problems = [];
function line(values, what) {
  const b = (values[2] - values[0]) / (HEIGHTS[2] - HEIGHTS[0]), a = values[0] - b * HEIGHTS[0];
  if (Math.abs(a + b * HEIGHTS[1] - values[1]) > 1.5) problems.push(`${what}: ${values.map(round)} at a height of ${HEIGHTS}`);
  return [round(a), Math.round(b * 1e4) / 1e4];
}
const same = (boxes, what) => { if (boxes.some((x) => x.some((v, i) => Math.abs(v - boxes[2][i]) > 1.5))) problems.push(`${what} is somewhere else in another window: ${JSON.stringify(boxes)}`); return boxes[2]; };
const shift = ([x, y, w, h], [dx, dy]) => [round(x - dx), round(y - dy), round(w), round(h)];
const each = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]));
const moved = (marks, by) => each(marks, (v) => (Array.isArray(v[0]) ? v.map((x) => shift(x, by)) : shift(v, by)));

/* ---- Pictures ---- */
const canvas = await (await browser.newContext()).newPage();
// PNG → WebP, or only a part of it. box in px of the picture
const webp = (png, box) => canvas.evaluate(async ([data, part, quality]) => {
  const im = new Image(); im.src = `data:image/png;base64,${data}`; await im.decode();
  const [x, y, w, h] = part || [0, 0, im.width, im.height], c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  c.getContext("2d").drawImage(im, -x, -y); return c.toDataURL("image/webp", quality).split(",")[1];
}, [png.toString("base64"), box, QUALITY]).then((data) => Buffer.from(data, "base64"));
// The part in which two pictures differ, in px of the page; null if they are the same
const change = (a, b) => canvas.evaluate(async ([p, q, k]) => {
  const read = async (data) => { const im = new Image(); im.src = `data:image/png;base64,${data}`; await im.decode(); const c = Object.assign(document.createElement("canvas"), { width: im.width, height: im.height }), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height); };
  const [A, B] = [await read(p), await read(q)]; let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let i = 0; i < A.data.length; i += 4) if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 6) { const n = i / 4, x = n % A.width, y = (n / A.width) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const lo = (v) => Math.max(0, Math.floor(v / k) - 1), l = lo(x0), t = lo(y0), end = (v, all) => Math.min(all / k, Math.ceil((v + 1) / k) + 1);
  return [l, t, end(x1, A.width) - l, end(y1, A.height) - t];
}, [a.toString("base64"), b.toString("base64"), SHARP]);

const HIDE = {
  page: ".nav, #tabs, #bsheet, #bsback, #dmenu, #sheet { visibility: hidden !important; } dialog::backdrop { display: none !important; }",
  map: ".nav, #tabs, #mv > :not(.gl, .pins) { visibility: hidden !important; }",
};
// Only this one thing, with nothing behind it
const only = (q) => `html, body, main, .mapv { background: none !important; } body * { visibility: hidden !important; } ${q}, ${q} * { visibility: visible !important; } ${q} { box-shadow: none !important; } dialog::backdrop { display: none !important; }`;
const styled = async (page, css, work) => {
  await page.evaluate((text) => { document.querySelector("#shoot")?.remove(); document.head.insertAdjacentHTML("beforeend", `<style id="shoot">${text}</style>`); }, css);
  const result = await work(); await page.evaluate(() => document.querySelector("#shoot").remove()); return result;
};
const shoot = (page, [x, y, width, height], loose) => page.screenshot({ clip: { x, y, width, height }, omitBackground: !!loose, animations: "allow" });
const whole = ([x, y, w, h]) => { const l = Math.floor(x), t = Math.floor(y); return [l, t, Math.min(WIDTH, Math.ceil(x + w)) - l, Math.min(HIGH, Math.ceil(y + h)) - t]; };

async function pictures(mode, B) {
  const { page, end } = await tour(HIGH, mode, true), dir = join(OUT, mode); let bytes = 0;
  await mkdir(dir, { recursive: true });
  const save = async (name, png, box) => { const data = await webp(png, box && box.map((v) => v * SHARP)); bytes += data.length; await writeFile(join(dir, `${name}.webp`), data); };
  for (const [name, p] of Object.entries(B.pages)) {
    await open(page, name);
    for (const { src, box: [x, y, w, h] } of p.slices) {
      await page.evaluate((to) => scrollTo({ top: to, behavior: "instant" }), name === "map" ? 0 : p.from + y); await settled(page);
      const at = name === "map" ? y : p.from + y - await page.evaluate(() => scrollY);
      await save(src, await styled(page, name === "map" ? HIDE.map : HIDE.page, () => shoot(page, [x, at, w, h])));
    }
    await open(page, name);
    for (const f of p.fixed) if (!f.again) await save(f.src, await styled(page, only(FIXED[f.key]), () => shoot(page, f.shot, true)));
    for (const [n, q] of Object.entries(B.pops).filter(([, x]) => x.page === name)) {
      await open(page, name); const y = await page.evaluate(() => scrollY);
      const list = () => styled(page, HIDE.page, () => shoot(page, [0, 0, WIDTH, HIGH - 320])), sheet = () => styled(page, only(q.q), () => shoot(page, [q.shot[0], q.shot[1], q.shot[2], q.seen], true));
      const before = q.taps && await list(); await popup(page, n); const first = await sheet();
      for (const { src, box: [x, t, w, h] } of q.slices) await save(src, first, [q.x - q.shot[0] + x, t, w, h].map(Math.round));
      for (const { src, shot } of q.out) await save(src, await styled(page, only("#mv .mhide"), () => shoot(page, shot, true)));
      for (let i = 0; i < (q.taps || 0); i++) {
        await tap(page, n, i); const now = await sheet(), under = await list();
        if (mode === "dark") { q.changes.push({ src: `pop${n}-tap${i + 1}`, box: await change(first, now) }); const box = await change(before, under); p.changes.push({ src: `${name}-tap${i + 1}`, box, at: y }); }
        await save(q.changes[i].src, now, q.changes[i].box); await save(p.changes[i].src, under, p.changes[i].box);
      }
    }
  }
  await end(); return bytes;
}

/* ---- All of it ---- */
const M = []; for (const h of HEIGHTS) M.push(await measure(h));
const last = M.at(-1), slices = (name, h) => Array.from({ length: Math.ceil(h / SLICE) }, (_, i) => ({ src: `${name}-${i + 1}`, box: [0, i * SLICE, WIDTH, Math.min(SLICE, h - i * SLICE)] }));
const B = { about: "Made by scripts/render_tour.mjs", v: "", width: WIDTH, height: HIGH, files: {}, pages: {}, pops: {} };
for (const [name, p] of Object.entries(last.pages)) {
  const onPage = M.map((m) => moved(m.pages[name].marks.page, [0, -m.pages[name].y])), from = name === "map" ? 0 : Math.max(0, Math.round(p.y) - NOTCH);
  if (name !== "map") for (const k of Object.keys(onPage[2])) if (k !== "dishes") same(onPage.map((o) => o[k]), `${name}, ${k}`);
  // how far down it can be seen: step 1 scrolls to the first place without a count, the others hardly at all.
  // At the bottom of the map there is always its panel, and the text box is there on the others
  const low = name === "study" ? onPage[2].noCount[1] + onPage[2].noCount[3] + 30 : name === "mensa" ? p.y + HIGH - TEXT + 170 : name === "map" ? HIGH - 130 : HIGH;
  const h = Math.ceil(Math.min(low, p.high)) - from, own = name === "map" ? "-map" : "";
  const fixed = Object.entries(p.fixed).filter(([k, box]) => box && k !== "handle").map(([key]) => {
    const at = M.map((m) => m.pages[name].fixed[key]), union = key === "dock" ? M.map((m, i) => { const t = m.pages[name].fixed.handle; return [at[i][0], Math.min(at[i][1], t[1]), at[i][2], at[i][1] + at[i][3] - Math.min(at[i][1], t[1])]; }) : at;
    const shot = whole(union[2]), off = shot[1] - union[2][1], marks = key === "tools" ? p.marks.nav : key === "dock" ? p.marks.dock : {};
    return { key, src: `${key}${key === "bar" ? `-${name}` : own}`, shot, x: shot[0], top: line(union.map((x) => x[1] + off), `${name}, ${key}`), w: shot[2], h: shot[3], marks: moved(marks, shot), again: !own && key !== "bar" && name !== "study" };
  });
  B.pages[name] = { from, h: Math.round((name === "map" ? HIGH : p.high) - from), slices: slices(name, h), marks: moved(onPage[2], [0, from]), fixed, changes: [] };
}
for (const [n, p] of Object.entries(last.pops)) {
  const at = M.map((m) => m.pops[n].pop.box), [x, y, w, h] = at[2], shot = whole([x, y, w, Math.min(h, HIGH - y)]), marks = M.map((m) => moved(m.pops[n].marks.pop, m.pops[n].pop.box));
  for (const k of Object.keys(marks[2])) same(marks.map((o) => o[k]), `popup ${n}, ${k}`);
  const seen = Math.round(Math.min(shot[3], p.half ? p.half / NARROW : p.covered ? HIGH - TEXT - y : HIGH));
  const out = p.pop.handle ? [{ src: `pop${n}-handle`, shot: whole(p.pop.handle) }] : [];
  for (const o of out) o.box = shift(o.shot, [x, y]);
  B.pops[n] = { page: p.page, q: p.q, kind: p.kind, x, w, h: shot[3], top: line(at.map((b) => b[1]), `popup ${n}`), bottom: line(at.map((b) => b[1] + b[3]), `popup ${n}, bottom`), round: p.pop.round, shot, taps: p.half ? 2 : 0, seen,
    slices: slices(`pop${n}`, seen).map(({ src, box: [l, t, , high] }) => ({ src, box: [l, t, Math.floor(w), high] })), out, marks: marks[2], changes: [] };
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
const size = {}; for (const mode of ["dark", "light"]) size[mode] = await pictures(mode, B);

// The list of the dishes after a tap, in px of the page's picture. And what each page needs
for (const [name, p] of Object.entries(B.pages)) {
  for (const c of p.changes) { c.box = [c.box[0], c.box[1] + c.at - p.from, c.box[2], c.box[3]].map(round); delete c.at; }
  const pops = Object.values(B.pops).filter((x) => x.page === name);
  B.files[name] = [...new Set([p, ...pops].flatMap((x) => [...x.slices, ...x.changes, ...(x.fixed || []).filter((f) => !f.again), ...(x.out || [])].map((i) => i.src)))];
  for (const f of p.fixed) { delete f.shot; delete f.again; }
  delete p.from;
}
for (const p of Object.values(B.pops)) { delete p.shot; delete p.taps; delete p.seen; for (const o of p.out) delete o.shot; }

// Pictures of an earlier run that aren't needed any more, and a number that changes with the pictures: so no phone keeps old ones
const used = new Set(Object.values(B.files).flat()), hash = createHash("sha256");
for (const mode of ["dark", "light"]) for (const f of (await readdir(join(OUT, mode))).sort()) if (used.has(f.replace(/\.webp$/, ""))) hash.update(await readFile(join(OUT, mode, f))); else await unlink(join(OUT, mode, f));
B.v = hash.digest("hex").slice(0, 8);
await writeFile(join(OUT, "boxes.json"), JSON.stringify(B));
const kb = (n) => `${Math.round(n / 1024)} KB`;
console.log(`site/img/tour/${LANGUAGE}: ${used.size} pictures, dark ${kb(size.dark)}, light ${kb(size.light)}. A visitor loads one of each: about ${kb(Math.max(size.dark, size.light))}`);
await browser.close(); server.close(); process.exit(0);
