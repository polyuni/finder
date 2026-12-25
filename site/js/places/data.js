// What is known of the stars and reports: everybody's numbers from the service, and on this device your own.
//   placeStars    {key: 1–5}                 the stars you gave
//   placeReports  {day, kinds: {key: kind}}  what you reported today
// A key is the one of the favorites, "space:HG E 30.7" or "room:HG F 7". A report counts for its day in Zurich, wherever the device is.
import { nowMs } from "../../clock.js";
import { isPoor } from "../offline/net.js";
import { done, later, zurichDay } from "../offline/outbox.js";
import { askService } from "../service.js";
export { zurichDay } from "../offline/outbox.js";

export const KINDS = { space: ["closed", "full", "wifi", "power", "noise", "other"], room: ["locked"] };
export const kindsOf = (key) => KINDS[key.split(":")[0]] || [];
export const ENOUGH = 2; // the service sends fewer to nobody, and neither would the site show them
const OLD = 2 * 60e3;

const read = (key, none) => { try { return JSON.parse(localStorage.getItem(key)) ?? none; } catch { return none; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: not kept */ } };


/* ---- Everybody's: null while the service doesn't have it ---- */
let all = null, learnedAt = 0;
const isMap = (x) => !!x && typeof x === "object" && !Array.isArray(x);
export function learn(now) {
  all = isMap(now) ? { day: String(now.day), ratings: isMap(now.ratings) ? { ...now.ratings } : {}, reports: isMap(now.reports) ? { ...now.reports } : {} } : null;
  learnedAt = nowMs();
}
export const known = () => !!all;
// Asks again if what is known is some minutes old, for a popup that opens. True if there is something new
export async function refresh() {
  if (!all || Math.abs(nowMs() - learnedAt) < OLD) return false;
  learnedAt = nowMs(); // once is enough, also if it fails
  const { status, answer } = await askService("/places");
  if (status !== 200 || !isMap(answer)) return false;
  learn(answer); return true;
}

// { avg, n }, or null while nobody rated it
export function ratingOf(key) {
  const r = all?.ratings[key];
  return Array.isArray(r) && r[0] >= 1 && r[0] <= 5 && r[1] >= 1 ? { avg: r[0], n: r[1] } : null;
}
// Today's reports that enough people sent, as [[kind, how many], …], the most first. Those of another day are over
export function reportsOf(key) {
  const reports = all && all.day === zurichDay() ? all.reports[key] : null;
  if (!isMap(reports)) return [];
  return kindsOf(key).map((kind) => [kind, reports[kind]]).filter(([, n]) => Number.isInteger(n) && n >= ENOUGH).sort((a, b) => b[1] - a[1]);
}

/* ---- Yours ---- */
export const myStars = (key) => { const n = read("placeStars", {})[key]; return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 0; };
const today = () => { const mine = read("placeReports", null), day = zurichDay(); return mine?.day === day && isMap(mine.kinds) ? mine : { day, kinds: {} }; };
export const myReport = (key) => { const kind = today().kinds[key]; return kindsOf(key).includes(kind) ? kind : null; };

const without = (map, key) => Object.fromEntries(Object.entries(map).filter(([k]) => k !== key));
const put = (map, key, value) => (value ? { ...map, [key]: value } : without(map, key));

/* ---- Sending: "ok", "many" when the service says it is too much for now, "later" when it can't be reached: then it is kept here and
   goes out by itself (js/offline/outbox.js), a report only today. "failed": the service doesn't want it ---- */
const outcome = (status) => (status === 429 ? "many" : "failed");
const keepStars = (key, stars) => write("placeStars", put(read("placeStars", {}), key, stars));
const keepReport = (key, kind) => { const mine = today(); write("placeReports", { day: mine.day, kinds: put(mine.kinds, key, kind) }); };
async function send(what, path, key, value, body) {
  const answered = isPoor() ? { status: 0 } : await askService(path, body);
  if (answered.status && answered.status < 500) { done(what, key); return answered; } // an older one that still waited is over
  later(what, key, value, zurichDay()); return { status: 0 };
}
export async function sendStars(key, stars, device) {
  const { status, answer } = await send("stars", "/places/rate", key, stars, { device, place: key, stars });
  if (status && status !== 200) return outcome(status);
  keepStars(key, stars); if (!status) return "later";
  starsArrived(key, answer); return "ok";
}
export async function sendReport(key, kind, device) {
  const { status, answer } = await send("reports", "/places/report", key, kind, { device, place: key, kind });
  if (status && status !== 200) return outcome(status);
  keepReport(key, kind); if (!status) return "later";
  reportArrived(key, answer); return "ok";
}
function starsArrived(key, answer) { if (all && isMap(answer) && "rating" in answer) all.ratings = put(all.ratings, key, answer.rating); }
function reportArrived(key, answer) {
  if (!all || !isMap(answer?.reports)) return;
  if (answer.day !== all.day) Object.assign(all, { day: answer.day, reports: {} }); // midnight has passed
  all.reports = put(all.reports, key, answer.reports);
}
// What waited has been sent
export const arrived = (what, key, answer) => (what === "stars" ? starsArrived : reportArrived)(key, answer);
