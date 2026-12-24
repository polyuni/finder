// What the guided tour shows (site/js/tour/content.json) and its pictures for iPhones (site/img/tour/): is everything there that the
// steps need? How it moves and what it leaves behind: scripts/test_tour.mjs, in a browser.   node scripts/test_tour_content.mjs
import "./words.mjs";
import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import { BUILDINGS, distance } from "../site/logic.js";
import { atOnce, inPieces } from "../site/js/map/pieces.js";

const site = new URL("../site/", import.meta.url), text = (path) => readFile(new URL(path, site), "utf8"), json = async (path) => JSON.parse(await text(path));

/* ---- The content: a normal weekday at 11:00 ---- */
const { moment, files } = await json("js/tour/content.json"), now = new Date(moment), date = moment.slice(0, 10);
assert.equal(moment.slice(10), "T11:00:00"); // without a time zone: 11:00 everywhere
assert.ok(now.getDay() % 6, "it is a weekday");
const spaces = files["spaces.json"].data.map((x) => x.attributes), live = files["availability.json"].data, uzh = files["uzh_spaces.json"].spaces;
const levels = [...live.map((x) => x.attributes.occupancyPercentage), ...uzh.map((x) => x.pct).filter((x) => x != null)];
assert.ok(spaces.length > 40 && levels.length > 15, "enough places, with and without a count");
assert.ok(levels.some((x) => x < 50) && levels.some((x) => x >= 50 && x < 80) && levels.some((x) => x >= 80), "green, orange and red");
assert.ok(uzh.every((x) => !x.closed));
for (const id of Object.keys(files["forecast.json"].spaces)) assert.equal(files["forecast.json"].spaces[id].days[2].length, 48, id);
// A building with a count, 3 to 4 minutes away, for the map (metres * 1.3 / 80, as in app.js)
const minutes = (b) => Math.max(1, Math.round(distance(BUILDINGS.HG, BUILDINGS[b]) * 1.3 / 80));
assert.ok(uzh.some((x) => x.pct != null && [3, 4].includes(minutes(x.building))) || spaces.some((x) => live.some((l) => l.id === x.roomGlobalIdentifier) && [3, 4].includes(minutes(x.building))));

const { mensas, dishes } = files["menus.json"], minute = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
assert.ok(dishes.length > 20 && Object.keys(mensas).length > 9, "a full menu");
for (const d of dishes) { assert.equal(d.date, date); assert.ok(mensas[d.m], `${d.name}: no mensa ${d.m}`); assert.match(d.key, /^tour\d+$/); }
const beef = dishes.filter((d) => /Rind/.test(d.orig || ""));
assert.ok(beef.length >= 3 && beef.length < dishes.length / 2, "some dishes with beef, for the filter");
for (const m of Object.values(mensas)) { const [from, to] = m.days[date].split("–").map(minute); assert.ok(to - 660 > 60, `${m.name} would close soon`); assert.ok(from < 13 * 60); }

/* ---- The pictures: for each language both modes, small enough, and a place for every spot of the steps on a phone ---- */
const source = await text("tour.js"), steps = source.slice(source.indexOf("const phoneSteps = "), source.indexOf("const N = 7"));
const functions = [...steps.matchAll(/spot\((\w+), /g)].map((m) => m[1]).filter((name) => name !== name.toUpperCase());
assert.ok(functions.length > 4);
for (const language of await readdir(new URL("img/tour/", site))) {
  const B = await json(`img/tour/${language}/boxes.json`), names = Object.values(B.files).flat();
  assert.deepEqual(Object.keys(B.pages).sort(), ["home", "map", "mensa", "study"]);
  assert.deepEqual(Object.keys(B.pops), ["2", "3", "4", "5", "6", "7"]);
  assert.equal(new Set(names).size, names.length, "each picture belongs to one page");
  for (const mode of ["dark", "light"]) {
    const there = (await readdir(new URL(`img/tour/${language}/${mode}/`, site))).sort();
    assert.deepEqual(there, names.map((n) => `${n}.webp`).sort(), `${language}, ${mode}: run scripts/render_tour.mjs ${language} again`);
    let bytes = 0; for (const f of there) bytes += (await stat(new URL(`img/tour/${language}/${mode}/${f}`, site))).size;
    assert.ok(bytes < 1.7e6, `${language}, ${mode}: ${Math.round(bytes / 1024)} KB are too much for a phone on the way`);
  }
  const marks = new Set([...Object.values(B.pages), ...Object.values(B.pops)].flatMap((p) => [p.marks, ...(p.fixed || []).map((f) => f.marks)]).flatMap(Object.keys));
  for (const name of [...functions, "dishes", ".me", "#todayBtn", "#menuBtn", "#mv .mside", "#mv .mhide", "#bsheet .pkx", "#bsheet .bsx", "#sheet [data-act=close]"]) assert.ok(marks.has(name), `${language}: no place for ${name}, run scripts/render_tour.mjs ${language} again`);
  assert.equal(B.pages.mensa.changes.length, 2); assert.equal(B.pops[4].changes.length, 2); // one for each tap
}

/* ---- Long calculations in pieces give the same as at once ---- */
function* sum(n) { let s = 0; for (let i = 1; i <= n; i++) { yield; s += i; } return s; }
assert.equal(atOnce(sum(1000)), 500500);
assert.equal(await inPieces(sum(1000)), 500500);
function* slow() { for (let i = 0; i < 3; i++) { const end = performance.now() + 10; while (performance.now() < end); yield; } return "done"; }
assert.equal(await inPieces(slow()), "done");

console.log(`tour content ok: ${dishes.length} dishes, ${levels.length} counts`);
process.exit(0); // the channel of pieces.js stays open
