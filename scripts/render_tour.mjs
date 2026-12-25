// The pictures of the guided tour on iPhones (site/img/tour/, see README "Guided tour"; what is in it: site/js/tour/pictures.js). Opens
// the live tour on a phone in Chromium, takes every page and popup it shows apart, and writes down where everything on them is.
// .github/workflows/tour-pictures.yml runs it by itself; by hand it does the same, look at the result with test mode ("Pages of the tour"):
//   node scripts/render_tour.mjs                  every language and season
//   node scripts/render_tour.mjs en de winter     only these
//   --no-photos    the buildings and the plain tile instead of ETH's photos of the places and dishes, as when they can't be reached
//   --check        only says whether anything the pictures were made of has changed since
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { allSeasons } from "../site/js/tour/season.js";
import { SEASONS, seasonLook } from "../site/seasons.js";
import * as shots from "./tour_shots.mjs";
import { SITE, chromium, serveSite } from "./tour_site.mjs";

const { FIXED, HEIGHTS, HIGH, WIDTH } = shots;
const OUT = process.env.TOUR_PICTURES || join(SITE, "img/tour"), MADE = join(OUT, "made.json"), ROOT = new URL("../", import.meta.url).pathname;
const SLICE = 640; // pictures of at most so many px, so that the phone doesn't have to cut them up
const NOTCH = 62; // so much more at the top, for when the app was added to the Home Screen
const TEXT = 190; // the tour's text box at the bottom covers at least so much: no picture is needed there
const NARROW = 320 / WIDTH; // the narrowest phone shows the most of what is high in px
const ROOM = 24; // the weather box gets wider with the temperature
const LONGEST = 25 * 60e3; // ms, then it says so and stops
const AT_ONCE = cpus().length + 2; // so many browsers work at the same time: much of it is waiting

const words = process.argv.slice(2), LANGUAGES = readdirSync(join(SITE, "i18n")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
const seasonsThere = allSeasons(), isAsked = (x) => words.includes(x);
const languages = LANGUAGES.some(isAsked) ? LANGUAGES.filter(isAsked) : LANGUAGES, seasons = seasonsThere.some((s) => isAsked(s.id)) ? seasonsThere.filter((s) => isAsked(s.id)) : seasonsThere;
const isAll = languages.length === LANGUAGES.length && seasons.length === seasonsThere.length, withPhotos = !isAsked("--no-photos");
const warnings = new Set(), problems = new Set();

/* ---- What the pictures are made of: the files the tour's pages asked for, and these scripts ---- */
const SCRIPTS = ["render_tour.mjs", "tour_shots.mjs", "tour_site.mjs", "tour_data.mjs"].map((f) => `scripts/${f}`);
const digest = (data) => createHash("sha256").update(data).digest("hex").slice(0, 12);
const digestOf = (path) => (existsSync(join(ROOT, path)) ? digest(readFileSync(join(ROOT, path))) : "");
const read = (path) => { try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; } };
const output = (text) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${text}\n`); };
function check() {
  const made = read(MADE), changed = made ? Object.keys(made.from).filter((path) => digestOf(path) !== made.from[path]) : null;
  console.log(!changed ? "There are no pictures yet" : changed.length ? `Changed since the pictures were made: ${changed.join(", ")}` : "Nothing the pictures were made of has changed");
  output(`needed=${!changed || changed.length > 0}`);
}

/* ---- Numbers ---- */
const round = (v) => Math.round(v * 100) / 100;
const each = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v, k)]));
const shift = ([x, y, w, h], [dx, dy]) => [round(x - dx), round(y - dy), round(w), round(h)];
const moved = (marks, by) => each(marks, (v) => (Array.isArray(v[0]) ? v.map((x) => shift(x, by)) : shift(v, by)));
// Three heights → where it is in a window of any height: [a, b] is a + b * the height
function line(values, what) {
  const b = (values[2] - values[0]) / (HEIGHTS[2] - HEIGHTS[0]), a = values[0] - b * HEIGHTS[0];
  if (Math.abs(a + b * HEIGHTS[1] - values[1]) > 1.5) problems.add(`${what} isn't on one line at three heights (${values.map(round)})`);
  return [round(a), Math.round(b * 1e4) / 1e4];
}
// The bottom of a popup: in a low window it may end at the edge and scroll, in the others it is as high as what is in it (pop.h in pictures.js)
function bottomOf(boxes, what) {
  const ends = boxes.map((b) => b[1] + b[3]), isCut = boxes[0][3] < boxes[2][3] - 1.5 && Math.abs(boxes[1][3] - boxes[2][3]) < 1.5 && Math.abs(boxes[0][1] - boxes[2][1]) < 1.5;
  return isCut ? [round(ends[0] - HEIGHTS[0]), 1] : line(ends, `the bottom of ${what}`);
}
function same(boxes, what) {
  if (boxes.some((x) => !x || x.some((v, i) => Math.abs(v - boxes[2][i]) > 1.5))) problems.add(`${what} is somewhere else in a window of another height`);
}
const slices = (name, h, w = WIDTH) => Array.from({ length: Math.ceil(h / SLICE) }, (_, i) => ({ src: `${name}-${i + 1}`, box: [0, i * SLICE, w, Math.min(SLICE, h - i * SLICE)] }));

/* ---- Where everything is, at one height ---- */
const startOf = (steps, page) => steps.find((s) => s.page === page).n;
async function measure(browser, root, language, height) {
  const t = await shots.openTour(browser, root, { height, language, season: seasons[0] }), { steps, fit } = await shots.stepsIn(t), out = { steps, fit, pages: {}, pops: {} };
  const leave = (n, mark) => warnings.add(`Step ${n} of the tour is left out of the pictures, data-tour="${mark}" isn't there`);
  for (const name of new Set(steps.map((s) => s.page))) {
    await shots.openPage(t, name, startOf(steps, name)); out.pages[name] = await shots.survey(t, name);
    for (const s of steps.filter((x) => x.page === name)) {
      await shots.openPage(t, name, s.n); const gone = await shots.missingOnPage(t, s.n);
      if (gone) { leave(s.n, gone); continue; }
      if (!s.opens) continue;
      await shots.openPopup(t, s.n); const lost = await shots.missingInPopup(t, s.n);
      if (lost) { leave(s.n, lost); continue; }
      out.pops[s.n] = { ...s, ...(await shots.survey(t, name)) };
    }
  }
  await t.end(); return out;
}

/* ---- From that: what has to be photographed, and what the phone has to know ---- */
// How far down a page can be seen: step 1 scrolls to the first place without a count, the others hardly at all.
// At the bottom of the map there is always its panel, and the text box is there on the others
function lowest(name, p) {
  const { noCount } = p.marks.page;
  if (name === "map") return HIGH - 130;
  if (noCount) return p.y + noCount[1] + noCount[3] + 30;
  return name === "mensa" ? p.y + HIGH - TEXT + 170 : HIGH;
}
function planPage(name, M, isFirst) {
  const last = M.at(-1).pages[name], isMap = name === "map", from = isMap ? 0 : Math.max(0, Math.round(last.y) - NOTCH), onPage = M.map((m) => moved(m.pages[name].marks.page, [0, -m.pages[name].y]));
  if (!isMap) for (const k of Object.keys(onPage[2])) if (k !== "dishes") same(onPage.map((o) => o[k]), `${k} on the page ${name}`);
  const h = Math.ceil(Math.min(lowest(name, last), last.high)) - from;
  const fixed = Object.entries(last.fixed).filter(([key, box]) => box && key !== "handle").map(([key]) => {
    const at = M.map((m) => m.pages[name].fixed[key]), upTo = (m, box) => { const top = Math.min(box[1], m.pages[name].fixed.handle[1]); return [box[0], top, box[2], box[1] + box[3] - top]; };
    const room = ([x, y, w, high]) => [x - ROOM, y, w + ROOM, high];
    const all = key === "dock" ? M.map((m, i) => upTo(m, at[i])) : key === "wx" ? at.map(room) : at, shot = whole(all[2]), off = shot[1] - all[2][1];
    const marks = key === "tools" ? last.marks.nav : key === "dock" ? last.marks.dock : {};
    // the bar at the top is the same on all dark pages: one picture for them
    return { key, src: key === "bar" ? `bar-${name}` : isMap ? `${key}-map` : key, shot, x: shot[0], top: line(all.map((x) => x[1] + off), `${key} on the page ${name}`), w: shot[2], h: shot[3], marks: moved(marks, shot), again: !isMap && key !== "bar" && !isFirst };
  });
  const plan = { from, h: Math.round((isMap ? HIGH : last.high) - from), slices: slices(name, h), marks: moved(onPage[2], [0, from]), fixed, changes: [] };
  if (isMap) plan.scene = slices("scene", h);
  return plan;
}
const { whole } = shots;
function planPopup(n, M) {
  const last = M.at(-1).pops[n], at = M.map((m) => m.pops[n].pop.box), [x, y, w, h] = at[2], shot = whole([x, y, w, Math.min(h, HIGH - y)]), marks = M.map((m) => moved(m.pops[n].marks.pop, m.pops[n].pop.box));
  for (const k of Object.keys(marks[2])) same(marks.map((o) => o[k]), `${k} in the popup of step ${n}`);
  const seen = Math.round(Math.min(shot[3], last.half ? last.half / NARROW : last.covered ? HIGH - TEXT - y : HIGH));
  const out = last.pop.handle ? [{ src: `pop${n}-handle`, shot: whole(last.pop.handle) }] : [];
  for (const o of out) o.box = shift(o.shot, [x, y]);
  return { page: last.page, q: last.q, kind: last.kind, x, w, h: shot[3], top: line(at.map((b) => b[1]), `the popup of step ${n}`), bottom: bottomOf(at, `the popup of step ${n}`), round: last.pop.round, shot, taps: last.taps, seen, slices: slices(`pop${n}`, seen, Math.floor(w)), out, marks: marks[2], changes: [] };
}
function plan(M) {
  const last = M.at(-1), B = { about: "Made by scripts/render_tour.mjs", fit: last.fit, width: WIDTH, height: HIGH, files: {}, img: { dark: {}, light: {} }, seasons: {}, scenes: {}, pages: {}, pops: {} };
  Object.keys(last.pages).forEach((name, i) => { B.pages[name] = planPage(name, M, !i); });
  for (const n of Object.keys(last.pops)) B.pops[n] = planPopup(n, M);
  for (const { id } of seasons) B.seasons[id] = { dark: {}, light: {} };
  return B;
}

/* ---- The pictures of one language in one mode and season. Each has the name of its content ---- */
const files = new Map(); // name → bytes
function keep(webp) { const name = digest(webp); files.set(name, webp); return name; }

// B: where everything is. The first season gets all the pictures; in the others only the parts that look different then get new ones
async function photograph({ browser, room, root, language, mode, B, begun }) {
  const t = await shots.openTour(browser, root, { mode, language, season: seasons[0], sharp: true, withPhotos }), { steps } = await shots.stepsIn(t), html = new Map();
  for (const season of seasons) {
    const isFirst = season === seasons[0], names = isFirst ? B.img[mode] : B.seasons[season.id][mode];
    if (!isFirst) await shots.begin(t, season);
    // Asked quickly at first. If it is different, or the first time, everything has to arrive
    const isNew = async (part, textOf) => {
      if (isFirst) { html.set(part, await textOf()); return true; }
      if (html.get(part) === await textOf()) return false;
      t.quick = false; await shots.settled(t); const text = await textOf(); t.quick = true;
      return html.get(part) !== text;
    };
    const put = async (name, png, box) => { const hash = keep(await room.webp(png, box)); if (isFirst || B.img[mode][name] !== hash) names[name] = hash; };
    t.quick = !isFirst;
    for (const name of Object.keys(B.pages)) await photographPage({ t, room, B, name, first: startOf(steps, name), isNew, put });
    if (isFirst) begun?.();
  }
  if (t.error) throw t.error;
  await t.end();
}
async function photographPage({ t, room, B, name, first, isNew, put }) {
  const p = B.pages[name], open = (n) => shots.openPage(t, name, n);
  await open(first); const isOther = await isNew(name, () => shots.pageHtml(t, name)), y = await t.page.evaluate(() => scrollY);
  if (isOther) {
    for (const { src, box: [x, top, w, h] } of p.slices) await put(src, name === "map" ? await shots.shootThing(t, "#pins", [x, top, w, h]) : await shots.shootPart(t, [x, p.from + top, w, h]));
    await open(first);
  }
  for (const f of p.fixed) if (!f.again && await isNew(f.src, () => shots.htmlOf(t, FIXED[f.key]))) await put(f.src, await shots.shootThing(t, FIXED[f.key], f.shot));
  for (const [n, q] of Object.entries(B.pops).filter(([, x]) => x.page === name)) {
    await open(+n); const before = q.taps && await shots.shootList(t);
    await shots.openPopup(t, +n);
    if (await isNew(`pop${n}`, () => shots.htmlOf(t)) || (q.taps && isOther)) await photographPopup({ t, room, name, p, n: +n, q, y, before, put });
  }
}
async function photographPopup({ t, room, name, p, n, q, y, before, put }) {
  const sheet = () => shots.shootPopup(t, [q.shot[0], q.shot[1], q.shot[2], q.seen]), png = await sheet();
  for (const { src, box: [x, top, w, h] } of q.slices) await put(src, png, [q.x - q.shot[0] + x, top, w, h].map(Math.round));
  for (const { src, shot } of q.out) await put(src, await shots.shootThing(t, "#mv .mhide", shot));
  for (let i = 0; i < q.taps; i++) {
    await shots.tap(t, n, i); const now = await sheet(), under = await shots.shootList(t);
    if (!q.changes[i]) {
      q.changes[i] = { src: `pop${n}-tap${i + 1}`, box: await room.change(png, now) };
      p.changes[i] = { src: `${name}-tap${i + 1}`, box: await room.change(before, under), at: y };
      if (!q.changes[i].box || !p.changes[i].box) throw new Error(`tap ${i + 1} in step ${n} changes nothing`);
    }
    await put(q.changes[i].src, now, q.changes[i].box); await put(p.changes[i].src, under, p.changes[i].box);
  }
}
// The 3D map alone, in every season, and in the clothes of none
async function photographScenes({ browser, room, root, mode, boxes }) {
  const t = await shots.openTour(browser, root, { mode, season: seasons[0], sharp: true, draws: true }), { steps } = await shots.stepsIn(t), scenes = {};
  for (const [id, season] of [...seasons.map((s) => [s.id, s]), ["none", seasons[0]]]) {
    if (season !== seasons[0] || id === "none") await shots.begin(t, season, id !== "none");
    await shots.openPage(t, "map", startOf(steps, "map")); scenes[id] = [];
    for (const { box } of boxes) scenes[id].push(keep(await room.webp(await shots.shootScene(t, box))));
  }
  if (t.error) throw t.error;
  await t.end(); return scenes;
}

/* ---- Several at the same time ---- */
async function inParallel(jobs) {
  const waiting = [...jobs];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    if (!waiting.length) return;
    const browser = await chromium.launch(), room = await shots.darkroom(browser); let job;
    try {
      while ((job = waiting.shift())) {
        const since = Date.now(); await job.run(browser, room);
        if (process.env.VERBOSE) console.log(`${job.what}: ${Math.round((Date.now() - since) / 100) / 10} s`);
      }
    } catch (e) { e.doing ??= job.what; waiting.length = 0; throw e; } finally { await browser.close(); }
  }));
}

/* ---- What a phone doesn't have to know goes, and each page gets the list of what it needs ---- */
function finish(B) {
  for (const [name, p] of Object.entries(B.pages)) {
    for (const c of p.changes) { c.box = [c.box[0], c.box[1] + c.at - p.from, c.box[2], c.box[3]].map(round); delete c.at; }
    const pops = Object.values(B.pops).filter((x) => x.page === name);
    B.files[name] = [...new Set([p, ...pops].flatMap((x) => [...x.slices, ...x.changes, ...(x.fixed || []).filter((f) => !f.again), ...(x.out || [])].map((i) => i.src)))];
    for (const f of p.fixed) { delete f.shot; delete f.again; }
    delete p.from;
  }
  for (const p of Object.values(B.pops)) { delete p.shot; delete p.taps; delete p.seen; for (const o of p.out) delete o.shot; }
  return B;
}
// Every name a file of a language mentions
const namesIn = (B) => [B.img, ...Object.values(B.seasons)].flatMap((x) => [...Object.values(x.dark), ...Object.values(x.light)]).concat(Object.values(B.scenes).flatMap((x) => [...x.dark, ...x.light]));
const setOf = (folder) => (existsSync(folder) ? readdirSync(folder).filter((f) => /\.(webp|json)$/.test(f) && f !== "made.json").sort().map((f) => `${f} ${digest(readFileSync(join(folder, f)))}`).join() : "");

async function make() {
  const site = await serveSite(), root = site.root, sets = {}, MODES = ["dark", "light"];
  const measured = Object.fromEntries(languages.map((l) => [l, []]));
  await inParallel(languages.flatMap((language) => HEIGHTS.map((height, i) => ({ what: `measuring the pages (${language}, ${height} px high)`, run: async (browser) => { measured[language][i] = await measure(browser, root, language, height); } }))));
  for (const language of languages) sets[language] = plan(measured[language]);
  if (problems.size) throw Object.assign(new Error([...problems][0]), { doing: "measuring the pages" });

  const boxes = sets[languages[0]].pages.map.scene, scenes = {}, begun = {}, dark = Object.fromEntries(languages.map((l) => [l, new Promise((ok) => { begun[l] = ok; })]));
  const pictures = (language, mode) => ({ what: `taking the pictures (${language}, ${mode})`, run: async (browser, room) => {
    if (mode === "light") await dark[language]; // where a tap changes something is found in dark, and is the same in light
    await photograph({ browser, room, root, language, mode, B: sets[language], begun: mode === "dark" ? begun[language] : null });
  } });
  await inParallel([...languages.map((l) => pictures(l, "dark")), ...MODES.map((mode) => ({ what: `taking the pictures of the 3D map (${mode})`, run: async (browser, room) => { scenes[mode] = await photographScenes({ browser, room, root, mode, boxes }); } })), ...languages.map((l) => pictures(l, "light"))]);
  site.close();
  const look = (id) => JSON.stringify(id === "none" ? {} : lookOf(seasons.find((s) => s.id === id)));
  for (const l of languages) sets[l] = Object.assign(finish(sets[l]), { scenes: Object.fromEntries(Object.keys(scenes.dark).map((id) => [id, { look: look(id), dark: scenes.dark[id], light: scenes.light[id] }])) });
  return { sets, asked: site.asked };
}
const lookOf = (season) => seasonLook(new Date(`${season.day}T12:00`), SEASONS.filter((s) => season.id.split("+").includes(s.id)));

function write({ sets, asked }) {
  const before = setOf(OUT); mkdirSync(OUT, { recursive: true });
  for (const [language, B] of Object.entries(sets)) writeFileSync(join(OUT, `${language}.json`), JSON.stringify(B));
  for (const [name, webp] of files) if (!existsSync(join(OUT, `${name}.webp`))) writeFileSync(join(OUT, `${name}.webp`), webp);
  // pictures that nothing mentions any more, and languages that are gone
  if (isAll) for (const f of readdirSync(OUT)) if (f.endsWith(".json") && f !== "made.json" && !(f.slice(0, -5) in sets)) unlinkSync(join(OUT, f));
  const used = new Set(readdirSync(OUT).filter((f) => f.endsWith(".json") && f !== "made.json").flatMap((f) => namesIn(read(join(OUT, f)))));
  for (const f of readdirSync(OUT)) if (f.endsWith(".webp") && !used.has(f.slice(0, -5))) unlinkSync(join(OUT, f));
  const from = [...asked].filter((path) => !/^(js\/test\/|img\/tour\/|robots\.txt)/.test(path)).map((path) => `site/${path}`).concat(SCRIPTS).sort();
  if (isAll) writeFileSync(MADE, JSON.stringify({ about: "What the pictures were made of", photos: withPhotos, from: Object.fromEntries(from.map((path) => [path, digestOf(path)])) }));
  const isChanged = setOf(OUT) !== before; output(`changed=${isChanged}`);
  return isChanged;
}
// The most a phone loads: the heaviest season of a language, with the map light and the other pages dark, or all in one mode
function heaviest(B) {
  const size = (name) => files.get(name)?.length || 0, sum = (names) => names.reduce((n, x) => n + size(x), 0);
  return Math.max(...["dark", "light"].flatMap((mode) => Object.keys(B.seasons).map((id) => sum(Object.values({ ...B.img[mode], ...B.seasons[id][mode] })) + sum(B.scenes[id][mode]))));
}

if (isAsked("--check")) check();
else {
  const since = Date.now(), late = new Promise((_, no) => { setTimeout(no, LONGEST, Object.assign(new Error("it took too long"), { doing: "making them" })); });
  try {
    const result = await Promise.race([make(), late]), isChanged = write(result), kb = (n) => `${Math.round(n / 1024)} KB`, lost = shots.photosMissing();
    if (lost) warnings.add(`${lost} of ETH's photos couldn't be loaded, the buildings and plain tiles are in their place`);
    for (const text of warnings) console.log(process.env.GITHUB_ACTIONS ? `::warning::${text}` : text);
    console.log(`${OUT}: ${files.size} pictures in ${Math.round((Date.now() - since) / 1000)} s, ${isChanged ? "some are new" : "all as before"}. A phone loads at most ${Object.entries(result.sets).map(([l, B]) => `${l} ${kb(heaviest(B))}`).join(", ")}`);
    process.exit(0);
  } catch (e) {
    const why = `The pictures of the guided tour couldn't be made: while ${e.doing || "getting ready"}, ${e.message.split("\n")[0].replace(/\.$/, "")}.`;
    console.error(process.env.GITHUB_ACTIONS ? `::error::${why}` : why);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${why}\n`);
    if (process.env.VERBOSE) console.error(e);
    process.exit(1);
  }
}
