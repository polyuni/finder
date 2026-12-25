// Fakes for the 3D map: the sun, the lights, the weather, and leaving out parts of it.
import { fake, now, appSet, appReal } from "./state.js";

const MIN = 60e3;
const SUN = { midday: { azimuth: 180, elevation: 45 }, low: { azimuth: 235, elevation: 4 }, dusk: { azimuth: 245, elevation: -3 }, night: { azimuth: 330, elevation: -30 } };
// What sun.js uses instead of the real values; lamps: 0 off, 1 on
export const fakeSun = () => ({ ...SUN[fake("sun")], ...(fake("lights") ? { lamps: fake("lights") === "on" ? 1 : 0 } : {}) });

/* ---- data/weather.json, made up from nothing: it may not exist yet ---- */
const VALUES = {
  clear: { temp: 21, rain: 0, sun: 10, radiation: 620, humidity: 45, wind: 9 },
  cloudy: { temp: 12, rain: 0, sun: 0, radiation: 160, humidity: 70, wind: 12 },
  rain: { temp: 6.1, rain: .2, sun: 0, radiation: 60, humidity: 91, wind: 14 },
  heavy_rain: { temp: 15, rain: 3.2, sun: 0, radiation: 40, humidity: 95, wind: 25 },
  snow: { temp: -1.4, rain: .5, sun: 0, radiation: 50, humidity: 96, wind: 8 },
  fog: { temp: 3, rain: 0, sun: 0, radiation: 40, humidity: 99, wind: 2 },
};
export function fakeWeather() {
  const w = fake("weather"), age = w === "stale" ? 45 : 4, at = (m) => new Date(now() - m * MIN).toISOString();
  if (w === "missing") return new Response("", { status: 404 });
  const sky = w === "stale" ? "rain" : w;
  return new Response(JSON.stringify({ generated: at(age), source: "MeteoSwiss", station: "SMA", name: "Zürich / Fluntern", time: at(age + 5), ...VALUES[sky], sky, areas: {} }), { headers: { "Content-Type": "application/json" } });
}

/* ---- Settings and parts ---- */
export function effects(app, v) {
  if (v) appSet("weather", v === "on"); else appReal("weather");
  app.S.wx = v ? v === "on" : JSON.parse(localStorage.getItem("weather")) ?? !(app.S.still && matchMedia("(prefers-reduced-motion: reduce)").matches);
  app.showWhen();
}
export function seasonEffects(app, v) {
  if (v) appSet("seasons", v === "on"); else appReal("seasons");
  app.S.seasons = JSON.parse(localStorage.getItem("seasons")) ?? true;
  app.showWhen();
}
// Shows the map without some of what moves or was added to it: the camera only sees layer 0
const PARTS = {
  lamps: ({ lamps }) => lamps.meshes,
  stops: ({ life }) => [...life.station.meshes, life.shelters.mesh],
  vehicles: ({ life }) => [...life.vehicles.fleets.map((f) => f.mesh), ...life.vehicles.lights || []],
  people: ({ life }) => [life.people, ...life.extra.map((x) => x.people)].flatMap((p) => [p?.folk, p?.hats]),
  boats: ({ life }) => life.boats,
  falling: ({ life }) => life.extra.map((x) => x.points),
  snowmen: ({ life }) => life.extra.flatMap((x) => x.meshes),
};
export function leaveOut(app) {
  const q = app.map3d()?.q; if (!q?.life) return;
  for (const [k, list] of Object.entries(PARTS)) for (const m of list(q)) m?.layers.set(k === fake("parts") ? 1 : 0);
  q.lamps.lit.value = fake("parts") === "lamps" ? 0 : 1; // the light on the ground is part of the ground
  app.map3d().R.shadowMap.needsUpdate = app.map3d().dirty = true;
}
// Another campus, a reload or another season makes those parts anew: the choice is put on them again
export function keepOut(app) {
  let last = {};
  setInterval(() => {
    const q = app.map3d()?.q;
    if (!q?.life || (q === last.q && q.worn === last.worn)) return;
    last = { q, worn: q.worn };
    leaveOut(app);
  }, 200);
}
