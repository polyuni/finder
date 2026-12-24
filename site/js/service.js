// The small service behind the site (sync/worker.js): its address, what it can do, and requests that never throw or wait for long.
// Whatever is new in it is only shown once it says that it has it. An older service, one without its database and one that can't be
// reached all look the same then: nothing of it is on the page.
import { SYNC_URL } from "../sync.js";

const WAIT = 10e3; // milliseconds

// From the answer of GET /ratings, which the site asks for at its start anyway: { places: true }. {} until it is there
let on = {};
export const features = () => on;
export const learnFeatures = (answer) => { on = answer?.features && typeof answer.features === "object" ? answer.features : {}; };

// A GET, or a POST with a body. status: 0 when the service can't be reached, answer: its JSON, else null
export async function askService(path, body = null) {
  if (!SYNC_URL || navigator.onLine === false) return { status: 0, answer: null };
  const post = body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  try {
    const res = await fetch(`${SYNC_URL}${path}`, { cache: "no-store", signal: AbortSignal.timeout?.(WAIT), ...post });
    return { status: res.status, answer: await res.json().catch(() => null) };
  } catch { return { status: 0, answer: null }; }
}
