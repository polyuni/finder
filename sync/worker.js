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
// The answer of GET /ratings also says what else this Worker can do, {"features": {"places": true}}, and carries what GET /places says. An
// older Worker has no "features": the site then hides all of that.
//
// Ratings and reports of places (needs the database). A place is "space:<title>" or "room:<title>", as in the favourites:
//   GET  /places         → {"day": "2026-12-24", "ratings": {place: [average, count]}, "reports": {place: {"closed": 3}}}
//   POST /places/rate    ← {"device", "place", "stars": 0–5}      → {"rating": [average, count] | null} (0 removes it; study places only)
//   POST /places/report  ← {"device", "place", "kind": "closed"}  → {"day", "reports": {"closed": 3}} (null takes it back)
// Reports are only sent out as numbers, and only from 2 on. How it is kept, and for how long: see "Places" below.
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

const ORIGINS = ["https://polyuni.github.io"]; // the site (http://localhost:<port> is allowed for testing)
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
async function smallBody(req) {
  if (Number(req.headers.get("Content-Length")) > MAX_SMALL) return null;
  const text = await req.text();
  if (text.length > MAX_SMALL) return null;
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
const zurichDay = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(Date.now());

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
const DAY_MOST = { "place-rate": 2000, "place-report": 1000 };
const dayIsFull = async (db, what) => ((await db.prepare("SELECT n FROM day_counts WHERE day = ? AND what = ?").bind(zurichDay(), what).first("n")) ?? 0) >= DAY_MOST[what];
const countOne = (db, what) => db.prepare("INSERT INTO day_counts (day, what, n) VALUES (?, ?, 1) ON CONFLICT (day, what) DO UPDATE SET n = n + 1").bind(zurichDay(), what);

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
const FROM_DEVICE = 30, FROM_ADDRESS = 120; // in 10 minutes; a whole lecture hall can share one address

const average = (row) => (row ? [Math.round(row.stars / row.votes * 10) / 10, row.votes] : null);
const enough = (rows) => Object.fromEntries(rows.filter((r) => r.people >= ENOUGH).map((r) => [r.kind, r.people]));

let cleaned = ""; // the day on which this Worker last deleted older reports
async function dropOldReports(db, day) {
  if (cleaned === day) return;
  await db.batch(["place_reports", "place_report_totals"].map((table) => db.prepare(`DELETE FROM ${table} WHERE day < ?`).bind(day)));
  cleaned = day;
}

async function allPlaces(db) {
  const day = zurichDay();
  await dropOldReports(db, day).catch(() => { /* nothing can be written any more today: older days aren't sent out anyway */ });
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

// Goes out with GET /ratings: what is on, and its data, so that the site has to ask only once
async function extras(env) {
  const now = env.DB ? await allPlaces(env.DB).catch(() => null) : null;
  return { features: { places: !!now }, ...(now && { places: now }) };
}

export default {
  sameHash, // for its test (scripts/test_buddy.mjs)
  async fetch(req, env) {
    const url = new URL(req.url), isBuddy = url.pathname.startsWith("/buddy/");
    const origin = req.headers.get("Origin") || "";
    const allowed = ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
    const cors = allowed ? {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": isBuddy ? "GET, POST, DELETE" : "GET, PUT, POST",
      "Access-Control-Allow-Headers": "Content-Type",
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
      const votes = all[dish] || {};
      if (r === 0) delete votes[device];
      else if (votes[device] || Object.keys(votes).length < MAX_VOTES) votes[device] = r;
      if (Object.keys(votes).length) all[dish] = votes; else delete all[dish];
      const keys = Object.keys(all);
      if (keys.length > MAX_DISHES) for (const k of keys.slice(0, keys.length - MAX_DISHES)) if (k !== dish) delete all[k];
      await env.FAVS.put("ratings:all", JSON.stringify(all));
      return json(200, { rating: all[dish] ? avg(all[dish]) : null });
    }

    const m = new URL(req.url).pathname.match(/^\/favs\/([^/]+)(\/history)?$/);
    if (!m || !CODE.test(m[1])) return json(404, { error: "unknown path or invalid code" });
    const key = `favs:${m[1]}`, histKey = `hist:${m[1]}`;

    if (m[2]) {
      if (req.method !== "GET") return json(405, { error: "method not allowed" });
      const v = await env.FAVS.get(histKey);
      return json(200, { versions: v ? JSON.parse(v) : [] });
    }

    if (req.method === "GET") {
      const v = await env.FAVS.get(key);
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
      const old = JSON.parse((await env.FAVS.get(key)) || "null");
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
};
