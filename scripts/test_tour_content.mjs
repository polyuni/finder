// What the guided tour shows (site/js/tour/content.json, season.js), the marks its steps point at (steps.js) and its pictures for iPhones, if
// they were made (site/img/tour/): is everything there that the steps need? How it moves and what it leaves behind: scripts/test_tour.mjs, in a browser.   node scripts/test_tour_content.mjs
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

/* ---- The seasons: every day of the year the tour shows a Wednesday of the season that runs, with weather that fits ---- */
const [{ allSeasons, idOf, tourSeason }, { SEASONS, seasonsByDate }] = await Promise.all([import("../site/js/tour/season.js"), import("../site/seasons.js")]);
const nameOn = (day) => idOf(seasonsByDate(new Date(`${day}T12:00`)));
for (const d = new Date(2026, 0, 1, 12); d.getFullYear() < 2029; d.setDate(d.getDate() + 1)) {
  const { id, day, weather } = tourSeason(d), look = Object.assign({}, ...seasonsByDate(d).map((s) => s.on));
  assert.equal(id, idOf(seasonsByDate(d))); assert.equal(nameOn(day), id, `${day} isn't in ${id}`); assert.equal(new Date(`${day}T12:00`).getDay(), 3, `${day} isn't a Wednesday`);
  assert.ok(look.snowGround ? weather.temp < 0 : weather.temp > 0, `${id}: ${weather.temp} °C`); if (look.warm) assert.ok(weather.temp > 20);
}
assert.equal(allSeasons().length, new Set(SEASONS.map((s) => s.id)).size, "each season for itself");
// A new season or event, and one that has other dates now, need nothing in the tour
SEASONS.push({ id: "lights", name: "Lights", start: "12-10", end: "12-20", on: { bare: true } });
assert.equal(tourSeason(new Date(2026, 11, 15, 12)).id, "winter+lights"); assert.match(tourSeason(new Date(2026, 11, 15, 12)).day, /-12-1\d$/);
assert.ok(allSeasons().some((s) => s.id === "winter+lights") && allSeasons().some((s) => s.id === "winter"));
// Picked by hand (test mode): that one, whatever the date. "none" and switched off change the map, not the weather
globalThis.testMode = { season: () => "summer" }; assert.match(tourSeason(new Date(2026, 11, 25, 12)).day, /-07-/);
globalThis.testMode = { season: () => "none" }; assert.equal(tourSeason(new Date(2026, 11, 25, 12)).weather.temp, -1); delete globalThis.testMode;
SEASONS.pop();

/* ---- The steps: every mark they point at is on the list and on a page, and the other way round ---- */
const { COUNT, MARKS, fitOf, nameOf, spotsOf, stepsFor } = await import("../site/js/tour/steps.js");
const pages = (await Promise.all(["app.js", "index.html"].map(text))).join("\n");
const onPages = new Set([...pages.matchAll(/data-tour="([\w -]+)/g)].flatMap((m) => m[1].trim().split(" ")));
if (/data-tour="place\$\{c \? " closed"/.test(pages)) onPages.add("closed");
assert.deepEqual([...onPages].filter((mark) => !MARKS.includes(mark)), [], "data-tour on the pages, but not in MARKS (site/js/tour/steps.js)");
assert.deepEqual(MARKS.filter((mark) => !onPages.has(mark)), [], "in MARKS (site/js/tour/steps.js), but no element on the pages has that data-tour any more: put it back, a step is left out without it");
const own = await text("js/tour/steps.js"), code = own.slice(own.indexOf("FINDING THEM")), tour = await text("tour.js");
for (const isPhone of [true, false]) {
  const steps = stepsFor(isPhone, () => 3); assert.equal(steps.length, COUNT + 1);
  for (const s of steps.slice(1)) {
    for (const q of spotsOf(s)) assert.ok(typeof q === "function" || MARKS.includes(q), `${nameOf(q)} isn't in MARKS`);
    for (const what of ["p", "h", "t"]) assert.ok(s[what] && !/^\w+\.\w+$/.test(s[what]), `a step has no text: ${s[what]}`);
  }
}
for (const mark of MARKS) assert.ok(`${code}${tour}`.includes(`"${mark}"`), `nothing points at the mark ${mark}`);
// The pictures fit until a step is another one
const phone = stepsFor(true, () => 3); assert.equal(fitOf(phone), fitOf(stepsFor(true, () => 5)));
assert.notEqual(fitOf(phone), fitOf(phone.map((s, i) => (i === 2 ? { ...s, t: "Another text" } : s)))); assert.notEqual(fitOf(phone), fitOf(phone.slice(0, -1)));

/* ---- The pictures, if they were made here: a phone doesn't load more than before December 2026, about 1.15 MB ---- */
const PICTURES = new URL("img/tour/", site), MOST = 1.2e6;
for (const file of (await readdir(PICTURES).catch(() => [])).filter((f) => f.endsWith(".json") && f !== "made.json")) {
  const B = await json(`img/tour/${file}`); assert.deepEqual(Object.keys(B.pages).sort(), ["home", "map", "mensa", "study"]);
  for (const mode of ["dark", "light"]) for (const id of Object.keys(B.seasons)) {
    const names = new Set([...Object.values({ ...B.img[mode], ...B.seasons[id][mode] }), ...B.scenes[id][mode]]);
    let bytes = (await stat(new URL(file, PICTURES))).size; for (const name of names) bytes += (await stat(new URL(`${name}.webp`, PICTURES))).size;
    assert.ok(bytes < MOST, `${file}, ${mode}, ${id}: ${Math.round(bytes / 1024)} KB are too much for a phone on the way`);
  }
}

/* ---- Long calculations in pieces give the same as at once ---- */
function* sum(n) { let s = 0; for (let i = 1; i <= n; i++) { yield; s += i; } return s; }
assert.equal(atOnce(sum(1000)), 500500);
assert.equal(await inPieces(sum(1000)), 500500);
function* slow() { for (let i = 0; i < 3; i++) { const end = performance.now() + 10; while (performance.now() < end); yield; } return "done"; }
assert.equal(await inPieces(slow()), "done");

console.log(`tour content ok: ${dishes.length} dishes, ${levels.length} counts`);
process.exit(0); // the channel of pieces.js stays open
