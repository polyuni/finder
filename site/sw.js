// Offline mode (README): the site opens without a connection and with a bad one, also the pages nobody opened yet.
//   - the site itself (pages, code, one language, pictures, the 3D map): each version in a copy of its own, see "Versions". A page
//     always comes out of the newest complete one, and its files out of the same one
//   - data/*: from the network, but it has only a moment: then the copy is shown, see "Data"
//   - photos of the study places, dishes and food trucks, from ETH's, the mensas' and Craftplaces' servers: the saved copy
//     at once, see "Photos"
// Nothing else of other sites: the sync service is left alone. js/offline/keep.js says what this person needs (the messages below).
const APP = "rf-app-", DATA = "rf-data", STATE = "rf-state", PHOTOS = "rf-photos-";
const BEFORE = "rf-v1"; // what the site kept until December 2026: only used until a complete version is there
const HOME = new URL("./", location.href).href; // https://polyuni.github.io/finder/
const NOT_KEPT = /^(admin\/|img\/tour\/|wifi-test|buddy-setup|sw\.js|offline\.json|robots\.txt)/;

const limit = (ms) => AbortSignal.timeout?.(ms); // iOS 15 doesn't have it
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const inTime = (promise, ms) => Promise.race([promise, pause(ms).then(() => { throw new Error("late"); })]);
let stopped = false; // "Delete everything on this device": from then on nothing is kept any more

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const ours = [APP, DATA, STATE, PHOTOS, BEFORE];
  for (const name of await caches.keys()) if (name.startsWith("rf-") && !ours.some((x) => name.startsWith(x))) await caches.delete(name);
  await self.clients.claim();
})()));

/* ---- Versions ----
   offline.json (scripts/offline_list.py, made when the site is published) names every file of a version with its hash. A version is
   loaded into the copy rf-app-<version>, file by file, so one that broke off goes on from there. It counts only once READY is in it,
   the last thing that is saved. Until then the version before it is used, which stays complete. */
const LIST = `${HOME}offline.json`, READY = `${HOME}ready`, WANT = `${HOME}want`;
const FILE_WAIT = 120e3, AT_ONCE = 4;
const asJson = (x) => new Response(JSON.stringify(x), { headers: { "Content-Type": "application/json" } });
const jsonOf = async (copy, address) => (await copy.match(address))?.json();

// The newest complete version: { name, copy, list, at }, or null
let known = null;
async function findNewest() {
  let best = null;
  for (const name of await caches.keys()) {
    if (!name.startsWith(APP)) continue;
    const copy = await caches.open(name), ready = await jsonOf(copy, READY);
    if (ready && !(best?.at >= ready.at)) best = { name, copy, at: ready.at, list: await jsonOf(copy, LIST) };
  }
  if (!best) known = null; // asked again next time: another tab may have finished one
  return best;
}
const newest = () => (known ??= findNewest());
// The version of a ?v=, also one that isn't complete
const versions = new Map();
async function versionOf(stamp) {
  const name = APP + stamp; if (versions.has(name)) return versions.get(name);
  if (!await caches.has(name)) return null;
  const copy = await caches.open(name), list = await jsonOf(copy, LIST), version = { name, copy, list };
  if (list) versions.set(name, version);
  return version;
}

const hashOf = async (body) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 16);
const copyFor = (body, res, more) => new Response(body, { headers: { "Content-Type": res.headers.get("Content-Type") || "", ...more } });

// Saves a file; if there is no room, the photos make some, then what belongs to other campuses. Code and data stay
async function put(copy, address, res) {
  for (const makeRoom of [dropPhotos, dropOthers, null]) {
    if (stopped) return;
    try { await copy.put(address, res.clone()); return; } catch (error) {
      if (error.name !== "QuotaExceededError" || !makeRoom) throw error;
      await makeRoom();
    }
  }
}
async function dropPhotos() { for (const name of await photoCopies()) await caches.delete(name); }
async function dropOthers() {
  const { extras = [] } = await wanted();
  for (const name of await caches.keys()) if (name.startsWith(APP)) {
    const copy = await caches.open(name), list = await jsonOf(copy, LIST);
    for (const path of list?.later || []) if (!extras.includes(path)) await copy.delete(HOME + path);
  }
}

// One file of a version: from another version if it is the same there, else from the network. Its hash has to be right: while
// the site is being published, or out of the browser's own cache, a file of another version may come
async function keepFile({ copy, list }, path) {
  const address = HOME + path, [hash] = list.files[path];
  if (stopped) throw new Error("stopped");
  if (await copy.match(address)) return;
  for (const name of await caches.keys()) if (name.startsWith(APP)) {
    const other = await caches.open(name), same = (await jsonOf(other, LIST))?.files[path]?.[0] === hash && await other.match(address);
    if (same) return put(copy, address, same);
  }
  for (const cache of ["default", "reload"]) {
    const res = await fetch(address + (/\.(js|css|json)$/.test(path) ? list.stamp : ""), { cache, priority: "low", signal: limit(FILE_WAIT) });
    const body = res.ok && await res.arrayBuffer();
    if (body && await hashOf(body) === hash) return put(copy, address, copyFor(body, res));
  }
  throw new Error(`${path}: not the one on the list`);
}
async function keepFiles(version, paths) {
  const left = [...new Set(paths)].filter((path) => version.list.files[path]);
  const one = async () => { while (left.length) await keepFile(version, left.shift()); };
  await Promise.all(Array.from({ length: AT_ONCE }, () => one().catch((error) => { left.length = 0; throw error; })));
}

/* ---- Keeping it all ----
   want: { lang, extras: [paths of the 3D map and the pictures], stamp: the version of the page that asks }. One after the other */
const wanted = async () => (await jsonOf(await caches.open(STATE), WANT)) || {};
let working = null, lastKept = 0, trouble = ""; // trouble: why it isn't complete, "" | "net" | "room"
function keep(want) {
  return working = (working || Promise.resolve()).catch(() => {}).then(async () => {
    if (stopped) return;
    trouble = "";
    const noRoomLeft = (error) => error.name === "QuotaExceededError";
    try {
      await keepAll(want).catch((error) => { if (!noRoomLeft(error)) throw error; return keepAll(want); }); // with the room that was made
      lastKept = Date.now();
    } catch (error) { trouble = noRoomLeft(error) ? "room" : "net"; }
  });
}
async function keepAll(want) {
  const isPage = !!want; // else sw.js looks by itself, with what a page wanted last
  if (isPage) await put(await caches.open(STATE), WANT, asJson(want)); else want = await wanted();
  if (!want.lang) return;
  const res = await fetch(LIST, { cache: "no-cache", signal: limit(20e3) }); if (!res.ok) throw new Error("no list");
  const list = await res.json(), now = await newest(), name = APP + list.v, copy = await caches.open(name), version = { name, copy, list };
  if (!await copy.match(LIST)) await put(copy, LIST, asJson(list));
  const words = list.words[want.lang] || list.words.en;
  // a new version needs all of it that the one before has: nothing gets lost with an update
  const had = now && now.name !== name ? list.later.filter((path) => now.list.files[path]) : [], have = [];
  for (const path of had) if (await now.copy.match(HOME + path)) have.push(path);
  await keepFiles(version, [...list.first, ...words, ...have]);
  if (!await copy.match(READY)) { await put(copy, READY, asJson({ at: Date.now() })); known = null; }
  await keepData(list.data);
  if (isPage) await tidy(list, words, want);
  await keepFiles(version, want.extras || []);
}
// What isn't needed any more. An older version goes when no page can still ask for its files
async function tidy(list, words, want) {
  const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (want.stamp && pages.length < 2) for (const name of await caches.keys()) {
    if (name === BEFORE || (name.startsWith(APP) && ![APP + list.v, APP + want.stamp].includes(name))) { versions.delete(name); await caches.delete(name); }
  }
  const { copy } = await newest();
  for (const other of Object.values(list.words).flat()) if (!words.includes(other)) await copy.delete(HOME + other);
}

// For the row in Settings: { working, ready, at: when the newest numbers were saved, missing: ["app", "data", "map"], bytes, trouble }
async function status() {
  const now = await newest(), data = await caches.open(DATA), { extras = [] } = await wanted(), missing = [];
  let bytes = 0, at = 0;
  for (const { url } of await data.keys()) { const res = await data.match(url); at = Math.max(at, +res.headers.get("x-saved") || 0); bytes += +res.headers.get("x-size") || 0; }
  if (!now) return { missing: ["app"], ready: false, at, bytes, trouble };
  const has = new Set((await now.copy.keys()).map(({ url }) => url.slice(HOME.length)));
  for (const path of has) bytes += now.list.files[path]?.[1] || 0;
  if (!(await Promise.all(now.list.data.map((path) => data.match(HOME + path)))).every(Boolean)) missing.push("data");
  if (extras.some((path) => now.list.files[path] && !has.has(path)) || !has.has("vendor/three.min.js")) missing.push("map");
  return { missing, ready: !missing.length, at, bytes, trouble };
}

/* ---- What a page asks for ---- */
async function page(e, path) {
  const now = await newest(), hit = await now?.copy.match(HOME + path);
  if (!hit) return soon(fetch(e.request), await caches.match(e.request, { cacheName: BEFORE, ignoreSearch: true }));
  // Looks for a new version by itself, a while later: also if the page that was saved doesn't work any more
  e.waitUntil(pause(15e3).then(() => (Date.now() - lastKept > 60e3 && !working ? keep() : null)));
  return hit;
}
// The network has a moment if there is a copy, else as long as it takes
const soon = (fresh, copy) => (copy ? inTime(fresh, LIMIT).catch(() => copy) : fresh);

// A file of the site: out of the version of its ?v=, without one out of the newest. What isn't there yet (another campus, for
// example) is kept when it comes
async function file(e, path, stamp) {
  const version = stamp ? await versionOf(stamp) : await newest(), hit = await version?.copy.match(HOME + path);
  if (hit) return hit;
  const old = await caches.match(e.request, { cacheName: BEFORE }); if (old) return old;
  try {
    const res = await fetch(e.request), [hash] = version?.list?.files[path] || [];
    if (res.ok && hash) e.waitUntil(keepLate(version.copy, path, hash, res.clone()).catch(() => { /* next time */ }));
    return res;
  } catch (error) {
    const twin = await otherLook(path); if (twin) return twin;
    throw error;
  }
}
async function keepLate(copy, path, hash, res) {
  const body = await res.arrayBuffer();
  if (await hashOf(body) === hash) await put(copy, HOME + path, copyFor(body, res));
}
// The picture of a building by day instead of the one by night, or the other way round
async function otherLook(path) {
  const [, look, name] = path.match(/^img\/(bd?|cd?)\/(.+)$/) || []; if (!look) return null;
  return (await newest())?.copy.match(`${HOME}img/${look.length > 1 ? look[0] : `${look}d`}/${name}`);
}

/* ---- Data ----
   Always asked for, and sent only when it has changed (GitHub Pages lets the browser keep files for 10 minutes). With a copy on the
   device the network has LIMIT for it, all files that are asked for together the same LIMIT. What comes later is saved, and the page
   is told. After some slow answers in a row the copies are shown at once for a while: with bad reception a page would else wait at
   every step. The page learns from the header x-copy that it got a copy, and why: "off" or "slow". */
const LIMIT = 2500, STUCK = 12e3, GIVE_UP = 60e3, SLOW_FOR = 45e3, IN_A_ROW = 3, OLD_DATA = 12 * 36e5;
let end = 0, slow = 0, slowUntil = 0, why = ""; // end: until when the ones asked for now have time
const asking = new Map(); // address → { since, answer, halt }: what is on its way. After STUCK it is given up and asked again: what began with
// bad reception often never ends, and holds up what comes after it

const wasGood = () => { end = slow = slowUntil = 0; why = ""; };
function ask(address, cache = "no-cache") {
  const on = asking.get(address), since = Date.now(); if (on && since - on.since < STUCK) return on.answer;
  on?.halt.abort(); const halt = new AbortController(), timer = setTimeout(() => halt.abort(), GIVE_UP);
  const answer = (async () => {
    const res = await fetch(address, { cache, signal: halt.signal });
    // a login page of some Wi-Fi, or a server in trouble, is no data
    if (res.status >= 500 || res.redirected || /html/.test(res.headers.get("Content-Type"))) throw new Error(`${address}: no data`);
    if (!res.ok) return res;
    const body = await res.arrayBuffer(); // all of it: it may break off in the middle
    if (Date.now() - since < LIMIT) wasGood();
    const kept = copyFor(body, res, { "x-saved": Date.now(), "x-size": body.byteLength });
    if (!stopped) await put(await caches.open(DATA), address, kept).catch(() => { /* no room: it is shown all the same */ });
    return kept;
  })().finally(() => { clearTimeout(timer); if (asking.get(address)?.answer === answer) asking.delete(address); });
  asking.set(address, { since, answer, halt }); return answer;
}
const dataCopy = async (address) => (await caches.match(address, { cacheName: DATA })) || caches.match(address, { cacheName: BEFORE });
const asCopy = async (res) => copyFor(await res.arrayBuffer(), res, { "x-copy": why || "slow" });

async function data(e, address) {
  const copy = await dataCopy(address);
  if (copy && e.request.cache === "force-cache") return Date.now() - copy.headers.get("x-saved") < 90e3 ? copy : asCopy(copy); // the page only wants what is here
  const fresh = ask(address);
  if (!copy) return (await fresh).clone();
  const now = Date.now(); if (now >= end) end = now + LIMIT;
  try { return (await inTime(fresh, now < slowUntil ? 0 : end - now)).clone(); } catch (error) {
    const late = error.message === "late";
    why = late ? "slow" : "off";
    if (late && ++slow >= IN_A_ROW) slowUntil = Date.now() + SLOW_FOR;
    if (late) e.waitUntil(fresh.then(tell, () => { /* it never came */ }));
    return asCopy(copy);
  }
}
// Late answers are there: the page reads them from here (force-cache). Once for all that come together
let telling = null;
const tell = () => (telling ??= pause(400).then(async () => {
  telling = null;
  for (const client of await self.clients.matchAll({ type: "window" })) client.postMessage({ freshData: true });
}));
// The files that no page has asked for yet, such as the fountains
async function keepData(paths) {
  for (const path of paths) {
    const copy = await (await caches.open(DATA)).match(HOME + path);
    if (!copy || Date.now() - copy.headers.get("x-saved") > OLD_DATA) await ask(HOME + path, copy ? "no-cache" : "default");
  }
}

/* ---- Photos ----
   A copy of their own, which a new version of this site keeps. By month: a photo from last month is shown once more while
   it is fetched again (it may have changed), older ones are deleted. */
// Where they come from, and how many of each are kept: the oldest make room for new ones. An answer without CORS can be
// shown but not read; for each of those Chrome counts 7 to 9 MB of the site's storage, Safari 0.1 MB more than it has
const PHOTO_SITES = [
  { from: "https://ethz.ch/bin/ethz/studyspaces/image", most: 90 },
  { from: "https://app.food2050.ch/_next/image", most: 40 },
  { from: "https://idapps.ethz.ch/cookpit-pub-services/v1/images/", most: 40, cors: true },
  { from: "https://storage.googleapis.com/dish-images-prod/", most: 10, cors: true },
  // the food trucks: about 25 trucks, a photo or a logo each, and the photos of the popups that were opened
  { from: "https://www.food-trucks-deutschland.de/media/", most: 15 },
  { from: "https://s3.eu-central-1.amazonaws.com/food-truck-data-eu-central-1/", most: 15 },
];
const ANY = { ignoreVary: true }; // ETH's answers say "Vary: cookie", and there is only one photo for everybody
const saving = new Map(); // address → while it is being saved

const monthly = (back) => {
  const now = new Date(), month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back));
  return PHOTOS + month.toISOString().slice(0, 7);
};
const photoCopies = async () => (await caches.keys()).filter((name) => name.startsWith(PHOTOS));

async function photo(req, e, { cors }) {
  const { url, cache } = req;
  await saving.get(url);
  const hit = await caches.match(url, { ...ANY, cacheName: monthly(0) });
  if (hit) return hit;
  const old = await caches.match(url, ANY);
  if (old && navigator.connection?.saveData) return old;
  const fresh = fetch(cors ? new Request(url, { mode: "cors", credentials: "omit", cache }) : req).then((res) => {
    if (res.ok || res.type === "opaque") e.waitUntil(keepPhoto(url, res.clone()));
    return res;
  });
  if (!old) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return old;
}

async function keepPhoto(url, res) {
  const put = caches.open(monthly(0)).then((c) => c.put(url, res)).catch(noRoom).catch(() => { /* not kept: the connection broke off */ });
  saving.set(url, put);
  await put;
  saving.delete(url);
  if (!saving.size) await tidyPhotos();
}

async function tidyPhotos() {
  const months = [monthly(0), monthly(1)], kept = new Map(); // address → the copy it is in, the newest first
  for (const name of await photoCopies()) if (!months.includes(name)) await caches.delete(name);
  for (const name of months) if (await caches.has(name)) {
    const c = await caches.open(name);
    for (const { url } of [...await c.keys()].reverse()) if (kept.has(url)) await c.delete(url, ANY); else kept.set(url, c);
  }
  for (const { from, most } of PHOTO_SITES) {
    const L = [...kept].filter(([url]) => url.startsWith(from));
    for (const [url, c] of L.slice(most)) await c.delete(url, ANY);
  }
}

// No room left on the device: the photos go, the pages and the data matter more. Any other error stays one
async function noRoom(error) {
  if (error.name !== "QuotaExceededError") throw error;
  await dropPhotos();
}

// The page found out that a photo is broken, for example because ETH's server was busy. From here that can't be seen
async function forget(url) {
  await saving.get(url);
  for (const name of await photoCopies()) await (await caches.open(name)).delete(url, ANY);
}

/* ---- Messages of the page, and its requests ---- */
self.addEventListener("message", (e) => {
  const say = (x) => e.ports?.[0]?.postMessage(x);
  if (e.data?.badPhoto) e.waitUntil(forget(e.data.badPhoto));
  if (e.data?.keep) e.waitUntil(keep(e.data.keep).then(status).then(say));
  if (e.data?.status) e.waitUntil(status().then(say));
  if (e.data?.stop) { stopped = true; e.waitUntil(Promise.resolve(working).then(() => say({ stopped }))); }
});

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || stopped) return;
  const site = PHOTO_SITES.find(({ from }) => req.url.startsWith(from));
  if (site) return e.respondWith(photo(req, e, site).catch(() => fetch(req)));
  const address = url.origin + url.pathname, path = address.startsWith(HOME) ? address.slice(HOME.length) : null;
  if (path === null || NOT_KEPT.test(path)) return;
  if (path.startsWith("data/")) return e.respondWith(data(e, address));
  if (req.mode === "navigate") return e.respondWith(page(e, path || "index.html"));
  e.respondWith(file(e, path, url.searchParams.get("v")));
});
