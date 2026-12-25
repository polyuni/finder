// What the guided tour shows (site/js/tour/content.json): a normal Wednesday at 11:00, always the same one. It takes the places, rooms
// and mensas from the data of the site, so run it again when a building or a mensa is new. The counts, bookings and most of the menu
// are invented.   Needs the files of the data branch in site/data:   node scripts/make_tour_content.mjs
import "./words.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { BUILDINGS, distance } from "../site/logic.js";

const DATE = "2027-05-26", WEDNESDAY = 2, SLOTS = 48; // only written here: content.js puts a day of the season that runs in its place
const at = (time) => `${DATE}T${time}:00`; // without a time zone: 11:00 wherever it is opened
const site = new URL("../site/", import.meta.url);
const data = async (file) => JSON.parse(await readFile(new URL(`data/${file}.json`, site), "utf8"));
const [spaces, availability, uzh, forecast, rooms, menus] = await Promise.all(["spaces", "availability", "uzh_spaces", "forecast", "rooms", "menus"].map(data));
const fromHG = (b) => distance(BUILDINGS.HG, BUILDINGS[b]);

/* ---- How full: typical levels, the nearest place first. Green and orange next to each other, a few red ones ---- */
const LEVELS = [38, 64, 27, 55, 44, 71, 33, 86, 20, 58, 41, 30, 67, 24, 48, 82, 36, 52, 15, 61, 29, 45, 74, 22, 39, 57, 31];
const buildingOf = new Map([...spaces.data.map(({ attributes: a }) => [a.roomGlobalIdentifier, a.building]), ...uzh.spaces.map((u) => [`uzh:${u.title}`, u.building])]);
const counted = Object.keys(forecast.spaces).filter((id) => BUILDINGS[buildingOf.get(id)]).sort((a, b) => fromHG(buildingOf.get(a)) - fromHG(buildingOf.get(b)) || a.localeCompare(b));
const levelNow = new Map(counted.map((id, i) => [id, LEVELS[i % LEVELS.length]]));

// Through the day, in % of the level at 11:00
const DAY = { 14: 5, 15: 12, 16: 30, 17: 45, 18: 62, 19: 80, 20: 92, 21: 98, 22: 100, 23: 90, 24: 78, 25: 82, 26: 98, 27: 108, 28: 112, 29: 112, 30: 110, 31: 106, 32: 100, 33: 92, 34: 80, 35: 66, 36: 52, 37: 42, 38: 34, 39: 28, 40: 22, 41: 16, 42: 10, 43: 5 };
const curve = (level, wobble = 0) => Array.from({ length: SLOTS }, (_, k) => Math.min(100, Math.max(0, Math.round(level * (DAY[k] || 0) / 100 + ((k * 7) % 5 - 2) * wobble))));
const week = (value, other = null) => Array.from({ length: 7 }, (_, day) => (day === WEDNESDAY ? value : other));
const usual = (level) => ({ days: week(curve(level), []), basis: week("days", "days"), certainty: week(78), n: week(9, 0), neff: week(8, 0), full: week({ by: null, until: null, days: 0, of: 6 }) });

/* ---- Classrooms: up to three in each building, with the lectures of a normal day ---- */
const LECTURES = [["10:15", "12:00"], ["08:15", "10:00"], ["13:15", "15:00"], ["10:15", "12:00"], ["14:15", "18:00"], ["08:15", "12:00"], ["12:15", "14:00"]];
const perBuilding = new Map();
const classrooms = rooms.rooms.filter(({ building: b, seats }) => {
  const n = perBuilding.get(b) || 0; if (n >= 3 || !(seats > 20)) return false;
  perBuilding.set(b, n + 1); return true;
}).map(({ busy, ...room }, i) => ({ ...room, busy: [["00:00", "07:45"], LECTURES[i % 7], LECTURES[(i * 3 + 2) % 7], ["20:00", "23:59"]].map((span) => span.map(at)) }));

/* ---- The menu: [mensa, line, dish, what is with it, prices, 1 vegetarian or 2 vegan, meat or fish, number of ETH's photo] ---- */
const A = [7, 11.5, 14.5], B = [8.5, 12.5, 15.5], C = [10.5, 13.5, 16.5], U = [6.1, 9, 13], V = [7.5, 10.5, 15];
const DISHES = [
  ["eth:9", "HOME", "Roasted Beef Moussaka", "Rindfleisch | Kartoffel | Auberginen | Tomaten", B, 0, "Rind (Schweiz)", 80513],
  ["eth:9", "GARDEN", "Quorn Schlemmer", "Quorn | Rahmsauce | Gnocchi | Saison Gemüse", A, 1, "", 80512],
  ["eth:9", "STREET", "Panang Chicken Curry", "Poulet | Panang Curry | Asiagemüse | Jasminreis", B, 0, "Huhn (Schweiz)", 80517],
  ["eth:9", "WORLD", "Panang Tofu Curry", "Tofu | Panang Curry | Asiagemüse | Jasminreis", A, 2, "", 80516],
  ["eth:7", "GRILL", "Beef Burger", "Rindfleisch | Brioche | Cheddar | Ofenkartoffeln", C, 0, "Rind (Schweiz)"],
  ["eth:7", "GREEN", "Linsen Dal", "Rote Linsen | Kokosmilch | Basmatireis", B, 2, ""],
  ["eth:3", "PASTA", "Rigatoni Pesto", "Basilikum Pesto | Cherrytomaten | Rucola", B, 1, ""],
  ["eth:3", "PASTA", "Spaghetti Bolognese", "Rindfleisch | Tomatensauce | Reibkäse", B, 0, "Rind (Schweiz)"],
  ["eth:11", "TAGESHIT", "Älplermagronen", "Kartoffeln | Rahm | Röstzwiebeln | Apfelmus", A, 1, ""],
  ["eth:8", "LUNCH", "Poulet Schnitzel", "Panierte Pouletbrust | Kartoffelsalat", C, 0, "Huhn (Schweiz)"],
  ["eth:8", "LUNCH", "Falafel Teller", "Hummus | Tabouleh | Fladenbrot", B, 2, ""],
  ["uzh:untere-mensa", "farm", "Pasta al Forno", "Mediterranes Gemüse, Tomatensauce, Reibkäse", U, 1, ""],
  ["uzh:untere-mensa", "butcher", "Rindsgulasch", "Rindfleisch, Paprika, Spätzli, Rotkraut", V, 0, "Rind, Schweiz"],
  ["uzh:untere-mensa", "garden", "Gemüse Paella", "Safranreis, Erbsen, Peperoni, Zitrone", U, 2, ""],
  ["uzh:obere-mensa", "pure", "Lachsfilet", "Zitronensauce, Salzkartoffeln, Blattspinat", V, 0, "Lachs, Norwegen"],
  ["uzh:obere-mensa", "garden", "Kichererbsen Curry", "Kokosmilch, Basmatireis, Koriander", U, 2, ""],
  ["uzh:platte-14", "ying", "Wok Nudeln", "Eiernudeln, Pak Choi, Sesam", U, 1, ""],
  ["uzh:mensa", "farm", "Spinat Lasagne", "Ricotta, Tomatensauce, Menüsalat", U, 1, ""],
  ["uzh:mensa", "butcher", "Poulet Casimir", "Currysauce, Früchte, Trockenreis", V, 0, "Poulet, Schweiz"],
  ["uzh:mensa", "Hit", "Rindshackbraten", "Rindfleisch, Kartoffelstock, Rüebli", V, 0, "Rind, Schweiz"],
  ["eth:22", "Chicken Satay Bowl", "Chicken Satay Bowl", "Reisnudeln | Gegrilltes Poulet Satay | Grüne Bohnen", [10.9, 15.9, 16.9], 0, "Huhn (Schweiz)", 71786],
  ["eth:22", "Tofu Cashew Bowl", "Tofu Cashew Bowl", "Roter Reis | Marinierter Tofu | Saison Gemüse", [9.9, 14.9, 15.9], 2, "", 71785],
  ["eth:19", "PIZZA", "Pizza Margherita", "Tomatensauce | Mozzarella | Basilikum", B, 1, ""],
  ["eth:19", "PASTA", "Penne Arrabbiata", "Tomatensauce | Peperoncini | Knoblauch", A, 2, ""],
  ["eth:16", "RAMEN", "Shoyu Ramen", "Weizennudeln | Schweinebauch | Ei | Frühlingszwiebeln", C, 0, "Schwein (Schweiz)"],
  ["eth:23", "HOME", "Rindsragout", "Rindfleisch | Polenta | Broccoli", B, 0, "Rind (Schweiz)"],
  ["eth:23", "GARDEN", "Risotto Milanese", "Safran | Parmesan | Zucchetti", A, 1, ""],
];
// The key is a word of its own: nobody's heart or rating belongs to one of these
const dish = ([m, line, name, desc, p, veg, orig, photo], i) => ({
  m: `${m}:lunch`, date: DATE, meal: "lunch", line, name, desc, p, veg, per: null, key: `tour${i + 1}`, ...(orig && { orig }),
  img: photo ? `https://idapps.ethz.ch/cookpit-pub-services/v1/images/${photo}?client-id=ethz-wcms` : "",
});
const cooking = new Set(DISHES.map(([m]) => `${m}:lunch`));
const mensas = Object.fromEntries(Object.entries(menus.mensas).filter(([id]) => cooking.has(id)).map(([id, { name, campus, building, meal, hours, link, uni }]) =>
  [id, { name, campus, building, meal, hours, link, uni, days: { [DATE]: hours }, official: [DATE] }]));

/* ---- The files, as load() in app.js asks for them ---- */
const plain = ({ title, roomGlobalIdentifier, locationPageUrl, description, seats, building, hours, features, has24HourAccess, image }) =>
  ({ title, roomGlobalIdentifier, locationPageUrl, description, seats, building, hours, has24HourAccess, image, features: features.map(({ key }) => ({ key })) });
const files = {
  "spaces.json": { data: spaces.data.map(({ attributes }) => ({ attributes: plain(attributes) })) },
  "availability.json": { data: availability.data.filter((a) => levelNow.has(a.id)).map(({ id }) => ({ id, attributes: { status: "green", occupancyPercentage: levelNow.get(id), timestamp: at("10:58") } })) },
  "uzh_spaces.json": { generated: at("10:58"), spaces: uzh.spaces.filter((u) => /^(UB |Zentral|MathBib)/.test(u.title)).map((u) => ({ ...u, closed: false, pct: levelNow.get(`uzh:${u.title}`) ?? null })) },
  "forecast.json": { generated: at("10:50"), slot: 30, spaces: Object.fromEntries(counted.map((id) => [id, usual(levelNow.get(id))])), ahead: [], periods: [], past: {},
    today: Object.fromEntries(counted.map((id) => [id, curve(levelNow.get(id), 1).map((v, k) => (k < 22 ? v : null))])) },
  "status.json": { at: at("10:59") },
  "rooms.json": { generated: at("06:00"), rooms: classrooms },
  "menus.json": { generated: at("06:00"), mensas, dishes: DISHES.filter(([m]) => mensas[`${m}:lunch`]).map(dish) },
  "weather.json": { generated: at("10:55"), time: at("10:50"), temp: 18, rain: 0, sky: "clear" },
};
const text = JSON.stringify({ about: "Made by scripts/make_tour_content.mjs. Counts, bookings and most dishes are invented.", moment: at("11:00"), files });
await writeFile(new URL("js/tour/content.json", site), text);
console.log(`site/js/tour/content.json: ${Math.round(text.length / 1024)} KB. ${counted.length} places with a count, ${classrooms.length} classrooms, ${files["menus.json"].dishes.length} dishes`);
