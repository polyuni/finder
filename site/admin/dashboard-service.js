// What the owner's page asks of the sync service (../../sync/worker.js, "The owner's page"), and where it keeps the key.
// The key goes only into a header, only to the service. It is kept until the tab is closed, or on the device if that was ticked.
import { SYNC_URL } from "../sync.js";

const WAIT = 15e3; // ms
async function ask(path, more = {}) {
  try {
    const res = await fetch(`${SYNC_URL}${path}`, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout?.(WAIT), ...more });
    return { status: res.status, answer: await res.json().catch(() => null) };
  } catch { return { status: 0, answer: null }; }
}
// A function that asks with this key: (path, body to send or null) → { status: 0 when the service can't be reached, answer }
export const withKey = (key) => (path, body = null) => ask(path, {
  method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: { Authorization: `Bearer ${key}`, ...(body && { "Content-Type": "application/json" }) },
});

// As the Worker sees it: at least 20 characters. And only those that can be in a header
export const canBeKey = (key) => /^[\x20-\x7e]{20,300}$/.test(key);

const PROBLEM = {
  key: "This key is wrong.",
  often: "Too many wrong keys. Wait 10 minutes, then try again.",
  short: "The key in the Worker is shorter than 20 characters, so it is refused. Set a longer one as ADMIN_KEY in the Cloudflare dashboard.",
  none: "The dashboard isn’t set up yet: the Worker has no secret ADMIN_KEY. The steps are in docs/NIGHT.md, “4/8”.",
  db: "The Worker has no database, or it can’t be read right now. The steps are in docs/NIGHT.md, “2/8”.",
  old: "The service is there, but it doesn’t answer this page. Is the newest sync/worker.js deployed? It also answers only the published site, not a copy on your computer.",
  away: "The service can’t be reached. Check your connection, then try again.",
  other: "The service couldn’t answer. Try again in a moment.",
};
// What to say about an answer that isn't 200. An older Worker doesn't allow the header, which looks like no connection: then the
// ratings, which anybody may read, still come
export async function problemOf({ status, answer }) {
  if (PROBLEM[answer?.why]) return PROBLEM[answer.why];
  if (status === 404) return PROBLEM.none;
  if (status) return PROBLEM.other;
  return navigator.onLine !== false && (await ask("/ratings")).status === 200 ? PROBLEM.old : PROBLEM.away;
}

/* ---- The key ---- */
export function keptKey() {
  try { return sessionStorage.getItem("adminKey") || localStorage.getItem("adminKey") || ""; } catch { return ""; }
}
export function keepKey(key, stay) {
  forgetKey();
  try { if (stay) localStorage.setItem("adminKey", key); else sessionStorage.setItem("adminKey", key); } catch { /* until the page is closed */ }
}
export function forgetKey() {
  try { sessionStorage.removeItem("adminKey"); localStorage.removeItem("adminKey"); } catch { /* there is none */ }
}
