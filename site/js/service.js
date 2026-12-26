// The small service behind the site (sync/worker.js): its address, what it can do, and requests that never throw or wait for long.
// Whatever is new in it is only shown once it says that it has it. An older service, one without its database and one that can't be
// reached all look the same then: nothing of it is on the page.
import { SYNC_URL } from "../sync.js";

const WAIT = 10e3; // milliseconds

// The only switch of the login by email (README, "Email login"). While it is off nothing of js/login/ is loaded, shown or asked, whatever
// the service says
export const LOGIN = true;

// From the answer of GET /ratings, which the site asks for at its start anyway: { places: true }. null until it is there
let on = null;
export const features = () => on ?? {};
export const learnFeatures = (answer) => { on = answer?.features && typeof answer.features === "object" ? answer.features : {}; };
const loginIf = (has) => (globalThis.testMode?.login() ?? LOGIN) && has; // test mode can switch it
export const loginOn = () => loginIf(features().login === true);
// The same, but also while the service hasn't said anything: it can't be reached. For who is logged in already
export const loginMayBeOn = () => loginIf(on === null || loginOn());

// A GET, or a POST with a body (or another method). token: of a login. status: 0 when the service can't be reached, answer: its JSON, else null
export async function askService(path, body = null, { method = "POST", token = "" } = {}) {
  if (!SYNC_URL || navigator.onLine === false) return { status: 0, answer: null };
  const headers = { ...(body && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }) };
  const more = { ...(body && { method, body: JSON.stringify(body) }), ...((body || token) && { headers }) };
  try {
    const res = await fetch(`${SYNC_URL}${path}`, { cache: "no-store", signal: AbortSignal.timeout?.(WAIT), ...more });
    return { status: res.status, answer: await res.json().catch(() => null) };
  } catch { return { status: 0, answer: null }; }
}
