// Favourites sync across devices with a sync code (no account). The list and the map both use this.
// The code is stored on the device; the favourites themselves stay in localStorage ("favs") as before,
// and the sync service (sync/worker.js on Cloudflare) keeps one shared copy per code.
//
// How changes travel: a star tap is queued as a change ("add X" / "remove X", in "favsOps") and then applied
// to the *latest* shared list (fetch, apply, upload), so a device that hasn't refreshed in a while can't
// overwrite another device's stars. Queued changes survive closing the app and are sent on the next start.
// "favsRev" is the version of the shared list this device last saw (the "updated" value, a unique number).

// ♥ and stars on dishes (mensa.js: "dishes" for every mensa, "dishesAt" for one mensa) travel the same way, as
// changed entries in "dishOps": [store, key, entry or null]. They go up only once the sync service says it keeps
// them (its answer has "likes"): an older service gets the saved places alone, as before.

import { realMs } from "./clock.js";
import { t } from "./js/i18n.js";

// Address of the sync service (a Cloudflare Worker, see README "Favourites sync"). Empty: sync is off and hidden.
export const SYNC_URL = "https://polyuni-sync.lolhalolha131.workers.dev";

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const syncCode = () => read("syncCode", "");
export const syncOn = () => !!(SYNC_URL && syncCode());
export const lastSynced = () => read("syncedAt", 0);
export const validCode = (c) => /^[a-z]{3,10}-[a-z]{3,10}-\d{4}$/.test(c);
export const cleanCode = (c) => String(c).trim().toLowerCase().replace(/\s+/g, "-");

const WORDS1 = ["blue", "green", "red", "gold", "silver", "quiet", "happy", "brave", "calm", "swift", "bright", "lucky",
  "sunny", "misty", "cosy", "fresh", "wild", "proud", "kind", "clever", "gentle", "bold", "rapid", "sleepy",
  "snowy", "windy", "early", "late", "tiny", "giant", "noble", "polar"];
const WORDS2 = ["tiger", "otter", "panda", "falcon", "fox", "koala", "lynx", "heron", "beaver", "badger", "eagle", "owl",
  "dolphin", "marmot", "ibex", "zebra", "llama", "walrus", "gecko", "hedgehog", "raven", "salmon", "turtle", "whale",
  "bison", "crane", "moose", "puffin", "squirrel", "swan", "wolf", "yak"];
const pick = (xs, r) => xs[r % xs.length];
export function newCode() {
  const r = crypto.getRandomValues(new Uint32Array(3));
  return `${pick(WORDS1, r[0])}-${pick(WORDS2, r[1])}-${String(r[2] % 10000).padStart(4, "0")}`;
}
// A version number no other upload will have (milliseconds × 1000 + random, still an exact number in JS).
// Always the real time, also in test mode: this one is compared between devices
const newRev = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);

async function call(method, code, body) {
  const res = await fetch(`${SYNC_URL}/favs/${code}`, {
    signal: AbortSignal.timeout?.(20e3), // with bad reception nothing would come after it, everything here waits for its turn
    method, cache: "no-store", keepalive: method === "PUT", // keepalive: the upload finishes even if the app closes
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  // 410: whoever has the account of this code deleted or changed it (js/login/), so nobody can use it any more
  if (!res.ok) throw Object.assign(new Error(`sync ${method}: ${res.status}`), res.status === 410 && { code: "gone" });
  return res.json();
}

const sameList = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// Recent changes, kept on this device only (last 20): {t, from: "here" | "other" | "sync", add: [keys], del: [keys], note}
const LOG_MAX = 20;
function log(entry) { write("syncLog", [{ t: realMs(), ...entry }, ...read("syncLog", [])].slice(0, LOG_MAX)); }
export const history = () => read("syncLog", []);
const count = (n = read("favs", []).length) => t("sync.count", { n });

// Fetch the shared list, apply this device's queued changes on top, upload if anything was queued.
// Returns true if this device's favourites changed (then the caller re-reads "favs"). One at a time.
// A queued change: [key, true] adds, [key, false] removes, ["=", [keys]] replaces the whole list (a restore).
function apply(set, ops) {
  for (const [k, v] of ops) {
    if (k === "=") { set.clear(); for (const x of v) set.add(x); } else if (v) set.add(k); else set.delete(k);
  }
  return set;
}

let running = Promise.resolve(false), initial = false; // initial: the first round after connecting (logged separately)
function sync(force = false) { // force: upload even with nothing queued (a new code must exist online at once)
  running = running.catch(() => false).then(async () => {
    if (!syncOn()) return false;
    const code = syncCode(), left = () => syncCode() !== code; // left: another code or none since then, so this answer is no longer wanted
    const remote = await call("GET", code).catch((e) => { if (e.code === "gone" && !left()) disconnect(); throw e; });
    if (left()) return false;
    // The online copy is gone (expired after ~13 months without a change, or lost): this device still has
    // its favourites, so upload them again instead of taking the empty list.
    if (!remote.updated && read("favsRev", null) && read("favs", []).length && !read("favsOps", []).length)
      write("favsOps", read("favs", []).map((k) => [k, true]));
    const likesOn = !!remote.likes && typeof remote.likes === "object";
    // first round with a service that keeps ♥ and stars (or its copy expired): this device's all go up once
    if (likesOn && (!remote.updated || !read("likesSeeded", false))) {
      const cur = dishSnapshot();
      write("dishOps", [...Object.entries(cur.d).map(([k, v]) => ["d", k, v]), ...Object.entries(cur.at).map(([k, v]) => ["at", k, v]), ...read("dishOps", [])]);
      write("likesSeeded", true);
    }
    const ops = read("favsOps", []), dops = likesOn ? read("dishOps", []) : [];
    let list = remote.favs, rev = remote.updated, likes = likesOn ? applyLikes(remote.likes, dops) : null;
    if (ops.length || dops.length || force) {
      list = [...apply(new Set(list), ops)]; rev = newRev();
      await call("PUT", code, likesOn ? { favs: list, updated: rev, likes } : { favs: list, updated: rev });
      if (left()) return false;
      // drop only the changes that were sent (a tap during the upload stays queued for the next round)
      write("favsOps", read("favsOps", []).slice(ops.length));
      if (likesOn) write("dishOps", read("dishOps", []).slice(dops.length));
    }
    let likesChanged = false;
    if (likesOn) {
      const was = dishSnapshot(), now = applyLikes(likes, read("dishOps", []));
      likesChanged = JSON.stringify(was) !== JSON.stringify(now);
      if (likesChanged) { write("dishes", now.d); write("dishesAt", now.at); if (!initial) log({ from: "other", note: t("sync.dishesChanged") }); }
    }
    const before = read("favs", []);
    // the shared list, plus any change tapped while this round was running (sent in the next round)
    const s = apply(new Set(list), read("favsOps", []));
    write("favs", [...s]); write("favsRev", rev); write("syncedAt", realMs());
    // whatever changed here now came from another device (this device's own taps were already in "before")
    const add = [...s].filter((k) => !before.includes(k)), del = before.filter((k) => !s.has(k));
    if ((add.length || del.length) && !initial) log({ from: "other", add, del });
    initial = false;
    return !sameList(before, [...s]) || likesChanged;
  });
  return running;
}

// ---- dishes: what is stored now, a change as entries, and those entries applied to a copy
export const dishSnapshot = () => ({ d: read("dishes", {}), at: read("dishesAt", {}) });
function applyLikes(likes, ops) {
  const out = { d: { ...(likes?.d || {}) }, at: { ...(likes?.at || {}) } };
  for (const [st, k, v] of ops) { if (!out[st]) continue; if (v) out[st][k] = v; else delete out[st][k]; }
  return out;
}
// A ♥ or rating was changed on this device (mensa.js already stored it); before: dishSnapshot() from just before.
export function dishesChanged(before, name = "") {
  const now = dishSnapshot(), ops = [];
  for (const st of ["d", "at"]) for (const k of new Set([...Object.keys(before[st]), ...Object.keys(now[st])]))
    if (JSON.stringify(before[st][k]) !== JSON.stringify(now[st][k])) ops.push([st, k, now[st][k] || null]);
  if (!ops.length || !syncOn()) return Promise.resolve(false);
  write("dishOps", [...read("dishOps", []), ...ops]);
  log({ from: "here", note: t("sync.dish", { name }) });
  return sync();
}

// Check for changes made on other devices (and send anything still queued from this one).
export async function pull() {
  if (!syncOn()) return false;
  // first start with this version: send this device's whole list once as additions (nothing is lost)
  if (read("favsRev", null) == null && !read("favsOps", []).length) write("favsOps", read("favs", []).map((k) => [k, true]));
  return sync();
}

// A star was tapped on this device (the caller has already updated "favs"). Returns like pull().
export function changed(key, on) {
  if (!syncOn()) return Promise.resolve(false);
  write("favsOps", [...read("favsOps", []), [key, on]]);
  log({ from: "here", add: on ? [key] : [], del: on ? [] : [key] });
  return sync();
}

// Start syncing with a new code (or one that has nothing saved): this device's favourites become the shared list.
export async function create(code = newCode()) {
  write("syncCode", code); write("favsRev", null); write("likesSeeded", false); write("dishOps", []);
  write("favsOps", read("favs", []).map((k) => [k, true]));
  initial = true;
  try { await sync(true); } catch (e) { disconnect(); throw e; }
  log({ from: "sync", note: t("sync.created", { count: count() }) });
  return code;
}

// Join a code made on another device: favourites from both are kept (nothing is lost by connecting).
// A code nobody has saved (a typo, or one unused for over a year) is refused with error.code "unknown",
// instead of quietly starting a new, empty list that the other device never sees.
export async function connect(code) {
  const remote = await call("GET", code).catch((e) => { if (e.code === "gone") return {}; throw e; }); // throws on a network error: stay unsynced
  if (!remote.updated) throw Object.assign(new Error("no favourites saved under this code"), { code: "unknown" });
  write("syncCode", code); write("favsRev", null); write("likesSeeded", false); write("dishOps", []);
  write("favsOps", read("favs", []).map((k) => [k, true]));
  initial = true;
  try { await sync(); } catch (e) { disconnect(); throw e; }
  log({ from: "sync", note: t("sync.joined", { count: count() }) });
}

// Earlier lists, shared by every device with this code (newest first): [{favs, updated}], or null when the sync
// service is an older version without history (then the site just doesn't offer it).
export async function versions() {
  if (!syncOn()) return null;
  const res = await fetch(`${SYNC_URL}/favs/${syncCode()}/history`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`sync history: ${res.status}`);
  return (await res.json()).versions || [];
}

// Bring back an earlier list on every device (the list it replaces goes into the history, so this can be undone too).
export function restore(favs, when) {
  if (!syncOn()) return Promise.resolve(false);
  write("favsOps", [...read("favsOps", []), ["=", favs]]);
  write("favs", [...favs]);
  log({ from: "here", note: t("sync.restored", { when, count: count(favs.length) }) });
  return sync();
}

export const KEYS = ["syncCode", "syncedAt", "favsRev", "favsOps", "syncLog", "dishOps", "likesSeeded"]; // all this device keeps of it
export function disconnect() {
  for (const k of KEYS) localStorage.removeItem(k);
}
