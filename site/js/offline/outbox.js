// What was tapped without a connection and goes to the service later: stars for dishes, stars and reports for places.
//   outbox  { dish: { key: 0–5 }, stars: { key: 0–5 }, reports: { day, kinds: { key: kind or null } } }
// As with the favorites (sync.js) it is written down first and sent then, and leaves the list only once the service has said yes. There is
// one entry for a dish or place, the last one: so each is sent once, and the service counts a device once anyway.
// A report is about today: it isn't sent any more on another day.
import { nowMs } from "../../clock.js";
import { askService } from "../service.js";

export const zurichDay = (ms = nowMs()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(ms); // "2026-12-24"

const EMPTY = { dish: {}, stars: {}, reports: { day: "", kinds: {} } };
const read = () => { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem("outbox")) }; } catch { return EMPTY; } };
function write(box) {
  const none = ![box.dish, box.stars, box.reports.kinds].some((x) => Object.keys(x).length);
  try { if (none) localStorage.removeItem("outbox"); else localStorage.setItem("outbox", JSON.stringify(box)); } catch { /* private mode: not kept */ }
}
export function later(what, key, value, day = "") {
  const box = read();
  if (what !== "reports") return write({ ...box, [what]: { ...box[what], [key]: value } });
  const kinds = box.reports.day === day ? box.reports.kinds : {};
  return write({ ...box, reports: { day, kinds: { ...kinds, [key]: value } } });
}
const listOf = (box, what) => (what === "reports" ? box.reports.kinds : box[what]);
const waiting = (what, key) => key in listOf(read(), what);
// Off the list. With a value only if it is still that one, and wasn't changed again on its way
export function done(what, key, value) {
  if (!waiting(what, key) || (value !== undefined && listOf(read(), what)[key] !== value)) return;
  const box = structuredClone(read()); delete listOf(box, what)[key]; write(box);
}

const WAYS = {
  dish: (key, r, device) => ["/ratings", { device, key, r }],
  stars: (key, stars, device) => ["/places/rate", { device, place: key, stars }],
  reports: (key, kind, device) => ["/places/report", { device, place: key, kind }],
};
/* Sends what waits, one after the other. device(): the random number of this device, arrived(what, key, answer).
   Stops at the first one that doesn't get through: it stays, with all after it */
async function sendAll({ device, arrived }) {
  const box = read(); if (box.reports.day && box.reports.day !== zurichDay()) write({ ...box, reports: EMPTY.reports });
  for (const what of ["reports", "stars", "dish"]) for (const [key, value] of Object.entries(listOf(read(), what))) {
    if (!waiting(what, key)) continue;
    const { status, answer } = await askService(...WAYS[what](key, value, device()));
    if (status === 0 || status === 429 || status >= 500) return;
    done(what, key, value); // also when it was refused: it would be refused again
    if (status === 200) arrived(what, key, answer);
  }
}
let sending = null;
export function flush(app) {
  // two tabs don't send the same: the second one leaves it to the first
  const alone = () => (navigator.locks ? navigator.locks.request("outbox", { ifAvailable: true }, (lock) => lock && sendAll(app)) : sendAll(app));
  return sending ??= alone().finally(() => { sending = null; });
}
