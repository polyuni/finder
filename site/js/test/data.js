// Faked data: what data/*.json would say. The files themselves are never touched, only the answer the app gets.
import { fake, now, iso, hhmm } from "./state.js";
import { fakeWeather } from "./map.js";

const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
const LEVEL = { full: 98, almost: 85, half: 55, empty: 4 };

// Which files each choice under "Applies to" covers; "" is all of them
export const FILES = {
  counts: ["availability.json", "eth_extra.json"],
  places: ["spaces.json", "uzh_spaces.json"],
  rooms: ["rooms.json"],
  menus: ["menus.json", "menu_history.json"],
  forecast: ["forecast.json"],
  trucks: ["foodtrucks.json"],
  weather: ["weather.json"],
};
export const covers = (file) => !fake("only") || FILES[fake("only")].includes(file);

const dayFrom = (n) => iso(new Date(now() + n * DAY));
const window3 = () => Array.from({ length: 22 }, (_, i) => dayFrom(i - 7)); // last week, this one and the next

/* ---- How old the data is ---- */
// A time in the data, moved along with the faked clock so that its age stays the real one, or made fresh or old
const stampFor = (file) => (t) => {
  const real = +new Date(t), age = covers(file) ? fake("age") : "";
  if (!t || !real) return t;
  if (age === "fresh") return new Date(now() - 2 * MIN).toISOString();
  if (age === "old") return new Date(now() - 2 * HOUR).toISOString();
  return fake("clock") ? new Date(real + now() - Date.now()).toISOString() : t;
};
const restamp = (file, data) => {
  const s = stampFor(file);
  if (data.generated) data.generated = s(data.generated);
  if (data.at) data.at = s(data.at);
  for (const { attributes: a } of Array.isArray(data.data) ? data.data : []) if (a.timestamp) a.timestamp = s(a.timestamp);
  return data;
};

/* ---- Study places ---- */
const shutNow = () => ["closed", "until"].includes(fake("places"));
const EDIT = {
  "availability.json"(data) {
    const p = fake("places"), pct = LEVEL[p]; if (!p || p === "until") return;
    for (const { attributes: a } of data.data) {
      for (const k of ["occupancy", "occupancyPercentage", "timestamp", "maxPeople"]) delete a[k];
      a.status = p === "closed" ? "closed" : p === "none" ? "unknown" : "green";
      if (pct != null) Object.assign(a, { occupancyPercentage: pct, occupancy: pct, maxPeople: 100, timestamp: new Date(now() - MIN).toISOString() });
    }
  },
  "uzh_spaces.json"(data) {
    const p = fake("places"); if (!p || p === "until") return;
    for (const s of data.spaces) { s.pct = LEVEL[p] ?? null; s.closed = p === "closed"; }
  },
  "eth_extra.json"(data) { if (fake("places")) data.places = {}; },
  "forecast.json"(data) {
    const f = fake("forecast");
    if (f === "none") Object.assign(data, { spaces: {}, today: {}, past: {} });
    if (f === "fills") for (const s of Object.values(data.spaces)) s.full = Array.from({ length: 7 }, () => ({ by: "10:00", until: "16:00", days: 5, of: 5 }));
  },

  /* ---- Classrooms: one booking late at night keeps a day known, else the site predicts it ---- */
  "rooms.json"(data) {
    const r = fake("rooms"); if (!["free", "booked"].includes(r)) return;
    const from = r === "free" ? "23:00" : "00:00", busy = window3().map((d) => [`${d}T${from}:00`, `${d}T23:59:00`]);
    for (const room of data.rooms) room.busy = busy;
  },

  /* ---- Mensas ---- */
  "menus.json"(data) {
    const m = fake("mensas"); if (!m) return;
    const days = window3();
    for (const x of Object.values(data.mensas)) x.days = ["nomenu", "open"].includes(m) ? Object.fromEntries(days.map((d) => [d, x.hours])) : {};
    if (m !== "open") { data.dishes = []; return; }
    // the day with the most dishes, on every day
    const on = {}; for (const d of data.dishes) (on[d.date] ??= []).push(d);
    const best = Object.values(on).sort((a, b) => b.length - a.length)[0] || [];
    data.dishes = days.flatMap((date) => best.map((d) => ({ ...d, date })));
  },
  "menu_history.json"(data) { if (fake("mensas") && fake("mensas") !== "open") for (const k of Object.keys(data)) delete data[k]; },

  "foodtrucks.json"(data) {
    const t = fake("trucks"); if (!t) return;
    const keys = Object.keys(data.trucks).slice(0, 4), places = Object.keys(data.places);
    const at = (h) => hhmm(new Date(Math.min(+new Date(now()).setHours(23, 59, 0, 0), Math.max(+new Date(now()).setHours(0, 0, 0, 0), now() + h * HOUR))));
    const [from, to] = t === "left" ? [at(-3), at(-1)] : t === "later" ? [at(1), at(3)] : [at(-1), at(2)];
    data.visits = t === "none" ? [] : window3().flatMap((date) => keys.map((k, i) => ({ t: k, place: places[i % places.length], date, from, to, where: "", sold: t === "sold" })));
  },
};

/* ---- Closures with an end date go into data/closures.txt, as real ones do ---- */
const real = async (fetchReal, file) => { try { return await (await fetchReal(`data/${file}`, { cache: "no-store" })).json(); } catch { return {}; } };
async function closures(text, fetchReal) {
  const who = new Set();
  if (fake("places") === "until") {
    for (const { attributes: a } of (await real(fetchReal, "spaces.json")).data || []) who.add(a.roomGlobalIdentifier);
    for (const s of (await real(fetchReal, "uzh_spaces.json")).spaces || []) who.add(s.building);
  }
  if (fake("rooms") === "until") for (const r of (await real(fetchReal, "rooms.json")).rooms || []) who.add(r.building);
  if (fake("mensas") === "until") for (const m of Object.values((await real(fetchReal, "menus.json")).mensas || {})) who.add(m.building);
  return `${text}\n${[...who].map((w) => `${dayFrom(-1)} ${dayFrom(5)} ${w} test mode`).join("\n")}\n`;
}

// Is anything about this file faked? If not, the app gets the real answer as it is.
const touched = (file) => fake("clock") || (fake("age") && covers(file)) || {
  "availability.json": fake("places"), "uzh_spaces.json": fake("places"), "eth_extra.json": fake("places"), "forecast.json": fake("forecast"),
  "rooms.json": fake("rooms"), "menus.json": fake("mensas"), "menu_history.json": fake("mensas"), "foodtrucks.json": fake("trucks"),
  "closures.txt": shutNow() || fake("rooms") === "until" || fake("mensas") === "until",
}[file];

export async function fakeFile(file, res, fetchReal) {
  if (file === "weather.json" && fake("weather")) return fakeWeather();
  if (!res.ok || !touched(file)) return res;
  if (file === "closures.txt") return new Response(await closures(await res.text(), fetchReal));
  const data = await res.json();
  if (data && typeof data === "object") { restamp(file, data); EDIT[file]?.(data); }
  return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
}
