// Favourites sync for the room finder: a Cloudflare Worker with one KV namespace (bound as FAVS).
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
//
// Only the website may call it from a browser (CORS); entries expire after ~13 months without a change.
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

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
    const cors = allowed ? {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, PUT, POST",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      Vary: "Origin",
    } : {};
    const json = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
    });

    if (req.method === "OPTIONS") return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    if (!allowed) return json(403, { error: "origin not allowed" });

    if (new URL(req.url).pathname === "/ratings") {
      const all = JSON.parse((await env.FAVS.get("ratings:all")) || "{}");
      if (req.method === "GET") {
        const ratings = {};
        for (const [k, votes] of Object.entries(all)) { const a = avg(votes); if (a) ratings[k] = a; }
        return json(200, { ratings });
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
