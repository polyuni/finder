// node scripts/test_places.mjs
// Ratings and reports of places: the routes of the Worker (sync/worker.js) on the real tables (sync/schema.sql). Nothing goes over the
// network. Then the site's side (site/js/places/data.js, site/js/service.js) with this same Worker.
// Without the SQLite of Node (before 22.5) the parts with the database are left out, and the last line says so.
import "./words.mjs";
import assert from "node:assert/strict";
import { fakeD1, fakeKv, SCHEMA } from "./fake_cloudflare.mjs";

const SITE = "https://polyuni.github.io", DAY = 24 * 3600e3;
let at = Date.parse("2026-12-23T10:00:00Z"); // the clock of the Worker
Date.now = () => at;
let workers = 0;
const freshWorker = async () => (await import(`../sync/worker.js?${++workers}`)).default; // each has its own memory, as at Cloudflare

let worker = await freshWorker(), env = { FAVS: fakeKv() };
// from: the Origin header, null for none; ip: what Cloudflare says of the caller
async function call(method, path, body, { from = SITE, ip = "", raw, headers = {} } = {}) {
  const init = { method, headers: { ...(from === null ? {} : { Origin: from }), ...(ip ? { "CF-Connecting-IP": ip } : {}), ...headers } };
  if (body !== undefined || raw !== undefined) init.body = raw ?? JSON.stringify(body);
  const res = await worker.fetch(new Request(`https://sync.example${path}`, init), env), text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null, cors: res.headers.get("access-control-allow-origin"), methods: res.headers.get("access-control-allow-methods") };
}
const device = (n) => `device${String(n).padStart(14, "0")}`; // 20 characters
const HG = "space:HG E 30.7", ZB = "space:Zentralbibliothek", ROOM = "room:HG F 7";
const rate = (n, place, stars, more) => call("POST", "/places/rate", { device: device(n), place, stars }, more);
const report = (n, place, kind, more) => call("POST", "/places/report", { device: device(n), place, kind }, more);
const now = async () => (await call("GET", "/places")).json;

/* ---- Without the database: off, a clean answer, and everything older goes on ---- */
{
  await call("POST", "/ratings", { device: device(1), key: "curry", r: 4 });
  const r = await call("GET", "/ratings"); assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ratings: { curry: [4, 1] }, features: { places: false, feedback: false, hits: false, login: false } });
  for (const x of [await call("GET", "/places"), await rate(1, HG, 5), await report(1, HG, "closed")]) { assert.equal(x.status, 503); assert.equal(x.cors, SITE); assert.deepEqual(x.json, { error: "not available" }); }
}

/* ---- Who may call: only the site. Unknown paths and methods ---- */
for (const from of ["https://evil.example", "null", null]) for (const [m, path] of [["GET", "/places"], ["POST", "/places/rate"], ["POST", "/places/report"], ["OPTIONS", "/places/rate"]]) {
  const r = await call(m, path, m === "POST" ? {} : undefined, { from }); assert.equal(r.status, 403, `${from} ${m} ${path}`); assert.equal(r.cors, null);
}
for (const from of [SITE, "http://localhost:8765"]) { const o = await call("OPTIONS", "/places/rate", undefined, { from }); assert.equal(o.status, 204); assert.equal(o.cors, from); assert.match(o.methods, /POST/); }
for (const [m, path] of [["POST", "/places"], ["DELETE", "/places"], ["GET", "/places/rate"], ["PUT", "/places/report"]]) assert.equal((await call(m, path, m === "GET" || m === "DELETE" ? undefined : {})).status, 405, `${m} ${path}`);
for (const path of ["/places/", "/places/more", "/places/constructor", "/places/rate/x", "/placesx"]) assert.equal((await call("GET", path)).status, 404, path);

const db = await fakeD1();
if (db) { await withDatabase(); await siteSide(); }

async function withDatabase() {
  /* ---- A database without the tables, or one that fails: also only off ---- */
  for (const broken of [await fakeD1(""), Object.assign(await fakeD1(), { broken: true })]) {
    env.DB = broken; worker = await freshWorker();
    assert.deepEqual((await call("GET", "/ratings")).json, { ratings: { curry: [4, 1] }, features: { places: false, feedback: false, hits: false, login: false } });
    for (const x of [await call("GET", "/places"), await rate(1, HG, 5), await report(1, HG, "closed")]) assert.deepEqual([x.status, x.json], [503, { error: "not available" }]);
  }
  /* ---- The schema can be run again, and as one line (what the Console may make of it) ---- */
  const again = await fakeD1(SCHEMA.replace(/\s+/g, " ")); again.exec(SCHEMA); again.exec(SCHEMA);
  for (const [comment] of SCHEMA.matchAll(/\/\*[^]*?\*\//g)) assert.ok(!/--|[;'"`]/.test(comment), `could be read as SQL: ${comment}`);
  assert.ok(!SCHEMA.includes("--"), "a comment with two dashes would hide the rest of the line");
  assert.match(SCHEMA.trim(), /;$/, "nothing after the last statement");

  env.DB = db; worker = await freshWorker();
  assert.deepEqual((await call("GET", "/ratings")).json, { ratings: { curry: [4, 1] }, features: { places: true, feedback: true, hits: true, login: false }, places: { day: "2026-12-23", ratings: {}, reports: {} } });
  assert.deepEqual(await now(), { day: "2026-12-23", ratings: {}, reports: {} });

  /* ---- Stars: one vote per device and place, the newest one counts, 0 removes it ---- */
  assert.deepEqual((await rate(1, HG, 5)).json, { rating: [5, 1] });
  assert.deepEqual((await rate(2, HG, 2)).json, { rating: [3.5, 2] });
  assert.deepEqual((await rate(3, HG, 3)).json, { rating: [3.3, 3] });
  assert.deepEqual((await rate(1, HG, 1)).json, { rating: [2, 3] }, "changed, not added");
  assert.deepEqual((await rate(1, ZB, 4)).json, { rating: [4, 1] });
  assert.deepEqual((await now()).ratings, { [HG]: [2, 3], [ZB]: [4, 1] });
  assert.deepEqual((await call("GET", "/ratings")).json.places, await now(), "GET /ratings carries the same");
  const writes = db.written; assert.deepEqual((await rate(1, HG, 1)).json, { rating: [2, 3] }); assert.equal(db.written, writes, "the same stars again are not written");
  assert.deepEqual((await rate(9, HG, 0)).json, { rating: [2, 3] }); assert.equal(db.written, writes, "nothing to remove");
  assert.deepEqual((await rate(1, HG, 0)).json, { rating: [2.5, 2] });
  assert.deepEqual((await rate(1, ZB, 0)).json, { rating: null }); assert.deepEqual((await now()).ratings, { [HG]: [2.5, 2] }, "a place without votes is gone");
  assert.equal((await rate(1, ROOM, 5)).status, 400, "classrooms have no stars");

  /* ---- Reports: only numbers, only from 2 different devices on, one per device, place and day ---- */
  assert.deepEqual((await report(1, HG, "closed")).json, { day: "2026-12-23", reports: {} }, "one alone isn't shown");
  assert.deepEqual((await now()).reports, {});
  for (let i = 0; i < 3; i++) await report(1, HG, "closed");
  assert.deepEqual((await now()).reports, {}, "the same device again doesn't count");
  assert.deepEqual((await report(2, HG, "closed")).json.reports, { closed: 2 });
  assert.deepEqual((await report(3, HG, "closed")).json.reports, { closed: 3 });
  assert.deepEqual((await report(4, HG, "wifi")).json.reports, { closed: 3 }, "one Wi-Fi report isn't told");
  assert.deepEqual((await report(5, HG, "wifi")).json.reports, { closed: 3, wifi: 2 });
  assert.deepEqual((await report(3, HG, "full")).json.reports, { closed: 2, wifi: 2 }, "another kind takes the place of the first one");
  assert.deepEqual((await report(3, HG, null)).json.reports, { closed: 2, wifi: 2 }); assert.deepEqual((await report(2, HG, null)).json.reports, { wifi: 2 }, "taken back");
  await report(2, HG, "closed"); await report(1, ROOM, "locked"); await report(2, ROOM, "locked");
  assert.deepEqual((await now()).reports, { [HG]: { closed: 2, wifi: 2 }, [ROOM]: { locked: 2 } });
  assert.deepEqual((await now()).ratings, { [HG]: [2.5, 2] }, "a report changes no rating");
  for (const [place, kind] of [[HG, "locked"], [ROOM, "closed"], [ROOM, "wifi"], [HG, "<b>"], [HG, ""], [HG, undefined], [HG, 1], [HG, ["closed"]], [HG, "constructor"], [HG, "Closed"]]) assert.equal((await report(1, place, kind)).status, 400, `${place} ${kind}`);

  /* ---- What is kept: no device number, no address, nothing else than this ---- */
  const kept = ["day_counts", "place_votes", "place_totals", "place_reports", "place_report_totals"], all = () => JSON.stringify(kept.map((t) => db.rows(t)));
  await rate(1, HG, 4, { ip: "192.0.2.77", headers: { "User-Agent": "TestBrowser/1" } }); await report(1, HG, "closed", { ip: "192.0.2.77" });
  assert.ok(!/device0|192\.0\.2|TestBrowser/.test(all()), "something about the caller is kept");
  assert.deepEqual(Object.keys(db.rows("place_votes")[0]).sort(), ["place", "stars", "who"]); assert.deepEqual(Object.keys(db.rows("place_reports")[0]).sort(), ["day", "kind", "place", "who"]);
  for (const r of [...db.rows("place_votes"), ...db.rows("place_reports")]) assert.match(r.who, /^[0-9a-f]{64}$/);
  const mine = [...db.rows("place_votes"), ...db.rows("place_reports")].map((r) => r.who); assert.equal(new Set(mine).size, mine.length, "the same device looks different at every place");
  assert.ok(![...env.FAVS.all.keys()].some((k) => /place/.test(k)), "nothing of it goes to KV");

  /* ---- Midnight in Zurich, in winter (23:00 UTC) and in summer (22:00 UTC): over for everybody, and deleted ---- */
  for (const [before, after, day, next] of [
    ["2026-12-23T22:59:59Z", "2026-12-23T23:00:00Z", "2026-12-23", "2026-12-24"], // 23:59:59 and 00:00 in winter
    ["2027-03-27T22:59:59Z", "2027-03-27T23:00:00Z", "2027-03-27", "2027-03-28"], // the night in which the clocks go forward
    ["2027-03-28T21:59:59Z", "2027-03-28T22:00:00Z", "2027-03-28", "2027-03-29"], // that day has 23 hours
    ["2027-07-01T21:59:59Z", "2027-07-01T22:00:00Z", "2027-07-01", "2027-07-02"], // the same in summer
    ["2027-10-31T22:59:59Z", "2027-10-31T23:00:00Z", "2027-10-31", "2027-11-01"], // and this one 25
  ]) {
    at = Date.parse(before); worker = await freshWorker();
    await report(1, HG, "closed"); await report(2, HG, "closed");
    let x = await now(); assert.equal(x.day, day); assert.equal(x.reports[HG].closed, 2, before);
    at = Date.parse(after); x = await now(); assert.deepEqual([x.day, x.reports], [next, {}], after);
    assert.equal(db.rows("place_reports").length + db.rows("place_report_totals").length, 0, "old reports are deleted by the next visit");
    assert.deepEqual(x.ratings, { [HG]: [3, 3] }, "ratings stay");
    assert.deepEqual((await report(1, HG, "closed")).json, { day: next, reports: {} }, "a new day, a new report");
  }

  /* ---- What isn't a place, a device or a rating; long and broken bodies ---- */
  at += DAY; worker = await freshWorker(); const was = all(), wrote = db.written;
  for (const place of ["", "HG E 30.7", "space:", "space:a", "space:<b>x</b>", "space:HG\" onclick=\"x", "space:HG\nE 5", "space:HG\u202EE", `space:H${"x".repeat(70)}`, "dish:Curry", "room:hg f 7", "room:HG", "room:HG F 7<script>", "room:HGHGHG F 7", "__proto__", "space:😀😀", "space:Https://evil.example", 5, null, {}, [HG], true]) {
    for (const r of [await rate(1, place, 5), await report(1, place, "closed")]) assert.equal(r.status, 400, JSON.stringify(place));
    worker = await freshWorker(); // so that the limit per device doesn't answer first
  }
  for (const stars of [-1, 6, 2.5, "5", null, undefined, NaN, [5], true]) { assert.equal((await rate(1, HG, stars)).status, 400, String(stars)); }
  for (const d of ["", "short", "X".repeat(20), "x".repeat(41), "device<b>00000000000", 5, null, [device(1)], undefined]) assert.equal((await call("POST", "/places/rate", { device: d, place: HG, stars: 5 })).status, 400, String(d));
  for (const raw of ["", "no json", "null", "[]", "5", "\"x\"", "{", `{"device":"${device(1)}","place":"${HG}","stars":5,"x":"${"x".repeat(1000)}"}`]) assert.equal((await call("POST", "/places/rate", undefined, { raw })).status, 400, raw.slice(0, 20));
  assert.equal((await call("POST", "/places/rate", { device: device(1), place: HG, stars: 5 }, { headers: { "Content-Length": "9000000" } })).status, 400);
  assert.equal(all(), was); assert.equal(db.written, wrote, "nothing of it is written");
  // the names there are in the data, and some more that are plausible
  for (const place of ["space:HG EO 27.1", "space:UB German & Scandinavian Studies", "space:UB Educational Science (FRE)", "space:UB Study Center Irchel East/South", "space:PET--1-4C", "space:Bibliothek für Ärzte", "space:Students' Lounge"]) assert.equal((await report(1, place, "other")).status, 200, place);
  for (const place of ["room:HCI H 8.1", "room:KO2-F-175", "room:Y21-D-68a", "room:RAK-E-6"]) assert.equal((await report(1, place, "locked")).status, 200, place);
  // more fields than needed are not kept
  await call("POST", "/places/report", { device: device(1), place: HG, kind: "other", text: "a secret text" }); assert.ok(!all().includes("secret"));

  /* ---- Too many: from one device, from one address (only in memory), and for everybody per day ---- */
  worker = await freshWorker(); let last;
  for (let i = 0; i < 31; i++) last = await rate(20, HG, 1 + i % 2); assert.equal(last.status, 429); assert.deepEqual(last.json, { error: "too many for now" });
  assert.equal((await rate(21, HG, 3)).status, 200, "others go on"); at += 11 * 60e3; assert.equal((await rate(20, HG, 3)).status, 200, "10 minutes later it works again");
  worker = await freshWorker();
  for (let i = 0; i < 61; i++) last = await report(100 + i, ZB, "full", { ip: "192.0.2.1" }); assert.equal(last.status, 429);
  assert.equal((await report(300, ZB, "full", { ip: "192.0.2.2" })).status, 200);
  assert.equal((await now()).reports[ZB].full, 61);
  const today = (await now()).day;
  for (const [what, send, undo] of [["place-rate", () => rate(400, ZB, 5), () => rate(20, HG, 0)], ["place-report", () => report(400, ZB, "full"), () => report(300, ZB, null)]]) {
    db.exec(`UPDATE day_counts SET n = 5000 WHERE day = '${today}' AND what = '${what}'`); worker = await freshWorker(); const before = db.written;
    assert.equal((await send()).status, 429, what); assert.equal(db.written, before);
    assert.equal((await undo()).status, 200, `${what}: taking something back always works`); assert.ok(db.written > before);
    assert.equal((await call("GET", "/places")).status, 200);
  }
  at += DAY; worker = await freshWorker(); assert.equal((await rate(400, ZB, 5)).status, 200, "the next day it works again");
  assert.ok(db.rows("day_counts").every((r) => /^20\d\d-\d\d-\d\d$/.test(r.day) && ["place-rate", "place-report"].includes(r.what) && r.n > 0));

  /* ---- Made-up places can't push the real ones out: at most 500, those with the most votes ---- */
  db.exec("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 700) INSERT INTO place_totals SELECT 'space:Made up ' || i, 1, 1 FROM n");
  const { ratings } = await now(); assert.equal(Object.keys(ratings).length, 500); assert.ok(ratings[HG]);

  /* ---- Nothing can be written any more (a limit of D1): what is there is still shown ---- */
  worker = await freshWorker(); at += DAY; const { batch } = db;
  db.batch = async (list) => { if (list.length === 2 && db.stop) { db.stop = false; throw new Error("D1_ERROR: limit"); } return batch(list); }; db.stop = true;
  assert.equal((await call("GET", "/ratings")).json.features.places, true); assert.equal(db.stop, false); db.batch = batch;
}

/* ---- The site's side ---- */
async function siteSide() {
  const kept = new Map(), sent = []; let broken = null; // broken: what fetch does instead of asking the Worker
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
  globalThis.fetch = async (url, init = {}) => {
    sent.push(`${init.method || "GET"} ${new URL(url).pathname}`); if (broken) return broken();
    return worker.fetch(new Request(url, { method: init.method, headers: { ...init.headers, Origin: SITE }, body: init.body }), env);
  };
  const mine = (key) => JSON.parse(kept.get(key) ?? "null");
  at = Date.parse("2026-12-20T10:00:00Z"); env = { FAVS: fakeKv(), DB: await fakeD1() }; worker = await freshWorker();
  const { askService, features, learnFeatures } = await import("../site/js/service.js"), P = await import("../site/js/places/data.js"), me = device(1);

  // what is on: nothing until the service says so, an older one never does
  assert.deepEqual(features(), {});
  for (const old of [undefined, null, {}, { ratings: {} }, { features: "yes" }]) { learnFeatures(old); assert.ok(!features().places); }
  let r = await askService("/ratings"); learnFeatures(r.answer); assert.equal(features().places, true); P.learn(r.answer.places);
  assert.ok(P.known()); assert.equal(P.ratingOf(HG), null); assert.deepEqual(P.reportsOf(HG), []); assert.equal(P.myStars(HG), 0); assert.equal(P.myReport(HG), null);

  // stars: kept once they have arrived
  assert.equal(await P.sendStars(HG, 4, me), "ok"); await rate(2, HG, 5);
  assert.deepEqual(P.ratingOf(HG), { avg: 4, n: 1 }); assert.equal(P.myStars(HG), 4); assert.deepEqual(mine("placeStars"), { [HG]: 4 });
  assert.equal(await P.sendStars(HG, 3, me), "ok"); assert.deepEqual(P.ratingOf(HG), { avg: 4, n: 2 }); assert.equal(P.myStars(HG), 3);
  const offline = () => { throw new TypeError("Failed to fetch"); }, says = (status, body = "{}") => () => new Response(body, { status });
  for (const [how, want] of [[says(403), "failed"], [says(429), "many"]]) {
    broken = how; assert.equal(await P.sendStars(HG, 1, me), want); assert.equal(await P.sendReport(HG, "closed", me), want);
    assert.equal(P.myStars(HG), 3, "what didn't arrive isn't kept"); assert.equal(P.myReport(HG), null); assert.deepEqual(P.ratingOf(HG), { avg: 4, n: 2 });
  }
  broken = null; const online = Object.getOwnPropertyDescriptor(globalThis, "navigator"), n = sent.length;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { onLine: false } });
  // offline: nothing is even tried, it is kept here and waits. The last tap counts, and a report that was taken back again too
  assert.equal(await P.sendStars(HG, 1, me), "later"); assert.equal(await P.sendStars(HG, 2, me), "later"); assert.equal(await P.sendReport(HG, "closed", me), "later");
  assert.equal(sent.length, n, "offline nothing is even tried"); assert.equal(P.myStars(HG), 2); assert.equal(P.myReport(HG), "closed");
  Object.defineProperty(globalThis, "navigator", online);
  const box = await import("../site/js/offline/outbox.js"), came = [], app = { device: () => me, arrived: (what, key, answer) => { came.push(what); P.arrived(what, key, answer); } };
  assert.deepEqual(mine("outbox"), { dish: {}, stars: { [HG]: 2 }, reports: { day: box.zurichDay(), kinds: { [HG]: "closed" } } });
  // a service in trouble, or none: everything waits on. Back again: each goes out once, also if it is asked twice at the same time
  for (const how of [offline, says(500, "<html>"), says(503), says(429)]) { broken = how; await box.flush(app); assert.ok(mine("outbox").stars[HG] === 2 && !came.length); }
  broken = null; const before = sent.length; await Promise.all([box.flush(app), box.flush(app)]); await box.flush(app);
  assert.deepEqual([came, sent.length - before, mine("outbox")], [["reports", "stars"], 2, null]); assert.deepEqual(P.ratingOf(HG), { avg: 3.5, n: 2 });
  assert.equal(await P.sendReport(HG, null, me), "ok");
  // what the service refuses isn't tried for ever; a report of yesterday isn't sent
  box.later("stars", HG, 9); broken = says(400); await box.flush(app); broken = null; assert.equal(mine("outbox"), null);
  box.later("reports", HG, "closed", "2026-01-01"); const quiet = sent.length; await box.flush(app); assert.deepEqual([sent.length, mine("outbox")], [quiet, null]);
  // a service that breaks down while something is sent: kept as well
  broken = says(503); assert.equal(await P.sendStars(HG, 4, me), "later"); broken = null; assert.equal(await P.sendStars(HG, 3, me), "ok"); assert.equal(mine("outbox"), null, "the older one doesn't go out after the new one");
  assert.equal(await P.sendStars(HG, 0, me), "ok"); assert.equal(P.myStars(HG), 0); assert.deepEqual(P.ratingOf(HG), { avg: 5, n: 1 }); assert.deepEqual(mine("placeStars"), {});

  // reports: your own is known at once, the line only from 2 on
  assert.equal(await P.sendReport(HG, "closed", me), "ok"); assert.equal(P.myReport(HG), "closed"); assert.deepEqual(P.reportsOf(HG), []);
  await report(2, HG, "closed"); await report(3, HG, "wifi"); await report(4, HG, "wifi"); await report(5, HG, "wifi");
  at += 60e3; assert.equal(await P.refresh(), false, "a minute later what is known is new enough"); at += 2 * 60e3; assert.equal(await P.refresh(), true); assert.equal(await P.refresh(), false);
  assert.deepEqual(P.reportsOf(HG), [["wifi", 3], ["closed", 2]], "the most first");
  assert.equal(await P.sendReport(HG, null, me), "ok"); assert.equal(P.myReport(HG), null); assert.deepEqual(P.reportsOf(HG), [["wifi", 3]]);
  assert.equal(await P.sendReport(ROOM, "locked", me), "ok"); await report(2, ROOM, "locked"); at += 3 * 60e3; await P.refresh(); assert.deepEqual(P.reportsOf(ROOM), [["locked", 2]]);

  // over at midnight in Zurich, also while the page stays open and without asking again; your own too. Winter, summer, and the nights in between
  for (const [before, after] of [["2026-12-23T22:59:59Z", "2026-12-23T23:00:00Z"], ["2027-03-27T22:59:59Z", "2027-03-27T23:00:00Z"], ["2027-03-28T21:59:59Z", "2027-03-28T22:00:00Z"], ["2027-07-01T21:59:59Z", "2027-07-01T22:00:00Z"], ["2027-10-31T22:59:59Z", "2027-10-31T23:00:00Z"]]) {
    at = Date.parse(before); worker = await freshWorker(); P.learn((await call("GET", "/places")).json);
    await report(7, HG, "full"); assert.equal(await P.sendReport(HG, "full", me), "ok");
    assert.deepEqual([P.reportsOf(HG), P.myReport(HG)], [[["full", 2]], "full"], before);
    at = Date.parse(after); const asked = sent.length; assert.deepEqual([P.reportsOf(HG), P.myReport(HG)], [[], null], after); assert.equal(sent.length, asked);
    assert.deepEqual(P.ratingOf(HG), { avg: 5, n: 1 }, "the stars stay");
    assert.equal(await P.sendReport(ROOM, "locked", me), "ok"); assert.deepEqual([P.reportsOf(HG), P.myReport(ROOM)], [[], "locked"], "the new day starts empty");
  }

  // whatever a service answers, only numbers and known kinds get through
  const day = P.zurichDay(), odd = (reports, ratings = {}) => { P.learn({ day, ratings, reports }); };
  odd({ [HG]: { closed: 1, full: "3", wifi: 2.5, power: null, noise: -4, "<img onerror=x>": 9, locked: 5, other: 2 } }); assert.deepEqual(P.reportsOf(HG), [["other", 2]]);
  for (const x of [null, "closed", 5, ["closed"], []]) { odd({ [HG]: x }); assert.deepEqual(P.reportsOf(HG), []); }
  for (const x of [null, 4, [], ["<b>", 3], [9, 3], [4], [4, 0], [NaN, 2], { avg: 4 }]) { odd({}, { [HG]: x }); assert.equal(P.ratingOf(HG), null); }
  for (const x of [{}, { day }, { ratings: [], reports: [] }]) { P.learn(x); assert.deepEqual(P.reportsOf(HG), []); assert.equal(P.ratingOf(HG), null); }
  for (const x of [null, undefined, "x", []]) { P.learn(x); assert.ok(!P.known()); assert.equal(await P.refresh(), false); }
  // and what somebody changed in the browser's storage
  for (const x of ["{", "5", "[]", '{"space:HG E 30.7":"<b>"}', '{"space:HG E 30.7":9}']) { kept.set("placeStars", x); assert.equal(P.myStars(HG), 0); }
  for (const x of ["{", "null", `{"day":"${day}"}`, `{"day":"${day}","kinds":{"${HG}":"<b>"}}`, `{"day":"${day}","kinds":{"${HG}":"locked"}}`]) { kept.set("placeReports", x); assert.equal(P.myReport(HG), null); }
}

console.log(db ? "places ok" : "places ok, but without the database: this Node has no node:sqlite");
