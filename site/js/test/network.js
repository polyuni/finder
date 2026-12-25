// Every request of the page passes here while test mode is on: the data files get their fakes, and nothing is ever
// sent to the sync service. What the app wants to upload is answered here, from this device's sandbox.
import { fake, now, raw, appGet } from "./state.js";
import { fakeFile, covers } from "./data.js";
import { buddyAnswer } from "./buddy.js";
import { fakesOutside, outsideAnswer } from "./outside.js";
import { placesAnswer, placesFor } from "./places.js";
import { feedbackAnswer, takesMessages } from "./feedback.js";
import { hasLogin, loginAnswer } from "./login.js";

const fetchReal = window.fetch.bind(window);
const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { "Content-Type": "application/json" } });
const down = () => { throw new TypeError("Failed to fetch (test mode)"); };
export const SAMPLE_CODE = "test-mode-0000";

/* ---- No or bad internet: the data from the device, marked as sw.js marks a copy. With bad internet it takes 2.5 seconds, then for a while
   the copies come at once, as there ---- */
const LIMIT = 2500, SLOW_FOR = 45e3;
let end = 0, slowUntil = 0;
async function deviceFile(how, file, input) {
  const time = Date.now();
  if (how === "slow" && time > slowUntil) { if (time > end + 1000) end = time + LIMIT; await new Promise((ok) => setTimeout(ok, end - time)); slowUntil = Date.now() + SLOW_FOR; }
  const res = await fakeFile(file, await fetchReal(input, { cache: "force-cache" }), fetchReal);
  return new Response(await res.arrayBuffer(), { status: res.status, headers: { "x-copy": how } });
}
const noInternet = () => ({ 1: "off", bad: "slow" })[fake("offline")];

async function dataFile(file, input, init) {
  const age = covers(file) ? fake("age") : "";
  if (age === "missing") return new Response("", { status: 404 });
  if (age === "error") down();
  if (age === "slow") await new Promise((ok) => setTimeout(ok, 5000));
  if (noInternet()) return deviceFile(noInternet(), file, input);
  return fakeFile(file, await fetchReal(input, init), fetchReal);
}

/* ---- The sync service: read only. An "upload" is kept here and answers the next read. ---- */
const mine = () => ({ favs: appGet("favs", []), updated: now(), likes: { d: appGet("dishes", {}), at: appGet("dishesAt", {}) } });
async function favs(code, history, method, input, init) {
  const key = `test:sync:${code}`, kept = raw.get(key);
  if (method !== "GET" && kept !== "gone") { raw.set(key, init.body); return json({ ok: true }); }
  if (kept === "gone") return json({ error: "this sync code was deleted" }, 410);
  if (code !== SAMPLE_CODE && code.startsWith("test-")) return json(history ? { versions: [] } : kept ? JSON.parse(kept) : { favs: [], updated: 0, likes: { d: {}, at: {} } }); // made up, see login.js
  if (code === SAMPLE_CODE) return json(history ? { versions: [{ favs: [], updated: now() - 864e5 }] } : kept ? JSON.parse(kept) : mine());
  return kept && !history ? json(JSON.parse(kept)) : fetchReal(input, init);
}
async function ratings(method, input, init) {
  if (method !== "GET") return json({ error: "test mode: not sent" }, 503);
  if (!fake("said") && !fake("feedback") && !fake("login")) return dishRatings(input, init);
  const real = await dishRatings(input, init).then((res) => res.json()).catch(() => ({}));
  const { features, places } = fake("said") ? await placesFor(fetchReal) : real;
  return json({ ratings: real.ratings || {}, features: { ...features, feedback: takesMessages(real.features?.feedback), login: hasLogin(real.features?.login) }, ...(places && { places }) });
}
async function dishRatings(input, init) {
  if (fake("ratings") === "none") return json({ ratings: {} });
  if (fake("ratings") !== "some") return fetchReal(input, init);
  const { dishes = [] } = await (await fetchReal("data/menus.json")).json();
  return json({ ratings: Object.fromEntries(dishes.map((d, i) => [d.key, [1 + (i % 9) / 2, 3 + i]])) });
}

export function fakeNetwork() {
  window.fetch = async (input, init = {}) => {
    const url = new URL(input.url || input, location.href), method = (init.method || input.method || "GET").toUpperCase();
    if (fakesOutside(url)) return outsideAnswer(url);
    if (url.origin === location.origin) {
      const file = url.pathname.match(/\/data\/([\w.]+)$/)?.[1];
      return file && method === "GET" ? dataFile(file, input, init) : fetchReal(input, init);
    }
    if (noInternet() && /^\/(favs|ratings|places|feedback|login|buddy)/.test(url.pathname)) { if (noInternet() === "slow") await new Promise((ok) => setTimeout(ok, 5000)); down(); }
    const sync = url.pathname.match(/^\/favs\/([\w-]+)(\/history)?$/);
    if ((sync || /^\/(ratings|places|feedback|login)/.test(url.pathname)) && fake("sync") === "down") down();
    if (url.pathname.startsWith("/buddy/")) {
      if (fake("sync") === "down") down();
      const [status, answer] = buddyAnswer(url, method, init.body);
      return json(answer, status);
    }
    if (sync) return favs(sync[1], !!sync[2], method, input, init);
    if (url.pathname === "/ratings") return ratings(method, input, init);
    if (url.pathname === "/feedback") { const [status, answer] = await feedbackAnswer(method); return json(answer, status); }
    if (url.pathname.startsWith("/login/")) { const [status, answer] = loginAnswer(url.pathname, init.body); return json(answer, status); }
    if (url.pathname.startsWith("/places") && (fake("said") || method !== "GET")) {
      const [status, answer] = await placesAnswer(method, init.body, fetchReal);
      return json(answer, status);
    }
    return method === "GET" ? fetchReal(input, init) : json({ error: "test mode: not sent" }, 503);
  };
}
