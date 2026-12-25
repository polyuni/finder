// node scripts/test_map_browser.mjs [folder for screenshots]
// The labels of the buildings on the map in the browser: the short name on the chosen one, in all three modes, on phones and desktop and in
// Chinese, and the line that says why a building shows its seats instead of a percentage. Needs Playwright and data in site/data. The counts
// and closures are made up here and the clock is test mode's, so it doesn't matter when it runs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.TZ = "Europe/Zurich"; // before the browser starts
const { check, finish, service, tooWide, visitor } = await import("./browser_help.mjs");

const checkAt = (where) => (ok, what) => check(ok, `${where}: ${what}`); // several run at once, so each says where it is
const file = (path) => JSON.parse(readFileSync(new URL(`../site/${path}`, import.meta.url), "utf8")), words = (lang) => file(`i18n/${lang}.json`).map;
const LIBRARY = "HGH30.1", MORNING = "2026-12-16T10:00:00+01:00", EARLY = "2026-12-16T07:20:00+01:00", NIGHT = "2026-12-20T23:30:00+01:00"; // a Wednesday, before the library opens, a Sunday
const places = file("data/spaces.json").data.map((x) => x.attributes).filter((a) => a.building === "HG" && a.roomGlobalIdentifier !== LIBRARY), sum = (L) => L.reduce((n, a) => n + (+a.seats || 0), 0), others = sum(places), early = sum(places.filter((a) => a.hours.some((h) => /^Mon.*06\.00/.test(h))));
assert.ok(early > 100 && others >= early, "study places in HG");

// The live counts of ETH: these only, all others without a number. Nothing is closed by a line of the closures
const counts = (known) => {
  const data = file("data/availability.json");
  for (const { id, attributes: a } of data.data) Object.assign(a, { status: "unknown", occupancyPercentage: null }, id in known && { status: "green", occupancyPercentage: known[id], timestamp: new Date().toISOString() });
  return data;
};
async function map({ clock = MORNING, known = { [LIBRARY]: 40 }, lang = "en", fakes = {}, ...how } = {}) {
  const state = { clock: { at: Date.parse(clock), since: Date.now() }, ...fakes };
  const v = await visitor({ ...how, theme: "light", kept: { "test:on": "1", "test:open": "", "test:state": JSON.stringify(state), lang: JSON.stringify(lang) } });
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
const EN = words("en").seats, PHONE = { width: 390, height: 844 }, WIDE = { width: 1300, height: 850 };
await service.fresh();
const jobs = [
  () => shortNames("desktop", WIDE), () => shortNames("phone, Chinese", PHONE, "zh"), () => closed(PHONE, "phone"), () => closed(WIDE, "desktop"),
  () => seats("counted", WIDE, [["HG", "40%", null, /^Free seats90 of 150$/], ["LFW", "92 seats", EN.nobody, /^Seats92 total$/]]),
  () => seats("library shut", { ...PHONE, clock: EARLY }, [["HG", `${early} seats`, EN.libraryShut, new RegExp(`^Seats${early} total$`)]]),
  () => seats("no number", { ...PHONE, known: {} }, [["HG", `${others + 150} seats`, EN.notNow, new RegExp(`^Seats${others + 150} total$`)], ["LFW", "92 seats", EN.nobody, /^Seats92 total$/]]),
  ...["de", "fr", "it", "zh"].map((lang) => async () => {
    const check = checkAt(`words, ${lang}`), v = await map({ ...PHONE, width: 360, clock: EARLY, lang }); await v.choose("HG"); const c = await v.card(); check(c.code === "HG" && c.why === words(lang).seats.libraryShut, JSON.stringify(c)); check(c.tile?.startsWith(words(lang).allSeats), `the tile says "${c.tile}"`);
    const wide = await tooWide(v.page, ".xh, .xwhy, .tile, .tile *"); check(!wide.length, wide.join()); await v.shot(`words-${lang}`); await v.ctx.close();
  }),
];
// three at a time: each draws a map
await Promise.all([0, 1, 2].map(async (i) => { for (let j = i; j < jobs.length; j += 3) await jobs[j](); }));
await finish("map");
