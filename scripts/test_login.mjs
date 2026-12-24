// node scripts/test_login.mjs
// The login by email: the routes of the Worker (sync/worker.js) on the real tables (sync/schema.sql), with a pretend sending service.
// Nothing goes over the network, and no mail is sent. Without the SQLite of Node (before 22.5) only the parts without the database run.
import assert from "node:assert/strict";
import { fakeD1, fakeKv } from "./fake_cloudflare.mjs";

const SITE = "https://polyuni.github.io", MINUTE = 60e3, DAY = 24 * 3600e3, BEGIN = Date.parse("2026-12-23T10:00:00Z");
let at = BEGIN; // the clock of the Worker
Date.now = () => at;
let workers = 0;
const freshWorker = async () => (await import(`../sync/worker.js?login${++workers}`)).default; // each has its own memory, as at Cloudflare
const SECRET = "0123456789abcdef".repeat(4);

let worker = await freshWorker(), env = null;
const said = []; // whatever the Worker writes into a log
for (const how of ["log", "info", "warn", "error", "debug"]) { const real = console[how]; console[how] = (...x) => { if (!/trace-warnings|ExperimentalWarning/.test(x)) said.push(x.join(" ")); if (how === "log") real(...x); }; }

async function call(method, path, body, { from = SITE, ip = "", token = "", raw } = {}) {
  const headers = { ...(from && { Origin: from }), ...(ip && { "CF-Connecting-IP": ip }), ...(token && { Authorization: `Bearer ${token}` }) };
  const res = await worker.fetch(new Request(`https://sync.example${path}`, { method, headers, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }), env);
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null, head: Object.fromEntries(res.headers) };
}
const start = (email, more) => call("POST", "/login/start", { email }, more);
const check = (email, code, ask, sync, more) => call("POST", "/login/check", { email, code, ask, ...(sync && { sync }) }, more);
const me = (token) => call("GET", "/login/me", undefined, { token });
const out = (token, body = {}) => call("POST", "/login/out", body, { token });
const says = (r) => [r.status, r.json.why];
const codeIn = (mail) => mail.text.match(/\b\d{6}\b/)[0], lastCode = () => codeIn(env.TEST_MAILS.at(-1));
const other = (code, n = 1) => String((Number(code) + n) % 1e6).padStart(6, "0"); // a wrong one
const fresh = async () => { env = { FAVS: fakeKv(), DB: await fakeD1(), LOGIN_SECRET: SECRET, LOGIN_SENDER: "test", TEST_MAILS: [] }; worker = await freshWorker(); };
// Everything at once: from the address to the session
async function enter(email, sync) {
  at += 2 * MINUTE;
  const asked = await start(email); assert.equal(asked.status, 200, asked.text);
  const r = await check(email, lastCode(), asked.json.ask, sync); assert.equal(r.status, 200, r.text);
  return r.json;
}
const put = (sync, favs, updated = at) => call("PUT", `/favs/${sync}`, { favs, updated });
const rows = (table) => env.DB.rows(table);
const everything = () => JSON.stringify([...["login_codes", "login_accounts", "login_sessions", "day_counts"].map(rows), [...env.FAVS.all]]);

const parts = [offWithoutAll, whoMayCall, wholeWay, sameForEverybody, whatIsKept, expiry, tries, manyAtOnce, oldCodes, limits, aliases, sending,
  otherDevices, loggingOut, everywhere, deleting, sharedCode, cleaning, limitsOfTheDatabase, syncAsBefore];
const hasDb = !!await fakeD1();
if (hasDb) for (const part of parts) { at = BEGIN; await fresh(); await part(); }
assert.deepEqual(said, [], "the Worker writes nothing into a log");

/* ---- Off: without the secret, a sender, the database or its tables ---- */
async function offWithoutAll() {
  const all = env, ways = {
    "no secret": { LOGIN_SECRET: undefined }, "an empty secret": { LOGIN_SECRET: " ".repeat(40) }, "a short secret": { LOGIN_SECRET: "x".repeat(31) },
    "no sender": { LOGIN_SENDER: undefined }, "sender none": { LOGIN_SENDER: "none" }, "a sender nobody knows": { LOGIN_SENDER: "constructor" },
    "the tests' sender at Cloudflare": { TEST_MAILS: undefined }, "no database": { DB: undefined },
  };
  for (const [how, change] of Object.entries(ways)) {
    env = { ...all, ...change }; worker = await freshWorker();
    assert.equal((await call("GET", "/ratings")).json.features.login, false, how);
    for (const r of [await start("kim@example.ch"), await check("kim@example.ch", "123456", "a".repeat(32)), await me("a".repeat(64)), await out("a".repeat(64)), await call("DELETE", "/login/account", { synced: true })])
      assert.deepEqual([r.status, r.json], [503, { error: "not available" }], how);
  }
  assert.equal(all.TEST_MAILS.length, 0); assert.equal(all.DB.written, 0);
  for (const db of [await fakeD1(""), Object.assign(await fakeD1(), { broken: true })]) {
    env = { ...all, DB: db }; worker = await freshWorker();
    assert.equal((await call("GET", "/ratings")).json.features.login, false);
    assert.equal((await start("kim@example.ch")).status, 503);
  }
  env = all; worker = await freshWorker();
  assert.equal((await call("GET", "/ratings")).json.features.login, true, "on with all of them");
}

async function whoMayCall() {
  const routes = [["POST", "/login/start"], ["POST", "/login/check"], ["POST", "/login/out"], ["GET", "/login/me"], ["DELETE", "/login/account"]];
  for (const from of ["https://evil.example", "null", null]) for (const [m, path] of routes) assert.equal((await call(m, path, m === "GET" ? undefined : {}, { from })).status, 403, `${from} ${path}`);
  for (const from of [SITE, "http://localhost:8765"]) {
    const o = await call("OPTIONS", "/login/account", undefined, { from }); assert.equal(o.status, 204);
    assert.match(o.head["access-control-allow-methods"], /DELETE/); assert.match(o.head["access-control-allow-headers"], /Authorization/);
  }
  assert.doesNotMatch((await call("OPTIONS", "/favs/blue-tiger-4821")).head["access-control-allow-headers"], /Authorization/, "the other routes stay as they were");
  for (const [m, path] of [["GET", "/login/start"], ["PUT", "/login/check"], ["GET", "/login/out"], ["POST", "/login/me"], ["GET", "/login/account"], ["POST", "/login/account"]])
    assert.equal((await call(m, path, m === "GET" ? undefined : {})).status, 405, `${m} ${path}`);
  for (const path of ["/login/", "/login/x", "/login/start/", "/login/constructor", "/login"]) assert.equal((await call("GET", path)).status, 404, path);
  for (const raw of ["", "no json", "[]", "null", "5", "{", `{"email":"kim@example.ch","x":"${"x".repeat(1000)}"}`]) assert.equal((await call("POST", "/login/start", undefined, { raw })).status, 400, raw.slice(0, 20));
  for (const email of [undefined, null, 5, "", "kim", "kim@", "@example.ch", "kim@example", "a@b.ch, c@d.ch", "kim@example.ch\nBcc: all@example.ch", "Kim <kim@example.ch>", ["kim@example.ch"], { a: 1 }, `${"x".repeat(250)}@example.ch`])
    assert.deepEqual(says(await start(email)), [400, "email"], JSON.stringify(email));
  for (const [code, ask] of [["12345", "a".repeat(32)], ["1234567", "a".repeat(32)], [123456, "a".repeat(32)], ["12345a", "a".repeat(32)], ["123456", ""], ["123456", undefined], ["123456", "x"], [undefined, "a".repeat(32)], ["１２３４５６", "a".repeat(32)]])
    assert.deepEqual(says(await check("kim@example.ch", code, ask)), [400, "code"], `${code} ${ask}`);
  assert.equal(env.TEST_MAILS.length, 0); assert.equal(rows("login_codes").length, 0);
}

/* ---- The whole way ---- */
async function wholeWay() {
  const asked = await start("  Kim@Example.CH ");
  assert.equal(asked.status, 200); assert.deepEqual(Object.keys(asked.json).sort(), ["again", "ask", "sent", "works"]); assert.match(asked.json.ask, /^[0-9a-f]{32}$/);
  const [mail, ...more] = env.TEST_MAILS; assert.equal(more.length, 0);
  assert.equal(mail.to, "kim@example.ch"); assert.doesNotMatch(mail.subject, /\d/, "the code isn't in the subject"); assert.match(mail.text, /https:\/\/polyuni\.github\.io\/finder\//); assert.doesNotMatch(mail.text, /[{}]/);
  assert.ok(!asked.text.includes(codeIn(mail)), "the code is only in the mail");
  const r = await check("KIM@example.ch", codeIn(mail), asked.json.ask); // however it is typed
  assert.equal(r.status, 200); assert.match(r.json.token, /^[0-9a-f]{64}$/); assert.equal(r.json.isNew, true);
  assert.match(r.json.sync, /^[a-z]{3,10}-[a-z]{3,10}-\d{4}$/, "a sync code as the site and an older Worker know them");
  assert.deepEqual((await me(r.json.token)).json, { sync: r.json.sync });
  for (const token of ["", "x", r.json.token.slice(1), r.json.token.toUpperCase(), "0".repeat(64)]) assert.deepEqual(says(await me(token)), [401, "session"], token);
  // again, on another device: the same account
  const again = await enter("kim@example.ch"); assert.equal(again.sync, r.json.sync); assert.equal(again.isNew, false); assert.notEqual(again.token, r.json.token);
  // codes and sync codes: well spread, all in their form
  const { codes, syncs } = { codes: new Set(), syncs: new Set() };
  for (let i = 0; i < 80; i++) { const x = await enter(`person${i}@example.ch`); codes.add(lastCode()); syncs.add(x.sync); assert.match(x.sync, /^[a-z]{3,10}-[a-z]{3,10}-\d{4}$/); }
  assert.ok(codes.size > 77 && syncs.size === 80);
  // no code is more likely than another: a random number above the last full million is thrown away
  const real = crypto.getRandomValues, next = [2 ** 32 - 1, 4294e6, 4294e6 - 1, 7]; at += 2 * MINUTE;
  crypto.getRandomValues = (list) => { if (list instanceof Uint32Array && list.length === 1) { list[0] = next.shift(); return list; } return real.call(crypto, list); };
  await start("kim@example.ch"); assert.equal(lastCode(), "999999"); at += 2 * MINUTE; await start("kim@example.ch"); assert.equal(lastCode(), "000007"); crypto.getRandomValues = real;
}

// Whether an address has an account: the same answers, the same work, until its code was right
async function sameForEverybody() {
  await enter("kim@example.ch"); at += 2 * MINUTE;
  const shape = (r) => [r.status, Object.keys(r.json).join(), r.json.again, r.json.works, r.json.why, r.json.left];
  const { prepare } = env.DB; let sql = [];
  env.DB.prepare = (x) => { sql.push(x); return prepare(x); };
  const seen = async (email) => {
    sql = []; worker = await freshWorker(); const L = [], step = async (r) => L.push(shape(await r));
    const asked = await start(email); L.push(shape(asked)); await step(start(email));
    await step(check(email, other(lastCode()), asked.json.ask)); await step(check(email, "123456", "a".repeat(32)));
    for (let i = 2; i < 7; i++) await step(check(email, other(lastCode(), i), asked.json.ask));
    return { L, sql };
  };
  const known = await seen("kim@example.ch"), stranger = await seen("nobody@example.ch");
  assert.deepEqual(known, stranger); assert.ok(!known.sql.some((x) => /login_accounts/.test(x)), "accounts are not even looked at");
  env.DB.prepare = prepare;
}

// Nothing in the tables shows an address, a code or a token, and nothing that could be tried out without the secret
async function whatIsKept() {
  const favourites = "space:Zentralbibliothek"; await put("blue-tiger-4821", [favourites]);
  const asked = await start("kim.muster@example.ch", { ip: "192.0.2.77" }), code = lastCode(), during = everything();
  const { token, sync } = (await check("kim.muster@example.ch", code, asked.json.ask, "blue-tiger-4821", { ip: "192.0.2.77" })).json, after = everything();
  assert.equal(sync, "blue-tiger-4821");
  const sha = async (x) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x))).toString("hex");
  const guesses = [code, `${code}|kim.muster@example.ch`, "kim.muster@example.ch", "account|kim.muster@example.ch", "mailbox|kim.muster@example.ch"];
  for (const all of [during, after]) {
    for (const x of ["kim", "muster", "example.ch", code, asked.json.ask, token, "192.0.2", SECRET]) assert.ok(!all.includes(x), `${x} is in the tables`);
    for (const x of guesses) assert.ok(!all.includes(await sha(x)), `a plain hash of ${x}`);
  }
  assert.deepEqual([rows("login_codes"), rows("login_accounts"), rows("login_sessions")].map((r) => Object.keys(r[0]).join()), ["box,who,ask,code,until,tries,sent_at,day,sent", "who,sync,made,used", "session,who,until"]);
  assert.equal(rows("login_codes")[0].code, "", "a used code is gone");
  // another secret: other hashes, so nobody is found any more
  env.LOGIN_SECRET = "f".repeat(64); assert.equal((await enter("kim.muster@example.ch")).isNew, true);
}

/* ---- A code: 10 minutes, 5 tries, once, only the newest, only for its address and browser ---- */
async function expiry() {
  for (const [after, status] of [[10 * MINUTE - 1, 200], [10 * MINUTE, 410], [11 * MINUTE, 410]]) {
    at += DAY; const asked = await start("kim@example.ch"); at += after;
    const r = await check("kim@example.ch", lastCode(), asked.json.ask); assert.equal(r.status, status, `after ${after} ms`);
    if (status === 410) assert.equal(r.json.why, "expired");
  }
  // over midnight the row stays until its code is over
  at = Date.parse("2026-12-30T22:55:00Z"); const asked = await start("kim@example.ch"); at += 6 * MINUTE; worker = await freshWorker(); await call("GET", "/ratings");
  assert.equal((await check("kim@example.ch", lastCode(), asked.json.ask)).status, 200, "sent at 23:55, typed at 0:01");
}
async function tries() {
  let asked = await start("kim@example.ch"), code = lastCode();
  for (const left of [4, 3, 2, 1]) { const r = await check("kim@example.ch", other(code, left), asked.json.ask); assert.deepEqual([r.status, r.json.why, r.json.left], [401, "wrong", left]); }
  assert.equal((await check("kim@example.ch", code, asked.json.ask)).status, 200, "the fifth try may be the right one");
  at += 2 * MINUTE; asked = await start("kim@example.ch"); code = lastCode();
  for (let i = 1; i <= 5; i++) assert.deepEqual(says(await check("kim@example.ch", other(code, i), asked.json.ask)), i < 5 ? [401, "wrong"] : [429, "tries"]);
  for (let i = 0; i < 3; i++) assert.deepEqual(says(await check("kim@example.ch", code, asked.json.ask)), [429, "tries"], "after 5 wrong ones not even the right one works");
  // somebody who didn't ask for this code can't use up its tries
  at += 2 * MINUTE; asked = await start("kim@example.ch");
  for (let i = 0; i < 9; i++) assert.deepEqual(says(await check("kim@example.ch", other(lastCode(), i), "b".repeat(32))), [410, "expired"]);
  assert.equal((await check("kim@example.ch", lastCode(), "c".repeat(32))).status, 410, "nor use the right one");
  assert.equal((await check("kim@example.ch", lastCode(), asked.json.ask)).status, 200);
}
// A database that takes a moment, before and after, as a real one: whatever runs at the same time gets in between
function slowly(db) {
  const { prepare } = db, turn = () => new Promise(setImmediate);
  const slow = (s) => ({ ...s, bind: (...x) => slow(s.bind(...x)), async first(column) { await turn(); const r = await s.first(column); await turn(); return r; } });
  db.prepare = (sql) => slow(prepare(sql));
}
// Guessing at the same time from many places (each with its own memory): all of them together have 5 tries
async function manyAtOnce() {
  slowly(env.DB);
  const asked = await start("kim@example.ch"), code = lastCode(), many = await Promise.all(Array.from({ length: 12 }, freshWorker));
  const ask = (w, body) => w.fetch(new Request("https://sync.example/login/check", { method: "POST", headers: { Origin: SITE }, body: JSON.stringify({ email: "kim@example.ch", ask: asked.json.ask, ...body }) }), env);
  const answers = await Promise.all(Array.from({ length: 60 }, (_, i) => ask(many[i % 12], { code: other(code, i + 1) }).then((r) => r.json())));
  assert.equal(answers.filter((r) => r.why === "wrong").length, 4); assert.equal(answers.filter((r) => r.why === "tries").length, 56);
  assert.equal(rows("login_codes")[0].tries, 5);
  // the right code from 4 places at once: one session
  at += 2 * MINUTE; asked.json.ask = (await start("kim@example.ch")).json.ask; const right = lastCode();
  const got = await Promise.all(many.slice(0, 4).map((w) => ask(w, { code: right }).then((r) => r.status)));
  assert.deepEqual(got.sort(), [200, 410, 410, 410]); assert.equal(rows("login_sessions").length, 1);
  // asking for codes at once: one mail
  at += 2 * MINUTE; env.TEST_MAILS.length = 0;
  const begun = await Promise.all(many.map((w) => w.fetch(new Request("https://sync.example/login/start", { method: "POST", headers: { Origin: SITE }, body: '{"email":"kim@example.ch"}' }), env).then((r) => r.status)));
  assert.equal(begun.filter((s) => s === 200).length, 1); assert.equal(env.TEST_MAILS.length, 1);
}
async function oldCodes() {
  const first = await start("kim@example.ch"), old = lastCode(); at += MINUTE;
  const second = await start("kim@example.ch"), code = lastCode();
  assert.deepEqual(says(await check("kim@example.ch", old, first.json.ask)), [410, "expired"], "a new code makes the old one void");
  if (old !== code) assert.equal((await check("kim@example.ch", old, second.json.ask)).status, 401);
  assert.equal((await check("lea@example.ch", code, second.json.ask)).status, 410, "the right code with another address");
  assert.equal((await check("kim+1@example.ch", code, second.json.ask)).status, 401, "or with another name of the same mailbox");
  assert.equal((await check("kim@example.ch", code, second.json.ask)).status, 200);
  for (let i = 0; i < 2; i++) assert.deepEqual(says(await check("kim@example.ch", code, second.json.ask)), [410, "expired"], "used once");
  assert.equal(rows("login_sessions").length, 1);
}

/* ---- How many codes: per mailbox, per network, for everybody ---- */
async function limits() {
  // one a minute, five a day
  assert.equal((await start("kim@example.ch")).status, 200); at += MINUTE - 1; assert.deepEqual(says(await start("kim@example.ch")), [429, "wait"]); at += 1;
  for (let i = 0; i < 4; i++) { assert.equal((await start("kim@example.ch")).status, 200); at += MINUTE; }
  worker = await freshWorker();
  for (let i = 0; i < 3; i++) { assert.deepEqual(says(await start("kim@example.ch")), [429, "mailbox"]); at += 30 * MINUTE; }
  assert.equal(env.TEST_MAILS.length, 5); assert.equal((await start("lea@example.ch")).status, 200, "others go on");
  at = Date.parse("2026-12-23T23:00:30Z"); assert.equal((await start("kim@example.ch")).status, 200, "the next day in Zurich");
  // one network: ten in 10 minutes, whatever the addresses. With IPv6 the last half is anybody's choice
  for (const ips of [() => "192.0.2.9", (i) => `2001:db8:1:2:${i + 1}::7`, (i) => `2001:db8::${i + 1}`]) {
    worker = await freshWorker(); at += DAY; let last;
    for (let i = 0; i < 11; i++) { last = await start(`p${i}@example.ch`, { ip: ips(i) }); if (i < 10) assert.equal(last.status, 200); }
    assert.deepEqual(says(last), [429, "often"], ips(0));
    assert.equal((await start("p20@example.ch", { ip: "2001:db8:9:9::1" })).status, 200, "another network"); at += 11 * MINUTE;
    assert.equal((await start("p21@example.ch", { ip: ips(1) })).status, 200, "10 minutes later");
  }
  worker = await freshWorker(); let r;
  for (let i = 0; i < 61; i++) r = await check("kim@example.ch", "123456", "a".repeat(32), "", { ip: "192.0.2.9" }); assert.deepEqual(says(r), [429, "often"], "typing codes too");
  // everybody together: 90 a day, also when they come at once
  at += DAY; const sent = env.TEST_MAILS.length;
  for (let i = 0; i < 85; i++) assert.equal((await start(`all${i}@example.ch`)).status, 200);
  const rush = await Promise.all(Array.from({ length: 40 }, (_, i) => start(`rush${i}@example.ch`).then(says)));
  assert.equal(rush.filter(([s]) => s === 200).length, 5); assert.ok(rush.every(([s, why]) => s === 200 || why === "today")); assert.equal(env.TEST_MAILS.length, sent + 90);
  assert.equal((await call("GET", "/ratings")).json.features.login, true, "who is logged in still needs it"); at += DAY; assert.equal((await start("all1@example.ch")).status, 200);
}
// The same mailbox under other names doesn't get more mails, but each address is an account of its own
async function aliases() {
  const names = ["kim.muster@gmail.com", "kimmuster@gmail.com", "k.i.m.muster+a@googlemail.com", "KIM.MUSTER+b@Gmail.com", "kimmuster+c@gmail.com", "kimmuster+d@gmail.com"];
  const got = []; for (const name of names) { got.push(says(await start(name))[1] ?? "sent"); at += MINUTE; } assert.deepEqual(got, ["sent", "sent", "sent", "sent", "sent", "mailbox"]);
  assert.equal((await start("kim.muster@example.ch")).status, 200); at += MINUTE; assert.equal((await start("kimmuster@example.ch")).status, 200, "elsewhere a dot can be somebody else");
  at += DAY; const a = await enter("kim+a@example.ch"), b = await enter("kim@example.ch"); assert.notEqual(a.sync, b.sync); assert.equal(rows("login_accounts").length, 2);
  // a letter that becomes another one in small letters (the Kelvin sign): the mail goes to the very address that is hashed
  at += DAY; assert.equal((await start("\u212Aim@example.ch")).status, 200); assert.equal(env.TEST_MAILS.at(-1).to, "kim@example.ch");
}
async function sending() {
  env.TEST_MAILS = Object.assign([], { push() { throw new Error("kim@example.ch refused"); } });
  const r = await start("kim@example.ch"); assert.deepEqual(says(r), [502, "send"]); assert.ok(!r.text.includes("kim"), "nothing of what the service said gets out");
}

/* ---- Sync codes: which one the account gets, and what happens to a device ---- */
async function otherDevices() {
  await put("blue-tiger-4821", ["space:HG E 30.7"]); await put("red-fox-1111", ["room:HG F 7"]);
  assert.equal((await enter("kim@example.ch", "blue-tiger-4821")).sync, "blue-tiger-4821", "the first device's code becomes the account's");
  const second = await enter("kim@example.ch", "red-fox-1111"); assert.equal(second.sync, "blue-tiger-4821", "a later device hears of the account's code"); assert.equal(second.isNew, false);
  assert.deepEqual((await call("GET", "/favs/red-fox-1111")).json.favs, ["room:HG F 7"], "its own list is untouched");
  for (const [i, odd] of ["", "x", "BLUE-TIGER-4821", "blue-tiger-48211", "<b>", 5, null, ["blue-tiger-4821"], "../../etc"].entries()) assert.match((await enter(`p${i}@example.ch`, odd)).sync, /^[a-z]{6,10}-[a-z]{6,10}-\d{4}$/, "anything else: a new one");
}
async function loggingOut() {
  const a = await enter("kim@example.ch"), b = await enter("kim@example.ch");
  assert.equal((await out(a.token)).status, 200); assert.equal((await me(a.token)).status, 401); assert.equal((await me(b.token)).status, 200, "the other device stays");
  for (const token of [a.token, "", "0".repeat(64)]) assert.deepEqual((await out(token)).json, { out: true }, "again, or without a session: fine");
  assert.equal(rows("login_sessions").length, 1);
  // 12 months, whether it is used or not
  const days = (n) => { at = Date.parse("2027-01-10T10:00:00Z") + n * DAY; }; days(0); const c = await enter("kim@example.ch");
  for (const n of [100, 300, 364]) { days(n); assert.equal((await me(c.token)).status, 200, `${n} days`); } days(365); assert.equal((await me(c.token)).status, 401);
}
async function everywhere() {
  await put("blue-tiger-4821", ["space:HG E 30.7"], at - 5); await put("blue-tiger-4821", ["space:HG E 30.7", "room:HG F 7"]);
  const history = (await call("GET", "/favs/blue-tiger-4821/history")).text;
  const a = await enter("kim@example.ch", "blue-tiger-4821"), b = await enter("kim@example.ch"), lea = await enter("lea@example.ch");
  for (const token of ["", "0".repeat(64)]) assert.deepEqual(says(await out(token, { everywhere: true })), [401, "session"]);
  assert.deepEqual((await out(a.token, { everywhere: true })).json, { out: true });
  for (const x of [a, b]) assert.equal((await me(x.token)).status, 401); assert.equal((await me(lea.token)).status, 200);
  // the lost device still knows the old sync code: it neither reads nor writes with it any more
  assert.equal((await call("GET", "/favs/blue-tiger-4821")).status, 410); assert.equal((await put("blue-tiger-4821", ["room:HG F 7"])).status, 410);
  assert.deepEqual((await call("GET", "/favs/blue-tiger-4821/history")).json, { versions: [] });
  const now = await enter("kim@example.ch", "blue-tiger-4821"); assert.notEqual(now.sync, "blue-tiger-4821"); assert.equal(now.isNew, false);
  assert.deepEqual((await call("GET", `/favs/${now.sync}`)).json.favs, ["space:HG E 30.7", "room:HG F 7"], "the list has moved"); assert.equal((await call("GET", `/favs/${now.sync}/history`)).text, history);
}
async function deleting() {
  for (const synced of [false, true]) {
    await fresh(); await put("blue-tiger-4821", ["space:HG E 30.7"], at - 5); await put("blue-tiger-4821", ["room:HG F 7"]);
    const a = await enter("kim@example.ch", "blue-tiger-4821"), b = await enter("kim@example.ch"), lea = await enter("lea@example.ch");
    const remove = (body, token = a.token) => call("DELETE", "/login/account", body, { token });
    assert.equal((await remove({ synced }, "")).status, 401); for (const body of [{}, { synced: "yes" }, { synced: 1 }]) assert.equal((await remove(body)).status, 400);
    assert.equal((await me(a.token)).status, 200); assert.deepEqual((await remove({ synced })).json, { deleted: true });
    for (const x of [a, b]) assert.equal((await me(x.token)).status, 401); assert.equal((await me(lea.token)).status, 200);
    assert.deepEqual(["login_codes", "login_accounts", "login_sessions"].map((t) => rows(t).length), [1, 1, 1], "only Lea is left");
    const favs = await call("GET", "/favs/blue-tiger-4821"), kept = [...env.FAVS.all.keys()].filter((k) => /^hist:/.test(k)).length;
    if (synced) { assert.equal(favs.status, 410); assert.equal(kept, 0); assert.equal((await put("blue-tiger-4821", ["room:HG F 7"])).status, 410, "another device can't bring it back"); assert.ok(!JSON.stringify([...env.FAVS.all]).includes("HG")); }
    else { assert.deepEqual(favs.json.favs, ["room:HG F 7"], "the sync code goes on without the account"); assert.equal(kept, 1); }
    const again = await enter("kim@example.ch", "blue-tiger-4821"); assert.equal(again.isNew, true); assert.equal(again.sync === "blue-tiger-4821", !synced, "a deleted code isn't taken up again");
  }
}
// Two people with one sync code, each with an account: one of them deletes it
async function sharedCode() {
  await put("blue-tiger-4821", ["room:HG F 7"]); const kim = await enter("kim@example.ch", "blue-tiger-4821"), lea = await enter("lea@example.ch", "blue-tiger-4821");
  await call("DELETE", "/login/account", { synced: true }, { token: kim.token });
  const { sync } = (await me(lea.token)).json; assert.notEqual(sync, "blue-tiger-4821"); assert.deepEqual((await me(lea.token)).json, { sync }, "Lea gets a new one, once");
  assert.equal((await call("GET", `/favs/${sync}`)).json.updated, 0); assert.equal((await put(sync, ["room:HG F 7"])).status, 200);
}
async function cleaning() {
  const born = Date.parse("2027-01-10T10:00:00Z"); at = born - 2 * MINUTE; const { token } = await enter("kim@example.ch"); assert.equal(at, born);
  const counts = () => ["login_codes", "login_accounts", "login_sessions"].map((t) => rows(t).length); assert.deepEqual(counts(), [1, 1, 1]);
  const visit = async (days) => { at = born + days * DAY; worker = await freshWorker(); await call("GET", "/ratings"); return counts(); };
  assert.deepEqual(await visit(0), [1, 1, 1]); assert.deepEqual(await visit(1), [0, 1, 1], "a code is forgotten on the next day");
  await visit(200); await me(token); assert.equal(rows("login_accounts")[0].used, "2027-07-29", "used on that day");
  assert.deepEqual(await visit(365), [0, 1, 0], "a session after 12 months"); assert.deepEqual(await visit(599), [0, 1, 0]); assert.deepEqual(await visit(600), [0, 0, 0], "an account 400 days after it was used last");
  // the cron trigger does it too, also after the login was switched off
  await enter("kim@example.ch"); at += 500 * DAY; env.LOGIN_SECRET = ""; worker = await freshWorker(); const real = globalThis.fetch; globalThis.fetch = async () => { throw new Error("offline"); };
  await worker.scheduled({}, env); globalThis.fetch = real; assert.deepEqual(counts(), [0, 0, 0]);
}
// D1 or KV can't be written any more today: a clean answer, and nothing half done
async function limitsOfTheDatabase() {
  await put("blue-tiger-4821", ["room:HG F 7"]); const { token } = await enter("kim@example.ch", "blue-tiger-4821"), list = async () => (await call("GET", "/favs/blue-tiger-4821")).json.favs;
  env.DB.full = true; at += 2 * MINUTE;
  assert.equal((await start("kim@example.ch")).status, 503); assert.equal((await me(token)).status, 200, "nothing to write: still logged in");
  assert.equal((await out(token, { everywhere: true })).status, 503); assert.deepEqual(await list(), ["room:HG F 7"]); assert.equal(env.FAVS.all.size, 1, "no copy is left behind");
  env.DB.full = false; const { put: write } = env.FAVS; env.FAVS.put = async () => { throw new Error("KV limit"); };
  assert.equal((await out(token, { everywhere: true })).status, 503); assert.equal((await me(token)).json.sync, "blue-tiger-4821"); assert.deepEqual(await list(), ["room:HG F 7"]);
  assert.equal((await call("DELETE", "/login/account", { synced: true }, { token })).status, 200); assert.ok(![...env.FAVS.all.values()].join().includes("HG"), "deleting works without writing"); env.FAVS.put = write;
}
// A sync code without any login, as it always was
async function syncAsBefore() {
  const path = "/favs/gold-owl-2222"; assert.deepEqual((await call("GET", path)).json, { favs: [], updated: 0, likes: { d: {}, at: {} } });
  assert.deepEqual((await put("gold-owl-2222", ["room:HG F 7"], 5)).json, { favs: ["room:HG F 7"], updated: 5, likes: { d: {}, at: {} } });
  assert.equal((await put("gold-owl-2222", ["space:HG E 30.7"], 6)).status, 200);
  assert.deepEqual((await call("GET", `${path}/history`)).json, { versions: [{ favs: ["room:HG F 7"], updated: 5 }] });
  assert.deepEqual(says(await me("gold-owl-2222")), [401, "session"], "a sync code is no login"); assert.equal(rows("login_accounts").length, 0);
}

console.log(hasDb ? "login ok" : "login: nothing was tested, this Node has no node:sqlite");
