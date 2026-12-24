// node scripts/test_buddy.mjs
// The Worker's study buddy routes (sync/worker.js) with a pretend KV that also lets entries expire. Nothing goes over the network.
import "./words.mjs";
import assert from "node:assert/strict";
import worker from "../sync/worker.js";

const SITE = "https://polyuni.github.io", HOUR = 3600e3, DAY = 24 * HOUR;
let skipped = 0; // the clock can be put forward
const realNow = Date.now;
Date.now = () => realNow() + skipped;
const later = (ms) => { skipped += ms; };

/* ---- The pretend KV: counts what is written, can fail a delete ---- */
const kv = {
  all: new Map(), writes: 0, deletes: 0, broken: false,
  async get(key) { const e = this.all.get(key); return e && e.until > Date.now() ? e.value : null; },
  async put(key, value, { expirationTtl = Infinity } = {}) {
    assert.equal(typeof value, "string"); assert.ok(expirationTtl >= 60, "KV takes nothing under a minute");
    this.writes++; this.all.set(key, { value, until: Date.now() + expirationTtl * 1000 });
  },
  async delete(key) { if (this.broken) throw new Error("KV is down"); this.deletes++; this.all.delete(key); },
  alive() { return [...this.all].filter(([, e]) => e.until > Date.now()); },
  ofBuddy() { return this.alive().filter(([k]) => k.startsWith("buddy:")); },
  cost() { const c = [this.writes, this.deletes]; this.writes = this.deletes = 0; return c.join("+"); }, // writes+deletes since the last time
};
// from: the Origin header, null for a phone's automation (it sends none)
async function call(method, path, body, from = SITE, more = {}) {
  const headers = { ...(from === null ? {} : { Origin: from }), ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...more };
  const res = await worker.fetch(new Request(`https://sync.example${path}`, { method, headers, body: typeof body === "string" || body === undefined ? body : JSON.stringify(body) }), { FAVS: kv });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null, cors: res.headers.get("access-control-allow-origin"), methods: res.headers.get("access-control-allow-methods") };
}
const create = async (name = "Kim") => (await call("POST", "/buddy/new", { name })).json;
const see = async (view) => (await call("GET", `/buddy/${view}`)).json;
const phone = (write, body, address = "") => call("POST", `/buddy/${write}/place${address}`, body, null);

/* ---- A new link: two tokens of 128 random bits, and neither of them is kept ---- */
{
  const r = await call("POST", "/buddy/new", { name: "Kim" });
  assert.equal(r.status, 200); assert.equal(r.cors, SITE); assert.deepEqual(Object.keys(r.json).sort(), ["view", "write"]);
  assert.match(r.json.write, /^[0-9a-f]{32}$/); assert.match(r.json.view, /^[0-9a-f]{32}$/);
  const tokens = [r.json, ...await Promise.all(Array.from({ length: 50 }, () => create()))].flatMap((x) => [x.write, x.view]);
  assert.equal(new Set(tokens).size, 102, "every token is a new one");
  assert.deepEqual(await see(r.json.view), { name: "Kim", zone: null, since: null });
  await phone(r.json.write, { zone: "hg" });
  const kept = [...kv.all].map(([k, e]) => `${k} ${e.value}`).join("\n");
  for (const t of tokens) assert.ok(!kept.includes(t), "a token is kept as it is");
  // exactly this is kept, and nothing else
  for (const [k, { value }] of kv.all) {
    assert.match(k, /^buddy:(link|view|place):[0-9a-f]{64}$/);
    if (k.startsWith("buddy:view:")) assert.match(value, /^[0-9a-f]{64}$/);
    else assert.deepEqual(Object.keys(JSON.parse(value)).sort(), k.startsWith("buddy:link:") ? ["name", "pause", "view"] : ["since", "zone"]);
  }
  kv.all.clear();
}

/* ---- The name ---- */
for (const [name, shown] of [["  Kim  ", "Kim"], ["Kim\u0000\u0007\n\tLee", "Kim Lee"], ["a\u202Eb\u200Bc", "abc"], ["x".repeat(25), "x".repeat(20)], ["😀".repeat(25), "😀".repeat(20)], ["<b>&\"'", "<b>&\"'"]])
  assert.equal((await see((await create(name)).view)).name, shown);
kv.cost(); kv.all.clear();
for (const body of [{}, { name: "" }, { name: "   " }, { name: "\u200B\u0000" }, { name: 5 }, { name: null }, { name: ["Kim"] }, "no json", "null", "[1]", { name: "Kim", more: "x".repeat(1000) }])
  assert.equal((await call("POST", "/buddy/new", body)).status, 400, JSON.stringify(body).slice(0, 40));
assert.equal((await call("POST", "/buddy/new", { name: "Kim" }, SITE, { "Content-Length": "5000" })).status, 400);
assert.equal(kv.all.size, 0); assert.equal(kv.cost(), "0+0");

/* ---- Where: from a phone, which sends no Origin. Written only when something changes ---- */
{
  const { write, view } = await create(); kv.cost();
  const at = Date.now(), r = await phone(write, { zone: "hg" });
  assert.equal(r.status, 200); assert.equal(r.cors, null); assert.equal(r.json.zone, "hg"); assert.equal(r.json.pause, false); assert.equal(kv.cost(), "1+0");
  const seen = await see(view); assert.equal(seen.zone, "hg"); assert.ok(seen.since >= at && seen.since <= Date.now());
  later(HOUR); assert.equal((await phone(write, { zone: "hg" })).json.since, seen.since); assert.equal(kv.cost(), "0+0", "the same place again is not written");
  assert.deepEqual(await see(view), seen);
  await phone(write, { zone: "cab" }); assert.equal(kv.cost(), "1+0"); assert.equal((await see(view)).zone, "cab"); assert.ok((await see(view)).since > seen.since);
  // leaving a library whose circle overlaps the one entered since
  assert.equal((await phone(write, { left: "hg" })).json.zone, "cab"); assert.equal(kv.cost(), "0+0");
  assert.equal((await phone(write, { left: "cab" })).json.zone, null); assert.equal(kv.cost(), "0+1");
  assert.deepEqual(await see(view), { name: "Kim", zone: null, since: null });
  for (const body of [{ zone: null }, { zone: "" }, { left: "cab" }]) assert.equal((await phone(write, body)).json.zone, null);
  assert.equal(kv.cost(), "0+0", "already away");
  // the same in the address, for an app that sends no JSON (what is in its body doesn't matter then)
  for (const [address, zone] of [["?zone=hg", "hg"], ["?left=cab", "hg"], ["?left=hg", null], ["?zone=HG", "hg"], ["?zone=", null]])
    assert.equal((await phone(write, address.length % 2 ? "zone=1&x" : undefined, address)).json.zone, zone, address);
  kv.cost();
  for (const body of [undefined, {}, { zone: "H G" }, { zone: "x".repeat(21) }, { zone: "../a" }, { zone: { lat: 47 } }, { left: "ä" }, { lat: 47.37, lon: 8.54 }, "hg", { zone: "hg", x: "x".repeat(1000) }])
    assert.equal((await phone(write, body)).status, 400, JSON.stringify(body)?.slice(0, 40));
  assert.equal(kv.cost(), "0+0");
}

/* ---- Who may call: the site, and for "place" also a caller without an Origin. Another site never ---- */
{
  const { write, view } = await create(); await phone(write, { zone: "hg" }); kv.cost();
  const before = JSON.stringify([...kv.all]);
  const ALL = [["POST", "/buddy/new", { name: "Eve" }], ["GET", `/buddy/${view}`], ["POST", `/buddy/${write}/place`, { zone: "cab" }], ["POST", `/buddy/${write}/place?zone=cab`],
    ["POST", `/buddy/${write}/pause`, { pause: true }], ["POST", `/buddy/${write}/rotate`], ["DELETE", `/buddy/${write}`]];
  for (const from of ["https://evil.example", "null", "https://polyuni.github.io.evil.example", "http://polyuni.github.io", "https://localhost:1"]) for (const [m, path, body] of [...ALL, ...ALL.map(([, p]) => ["OPTIONS", p])]) {
    const r = await call(m, path, body, from); assert.equal(r.status, 403, `${from} ${m} ${path}`); assert.equal(r.cors, null);
  }
  for (const [m, path, body] of ALL.filter(([, p]) => !p.includes("/place"))) assert.equal((await call(m, path, body, null)).status, 403, `no Origin: ${m} ${path}`);
  assert.equal(JSON.stringify([...kv.all]), before); assert.equal(kv.cost(), "0+0");
  for (const from of [SITE, "http://localhost:8765"]) {
    const r = await call("POST", `/buddy/${write}/place`, { zone: "hg" }, from); assert.equal(r.status, 200); assert.equal(r.cors, from);
    const o = await call("OPTIONS", `/buddy/${write}`, undefined, from); assert.equal(o.status, 204); assert.equal(o.methods, "GET, POST, DELETE");
  }
  // nothing changes by opening an address (a preview of a link, a picture)
  for (const from of [SITE, null]) assert.equal((await call("GET", `/buddy/${write}/place?zone=cab`, undefined, from)).status, 405);
  assert.equal((await see(view)).zone, "hg");
}

/* ---- Pause: friends see the same as when away, and nothing is kept meanwhile ---- */
{
  const { write, view } = await create(), pause = (x) => call("POST", `/buddy/${write}/pause`, { pause: x });
  await phone(write, { zone: "hg" }); kv.cost();
  assert.deepEqual((await pause(true)).json, { pause: true }); assert.equal(kv.cost(), "2+1");
  assert.deepEqual(await see(view), { name: "Kim", zone: null, since: null });
  assert.deepEqual((await phone(write, { zone: "cab" })).json, { zone: null, since: null, pause: true });
  await pause(true); assert.equal(kv.cost(), "0+0", "already paused, and no place is kept");
  assert.ok(!kv.ofBuddy().some(([k]) => k.startsWith("buddy:place:") && JSON.parse(kv.all.get(k).value).zone === "cab"));
  await pause(false); assert.equal(kv.cost(), "2+0"); assert.equal((await see(view)).zone, null);
  await phone(write, { zone: "cab" }); assert.equal((await see(view)).zone, "cab");
  for (const x of [undefined, "yes", 1, null]) assert.equal((await pause(x)).status, 400);
  // even if the place couldn't be deleted
  kv.broken = true; await assert.rejects(pause(true)); kv.broken = false; assert.equal((await see(view)).zone, null);
}

/* ---- A new link: the old one stops at once, the phone goes on with its token ---- */
{
  kv.all.clear(); const { write, view } = await create(); await phone(write, { zone: "hg" }); const was = await see(view), n = kv.ofBuddy().length;
  const r = await call("POST", `/buddy/${write}/rotate`); assert.equal(r.status, 200); assert.deepEqual(Object.keys(r.json), ["view"]); assert.notEqual(r.json.view, view);
  assert.equal(await call("GET", `/buddy/${view}`).then((x) => x.status), 404); assert.deepEqual(await see(r.json.view), was);
  assert.equal(kv.ofBuddy().length, n, "nothing of the old link is left");
  await phone(write, { zone: "cab" }); assert.equal((await see(r.json.view)).zone, "cab");
  // even if the old one can't be deleted
  kv.broken = true; await assert.rejects(call("POST", `/buddy/${write}/rotate`)); kv.broken = false;
  assert.equal((await call("GET", `/buddy/${r.json.view}`)).status, 404);
}

/* ---- Erase: everything goes, also when only the first step works ---- */
{
  kv.all.clear(); const other = await create("Alex"), n = kv.ofBuddy().length, { write, view } = await create(); await phone(write, { zone: "hg" });
  assert.equal((await call("DELETE", `/buddy/${write}`)).status, 200); assert.equal(kv.ofBuddy().length, n);
  assert.equal((await call("GET", `/buddy/${view}`)).status, 404); assert.equal((await see(other.view)).name, "Alex");

  /* ---- Unknown, erased, not a token, or the wrong one of the two: always the same plain answer ---- */
  const answers = new Set();
  for (const t of [write, view, "0".repeat(32), "x", "%00", "A".repeat(32), `${other.write}0`, "favs"]) for (const [m, path, body] of [["GET", ""], ["DELETE", ""], ["POST", "/place", { zone: "hg" }], ["POST", "/pause", { pause: true }], ["POST", "/rotate"]]) {
    const r = await call(m, `/buddy/${t}${path}`, body); answers.add(`${r.status} ${r.text}`);
  }
  for (const [m, path, body] of [["GET", other.write], ["DELETE", other.view], ["POST", `${other.view}/place`, { zone: "hg" }], ["POST", `${other.view}/pause`, { pause: true }], ["POST", `${other.view}/rotate`], ["GET", ""], ["POST", `${other.write}/nothing`], ["POST", `${other.write}/constructor`], ["GET", `${other.view}/place/more`]]) {
    const r = await call(m, `/buddy/${path}`, body); answers.add(`${r.status} ${r.text}`);
  }
  assert.deepEqual([...answers], ['404 {"error":"not found"}']);
  assert.equal((await phone("x", { zone: "hg" })).text, '{"error":"not found"}');
  assert.equal((await see(other.view)).name, "Alex", "a friend's link can only read");
  for (const [m, path] of [["PUT", other.view], ["GET", "new"], ["DELETE", "new"], ["GET", `${other.write}/pause`], ["PUT", `${other.write}/place`]]) assert.equal((await call(m, `/buddy/${path}`)).status, 405, `${m} ${path}`);
}

/* ---- What expires: the place after 10 hours, the link after 400 days without a change ---- */
{
  kv.all.clear(); const { write, view } = await create(); await phone(write, { zone: "hg" });
  assert.equal([...kv.all].find(([k]) => k.startsWith("buddy:place:"))[1].until - Date.now() > 9.9 * HOUR, true);
  later(10 * HOUR - 60e3); assert.equal((await see(view)).zone, "hg"); assert.equal((await phone(write, { zone: "hg" })).json.zone, "hg");
  later(61e3); assert.deepEqual(await see(view), { name: "Kim", zone: null, since: null }); assert.equal(kv.ofBuddy().length, 2);
  await phone(write, { zone: "hg" }); assert.equal((await see(view)).zone, "hg", "the same library the next day");
  // KV hands out an entry for a little longer than it should: it doesn't count any more
  for (const [k, e] of kv.all) if (k.startsWith("buddy:place:")) e.until += HOUR;
  later(10 * HOUR + 1); assert.equal((await see(view)).zone, null);
  later(300 * DAY); await call("POST", `/buddy/${write}/pause`, { pause: true }); // a change: counted from here again, for both entries
  later(399 * DAY); assert.equal((await see(view)).name, "Kim");
  later(2 * DAY); assert.equal((await call("GET", `/buddy/${view}`)).status, 404); assert.equal((await phone(write, { zone: "hg" })).status, 404); assert.equal(kv.ofBuddy().length, 0);
}

/* ---- Comparing hashes takes the same steps wherever they differ ---- */
{
  let looks = 0; const spy = (s) => ({ length: s.length, charCodeAt(i) { looks++; return s.charCodeAt(i); } });
  const h = "a1".repeat(32), steps = (other) => { looks = 0; const same = worker.sameHash(spy(h), spy(other)); return `${same} ${looks}`; };
  assert.equal(steps(h), "true 128");
  for (const other of [`b${h.slice(1)}`, `${h.slice(0, 32)}x${h.slice(33)}`, `${h.slice(0, -1)}2`, "0".repeat(64)]) assert.equal(steps(other), "false 128");
  assert.equal(worker.sameHash(h, h.slice(1)), false); assert.equal(worker.sameHash("", h), false); assert.equal(worker.sameHash(h, ""), false);
}

/* ---- Favourites and ratings work as before ---- */
{
  kv.all.clear(); const code = "/favs/blue-tiger-4821", likes = { d: { curry: { name: "Curry", r: 4, fav: true } }, at: {} };
  assert.deepEqual((await call("GET", code)).json, { favs: [], updated: 0, likes: { d: {}, at: {} } });
  assert.deepEqual((await call("PUT", code, { favs: ["space:a", "space:a", "room:b"], updated: 5, likes })).json, { favs: ["space:a", "room:b"], updated: 5, likes });
  assert.deepEqual((await call("PUT", code, { favs: ["space:c"], updated: 6 })).json, { favs: ["space:c"], updated: 6, likes });
  assert.deepEqual((await call("GET", `${code}/history`)).json, { versions: [{ favs: ["space:a", "room:b"], updated: 5 }] });
  assert.equal((await call("PUT", code, { favs: ["hg"], updated: 6 })).status, 400); assert.equal((await call("DELETE", code)).status, 405);
  const vote = (device, r) => call("POST", "/ratings", { device: device.repeat(16), key: "curry", r });
  assert.deepEqual((await vote("a", 5)).json, { rating: [5, 1] }); assert.deepEqual((await vote("b", 2)).json, { rating: [3.5, 2] }); assert.deepEqual((await vote("a", 0)).json, { rating: [2, 1] });
  assert.deepEqual((await call("GET", "/ratings")).json.ratings, { curry: [2, 1] });
  assert.deepEqual([...kv.all.keys()].sort(), ["favs:blue-tiger-4821", "hist:blue-tiger-4821", "ratings:all"]);
  for (const path of [code, `${code}/history`, "/ratings"]) {
    for (const from of [null, "https://evil.example"]) for (const m of ["GET", "PUT", "POST"]) { const r = await call(m, path, m === "GET" ? undefined : {}, from); assert.equal(r.status, 403); assert.equal(r.cors, null); }
    const o = await call("OPTIONS", path); assert.equal(o.status, 204); assert.equal(o.methods, "GET, PUT, POST"); assert.equal(o.cors, SITE);
  }
  for (const path of ["/", "/buddy", "/favs/new", "/nothing"]) assert.deepEqual((await call("GET", path)).json, { error: "unknown path or invalid code" });
}

/* ---- The site's side (site/js/buddy/service.js) with this same Worker, and the switch (site/buddy.js) ---- */
{
  const kept = new Map(), asked = []; let down = false;
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } };
  globalThis.fetch = async (url, { method = "GET", headers = {}, body } = {}) => {
    asked.push(url); if (down) throw new TypeError("Failed to fetch");
    return worker.fetch(new Request(url, { method, headers: { ...headers, Origin: SITE }, body }), { FAVS: kv });
  };
  const at = (hash) => { globalThis.location = new URL(`${SITE}/finder/?x=1${hash}`); };
  globalThis.history = { state: null, replaceState: (_, __, hash) => at(hash) };
  let changed; globalThis.addEventListener = (what, f) => { if (what === "hashchange") changed = f; };

  // switched off: the token goes out of the address, nothing is kept or asked
  const T = "a1".repeat(16);
  at(`#buddy=${T}`); const { startBuddy, buddyOn } = await import("../site/buddy.js"); assert.equal(location.hash, "#home");
  if (!buddyOn()) assert.equal(await startBuddy({}), null);
  at(`#buddy=${T}&x`); changed(); assert.equal(location.hash, "#home"); at("#study"); changed(); assert.equal(location.hash, "#study");
  assert.equal(kept.size, 0); assert.equal(asked.length, 0);

  const s = await import("../site/js/buddy/service.js"), gone = (p) => p.then(() => "fine", (e) => e.gone);
  await s.create("Kim"); const { write, view } = s.me();
  assert.equal(s.linkOf(view), `${SITE}/finder/#buddy=${view}`); assert.ok(!s.linkOf(view).includes(write)); assert.ok(s.phoneAddress("?left=hg").endsWith(`/buddy/${write}/place?left=hg`));
  assert.equal((await s.place("hg")).zone, "hg"); assert.equal((await s.look(view)).zone, "hg");
  await s.pause(true); assert.equal(s.me().pause, true); assert.equal((await s.look(view)).zone, null); await s.pause(false);
  await s.rotate(); assert.equal(s.me().write, write); assert.equal(await gone(s.look(view)), true); assert.equal((await s.look(s.me().view)).name, "Kim");
  // friends: named once their name is known, dropped alone
  s.addFriend(view); s.addFriend(T); s.nameFriend(T, "Alex"); assert.deepEqual(s.friends().map((f) => f.name), ["", "Alex"]); s.dropFriend(view); assert.deepEqual(s.friends().map((f) => f.view), [T]);
  // nothing is forgotten as long as the service may still have it
  down = true; await assert.rejects(s.erase()); assert.ok(s.me()); down = false;
  await s.erase(); assert.equal(s.me(), null); assert.equal(kv.ofBuddy().length, 0);
  // "not found" for a brand-new link can mean "not yet": only later is it believed
  await s.create("Kim"); kv.all.clear(); assert.equal(await gone(s.place("hg")), false); await assert.rejects(s.erase()); assert.ok(s.me());
  later(6 * 60e3); assert.equal(await gone(s.place("hg")), true); await s.erase(); assert.equal(s.me(), null);
  // a service from before these routes: its answer isn't taken for an erased link
  globalThis.fetch = async () => new Response('{"error":"unknown path or invalid code"}', { status: 404 }); assert.equal(await gone(s.look(T)), false);
  assert.ok(asked.every((u) => new URL(u).pathname.startsWith("/buddy/")));
}
console.log("buddy ok");
