// The study buddy's calls to the sync service (sync/worker.js, "/buddy/…"), and what this device keeps of it:
//   buddyMe  {write, view, name, pause, made}  your own link. Whoever has "write" can move you: it is only ever sent to the service
//   buddies  [{view, name, added}]             the friends whose link was opened here
// Where somebody is stays in memory only.
import { nowMs } from "../../clock.js";
import { SYNC_URL } from "../../sync.js";

export const MAX_FRIENDS = 10;
// For 5 minutes a new link may not be known everywhere: "not found" then only means "not yet"
export const isNew = (made) => Math.abs(nowMs() - made) < 5 * 60e3;
const read = (key, none) => { try { return JSON.parse(localStorage.getItem(key)) ?? none; } catch { return none; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: not kept */ } };

export const me = () => read("buddyMe", null);
export const friends = () => read("buddies", []);
export const forgetMe = () => { try { localStorage.removeItem("buddyMe"); } catch { /* nothing was kept */ } };

// error.gone: the service doesn't know this link (any more). An older service without these routes says something else
async function call(method, path, body) {
  const res = await fetch(`${SYNC_URL}/buddy/${path}`, {
    method, cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const answer = await res.json().catch(() => null);
  if (!res.ok || !answer) throw Object.assign(new Error(`buddy ${method}: ${res.status}`), { gone: res.status === 404 && answer?.error === "not found" });
  return answer;
}

/* ---- Your own link ---- */
async function own(method, what = "", body) {
  const { write: token, made } = me();
  try { return await call(method, `${token}${what}`, body); } catch (e) {
    if (isNew(made)) e.gone = false;
    throw e;
  }
}
export async function create(name) {
  const { write: token, view } = await call("POST", "new", { name });
  write("buddyMe", { write: token, view, name, pause: false, made: nowMs() });
}
export const place = (zone) => own("POST", "/place", { zone });
export async function pause(on) {
  await own("POST", "/pause", { pause: on });
  write("buddyMe", { ...me(), pause: on });
}
export async function rotate() {
  const { view } = await own("POST", "/rotate");
  write("buddyMe", { ...me(), view });
}
export async function erase() {
  await own("DELETE").catch((e) => { if (!e.gone) throw e; }); // already gone is fine too
  forgetMe();
}
export const linkOf = (view) => `${new URL("./", location.href).href.replace(/[?#].*/, "")}#buddy=${view}`;
// For the phone's automation: the zone is in the address, so that it works without a body
export const phoneAddress = (query = "") => `${SYNC_URL}/buddy/${me().write}/place${query}`;

/* ---- Friends ---- */
export const look = (view) => call("GET", view); // → {name, zone, since}
export const addFriend = (view) => write("buddies", [...friends(), { view, name: "", added: nowMs() }]);
export const dropFriend = (view) => write("buddies", friends().filter((f) => f.view !== view));
export function nameFriend(view, name) {
  if (friends().some((f) => f.view === view && f.name !== name)) write("buddies", friends().map((f) => (f.view === view ? { ...f, name } : f)));
}
