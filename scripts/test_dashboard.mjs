// node scripts/test_dashboard.mjs
// The owner's page and what it shows: counting visits, the check of every 10 minutes, and the owner's login (the admin key,
// then a code by email) with its routes in the Worker
// (sync/worker.js) on the real tables (sync/schema.sql). Nothing goes over the network. Without the SQLite of Node (before 22.5) the
// parts with the database are left out, and the last line says so.
import "./words.mjs";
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

/* ---- What the site says (site/js/hits/data.js) ---- */
const BASE = "https://polyuni.github.io/finder/", SERVICE = "https://sync.example";
const D = await import("../site/js/hits/data.js");
{
  for (const [nav, no] of [[{}, false], [{ doNotTrack: null }, false], [{ doNotTrack: "0" }, false], [{ doNotTrack: "unspecified" }, false], [{ doNotTrack: "1" }, true], [{ globalPrivacyControl: true }, true], [{ globalPrivacyControl: false }, false]]) assert.equal(D.asksNotTo(nav), no, JSON.stringify(nav));
  for (const [host, no] of [["localhost", true], ["127.0.0.1", true], ["127.0.1.1", true], ["[::1]", true], ["", true], ["polyuni.github.io", false], ["finder.example.ch", false], ["localhost.example.ch", false]]) assert.equal(D.isNoVisit({}, host), no, host);
  assert.equal(D.isNoVisit({ webdriver: true }, "polyuni.github.io"), true); globalThis.testMode = {}; assert.equal(D.isNoVisit({}, "polyuni.github.io"), true, "test mode"); delete globalThis.testMode;
  for (const [w, h, touch, kind] of [[390, 844, true, "phone"], [844, 390, true, "phone"], [820, 1180, true, "tablet"], [1366, 768, false, "desktop"], [1280, 800, true, "tablet"], [400, 700, false, "desktop"]]) assert.equal(D.deviceKind(w, h, touch), kind);

  // where: only our own files, a library only if there is nothing else
  const stack = `TypeError: x\n    at three (${BASE}vendor/three.min.js:6:1)\n    at draw (${BASE}map3d.js?v=abc1234:120:7)\n    at ${BASE}app.js?v=abc1234:9:1`;
  assert.equal(D.placeIn(stack, BASE), "map3d.js:120"); assert.equal(D.placeIn(`draw@${BASE}js/map/trees.js?v=abc1234:12:7`, BASE), "js/map/trees.js:12"); assert.equal(D.placeIn(`at (${BASE}vendor/three.min.js:6:1)`, BASE), "vendor/three.min.js:6");
  for (const other of ["", "at chrome-extension://abc/content.js:1:1", "at https://evil.example/app.js:1:1", `at ${BASE}:5:1`, `${BASE}#place-3:5:5`]) assert.equal(D.placeIn(other, BASE), null, other);

  // what: nothing that could be somebody's
  for (const [message, want] of [["x is not a function", "x is not a function"], ["Cannot read properties of undefined (reading 'HG E 30')", "Cannot read properties of undefined (reading …)"], ["Can't find variable: foo", "Can't find variable: foo"], ["undefined is not an object (evaluating 'a.b')", "undefined is not an object (evaluating …)"],
    ['Unexpected token \'<\', "{"name":"Kim"}" is not valid JSON', "Unexpected token … is not valid JSON"], ['JSON Parse error: Unexpected identifier "Kim"', "JSON Parse error: Unexpected identifier …"], ['It ends with "Kim and', "It ends with …"], ["Failed: 'Kim and", "Failed:…"], [`Failed: '${"Kim ".repeat(200)}'`, "Failed:…"],
    ["data/spaces.json: 404", "data/spaces.json: …"], ["see https://x.example/?code=5 now", "see … now"], ["from kim.lee@example.ch now", "from … now"], ["code blue-tiger-4821 is unknown", "code … is unknown"], ["phone 0791234567", "phone …"], ["你好 there\n<b>", "there <b>"], ["", "?"], [undefined, "?"], ["a".repeat(300), "a".repeat(80)]]) assert.equal(D.cleanMessage(message), want);
  const thrown = (name, message, trace = stack) => ({ error: { name, message, stack: trace } });
  assert.deepEqual(D.errorHit(thrown("TypeError", "x is not a function"), BASE), { t: "error", at: "map3d.js:120", what: "TypeError: x is not a function" });
  assert.deepEqual(D.errorHit({ message: "Uncaught SyntaxError: bad", filename: `${BASE}app.js?v=abc1234`, lineno: 7 }, BASE), { t: "error", at: "app.js:7", what: "Error: Uncaught SyntaxError: bad" });
  assert.equal(D.errorHit(thrown("AbortError", "stopped"), BASE), null); assert.equal(D.errorHit(thrown("TypeError", "x", "at chrome-extension://abc/content.js:1:1"), BASE), null); assert.equal(D.errorHit({ message: "Script error.", filename: "", lineno: 0 }, BASE), null);
  assert.equal(D.errorHit({ error: null, message: "ResizeObserver loop", filename: `${BASE}`, lineno: 0 }, BASE), null); assert.equal(D.errorHit({ error: "just a text", message: "just a text" }, BASE), null);
  assert.equal(D.errorHit(thrown("<b>", "x"), BASE).what, "Error: x");

  // which request: a name, never an address
  for (const [address, want] of [["data/menus.json", "menus.json"], [`${BASE}data/closures.txt?x=1`, "closures.txt"], [`${BASE}js/tour/content.json?v=abc`, "content.json"], [`${SERVICE}/favs/blue-tiger-4821`, "favs"], [`${SERVICE}/buddy/${"a".repeat(32)}`, "buddy"], [`${SERVICE}/ratings`, "ratings"], [`${SERVICE}/places/rate`, "places"], [`${SERVICE}/hits`, null], [`${SERVICE}/admin/summary`, null],
    ["https://api.sharedmobility.ch/v1/x?geometry=8.5,47.3", "sharedmobility"], ["https://ethz.ch/photo.jpg", null], ["https://other.example/finder/data/menus.json", null], ["http://[", null], [undefined, null]]) assert.equal(D.fileName(address, BASE, SERVICE), want, String(address));
  assert.deepEqual([D.isFailure(404, "menus.json"), D.isFailure(200, "menus.json"), D.isFailure(404, "favs"), D.isFailure(429, "places"), D.isFailure(503, "ratings"), D.isFailure(304, "menus.json")], [true, false, false, false, true, false]);
}

/* ---- The page (site/admin/dashboard.html): what its address, its policy and the publishing need ---- */
{
  const { readdirSync, readFileSync } = await import("node:fs"), root = new URL("../", import.meta.url), read = (file) => readFileSync(new URL(file, root), "utf8"), page = read("site/admin/dashboard.html");
  const [, address] = read("site/sync.js").match(/export const SYNC_URL = "([^"]+)"/), [, policy] = page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/);
  assert.equal(policy.match(/connect-src ([^;]+)/)[1], address, "site/admin/dashboard.html: connect-src must be SYNC_URL of site/sync.js"); assert.match(policy, /^default-src 'none'; script-src 'self'; style-src 'self';/); assert.ok(!/unsafe|\*|data: *;.*script/.test(policy));
  assert.match(page, /<meta name="robots" content="noindex, nofollow">/); assert.ok(!/ style=|<script>|<style| on[a-z]+=/.test(page), "the policy lets nothing inside the page run");
  const files = readdirSync(new URL("site/", root), { recursive: true }).filter((f) => /\.(html|js|css|webmanifest|txt)$/.test(f) && !f.startsWith("data/")); assert.ok(files.length > 60);
  // nothing leads there
  assert.deepEqual(files.filter((f) => !f.startsWith("admin/dashboard") && /["'`][./]*(finder\/)?admin\//.test(read(`site/${f}`))), [], "links to it");
  for (const f of files.filter((x) => x.startsWith("admin/dashboard") && x.endsWith(".js"))) assert.ok(!/ style=|\bon[a-z]+="/.test(read(`site/${f}`)), `${f}: no style and no code in the HTML`);
  // published: every file with the ?v= of its version
  const steps = read(".github/workflows/update.yml"), move = read("docs/MOVE.md"); for (const where of [steps, move]) for (const what of ["dashboard\\.css", "dashboard\\.js", "js/hits/*.js"]) assert.ok(where.includes(what), `${what} isn't stamped`);
  for (const [, from] of page.matchAll(/(?:href|src)="([^"]+\.(?:css|js))"/g)) assert.ok(steps.includes(from.replace("../", "").replaceAll(".", "\\.")), `${from} isn't stamped`);

  const { answerLink } = await import("../site/admin/dashboard-inbox.js"), { ticks, dayText } = await import("../site/admin/dashboard-charts.js"), mail = (more) => new URL(answerLink({ email: "kim@example.ch", text: "Hello\nyou", day: "2026-12-03", ...more }));
  assert.equal(mail().pathname, "kim@example.ch"); assert.equal(mail().searchParams.get("body"), "\r\n\r\n\r\nOn 3 Dec you wrote:\r\n> Hello\r\n> you"); assert.deepEqual([...mail({ email: "a?bcc=x@example.ch&b", text: "&cc=y@example.ch" }).searchParams.keys()], ["subject", "body"]); assert.ok(answerLink({ email: "a@b.ch", text: "🙂".repeat(2000), day: "2026-12-03" }).length < 8000);
  for (const [most, want] of [[0, "0,1"], [1, "0,1"], [3, "0,1,2,3"], [7, "0,2,4,6,8"], [100, "0,50,100"], [101, "0,50,100,150"], [980, "0,500,1000"], [12345, "0,5000,10000,15000"]]) assert.equal(ticks(most).join(), want, String(most)); assert.equal(dayText("2026-12-03"), "3 Dec"); assert.equal(dayText("<b>"), "");
}

const db = await fakeD1();
// What the tests of the owner's login and routes share
const KEY = "a key made up for these tests", OWNER = "hello@polystudy.ch";
const ownersEnv = async () => ({ FAVS: fakeKv(), DB: await fakeD1(), ADMIN_KEY: KEY, LOGIN_SECRET: "0123456789abcdef".repeat(4), LOGIN_SENDER: "test", TEST_MAILS: [] });
const freshOwner = async () => { env = await ownersEnv(); worker = await freshWorker(); };
const as = (secret, method, path, body, how = {}) => call(method, path, method === "POST" ? body ?? { do: "delete", id: 1 } : undefined, { ...how, headers: { ...(secret === null ? {} : { Authorization: `Bearer ${secret}` }), ...how.headers } });
const start = (key = KEY, body = {}, how) => as(key, "POST", "/admin/start", body, how), check = (code, ask, key = KEY, how) => as(key, "POST", "/admin/check", { code, ask }, how), summaryAs = (token, how) => as(token, "GET", "/admin/summary", undefined, how);
const lastCode = () => env.TEST_MAILS.at(-1).text.match(/\b\d{6}\b/)[0], other = (code, n = 1) => String((Number(code) + n) % 1e6).padStart(6, "0"), says = (r) => [r.status, r.json.why];
// Both steps: the token
async function enter() {
  at += 2 * MINUTE; const asked = await start(env.ADMIN_KEY); assert.equal(asked.status, 200, asked.text);
  const r = await check(lastCode(), asked.json.ask, env.ADMIN_KEY); assert.equal(r.status, 200, r.text); return r.json.token;
}
const user = async (email) => { at += 2 * MINUTE; const { json } = await call("POST", "/login/start", { email }); return (await call("POST", "/login/check", { email, code: lastCode(), ask: json.ask })).json.token; };

if (db) { await counting(); await siteCheck(); await ownersLogin(); await ownersPage(); }

async function counting() {
  /* ---- A database without the table, or one that fails: off, the rest goes on ---- */
  const before = SCHEMA.slice(0, SCHEMA.indexOf("/* How often something was counted")); assert.ok(before.includes("feedback_day") && !/EXISTS hits/.test(before));
  for (const [broken, features] of [[await fakeD1(before), { places: true, feedback: true, hits: false, login: false }], [Object.assign(await fakeD1(), { broken: true }), { places: false, feedback: false, hits: false, login: false }]]) {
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

  // the site and the Worker agree: whatever the site makes of an error or a request is taken
  for (const message of ["x is not a function", "Can't find variable: foo", "{}[]<>=+*&|!?$/-_ a.b(c), d; e: f", "a#b%c^d~e\\f", "Grüezi 你好 🙂", "...", "www.example.ch", "12345", "a".repeat(200), "", `${"x ".repeat(39)}'`]) {
    clear(); const hit = D.errorHit({ error: { name: "RangeError", message, stack: `at ${BASE}vendor/three.min.js:6:1` } }, BASE); assert.equal((await send([hit])).status, 200, hit.what); assert.equal(names()[0], `error vendor/three.min.js:6 ${hit.what}`);
  }
  for (const address of ["data/menus.json", "data/exam_hours.txt", "js/tour/content.json", `${SERVICE}/favs/blue-tiger-4821`, "https://api.sharedmobility.ch/v1/x"]) assert.equal((await send([failed(D.fileName(address, BASE, SERVICE))])).status, 200, address);
  for (const [w, touch] of [[390, true], [820, true], [1440, false]]) assert.equal((await send([first(D.deviceKind(w, 1200, touch), true)])).status, 200);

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
  // nobody can add a big number: at most 20 of one thing in a bundle, one visitor, and 20 things
  for (const [n, want] of [[1e9, 20], [-5, 1], [0, 1], [2.5, 1], ["7", 1], [null, 1], [20, 20]]) { clear(); await send([{ ...view("home"), n }]); assert.equal(rows()[`${today} view home`], want, String(n)); }
  clear(); await send([view("home", 15), view("home", 15), first("phone"), first("phone"), first("tablet"), { ...first("desktop"), n: 20 }]); assert.deepEqual(rows(), { [`${today} view home`]: 20, [`${today} first phone`]: 1 });
  clear(); await send(Array.from({ length: 30 }, (_, i) => failed(`file${i}.json`))); assert.equal(names().length, 20);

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

/* ---- The owner's login: the key, then a code by email ---- */
async function ownersLogin() {
  at = Date.parse("2026-12-24T10:00:00Z");
  const rows = (table) => env.DB.rows(table);

  // the key alone opens nothing, however it comes, and nothing was sent or changed by trying
  await freshOwner(); await call("POST", "/feedback", { kind: "feedback", text: "My secret message", open: 9000 });
  for (const [m, path] of [["GET", "/admin/summary"], ["GET", "/admin/feedback"], ["POST", "/admin/feedback"], ["POST", "/admin/out"]]) {
    worker = await freshWorker(); const r = await as(KEY, m, path); assert.deepEqual(says(r), [401, "session"], `${m} ${path}`); assert.ok(!r.text.includes("secret message"));
  }
  assert.equal(rows("feedback").length, 1); assert.equal(env.TEST_MAILS.length, 0);

  // the right way
  let asked = await start(); assert.deepEqual([asked.status, Object.keys(asked.json).sort().join(), asked.json.again, asked.json.works], [200, "again,ask,sent,works", 60, 600]);
  const [mail, ...more] = env.TEST_MAILS; assert.equal(more.length, 0); assert.equal(mail.to, OWNER); assert.equal(mail.subject, "Your PolyStudy dashboard code");
  assert.match(mail.text, /You didn't ask for it\? Then somebody has your admin key: change ADMIN_KEY in Cloudflare now\./); assert.match(mail.html, /Then somebody has your admin key: change ADMIN_KEY in Cloudflare now\./);
  assert.ok(mail.html.includes(lastCode()) && !/[{}]\s*code|\$\{|undefined/.test(mail.html + mail.text)); assert.ok(!asked.text.includes(lastCode()) && !/polystudy|@/.test(asked.text), "neither the code nor the address is in the answer");
  let r = await check(lastCode(), asked.json.ask); assert.equal(r.status, 200); assert.deepEqual(Object.keys(r.json), ["token", "days"]); assert.match(r.json.token, /^[0-9a-f]{64}$/); assert.equal(r.json.days, 30);
  const { token } = r.json; assert.equal((await summaryAs(token)).status, 200); assert.match((await as(token, "GET", "/admin/feedback")).text, /secret message/);
  assert.deepEqual(says(await check(lastCode(), asked.json.ask)), [410, "expired"], "a code works once");
  assert.deepEqual(says(await as(token, "POST", "/admin/start")), [401, "key"], "the token isn't the key");

  // what is kept: only hashes, marked as admin
  const kept = JSON.stringify([rows("login_codes"), rows("login_sessions"), rows("login_accounts"), rows("day_counts")]), sha = async (x) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x))).toString("hex");
  for (const x of [KEY, token, lastCode(), asked.json.ask, OWNER, "polystudy", env.LOGIN_SECRET, await sha(token), await sha(KEY)]) assert.ok(!kept.includes(x), `${x} is in the tables`);
  assert.deepEqual([rows("login_codes").map((x) => x.who), rows("login_sessions").map((x) => x.who), rows("login_accounts")], [["admin"], ["admin"], []]);

  // no address can be sent in, whichever way it is tried
  for (const body of [{ email: "evil@example.ch" }, { to: "evil@example.ch", address: "evil@example.ch", mail: { to: "evil@example.ch" } }, { __proto__: null, ADMIN_EMAIL: "evil@example.ch" }]) { await freshOwner(); assert.equal((await start(KEY, body)).status, 200); assert.deepEqual(env.TEST_MAILS.map((m) => m.to), [OWNER]); }
  await freshOwner(); assert.equal((await call("POST", "/admin/start?email=evil@example.ch&to=evil@example.ch", undefined, { raw: "email=evil@example.ch", headers: { Authorization: `Bearer ${KEY}`, From: "evil@example.ch", "X-Email": "evil@example.ch" } })).status, 200); assert.deepEqual(env.TEST_MAILS.map((m) => m.to), [OWNER]);
  // Resend gets it too, with the same address
  await freshOwner(); Object.assign(env, { LOGIN_SENDER: "mail", MAIL_KEY: "k", MAIL_FROM: "from@example.ch" }); const real = globalThis.fetch, sent = [];
  globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response("{}", { status: sent.length > 1 ? 403 : 200 }); };
  assert.equal((await start()).status, 200); assert.deepEqual([sent[0].to, sent[0].from], [OWNER, "from@example.ch"]);
  at += 2 * MINUTE; assert.deepEqual(says(await start()), [502, "send"], "the mail service refuses"); globalThis.fetch = real;

  // a wrong, an old and a replaced code; somebody else's "ask"
  await freshOwner(); asked = await start(); const code = lastCode();
  for (const [c, ask] of [["12345", asked.json.ask], ["1234567", asked.json.ask], [Number(code), asked.json.ask], [code, ""], [code, undefined], [undefined, asked.json.ask]]) assert.deepEqual(says(await check(c, ask)), [400, "code"]);
  assert.deepEqual(says(await check(code, "b".repeat(32))), [410, "expired"], "a code without its ask"); r = await check(other(code), asked.json.ask); assert.deepEqual([...says(r), r.json.left], [401, "wrong", 4]);
  for (const key of ["wrong, but long enough for a key", null]) assert.deepEqual(says(await check(code, asked.json.ask, key)), [401, "key"], "the right code without the key");
  at += 10 * MINUTE; assert.deepEqual(says(await check(code, asked.json.ask)), [410, "expired"], "after 10 minutes");
  await freshOwner(); asked = await start(); const first = lastCode(); assert.deepEqual(says(await start()), [429, "wait"], "one a minute"); at += MINUTE; const again = await start(); assert.equal(again.status, 200);
  assert.deepEqual(says(await check(first, asked.json.ask)), [410, "expired"], "a newer one was sent"); at += 10 * MINUTE - 1; assert.equal((await check(lastCode(), again.json.ask)).status, 200, "just in time");

  // 5 wrong tries, also many at once and from many addresses; the right one of two at the same time gets in once
  await freshOwner(); asked = await start(); for (const left of [4, 3, 2, 1]) assert.equal((await check(other(lastCode(), left), asked.json.ask)).json.left, left);
  assert.deepEqual(says(await check(other(lastCode(), 9), asked.json.ask)), [429, "tries"]); assert.deepEqual(says(await check(lastCode(), asked.json.ask)), [429, "tries"], "after 5 wrong ones not even the right one works"); assert.equal(rows("login_sessions").length, 0);
  at += 2 * MINUTE; asked = await start(); const many = await Promise.all(Array.from({ length: 40 }, (_, i) => check(other(lastCode(), i + 1), asked.json.ask, KEY, { ip: `192.0.2.${i}` }))); assert.equal(many.filter((x) => x.json.why === "wrong").length, 4); assert.equal(many.filter((x) => x.json.why === "tries").length, 36);
  at += 2 * MINUTE; asked = await start(); const both = await Promise.all([check(lastCode(), asked.json.ask), check(lastCode(), asked.json.ask)]); assert.deepEqual(both.map((x) => x.status).sort(), [200, 410]);

  // 3 a day, the 4th isn't sent; the next day, or with a new key, it starts again
  at += 2 * MINUTE; assert.deepEqual(says(await start()), [429, "mailbox"]); assert.equal(env.TEST_MAILS.length, 3); worker = await freshWorker(); at += 60 * MINUTE; assert.deepEqual(says(await start()), [429, "mailbox"], "also from another Worker");
  env.ADMIN_KEY = "another key made up for the tests"; assert.equal((await start(env.ADMIN_KEY)).status, 200, "a new key"); env.ADMIN_KEY = KEY; assert.deepEqual(says(await start()), [429, "mailbox"]); at += DAY; assert.equal((await start()).status, 200, "the next day"); assert.equal(env.TEST_MAILS.length, 5);

  // the 97 codes of the users are used up: the owner's still comes, and doesn't count there. Nor does the login of a user with the owner's address
  await freshOwner(); const day = "2026-12-25"; at = Date.parse(`${day}T10:00:00Z`); env.DB.exec(`INSERT INTO day_counts VALUES ('${day}', 'login-code', 97)`);
  assert.deepEqual(says(await call("POST", "/login/start", { email: "kim@example.ch" })), [429, "today"]); assert.equal((await start()).status, 200); assert.equal(rows("day_counts").find((x) => x.what === "login-code").n, 97);
  await freshOwner(); for (let i = 0; i < 5; i++) { at += 2 * MINUTE; assert.equal((await call("POST", "/login/start", { email: OWNER })).status, 200); } assert.deepEqual(says(await call("POST", "/login/start", { email: OWNER })), [429, "mailbox"]); assert.equal((await start()).status, 200, "its own count");

  // a user's code and token never work here, the owner's never at /login/
  await freshOwner(); const theirs = await user(OWNER), mine = await enter(); worker = await freshWorker();
  for (const [m, path] of [["GET", "/admin/summary"], ["GET", "/admin/feedback"], ["POST", "/admin/out"]]) assert.deepEqual(says(await as(theirs, m, path)), [401, "session"], path);
  const login = (secret, method, path, body) => call(method, path, body, { headers: { Authorization: `Bearer ${secret}` } });
  assert.equal((await login(theirs, "GET", "/login/me")).status, 200);
  for (const [m, path, body] of [["GET", "/login/me"], ["POST", "/login/out", { everywhere: true }], ["DELETE", "/login/account", { synced: true }]]) assert.deepEqual(says(await login(mine, m, path, body)), [401, "session"], path);
  await login(mine, "POST", "/login/out", {}); assert.equal((await summaryAs(mine)).status, 200, "/login/out doesn't end it"); await login(theirs, "DELETE", "/login/account", { synced: true }); assert.equal((await summaryAs(mine)).status, 200, "a deleted account doesn't either");
  at += 2 * MINUTE; const users = (await call("POST", "/login/start", { email: OWNER })).json; assert.deepEqual(says(await check(lastCode(), users.ask)), [410, "expired"], "a user's code");
  asked = await start(); assert.deepEqual(says(await call("POST", "/login/check", { email: OWNER, code: lastCode(), ask: asked.json.ask })), [410, "expired"], "the owner's code at /login/");

  // signing out ends only this login, at once; the others go on
  const [one, two] = [await (async () => { await freshOwner(); return enter(); })(), await enter()]; assert.deepEqual((await as(one, "POST", "/admin/out")).json, { out: true }); assert.deepEqual(says(await summaryAs(one)), [401, "session"]); assert.equal((await summaryAs(two)).status, 200); assert.equal(rows("login_sessions").length, 1);
  assert.deepEqual(says(await as(one, "POST", "/admin/out")), [401, "session"]);
  // 30 days, then it is over and deleted
  at += 29 * DAY; assert.equal((await summaryAs(two)).status, 200, "after 29 days"); at += DAY; assert.deepEqual(says(await summaryAs(two)), [401, "session"], "after 30 days"); worker = await freshWorker(); await call("GET", "/ratings"); assert.equal(rows("login_sessions").length, 0); assert.equal(rows("login_codes").length, 0);
  // a new ADMIN_KEY, or a new LOGIN_SECRET, ends all of them
  for (const change of [{ ADMIN_KEY: "another key made up for the tests" }, { LOGIN_SECRET: "f".repeat(64) }]) { await freshOwner(); const old = [await enter(), await enter()]; Object.assign(env, change); for (const x of old) assert.deepEqual(says(await summaryAs(x)), [401, "session"], Object.keys(change)[0]); assert.equal((await summaryAs(await enter())).status, 200); }
  // a code that was sent before the key was changed
  await freshOwner(); asked = await start(); env.ADMIN_KEY = "another key made up for the tests"; assert.deepEqual(says(await check(lastCode(), asked.json.ask)), [401, "key"]); assert.deepEqual(says(await check(lastCode(), asked.json.ask, env.ADMIN_KEY)), [410, "expired"]);

  // something is missing: closed, also with a token, and it says why. Never the key alone
  const ways = [["secret", { LOGIN_SECRET: undefined }], ["secret", { LOGIN_SECRET: "x".repeat(31) }], ["sender", { LOGIN_SENDER: undefined }], ["sender", { LOGIN_SENDER: "none" }], ["sender", { TEST_MAILS: undefined }], ["db", { DB: undefined }], ["db", { DB: await fakeD1("") }]];
  for (const [why, change] of ways) {
    await freshOwner(); const had = await enter(); at += 2 * MINUTE; Object.assign(env, change);
    for (const x of [await start(), await check("123456", "a".repeat(32)), await summaryAs(had), await as(had, "GET", "/admin/feedback")]) assert.deepEqual(says(x), [503, why], Object.keys(change)[0]);
    assert.ok([401, 503].includes((await summaryAs(KEY)).status), "never the key alone");
    assert.deepEqual(says(await start("wrong, but long enough for a key")), [401, "key"], "only the owner hears why");
    if (why === "sender") assert.deepEqual((await as(had, "POST", "/admin/out")).json, { out: true }, "signing out needs no mail");
  }
  await freshOwner(); const had = await enter(); env.DB.broken = true; assert.deepEqual(says(await summaryAs(had)), [503, "db"]); assert.deepEqual(says(await start()), [503, "db"]);

  // wrong tokens count like wrong keys, together with them
  await freshOwner(); const good = await enter(), from = (secret, ip, path = "/admin/summary") => as(secret, path === "/admin/start" ? "POST" : "GET", path, undefined, { ip }).then((x) => x.status);
  for (let i = 0; i < 3; i++) assert.equal(await from(`${i}`.repeat(64), "192.0.2.1"), 401); for (let i = 0; i < 2; i++) assert.equal(await from("a wrong key that is long enough", "192.0.2.1", "/admin/start"), 401);
  assert.equal(await from(good, "192.0.2.1"), 429); assert.equal(await from(KEY, "192.0.2.1", "/admin/start"), 429); assert.equal(await from(good, "192.0.2.2"), 200); at += 11 * MINUTE; assert.equal(await from(good, "192.0.2.1"), 200);
  const guesses = await Promise.all(Array.from({ length: 50 }, () => from("0".repeat(64), "192.0.2.9"))); assert.equal(guesses.filter((x) => x === 401).length, 5, "many at once don't get more tries");
}

/* ---- The routes for the owner: nothing without the token ---- */
async function ownersPage() {
  const ROUTES = [["GET", "/admin/summary"], ["GET", "/admin/summary?days=7"], ["GET", "/admin/feedback"], ["GET", "/admin/feedback?state=new"], ["POST", "/admin/feedback"], ["DELETE", "/admin/feedback"], ["POST", "/admin/start"], ["GET", "/admin/start"], ["POST", "/admin/check"], ["POST", "/admin/out"], ["GET", "/admin"], ["GET", "/admin/"], ["GET", "/admin/key"], ["GET", "/admin/__proto__"]];
  at = Date.parse("2026-12-24T10:00:00Z"); await freshOwner(); const secret = /secret|kim@/i, rows = () => env.DB.rows("feedback");
  const write = (text, more) => call("POST", "/feedback", { kind: "feedback", text, open: 9000, ...more });
  await write("My secret message", { email: "kim@example.ch" });

  // no secret set: like a route that doesn't exist, with any key, letter for letter
  const nowhere = await call("GET", "/nothing-here"); assert.equal(nowhere.status, 404);
  for (const key of [undefined, "", "   "]) { env.ADMIN_KEY = key; for (const given of [null, "", KEY, "undefined"]) for (const [m, path] of ROUTES) { const r = await as(given, m, path); assert.deepEqual([r.status, r.text], [404, nowhere.text], `${key} ${given} ${m} ${path}`); } }
  // a key that is too short is refused, also the right one
  env.ADMIN_KEY = "short key of 19 car"; assert.equal(env.ADMIN_KEY.length, 19); let r = await start(env.ADMIN_KEY); assert.deepEqual(says(r), [503, "short"]); assert.equal(env.TEST_MAILS.length, 0); assert.equal(rows().length, 1);

  // set: only with the token (or, for the two steps, exactly this key), and nothing of the messages in any other answer
  env.ADMIN_KEY = KEY; let token = await enter(); const good = await as(token, "GET", "/admin/feedback"); assert.equal(good.status, 200); assert.match(good.text, secret); assert.equal(good.headers.get("cache-control"), "no-store"); assert.equal(good.cors, SITE); const mails = env.TEST_MAILS.length;
  for (const given of [null, "", " ", KEY.slice(1), `${KEY}x`, KEY.toUpperCase(), "undefined", "null", "x".repeat(5000), KEY.replaceAll(" ", "%20"), token.slice(1), `${token}0`, token.toUpperCase().replace(/^\d*$/, "A")]) for (const [m, path] of ROUTES) {
    worker = await freshWorker(); r = await as(given, m, path); assert.equal(r.status, /^\/admin\/(summary|feedback|start|check|out)(\?|$)/.test(path) ? 401 : 404, `${given} ${m} ${path}`); assert.ok(!secret.test(r.text));
  }
  worker = await freshWorker(); assert.equal(env.TEST_MAILS.length, mails, "a wrong key sends nothing");
  for (const [real, m, path] of [[KEY, "POST", "/admin/start"], [token, "GET", "/admin/summary"]]) for (const Authorization of [real, `Basic ${btoa(`owner:${real}`)}`, `Token ${real}`, `bearer ${real}`]) assert.equal((await call(m, path, undefined, { headers: { Authorization } })).status, 401, Authorization);
  for (const path of [`/admin/summary?token=${token}`, `/admin/feedback?Authorization=Bearer%20${token}`]) assert.equal((await call("GET", path)).status, 401, "never in the address");
  assert.equal((await call("POST", "/admin/feedback", { do: "delete", id: 1, key: KEY, token })).status, 401); assert.equal(rows().length, 1);
  at += 2 * MINUTE; assert.equal((await start(` ${KEY} `)).status, 200); env.ADMIN_KEY = `${KEY}\n`; assert.equal((await as(token, "GET", "/admin/summary")).status, 200, "a line break after the secret, from pasting it"); env.ADMIN_KEY = KEY;
  for (const [m, path, whose] of [["GET", "/admin/start", KEY], ["GET", "/admin/check", KEY], ["GET", "/admin/out", token]]) assert.equal((await as(whose, m, path)).status, 405, path);

  // only our own site: not another one, not none, and not localhost either
  for (const from of ["https://evil.example", "null", null, "http://localhost:8765", "https://polyuni.github.io.evil.example"]) for (const [m, path, whose] of [["GET", "/admin/summary", token], ["OPTIONS", "/admin/summary", token], ["POST", "/admin/start", KEY], ["POST", "/admin/check", KEY]]) { r = await as(whose, m, path, undefined, { from }); assert.deepEqual([r.status, r.cors], [403, null], `${from} ${m}`); }
  const allowed = async (path, from = SITE) => (await call("OPTIONS", path, undefined, { from })).headers.get("access-control-allow-headers");
  for (const path of ["/admin/summary", "/admin/start"]) assert.equal(await allowed(path), "Content-Type, Authorization"); for (const path of ["/ratings", "/hits", "/feedback", "/favs/blue-tiger-4821", "/administrator"]) assert.equal(await allowed(path), "Content-Type", path);

  // wrong keys: 5 from one address, then nothing for 10 minutes, not even with the right one; others go on. GET: the key is looked at, but no code is sent (405)
  worker = await freshWorker(); const from = (key, ip) => as(key, "GET", "/admin/start", undefined, { ip }).then((x) => x.status);
  for (let i = 0; i < 5; i++) assert.equal(await from(`wrong ${i}, but long enough for a key`, "192.0.2.1"), 401); assert.equal(await from(KEY, "192.0.2.1"), 429); assert.equal(await from(KEY, "192.0.2.2"), 405);
  at += 9 * MINUTE; assert.equal(await from(KEY, "192.0.2.1"), 429); at += 2 * MINUTE; assert.equal(await from(KEY, "192.0.2.1"), 405);
  for (let i = 0; i < 40; i++) assert.equal((await as(token, "GET", "/admin/summary", undefined, { ip: "192.0.2.1" })).status, 200, "the right token can be used as often as needed");
  for (let i = 0; i < 4; i++) await from("wrong", "192.0.2.1"); assert.equal(await from(KEY, "192.0.2.1"), 405); for (let i = 0; i < 4; i++) assert.equal(await from("wrong", "192.0.2.1"), 401, "the right one starts the count again");
  const many = await Promise.all(Array.from({ length: 50 }, () => from("wrong", "192.0.2.9"))); assert.equal(many.filter((x) => x === 401).length, 5, "many at once don't get more tries");
  // the two are compared by their hashes and every character is looked at, as sameHash does (its own test: test_buddy.mjs)
  const code = (await import("node:fs")).readFileSync(new URL("../sync/worker.js", import.meta.url), "utf8"), body = code.match(/async function refused\([\s\S]*?\n}/)[0];
  assert.match(body, /!sameHash\(await sha256\(given\.trim\(\)\), await sha256\(key\)\)/); assert.ok(!/given[^;]*===|===[^;]*given|key\)? *===/.test(body)); assert.equal(code.match(/ADMIN_KEY \|\|/g).length, 1);
  assert.ok(!/console\.|waitUntil/.test(code), "nothing is logged");

  /* ---- The numbers ---- */
  await freshOwner(); token = await enter(); const summary = async (days = "") => (await as(token, "GET", `/admin/summary${days && `?days=${days}`}`)).json;
  const none = await summary(); assert.deepEqual(none, { today: "2026-12-24", days: 30, perDay: [], counts: [], names: [], errors: [], checks: [], last: null, places: { places: 0, stars: null, votes: null }, top: [], reports: [], messages: [], since: { hits: null, counts: null, checks: null }, dishes: { votes: 0, stars: 0 }, hitsMost: 60000 });
  for (const [asked, days] of [["7", 7], ["90", 90], ["900", 90], ["0", 30], ["-5", 1], ["x", 30], ["1e1", 10], ["", 30]]) assert.equal((await summary(asked)).days, days, asked);
  const put = (what, name, ago, n) => env.DB.exec(`INSERT INTO hits VALUES ('${N.dayBefore("2026-12-24", ago)}', '${what}', '${name}', ${n})`), N = await import("../site/admin/dashboard-numbers.js");
  for (let ago = 0; ago < 80; ago++) { put("view", "study", ago, 10); put("view", "home", ago, 5); put("first", "phone", ago, 3); put("first", "phone app", ago, 1); put("first", "desktop", ago, 2); }
  put("error", "app.js:1 TypeError: old", 5, 9); put("error", "app.js:2 TypeError: new", 0, 1); put("error", "app.js:3 TypeError: before", 40, 1); put("failed", "menus.json", 1, 4);
  for (const [device, stars] of [["device00000000000001", 5], ["device00000000000002", 2]]) await call("POST", "/places/rate", { device, place: "space:HG E 30.7", stars }); await call("POST", "/places/rate", { device: "device00000000000001", place: "space:MathBib", stars: 4 });
  await call("POST", "/places/report", { device: "device00000000000001", place: "room:HG E 5", kind: "locked" }); await write("One message that is new"); await write("Another one that is done"); env.DB.exec("UPDATE feedback SET state = 'done' WHERE id = 2");
  for (const [device, r] of [["device00000000000001", 5], ["device00000000000001", 5], ["device00000000000001", 0], ["device00000000000002", 4]]) assert.equal((await call("POST", "/ratings", { device, key: "curry", r })).status, 200);
  env.DB.exec("INSERT INTO checks VALUES ('2026-12-24', 90, 5, 5, 95, 950, 40, 0, 1782295200000, 'good', 8), ('2026-12-23', 144, 0, 0, 144, 1440, 12, 0, 1782295200000, 'slow', 9)");
  const s = await summary("7"); assert.deepEqual(s.errors, [{ name: "app.js:2 TypeError: new", n: 1, last: "2026-12-24" }, { name: "app.js:1 TypeError: old", n: 9, last: "2026-12-19" }]); assert.deepEqual(s.names[0], { what: "view", name: "study", n: 70 });
  assert.deepEqual(s.reports, [{ place: "room:HG E 5", kind: "locked", people: 1 }], "the owner also sees a single one"); assert.deepEqual(s.top.map((x) => x.place), ["space:HG E 30.7", "space:MathBib"]); assert.deepEqual(s.last, { last_at: 1782295200000, last_state: "good", last_age: 8 });
  assert.equal(s.counts.find((c) => c.what === "dish-rate").n, 2, "a new star for a dish is counted, the same one again and taking it back aren't"); assert.deepEqual(s.dishes, { votes: 1, stars: 4 });
  assert.ok(!JSON.stringify(s).includes("message that"), "the messages aren't in it");

  // what the page makes of it
  let n = N.numbersOf(s); assert.deepEqual(n.days, ["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"]);
  assert.deepEqual([n.visitors.total, n.views.total, n.visitors.change, n.views.list.join()], [42, 105, 0, "15,15,15,15,15,15,15"]); assert.deepEqual([n.errors.total, n.failed.total, n.failed.list.at(-2)], [10, 4, 4]);
  assert.deepEqual(n.devices, { kinds: [["phone", 28], ["desktop", 14], ["tablet", 0]], all: 42, app: 7 }); assert.deepEqual(n.pages, [["study", 70], ["home", 35]]); assert.deepEqual(n.files, [["menus.json", 4]]);
  assert.deepEqual([n.places, n.dishes, n.top[0]], [{ stars: 11 / 3, votes: 3 }, { stars: 4, votes: 1 }, { place: "space:HG E 30.7", stars: 3.5, votes: 2 }]); assert.deepEqual(n.messages, { new: 1, done: 1 }); assert.deepEqual([n.ratings.total, n.reports.total], [5, 1]);
  assert.deepEqual([Math.round(n.check.share * 100) / 100, n.check.failed, n.check.slow, n.check.points, Math.round(n.check.age.average), n.check.age.most], [97.95, 5, 5, null, 10, 40]); assert.equal(n.check.days.filter(Boolean).length, 2); assert.deepEqual(n.check.last, { at: 1782295200000, state: "good", age: 8 });
  // the change: full days only, and only if there was something counted all that time before
  put("first", "tablet", 3, 21); put("first", "tablet", 0, 500); n = N.numbersOf(await summary("7")); assert.equal(n.visitors.change, 50, "today isn't in it"); assert.equal(N.numbersOf(await summary("30")).visitors.change, 12); assert.equal(N.numbersOf(await summary("45")).visitors.change, null, "80 days aren't enough to compare 45 with 45");
  assert.equal(N.changeOf(5, 0), null); assert.equal(N.changeOf(0, 5), -100); assert.equal(n.isFull, false); env.DB.exec("INSERT INTO day_counts VALUES ('2026-12-24', 'hits', 60000)"); assert.equal(N.numbersOf(await summary("7")).isFull, true);
  // tables that aren't there yet: only what needs them is missing
  await freshOwner(); env.DB.exec("DROP TABLE hits; DROP TABLE checks"); token = await enter(); await write("Written before the tables came"); n = N.numbersOf(await summary()); assert.deepEqual([n.visitors, n.check, n.pages, n.devices, n.newest], [null, null, null, null, null]); assert.deepEqual([n.messages.new, n.ratings.total], [1, 0]);
  for (const table of ["day_counts", "place_votes", "place_totals", "place_reports", "place_report_totals", "feedback"]) env.DB.exec(`DROP TABLE ${table}`); worker = await freshWorker(); n = N.numbersOf(await summary()); assert.deepEqual([n.messages, n.top, n.ratings, n.today_reports], [null, null, null, null]); assert.equal((await as(token, "GET", "/admin/feedback")).status, 503);

  /* ---- The messages: read, mark, delete ---- */
  await freshOwner(); token = await enter(); const list = async (q = "") => (await as(token, "GET", `/admin/feedback${q}`)).json, change = (body) => as(token, "POST", "/admin/feedback", body), texts = async (q) => (await list(q)).messages.map((m) => m.text.split(" ").at(-1)).join();
  for (let i = 1; i <= 120; i++) { if (i % 60 === 0) { at += DAY; } env.DB.exec(`INSERT INTO feedback (day, kind, text, email, state) VALUES ('2026-12-24', '${i % 2 ? "problem" : "request"}', 'Number ${i}', ${i > 117 ? "'Kim@Example.ch'" : "NULL"}, 'new')`); }
  let page = await list(); assert.deepEqual([page.messages.length, page.more, page.messages[0].text], [50, true, "Number 120"]); page = await list(`?before=${page.messages.at(-1).id}`); assert.equal(page.messages[0].text, "Number 70"); page = await list("?before=21"); assert.deepEqual([page.messages.length, page.more], [20, false]);
  assert.equal(await texts("?kind=problem&before=6"), "5,3,1"); assert.equal(await texts("?state=done"), ""); assert.deepEqual((await change({ do: "done", id: 3 })).json, { changed: 1 }); assert.equal(await texts("?state=done"), "3"); assert.equal(await texts("?state=new&before=6"), "5,4,2,1");
  assert.deepEqual((await change({ do: "new", id: 3 })).json, { changed: 1 }); assert.deepEqual((await change({ do: "delete", id: 3 })).json, { changed: 1 }); assert.deepEqual((await change({ do: "delete", id: 3 })).json, { changed: 0 }); assert.deepEqual((await change({ do: "deleteFrom", email: "kim@example.ch" })).json, { changed: 3 }); assert.equal(rows().length, 116);
  const left = rows().length;
  for (const body of [{}, { do: "delete" }, { do: "delete", id: "1" }, { do: "delete", id: null }, { do: "delete", id: 1.5 }, { do: "constructor", id: 1 }, { do: ["delete"], id: 1 }, { do: "deleteFrom" }, { do: "deleteFrom", email: null }, { do: "deleteFrom", email: "" }, { do: "deleteFrom", email: "%" }, { do: "deleteFrom", id: 1 }, { do: "gone", id: 1 }]) assert.equal((await change(body)).status, 400, JSON.stringify(body));
  for (const q of ["?state=gone", "?kind=x", "?before=x", "?before=1%20OR%201", "?state=new'--"]) assert.equal((await as(token, "GET", `/admin/feedback${q}`)).status, 400, q); assert.equal((await as(token, "PUT", "/admin/feedback")).status, 405); assert.equal((await as(token, "POST", "/admin/summary")).status, 405); assert.equal(rows().length, left);
}

console.log(db ? "dashboard ok" : "dashboard ok, but without the database: this Node has no node:sqlite");
