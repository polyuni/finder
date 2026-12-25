// node scripts/test_photos.mjs: smaller photos (site/photos.js) and the photos kept on the device (site/sw.js)
import "./words.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { asItWas, smaller, thrifty } from "../site/photos.js";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const SW = read("site/sw.js"), SITE = "https://polyuni.github.io";
const STUDY = (n) => `https://ethz.ch/bin/ethz/studyspaces/image?path=/v1/rooms/${n}/images/HG_E_${n}_1.jpg`;
const ETHDISH = (n) => `https://idapps.ethz.ch/cookpit-pub-services/v1/images/${n}?client-id=ethz-wcms`;
const UZHDISH = "https://storage.googleapis.com/dish-images-prod/dish-media%2Fzfv%2Fca2c%2F2026-12-23-mittag%2F1797-iiw";

/* ---- Smaller photos ---- */
const small = smaller(UZHDISH, 750);
assert.equal(small, `https://app.food2050.ch/_next/image?url=${encodeURIComponent(UZHDISH)}&w=750&q=75`);
assert.equal(asItWas(small), UZHDISH); // and back, when it doesn't load
for (const url of [STUDY(1), ETHDISH(1), "img/bd/HG.webp"]) { assert.equal(smaller(url, 750), url); assert.equal(asItWas(url), ""); }
assert.equal(smaller(null, 750), ""); assert.equal(smaller(undefined, 750), ""); // a dish without a photo
// Nothing is loaded ahead with data saver or a very slow connection; Safari doesn't say what it has
assert.ok(thrifty({ saveData: true, effectiveType: "4g" })); assert.ok(thrifty({ effectiveType: "2g" })); assert.ok(thrifty({ effectiveType: "slow-2g" }));
assert.ok(!thrifty({ saveData: false, effectiveType: "4g" })); assert.ok(!thrifty({ effectiveType: "3g" })); assert.ok(!thrifty(null));

/* ---- Photos on the device: sw.js with a made-up clock, network and storage ---- */
const answer = (type, status = 200) => ({ headers: new Headers(), arrayBuffer: async () => new ArrayBuffer(2), type, status: type === "opaque" ? 0 : status, ok: type !== "opaque" && status === 200, clone() { return this; } });
const error = (name) => Object.assign(new Error(name), { name });

// One copy, in the order in which things were saved
class Copy extends Map {
  constructor(disk) { super(); this.disk = disk; }
  async put(req, res) {
    if (this.disk.error) throw error(this.disk.error);
    const url = req.url ?? req; super.delete(url); this.set(url, res);
  }
  async match(req) { return this.get(req.url ?? req); }
  async delete(req) { return super.delete(req.url ?? req); }
  async addAll() { /* the fonts */ }
}
// The Copy above answers keys() like a cache: a frozen list of requests
const cache = (copy) => new Proxy(copy, { get: (c, k) => (k === "keys" ? async () => Object.freeze([...Map.prototype.keys.call(c)].map((url) => ({ url }))) : typeof c[k] === "function" ? c[k].bind(c) : c[k]) });

function device({ month = "2026-12", net = () => answer("opaque"), saveData = false } = {}) {
  const at = { month, net, asked: [], copies: new Map(), disk: { error: "" } }, on = {}, all = at.copies;
  const caches = {
    open: async (name) => { if (!all.has(name)) all.set(name, new Copy(at.disk)); return cache(all.get(name)); },
    has: async (name) => all.has(name), delete: async (name) => all.delete(name), keys: async () => [...all.keys()],
    match: async (req, { cacheName } = {}) => { for (const [name, c] of all) { const hit = (cacheName ?? name) === name && await c.match(req); if (hit) return hit; } },
  };
  class Day extends Date { constructor(...a) { super(...(a.length ? a : [`${at.month}-15T12:00:00Z`])); } }
  const fetch = async (what) => { const req = typeof what === "string" ? { url: what, mode: "cors" } : what; at.asked.push({ url: req.url, mode: req.mode }); return at.net(req); };
  const self = { addEventListener: (name, f) => { on[name] = f; }, skipWaiting() {}, clients: { claim: async () => {} } };
  vm.runInNewContext(SW, { self, caches, fetch, Request, URL, Date: Day, location: { origin: SITE, href: `${SITE}/finder/sw.js` }, AbortSignal, AbortController, Response, crypto, setTimeout, clearTimeout, navigator: { connection: { saveData } } });
  const fire = async (name, more) => {
    const waits = []; let given = null;
    on[name]({ ...more, waitUntil: (p) => waits.push(p), respondWith: (p) => { given = p; } });
    const res = given && await given;
    while (waits.length) await waits.shift();
    return res;
  };
  return Object.assign(at, {
    get: (url, more) => fire("fetch", { request: { url, method: "GET", mode: "no-cors", cache: "default", ...more } }),
    activate: () => fire("activate"), tell: (data) => fire("message", { data }),
    kept: (name) => [...(all.get(name)?.keys() || [])], times: (url) => at.asked.filter((x) => x.url === url).length,
  });
}
const DEC = "rf-photos-2026-12", JAN = "rf-photos-2027-01";

{ // the saved copy first: asked for once, then from the device
  const d = device({ net: (req) => answer(req.url.startsWith("https://ethz.ch") ? "opaque" : "cors") });
  for (let i = 0; i < 3; i++) { assert.equal((await d.get(STUDY(1))).type, "opaque"); assert.equal((await d.get(ETHDISH(1))).type, "cors"); }
  assert.deepEqual(d.asked, [{ url: STUDY(1), mode: "no-cors" }, { url: ETHDISH(1), mode: "cors" }]); // readable where the server allows it
  assert.deepEqual(d.kept(DEC), [STUDY(1), ETHDISH(1)]);
  // offline: what is kept is shown, the rest fails like without sw.js
  d.net = () => { throw error("TypeError"); };
  assert.ok(await d.get(STUDY(1))); await assert.rejects(d.get(STUDY(2)));
  // other sites and other addresses there: not touched
  for (const url of ["https://ethz.ch/en.html", "https://tiles.example.org/1.png", "https://storage.googleapis.com/other/1.jpg"]) assert.equal(await d.get(url), null);
}
{ // the photos of the food trucks, from both of Craftplaces' servers: also there offline
  const TRUCKS = ["https://www.food-trucks-deutschland.de/media/entry/impression/a.jpg", "https://s3.eu-central-1.amazonaws.com/food-truck-data-eu-central-1/media/operator/entry/b.jpg"];
  const d = device(); for (const url of TRUCKS) await d.get(url);
  d.net = () => { throw error("TypeError"); };
  for (const url of TRUCKS) assert.ok(await d.get(url));
  assert.deepEqual(d.kept(DEC), TRUCKS); assert.equal(await d.get("https://s3.eu-central-1.amazonaws.com/other/b.jpg"), null);
}
{ // a new version of the site keeps the photos and its own files, and deletes anything else
  const d = device(); await d.get(STUDY(1)); await d.get(small);
  for (const name of ["rf-v0", "rf-v1"]) d.copies.set(name, new Copy(d.disk));
  await d.activate();
  assert.deepEqual([...d.copies.keys()].sort(), [DEC, "rf-v1"].sort()); assert.deepEqual(d.kept(DEC), [STUDY(1), small]);
}
{ // so many of each server, the oldest go first
  const d = device(); await d.get(small);
  for (let n = 1; n <= 95; n++) await d.get(STUDY(n));
  for (let n = 1; n <= 45; n++) await d.get(ETHDISH(n));
  const L = d.kept(DEC), of = (start) => L.filter((url) => url.startsWith(start));
  assert.equal(of("https://ethz.ch").length, 90); assert.ok(!L.includes(STUDY(5)) && L.includes(STUDY(6)) && L.includes(STUDY(95)));
  assert.equal(of("https://idapps").length, 40); assert.ok(!L.includes(ETHDISH(5)) && L.includes(ETHDISH(6)));
  assert.ok(L.includes(small)); // the others don't push it out
}
{ // a new month: last month's photo is shown and fetched again once, then it is this month's; two months later the old ones are gone
  const d = device(); await d.get(STUDY(1)); await d.get(STUDY(2));
  const first = d.copies.get(DEC).get(STUDY(1)); d.month = "2027-01";
  assert.equal(await d.get(STUDY(1)), first); assert.equal(d.times(STUDY(1)), 2);
  assert.deepEqual([d.kept(DEC), d.kept(JAN)], [[STUDY(2)], [STUDY(1)]]); // in one place only
  await d.get(STUDY(1)); assert.equal(d.times(STUDY(1)), 2);
  d.month = "2027-02"; await d.get(STUDY(3)); assert.ok(!d.copies.has(DEC) && d.copies.has(JAN));
  // with data saver it isn't sent again
  const s = device({ saveData: true }); await s.get(STUDY(1)); s.month = "2027-01"; await s.get(STUDY(1)); assert.equal(s.times(STUDY(1)), 1);
}
{ // broken: an answer that can be read isn't kept; one that can't is kept until the page says so
  const d = device({ net: (req) => answer(req.mode === "cors" ? "cors" : "opaque", 404) });
  await d.get(ETHDISH(1)); await d.get(STUDY(1)); await d.get(STUDY(2)); assert.deepEqual(d.kept(DEC), [STUDY(1), STUDY(2)]);
  await d.tell({ badPhoto: STUDY(1) }); assert.deepEqual(d.kept(DEC), [STUDY(2)]);
  await d.tell({ other: 1 }); await d.tell(null);
  // a server that no longer allows reading: shown all the same
  const c = device({ net: (req) => { if (req.mode === "cors") throw error("TypeError"); return answer("opaque"); } });
  assert.equal((await c.get(ETHDISH(1))).type, "opaque");
}
{ // no room on the device: the photos go, and the site's own file still arrives. A connection that breaks off deletes nothing
  const own = `${SITE}/finder/data/spaces.json`, d = device({ net: (req) => answer(req.url.startsWith(SITE) ? "basic" : "opaque") });
  await d.get(STUDY(1)); d.disk.error = "NetworkError"; await d.get(STUDY(2)); assert.deepEqual(d.kept(DEC), [STUDY(1)]);
  d.disk.error = "QuotaExceededError"; assert.ok((await d.get(own)).ok); assert.ok(!d.copies.has(DEC));
  assert.equal((await d.get(STUDY(3))).type, "opaque"); // shown, not kept
}

/* ---- The pages say what is kept and who is asked ---- */
{
  const page = read("site/privacy.html"), app = read("site/app.js"), hosts = [...SW.matchAll(/from: "https:\/\/([^/"]+)/g)].map((m) => m[1]);
  const [, name] = SW.match(/\bPHOTOS = "([^"]+)"/), most = [...SW.matchAll(/most: (\d+)/g)].reduce((sum, m) => sum + +m[1], 0);
  assert.equal(hosts.length, 6);
  for (const host of hosts) assert.match(page, new RegExp(`<span>[^<]*\\b${host.replaceAll(".", "\\.")}\\b`), `${host}: not on site/privacy.html`);
  assert.ok(name.startsWith("rf-") && page.includes(`<code>${name}</code>`), `${name}: not on site/privacy.html`); // "rf-": what privacy.js deletes
  assert.ok(page.includes(`at most ${most}`), `at most ${most} photos: not on site/privacy.html`);
  for (const [, host] of app.matchAll(/"https:\/\/((?:idapps|app)\.[a-z0-9.]+)"/g)) assert.ok(hosts.includes(host), host);
}
console.log("photos ok");
