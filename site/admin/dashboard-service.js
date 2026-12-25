// What the owner's page asks of the sync service (../../sync/worker.js, "The owner's page"), and where it keeps the
// token of a login. The key and the token go only into a header, only to the service. The key is never kept (dashboard-signin.js), the token
// until the tab is closed, or on the device if that was ticked.
import { SYNC_URL } from "../sync.js";

const WAIT = 15e3; // ms
async function ask(path, more = {}) {
  try {
    const res = await fetch(`${SYNC_URL}${path}`, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout?.(WAIT), ...more });
    return { status: res.status, answer: await res.json().catch(() => null) };
  } catch { return { status: 0, answer: null }; }
}
// A function that asks with this key or token: (path, body to send or null) → { status: 0 when the service can't be reached, answer }
const askingWith = (secret) => (path, body = null) => ask(path, {
  method: body ? "POST" : "GET", body: body && JSON.stringify(body), headers: { Authorization: `Bearer ${secret}`, ...(body && { "Content-Type": "application/json" }) },
});
export const withToken = askingWith;
export const sendCode = (key) => askingWith(key)("/admin/start", {}); // the service knows where to: no address is sent
export const typeCode = (key, code, asked) => askingWith(key)("/admin/check", { code, ask: asked });
export const endLogin = (token) => askingWith(token)("/admin/out", {});

// As the Worker sees it: at least 20 characters. And only those that can be in a header
export const canBeKey = (key) => /^[\x20-\x7e]{20,300}$/.test(key);

const PROBLEM = {
  key: "This key is wrong.",
  often: "Too many wrong keys or logins from here. Wait 10 minutes, then try again.",
  short: "The key in the Worker is shorter than 20 characters, so it is refused. Set a longer one as ADMIN_KEY in the Cloudflare dashboard.",
  code: "Type the 6 digits from the email.",
  wrong: "This code is wrong.",
  tries: "Too many wrong codes. This one doesn’t work any more: send a new code.",
  expired: "This code doesn’t work any more: it is older than 10 minutes, was used already, or a newer one was sent. Send a new code.",
  wait: "The last code was sent less than a minute ago. Wait a minute, then try again.",
  mailbox: "No more codes today: there are 3 a day. If you didn’t ask for them, somebody has your key: set a new ADMIN_KEY in Cloudflare now, then new codes can be sent at once.",
  send: "The email couldn’t be sent, so there is no new code. Try again in a minute. If it goes on: Resend’s dashboard says why.",
  session: "Your login has ended. Sign in again.",
  secret: "The dashboard stays closed, because no code can be made: the Worker has no secret LOGIN_SECRET with at least 32 characters. The steps are in docs/NIGHT.md, “5/8”.",
  sender: "The dashboard stays closed, because no code can be sent: the Worker has no mail service (LOGIN_SENDER). The steps are in docs/NIGHT.md, “5/8”.",
  none: "The dashboard isn’t set up yet: the Worker has no secret ADMIN_KEY. The steps are in docs/NIGHT.md, “4/8”.",
  db: "The Worker has no database, or it can’t be read right now. The steps are in docs/NIGHT.md, “2/8”.",
  old: "The Worker is too old for this page, or it doesn’t answer it. Is the newest sync/worker.js deployed? It also answers only the published site, not a copy on your computer.",
  away: "The service can’t be reached. Check your connection, then try again.",
  other: "The service couldn’t answer. Try again in a moment.",
};
// What to say about an answer that isn't 200. An older Worker doesn't allow the header, which looks like no connection: then the
// ratings, which anybody may read, still come
export async function problemOf({ status, answer }) {
  if (answer?.why === "wrong" && answer.left) return `${PROBLEM.wrong} ${answer.left === 1 ? "One try is left." : `${answer.left} tries are left.`}`;
  if (Object.hasOwn(PROBLEM, answer?.why ?? "")) return PROBLEM[answer.why];
  // Without ADMIN_KEY nothing under /admin/ is there. A Worker from before the codes has the numbers, but not the codes
  if (status === 404) return (await ask("/admin/summary")).status === 404 ? PROBLEM.none : PROBLEM.old;
  if (status) return PROBLEM.other;
  return navigator.onLine !== false && (await ask("/ratings")).status === 200 ? PROBLEM.old : PROBLEM.away;
}

/* ---- The token ---- */
const TOKEN = "adminToken", OLD_KEY = "adminKey"; // the key itself was kept under this name before there were codes
const drop = (name) => { try { sessionStorage.removeItem(name); localStorage.removeItem(name); } catch { /* there is none */ } };
export const dropOldKey = () => drop(OLD_KEY);
export const forgetToken = () => drop(TOKEN);
export function keptToken() {
  try { return sessionStorage.getItem(TOKEN) || localStorage.getItem(TOKEN) || ""; } catch { return ""; }
}
export function keepToken(token, stay) {
  forgetToken();
  try { (stay ? localStorage : sessionStorage).setItem(TOKEN, token); } catch { /* until the page is closed */ }
}
