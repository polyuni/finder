// node scripts/test_outdoor.mjs: "Outside" on the map (site/js/outdoor/): reading each source, old data, joining the pins
import "./words.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BUILDINGS, campusOf, distance } from "../site/logic.js";
import { nearest, readOutdoor } from "../site/js/outdoor/data.js";
import { CENTRES, LIVE_FOR, PROVIDERS, ageText, askSharing, isLive, linkOf, readSharing, stillThere } from "../site/js/outdoor/sharing.js";
import { join, spread } from "../site/js/outdoor/pins.js";
import { listHtml, popupHtml, shortOf, titleOf } from "../site/js/outdoor/popup.js";

const HG = [47.37642, 8.548], NOW = Date.parse("2026-12-23T12:00:00Z"), MIN = 60e3;

/* ---- outdoor.json ---- */
const { velo, water } = readOutdoor({ v: 1, parking: [{ pos: HG, n: 40, roof: true, fee: false }, { pos: HG, n: -3, roof: "yes" }, { pos: [47.4] }, { pos: [8.5, 47.4] }, null, { pos: ["47.38", "8.55"], n: "12", osm: true }],
  fountains: [{ pos: HG, water: true, name: "Polybrunnen" }, { pos: HG, water: "maybe" }, { pos: HG, water: false, osm: true }] });
assert.deepEqual(velo.map((p) => [p.n, p.roof, p.fee, p.osm]), [[40, true, false, false], [null, null, null, false], [12, null, null, true]]);
assert.deepEqual(water.map(titleOf), ["Drinking water", "Fountain", "Fountain"]); // only if the data says so
assert.equal(new Set([...velo, ...water].map((p) => p.key)).size, 6);
// never read, another format, or nothing that makes sense in it: not available. Read, but empty: nothing there
assert.deepEqual(readOutdoor({ v: 1, parking: null, fountains: [] }), { velo: null, water: [] });
for (const bad of [null, {}, [], { v: 2, parking: [{ pos: HG }] }, { v: 1, parking: [{ at: HG }] }]) assert.equal(readOutdoor(bad).velo, null);
assert.equal(nearest([{ m: 900 }, { m: 300 }, { m: 400 }], (p) => p.m, 500).m, 300);
assert.equal(nearest([{ m: 900 }], (p) => p.m, 500), null); assert.equal(nearest(null, (p) => p.m), null);

/* ---- sharedmobility.ch: entries as they really came on 23 December 2026 ---- */
const dott = { provider_id: "dott_zurich", provider_name: "Dott zurich", provider_apps_ios_store_uri: "https://apps.apple.com/app/id1440301673", provider_apps_android_store_uri: "https://play.google.com/store/apps/details?id=com.ridedott.rider" };
const scooter = { ...dott, id: "dott_zurich:486b", available: true, pickup_type: "free_floating", vehicle_type: ["E-Scooter"], vehicle_status_disabled: false, vehicle_status_reserved: false };
const station = { provider_id: "velospot", provider_name: "Velospot", id: "velospot:1", available: true, pickup_type: "station_based", station_name: "Predigerplatz - Zürich", station_status_installed: true,
  station_status_renting: true, station_status_returning: true, station_status_num_vehicle_available: 9, vehicle_type: ["Bike", "E-Bike", "Bike", "Other"] };
const providers = [{ provider_id: "dott_zurich", last_updated: NOW / 1000 - 30 }, { provider_id: "velospot", url: "https://www.velospot.info/customer/public", last_updated: NOW / 1000 - 120 }, { provider_id: "lime_zurich", url: "http://li.me", last_updated: NOW / 1000 }];
const geometry = { x: 8.548, y: 47.37642, spatialReference: { wkid: 4326 } }, one = (attributes, g = geometry) => ({ geometry: g, attributes }), read = (L) => readSharing(L, providers, NOW);
const [s, v] = read([one(station), one(scooter)]);
assert.deepEqual([s.station, s.name, s.provider, s.bikes, s.at, s.types, linkOf(s, "ios")], [true, "Predigerplatz", "Velospot", 9, NOW - 2 * MIN, ["Bike", "EBike"], "https://www.velospot.info/customer/public"]);
assert.deepEqual([v.station, v.types, v.provider, v.at, v.pos], [false, ["EScooter"], "Dott", NOW - MIN / 2, [47.37642, 8.548]]);
assert.deepEqual(["ios", "android", ""].map((phone) => new URL(linkOf(v, phone)).hostname), ["apps.apple.com", "play.google.com", "apps.apple.com"]);
// the names people know, a station's code isn't a name, https only
const [lime] = read([one({ ...station, provider_id: "lime_zurich", provider_name: "Lime City partners from Partners::RegionFeedMediator", station_name: "vap11182", id: 7 })]);
assert.deepEqual([lime.provider, lime.name, titleOf(lime), linkOf(lime, "ios")], ["Lime", "", "Lime station", ""]);
// left out: cars, mopeds, places with cars too, taken or broken ones, of an unknown provider, without or with a far position
const but = (more, base = scooter) => one({ ...base, id: Math.random(), ...more });
assert.deepEqual(read([but({ vehicle_type: ["E-Car"] }), but({ vehicle_type: ["E-Moped"] }), but({ vehicle_type: ["E-CargoBike", "E-Car"] }), but({ vehicle_type: ["Other"] }), but({ vehicle_type: undefined }), but({ vehicle_status_disabled: true }),
  but({ vehicle_status_reserved: true }), but({ available: false }), but({ provider_id: "new" }), but({ station_status_renting: false }, station), but({ station_status_installed: false }, station), one(scooter, { x: 7.4, y: 46.9 }), one(scooter, null), null]), []);
assert.equal(read([but({ available: false }, station)]).length, 1); // an empty station is still one
assert.equal(read([one(scooter), one(scooter)]).length, 1); // the pages may overlap
// a bike that stands at a station is counted there, one of somebody else isn't
const docked = but({ provider_id: "velospot", vehicle_type: ["Bike"] });
assert.equal(read([one(station), docked]).length, 1); assert.equal(read([one({ ...station, station_status_num_vehicle_available: 0 }), docked]).length, 2);
assert.equal(read([one({ ...station, station_status_num_vehicle_available: "many" })])[0].bikes, null); // an odd number isn't shown
// another shape is an error, an empty answer isn't
for (const bad of [null, {}, "x", { error: 1 }]) { assert.throws(() => read(bad)); assert.throws(() => readSharing([], bad, NOW)); }
assert.throws(() => read([{ place: 1 }]), /unknown fields/); assert.throws(() => readSharing([], [], NOW), /no providers/); assert.deepEqual(read([]), []);

/* ---- Asking: always the fixed points, all pages ---- */
const asking = async (total, campus = "Irchel") => {
  const urls = [], get = async (url) => {
    urls.push(url); if (url === PROVIDERS) return providers;
    const from = +new URL(url).searchParams.get("offset"); return Array.from({ length: Math.max(0, Math.min(50, total - from)) }, (_, i) => one({ ...scooter, id: from + i }));
  };
  return { n: (await askSharing(campus, get, () => NOW)).length, urls: urls.filter((u) => u !== PROVIDERS), all: urls };
};
assert.deepEqual([(await asking(0)).n, (await asking(20)).urls.length, (await asking(20)).n], [0, 1, 20]);
const many = await asking(320); assert.equal(many.n, 320); for (const u of many.urls) assert.equal(new URL(u).searchParams.get("Geometry"), "8.5493,47.3972");
assert.ok((await asking(1e6)).urls.length <= 21); // it ends, whatever comes
assert.ok(many.all.every((u) => u.startsWith("https://api.sharedmobility.ch/")));
await assert.rejects(askSharing("Irchel", async () => { throw new TypeError("Failed to fetch"); }, () => NOW));
// the points are the campuses': most of their buildings (Zentrum has some far out, by the lake) are around them
for (const [c, { at: pos, r }] of Object.entries(CENTRES)) {
  const L = Object.keys(BUILDINGS).filter((b) => campusOf(b) === c), inside = L.filter((b) => distance(BUILDINGS[b], pos) < r);
  assert.ok(inside.length >= L.length * .7, `${c}: ${inside.length} of ${L.length} buildings`);
}

/* ---- Old data: no numbers, and single vehicles go ---- */
const later = NOW + LIVE_FOR + MIN;
assert.ok(isLive(s, NOW) && !isLive(s, later)); assert.deepEqual(stillThere([s, v], NOW).length, 2); assert.deepEqual(stillThere([s, v], later), [s]);
assert.deepEqual([0, 1, 5, 87, 188, 5000].map((m) => ageText(NOW - m * MIN, NOW)), ["just now", "1 minute ago", "5 minutes ago", "87 minutes ago", "3 hours ago", "3 days ago"]);
let clock = NOW;
const app = { esc: (x) => String(x).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`), ic: () => "", now: () => clock, away: () => ({ text: "2 min", long: "2 min walk" }), from: () => "HG", route: () => "https://maps", phone: "android" };
const words = (p) => popupHtml(1, p, app).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
assert.match(words(s), /Predigerplatz Velospot 9 bikes free Bike, E-bike Updated 2 minutes ago .* 2 min walk From HG Source: sharedmobility.ch Open Velospot Route/);
assert.match(words(v), /E-scooter Dott, free to take Updated just now .* Open Dott/); assert.doesNotMatch(words(lime), /Open Lime/); assert.match(words(lime), /Lime station 9 bikes/); // no https address in the data: no button
assert.match(words({ ...s, bikes: 1, types: ["EScooter", "EBike"] }), /1 vehicle free/); assert.match(words({ ...s, bikes: 2, types: ["EScooter"] }), /2 e-scooters free/);
clock = later; assert.match(words(s), /Not live Last data 18 minutes ago/); assert.doesNotMatch(words(s), /9 bikes/); assert.equal(shortOf(s, clock), "Not live");
assert.match(words({ ...v, gone: true }), /Somebody may have taken it/); clock = NOW;
assert.match(words(velo[0]), /Velo parking 40 places Covered Free of charge 2 min walk/); assert.match(words(velo[1]), /Number of places not known 2 min/); assert.match(words(velo[2]), /Source: OpenStreetMap/);
assert.match(words(water[0]), /^ ?Drinking water Drinking water Polybrunnen 2 min walk .*Source: City of Zurich/); assert.match(words(water[1]), /Fountain Not known whether you can drink it .*Source: City of Zurich/); assert.match(words(water[2]), /Fountain Not drinking water .*Source: OpenStreetMap/);
// a name from outside can't become a part of the page
const evil = { ...s, name: '<img src=x onerror="1">', provider: "<b>x" };
assert.doesNotMatch(popupHtml(1, evil, app) + listHtml([{ id: 1, p: evil }], app), /<img|<b>x/);

/* ---- Joining the pins ---- */
const points = Array.from({ length: 800 }, (_, i) => ({ x: (i * 7919) % 1000, y: (i * 104729) % 1000 })), pins = join(points, 80);
assert.equal(pins.reduce((n, p) => n + p.items.length, 0), 800);
for (const a of pins) { assert.ok(spread(a) <= 80); for (const b of pins) assert.ok(a === b || Math.hypot(a.x - b.x, a.y - b.y) >= 80); }
assert.equal(join(points.slice(0, 5), .001).length, 5); assert.deepEqual(join([], 80), []);

/* ---- Without the layer nothing of it is loaded: app.js asks for it in one place, and only there ---- */
const code = readFileSync(new URL("../site/app.js", import.meta.url), "utf8"), html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
assert.equal(code.match(/js\/outdoor\/\w/g).length, 1); assert.doesNotMatch(html + code, /outdoor\.json/); assert.doesNotMatch(html, /js\/outdoor/);
console.log("outdoor ok");
