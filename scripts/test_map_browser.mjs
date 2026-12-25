// node scripts/test_map_browser.mjs [folder for screenshots]
// The labels of the buildings on the map in the browser: the short name on the chosen one, in all three modes, on phones and desktop and in
// Chinese, the line that says why a building shows its seats instead of a percentage, and the fountains of "Outside". Needs Playwright and data in site/data. The counts
// and closures are made up here and the clock is test mode's, so it doesn't matter when it runs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.TZ = "Europe/Zurich"; // before the browser starts
const { check, finish, service, tooWide, visitor } = await import("./browser_help.mjs");

const checkAt = (where) => (ok, what) => check(ok, `${where}: ${what}`); // several run at once, so each says where it is
const file = (path) => JSON.parse(readFileSync(new URL(`../site/${path}`, import.meta.url), "utf8")), EN = file("i18n/en.json").map.seats;
const LIBRARY = "HGH30.1", MORNING = "2026-12-16T10:00:00+01:00", EARLY = "2026-12-16T07:20:00+01:00", NIGHT = "2026-12-20T23:30:00+01:00"; // a Wednesday, before the library opens, a Sunday
const places = file("data/spaces.json").data.map((x) => x.attributes).filter((a) => a.building === "HG" && a.roomGlobalIdentifier !== LIBRARY), sum = (L) => L.reduce((n, a) => n + (+a.seats || 0), 0), others = sum(places), early = sum(places.filter((a) => a.hours.some((h) => /^Mon.*06\.00/.test(h))));
assert.ok(early > 100 && others >= early, "study places in HG");

// The live counts of ETH: these only, all others without a number. Nothing is closed by a line of the closures
const counts = (known) => {
  const data = file("data/availability.json");
  for (const { id, attributes: a } of data.data) Object.assign(a, { status: "unknown", occupancyPercentage: null }, id in known && { status: "green", occupancyPercentage: known[id], timestamp: new Date().toISOString() });
  return data;
};
async function map({ clock = MORNING, known = { [LIBRARY]: 40 }, lang = "en", fakes = {}, outside = [], answer = null, kept = {}, before = null, ...how } = {}) {
  const state = { clock: { at: Date.parse(clock), since: Date.now() }, ...fakes };
  const v = await visitor({ ...how, theme: "light", kept: { "test:on": "1", "test:open": "", "test:state": JSON.stringify(state), lang: JSON.stringify(lang), outside: JSON.stringify(outside), ...kept } });
  if (before) await v.ctx.addInitScript(before);
  if (answer) await v.page.route("**/data/outdoor.json*", (r) => r.fulfill(answer));
  await v.page.route("**/data/availability.json*", (r) => r.fulfill({ json: counts(known) })); await v.page.route("**/data/eth_extra.json*", (r) => r.fulfill({ json: {} })); await v.page.route("**/data/closures.txt*", (r) => r.fulfill({ body: "" }));
  await v.open("?test=1#map", 200); await v.page.waitForSelector("#pins .pin[data-pin]", { state: "attached", timeout: 60_000 });
  v.label = (b) => v.page.evaluate((x) => { const p = document.querySelector(`#pins .pin[data-pin="${x}"]`); return p && { text: p.querySelector(".b span:not(.meter)").textContent, small: [...p.querySelectorAll(".b small")].filter((e) => getComputedStyle(e).display !== "none").map((e) => e.textContent).join(), said: p.getAttribute("aria-label"), on: p.classList.contains("on") }; }, b);
  v.choose = async (b) => { await v.page.evaluate((x) => document.querySelector(`#pins .pin[data-pin="${x}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true })), b); await v.wait(300); };
  v.mode = async (mode) => { await v.page.evaluate((x) => document.querySelector(`[data-sub="mapk:${x}"]`).click(), mode); await v.wait(300); };
  v.card = () => v.page.evaluate(() => { const c = document.querySelector("#bsheet .mpop") || document.querySelector("#mlist .li.on"), text = (q) => c?.querySelector(q)?.textContent.trim() ?? null; return c && { code: text(".xcode"), title: text(".xh b"), why: text(".xwhy"), tile: text(".tile") }; });
  return v;
}

/* ---- The short name: every building in every mode, at once green with it, the others keep what they had ---- */
async function shortNames(name, how, lang = "en") {
  const v = await map({ ...how, lang, fakes: { mensas: "open", rooms: "free" } });
  for (const mode of ["study", "rooms", "mensa"]) {
    const check = checkAt(`${name}, ${mode}`); await v.mode(mode);
    if (mode === "mensa") { await v.page.evaluate(() => document.querySelector("[data-act=mmv][data-v=mensas]").click()); await v.wait(300); } // else the list has dishes and no cards
    const seen = await v.page.evaluate(async () => {
      const pins = () => [...document.querySelectorAll("#pins .pin[data-pin]")], text = (p) => p.querySelector(".b span:not(.meter)").textContent, out = [], before = Object.fromEntries(pins().map((p) => [p.dataset.pin, text(p)]));
      for (const b of Object.keys(before)) {
        document.querySelector(`#pins .pin[data-pin="${b}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true }));
        const p = document.querySelector(`#pins .pin[data-pin="${b}"]`), code = [...document.querySelectorAll("#bsheet .xcode, #mlist .xcode")].map((e) => e.textContent);
        out.push({ b, before: before[b], now: text(p), on: p.classList.contains("on"), said: p.getAttribute("aria-label"), code: code[0], others: pins().filter((x) => x !== p && text(x) !== before[x.dataset.pin]).map((x) => x.dataset.pin) });
        document.querySelector("#bsheet [data-act=pkclose]")?.click();
      }
      return out;
    });
    check(seen.length > 3, `only ${seen.length} labels`);
    for (const x of seen) {
      check(x.on && x.now === x.b && x.code === x.b, `${x.b}: "${x.now}" on the label, "${x.code}" in the card`);
      check(/^[A-Z][A-Z0-9]*$/.test(x.now) && x.before !== x.b, `${x.b}: "${x.before}" before`);
      check(x.said.includes(x.b) && x.said.length > x.b.length + 5, `${x.b} is read out as "${x.said}"`); check(!x.others.length, `choosing ${x.b} changed ${x.others}`);
    }
  }
  await v.ctx.close();
}

/* ---- Closed ones, the screen reader's label, and seats that are all seats ---- */
async function closed(how, name) {
  const check = checkAt(`closed, ${name}`), v = await map({ ...how, clock: NIGHT }), before = await v.label("HG"); check(before.text === "Closed", before.text);
  await v.choose("HG"); const l = await v.label("HG"), c = await v.card(); check(l.text === "HG" && l.small === "Closed", JSON.stringify(l)); check(c.code === "HG" && c.why === null, JSON.stringify(c)); await v.ctx.close();
}
async function seats(name, how, wants) {
  const v = await map(how);
  for (const [b, before, why, tile] of wants) {
    const check = checkAt(`seats, ${name}, ${b}`), l = await v.label(b); check(l.text === before, `${l.text}, not ${before}`); check(l.said.startsWith(b === "HG" ? "HG, ETH main building: " : `${b}, `), l.said);
    await v.choose(b); const c = await v.card(); check(c.why === why, `it says "${c.why}"`); check(tile.test(c.tile), `the tile says "${c.tile}"`); check(!(await tooWide(v.page, ".xh, .xwhy, .tile, .tile *")).length, "too wide"); await v.shot(`seats-${name}-${b}`);
    if (v.phone) await v.page.evaluate(() => document.querySelector("#bsheet [data-act=pkclose]").click());
  }
  await v.ctx.close();
}

/* ---- Animations: a choice by hand counts more than Reduce Motion on the device, and a building opened in the list scrolls into view at once ---- */
// motion: Reduce Motion on the device; still: what was set by hand, null: nothing
async function falling(season, motion, still, wants) {
  const check = checkAt(`${season}, Reduce Motion ${motion ? "on" : "off"}, Animations ${still == null ? "not set" : still ? "off" : "on"} by hand`);
  const v = await map({ ...PHONE, fakes: { season, ...(motion && { motion: "1" }) }, kept: { ...(still != null && { still: String(still) }) }, before: () => {
    let mode; Object.defineProperty(globalThis, "testMode", { configurable: true, get: () => mode, set(x) { const { connect } = x; x.connect = (app) => { globalThis.siteApp = app; connect(app); }; mode = x; } });
  } });
  await v.page.waitForFunction(() => globalThis.siteApp?.map3d()?.q); await v.wait(300);
  const state = () => v.page.evaluate(() => { const E = siteApp.map3d(); return { falls: E.falls && !E.o.calm, snow: E.snowy === 1, weather: siteApp.S.wx }; }), seen = await state();
  for (const [what, want] of Object.entries(wants)) check(seen[what] === want, `${what}: ${seen[what]}`);
  if (motion && still == null) { await v.page.evaluate(() => siteApp.ACT.still()); const now = await state(); check(now.weather && (season === "winter" ? now.snow : now.falls), `switched on in the menu: ${JSON.stringify(now)}`); } // at once, without loading again
  await v.ctx.close();
}
async function atOnce() {
  const check = checkAt("opened in the list, Animations off"), known = Object.fromEntries(file("data/availability.json").data.map((x) => [x.id, 40])), v = await map({ ...WIDE, height: 700, known, kept: { still: "true" } }); await v.wait(1500);
  const took = await v.page.evaluate(async () => {
    const box = document.querySelector("#mv .msin"), el = [...document.querySelectorAll("#mlist .li:has(.meter)")].at(-1), button = el.querySelector("button"), frame = () => new Promise((ok) => requestAnimationFrame(ok));
    button.scrollIntoView({ block: "end" }); await frame(); await frame(); const from = performance.now(), hidden = () => el.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom > 1; button.click(); await frame(); const cut = hidden();
    while (hidden() && performance.now() - from < 3000) await frame();
    return { cut, ms: Math.round(performance.now() - from) };
  });
  check(took.ms < 700, `after ${took.ms} ms, cut off at first: ${took.cut}`); await v.ctx.close();
}
const PHONE = { width: 390, height: 844 }, WIDE = { width: 1300, height: 850 };
await service.fresh();
const jobs = [
  ...[["autumn", { falls: true }], ["spring", { falls: true }], ["winter", { snow: true }]].map(([season, on]) => () => falling(season, true, false, { ...on, weather: true })),
  () => falling("autumn", true, null, { falls: false, weather: false }), () => falling("winter", true, null, { snow: false, weather: false }), () => falling("autumn", false, null, { falls: true, weather: true }), () => falling("autumn", false, true, { falls: false, weather: true }), atOnce,
  () => shortNames("desktop", WIDE), () => shortNames("phone, Chinese", PHONE, "zh"), () => closed(PHONE, "phone"), () => closed(WIDE, "desktop"),
  () => seats("counted", WIDE, [["HG", "40%", null, /^Free seats90 of 150$/], ["LFW", "92 seats", EN.nobody, /^Seats92 total$/]]),
  () => seats("library shut", { ...PHONE, clock: EARLY }, [["HG", `${early} seats`, EN.libraryShut, new RegExp(`^Seats${early} total$`)]]),
  () => seats("no number", { ...PHONE, known: {} }, [["HG", `${others + 150} seats`, EN.notNow, new RegExp(`^Seats${others + 150} total$`)], ["LFW", "92 seats", EN.nobody, /^Seats92 total$/]]),
];
/* ---- "Outside": fountains, what their popup says of the water and where it is from. Without the data the switch says so and the map goes on ---- */
const HG = [47.37642, 8.548], FOUNTAINS = [{ pos: HG, water: true, name: "Polybrunnen" }, { pos: [47.3768, 8.5478], water: false, osm: true }, { pos: [47.3772, 8.5476], osm: true }];
const plain = (text) => text.replace(/\s+/g, " ").trim(); // French has spaces that don't break
const switchSays = async (v) => { await v.press("[data-act=outside]"); await v.wait(400); const row = await v.text("[data-ostate=water]"); await v.page.keyboard.press("Escape"); await v.wait(400); return row; };
// In each language: the card with the line about seats, the switch, and the popup of each kind of fountain
for (const lang of ["en", "de", "fr", "it", "zh"]) jobs.push(async () => {
  const check = checkAt(`words, ${lang}`), own = file(`i18n/${lang}.json`), { outside } = own, v = await map({ ...PHONE, width: 360, clock: EARLY, lang, outside: ["water"], answer: { json: { v: 1, parking: [], fountains: FOUNTAINS } } });
  const row = await switchSays(v); check(row.startsWith(plain(outside.nearest.split("{")[0])), `the switch says "${row}"`);
  for (const [i, words] of [[outside.drinking, outside.city, "Polybrunnen"], [outside.notDrinking, "OpenStreetMap"], [outside.drinkUnknown, "OpenStreetMap"]].entries()) {
    await v.page.evaluate((n) => { location.hash = `#map-out-${n}`; }, i + 1); await v.wait(400); const text = await v.text("#sheet .outp"), wide = await tooWide(v.page, "#sheet .outp, #sheet .gk *, #sheet .btn");
    check(words.every((w) => text.includes(plain(w))) && (i === 0 || !text.includes(plain(outside.city))), `fountain ${i + 1}: "${text}"`); check(!wide.length, `fountain ${i + 1} too wide: ${wide}`); if (i === 1) await v.shot(`fountain-${lang}`);
  }
  await v.page.evaluate(() => document.querySelector("#sheet [data-act=close]").click()); await v.wait(300); await v.choose("HG"); const c = await v.card(), wide = await tooWide(v.page, ".xh, .xwhy, .tile, .tile *");
  check(c?.code === "HG" && c.why === own.map.seats.libraryShut && c.tile.startsWith(own.map.allSeats), JSON.stringify(c)); check(!wide.length, `the card is too wide: ${wide}`); await v.shot(`words-${lang}`); await v.ctx.close();
});
for (const [name, answer] of [["never read", { json: { v: 1, parking: [], fountains: null } }], ["no file", { status: 404 }], ["broken", { body: "<html>" }]]) jobs.push(async () => {
  const check = checkAt(`fountains, ${name}`), v = await map({ ...PHONE, answer, outside: ["water"] }), row = await switchSays(v); check(row === file("i18n/en.json").common.notNow, `the switch says "${row}"`);
  await v.choose("LFW"); check((await v.label("LFW")).text === "LFW", "the map doesn't answer any more"); await v.ctx.close();
});

// three at a time: each draws a map
await Promise.all([0, 1, 2].map(async (i) => { for (let j = i; j < jobs.length; j += 3) await jobs[j](); }));
await finish("map");
