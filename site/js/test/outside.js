// What "Outside" on the map gets while the panel fakes it: data/outdoor.json, and the answers of sharedmobility.ch, which is then
// not asked at all. The places are made up, all around the real buildings.
import { BUILDINGS } from "../../logic.js";
import { fake, now } from "./state.js";

const MIN = 60e3, PAGE = 50, FULL = 320; // so many bikes and scooters around each campus
const json = (x) => new Response(JSON.stringify(x), { headers: { "Content-Type": "application/json" } });
// A place some metres from another, always the same for the same number
const beside = ([lat, lon], i, most) => {
  const turn = i * 2.399, far = most * Math.sqrt((i % 97 + 1) / 98);
  return [lat + Math.cos(turn) * far / 111200, lon + Math.sin(turn) * far / 75300];
};
const around = (each, make) => Object.values(BUILDINGS).flatMap((b, n) => Array.from({ length: each }, (_, i) => ({ pos: beside(b, n * each + i, 180), ...make(n * each + i) })));

const file = () => fake("outside") === "none" ? { v: 1, parking: [], fountains: [] } : {
  v: 1, generated: "2026-12-01",
  parking: around(fake("outside") === "many" ? 6 : 2, (i) => ({
    ...(i % 5 ? { n: 6 + i % 60 } : {}), ...(i % 3 ? { roof: i % 2 === 0 } : {}), ...(i % 4 ? { fee: i % 8 === 1 } : {}), ...(i % 7 ? {} : { moto: true }), ...(i % 6 ? {} : { osm: true }),
  })),
  fountains: around(fake("outside") === "many" ? 3 : 1, (i) => ({ ...(i % 3 ? { water: i % 3 === 1 } : {}), ...(i % 2 ? { osm: true } : {}), name: `Test fountain ${i + 1}` })),
};

const TYPES = ["E-Scooter", "E-Bike", "Bike", "CargoBike", "Car", "E-Moped"]; // the last two must not show
const APPS = { provider_apps_ios_store_uri: "https://example.com/ios", provider_apps_android_store_uri: "https://example.com/android" };
const WHO = { provider_id: "test", provider_name: "Test bikes", ...APPS };
const vehicle = (i, centre) => {
  const [lat, lon] = beside(centre, i, 560), station = i % 9 === 0;
  return {
    geometry: { x: lon, y: lat }, attributes: station
      ? { ...WHO, id: `s${i}`, pickup_type: "station_based", vehicle_type: ["Bike", "E-Bike", "Other"], station_name: `Test station ${i / 9 + 1}`, station_status_installed: true, station_status_renting: true, station_status_num_vehicle_available: i % 13 }
      : { ...WHO, id: `v${i}`, pickup_type: "free_floating", vehicle_type: [TYPES[i % TYPES.length]], available: true, vehicle_status_disabled: i % 40 === 1, vehicle_status_reserved: false },
  };
};
const providers = () => [{ provider_id: "test", url: "https://example.com", last_updated: Math.round((now() - (fake("outside") === "old" ? 40 : 2) * MIN) / 1000) }];

export const fakesOutside = (url) => !!fake("outside") && (url.hostname === "api.sharedmobility.ch" || url.pathname.endsWith("/data/outdoor.json"));
export function outsideAnswer(url) {
  if (fake("outside") === "down") throw new TypeError("Failed to fetch (test mode)");
  if (url.pathname.endsWith(".json")) return json(file());
  if (url.pathname.endsWith("/providers")) return json(providers());
  const [lon, lat] = url.searchParams.get("Geometry").split(",").map(Number), from = +url.searchParams.get("offset");
  const all = fake("outside") === "none" ? 0 : fake("outside") === "many" ? FULL : 60;
  return json(Array.from({ length: Math.max(0, Math.min(PAGE, all - from)) }, (_, i) => vehicle(from + i, [lat, lon])));
}
