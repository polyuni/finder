// Offline mode: keeps the last version of the site and its data on the device, so the app still opens without a
// connection (e.g. in a basement lecture hall) and shows the numbers it had last, marked as old by the page.
//   - pages and data/*.json: from the network first (always fresh when online), the saved copy only when offline
//   - code, styles, icons: the saved copy at once, refreshed in the background (each deploy has new ?v= addresses)
//   - photos of the study places, dishes and food trucks, from ETH's, the mensas' and Craftplaces' servers: the saved copy
//     at once, see "Photos"
// Nothing else of other sites: the sync service is left alone. Nor the pictures of the guided tour on iPhones (img/tour).
const CACHE = "rf-v1";

// The font (Nunito, on this site) is saved at once, both parts, so text looks the same offline from the first visit
const FONTS = ["fonts/nunito-latin.woff2", "fonts/nunito-latin-ext.woff2"];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FONTS)).catch(() => {}));
});
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && !k.startsWith(PHOTOS)) await caches.delete(k);
  await self.clients.claim();
})()));

// Saves a copy, and drops older copies of the same file (code is stamped ?v=<commit>, so each deploy adds a new address).
// Without what follows the # in the address: that can be the token of a study buddy's link
async function save(req, res) {
  const c = await caches.open(CACHE), url = new URL(req.url);
  await c.put(url.hash ? url.href.slice(0, -url.hash.length) : req, res);
  if (url.search) for (const k of await c.keys()) {
    const u = new URL(k.url);
    if (u.pathname === url.pathname && u.search !== url.search) await c.delete(k);
  }
}

async function networkFirst(req, fresh = req) {
  try {
    const res = await fetch(fresh);
    if (res.ok) await save(req, res.clone()).catch(noRoom);
    return res;
  } catch (e) {
    const hit = await caches.match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
    throw e;
  }
}

async function cacheFirst(req, e) {
  const hit = await caches.match(req);
  const fresh = fetch(req).then(async (res) => { if (res.ok) await save(req, res.clone()).catch(noRoom); return res; });
  if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
  return fresh;
}

/* ---- Photos ----
   A copy of their own, which a new version of this site keeps. By month: a photo from last month is shown once more while
   it is fetched again (it may have changed), older ones are deleted. */
const PHOTOS = "rf-photos-";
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
  for (const name of await photoCopies()) await caches.delete(name);
}

// The page found out that a photo is broken, for example because ETH's server was busy. From here that can't be seen
async function forget(url) {
  await saving.get(url);
  for (const name of await photoCopies()) await (await caches.open(name)).delete(url, ANY);
}
self.addEventListener("message", (e) => { if (e.data?.badPhoto) e.waitUntil(forget(e.data.badPhoto)); });

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  const site = PHOTO_SITES.find(({ from }) => req.url.startsWith(from));
  if (site) return e.respondWith(photo(req, e, site).catch(() => fetch(req)));
  if (url.origin !== location.origin || url.pathname.includes("/img/tour/")) return; // the tour's pictures are looked at once: not kept
  const page = req.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/");
  // the data: always asked for when online (GitHub Pages lets the browser keep files 10 minutes), but sent only when it is
  // new; saved under its plain address
  if (url.pathname.includes("/data/")) return e.respondWith(networkFirst(new Request(url.href), new Request(url.href, { cache: "no-cache" })));
  e.respondWith(page ? networkFirst(req) : cacheFirst(req, e));
});
