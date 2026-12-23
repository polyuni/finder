// The study buddy's service, made up on this device: the same answers as sync/worker.js, and nothing is ever sent.
// Kept under "test:buddy": { <write token>: {view, name, pause, zone, since} }
import { fake, now, raw } from "./state.js";

const HOURS_10 = 10 * 3600e3, KEY = "test:buddy";
export const FRIEND = "f".repeat(32); // the link of the made-up friend
const token = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
const links = () => { try { return JSON.parse(raw.get(KEY)) || {}; } catch { return {}; } };
const keep = (all) => raw.set(KEY, JSON.stringify(all));

// Is it switched on? undefined: as the site has it
export const buddySwitch = () => (fake("buddy") ? true : undefined);

const friend = () => ({ name: "Kim", ...(fake("buddy") === "friend" ? { zone: "cab", since: now() - 40 * 60e3 } : { zone: null, since: null }) });
const there = (l) => l.zone && !l.pause && Math.abs(now() - l.since) < HOURS_10;
const seen = (l) => (there(l) ? { zone: l.zone, since: l.since } : { zone: null, since: null });

function place(l, url, body) {
  const want = url.searchParams.has("zone") || url.searchParams.has("left") ? Object.fromEntries(url.searchParams) : body, at = there(l) ? l.zone : null;
  if (l.pause) return;
  if (want.zone) { if (want.zone !== at) Object.assign(l, { zone: want.zone, since: now() }); } else if (!want.left || want.left === at) l.zone = null;
}

// → [status, answer]
export function buddyAnswer(url, method, text) {
  const [, what, more] = url.pathname.match(/^\/buddy\/([^/]+)(?:\/(\w+))?$/) || [], all = links(), body = text ? JSON.parse(text) : {};
  if (what === "new") {
    const write = token(), view = token();
    keep({ ...all, [write]: { view, name: body.name, pause: false, zone: null, since: null } });
    return [200, { write, view }];
  }
  if (method === "GET") {
    const l = Object.values(all).find((x) => x.view === what);
    return what === FRIEND ? [200, friend()] : l ? [200, { name: l.name, ...seen(l) }] : [404, { error: "not found" }];
  }
  const l = all[what];
  if (!l) return [404, { error: "not found" }];
  if (method === "DELETE") { delete all[what]; keep(all); return [200, { erased: true }]; }
  if (more === "pause") Object.assign(l, { pause: body.pause, zone: null });
  if (more === "rotate") l.view = token();
  if (more === "place") place(l, url, body);
  keep(all);
  return [200, more === "place" ? { ...seen(l), pause: l.pause } : more === "rotate" ? { view: l.view } : { pause: l.pause }];
}
