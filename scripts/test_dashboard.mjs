// node scripts/test_dashboard.mjs
// The owner's page and what it shows: counting visits, the check of every 10 minutes and the routes with the admin key in the Worker
// (sync/worker.js) on the real tables (sync/schema.sql). Nothing goes over the network. Without the SQLite of Node (before 22.5) the
// parts with the database are left out, and the last line says so.
import assert from "node:assert/strict";
import { fakeD1, fakeKv, SCHEMA } from "./fake_cloudflare.mjs";

const SITE = "https://polyuni.github.io", DAY = 24 * 3600e3, MINUTE = 60e3;
let at = Date.parse("2026-12-23T10:00:00Z"); // the clock of the Worker
Date.now = () => at;
let workers = 0;
const freshWorker = async () => (await import(`../sync/worker.js?dashboard${++workers}`)).default; // each has its own memory, as at Cloudflare

let worker = await freshWorker(), env = { FAVS: fakeKv() };
// from: the Origin header, null for none; ip: what Cloudflare says of the caller
async function call(method, path, body, { from = SITE, ip = "", raw, headers = {} } = {}) {
  const init = { method, headers: { ...(from === null ? {} : { Origin: from }), ...(ip ? { "CF-Connecting-IP": ip } : {}), ...headers } };
  if (body !== undefined || raw !== undefined) init.body = raw ?? JSON.stringify(body);
  const res = await worker.fetch(new Request(`https://sync.example${path}`, init), env), text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null, cors: res.headers.get("access-control-allow-origin"), headers: res.headers };
}
const send = (hits, how) => call("POST", "/hits", { hits }, how);
const view = (page, n) => ({ t: "view", page, ...(n && { n }) }), first = (device, app) => ({ t: "first", device, ...(app !== undefined && { app }) });
const error = (where, what) => ({ t: "error", at: where, what }), failed = (file) => ({ t: "failed", file });

/* ---- Without the database: off, a clean answer ---- */
{
  assert.equal((await call("GET", "/ratings")).json.features.hits, false);
  const r = await send([view("home")]); assert.deepEqual([r.status, r.json], [503, { error: "not available" }]);
  await worker.scheduled({}, env, {}); // does nothing, also asks nobody
}

/* ---- Who may count: only the site ---- */
for (const from of ["https://evil.example", "null", null, "https://polyuni.github.io.evil.example"]) for (const m of ["POST", "GET", "OPTIONS"]) assert.equal((await call(m, "/hits", m === "POST" ? { hits: [view("home")] } : undefined, { from })).status, 403, `${from} ${m}`);
for (const m of ["GET", "PUT", "DELETE"]) assert.equal((await call(m, "/hits")).status, 405, `${m}: nothing to read there`);

const db = await fakeD1();
if (db) { await counting(); await siteCheck(); }

async function counting() {
  /* ---- A database without the table, or one that fails: off, the rest goes on ---- */
  const before = SCHEMA.slice(0, SCHEMA.indexOf("/* How often something was counted")); assert.ok(before.includes("feedback_day") && !/EXISTS hits/.test(before));
  for (const [broken, features] of [[await fakeD1(before), { places: true, feedback: true, hits: false }], [Object.assign(await fakeD1(), { broken: true }), { places: false, feedback: false, hits: false }]]) {
    env.DB = broken; worker = await freshWorker(); assert.deepEqual((await call("GET", "/ratings")).json.features, features); assert.equal((await send([view("home")])).status, 503);
  }
  env.DB = db; worker = await freshWorker(); assert.equal((await call("GET", "/ratings")).json.features.hits, true);

  const rows = () => Object.fromEntries(db.rows("hits").map((r) => [`${r.day} ${r.what} ${r.name}`, r.n])), today = "2026-12-23", clear = () => db.exec("DELETE FROM hits; DELETE FROM day_counts;");
  const names = () => db.rows("hits").map((r) => `${r.what} ${r.name}`), budget = () => db.rows("day_counts").filter((r) => r.what === "hits").at(-1)?.n ?? 0;

  /* ---- What is counted ---- */
  const r = await send([view("home"), view("study", 3), first("phone", true), error("js/map/trees.js:120", "TypeError: x is not a function"), failed("menus.json"), failed("ratings")], { ip: "192.0.2.77", headers: { "User-Agent": "TestBrowser/1", Cookie: "id=5" } });
  assert.deepEqual([r.status, r.json, r.cors, r.headers.get("set-cookie")], [200, { counted: 6 }, SITE, null]);
  assert.deepEqual(rows(), { [`${today} view home`]: 1, [`${today} view study`]: 3, [`${today} first phone app`]: 1, [`${today} error js/map/trees.js:120 TypeError: x is not a function`]: 1, [`${today} failed menus.json`]: 1, [`${today} failed ratings`]: 1 });
  await send([view("home"), first("phone", false)]); await send([first("tablet")]); await send([first("desktop", "yes")]);
  assert.equal(rows()[`${today} view home`], 2); for (const device of ["phone", "phone app", "tablet", "desktop"]) assert.equal(rows()[`${today} first ${device}`], 1, device);
  const kept = ["hits", "day_counts"].map((t) => JSON.stringify(db.rows(t))).join() + JSON.stringify([...env.FAVS.all]); assert.ok(!/192\.0\.2|TestBrowser|id=5/.test(kept), "something about the caller is kept"); assert.equal(env.FAVS.all.size, 0, "nothing of it goes to KV");
  // the way navigator.sendBeacon sends it: as plain text
  assert.equal((await call("POST", "/hits", undefined, { raw: JSON.stringify({ hits: [view("map")] }), headers: { "Content-Type": "text/plain;charset=UTF-8" } })).status, 200); assert.equal(rows()[`${today} view map`], 1);

  /* ---- What somebody made up isn't: each of these alone is refused, and next to a good one it is left out ---- */
  clear(); const wrote = db.written;
  const BAD = [null, 5, "view", [], {}, { t: "view" }, { t: ["view"], page: "home" }, { t: "constructor" }, { t: "__proto__", page: "home" }, view("<b>"), view("Home"), view("admin"), view(["home"]), view("home "), view("toString"),
    first("Mozilla/5.0"), first(null), first("phone app"), first({}), failed("https://x.example/a.json"), failed("menus.json?code=blue-tiger-4821"), failed("a".repeat(60)), failed("../secret"), failed("kim@example.ch"), failed(""), failed("data/menus.json"),
    error("app.js", "TypeError: x"), error("https://evil.example/app.js:1", "TypeError: x"), error("app.js:1", "x is not defined"), error("app.js:1", "TypeError: "), error("app.js:1", `TypeError: ${"a".repeat(81)}`), error("app.js:1", "TypeError: kim@example.ch"),
    error("app.js:1", "TypeError: \"HG E 30\" failed"), error("app.js:1", "TypeError: blue-tiger-4821"), error("app.js:1", "TypeError: see http://x"), error("app.js:1", "TypeError: a\nb"), error("app.js:1", "TypeError: 你好"), error("app.js:1", ["TypeError: x"]), error("<img src=x>.js:1", "TypeError: x"), error("app.js:1", null), { t: "check", name: "good" }];
  for (const hit of BAD) { assert.equal((await send([hit])).status, 400, JSON.stringify(hit)); assert.deepEqual((await send([hit, view("home")])).json, { counted: 1 }, JSON.stringify(hit)); }
  assert.deepEqual(names(), ["view home"]); assert.equal(rows()[`${today} view home`], BAD.length); assert.ok(db.written - wrote <= BAD.length * 2);
  for (const raw of ["", "{", "null", "[]", "5", "{}", '{"hits":{}}', '{"hits":[]}', '{"hits":"view"}', '{"hits":null}', JSON.stringify({ hits: [view("home")], more: "x".repeat(2000) })]) assert.equal((await call("POST", "/hits", undefined, { raw })).status, 400, raw.slice(0, 30));
  assert.equal(rows()[`${today} view home`], BAD.length);
  // nobody can add a big number: at most 20 of one thing in a bundle, one visitor, and 15 things
  for (const [n, want] of [[1e9, 20], [-5, 1], [0, 1], [2.5, 1], ["7", 1], [null, 1], [20, 20]]) { clear(); await send([{ ...view("home"), n }]); assert.equal(rows()[`${today} view home`], want, String(n)); }
  clear(); await send([view("home", 15), view("home", 15), first("phone"), first("phone"), first("tablet"), { ...first("desktop"), n: 20 }]); assert.deepEqual(rows(), { [`${today} view home`]: 20, [`${today} first phone`]: 1 });
  clear(); await send(Array.from({ length: 30 }, (_, i) => failed(`file${i}.json`))); assert.equal(names().length, 15);

  /* ---- At most 40 different errors and files a day; the others together ---- */
  clear(); worker = await freshWorker();
  for (let i = 0; i < 60; i += 10) await send(Array.from({ length: 10 }, (_, k) => failed(`file${i + k}.json`)));
  assert.equal(names().length, 41); assert.equal(rows()[`${today} failed other`], 20); await send([failed("file3.json"), failed("file55.json")]); assert.equal(rows()[`${today} failed file3.json`], 2); assert.equal(rows()[`${today} failed other`], 21);
  await send([error("app.js:1", "TypeError: x"), view("home")]); assert.equal(rows()[`${today} error app.js:1 TypeError: x`], 1, "each kind has its own 40");

  /* ---- Rows written: what a visit costs of the 100,000 a day, and the limit ---- */
  clear(); worker = await freshWorker(); await send([view("home")]); // the first of a day also deletes old ones
  let was = db.written; await send([view("home"), view("study"), first("phone")]); await send([view("home"), view("study"), first("phone")]); was = db.written;
  await send([view("home"), view("study"), first("phone")]); assert.equal(db.written - was, 4, "two pages and the first visit of the day: four rows");
  was = db.written; await send([view("study")]); assert.equal(db.written - was, 2, "a later visit with one page: two rows");
  assert.equal(budget(), 2 + 4 * 3 + 2, "the counter for the limit counts these rows");
  const ask = async () => (await call("GET", "/ratings")).json.features.hits; assert.equal(await ask(), true);
  db.exec("UPDATE day_counts SET n = 59999 WHERE what = 'hits'"); assert.equal((await send([view("home")])).status, 200); assert.equal(budget(), 60001);
  was = db.written; assert.equal((await send([view("home")])).status, 429); assert.equal(db.written, was, "above the limit nothing is written"); assert.equal(await ask(), false, "and the site is told not to send any more");
  assert.equal((await call("POST", "/places/report", { device: "device00000000000001", place: "space:HG E 30.7", kind: "full" })).status, 200, "the rest goes on");
  at += DAY; assert.equal(await ask(), true); assert.equal((await send([view("home")])).status, 200, "the next day it counts again"); assert.equal(rows()["2026-12-24 view home"], 1);

  /* ---- One address: 300 bundles in 10 minutes, only in memory ---- */
  worker = await freshWorker();
  for (let i = 0; i < 300; i++) assert.equal((await send([view("home")], { ip: "192.0.2.1" })).status, 200, String(i));
  assert.equal((await send([view("home")], { ip: "192.0.2.1" })).status, 429); assert.equal((await send([view("home")], { ip: "192.0.2.2" })).status, 200, "others go on");
  at += 11 * MINUTE; assert.equal((await send([view("home")], { ip: "192.0.2.1" })).status, 200);

  /* ---- The day is the one in Zurich; 400 days are kept ---- */
  clear(); at = Date.parse("2026-07-01T21:59:00Z"); await send([view("home")]); at += 2 * MINUTE; await send([view("home")]); assert.deepEqual(rows(), { "2026-07-01 view home": 1, "2026-07-02 view home": 1 });
  clear(); at = Date.parse("2026-01-10T10:00:00Z"); worker = await freshWorker(); await send([view("home")]); const start = at;
  for (const [days, there] of [[399, true], [400, true], [401, false]]) { at = start + days * DAY; await send([view("study")]); assert.equal(!!rows()["2026-01-10 view home"], there, `after ${days} days`); assert.equal(db.rows("day_counts").some((x) => x.day === "2026-01-10"), there); }
  // the same limit as in the statistics for the later server
  const { readFileSync } = await import("node:fs"); assert.match(readFileSync(new URL("../api/stats.py", import.meta.url), "utf8"), /^KEEP_DAYS = 400$/m);
}

/* ---- scheduled(): is the site up, how old is the data ---- */
async function siteCheck() {
  at = Date.parse("2026-12-23T10:00:00Z"); worker = await freshWorker(); env = { FAVS: fakeKv(), DB: await fakeD1() }; const row = () => env.DB.rows("checks").at(-1), asked = [], real = globalThis.fetch;
  let page = { status: 200, body: "<html>" }, run = { status: 200, body: "" }, takes = 200, lost = 0; // lost: so many requests fail first
  const minutesOld = (n) => { run = { status: 200, body: JSON.stringify({ at: new Date(at - n * MINUTE).toISOString(), run: 5 }) }; };
  globalThis.fetch = async (url, init) => {
    asked.push(url); assert.ok(init.signal instanceof AbortSignal); assert.ok(!("cache" in init), "older Workers throw an error at that"); if (lost-- > 0) throw new TypeError("network");
    const is = url.includes("status.json") ? run : page; if (is === run) at += takes; return new Response(is.body, { status: is.status });
  };
  const tick = async () => { asked.length = 0; at += 10 * MINUTE; await worker.scheduled({ cron: "*/10 * * * *" }, env, {}); return row(); };
  minutesOld(5); let r = await tick(); assert.deepEqual(asked.map((u) => u.split("?")[0]), ["https://polyuni.github.io/finder/", "https://polyuni.github.io/finder/data/status.json"]);
  assert.deepEqual(r, { day: "2026-12-23", good: 1, slow: 0, failed: 0, aged: 1, age_sum: 15, age_most: 15, old: 0, last_at: at, last_state: "good", last_age: 15 });
  minutesOld(80); takes = 3500; r = await tick(); assert.deepEqual([r.good, r.slow, r.failed, r.aged, r.age_sum, r.age_most, r.old, r.last_state, r.last_age], [1, 1, 0, 2, 105, 90, 1, "slow", 90]);
  takes = 200; minutesOld(0); lost = 1; r = await tick(); assert.equal(r.failed, 0, "lost once: tried again"); assert.equal(r.good, 2);
  lost = 9; r = await tick(); assert.deepEqual([r.failed, r.last_state, r.last_age, r.aged, asked.length], [1, "failed", null, 3, 4], "twice in a row: failed"); lost = 0;
  for (const [which, status] of [["page", 500], ["page", 404], ["run", 404]]) { const [p0, r0] = [page, run]; if (which === "page") page = { status, body: "" }; else run = { status, body: "" }; const n = row().failed; assert.equal((await tick()).failed, n + 1, `${which} ${status}`); [page, run] = [p0, r0]; }
  run = { status: 200, body: "<html>" }; const bad = row().failed; assert.equal((await tick()).failed, bad + 1, "no JSON"); run = { status: 200, body: '{"at":"soon"}' }; r = await tick(); assert.equal(r.failed, bad + 1); assert.equal(r.last_age, null, "up, but the age isn't known");
  run = { status: 200, body: JSON.stringify({ at: new Date(at + 60 * MINUTE).toISOString() }) }; assert.equal((await tick()).last_age, 0, "never less than nothing");

  // what it costs: one or two rows each time, 144 times a day, and nothing in KV
  const was = env.DB.written; await tick(); assert.ok(env.DB.written - was <= 2); assert.equal(env.FAVS.all.size, 0); at += DAY; minutesOld(5); await tick(); assert.equal(env.DB.rows("checks").length, 2, "a row per day");
  // old rows, and messages and reports too, also go on a day without any visit
  await call("POST", "/places/report", { device: "device00000000000001", place: "space:HG E 30.7", kind: "full" }); await call("POST", "/feedback", { kind: "feedback", text: "A message with an address", email: "kim@example.ch", open: 9000 });
  at += DAY; await tick(); assert.equal(env.DB.rows("place_reports").length, 0); at += 180 * DAY; await tick(); assert.equal(env.DB.rows("feedback")[0].email, null); at += 185 * DAY; await tick(); assert.equal(env.DB.rows("feedback").length, 0);
  assert.equal(env.DB.rows("checks").length, 5); at += 50 * DAY; await tick(); assert.ok(env.DB.rows("checks").every((c) => c.day > "2027-01-01"), "after 400 days");
  // without the table it says so in the Cloudflare dashboard (the list of the cron trigger's runs), and nothing else breaks
  env.DB = await fakeD1(""); await assert.rejects(tick()); globalThis.fetch = real;
}

console.log(db ? "dashboard ok" : "dashboard ok, but without the database: this Node has no node:sqlite");
