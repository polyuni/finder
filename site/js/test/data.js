// Faked data: what data/*.json would say. The files themselves are never touched, only the answer the app gets.
import { fake, setFake, now, iso, hhmm } from "./state.js";
import { fakeWeather } from "./map.js";
import { WORLD } from "./dayplan.js";

const asIf = (id) => fake(id) || WORLD[fake("dayplan")]?.[id]; // what is chosen, else what the day plan's control needs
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
const dated = (id) => ["until", "reopen"].includes(fake(id)); // closed until a date: closures() below
// How sure the forecast is, and what it is made of: the same for every place on each weekday that has one
const SURE = {
  high: { certainty: 88, n: 12, neff: 12, basis: "weekday", mixed: false },
  early: { certainty: 21, n: 3, neff: 3, basis: "weekday", mixed: false },
  mixed: { certainty: 37, n: 8, neff: 4, basis: "days", mixed: true },
  none: { certainty: null, n: 1, neff: .5, basis: "weekday", mixed: true },
};
// Each dish of a mensa only on its first day, so no published menu has it again
const onlyOnce = (dishes) => {
  const seen = new Set(), key = (d) => `${d.m}|${d.key}`;
  return dishes.filter((d) => !seen.has(key(d)) && seen.add(key(d)));
};
const EDIT = {
  "availability.json"(data) {
    const p = fake("places"), pct = LEVEL[p]; if (!p || dated("places")) return;
    for (const { attributes: a } of data.data) {
      for (const k of ["occupancy", "occupancyPercentage", "timestamp", "maxPeople"]) delete a[k];
      a.status = p === "closed" ? "closed" : p === "none" ? "unknown" : "green";
      if (pct != null) Object.assign(a, { occupancyPercentage: pct, occupancy: pct, maxPeople: 100, timestamp: new Date(now() - MIN).toISOString() });
    }
  },
  "uzh_spaces.json"(data) {
    const p = fake("places"); if (!p || dated("places")) return;
    for (const s of data.spaces) { s.pct = LEVEL[p] ?? null; s.closed = p === "closed"; }
  },
  "eth_extra.json"(data) { if (fake("places")) data.places = {}; },
  "forecast.json"(data) {
    const f = fake("forecast");
    if (fake("dayplan")) for (const s of Object.values(data.spaces)) s.basis_phase = Array(7).fill("semester"); // else the levels are only those of the holidays
    if (f === "none") Object.assign(data, { spaces: {}, ahead: [], today: {}, past: {} });
    const all = [data, ...(data.ahead || [])].flatMap((x) => Object.values(x.spaces)); // the levels of the next period too
    if (f === "fills") for (const s of all) s.full = Array.from({ length: 7 }, () => ({ by: "10:00", until: "16:00", days: 5, of: 5 }));
    const sure = Object.entries(SURE[fake("certainty")] || {});
    for (const s of all) { const has = s.n.map(Boolean); for (const [k, v] of sure) s[k] = has.map((x) => (x ? v : null)); }
  },

  /* ---- Classrooms: one booking late at night keeps a day known, else the site predicts it ---- */
  "rooms.json"(data) {
    const r = asIf("rooms"); if (!["free", "booked"].includes(r)) return;
    const from = r === "free" ? "23:00" : "00:00", busy = window3().map((d) => [`${d}T${from}:00`, `${d}T23:59:00`]);
    for (const room of data.rooms) room.busy = busy;
  },

  /* ---- Mensas ---- */
  "menus.json"(data) {
    const a = fake("allergens"), m = asIf("mensas");
    if (["due", "first"].includes(fake("dishwhen"))) data.dishes = onlyOnce(data.dishes);
    if (a === "none") for (const d of data.dishes) { delete d.allerg; delete d.trace; }
    if (a === "new") for (const d of data.dishes) d.allerg = [...(d.allerg || []), "New name"];
    if (!m) return;
    const days = window3();
    for (const x of Object.values(data.mensas)) {
      const on = ["nomenu", "open"].includes(m) ? days : [];
      Object.assign(x, { days: Object.fromEntries(on.map((d) => [d, x.hours])), official: days }); // "official": also on a holiday
    }
    if (m !== "open") { data.dishes = []; return; }
    // the day with the most dishes, on every day
    const on = {}; for (const d of data.dishes) (on[d.date] ??= []).push(d);
    const best = Object.values(on).sort((a, b) => b.length - a.length)[0] || [];
    data.dishes = days.flatMap((date) => best.map((d) => ({ ...d, date })));
  },
  "menu_history.json"(data) {
    if (asIf("mensas") && asIf("mensas") !== "open") for (const k of Object.keys(data)) delete data[k];
    const w = fake("dishwhen"); if (!w) return;
    const ago = { due: [42, 21], first: [] }[w], old = { 42: dayFrom(-42), 21: dayFrom(-21) };
    for (const [k, seen] of Object.entries(data)) if (Array.isArray(seen)) data[k] = ago.flatMap((n) => seen.slice(0, 1).map(([, m, name]) => [old[n], m, name]));
    data["a dish long ago"] = [[old[42], "", ""]]; // the history has a first day
  },

  "foodtrucks.json"(data) {
    const t = fake("trucks"), look = fake("trucklook"); if (look) truckLook(data, look);
    if (!t) return;
    const keys = Object.keys(data.trucks).slice(0, 5), places = Object.keys(data.places);
    const at = (h) => hhmm(new Date(Math.min(+new Date(now()).setHours(23, 59, 0, 0), Math.max(+new Date(now()).setHours(0, 0, 0, 0), now() + h * HOUR))));
    const [from, to] = t === "left" ? [at(-3), at(-0.5)] : t === "later" ? [at(1), at(3)] : [at(-1), at(2)];
    const mark = { sold: { sold: true }, cancelled: { cancelled: true }, unsure: { unsure: "lectures" }, season: { off: "season" } }[t];
    const visit = (date, k, i) => ({ t: k, place: places[i % places.length], pos: SPOTS[places[i % places.length]] || SPOTS.irchel, date, from, to, where: "", ...mark });
    data.visits = t === "none" ? [] : window3().filter((d) => new Date(`${d}T12:00`).getDay() % 6).flatMap((date) => keys.map((k, i) => visit(date, k, i)));
    data.season = { ...data.season, spans: truckSeason(t) };
  },
};
/* ---- "Closing": every place, mensa and food truck closes at the same time, the ones an ETH card opens day and night stay as they are.
   That time is kept, so the minutes really run down; when the clock is set to another time it moves along ---- */
const CLOSES_IN = { 50: 50, 10: 10, closed: -1 }; // minutes
function closingTime() {
  const c = fake("closing"), name = c.name || c, full = (ms) => Math.floor(ms / MIN) * MIN;
  if (Math.abs((c.name ? c.at : 0) - now()) > 2 * HOUR) setFake("closing", { name, at: full(now()) + CLOSES_IN[name] * MIN });
  const { at } = fake("closing"), day = +new Date(at).setHours(0, 0, 0, 0);
  return [hhmm(new Date(Math.max(day, at - 6 * HOUR))), hhmm(new Date(at))];
}
const CLOSING = {
  "spaces.json"(data, from, to) {
    for (const { attributes: a } of data.data) if (!a.has24HourAccess) a.hours = [`Mon - Sun: ${from} - ${to}`.replace(/:(\d\d)/g, ".$1")];
  },
  "availability.json"(data) { for (const { attributes: a } of data.data) if (a.status === "closed") a.status = "unknown"; },
  "uzh_spaces.json"(data, from, to) { for (const s of data.spaces) Object.assign(s, { hours: [`Mon - Sun: ${from} - ${to}`.replace(/:(\d\d)/g, ".$1")], closed: false }); },
  "menus.json"(data, from, to) {
    for (const x of Object.values(data.mensas)) { x.hours = `${from}–${to}`; for (const d of Object.keys(x.days || {})) x.days[d] = x.hours; }
  },
  "foodtrucks.json"(data, from, to) { for (const v of data.visits) if (v.date === iso(new Date(now()))) Object.assign(v, { from, to }); },
};
// Where the pretend trucks stand
const SPOTS = { polyterrasse: [47.37617, 8.54671], "eth-zentrum": [47.37758, 8.54683], zb: [47.37411, 8.5452], hoenggerberg: [47.40781, 8.50838], irchel: [47.39751, 8.54932] };
// ETH's season: all these days are in it, or it ended last week and begins again in three
const truckSeason = (t) => {
  const spans = t === "season" ? [[dayFrom(-100), dayFrom(-7)], [dayFrom(21), dayFrom(120)]] : [[dayFrom(-100), dayFrom(100)]];
  return { Zentrum: spans, "Hönggerberg": spans };
};
// What is known about each truck: with a menu (made up), with one from long ago, or bare: no photo, logo, website or menu
function truckLook(data, look) {
  const dishes = [{ name: "Test bowl with tofu", price: "14.50", veg: "vegan" }, { name: "Test momo, spinach", price: "12", veg: "vegetarian" }, { name: "Test curry", price: "16.50" }, { name: "Dish of the week" }];
  for (const t of Object.values(data.trucks)) {
    for (const k of ["menu", "menuPage", ...(look === "bare" ? ["photos", "photosFrom", "logo", "web", "about", "pay", "tags"] : [])]) delete t[k];
    if (look === "menu" || look === "oldmenu") Object.assign(t, { web: "https://example.com/", menu: { source: "https://example.com/menu", checked: dayFrom(look === "menu" ? -5 : -120), dishes } });
  }
}

/* ---- Closures with an end date go into data/closures.txt, as real ones do ---- */
// "Many places closed": four of ten study places, classrooms (whole buildings) and mensas, without a holiday. Not the food trucks: only
// a closure of a whole university sends them away
const MANY = 0.4;
const real = async (fetchReal, file) => { try { return await (await fetchReal(`data/${file}`, { cache: "no-store" })).json(); } catch { return {}; } };
// "reopen": the lines also say why it is closed, by a note or only a reason, and when it opens again
const DETAILS = { places: "reason=holiday reopen=08:00-20:00 Christmas", rooms: "reason=renovation reopen=07:00-22:00", mensas: "reopen=11:00-14:00 New kitchen" };
const WHO = { // whom a line names: each place by its id, else the buildings
  places: async (get) => [...((await get("spaces.json")).data || []).map((x) => x.attributes.roomGlobalIdentifier),
    ...((await get("uzh_spaces.json")).spaces || []).map((x) => `uzh:${x.title.replace(/ /g, "_")}`)],
  rooms: async (get) => ((await get("rooms.json")).rooms || []).map((r) => r.building),
  mensas: async (get) => Object.values((await get("menus.json")).mensas || {}).map((m) => m.building),
};
// Six more days, or longer while a real closure would follow right after: otherwise the site shows the end of that one
function lastDay(text) {
  const byStart = [...text.matchAll(/^(\S+)\s+(?:(\d{4}-\S+)\s+)?\S/gm)].sort(([, a], [, b]) => a.localeCompare(b));
  let to = dayFrom(5);
  for (const [, a, b = a] of byStart) if (b > to && a <= iso(new Date(+new Date(`${to}T12:00`) + DAY))) to = b;
  return to;
}
async function manyClosed(days, fetchReal) {
  const get = (file) => real(fetchReal, file), rooms = {};
  for (const b of await WHO.rooms(get)) rooms[b] = (rooms[b] || 0) + 1;
  const total = Object.values(rooms).reduce((a, n) => a + n, 0), big = Object.keys(rooms).sort((a, b) => rooms[b] - rooms[a]), shut = [];
  for (let n = 0; n < total * MANY; n += rooms[shut.at(-1)]) shut.push(big[shut.length]);
  const some = (L) => L.slice(0, Math.ceil(L.length * MANY)), who = [...some(await WHO.places(get)), ...shut, ...some([...new Set(await WHO.mensas(get))])];
  return [...new Set(who)].map((x) => `${days} ${x} reason=renovation`);
}
async function closures(text, fetchReal) {
  const lines = [], days = `${dayFrom(-1)} ${lastDay(text)}`, c = asIf("closures");
  if (c === "holiday") lines.push(`${iso(new Date(now()))} ALL uni=all reason=holiday src=auto Test holiday`);
  if (c === "except") lines.push(`${days} ALL reason=holiday Test holiday`, `${days} HG open=10:00-16:00`);
  if (c === "many") lines.push(...await manyClosed(days, fetchReal));
  if (c === "none") return "";
  for (const id of Object.keys(WHO).filter(dated)) {
    const details = fake(id) === "reopen" ? DETAILS[id] : "";
    for (const who of new Set(await WHO[id]((file) => real(fetchReal, file)))) lines.push(`${days} ${who} ${details}`);
  }
  return [...lines, text].join("\n"); // of two alike the first one counts
}

/* ---- Exams: the sessions on the list, and faked exam hours (data/exam_hours.txt may not exist yet) ---- */
export async function examSessions() {
  try { return (await (await fetch("data/forecast.json", { cache: "no-store" })).json()).periods.filter((p) => p.kind === "exam"); } catch { return []; }
}
async function examHours(fetchReal) {
  if (fake("examhours") === "none") return "";
  const eth = ((await real(fetchReal, "spaces.json")).data || []).map((x) => x.attributes).filter((a) => !a.has24HourAccess);
  return [...eth.filter((_, i) => i % 5 === 0).map((a) => a.roomGlobalIdentifier), "uzh:MathBib"]
    .map((who) => `${dayFrom(-1)} ${dayFrom(27)} ${who} 06:00-23:30 test`).join("\n");
}

// What health.py writes when a list of holidays can't be read: the site goes on with the last good lines
const brokenSource = () => {
  const since = new Date(now() - 4 * DAY).toISOString(), at = new Date(now() - MIN).toISOString();
  return { checked: at, ok: false, since, notified: since, problems: [`UZH's list of holidays (closures) is odd since ${since.slice(0, 10)}, the last good lines stay: the table isn't there`] };
};

// Is anything about this file faked? If not, the app gets the real answer as it is.
const touched = (file) => fake("clock") || (fake("age") && covers(file)) || (fake("closing") && CLOSING[file]) || {
  "availability.json": fake("places"), "uzh_spaces.json": fake("places"), "eth_extra.json": fake("places"), "forecast.json": fake("forecast") || fake("certainty") || fake("dayplan"),
  "rooms.json": asIf("rooms"), "menus.json": asIf("mensas") || fake("dishwhen"), "menu_history.json": asIf("mensas") || fake("dishwhen"), "foodtrucks.json": fake("trucks") || fake("trucklook"),
  "closures.txt": dated("places") || dated("rooms") || dated("mensas") || (asIf("closures") && asIf("closures") !== "broken"),
}[file];

export async function fakeFile(file, res, fetchReal) {
  if (file === "weather.json" && fake("weather")) return fakeWeather();
  if (file === "health.json" && fake("closures") === "broken") return new Response(JSON.stringify(brokenSource()));
  if (file === "exam_hours.txt") return fake("examhours") ? new Response(await examHours(fetchReal)) : res;
  if (!res.ok || !touched(file)) return res;
  if (file === "closures.txt") return new Response(await closures(await res.text(), fetchReal));
  const data = await res.json();
  if (data && typeof data === "object") { restamp(file, data); EDIT[file]?.(data); if (fake("closing")) CLOSING[file]?.(data, ...closingTime()); }
  return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
}
