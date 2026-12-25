// node scripts/test_feedback.mjs
// The messages from the form under Settings: the route of the Worker (sync/worker.js) on the real tables (sync/schema.sql), then the site's
// side (site/js/feedback/data.js) with this same Worker. Nothing goes over the network. Without the SQLite of Node (before 22.5) the parts with the database are left out, and the last line says so.
import "./words.mjs";
import assert from "node:assert/strict";
import { fakeD1, fakeKv, SCHEMA } from "./fake_cloudflare.mjs";

const SITE = "https://polyuni.github.io", DAY = 24 * 3600e3, MINUTE = 60e3;
let at = Date.parse("2026-12-23T10:00:00Z"); // the clock of the Worker
Date.now = () => at;
let workers = 0;
const freshWorker = async () => (await import(`../sync/worker.js?feedback${++workers}`)).default; // each has its own memory, as at Cloudflare

let worker = await freshWorker(), env = { FAVS: fakeKv() };
// from: the Origin header, null for none; ip: what Cloudflare says of the caller
async function call(method, path, body, { from = SITE, ip = "", raw, headers = {} } = {}) {
  const init = { method, headers: { ...(from === null ? {} : { Origin: from }), ...(ip ? { "CF-Connecting-IP": ip } : {}), ...headers } };
  if (body !== undefined || raw !== undefined) init.body = raw ?? JSON.stringify(body);
  const res = await worker.fetch(new Request(`https://sync.example${path}`, init), env), text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null, cors: res.headers.get("access-control-allow-origin") };
}
const TEXT = "The list of study places is hard to read on my phone.";
const send = (more = {}, how) => call("POST", "/feedback", { kind: "feedback", text: TEXT, open: 9000, ...more }, how);
const says = ({ status, json }) => [status, json.why ?? json.sent ?? json.error];

/* ---- Without the database: off, a clean answer, and everything older goes on ---- */
{
  const r = await call("GET", "/ratings"); assert.deepEqual([r.status, r.json], [200, { ratings: {}, features: { places: false, feedback: false, hits: false, login: false } }]);
  const s = await send(); assert.deepEqual([s.status, s.json, s.cors], [503, { error: "not available" }, SITE]);
}

/* ---- Who may call: only the site. And there is nothing to read ---- */
const NO_READING = [["GET", "/feedback"], ["DELETE", "/feedback"], ["PUT", "/feedback"], ["PATCH", "/feedback"], ["GET", "/feedback/1"], ["GET", "/feedback/"], ["POST", "/feedback/list"], ["GET", "/feedback?state=new"], ["GET", "/inbox"], ["GET", "/admin/feedback"], ["POST", "/admin/feedback"]];
for (const from of ["https://evil.example", "null", null, "https://polyuni.github.io.evil.example"]) {
  for (const [m, path] of [["POST", "/feedback"], ["OPTIONS", "/feedback"], ...NO_READING]) { const r = await call(m, path, ["GET", "DELETE", "OPTIONS"].includes(m) ? undefined : {}, { from }); assert.equal(r.status, 403, `${from} ${m} ${path}`); assert.equal(r.cors, null); }
}
for (const from of [SITE, "http://localhost:8765"]) { const o = await call("OPTIONS", "/feedback", undefined, { from }); assert.deepEqual([o.status, o.cors], [204, from]); }

const db = await fakeD1();
if (db) { await withDatabase(); await siteSide(); }

async function withDatabase() {
  /* ---- A database without the tables, with those of before the feedback only, or one that fails: off, and the rest as it was ---- */
  const before = SCHEMA.slice(0, SCHEMA.indexOf("/* The messages from the form")); assert.ok(before.includes("place_report_totals") && !/TABLE IF NOT EXISTS feedback/.test(before));
  for (const [broken, places] of [[await fakeD1(""), false], [await fakeD1(before), true], [Object.assign(await fakeD1(), { broken: true }), false]]) {
    env.DB = broken; worker = await freshWorker();
    const r = await call("GET", "/ratings"); assert.equal(r.status, 200); assert.deepEqual(r.json.features, { places, feedback: false, hits: false, login: false }); assert.equal(!!r.json.places, places);
    assert.deepEqual(says(await send()), [503, "not available"]);
  }

  env.DB = db; worker = await freshWorker();
  assert.deepEqual((await call("GET", "/ratings")).json.features, { places: true, feedback: true, hits: true, login: false });
  const rows = () => db.rows("feedback"), last = () => rows().at(-1), clear = () => db.exec("DELETE FROM feedback");

  /* ---- What is kept, and what never is ---- */
  assert.deepEqual((await send({}, { ip: "192.0.2.77", headers: { "User-Agent": "TestBrowser/1" } })).json, { sent: true });
  assert.deepEqual(rows(), [{ id: 1, day: "2026-12-23", kind: "feedback", text: TEXT, email: null, page: null, device: null, state: "new" }]);
  await send({ kind: "problem", text: "The map stays white.", email: " Kim@Example.ch ", page: "map", device: "phone", dev: "device00000000000001", ip: "192.0.2.1", state: "done", day: "2020-01-01", id: 77, name: "Kim" });
  assert.deepEqual(last(), { id: 2, day: "2026-12-23", kind: "problem", text: "The map stays white.", email: "Kim@Example.ch", page: null, device: null, state: "new" }, "only what is asked for, the rest is thrown away, also the page and the device that the site sent until December 2026");
  const all = ["feedback", "day_counts"].map((t) => JSON.stringify(db.rows(t))).join(); assert.ok(!/192\.0\.2|TestBrowser|device0000/.test(all + JSON.stringify([...env.FAVS.all])), "something about the caller is kept");
  assert.ok(![...env.FAVS.all.keys()].some((k) => /feed|message/.test(k)), "nothing of it goes to KV");

  /* ---- Nobody can read it: not over any route, and it is in no other answer ---- */
  clear(); worker = await freshWorker(); await send({ text: "My secret message", email: "kim@example.ch" });
  for (const [m, path] of [...NO_READING, ["GET", "/ratings"], ["GET", "/places"], ["GET", "/favs/blue-tiger-4821"]]) {
    const r = await call(m, path, m === "GET" || m === "DELETE" ? undefined : { id: 1 }, { headers: { Authorization: "Bearer x" } });
    assert.ok(!/secret|kim@/i.test(r.text), `${m} ${path}: ${r.text}`); if (NO_READING.some(([, p]) => p === path)) assert.ok([404, 405].includes(r.status), `${m} ${path}: ${r.status}`);
  }
  assert.equal(rows().length, 1); assert.ok(!/secret|kim@/i.test((await send({ text: "My secret message" })).text), "nor does an answer repeat it");

  /* ---- Kinds, lengths, characters ---- */
  worker = await freshWorker(); clear();
  for (const kind of ["feedback", "request", "problem"]) { await send({ kind, text: `This is a ${kind}.` }); assert.equal(last().kind, kind); }
  const count = rows().length, wrote = db.written, nope = async (more, want) => { assert.deepEqual(says(await send(more)), want, JSON.stringify(more)?.slice(0, 80)); assert.equal(rows().length, count); };
  const FORM = "expected {kind, text: 10 to 2000 characters, open: ms, email?}";
  for (const kind of [undefined, null, "", "Feedback", "praise", 5, ["feedback"], "constructor", "__proto__"]) await nope({ kind }, [400, FORM]);
  for (const text of [undefined, null, 5, [TEXT], {}, true]) await nope({ text }, [400, FORM]);
  for (const email of [5, {}, ["kim@example.ch"], true]) await nope({ email }, [400, FORM]);
  for (const text of ["", " ", "too short", "         1234\n\n\n      ", "a".repeat(2001), "\u200b".repeat(50), "\u3164".repeat(50), "\u0000".repeat(50), "123456789\u202e\u2066", "🙂".repeat(9)]) await nope({ text }, [400, "text"]);
  for (const raw of ["", "no json", "null", "[]", "5", "\"x\"", "{", JSON.stringify({ kind: "feedback", text: "x".repeat(13_000), open: 9000 })]) { const r = await call("POST", "/feedback", undefined, { raw }); assert.deepEqual([r.status, r.json], [400, { error: FORM }], raw.slice(0, 20)); }
  assert.equal((await send({}, { headers: { "Content-Length": "9000000" } })).status, 400);
  assert.equal(db.written, wrote, "nothing of it is written");
  for (const [text, kept] of [
    ["1234567890", "1234567890"], ["  \n x234567890 \n\n", "x234567890"], ["a".repeat(2000), "a".repeat(2000)], ["🙂".repeat(2000), "🙂".repeat(2000)], ["\"\\".repeat(1000), "\"\\".repeat(1000)],
    ["First line\nSecond line\r\nThird\rFourth\u2028Fifth", "First line\nSecond line\nThird\nFourth\nFifth"], ["One\n\n\n\n \n\t\nTwo, far below", "One\n\nTwo, far below"],
    ["a\u0000b\u0007c\u001b[31m red \u007f and \u009b more", "abc[31m red  and  more"], ["inv\u200bisi\u200dble\ufeff\u00ad and \u202egnp.exe\u202c", "invisible  and gnp.exe"], ["with\ttab and\u00a0space", "with tab and space"], ["half an emoji \ud83d here", "half an emoji  here"],
    ["<script>alert(1)</script><img src=x onerror=alert(2)>", "<script>alert(1)</script><img src=x onerror=alert(2)>"], ["'); DROP TABLE feedback; --", "'); DROP TABLE feedback; --"], ["=HYPERLINK(\"x\") Grüezi 你好 مرحبا", "=HYPERLINK(\"x\") Grüezi 你好 مرحبا"],
  ]) { worker = await freshWorker(); assert.deepEqual(says(await send({ text })), [200, true], text.slice(0, 40)); assert.equal(last().text, kept); }

  /* ---- An email address: not needed, only its shape counts ---- */
  for (const email of ["kim", "kim@", "@example.ch", "kim@example", "kim@example.c", "kim @example.ch", "kim@exa mple.ch", "a@b@example.ch", "kim@example.ch, lee@example.ch", "Kim <kim@example.ch>", "kim@example.ch\nBcc: x@example.ch", "\"kim\"@example.ch", "javascript:alert(1)@example.ch", `${"a".repeat(65)}@example.ch`, `kim@${"a".repeat(250)}.ch`]) {
    worker = await freshWorker(); assert.deepEqual(says(await send({ email })), [400, "email"], email);
  }
  for (const [email, kept] of [["", null], ["  ", null], [null, null], [undefined, null], ["kim@example.ch", "kim@example.ch"], [" kim.o'neil+eth@student.example-uni.ch\u200b ", "kim.o'neil+eth@student.example-uni.ch"]]) {
    worker = await freshWorker(); clear(); assert.deepEqual(says(await send({ email })), [200, true]); assert.equal(last().email, kept);
  }

  /* ---- Spam: links, the field that nobody sees, too fast ---- */
  worker = await freshWorker(); clear();
  for (const text of ["https://a.ch https://b.ch http://c.ch https://d.ch", "see www.a.ch,www.b.ch,www.c.ch,www.d.ch", "HTTPS://a.ch<a href=http://b.ch>www.c.ch</a> [url=https://d.ch]"]) assert.deepEqual(says(await send({ text })), [400, "links"], text);
  assert.deepEqual(says(await send({ text: "Three are fine: https://www.a.ch, http://b.ch and www.c.ch" })), [200, true]);
  for (const open of [0, 2999, -5, NaN, undefined, null, "9000", [9000], {}]) assert.deepEqual(says(await send({ open })), [400, "fast"], String(open));
  worker = await freshWorker(); assert.deepEqual(says(await send({ open: 3000, text: "Sent after exactly 3 seconds" })), [200, true]);
  // the hidden field: "trap" from the site of now, "subject" from the one before. A password manager may have filled it in, so the message is kept and marked, but not what was in the field
  worker = await freshWorker(); clear(); const today = (what) => db.rows("day_counts").filter((r) => r.what === what).at(-1)?.n ?? 0, real = today("feedback");
  for (const [i, more] of [{ trap: true }, { subject: "Kim Muster" }, { subject: "Kim Muster", page: "map", device: "phone" }].entries()) {
    const r = await send({ ...more, text: `Something was filled in, ${i}` }); assert.deepEqual([r.status, r.json], [200, { sent: true }], "it isn't told"); assert.equal(rows().length, i + 1); assert.equal(last().state, "spam");
  }
  assert.ok(!/Muster/.test(JSON.stringify(rows()))); assert.deepEqual([today("feedback-spam"), today("feedback")], [3, real]);
  for (const more of [{}, { subject: "" }, { trap: false }, { trap: "" }]) { clear(); await send({ ...more, text: "An empty field is what people send" }); assert.equal(last().state, "new", JSON.stringify(more)); }
  assert.deepEqual(says(await send({ trap: true, text: "x" })), [400, "text"], "the other rules count for it too");
  // it can't use up the messages of a day
  at += DAY; worker = await freshWorker(); clear(); let spam; for (let i = 0; i <= 50; i++) spam = await send({ trap: true, text: `Cheap watches, number ${i}` }, { ip: `198.51.100.${i}` });
  assert.deepEqual(says(spam), [429, "today"]); assert.equal(rows().length, 50); assert.deepEqual(says(await send({ text: "Somebody with a real question" })), [200, true]); assert.equal(last().state, "new");

  /* ---- The same text twice on a day is one message, but an address that was forgotten is added ---- */
  worker = await freshWorker(); clear(); const counted = () => db.rows("day_counts").filter((r) => r.what === "feedback").at(-1).n, n = counted();
  await send(); await send({ text: ` ${TEXT}\u200b\n` }); await send({ kind: "problem" }); assert.equal(rows().length, 1); assert.equal(counted(), n + 1, "counted once"); const writes2 = db.written; await send(); assert.equal(db.written, writes2, "nothing is written again");
  await send({ email: "kim@example.ch" }); assert.equal(rows().length, 1); assert.equal(last().email, "kim@example.ch"); await send(); await send({ email: "KIM@example.ch" }); assert.equal(rows().length, 1);
  await send({ email: "lee@example.ch" }); assert.equal(rows().length, 2, "somebody else, who also wants an answer"); assert.equal(rows()[0].email, "kim@example.ch");
  at += DAY; worker = await freshWorker(); await send(); assert.equal(rows().length, 3, "another day");

  /* ---- Too many: from one address (only in memory), and from everybody in a day ---- */
  clear(); worker = await freshWorker(); let r; const from = (i, ip) => send({ text: `Message number ${i} of many` }, { ip });
  for (let i = 0; i < 10; i++) assert.equal((await from(i, "192.0.2.1")).status, 200, String(i));
  r = await from(10, "192.0.2.1"); assert.deepEqual(says(r), [429, "often"]); assert.equal(rows().length, 10); assert.equal((await from(11, "192.0.2.2")).status, 200, "others go on");
  at += 11 * MINUTE; assert.equal((await from(12, "192.0.2.1")).status, 200, "10 minutes later it works again");
  at += DAY; clear(); worker = await freshWorker();
  for (let i = 0; i < 200; i++) assert.equal((await from(i, `198.51.100.${i}`)).status, 200); assert.equal(rows().length, 200);
  r = await from(200, "203.0.113.1"); assert.deepEqual(says(r), [429, "today"]); assert.equal(rows().length, 200); assert.equal((await call("GET", "/ratings")).json.features.feedback, true);
  assert.equal((await call("POST", "/places/report", { device: "device00000000000001", place: "space:HG E 30.7", kind: "full" })).status, 200, "the rest goes on");
  at += DAY; assert.equal((await from(201, "203.0.113.1")).status, 200, "the next day it works again");

  /* ---- Old ones go by themselves, with the first visit of a day: an email address after 180 days, a message after 365 ---- */
  for (const visit of [() => call("GET", "/ratings"), () => worker.inbox.list(db)]) {
    clear(); worker = await freshWorker(); at = Date.parse("2027-08-31T10:00:00Z"); await send({ email: "kim@example.ch" }); await worker.inbox.mark(db, last().id, "done");
    const sent = at, later = async (days) => { at = sent + days * DAY; await visit(); return rows().map((x) => x.email); };
    assert.deepEqual([await later(0), await later(179), await later(180), await later(364), await later(365)], [["kim@example.ch"], ["kim@example.ch"], [null], [null], []]);
  }
  at += DAY; worker = await freshWorker(); await call("GET", "/ratings"); const quiet = db.written; await call("GET", "/ratings"); assert.equal(db.written, quiet, "once a day is enough");
  // nothing can be written any more (a limit of D1): then the form is off
  await send({ text: "Still there" }); at += DAY; db.full = true;
  assert.deepEqual((await call("GET", "/ratings")).json.features, { places: true, feedback: false, hits: true, login: false }); assert.deepEqual(says(await send()), [503, "not available"]);
  db.full = false; assert.equal((await call("GET", "/ratings")).json.features.feedback, true); assert.equal(last().text, "Still there");

  /* ---- For the owner's page: read, mark, delete ---- */
  clear(); worker = await freshWorker(); const { inbox } = worker;
  await send({ text: "The first message" }); await send({ kind: "problem", text: "The second message", email: "kim@example.ch" }); await send({ kind: "problem", text: "The third message", email: "KIM@example.ch" }); await send({ text: "The fourth message", email: "lee@example.ch" });
  const texts = async (how) => (await inbox.list(db, how)).map((x) => x.text.split(" ")[1]).join(), ids = (await inbox.list(db)).map((x) => x.id);
  assert.equal(await texts(), "fourth,third,second,first"); assert.deepEqual(Object.keys((await inbox.list(db))[0]), ["id", "day", "kind", "text", "email", "page", "device", "state"]);
  assert.equal(await inbox.mark(db, ids[1], "done"), 1); assert.equal(await inbox.mark(db, ids[1], "gone"), 0); assert.equal(await inbox.mark(db, 9999, "done"), 0);
  // possible spam: it is among the new ones, and stays marked when it is done. A message from before 2027 still has its page and device
  { const id = (await inbox.list(db)).at(-1).id, at0 = async () => { const { state, spam } = (await inbox.list(db)).at(-1); return [state, spam]; }; db.exec(`UPDATE feedback SET state = 'spam', page = 'map', device = 'phone' WHERE id = ${id}`);
    assert.deepEqual(await at0(), ["new", true]); assert.match(await texts({ state: "new" }), /first$/); assert.equal(await inbox.mark(db, id, "done"), 1); assert.deepEqual(await at0(), ["done", true]); assert.match(await texts({ state: "done" }), /first$/); assert.doesNotMatch(await texts({ state: "new" }), /first/);
    assert.equal(await inbox.mark(db, id, "new"), 1); assert.deepEqual(await at0(), ["new", true]); assert.deepEqual([(await inbox.list(db)).at(-1).page, (await inbox.list(db)).at(-1).device], ["map", "phone"]); db.exec(`UPDATE feedback SET state = 'new', page = NULL, device = NULL WHERE id = ${id}`); }
  assert.equal(await texts({ state: "new" }), "fourth,second,first"); assert.equal(await texts({ state: "done" }), "third"); assert.equal(await texts({ kind: "problem", state: "new" }), "second");
  assert.equal(await texts({ most: 2 }), "fourth,third"); assert.equal(await texts({ most: 2, before: ids[1] }), "second,first"); assert.equal(await texts({ state: "' OR 1=1 --" }), "");
  assert.equal(await inbox.remove(db, ids[3]), 1); assert.equal(await inbox.remove(db, ids[3]), 0); assert.equal(await inbox.removeFrom(db, "kim@example.ch"), 2); assert.equal(await texts(), "fourth");
  assert.equal(await inbox.removeFrom(db, null), 0, "not all those without an address"); await send({ text: "Another message" }); assert.ok(last().id > ids[0], "a number is never used again");
}

/* ---- The site's side ---- */
async function siteSide() {
  const kept = new Map(), sent = []; let broken = null, full = false; // broken: what fetch does instead of asking the Worker; full: nothing can be stored
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error("QuotaExceededError"); kept.set(k, String(v)); }, removeItem: (k) => kept.delete(k) };
  globalThis.fetch = async (url, init = {}) => {
    sent.push([`${init.method || "GET"} ${new URL(url).pathname}`, init.body && JSON.parse(init.body)]); if (broken) return broken();
    return worker.fetch(new Request(url, { method: init.method, headers: { ...init.headers, Origin: SITE }, body: init.body }), env);
  };
  env = { FAVS: fakeKv(), DB: await fakeD1() }; worker = await freshWorker(); const rows = () => env.DB.rows("feedback");
  const F = await import("../site/js/feedback/data.js"), { features, learnFeatures } = await import("../site/js/service.js");
  const message = (more) => ({ kind: "feedback", text: TEXT, email: "", ...more }), long = () => ({ opened: performance.now() - 9000 });

  // off until the service says so, and with an older one
  for (const old of [undefined, {}, { ratings: {} }, { features: { places: true } }]) { learnFeatures(old); assert.ok(!features().feedback); }
  learnFeatures((await call("GET", "/ratings")).json); assert.equal(features().feedback, true);

  // the rules here and in the Worker are the same ones: what the form lets through arrives, letter for letter, and what it stops would have been refused
  const texts = ["", "  ", "123456789", "1234567890", " 123456789 ", "a".repeat(2000), "a".repeat(2001), "🙂".repeat(9), "🙂".repeat(2000), "🙂".repeat(2001), "\u200b".repeat(20), "\u3164".repeat(20), "Line\r\nLine\rLine\u2028Line", "One\n\n\n \n\nTwo and more", "tab\tand\u00a0space\u0000\u202e", "half \ud83d an emoji",
    "https://a.ch https://b.ch https://c.ch", "https://a.ch https://b.ch https://www.c.ch www.d.ch", "HTTP://A.CH,HTTP://B.CH,HTTP://C.CH,HTTP://D.CH", "<b>bold</b> & \"quotes\"", "👩‍💻 with a computer, ❤️"];
  const emails = ["", " ", "kim", "kim@example.ch", " kim@example.ch\u200b", "kim@example", "kim@example.ch, lee@example.ch", "a b@example.ch", "kim@example.ch\nx@example.ch", "k.o'neil+x@student.example-uni.ch", `${"a".repeat(65)}@example.ch`, `kim@${"a".repeat(250)}.ch`];
  for (const [text, email] of [...texts.map((x) => [x, ""]), ...emails.map((x) => [TEXT, x])]) {
    env.DB.exec("DELETE FROM feedback"); worker = await freshWorker();
    const { text: badText, email: badEmail } = F.mistakes({ text, email }), here = badText ? { empty: "text", short: "text", long: "text" }[badText] || badText : badEmail || "ok";
    const there = says(await send({ text, email }))[1]; assert.equal(there === true ? "ok" : there, here, JSON.stringify([text.slice(0, 40), email.slice(0, 40)]));
    const how = await F.sendMessage(message({ text, email }), long()); assert.equal(how, here, "and what it says about it");
    if (here === "ok") { assert.equal(rows().length, 1); assert.equal(rows()[0].text, F.cleanText(text)); assert.equal(rows()[0].email, F.cleanText(email) || null); assert.equal(F.lengthOf(text), [...rows()[0].text].length); }
  }
  assert.deepEqual(F.mistakes({ text: "", email: "kim" }), { text: "empty", email: "email" }, "both are said at once");

  // what goes over the network: only what somebody typed and chose, and for how long the form was open
  sent.length = 0; await F.sendMessage(message(), long()); assert.equal(sent.length, 1); assert.equal(sent[0][0], "POST /feedback"); assert.deepEqual(Object.keys(sent[0][1]).sort(), ["kind", "open", "text"]);
  await F.sendMessage(message({ email: "kim@example.ch", kind: "problem" }), long()); assert.deepEqual({ ...sent[1][1], open: 0 }, { kind: "problem", text: TEXT, email: "kim@example.ch", open: 0 });
  // somebody whose text was still there is faster than the service allows: the form waits instead of being refused
  env.DB.exec("DELETE FROM feedback"); assert.equal(await F.sendMessage(message(), { opened: performance.now() - 2900 }), "ok"); assert.ok(sent.at(-1)[1].open >= 3000); assert.equal(rows().length, 1);
  // the field that nobody sees
  assert.equal(await F.sendMessage(message({ text: "Buy something here" }), { ...long(), trap: true }), "ok"); assert.deepEqual(rows().map((r) => r.state), ["new", "spam"]); assert.equal(sent.at(-1)[1].trap, true); assert.ok(!("subject" in sent.at(-1)[1]), "a Worker from before throws a message with it away");

  // it can't be sent
  const says2 = (status, body = "{}") => () => new Response(body, { status });
  for (const [how, want] of [[() => { throw new TypeError("Failed to fetch"); }, "failed"], [says2(500, "<html>"), "failed"], [says2(200, "<html>"), "failed"], [says2(200), "failed"], [says2(403), "failed"], [says2(404), "failed"], [says2(503), "failed"], [says2(400), "failed"], [says2(400, '{"why":"<b>"}'), "failed"], [says2(400, '{"why":"fast"}'), "failed"],
    [says2(400, '{"why":"links"}'), "links"], [says2(429), "today"], [says2(429, '{"why":"today"}'), "today"], [says2(429, '{"why":"often"}'), "often"]]) { broken = how; assert.equal(await F.sendMessage(message(), long()), want); }
  broken = null;

  // the message that isn't sent yet
  const none = { kind: "feedback", text: "", email: "" }; assert.deepEqual(F.draft(), none);
  F.keepDraft({ kind: "problem", text: " It is\nwhite ", email: "kim@" }); assert.deepEqual(F.draft(), { kind: "problem", text: " It is\nwhite ", email: "kim@" }); assert.deepEqual([...kept.keys()], ["feedback"]);
  F.keepDraft({ kind: "problem", text: " \n", email: "" }); assert.deepEqual(F.draft(), none); assert.equal(kept.size, 0, "emptied: nothing is kept");
  F.keepDraft(message()); F.dropDraft(); assert.equal(kept.size, 0);
  full = true; F.keepDraft(message()); full = false; assert.equal(kept.size, 0, "nothing can be stored: no error");
  for (const x of ["{", "null", "5", "[]", '"x"', '{"kind":"<b>","text":5,"email":{}}']) { kept.set("feedback", x); assert.deepEqual(F.draft(), none, x); }
}

console.log(db ? "feedback ok" : "feedback ok, but without the database: this Node has no node:sqlite");
