// What is faked, and a sandbox for the app's own settings.
// Everything test mode keeps starts with "test:". While it is on, the app reads its real settings, but whatever it
// changes goes to "test:app:<name>" instead: hearts, ratings, filters and settings of the real site stay as they are.
const { getItem, setItem, removeItem } = Storage.prototype;
const APP = "test:app:", GONE = "test:gone", STATE = "test:state";

export const raw = {
  get(k) { try { return getItem.call(localStorage, k); } catch { return null; } },
  set(k, v) { try { setItem.call(localStorage, k, v); } catch { /* private mode: not kept */ } },
  del(k) { try { removeItem.call(localStorage, k); } catch { /* the same */ } },
  keys() { try { return Object.keys(localStorage).filter((k) => k.startsWith("test:")); } catch { return []; } },
};

let closed = false; // after a reset nothing is written any more: the page is about to load again

export function sandboxStorage() {
  const ours = (store, k) => { try { return store === localStorage && !String(k).startsWith("test:"); } catch { return false; } };
  Storage.prototype.getItem = function (k) {
    if (!ours(this, k)) return getItem.call(this, k);
    const mine = getItem.call(this, APP + k);
    return mine === GONE ? null : mine ?? getItem.call(this, k);
  };
  Storage.prototype.setItem = function (k, v) { if (!closed) setItem.call(this, ours(this, k) ? APP + k : k, v); };
  Storage.prototype.removeItem = function (k) { if (!closed) ours(this, k) ? setItem.call(this, APP + k, GONE) : removeItem.call(this, k); };
}

/* ---- The app's settings, as the sandbox sees them ---- */
export const appSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));
export const appGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const appGone = (...keys) => keys.forEach((k) => localStorage.removeItem(k));   // as if never set
export const appReal = (...keys) => keys.forEach((k) => raw.del(APP + k));             // back to the real value
export const appChanged = () => raw.keys().filter((k) => k.startsWith(APP)).map((k) => k.slice(APP.length));

/* ---- The fakes: { control: value }. A control that isn't in here is real. ---- */
let state = {};
try { state = JSON.parse(raw.get(STATE)) || {}; } catch { /* start with none */ }
export const fake = (k) => state[k];
export const setFake = (k, v) => {
  if (v == null || v === "") delete state[k]; else state[k] = v;
  raw.set(STATE, JSON.stringify(state));
};
export const wipe = ({ exit = false } = {}) => {
  state = {}; closed = true;
  for (const k of raw.keys()) if (exit || k !== "test:on") raw.del(k);
};

/* ---- The clock: starts at the faked time and keeps ticking ---- */
export const now = () => state.clock ? state.clock.at + (Date.now() - state.clock.since) : Date.now();
export const setClock = (ms) => setFake("clock", ms == null ? null : { at: ms, since: Date.now() });
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
