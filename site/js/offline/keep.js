// Brings the site onto the device, quietly: sw.js does the loading, this says when, and which of the big files this person needs.
// Also the row "Offline" in Settings.
import { number, t } from "../i18n.js";
import { thrifty } from "../../photos.js";

const REPEAT = 6 * 36e5; // a page that stays open for days looks for a new version now and then
const worker = () => navigator.serviceWorker?.controller;
const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const idle = () => new Promise((done) => { if (window.requestIdleCallback) requestIdleCallback(done, { timeout: 4000 }); else setTimeout(done, 300); });
const loaded = () => (document.readyState === "complete" ? null : new Promise((done) => { addEventListener("load", done, { once: true }); }));

let app = null, state = null, working = false, tapped = false, askedAt = 0;

// A question to sw.js, and its answer. null: it doesn't answer (an older one, or none)
const ask = (message, ms) => (!worker() ? Promise.resolve(null) : Promise.race([
  new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = (e) => done(e.data); worker().postMessage(message, [port2]); }),
  pause(ms).then(() => null),
]));

/* ---- What is needed ----
   The code, the language and the data always. The 3D map, with the model and the pictures of the campuses this person uses, not with data
   saver or a very slow connection: then it comes when it is opened. The other campuses too when they are opened, or now if the browser says
   that this is Wi-Fi (most don't) */
export const extrasFor = ({ campuses, all, filesOf, always }, connection = navigator.connection) =>
  (thrifty(connection) ? [] : [...always, ...(connection?.type === "wifi" ? all : campuses).flatMap(filesOf)]);

const want = () => ({ lang: app.lang, stamp: (window.pickedWords?.stamp || "").replace("?v=", ""), extras: extrasFor(app.needs()) });
async function keep() {
  if (working || !worker()) return;
  working = true; askedAt = Date.now(); show();
  state = await ask({ keep: want() }, 15 * 60e3) ?? state;
  working = false; show();
  if (state?.ready && !asksFirst) stay();
}
// So that the browser doesn't clear it away when the device gets full. Firefox asks a question then: there only after a tap on "Save now"
const asksFirst = /firefox/i.test(navigator.userAgent);
async function stay() {
  try { if (!await navigator.storage?.persisted?.()) await navigator.storage?.persist?.(); } catch { /* it isn't promised then */ }
}

/* ---- The row in Settings ---- */
const WHAT = { app: "offline.pages", data: "offline.numbers", map: "offline.map" };
const size = (bytes) => t("offline.size", { n: number(bytes / 1e6, { maximumFractionDigits: 1 }) });
function text() {
  if (!navigator.serviceWorker) return t("offline.cant");
  if (working && (tapped || !state?.ready)) return t("offline.saving"); // a look for something new isn't worth a word
  if (!state) return t("common.loading");
  const said = state.ready ? t("offline.ready", { time: app.stamp(new Date(state.at)) })
    : state.trouble === "room" ? t("offline.noRoom") : t("offline.missing", { what: state.missing.map((x) => t(WHAT[x])).join(", ") });
  return state.bytes ? `${said} · ${size(state.bytes)}` : said;
}
export const rowHtml = () => `<div class="srow offrow"><span class="sic gr">${app.ic("cloudok")}</span><span class="st"><b>${t("offline.title")}</b><small data-offline role="status">${text()}</small></span>
  <button class="btn sm" type="button" data-act="keepnow" data-k="keepnow"${navigator.serviceWorker ? "" : " disabled"}>${t("offline.now")}</button></div>`;
function show() { for (const el of document.querySelectorAll("[data-offline]")) if (el.textContent !== text()) el.textContent = text(); }
// Settings were opened
export async function look() { state = await ask({ status: true }, 4000) ?? state ?? { missing: ["app"], ready: false, bytes: 0 }; show(); }
export const actions = {
  async keepnow() {
    if (asksFirst) stay();
    tapped = true; show();
    if (!worker()) await start();
    await keep(); tapped = false; show();
    if (!state?.ready) app.toast(state?.trouble === "room" ? t("offline.noRoom") : t("common.checkConnection"));
  },
};

/* ---- When ---- */
// app: lang, ic, stamp(date), toast(text), needs(): { campuses, all, filesOf(campus), always }, fresh(): late data has arrived in sw.js
// Before the first file is asked for: its answer may come late at any moment
export function listen(given) {
  app = given;
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.freshData) app.fresh(); });
}
let began = false;
export async function start() {
  if (!navigator.serviceWorker) return;
  if (!began) {
    began = true;
    navigator.serviceWorker.addEventListener("controllerchange", soon); // the first visit, or a new sw.js
    addEventListener("online", again); document.addEventListener("visibilitychange", again);
    soon();
  }
  await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
}
// Once the page is there and nothing else is going on
async function soon() { await loaded(); await pause(1500); await idle(); keep(); }
// It broke off, or that was long ago
function again() { if (!document.hidden && navigator.onLine && askedAt && (!state?.ready || Date.now() - askedAt > REPEAT)) keep(); }
