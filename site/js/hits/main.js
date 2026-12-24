// Counting visits, for the owner's page (site/admin/dashboard.html): which pages are opened, on what kind of device, and what goes wrong.
// Everything is collected here and sent as one small bundle when somebody leaves the site or puts it away: no request per tap.
// Nothing says who it was. The only thing kept on the device is the day of the last visit ("countedOn"), so that the first one of a day
// can be told from the others, and "countOff" once somebody has switched the counting off in Settings.
// Nothing is counted or sent: in test mode, on localhost, during the guided tour, with "Do Not Track" or "Global Privacy Control" on,
// or while the service doesn't take it. The later server (api/server.py, /api/hit) takes the same bundles.
import { realMs } from "../../clock.js";
import { SYNC_URL } from "../../sync.js";
import { askService, features, learnFeatures } from "../service.js";
import { asksNotTo, deviceKind, errorHit, fileName, isFailure, isNoVisit, isPrivate } from "./data.js";

const BASE = new URL("../../", import.meta.url).href; // of the site
const ERRORS_MOST = 4, FILES_MOST = 6; // different ones in one visit, each of them once
const ASK_AFTER = 3000; // ms

/* ---- On or off ---- */
let off = false; // also when nothing can be kept on this device
const isSwitchedOff = () => { try { return off || localStorage.getItem("countOff") === "true"; } catch { return off; } };
export const counting = {
  asksNotTo: () => asksNotTo(),
  isOn: () => !asksNotTo() && !isSwitchedOff(),
  turn(on) {
    off = !on;
    try { if (on) localStorage.removeItem("countOff"); else localStorage.setItem("countOff", "true"); } catch { /* until the site is closed */ }
    if (!on) { pages.clear(); problems.clear(); }
  },
};

/* ---- What was collected and not sent yet ---- */
let started = false, ui = null; // { page: () => the page that is open, busy: () => is the tour running }
let shown = ""; // the page that was counted last
const pages = new Map(); // page → how often it was opened
const problems = new Map(), told = new Set(); // name → hit; the names of all in this visit
const isCounted = () => counting.isOn() && !ui.busy();

export function pageOpened(page) {
  if (!started || !isCounted() || page === shown || isPrivate(page)) return;
  shown = page; pages.set(page, (pages.get(page) || 0) + 1);
}
function problem(hit, most) {
  const name = hit && `${hit.t} ${hit.at || hit.file}`;
  if (!hit || told.has(name) || !isCounted() || [...told].filter((x) => x.startsWith(hit.t)).length >= most) return;
  told.add(name); problems.set(name, hit);
}

/* ---- The first visit of a day ---- */
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(realMs());
const lastDay = () => { try { return localStorage.getItem("countedOn"); } catch { return today(); } }; // nothing can be read: rather a visitor too few
const isApp = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const deviceNow = () => ({ device: deviceKind(screen.width, screen.height, matchMedia("(pointer: coarse)").matches), app: isApp() });
let device = null; // asked at the start: a page that is being closed doesn't know its screen any more
function keepDay() { try { localStorage.setItem("countedOn", today()); return true; } catch { return false; } }

/* ---- Sending: when the page is hidden or closed. sendBeacon does it without holding anything up, as text, so that it stays one request ---- */
function send() {
  if (!counting.isOn() || !features().hits || !(pages.size || problems.size)) return;
  const isFirst = pages.size > 0 && lastDay() !== today() && keepDay();
  const views = [...pages].map(([page, n]) => ({ t: "view", page, ...(n > 1 && { n }) }));
  const hits = [...(isFirst ? [{ t: "first", ...device }] : []), ...views, ...problems.values()];
  if (navigator.sendBeacon?.(`${SYNC_URL}/hits`, JSON.stringify({ hits }))) { pages.clear(); problems.clear(); }
}
// An app that stays open for days: coming back on another day is a visit
function cameBack() {
  if (!shown || lastDay() === today()) return;
  shown = ""; pageOpened(ui.page());
}

/* ---- What goes wrong ---- */
let asked = false;
// An error at the start can keep the page from ever asking the service what it takes: then this does
function askLater() {
  if (asked) return;
  asked = true;
  setTimeout(async () => {
    if (!("hits" in features())) learnFeatures((await askService("/ratings")).answer);
  }, ASK_AFTER);
}
function onError(e) {
  const hit = errorHit("reason" in e ? { error: e.reason, message: e.reason } : e, BASE);
  if (hit && isCounted()) { problem(hit, ERRORS_MOST); askLater(); }
}
// Looks at the answers of all requests of the page and changes nothing about them
function watchRequests() {
  const real = globalThis.fetch;
  globalThis.fetch = (...how) => {
    const answer = real(...how), file = fileName(how[0]?.url ?? how[0], BASE, SYNC_URL);
    if (!file) return answer;
    const failed = () => problem({ t: "failed", file }, FILES_MOST);
    answer.then(
      (res) => { if (isFailure(res.status, file)) failed(); },
      // stopped on purpose, offline, or the phone was put away: nobody's fault
      (e) => { if (e?.name !== "AbortError" && navigator.onLine && !document.hidden) failed(); },
    );
    return answer;
  };
}

export function startCounting(app) {
  if (isNoVisit()) return;
  ui = app; started = true; device = deviceNow(); watchRequests();
  addEventListener("error", (e) => { if (e.error || e.filename) onError(e); });
  addEventListener("unhandledrejection", onError);
  document.addEventListener("visibilitychange", () => { if (document.hidden) send(); else cameBack(); });
  addEventListener("pagehide", send);
}
