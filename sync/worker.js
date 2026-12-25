// Favourites sync for the room finder: a Cloudflare Worker with one KV namespace (bound as FAVS) and one D1 database (bound as DB, see
// schema.sql). Without the database the parts that need it are off, everything else works.
// No accounts: a sync code like "blue-tiger-4821" is the key, and the value is only the list of favourites.
//
//   GET /favs/<code>          → {"favs": [...], "updated": <ms>}   ({"favs": [], "updated": 0} for a new code)
//   PUT /favs/<code>          ← {"favs": [...], "updated": <ms>}   (replaces the list; the newest change wins)
//   GET /favs/<code>/history  → {"versions": [{"favs": [...], "updated": <ms>}, ...]}   (newest first)
// Since the redesign the value also carries the ♥ and stars on mensa dishes: "likes": {"d": {key: entry}, "at":
// {"key@Mensa": entry}}, entry {name, at?, r?: 1–5, fav?: true}. A GET always has "likes" (that tells the site this
// service keeps them); a PUT without "likes" (an older site) leaves the stored ones as they are.
// Every PUT that changes the list keeps the list it replaces in the history (last VERSIONS), so the site can undo
// a change or bring back an older list. Restoring is just a PUT of the old list.
//
// Community ratings of mensa dishes (one star rating per device and dish, no account):
//   GET  /ratings  → {"ratings": {dishKey: [average, count]}}
//   POST /ratings  ← {"device": "<random id>", "key": dishKey, "r": 0–5}  → {"rating": [average, count]} (0 removes it)
// The answer of GET /ratings also says what else this Worker can do, {"features": {"places": true, "feedback": true, "hits": true, "login": false}}, and
// carries what GET /places says. An older Worker has no "features": the site then hides all of that.
//
// Ratings and reports of places (needs the database). A place is "space:<title>" or "room:<title>", as in the favourites:
//   GET  /places         → {"day": "2026-12-24", "ratings": {place: [average, count]}, "reports": {place: {"closed": 3}}}
//   POST /places/rate    ← {"device", "place", "stars": 0–5}      → {"rating": [average, count] | null} (0 removes it; study places only)
//   POST /places/report  ← {"device", "place", "kind": "closed"}  → {"day", "reports": {"closed": 3}} (null takes it back)
// Reports are only sent out as numbers, and only from 2 on. How it is kept, and for how long: see "Places" below.
//
// The form under Settings (needs the database). There is no route that reads the messages:
//   POST /feedback  ← {"kind": "feedback" | "request" | "problem", "text": 10 to 2000 characters, "open": <ms the form was open>,
//                      "email"?, "trap"?: true (something was in the field that people don't see)}  → {"sent": true}
//   What is wrong with a message is in "why": "text" (too short or long), "links", "email" or "fast", or with 429 "often" or "today".
//
// Counting visits (needs the database), one small bundle when somebody leaves the site:
//   POST /hits  ← {"hits": [{"t": "view", "page": "study", "n": 2}, {"t": "first", "device": "phone", "app": true},
//                  {"t": "error", "at": "app.js:120", "what": "TypeError: x is not a function"}, {"t": "failed", "file": "menus.json"}]}  → {"counted": 4}
//   Whatever isn't one of these is left out. How it is kept, and for how long: see "Counting" below.
// The check of every 10 minutes whether the site can be reached isn't a route but the cron trigger: see "Is the site up?".
//
// The owner's page (site/admin/dashboard.html). It needs the secret ADMIN_KEY (without it these don't exist) and all that the login by email
// needs. First with the header "Authorization: Bearer <key>":
//   POST /admin/start                               → {"sent": true, "ask": "<32 hex>", "again": 60, "works": 600}: a code went to the owner's mailbox
//   POST /admin/check     ← {"code": "123456", "ask"}  → {"token": "<64 hex>", "days": 30}
// Then with "Authorization: Bearer <token>", the key opens none of these:
//   POST /admin/out                                 → {"out": true}: this token doesn't work any more
//   GET  /admin/summary?days=30                     → everything the page shows but the messages
//   GET  /admin/feedback?state=new&kind=&before=12  → {"messages": [...], "more": false}   (the newest first, 50 at once; "spam": true for possible spam)
//   POST /admin/feedback  ← {"do": "done" | "new" | "delete", "id": 12} or {"do": "deleteFrom", "email": "…"}  → {"changed": 1}
//   What is wrong is in "why": 400 "code"; 401 "key", "wrong" (with "left"), "session"; 410 "expired"; 429 "often", "tries", "wait",
//   "mailbox" (no more codes today); 502 "send"; 503 "short" (the key), "db", "secret", "sender": what the Worker lacks.
//
// Login by email (switched off: it needs the secret LOGIN_SECRET and a sending service). It leads a device to the sync code of its account:
//   POST   /login/start    ← {"email"}  → {"sent": true, "ask": "<32 hex>", "again": 60, "works": 600}   (the same whether there is an account or not)
//   POST   /login/check    ← {"email", "code": "123456", "ask", "sync"?: "<the code this device has>"}  → {"token": "<64 hex>", "sync": "<the account's code>", "isNew"}
//   With "Authorization: Bearer <token>":
//   GET    /login/me       → {"sync"}
//   POST   /login/out      ← {} or {"everywhere": true}: every session ends, and the account gets a new sync code  → {"out": true}
//   DELETE /login/account  ← {"synced": true | false}: whether what is saved under the sync code goes too  → {"deleted": true}
//   What is wrong is in "why": 400 "email", "code"; 401 "wrong" (with "left"), "session"; 410 "expired"; 429 "tries", "wait", "mailbox",
//   "often", "today"; 502 "send". A sync code that was deleted or replaced this way answers 410 at /favs.
//
// Study buddy: "I'm at this library", for whoever has the link (README "Study buddy"; the site has it switched off):
//   POST   /buddy/new            ← {"name": "Kim"}  → {"write": "<32 hex>", "view": "<32 hex>"}
//   POST   /buddy/<write>/place  ← {"zone": "hg"}: here; {"zone": null}: left; {"left": "hg"}: left, unless shown elsewhere by now
//                                  (or in the address: ?zone=hg, ?zone=, ?left=hg)  → {"zone", "since", "pause"}
//   POST   /buddy/<write>/pause  ← {"pause": true | false}  → {"pause"}
//   POST   /buddy/<write>/rotate → {"view": "<new>"}: the old link stops working, the write token stays
//   DELETE /buddy/<write>        erases everything about it
//   GET    /buddy/<view>         → {"name", "zone", "since"}: zone and since are null when away, and when paused
// How it is kept, and for how long: see "Study buddy" below.
//
// Only the website may call it from a browser (CORS); entries expire after ~13 months without a change. The one route
// that also works without a website is "place": a phone's automation sends no Origin, a page of another site always does.
// Setup: see "Favourites sync" in the README.

const ORIGINS = ["https://polyuni.github.io", "https://polystudy.ch"]; // the site (http://localhost:<port> is allowed for testing)
const SITE = "https://polyuni.github.io/finder/"; // its start page, for the check whether it can be reached
const CODE = /^[a-z]{3,10}-[a-z]{3,10}-\d{4}$/;
const MAX_FAVS = 300, MAX_LEN = 200, MAX_BODY = 400_000, MAX_LIKES = 1000;
const TTL = 400 * 24 * 3600; // seconds
const VERSIONS = 30;
const DEVICE = /^[a-z0-9]{16,40}$/, MAX_DISHES = 3000, MAX_VOTES = 500;
const avg = (votes) => { const v = Object.values(votes); return v.length ? [Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10, v.length] : null; };

// ♥ and stars on dishes: two maps of at most MAX_LIKES short entries
const str = (x) => typeof x === "string" && x.length <= MAX_LEN;
const entry = (e) => e && typeof e === "object" && !Array.isArray(e) && str(e.name ?? "") && (e.at === undefined || str(e.at))
  && (e.r === undefined || e.r === 0 || (Number.isInteger(e.r) && e.r >= 1 && e.r <= 5)) && (e.fav === undefined || typeof e.fav === "boolean")
  && Object.keys(e).every((k) => ["name", "at", "r", "fav"].includes(k));
const likeMap = (m) => m && typeof m === "object" && !Array.isArray(m) && Object.keys(m).length <= MAX_LIKES
  && Object.entries(m).every(([k, e]) => k.length <= 300 && entry(e));
const validLikes = (l) => l && typeof l === "object" && likeMap(l.d || {}) && likeMap(l.at || {}) && Object.keys(l).every((k) => k === "d" || k === "at");

/* ---- Study buddy ----
   Whoever makes a link is the one seen. Two tokens of 128 random bits: "write" stays on the phone and says where it is,
   "view" is in the link for friends and can only read. Neither is kept here, only their SHA-256 (a random token can't be
   found again from it). Three small entries:
     buddy:link:<hash of write>   {name, pause, view: <hash of view>}   TTL, like the favourites
     buddy:view:<hash of view>    <hash of write>                       TTL, the way from a friend's link to it
     buddy:place:<hash of write>  {zone, since}                         10 hours: a forgotten "left" doesn't show for longer
   Nothing else: no coordinates, no earlier places, no address or browser of whoever calls, and nothing is logged.
   KV may answer with an older value for about a minute, so a pause or a new link can take that long to reach every friend. */
const TOKEN = /^[0-9a-f]{32}$/, ZONE = /^[a-z0-9-]{1,20}$/;
const FOR_PHONES = /^\/buddy\/[^/]+\/place$/;
const PLACE_TTL = 10 * 3600; // seconds
const MAX_NAME = 20, MAX_SMALL = 1000;

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const newToken = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const sha256 = async (text) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

// Looks at every character, also after a difference: how long it takes says nothing about where they differ
function sameHash(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Without control and invisible characters; [...] so that an emoji isn't cut in half
function cleanName(name) {
  if (typeof name !== "string") return "";
  const text = name.slice(0, MAX_SMALL).replace(/\s+/g, " ").replace(/\p{C}/gu, "").trim();
  return [...text].slice(0, MAX_NAME).join("").trim();
}

// A short JSON object, null if it is anything else. No body at all counts as an empty one
async function smallBody(req, most = MAX_SMALL) {
  if (Number(req.headers.get("Content-Length")) > most) return null;
  const text = await req.text();
  if (text.length > most) return null;
  try {
    const body = JSON.parse(text.trim() || "{}");
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch { return null; }
}

const linkKey = (write) => `buddy:link:${write}`, viewKey = (view) => `buddy:view:${view}`, placeKey = (write) => `buddy:place:${write}`;

// The two entries of a link, always written together so that they also expire together
async function keepLink(kv, write, link) {
  await kv.put(viewKey(link.view), write, { expirationTtl: TTL });
  await kv.put(linkKey(write), JSON.stringify(link), { expirationTtl: TTL });
}
async function placeOf(kv, write) {
  const place = JSON.parse((await kv.get(placeKey(write))) || "null");
  return place && Date.now() - place.since < PLACE_TTL * 1000 ? place : null;
}

// What a "place" request wants: {zone} to be shown there, {left} to stop being shown; null if it can't be read
async function wantedPlace(req, url) {
  const inAddress = url.searchParams.has("zone") || url.searchParams.has("left");
  const body = inAddress ? Object.fromEntries(url.searchParams) : await smallBody(req);
  if (!body || (body.zone === undefined && body.left === undefined)) return null;
  const [zone, left] = [body.zone, body.left].map((x) => (x == null ? "" : String(x).trim().toLowerCase()));
  if ((zone && !ZONE.test(zone)) || (left && !ZONE.test(left))) return null;
  return { zone, left };
}

const BUDDY = {
  async place({ kv, write, link, req, url, json }) {
    const want = await wantedPlace(req, url);
    if (!want) return json(400, { error: "expected {zone: \"hg\"}, {zone: null} or {left: \"hg\"}" });
    if (link.pause) return json(200, { zone: null, since: null, pause: true }); // not even kept
    let now = await placeOf(kv, write);
    // The circles round the libraries overlap: leaving one says nothing once another was entered
    const stays = want.zone ? now?.zone === want.zone : !now || (want.left && want.left !== now.zone);
    if (!stays) {
      now = want.zone ? { zone: want.zone, since: Date.now() } : null;
      if (now) await kv.put(placeKey(write), JSON.stringify(now), { expirationTtl: PLACE_TTL });
      else await kv.delete(placeKey(write));
    }
    return json(200, { zone: now?.zone ?? null, since: now?.since ?? null, pause: false });
  },
  async pause({ kv, write, link, req, json }) {
    const pause = (await smallBody(req))?.pause;
    if (typeof pause !== "boolean") return json(400, { error: "expected {pause: true or false}" });
    if (pause !== link.pause) {
      await keepLink(kv, write, { ...link, pause });
      if (pause && (await placeOf(kv, write))) await kv.delete(placeKey(write));
    }
    return json(200, { pause });
  },
  // Once the link's entry names the new token the old one is dead, even if its own entry couldn't be deleted
  async rotate({ kv, write, link, json }) {
    const view = newToken();
    await keepLink(kv, write, { ...link, view: await sha256(view) });
    await kv.delete(viewKey(link.view));
    return json(200, { view });
  },
};

async function newLink(req, kv, json) {
  const name = cleanName((await smallBody(req))?.name);
  if (!name) return json(400, { error: "expected {name: 1 to 20 characters}" });
  const write = newToken(), view = newToken();
  await keepLink(kv, await sha256(write), { name, pause: false, view: await sha256(view) });
  return json(200, { write, view });
}
async function seen(view, kv, none, json) {
  const write = await kv.get(viewKey(view)), link = write && JSON.parse((await kv.get(linkKey(write))) || "null");
  if (!link || !sameHash(link.view, view)) return none();
  const place = link.pause ? null : await placeOf(kv, write);
  return json(200, { name: link.name, zone: place?.zone ?? null, since: place?.since ?? null });
}
async function erase(kv, write, link, json) {
  await kv.delete(linkKey(write)); // first: from here on nobody sees anything
  await Promise.all([kv.delete(placeKey(write)), kv.delete(viewKey(link.view))]);
  return json(200, { erased: true });
}

// A token that is unknown, erased or not one at all always gets the same answer
async function buddy(req, env, url, json) {
  const kv = env.FAVS, none = () => json(404, { error: "not found" }), no = () => json(405, { error: "method not allowed" });
  const [, token, what] = url.pathname.match(/^\/buddy\/([^/]+)(?:\/([^/]+))?$/) || [];
  if (what !== undefined && !Object.hasOwn(BUDDY, what)) return none();
  if (token === "new" && !what) return req.method === "POST" ? newLink(req, kv, json) : no();
  if (!(what ? ["POST"] : ["GET", "DELETE"]).includes(req.method)) return no();
  if (!TOKEN.test(token || "")) return none();
  const hash = await sha256(token);
  if (req.method === "GET") return seen(hash, kv, none, json);
  const link = JSON.parse((await kv.get(linkKey(hash))) || "null");
  if (!link) return none();
  return what ? BUDDY[what]({ kv, write: hash, link, req, url, json }) : erase(kv, hash, link, json);
}

/* ---- What several parts below need: the day, the limits, the counts per day ---- */
// The day in Zurich, "2026-12-24", wherever the Worker runs
const zurichDay = (ms = Date.now()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(ms);
const daysAgo = (n) => zurichDay(Date.now() - n * 24 * 3600e3);

// Too many calls in 10 minutes from one device or address? This is kept only in the memory of the running Worker: never written down or
// logged, and forgotten after those 10 minutes (by the next call). Several Workers can run at once, so it slows somebody down, it is no
// exact limit
const calls = new Map(), CALLS_FOR = 10 * 60e3, CALLS_MOST = 5000; // the oldest first
function tooOften(who, most) {
  const now = Date.now();
  for (const [key, c] of calls) { if (Math.abs(now - c.since) < CALLS_FOR && calls.size < CALLS_MOST) break; calls.delete(key); }
  const c = calls.get(who);
  if (c) return ++c.n > most;
  calls.set(who, { since: now, n: 1 });
  return false;
}
const address = (req) => req.headers.get("CF-Connecting-IP") || "";

// For everybody together per day, so that the free limits of D1 (100,000 rows written a day) hold
const DAY_MOST = { "place-rate": 2000, "place-report": 1000, feedback: 200, "feedback-spam": 50, hits: 60_000, "login-code": 97 }; // login-code: mails sent, set it below the free limit of the sending service
const dayIsFull = async (db, what) => ((await db.prepare("SELECT n FROM day_counts WHERE day = ? AND what = ?").bind(zurichDay(), what).first("n")) ?? 0) >= DAY_MOST[what];
const countOne = (db, what, n = 1) => db.prepare("INSERT INTO day_counts (day, what, n) VALUES (?, ?, ?) ON CONFLICT (day, what) DO UPDATE SET n = n + excluded.n").bind(zurichDay(), what, n);

// What is too old is deleted by the first visit of a day: each part says how
const cleanedOn = {}; // part → the day on which this Worker last did it
async function cleanDaily(part, clean) {
  const day = zurichDay(); if (cleanedOn[part] === day) return;
  await clean(day); cleanedOn[part] = day;
}

/* ---- Places: stars for study places, reports for study places and classrooms ----
   One vote per device and place, one report per device, place and day in Zurich: the newest one counts, 0 stars or no kind removes it. The
   device's random number isn't kept here, only a hash of it together with the place (and the day): the tables don't show what else it has
   rated or reported.
   Reports are deleted when their day is over: by the first visit of the next one. No text from anybody: a place must look like one, and a
   kind must be on the list. */
const PLACE = /^(?:space:\p{Lu}[\p{L}\d &(),./'-]{1,60}|room:[A-Z][A-Z\d]{1,3}[ -][A-Za-z\d .-]{1,20})$/u;
const KINDS = { space: ["closed", "full", "wifi", "power", "noise", "other"], room: ["locked"] };
const ENOUGH = 2; // so many must say the same before anybody hears of it
const MOST_PLACES = 500; // sent out at once: there are about 120 study places, more would be made up
const FROM_DEVICE = 30, FROM_ADDRESS = 60; // in 10 minutes; a whole lecture hall can share one address

const average = (row) => (row ? [Math.round(row.stars / row.votes * 10) / 10, row.votes] : null);
const enough = (rows) => Object.fromEntries(rows.filter((r) => r.people >= ENOUGH).map((r) => [r.kind, r.people]));

const dropOldReports = (db) => cleanDaily("reports", (day) => db.batch(["place_reports", "place_report_totals"].map((table) => db.prepare(`DELETE FROM ${table} WHERE day < ?`).bind(day))));

async function allPlaces(db) {
  const day = zurichDay();
  await dropOldReports(db).catch(() => { /* nothing can be written any more today: older days aren't sent out anyway */ });
  const [rated, reported] = await db.batch([
    db.prepare("SELECT place, stars, votes FROM place_totals ORDER BY votes DESC LIMIT ?").bind(MOST_PLACES),
    db.prepare("SELECT place, kind, people FROM place_report_totals WHERE day = ? AND people >= ?").bind(day, ENOUGH),
  ]);
  const reports = {};
  for (const r of reported.results) (reports[r.place] ??= {})[r.kind] = r.people;
  return { day, ratings: Object.fromEntries(rated.results.map((r) => [r.place, average(r)])), reports };
}

async function ratePlace(db, { device, place, stars }) {
  const who = await sha256(`${place}|${device}`), was = (await db.prepare("SELECT stars FROM place_votes WHERE place = ? AND who = ?").bind(place, who).first("stars")) ?? 0;
  const total = db.prepare("SELECT stars, votes FROM place_totals WHERE place = ?").bind(place);
  if (was === stars) return { rating: average(await total.first()) }; // nothing to write
  if (stars && await dayIsFull(db, "place-rate")) return null; // removing always works
  const change = stars
    ? db.prepare("INSERT INTO place_votes (place, who, stars) VALUES (?, ?, ?) ON CONFLICT (place, who) DO UPDATE SET stars = excluded.stars").bind(place, who, stars)
    : db.prepare("DELETE FROM place_votes WHERE place = ? AND who = ?").bind(place, who);
  const done = await db.batch([
    change,
    db.prepare(`INSERT INTO place_totals (place, stars, votes) SELECT place, SUM(stars), COUNT(*) FROM place_votes WHERE place = ? GROUP BY place
      ON CONFLICT (place) DO UPDATE SET stars = excluded.stars, votes = excluded.votes`).bind(place),
    db.prepare("DELETE FROM place_totals WHERE place = ? AND NOT EXISTS (SELECT 1 FROM place_votes WHERE place = ?)").bind(place, place),
    ...(stars ? [countOne(db, "place-rate")] : []),
    total,
  ]);
  return { rating: average(done.at(-1).results[0]) };
}

async function reportPlace(db, { device, place, kind }) {
  const day = zurichDay(), who = await sha256(`${day}|${place}|${device}`);
  const was = (await db.prepare("SELECT kind FROM place_reports WHERE day = ? AND place = ? AND who = ?").bind(day, place, who).first("kind")) ?? null;
  const totals = db.prepare("SELECT kind, people FROM place_report_totals WHERE day = ? AND place = ?").bind(day, place);
  if (was === kind) return { day, reports: enough((await totals.all()).results) };
  if (kind && await dayIsFull(db, "place-report")) return null;
  const change = kind
    ? db.prepare("INSERT INTO place_reports (day, place, who, kind) VALUES (?, ?, ?, ?) ON CONFLICT (day, place, who) DO UPDATE SET kind = excluded.kind").bind(day, place, who, kind)
    : db.prepare("DELETE FROM place_reports WHERE day = ? AND place = ? AND who = ?").bind(day, place, who);
  const done = await db.batch([
    change,
    db.prepare("DELETE FROM place_report_totals WHERE day = ? AND place = ?").bind(day, place),
    db.prepare("INSERT INTO place_report_totals (day, place, kind, people) SELECT day, place, kind, COUNT(*) FROM place_reports WHERE day = ? AND place = ? GROUP BY day, place, kind").bind(day, place),
    ...(kind ? [countOne(db, "place-report")] : []),
    totals,
  ]);
  return { day, reports: enough(done.at(-1).results) };
}

// What may come in: { body } as it is needed below, or null
const PLACE_POST = {
  "/places/rate": { run: ratePlace, expected: "{device, place: \"space:…\", stars: 0–5}", ok: ({ place, stars }) => place.startsWith("space:") && Number.isInteger(stars) && stars >= 0 && stars <= 5 },
  "/places/report": { run: reportPlace, expected: "{device, place, kind: \"closed\" | … | null}", ok: ({ place, kind }) => kind === null || KINDS[place.split(":")[0]].includes(kind) },
};
const text = (x, like) => typeof x === "string" && like.test(x);
async function changePlace(req, db, { run, expected, ok }, json) {
  const from = address(req), many = () => json(429, { error: "too many for now" });
  if (from && tooOften(`places from ${from}`, FROM_ADDRESS)) return many();
  const body = await smallBody(req);
  if (!body || !text(body.device, DEVICE) || !text(body.place, PLACE) || !ok(body)) return json(400, { error: `expected ${expected}` });
  if (tooOften(`places by ${body.device}`, FROM_DEVICE)) return many();
  const answer = await run(db, body);
  return answer ? json(200, answer) : many();
}
async function places(req, env, path, json) {
  const post = Object.hasOwn(PLACE_POST, path) ? PLACE_POST[path] : null;
  if (!post && path !== "/places") return json(404, { error: "unknown path" });
  if (req.method !== (post ? "POST" : "GET")) return json(405, { error: "method not allowed" });
  try {
    if (env.DB) return post ? await changePlace(req, env.DB, post, json) : json(200, await allPlaces(env.DB));
  } catch { /* no tables, or a limit of D1 */ }
  return json(503, { error: "not available" });
}

/* ---- Feedback: the messages from the form under Settings ----
   Kept are the day, the kind and the text, and the email address if somebody gave one. No IP address, no browser and no number of the device.
   Messages from before 2027 can have a page and a device too. A message is deleted after 12 months, an email address after 180 days: by
   the first visit after that.
   Against spam, without a captcha: a field that people don't see, a shortest time to write, few links, few messages from one address in 10
   minutes and from everybody in a day. The same text twice on a day is kept once. A password manager can fill in the hidden field too, so
   such a message is kept, marked as possible spam (SPAM), but what was in the field isn't. These have a limit per day of their own. */
const MESSAGE_KINDS = ["feedback", "request", "problem"];
const SPAM = { new: "spam", done: "spam done" }; // what "state" is for possible spam, in the place of "new" and "done"
const TEXT_LEAST = 10, TEXT_MOST = 2000, EMAIL_MOST = 254, LINKS_MOST = 3; // characters, characters, characters, links
const OPEN_LEAST = 3000; // ms between opening the form and sending it
const MESSAGE_BODY = 12_000; // of a whole request: an emoji takes up to 4 bytes
const MESSAGES_FROM_ADDRESS = 10; // in 10 minutes; a whole lecture hall can share one address
const KEEP_MESSAGES = 365, KEEP_EMAILS = 180; // days
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;
const LINK = /https?:\/\/(?:www\.)?|www\./gi;

// Without control and invisible characters, also those that turn the text round. Line breaks stay, but at most one empty line in a row.
// site/js/feedback/data.js does the same, so that it counts the same characters
const cleanText = (text) => text.replace(/\r\n?|[\v\f\u2028\u2029]/g, "\n").replace(/[^\S\n]/g, " ").replace(/(?!\n)[\p{C}\p{DI}]/gu, "")
  .replace(/\n(?: *\n){2,}/g, "\n\n").trim();

// The message as it is kept, or { why } it can't be. null: not even the form of one
function readMessage({ kind, text, email, open, trap, subject }) {
  if (!MESSAGE_KINDS.includes(kind) || typeof text !== "string" || (email != null && typeof email !== "string")) return null;
  const clean = cleanText(text), length = [...clean].length, mail = cleanText(email ?? "");
  if (length < TEXT_LEAST || length > TEXT_MOST) return { why: "text" };
  if ((clean.match(LINK) || []).length > LINKS_MOST) return { why: "links" };
  if (mail && (mail.length > EMAIL_MOST || !EMAIL.test(mail))) return { why: "email" };
  if (!(Number.isFinite(open) && open >= OPEN_LEAST)) return { why: "fast" };
  return { kind, text: clean, email: mail || null, spam: !!(trap || subject) }; // subject: the hidden field of the site until December 2026
}

const dropOldMessages = (db) => cleanDaily("feedback", () => db.batch([
  db.prepare("DELETE FROM feedback WHERE day <= ?").bind(daysAgo(KEEP_MESSAGES)),
  db.prepare("UPDATE feedback SET email = NULL WHERE day <= ? AND email IS NOT NULL").bind(daysAgo(KEEP_EMAILS)),
]));
const takesMessages = (db) => dropOldMessages(db).then(() => true, () => false); // no table, or a limit of D1: the form is off

// false: enough for today. The same text again on the same day is no new message, but an email address that was missing is added
async function keepMessage(db, { kind, text, email, spam }) {
  const what = spam ? "feedback-spam" : "feedback"; if (await dayIsFull(db, what)) return false;
  const day = zurichDay(), [, kept] = await db.batch([
    db.prepare("UPDATE feedback SET email = ?1 WHERE day = ?2 AND text = ?3 AND email IS NULL AND ?1 IS NOT NULL").bind(email, day, text),
    db.prepare(`INSERT INTO feedback (day, kind, text, email, state) SELECT ?1, ?2, ?3, ?4, ?5
      WHERE NOT EXISTS (SELECT 1 FROM feedback WHERE day = ?1 AND text = ?3 AND (?4 IS NULL OR email = ?4)) RETURNING id`).bind(day, kind, text, email, spam ? SPAM.new : "new"),
  ]);
  if (kept.results.length) await countOne(db, what).run();
  return true;
}

async function feedback(req, env, json) {
  if (req.method !== "POST") return json(405, { error: "method not allowed" });
  const from = address(req), many = (why) => json(429, { error: "too many for now", why });
  if (from && tooOften(`feedback from ${from}`, MESSAGES_FROM_ADDRESS)) return many("often");
  const body = await smallBody(req, MESSAGE_BODY);
  const message = body && readMessage(body);
  if (!message || message.why) return json(400, { error: "expected {kind, text: 10 to 2000 characters, open: ms, email?}", ...message });
  try {
    if (env.DB) return await keepMessage(env.DB, message) ? json(200, { sent: true }) : many("today");
  } catch { /* no table, or a limit of D1 */ }
  return json(503, { error: "not available" });
}

// For the owner alone: whatever calls this must have asked for the admin key first (see "The owner's page")
const changed = async (statement) => (await statement.all()).results.length;
const inbox = {
  // The newest first. before: the id of the last one that is known already, for the ones after it. null: every state, every kind
  async list(db, { state = null, kind = null, before = null, most = 50 } = {}) {
    await dropOldMessages(db);
    const found = await db.prepare(`SELECT id, day, kind, text, email, page, device, state FROM feedback
      WHERE (?1 IS NULL OR state IN (?1, ?5)) AND (?2 IS NULL OR kind = ?2) AND (?3 IS NULL OR id < ?3) ORDER BY id DESC LIMIT ?4`).bind(state, kind, before, most, SPAM[state] ?? null).all();
    return found.results.map(({ state: kept, ...m }) => { const at = Object.values(SPAM).indexOf(kept); return at < 0 ? { ...m, state: kept } : { ...m, state: Object.keys(SPAM)[at], spam: true }; });
  },
  // These say how many messages it was. state: "new" or "done", possible spam stays marked; an email address is found in capitals or not
  mark: (db, id, state) => (Object.hasOwn(SPAM, state) ? changed(db.prepare("UPDATE feedback SET state = CASE WHEN state IN (?3, ?4) THEN ?5 ELSE ?1 END WHERE id = ?2 RETURNING id").bind(state, id, SPAM.new, SPAM.done, SPAM[state])) : Promise.resolve(0)),
  remove: (db, id) => changed(db.prepare("DELETE FROM feedback WHERE id = ? RETURNING id").bind(id)),
  removeFrom: (db, email) => changed(db.prepare("DELETE FROM feedback WHERE email = ? RETURNING id").bind(email)),
};

/* ---- Counting: how often the pages are opened, and what goes wrong ----
   The site sends one small bundle when somebody leaves it (site/js/hits/). Kept are only totals per day: how often each page was opened,
   "first" for the first visit of a browser on a day (it remembers the day itself), errors in our own files, and files that couldn't be
   loaded. No IP address, no browser, no number of a device, no time of the day, and nothing that says which of them belong together.
   Each hit writes one row and each bundle one more. The free plan has 100,000 a day for everything: at DAY_MOST.hits the counting stops
   until the next day, and the rest goes on. Deleted after 400 days, as in api/stats.py. */
const PAGES = ["home", "study", "rooms", "mensa", "map", "trends", "predict", "saved"], SCREENS = ["phone", "tablet", "desktop"];
const HITS_BODY = 2000, HITS_MOST = 20, SAME_MOST = 20; // characters and hits in one bundle, how often one hit counts in it
const NAMES_MOST = 40; // different errors, and different files, per day: the others are counted together as "other"
const HITS_FROM_ADDRESS = 300; // in 10 minutes; a whole lecture hall can share one address
const KEEP_HITS = 400; // days
// Only the place in our own code and a message without anything that could be somebody's: site/js/hits/data.js cleans it, this checks it
const ERROR_AT = /^[a-z][\w/-]{0,59}(?:\.min)?\.js:\d{1,6}$/, ERROR_WHAT = /^[A-Z][A-Za-z]{2,30}: (?!.*(?:\d{4}|https?:|www\.))[\w ()[\]{}<>.,:;'…=+*&|!?$/-]{1,80}$/;
const FILE = /^[a-z][\w-]{1,30}(?:\.(?:json|txt))?$/;

// The name under which a hit is counted, null if it isn't one
const HIT = {
  view: ({ page }) => (PAGES.includes(page) ? page : null),
  first: ({ device, app }) => (SCREENS.includes(device) ? `${device}${app === true ? " app" : ""}` : null),
  error: ({ at, what }) => (text(at, ERROR_AT) && text(what, ERROR_WHAT) ? `${at} ${what}` : null),
  failed: ({ file }) => (text(file, FILE) ? file : null),
};
// What is in a bundle, each thing once: [[what, name, how often]]. null: it isn't one
function readHits(body) {
  if (!Array.isArray(body?.hits)) return null;
  const found = new Map(); let first = false;
  for (const hit of body.hits.slice(0, HITS_MOST)) {
    const what = hit?.t, name = typeof what === "string" && Object.hasOwn(HIT, what) ? HIT[what](hit) : null;
    if (!name || (what === "first" && first)) continue;
    first ||= what === "first";
    const key = `${what}|${name}`, n = Number.isInteger(hit.n) && hit.n > 0 ? hit.n : 1, was = found.get(key)?.[2] ?? 0;
    found.set(key, [what, name, what === "first" ? 1 : Math.min(SAME_MOST, was + n)]);
  }
  return [...found.values()];
}

const dropOldHits = (db) => cleanDaily("hits", () => db.batch(["hits", "checks", "day_counts"].map((table) => db.prepare(`DELETE FROM ${table} WHERE day < ?`).bind(daysAgo(KEEP_HITS)))));
const ADD_HIT = `INSERT INTO hits (day, what, name, n)
  SELECT ?1, ?2, CASE WHEN EXISTS (SELECT 1 FROM hits WHERE day = ?1 AND what = ?2 AND name = ?3)
    OR (SELECT COUNT(*) FROM hits WHERE day = ?1 AND what = ?2) < ?5 THEN ?3 ELSE 'other' END, ?4 WHERE true
  ON CONFLICT (day, what, name) DO UPDATE SET n = n + excluded.n`;
async function keepHits(db, found) {
  if (await dayIsFull(db, "hits")) return false;
  await dropOldHits(db);
  const day = zurichDay();
  await db.batch([...found.map(([what, name, n]) => db.prepare(ADD_HIT).bind(day, what, name, n, NAMES_MOST)), countOne(db, "hits", found.length + 1)]);
  return true;
}
// Is there a table for it, and is the day not full yet? Otherwise the site doesn't even send anything
const countsHits = (db) => db.prepare("SELECT COUNT(*) AS n FROM (SELECT 1 FROM hits LIMIT 1)").first("n").then(async () => !await dayIsFull(db, "hits")).catch(() => false);

async function hits(req, env, json) {
  if (req.method !== "POST") return json(405, { error: "method not allowed" });
  const from = address(req), many = () => json(429, { error: "too many for now" });
  if (from && tooOften(`hits from ${from}`, HITS_FROM_ADDRESS)) return many();
  const found = readHits(await smallBody(req, HITS_BODY));
  if (!found?.length) return json(400, { error: "expected {hits: [{t: \"view\", page: \"study\"}, …]}" });
  try {
    if (env.DB) return await keepHits(env.DB, found) ? json(200, { counted: found.length }) : many();
  } catch { /* no table, or a limit of D1 */ }
  return json(503, { error: "not available" });
}

/* ---- Is the site up? ----
   The cron trigger calls this every 10 minutes: it opens our own start page and data/status.json, which says when the data was last
   updated. One row per day: how many checks were good, slow or failed, and how old the data was. */
const SLOW = 3000, GIVE_UP = 10e3; // ms
const OLD = 60; // minutes: the site itself says so from then on
async function lookAtSite() {
  const since = Date.now(), ask = (path) => fetch(`${SITE}${path}?check=${since}`, { signal: AbortSignal.timeout(GIVE_UP) });
  try {
    const [page, run] = await Promise.all([ask(""), ask("data/status.json")]);
    if (!page.ok || !run.ok) return { state: "failed", age: null };
    const at = Date.parse((await run.json()).at), now = Date.now();
    await page.text();
    return { state: now - since > SLOW ? "slow" : "good", age: Number.isNaN(at) ? null : Math.max(0, Math.round((now - at) / 60e3)) };
  } catch { return { state: "failed", age: null }; }
}
// A single request can get lost on the way: only twice in a row counts as failed
async function checkSite() {
  const once = await lookAtSite();
  return once.state === "failed" ? lookAtSite() : once;
}
const keepCheck = (db, { state, age }) => {
  const is = (x) => Number(state === x), known = age !== null;
  return db.prepare(`INSERT INTO checks (day, good, slow, failed, aged, age_sum, age_most, old, last_at, last_state, last_age) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, ?7, ?8, ?9, ?10)
    ON CONFLICT (day) DO UPDATE SET good = good + excluded.good, slow = slow + excluded.slow, failed = failed + excluded.failed, aged = aged + excluded.aged,
      age_sum = age_sum + excluded.age_sum, age_most = MAX(age_most, excluded.age_most), old = old + excluded.old,
      last_at = excluded.last_at, last_state = excluded.last_state, last_age = excluded.last_age`)
    .bind(zurichDay(), is("good"), is("slow"), is("failed"), Number(known), age ?? 0, Number(known && age > OLD), Date.now(), state, age).run();
};
// What is too old also goes on a day without any visit
const cleanAll = (db) => Promise.all([dropOldReports, dropOldMessages, dropOldHits, dropOldLogins].map((drop) => drop(db).catch(() => { /* no table, or a limit of D1: next time */ })));

/* ---- The owner's page (site/admin/dashboard.html) ----
   The key is the secret ADMIN_KEY of this Worker, at least KEY_LEAST characters. It comes only in a header, never in the address, and only
   from our own site (not from localhost). Without the secret these routes answer like any unknown one. After WRONG_MOST wrong keys or
   tokens from one address nothing works from there for 10 minutes, not even the right one.
   The key alone opens nothing: with it a code goes to ADMIN_EMAIL, and only the token that the code gives opens the rest. How codes are
   made, kept and tried: see "Login by email". Their rows stand in the same tables with ADMIN as who, which no account can have (theirs is
   a hash), and both the box of the code and the hash of the token are made with the key: with a new ADMIN_KEY every login here is over and
   the codes of the day are counted anew. If something for the codes is missing, all of this stays closed. */
const KEY_LEAST = 20, WRONG_MOST = 5;
const ADMIN = "admin", ADMIN_EMAIL = "hello@polystudy.ch"; // the only address for these codes: nothing in a request can change it
// Codes a day, and how long a login lasts. These codes aren't part of DAY_MOST["login-code"], so nobody can use them up without the key;
// together they are the 100 mails a day of the sending service
const ADMIN_CODES_A_DAY = 3, ADMIN_DAYS = 30;
const SPAN_MOST = 90; // days
const unknown = (json) => json(404, { error: "unknown path or invalid code" });

// null: it is the owner's key. Otherwise the answer for whoever it is. A try is counted before the key is looked at, so that many at once don't help
async function refused(req, key, json) {
  if (key.length < KEY_LEAST) return json(503, { error: `ADMIN_KEY needs at least ${KEY_LEAST} characters`, why: "short" });
  const who = `admin from ${address(req)}`, [, given] = (req.headers.get("Authorization") || "").match(/^Bearer +(\S.*)$/) || [];
  if (!given) return json(401, { error: "no key", why: "key" });
  if (tooOften(who, WRONG_MOST)) return json(429, { error: "too many wrong keys", why: "often" });
  if (!sameHash(await sha256(given.trim()), await sha256(key))) return json(401, { error: "wrong key", why: "key" });
  calls.delete(who);
  return null;
}

// What is missing for codes and tokens, null if nothing is. Then everything stays closed: the key alone is never enough
const lacks = (env) => (!env.DB ? "db" : loginSecret(env).length < SECRET_LEAST ? "secret" : !senderOf(env) ? "sender" : null);
const adminBox = (env, key) => keyed(env, "admin mailbox", key);
const adminSession = (env, key, token) => keyed(env, "admin session", `${key}|${token}`);

// The same for the token of a login, with the same count of wrong tries. The hash in the database is what "session" is from then on
async function notSignedIn(call, key) {
  const { req, env, json } = call, who = `admin from ${address(req)}`, [, token] = (req.headers.get("Authorization") || "").match(/^Bearer +(\S.*)$/) || [];
  if (!token) return json(401, { error: "not signed in", why: "session" });
  if (tooOften(who, WRONG_MOST)) return json(429, { error: "too many wrong tokens", why: "often" });
  call.session = SESSION.test(token) ? await env.DB.prepare("SELECT session FROM login_sessions WHERE session = ? AND who = ? AND until > ?").bind(await adminSession(env, key, token), ADMIN, zurichDay()).first("session") : null;
  if (!call.session) return json(401, { error: "this login is over", why: "session" });
  calls.delete(who);
  return null;
}

// Whatever comes with the request, the code goes to ADMIN_EMAIL
async function startAdmin({ env, key, json }) {
  const made = await newCode(env, await adminBox(env, key), ADMIN, ADMIN_CODES_A_DAY);
  if (made.why) return json(429, { error: "too many for now", why: made.why });
  return mailCode(env, json, ADMIN_EMAIL, made, ADMIN_MAIL);
}
async function checkAdmin({ req, env, key, json }) {
  const body = await smallBody(req);
  if (!text(body?.code, /^\d{6}$/) || !text(body.ask, TOKEN)) return json(400, { error: "expected {code: 6 digits, ask}", why: "code" });
  const no = await wrongCode({ env, body, json }, await adminBox(env, key), ADMIN);
  if (no) return no;
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT INTO login_sessions (session, who, until) VALUES (?, ?, ?)").bind(await adminSession(env, key, token), ADMIN, daysAgo(-ADMIN_DAYS)).run();
  return json(200, { token, days: ADMIN_DAYS });
}
async function leaveAdmin({ env, session }) {
  await env.DB.prepare("DELETE FROM login_sessions WHERE session = ? AND who = ?").bind(session, ADMIN).run();
  return { out: true };
}

const dayBefore = (day, n) => new Date(Date.parse(day) - n * 24 * 3600e3).toISOString().slice(0, 10);
async function dishTotals(kv) {
  const all = Object.values(JSON.parse((await kv.get("ratings:all")) || "{}")).flatMap((votes) => Object.values(votes));
  return { votes: all.length, stars: all.reduce((a, b) => a + b, 0) };
}
// The numbers of the last "days" days and, per day, those of the same time before. A part that can't be had is null (its table isn't there)
async function summary({ env, url }) {
  const days = Math.min(SPAN_MOST, Math.max(1, Math.round(Number(url.searchParams.get("days"))) || 30));
  const today = zurichDay(), from = dayBefore(today, days - 1), before = dayBefore(today, 2 * days);
  const ask = (sql, ...values) => env.DB.prepare(sql).bind(...values).all().then((r) => r.results, () => null);
  const [perDay, counts, names, errors, checks, last, places, top, reports, messages, since, dishes] = await Promise.all([
    ask("SELECT day, what, SUM(n) AS n FROM hits WHERE day >= ? GROUP BY day, what", before),
    ask("SELECT day, what, n FROM day_counts WHERE day >= ?", before),
    ask("SELECT what, name, SUM(n) AS n FROM hits WHERE day >= ? AND what <> 'error' GROUP BY what, name ORDER BY SUM(n) DESC LIMIT 100", from),
    ask("SELECT name, SUM(n) AS n, MAX(day) AS last FROM hits WHERE day >= ? AND what = 'error' GROUP BY name ORDER BY MAX(day) DESC, SUM(n) DESC LIMIT 8", from),
    ask("SELECT day, good, slow, failed, aged, age_sum, age_most, old FROM checks WHERE day >= ?", before),
    ask("SELECT last_at, last_state, last_age FROM checks ORDER BY day DESC LIMIT 1"),
    ask("SELECT COUNT(*) AS places, SUM(stars) AS stars, SUM(votes) AS votes FROM place_totals"),
    ask("SELECT place, stars, votes FROM place_totals ORDER BY votes DESC LIMIT 5"),
    ask("SELECT place, kind, people FROM place_report_totals WHERE day = ? ORDER BY people DESC, place LIMIT 20", today),
    ask("SELECT CASE state WHEN ? THEN 'new' WHEN ? THEN 'done' ELSE state END AS state, COUNT(*) AS n FROM feedback GROUP BY 1", SPAM.new, SPAM.done),
    ask("SELECT (SELECT MIN(day) FROM hits) AS hits, (SELECT MIN(day) FROM day_counts) AS counts, (SELECT MIN(day) FROM checks) AS checks"),
    dishTotals(env.FAVS).catch(() => null),
  ]);
  return { today, days, perDay, counts, names, errors, checks, last: last?.[0] ?? null, places: places?.[0] ?? null, top, reports, messages, since: since?.[0] ?? null, dishes, hitsMost: DAY_MOST.hits };
}

const PAGE = 50; // messages at once
async function messagesPage({ env, url }) {
  const [state, kind, before] = ["state", "kind", "before"].map((k) => url.searchParams.get(k) || null);
  if (![null, "new", "done"].includes(state) || ![null, ...MESSAGE_KINDS].includes(kind) || (before && !/^\d{1,15}$/.test(before))) return null;
  const found = await inbox.list(env.DB, { state, kind, before: before && Number(before), most: PAGE + 1 });
  return { messages: found.slice(0, PAGE), more: found.length > PAGE };
}
const CHANGE = {
  done: (db, { id }) => inbox.mark(db, id, "done"),
  new: (db, { id }) => inbox.mark(db, id, "new"),
  delete: (db, { id }) => inbox.remove(db, id),
  deleteFrom: (db, { email }) => inbox.removeFrom(db, email),
};
async function changeMessages({ env, req }) {
  const body = await smallBody(req), what = typeof body?.do === "string" && Object.hasOwn(CHANGE, body.do) ? body.do : null;
  if (!what || !(what === "deleteFrom" ? typeof body.email === "string" && EMAIL.test(body.email) : Number.isSafeInteger(body.id))) return null;
  return { changed: await CHANGE[what](env.DB, body) };
}

const WITH_KEY = { "/admin/start": { POST: startAdmin }, "/admin/check": { POST: checkAdmin } };
const WITH_TOKEN = { "/admin/out": { POST: leaveAdmin }, "/admin/summary": { GET: summary }, "/admin/feedback": { GET: messagesPage, POST: changeMessages } };
async function admin(req, env, url, json) {
  const key = (env.ADMIN_KEY || "").trim(), path = url.pathname, isStart = Object.hasOwn(WITH_KEY, path);
  const route = isStart ? WITH_KEY[path] : Object.hasOwn(WITH_TOKEN, path) ? WITH_TOKEN[path] : null;
  if (!key || !route) return unknown(json);
  const lack = lacks(env), why = lack === "sender" && path === "/admin/out" ? null : lack; // signing out needs no mail
  const call = { req, env, url, key, json }, closed = () => json(503, { error: "not available", why });
  try {
    if (!isStart && why) return closed(); // without them no token can be looked up
    const no = isStart ? await refused(req, key, json) : await notSignedIn(call, key);
    if (no) return no;
    if (!Object.hasOwn(route, req.method)) return json(405, { error: "method not allowed" });
    if (why) return closed();
    const answer = await route[req.method](call);
    if (answer instanceof Response) return answer;
    return answer ? json(200, answer) : json(400, { error: "can't be read" });
  } catch { /* no table, or a limit of D1 */ }
  return json(503, { error: "not available", why: "db" });
}

/* ---- Login by email ----
   Type an email address, get a code of 6 digits, type it: logged in, no password. An account only leads a device to its sync code; the
   favourites themselves stay under that code, and the code goes on working without any login.
   It is on only with the secret LOGIN_SECRET (at least SECRET_LEAST characters; never change it: every account hangs on it), a sending
   service (SENDERS, chosen with the variable LOGIN_SENDER) and the tables. See README, "Email login".
   What is kept: no email address. An account is an HMAC of it with LOGIN_SECRET, so whoever reads the tables can't try out addresses.
   Of a code there is only an HMAC together with the address and with "ask", a random number that only the browser that asked for the code
   has: nobody else can type codes for it, or use up its tries. Of a session there is only the SHA-256. Nothing is logged.
   Against guessing: each try is counted in the database, in one step, before the code is looked at, so that many at once don't help.
   Whether an address has an account is only looked up once its code was right: nothing before that can give it away. */

// ==== THE SENDING SERVICE: the only place that sends a mail. One entry here, and its name in the Worker's variable LOGIN_SENDER.
// mail is { to, subject, text, html }. It must throw when the service doesn't take the mail, and never log or keep it. See README, "Email login" ====
const SENDERS = {
  // Only for the tests: the mail goes into a list that they give to the Worker. At Cloudflare there is no such list, so it can't be chosen
  test: async (env, mail) => { env.TEST_MAILS.push(mail); },
  // Resend. MAIL_KEY is its key, MAIL_FROM the sender's address. It refuses requests without a User-Agent, and Workers don't send one by themselves
  mail: async (env, { to, subject, text, html }) => {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${env.MAIL_KEY}`, "Content-Type": "application/json", "User-Agent": "login-mail/1.0" },
      body: JSON.stringify({ from: env.MAIL_FROM, to, subject, text, html }),
    });
    if (!res.ok) throw new Error("not sent"); // without the answer: the address can be in it
  },
};
function senderOf(env) {
  const name = env.LOGIN_SENDER || "none"; // none: the login is off
  return Object.hasOwn(SENDERS, name) && (name !== "test" || Array.isArray(env.TEST_MAILS)) ? SENDERS[name] : null;
}
// The design of a mail, light and dark. Mail apps without HTML show its text instead
const mailHtml = ({ title, preview, head, where, note }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">
<title>${title}</title>
<style>
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .bg { background-color: #0e1311 !important; }
  .card { background-color: #161d1a !important; border-color: #2e3b35 !important; }
  .codebox { background-color: #1b3a2a !important; border-color: #63b583 !important; }
  .strong { color: #eef3f0 !important; }
  .soft { color: #9fada6 !important; }
  .green { color: #63b583 !important; }
}
</style>
</head>
<body class="bg" style="margin:0;padding:0;background-color:#f3f6f4;">
<div style="display:none;max-height:0;overflow:hidden;">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bg" bgcolor="#f3f6f4" style="background-color:#f3f6f4;font-family:Nunito,'Segoe UI',Helvetica,Arial,sans-serif;">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">

<tr><td align="center" class="card" bgcolor="#ffffff" style="background-color:#ffffff;border:1px solid #d5dfd9;border-radius:20px;padding:32px 20px 28px;">
<div class="strong" style="font-size:22px;line-height:28px;font-weight:700;color:#14201a;">${head}</div>
<div class="soft" style="font-size:15px;line-height:22px;color:#596961;margin-top:6px;">${where}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px;">
<tr><td align="center" class="codebox" bgcolor="#e6f3eb" style="background-color:#e6f3eb;border:2px solid #237a4b;border-radius:16px;padding:22px 8px;">
<span class="strong" style="font-family:Menlo,Consolas,'Courier New',monospace;font-size:46px;line-height:52px;font-weight:700;letter-spacing:6px;margin-right:-6px;color:#14201a;white-space:nowrap;-webkit-user-select:all;user-select:all;">{code}</span>
</td></tr></table>
<div class="strong" style="font-size:15px;line-height:22px;font-weight:700;color:#14201a;margin-top:18px;">Works once, for 10 minutes</div>
<div class="soft" style="font-size:13px;line-height:20px;color:#596961;margin-top:14px;">${note}</div>
</td></tr>

<tr><td height="16" style="height:16px;font-size:0;line-height:0;">&nbsp;</td></tr>

<tr><td style="padding:4px 8px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>
<td width="44" valign="top"><a href="https://polystudy.ch/" target="_blank"><img src="https://polystudy.ch/apple-touch-icon.png" width="44" height="44" alt="" style="display:block;border:0;border-radius:22px;"></a></td>
<td valign="top" style="padding-left:14px;">
<div class="strong" style="font-size:18px;line-height:22px;font-weight:700;color:#14201a;">Poly<span class="green" style="color:#237a4b;">Study</span></div>
<div class="soft" style="font-size:13px;line-height:18px;color:#596961;">Study places, rooms and mensas in Zurich</div>
<div style="font-size:13px;line-height:18px;margin-top:6px;"><a href="https://polystudy.ch/" target="_blank" class="green" style="color:#237a4b;font-weight:700;text-decoration:none;">polystudy.ch</a><span class="soft" style="color:#596961;">&nbsp; &middot; &nbsp;</span><a href="mailto:hello@polystudy.ch" class="green" style="color:#237a4b;font-weight:700;text-decoration:none;">hello@polystudy.ch</a></div>
<div class="soft" style="font-size:11px;line-height:16px;color:#596961;margin-top:8px;">Independent student project. Not affiliated with ETH Zurich or UZH.</div>
</td></tr></table>
</td></tr>

</table>
</td></tr></table>
</body>
</html>
`;
const MAIL = {
  subject: "Your code for PolyStudy", // without the code: a subject also shows on a locked phone
  text: "Your code is {code}\n\nType it on the page where you asked for it. It works once, for 10 minutes. Never tell it to anybody.\n\n"
    + "You didn't ask for a code? Then somebody typed your address. You can ignore this mail: without the code nobody gets in.\n\n"
    + "PolyStudy is not affiliated with ETH Zurich or UZH.\n\nhttps://polystudy.ch/\n",
  html: mailHtml({
    title: "Your code for PolyStudy", preview: "Use it to log in on PolyStudy. It works once, for 10 minutes, on the page where you asked for it.",
    head: "Your login code", where: "Type or paste it into PolyStudy.",
    note: "Never tell this code to anybody. You didn&rsquo;t ask for it? Then you can ignore this email: without the code nobody gets in.",
  }),
};
// For the owner's page
const ADMIN_MAIL = {
  subject: "Your PolyStudy dashboard code",
  text: "Your dashboard code is {code}\n\nType it on the dashboard, where you asked for it. It works once, for 10 minutes. Never tell it to anybody.\n\n"
    + "You didn't ask for it? Then somebody has your admin key: change ADMIN_KEY in Cloudflare now.\n\n"
    + "PolyStudy is not affiliated with ETH Zurich or UZH.\n\nhttps://polystudy.ch/\n",
  html: mailHtml({
    title: "Your PolyStudy dashboard code", preview: "Use it to open the dashboard. It works once, for 10 minutes, on the page where you asked for it.",
    head: "Your dashboard code", where: "Type or paste it into the dashboard.",
    note: "Never tell this code to anybody. You didn&rsquo;t ask for it? Then somebody has your admin key: change ADMIN_KEY in Cloudflare now.",
  }),
};
const sendCode = (env, email, code, mail) => {
  const text = mail.text.replace("{code}", code), html = mail.html.replace("{code}", code);
  return senderOf(env)(env, { to: email, subject: mail.subject, text, html });
};
// ==== end of the sending service ====

const SECRET_LEAST = 32; // characters
const CODE_FOR = 10 * 60e3, CODE_AGAIN = 60e3; // ms: how long a code works, and how long until the next one can be sent
const CODE_TRIES = 5, CODES_A_DAY = 5; // per code, per mailbox
const CODES_FROM_ADDRESS = 10, TRIES_FROM_ADDRESS = 60; // in 10 minutes: codes asked for, codes typed
const SESSION_DAYS = 365, ACCOUNT_DAYS = TTL / (24 * 3600);
const SESSION = /^[0-9a-f]{64}$/;

const loginSecret = (env) => (typeof env.LOGIN_SECRET === "string" ? env.LOGIN_SECRET.trim() : "");
const canLogin = (env) => !!env.DB && loginSecret(env).length >= SECRET_LEAST && !!senderOf(env);
// what: so that the hash of one thing is never good for another
async function keyed(env, what, value) {
  const bytes = (x) => new TextEncoder().encode(x);
  const key = await crypto.subtle.importKey("raw", bytes(loginSecret(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes(`${what}|${value}`)));
}
// Every code as likely as any other: numbers above the last full million are thrown away
function sixDigits() {
  const most = Math.floor(2 ** 32 / 1e6) * 1e6;
  let n;
  do [n] = crypto.getRandomValues(new Uint32Array(1)); while (n >= most);
  return String(n % 1e6).padStart(6, "0");
}
// The address as it is hashed AND as the mail is sent to: the same text, so that no odd letter leads to somebody else's account
function readEmail(email) {
  const clean = typeof email === "string" ? cleanText(email).toLowerCase() : "";
  return clean.length <= EMAIL_MOST && EMAIL.test(clean) ? clean : null;
}
// kim+1@… and kim+2@… arrive in the same mailbox, at Gmail k.im@… too: the limits count for all of them together
function mailbox(email) {
  const at = email.lastIndexOf("@"), domain = email.slice(at + 1), name = email.slice(0, at).split("+")[0];
  return /^(gmail|googlemail)\.com$/.test(domain) ? `${name.replaceAll(".", "")}@gmail.com` : `${name}@${domain}`;
}
// Whoever has IPv6 has a whole network of addresses: only its first half counts
const network = (req) => address(req).split("::")[0].split(":").slice(0, 4).join(":").replace(/(:0)+$/, "");

/* The account's sync code. Those made here have four words instead of two (blueotter-shyfox-4821): longer to type, but nobody has to */
const CODE_WORDS = [
  "blue green red gold black white quiet happy brave calm swift lucky sunny misty cosy fresh wild proud kind bold rapid shy snowy windy early late tiny giant noble polar warm quick".split(" "),
  "tiger otter panda fox koala lynx heron eagle owl ibex zebra llama gecko raven whale bison crane moose swan wolf yak seal mole hare deer goat duck robin camel stork trout horse".split(" "),
];
function newSync() {
  const r = crypto.getRandomValues(new Uint32Array(5)), word = (i) => CODE_WORDS[i % 2][r[i] % 32];
  return `${word(0)}${word(1)}-${word(2)}${word(3)}-${String(r[4] % 10000).padStart(4, "0")}`;
}
// A deleted sync code stays blocked: another device that still has it would otherwise put its copy back online at once. See /favs below
const GONE = JSON.stringify({ gone: true });
const isGone = async (kv, sync) => (await kv.get(`favs:${sync}`)) === GONE;
async function block(kv, sync) {
  await kv.put(`favs:${sync}`, GONE, { expirationTtl: TTL }).catch(() => kv.delete(`favs:${sync}`)); // no more writing today: at least deleted
  await kv.delete(`hist:${sync}`);
}
const usable = async (kv, sync) => (typeof sync === "string" && CODE.test(sync) && !await isGone(kv, sync) ? sync : null);

const dropOldLogins = (db) => cleanDaily("logins", (day) => db.batch([
  db.prepare("DELETE FROM login_codes WHERE day < ? AND until < ?").bind(day, Date.now()),
  db.prepare("DELETE FROM login_sessions WHERE until <= ?").bind(day),
  db.prepare("DELETE FROM login_accounts WHERE used <= ?").bind(daysAgo(ACCOUNT_DAYS)),
]));
const takesLogins = (env) => (canLogin(env) ? dropOldLogins(env.DB).then(() => true, () => false) : Promise.resolve(false));

// One more for everybody together today, in one step. null: the day is full
const takeOne = (db, what) => db.prepare("INSERT INTO day_counts (day, what, n) VALUES (?1, ?2, 1) ON CONFLICT (day, what) DO UPDATE SET n = n + 1 WHERE n < ?3 RETURNING n")
  .bind(zurichDay(), what, DAY_MOST[what]).first("n");
// The new code takes the place of the old one, in one step, unless one was sent a moment ago or enough were sent today
const NEW_CODE = `INSERT INTO login_codes (box, who, ask, code, until, tries, sent_at, day, sent) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7, 1)
  ON CONFLICT (box) DO UPDATE SET who = excluded.who, ask = excluded.ask, code = excluded.code, until = excluded.until, tries = 0, sent_at = excluded.sent_at,
    day = excluded.day, sent = CASE WHEN day = excluded.day THEN sent + 1 ELSE 1 END
  WHERE sent_at <= excluded.sent_at - ?8 AND (day <> excluded.day OR sent < ?9) RETURNING sent`;
const codeHash = (env, who, asked, code) => keyed(env, "code", `${who}|${asked}|${code}`);

// A code for this mailbox: { ask, code }, or { why } if one was sent a moment ago ("wait") or enough were sent today ("mailbox")
async function newCode(env, box, who, most) {
  const code = sixDigits(), ask = newToken(), asked = await sha256(ask), now = Date.now(), day = zurichDay(now);
  const kept = await env.DB.prepare(NEW_CODE).bind(box, who, asked, await codeHash(env, who, asked, code), now + CODE_FOR, now, day, CODE_AGAIN, most).first("sent");
  if (kept) return { ask, code };
  const last = await env.DB.prepare("SELECT day, sent FROM login_codes WHERE box = ?").bind(box).first();
  return { why: last?.day === day && last.sent >= most ? "mailbox" : "wait" };
}
async function mailCode(env, json, to, { ask, code }, mail) {
  try { await sendCode(env, to, code, mail); } catch { return json(502, { error: "the mail could not be sent", why: "send" }); }
  return json(200, { sent: true, ask, again: CODE_AGAIN / 1000, works: CODE_FOR / 1000 }); // seconds. The same for everybody, account or not
}

async function startLogin({ env, req, body, json }) {
  const many = (why) => json(429, { error: "too many for now", why }), db = env.DB, from = network(req);
  if (from && tooOften(`login codes from ${from}`, CODES_FROM_ADDRESS)) return many("often");
  const email = readEmail(body.email);
  if (!email) return json(400, { error: "expected {email}", why: "email" });
  if (await dayIsFull(db, "login-code")) return many("today");
  const box = await keyed(env, "mailbox", mailbox(email)), who = await keyed(env, "account", email);
  const made = await newCode(env, box, who, CODES_A_DAY);
  if (made.why) return many(made.why);
  if (!await takeOne(db, "login-code")) return many("today");
  return mailCode(env, json, email, made, MAIL);
}

// The code was right: the account of this address, made now if there is none, and a new session
async function openSession({ env, body }, who) {
  const db = env.DB, day = zurichDay(), token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const has = await db.prepare("SELECT sync FROM login_accounts WHERE who = ?").bind(who).first("sync");
  const sync = await usable(env.FAVS, has) ?? await usable(env.FAVS, body.sync) ?? newSync();
  await db.batch([
    db.prepare("INSERT INTO login_accounts (who, sync, made, used) VALUES (?1, ?2, ?3, ?3) ON CONFLICT (who) DO UPDATE SET sync = excluded.sync, used = excluded.used").bind(who, sync, day),
    db.prepare("INSERT INTO login_sessions (session, who, until) VALUES (?, ?, ?)").bind(await sha256(token), who, daysAgo(-SESSION_DAYS)),
  ]);
  return { token, sync, isNew: !has };
}
// One try at the code of this mailbox. null: it was right, and is used up now. Otherwise the answer
async function wrongCode({ env, body, json }, box, who) {
  const tries = () => json(429, { error: "too many wrong codes", why: "tries" }), expired = () => json(410, { error: "this code doesn't work any more", why: "expired" });
  const db = env.DB, asked = await sha256(body.ask), now = Date.now(), typed = await codeHash(env, who, asked, body.code);
  const row = await db.prepare("UPDATE login_codes SET tries = tries + 1 WHERE box = ? AND ask = ? AND until > ? AND tries < ? RETURNING code, tries").bind(box, asked, now, CODE_TRIES).first();
  if (!row) {
    const left = await db.prepare("SELECT tries FROM login_codes WHERE box = ? AND ask = ? AND until > ?").bind(box, asked, now).first("tries");
    return left === null ? expired() : tries();
  }
  if (!sameHash(row.code, typed)) return row.tries >= CODE_TRIES ? tries() : json(401, { error: "wrong code", why: "wrong", left: CODE_TRIES - row.tries });
  // Used up, in one step: of two at the same time only one gets in
  const mine = await db.prepare("UPDATE login_codes SET code = '', until = 0 WHERE box = ? AND ask = ? AND code = ? AND until > ? RETURNING box").bind(box, asked, typed, now).first("box");
  return mine ? null : expired();
}
async function checkLogin(call) {
  const { env, req, body, json } = call, from = network(req), email = readEmail(body.email);
  if (from && tooOften(`login tries from ${from}`, TRIES_FROM_ADDRESS)) return json(429, { error: "too many for now", why: "often" });
  if (!email || !text(body.code, /^\d{6}$/) || !text(body.ask, TOKEN)) return json(400, { error: "expected {email, code: 6 digits, ask, sync?}", why: "code" });
  const box = await keyed(env, "mailbox", mailbox(email)), who = await keyed(env, "account", email);
  return await wrongCode(call, box, who) ?? json(200, await openSession(call, who));
}

// Who is logged in with the header "Authorization: Bearer <token>": { session, who, sync, used }, or null
async function sessionOf(env, req) {
  const [, token] = (req.headers.get("Authorization") || "").match(/^Bearer +(\S+)$/) || [];
  if (!SESSION.test(token || "")) return null;
  return env.DB.prepare("SELECT session, who, sync, used FROM login_sessions JOIN login_accounts USING (who) WHERE session = ? AND until > ?").bind(await sha256(token), zurichDay()).first();
}
const withSession = (route) => async (call) => {
  const me = await sessionOf(call.env, call.req);
  return me ? route(call, me) : call.json(401, { error: "not logged in", why: "session" });
};

async function whoAmI({ env, json }, { who, sync: has, used }) {
  const sync = await usable(env.FAVS, has) ?? newSync(), day = zurichDay(); // another account with the same sync code may have deleted it
  if (sync !== has || used !== day) await env.DB.prepare("UPDATE login_accounts SET sync = ?, used = ? WHERE who = ?").bind(sync, day, who).run();
  return json(200, { sync });
}
// {everywhere: true}: a device was lost, for example. It still knows the sync code, so the list moves to a new one and the old one is blocked.
// The new copy first, the database next (the one that can be full), the old copy last: whatever fails, nothing is lost
async function logoutEverywhere({ env, json }, { who, sync: old }) {
  const kv = env.FAVS, sync = newSync(), parts = ["favs", "hist"];
  try {
    if (!await isGone(kv, old)) for (const part of parts) {
      const value = await kv.get(`${part}:${old}`);
      if (value) await kv.put(`${part}:${sync}`, value, { expirationTtl: TTL });
    }
    await env.DB.batch([
      env.DB.prepare("UPDATE login_accounts SET sync = ? WHERE who = ?").bind(sync, who),
      env.DB.prepare("DELETE FROM login_sessions WHERE who = ?").bind(who),
    ]);
  } catch (e) {
    await Promise.all(parts.map((part) => kv.delete(`${part}:${sync}`))); // a copy that nobody knows of
    throw e;
  }
  await block(kv, old);
  return json(200, { out: true });
}
async function logout(call) {
  if (call.body.everywhere === true) return withSession(logoutEverywhere)(call);
  const me = await sessionOf(call.env, call.req);
  if (me) await call.env.DB.prepare("DELETE FROM login_sessions WHERE session = ?").bind(me.session).run();
  return call.json(200, { out: true });
}
// {synced: true}: also what is saved under the sync code, for every device that uses it
async function deleteAccount({ env, body, json }, { who, sync }) {
  if (typeof body.synced !== "boolean") return json(400, { error: "expected {synced: true or false}" });
  if (body.synced) await block(env.FAVS, sync);
  await env.DB.batch(["login_accounts", "login_sessions", "login_codes"].map((table) => env.DB.prepare(`DELETE FROM ${table} WHERE who = ?`).bind(who)));
  return json(200, { deleted: true });
}

const LOGIN_ROUTES = {
  "/login/start": { POST: startLogin }, "/login/check": { POST: checkLogin }, "/login/out": { POST: logout },
  "/login/me": { GET: withSession(whoAmI) }, "/login/account": { DELETE: withSession(deleteAccount) },
};
async function login(req, env, path, json) {
  const route = Object.hasOwn(LOGIN_ROUTES, path) ? LOGIN_ROUTES[path] : null;
  if (!route) return unknown(json);
  if (!Object.hasOwn(route, req.method)) return json(405, { error: "method not allowed" });
  if (!canLogin(env)) return json(503, { error: "not available" });
  const body = await smallBody(req);
  if (!body) return json(400, { error: "expected a small JSON object" });
  try { return await route[req.method]({ req, env, body, json }); } catch { /* no tables, or a limit of D1 or KV */ }
  return json(503, { error: "not available" });
}

// Goes out with GET /ratings: what is on, and its data, so that the site has to ask only once
async function extras(env) {
  const { DB } = env, [now, messages, counting, logins] = DB ? await Promise.all([allPlaces(DB).catch(() => null), takesMessages(DB), countsHits(DB), takesLogins(env)]) : [null, false, false, false];
  return { features: { places: !!now, feedback: messages, hits: counting, login: logins }, ...(now && { places: now }) };
}

export default {
  sameHash, inbox, // for their tests (scripts/test_buddy.mjs, test_feedback.mjs)
  async fetch(req, env) {
    const url = new URL(req.url), isBuddy = url.pathname.startsWith("/buddy/"), isAdmin = url.pathname.startsWith("/admin/"), isLogin = url.pathname.startsWith("/login/");
    const origin = req.headers.get("Origin") || "";
    const allowed = ORIGINS.includes(origin) || (!isAdmin && /^http:\/\/localhost(:\d+)?$/.test(origin));
    const cors = allowed ? {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": isBuddy || isLogin ? "GET, POST, DELETE" : "GET, PUT, POST",
      "Access-Control-Allow-Headers": isAdmin || isLogin ? "Content-Type, Authorization" : "Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    } : {};
    const json = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });

    if (req.method === "OPTIONS") return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    if (!allowed && (origin || !FOR_PHONES.test(url.pathname))) return json(403, { error: "origin not allowed" });
    if (isBuddy) return buddy(req, env, url, json);
    if (/^\/places(\/|$)/.test(url.pathname)) return places(req, env, url.pathname, json);
    if (url.pathname === "/feedback") return feedback(req, env, json);
    if (url.pathname === "/hits") return hits(req, env, json);
    if (isAdmin) return admin(req, env, url, json);
    if (isLogin) return login(req, env, url.pathname, json);

    if (new URL(req.url).pathname === "/ratings") {
      const all = JSON.parse((await env.FAVS.get("ratings:all")) || "{}");
      if (req.method === "GET") {
        const ratings = {};
        for (const [k, votes] of Object.entries(all)) { const a = avg(votes); if (a) ratings[k] = a; }
        return json(200, { ratings, ...await extras(env) });
      }
      if (req.method !== "POST") return json(405, { error: "method not allowed" });
      const text = await req.text();
      if (text.length > 2000) return json(413, { error: "too large" });
      let body;
      try { body = JSON.parse(text); } catch { return json(400, { error: "not JSON" }); }
      const { device, key: dish, r } = body || {};
      if (!DEVICE.test(device || "") || !str(dish) || !dish || !Number.isInteger(r) || r < 0 || r > 5) return json(400, { error: "expected {device, key, r: 0–5}" });
      const votes = all[dish] || {}, isNew = r > 0 && votes[device] !== r;
      if (r === 0) delete votes[device];
      else if (votes[device] || Object.keys(votes).length < MAX_VOTES) votes[device] = r;
      if (Object.keys(votes).length) all[dish] = votes; else delete all[dish];
      const keys = Object.keys(all);
      if (keys.length > MAX_DISHES) for (const k of keys.slice(0, keys.length - MAX_DISHES)) if (k !== dish) delete all[k];
      await env.FAVS.put("ratings:all", JSON.stringify(all));
      if (isNew && env.DB) await countOne(env.DB, "dish-rate").run().catch(() => { /* no table, or a limit of D1: only the owner's page misses it */ });
      return json(200, { rating: all[dish] ? avg(all[dish]) : null });
    }

    const m = new URL(req.url).pathname.match(/^\/favs\/([^/]+)(\/history)?$/);
    if (!m || !CODE.test(m[1])) return unknown(json);
    const key = `favs:${m[1]}`, histKey = `hist:${m[1]}`, gone = () => json(410, { error: "this sync code was deleted" }); // see "Login by email"

    if (m[2]) {
      if (req.method !== "GET") return json(405, { error: "method not allowed" });
      const v = await env.FAVS.get(histKey);
      return json(200, { versions: v ? JSON.parse(v) : [] });
    }

    if (req.method === "GET") {
      const v = await env.FAVS.get(key);
      if (v === GONE) return gone();
      const value = v ? JSON.parse(v) : { favs: [], updated: 0 };
      return json(200, { ...value, likes: value.likes || { d: {}, at: {} } });
    }

    if (req.method === "PUT") {
      const text = await req.text();
      if (text.length > MAX_BODY) return json(413, { error: "too large" });
      let body;
      try { body = JSON.parse(text); } catch { return json(400, { error: "not JSON" }); }
      const favs = body?.favs, updated = body?.updated;
      const valid = Array.isArray(favs) && favs.length <= MAX_FAVS && Number.isFinite(updated) && updated > 0
        && favs.every((f) => typeof f === "string" && f.length <= MAX_LEN && /^(space|room):/.test(f));
      if (!valid) return json(400, { error: "expected {favs: [\"space:…\" | \"room:…\"], updated: <ms>}" });
      const likes = body.likes;
      if (likes !== undefined && !validLikes(likes)) return json(400, { error: "expected likes: {d: {key: {name, r?, fav?}}, at: {…}}" });
      // the list being replaced goes into the history, if this changes it
      const was = await env.FAVS.get(key), old = JSON.parse(was || "null");
      if (was === GONE) return gone();
      const value = { favs: [...new Set(favs)], updated, likes: likes ?? old?.likes ?? { d: {}, at: {} } };
      const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
      if (old?.updated && !same(old.favs, value.favs)) {
        const hist = JSON.parse((await env.FAVS.get(histKey)) || "[]");
        await env.FAVS.put(histKey, JSON.stringify([{ favs: old.favs, updated: old.updated }, ...hist].slice(0, VERSIONS)), { expirationTtl: TTL });
      }
      await env.FAVS.put(key, JSON.stringify(value), { expirationTtl: TTL });
      return json(200, value);
    }

    return json(405, { error: "method not allowed" });
  },
  // The cron trigger, every 10 minutes. Nothing calls it without one
  async scheduled(_event, env) {
    if (!env.DB) return;
    await keepCheck(env.DB, await checkSite());
    await cleanAll(env.DB);
  },
};
