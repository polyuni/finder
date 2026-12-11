// Favourites sync across devices with a sync code (no account). The list and the map both use this.
// The code is stored on the device; the favourites themselves stay in localStorage ("favs") as before,
// and the sync service (sync/worker.js on Cloudflare) keeps one copy per code. The newest change wins.

// Address of the sync service (a Cloudflare Worker, see README "Favourites sync"). Empty: sync is off and hidden.
export const SYNC_URL = "https://polyuni-sync.lolhalolha131.workers.dev";

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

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

async function call(method, code, body) {
  const res = await fetch(`${SYNC_URL}/favs/${code}`, {
    method, cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`sync ${method}: ${res.status}`);
  return res.json();
}

// A favourite was added or removed on this device: remember when, then upload.
let timer;
export function changed() {
  write("favsAt", Date.now());
  if (!syncOn()) return;
  clearTimeout(timer);
  timer = setTimeout(() => push().catch(() => {}), 400); // a few quick taps become one upload
}

export async function push() {
  if (!syncOn()) return;
  await call("PUT", syncCode(), { favs: read("favs", []), updated: read("favsAt", 0) || Date.now() });
  write("syncedAt", Date.now());
}

// Fetch the shared list. Returns true if this device's favourites changed (then the caller re-reads "favs").
export async function pull() {
  if (!syncOn()) return false;
  const remote = await call("GET", syncCode()), localAt = read("favsAt", 0);
  let changedHere = false;
  if (remote.updated > localAt) {
    const before = JSON.stringify([...read("favs", [])].sort());
    write("favs", remote.favs); write("favsAt", remote.updated);
    changedHere = before !== JSON.stringify([...remote.favs].sort());
  } else if (localAt > remote.updated) {
    await call("PUT", syncCode(), { favs: read("favs", []), updated: localAt }); // made while offline, or never uploaded
  }
  write("syncedAt", Date.now());
  return changedHere;
}

// Start syncing with a new code: this device's favourites become the shared list.
export async function create() {
  const code = newCode();
  write("syncCode", code);
  if (!read("favsAt", 0)) write("favsAt", Date.now());
  try { await push(); } catch (e) { localStorage.removeItem("syncCode"); throw e; }
  return code;
}

// Join a code made on another device: favourites from both are kept (nothing is lost by connecting).
export async function connect(code) {
  const remote = await call("GET", code); // throws on a network error or an invalid code: stay unsynced
  const merged = [...new Set([...remote.favs, ...read("favs", [])])];
  write("syncCode", code); write("favs", merged); write("favsAt", Date.now());
  await push();
}

export function disconnect() {
  for (const k of ["syncCode", "syncedAt"]) localStorage.removeItem(k);
}
