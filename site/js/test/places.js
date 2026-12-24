// What people say of places, made up on this device: the same answers as sync/worker.js ("/places…"), and nothing is ever sent.
// The numbers come from the panel's choice and from what you tap yourself, which the app keeps in test mode's sandbox.
import { roomTitle, uniOf } from "../../logic.js";
import { fake, now, appGet } from "./state.js";

const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(now());
// How many others reported what. "One": yours makes it two, then it shows
const OTHERS = { one: { closed: 1, locked: 1 }, closed: { closed: 3 }, full: { full: 4 }, broken: { wifi: 5, power: 2, noise: 3, other: 2 }, locked: { locked: 3 } };
const ROOM_KINDS = ["locked"], isRoom = (key) => key.startsWith("room:");
const down = () => { throw new TypeError("Failed to fetch (test mode)"); };

// Always the same stars for the same place: [average, how many]
function rating(key, mine) {
  const n = [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7), [avg, votes] = isRoom(key) || fake("said") === "none" ? [0, 0] : [2 + n % 7 / 2, 2 + n % 40];
  const all = votes + (mine ? 1 : 0);
  return all ? [Math.round((avg * votes + (mine || 0)) / all * 10) / 10, all] : null;
}
function reports(key, mine) {
  const counts = Object.entries(OTHERS[fake("said")] || {}).filter(([kind]) => ROOM_KINDS.includes(kind) === isRoom(key)), all = Object.fromEntries(counts);
  if (mine) all[mine] = (all[mine] || 0) + 1;
  return Object.fromEntries(Object.entries(all).filter(([, n]) => n > 1));
}
async function keysOf(get) {
  const read = async (file) => { try { return await (await get(`data/${file}`)).json(); } catch { return {}; } };
  const [eth, uzh, rooms] = await Promise.all(["spaces.json", "uzh_spaces.json", "rooms.json"].map(read));
  return [...(eth.data || []).map((x) => x.attributes.title), ...(uzh.spaces || []).map((x) => x.title)].map((title) => `space:${title}`)
    .concat((rooms.rooms || []).map((r) => `room:${roomTitle({ ...r, uni: r.uni || uniOf(r.building) })}`));
}
async function everything(get) {
  const stars = appGet("placeStars", {}), mine = appGet("placeReports", {}), kinds = mine.day === today() ? mine.kinds || {} : {}, keys = await keysOf(get);
  const filled = (make) => Object.fromEntries(keys.map((key) => [key, make(key)]).filter(([, x]) => x && Object.keys(x).length));
  return { day: today(), ratings: filled((key) => rating(key, stars[key])), reports: filled((key) => reports(key, kinds[key])) };
}

// Added to the answer of GET /ratings. "off": as an older service answers
export const placesFor = async (get) => (fake("said") === "off" ? {} : { features: { places: true }, places: await everything(get) });
// The answer to what goes to /places…: [status, answer]. get: the real fetch, for the names of the places
export async function placesAnswer(method, text, get) {
  const how = fake("said");
  if (method === "GET") return [200, await everything(get)];
  if (how === "fails") down();
  if (how === "many") return [429, { error: "too many for now" }];
  if (!how) return [200, {}]; // with the real numbers: they stay as they are
  const { place, stars, kind } = JSON.parse(text);
  return [200, stars === undefined ? { day: today(), reports: reports(place, kind) } : { rating: rating(place, stars) }];
}
