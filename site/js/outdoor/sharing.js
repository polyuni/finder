// Shared bikes and scooters right now: sharedmobility.ch, open data of the Swiss Federal Office of Energy
// (https://github.com/SFOE/sharedmobility). No DOM: tested by scripts/test_outdoor.mjs.
// PRIVACY: it is always asked with the fixed points below, never with where somebody is. Distances are worked out on the device.
// Two questions: "identify" says what is around a point ({ geometry: { x, y }, attributes: { provider_id, vehicle_type, … } }), 50 at a
// time; "providers" says how old the data of each provider is (some are hours behind) and its website. Neither has free places,
// battery or range; only the files with every bike of a provider in Switzerland do.
import { t } from "../i18n.js";
import { count, place, text } from "./data.js";

const API = "https://api.sharedmobility.ch/v1/sharedmobility/";
export const PROVIDERS = `${API}providers`;
// Per campus: the point asked for [lat, lon] and how far around it, in metres
export const CENTRES = {
  Zentrum: { at: [47.3757, 8.5487], r: 500 },
  "Hönggerberg": { at: [47.4083, 8.5085], r: 600 },
  Irchel: { at: [47.3972, 8.5493], r: 550 },
  Oerlikon: { at: [47.4132, 8.5445], r: 600 },
};
export const ASK_EVERY = 60e3; // not more often for one campus
export const LIVE_FOR = 15 * 60e3; // older than this it isn't live any more, and no numbers are shown
const PAGE = 50, AT_ONCE = 5, MOST_PAGES = 20;
const SAME_SPOT = 20; // metres: a single bike this close to a station of its provider is counted there already

/* ---- What is shown ---- */
const TYPES = { "Bike": "Bike", "E-Bike": "EBike", "CargoBike": "CargoBike", "E-CargoBike": "ECargoBike", "E-Scooter": "EScooter" }; // the names: site/i18n/, "outside.type"
// A place that also has cars or mopeds is left out. "Other" says nothing (Velospot has it at every station)
const typesOf = (list) => {
  const all = [list].flat().filter((t) => t && t !== "Other");
  return all.every((t) => TYPES[t]) ? [...new Set(all.map((t) => TYPES[t]))] : [];
};
// The names of the companies are not the ones people know ("Lime City partners from Partners::RegionFeedMediator"), so by their id
const NAMES = { lime: "Lime", voi: "Voi", dott: "Dott", bolt: "Bolt", bird: "Bird", velospot: "Velospot", carvelo: "Carvelo", nextbike: "Nextbike", donkey: "Donkey Republic" };
const nameOf = (a) => Object.entries(NAMES).find(([id]) => String(a.provider_id).startsWith(id))?.[1] || text(a.provider_name);
// "Predigerplatz - Zürich": the city is clear. "vap11182" or "390" isn't a name
const stationName = (name) => { const s = text(name).replace(/ - Zürich$/, ""); return /^\w*\d+$/.test(s) ? "" : s; };
const https = (url) => { try { return new URL(url).protocol === "https:" ? String(url) : ""; } catch { return ""; } };

const listOf = (answer) => { if (!Array.isArray(answer)) throw new Error("sharedmobility.ch: another shape"); return answer; };
// provider id → { at: when its data was made, in milliseconds, url }
const agesOf = (providers) => new Map(listOf(providers).filter((p) => p?.last_updated > 0).map((p) => [p.provider_id, { at: p.last_updated * 1000, url: https(p.url) }]));

// null for what isn't shown: no place, another kind of vehicle, taken or broken, or nobody knows how old it is
function entry(x, ages, now) {
  const a = x?.attributes || {}, pos = place([x?.geometry?.y, x?.geometry?.x]), types = typesOf(a.vehicle_type), age = ages.get(a.provider_id);
  const station = a.pickup_type === "station_based"; if (!pos || !types.length || !age || !nameOf(a)) return null;
  if (station ? a.station_status_installed === false || a.station_status_renting === false : a.available === false || a.vehicle_status_disabled || a.vehicle_status_reserved) return null;
  return {
    kind: "share", key: `share:${a.id}`, pos, station, types, provider: nameOf(a), at: Math.min(age.at, now),
    name: station ? stationName(a.station_name) : "", bikes: station ? count(a.station_status_num_vehicle_available, 500) : null,
    links: { ios: https(a.provider_apps_ios_store_uri), android: https(a.provider_apps_android_store_uri), web: age.url },
  };
}
const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111200, (a[1] - b[1]) * 75300);
const countedAt = (stations) => (v) => stations.some((s) => s.bikes && s.provider === v.provider && metres(s.pos, v.pos) <= SAME_SPOT);

// The two answers → what is shown, each once. An answer in which nothing can be read is an error, not "nothing there"
export function readSharing(around, providers, now) {
  const ages = agesOf(providers), L = listOf(around), found = new Map();
  if (!ages.size) throw new Error("sharedmobility.ch: no providers");
  if (L.length && !L.some((x) => x?.geometry && x.attributes?.pickup_type)) throw new Error("sharedmobility.ch: unknown fields");
  for (const x of L) { const v = entry(x, ages, now); if (v) found.set(v.key, v); }
  const all = [...found.values()], counted = countedAt(all.filter((v) => v.station));
  return all.filter((v) => v.station || !counted(v));
}

export const askFor = (campus, offset = 0) => {
  const { at: [lat, lon], r } = CENTRES[campus];
  return `${API}identify?Geometry=${lon},${lat}&Tolerance=${r}&offset=${offset}&geometryFormat=esrijson`;
};
// Everything around a campus centre. get(url) → the answer as JSON. The order of the entries changes while one is reading, so
// the pages are asked for together, a few at once
export async function askSharing(campus, get, now) {
  const page = (n) => get(askFor(campus, n * PAGE)).then(listOf), [providers, first] = await Promise.all([get(PROVIDERS), page(0)]), all = [...first];
  for (let n = 1, full = first.length === PAGE; full && n < MOST_PAGES; n += AT_ONCE) {
    const pages = await Promise.all(Array.from({ length: AT_ONCE }, (_, i) => page(n + i)));
    all.push(...pages.flat()); full = pages.every((L) => L.length === PAGE);
  }
  return readSharing(all, providers, now());
}

/* ---- How old it is ---- */
export const isLive = (v, now) => now - v.at <= LIVE_FOR;
// What is still worth showing: a station stays where it is, a single bike or scooter from long ago is somewhere else by now
export const stillThere = (list, now) => list.filter((v) => v.station || isLive(v, now));
export const ageText = (at, now) => {
  const m = Math.floor((now - at) / 60e3), h = Math.round(m / 60);
  return m < 1 ? t("outside.justNow") : m < 120 ? t("outside.minutesAgo", { n: m }) : h < 48 ? t("outside.hoursAgo", { n: h }) : t("day.daysAgo", { n: Math.round(h / 24) });
};
// The provider's app for this phone, else its website, else any app of it. "" if the data has none
export const linkOf = ({ links }, phone) => links[phone] || links.web || links.ios || links.android;
