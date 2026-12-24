// What counting visits may say, and how it is said: only fixed words, places in our own code, and names of our own files. Nothing here
// needs a page (scripts/test_dashboard.mjs). sync/worker.js checks the same once more: what doesn't look like this is thrown away there.

/* ---- Is it switched off? ---- */
// "Do Not Track" and "Global Privacy Control" are settings of the browser
export const asksNotTo = (nav = navigator) => nav.globalPrivacyControl === true || nav.doNotTrack === "1" || globalThis.doNotTrack === "1";
// This device isn't a visitor: the site on somebody's own computer, test mode, a browser that a program steers
const LOCAL = /^(localhost|127(\.\d+){3}|\[::1\]|)$/;
export const isNoVisit = (nav = navigator, host = location.hostname) => LOCAL.test(host) || !!globalThis.testMode || nav.webdriver === true;

/* ---- Visits ---- */
// Pages that show what is only somebody's own: nobody else has to know that they are used
const PRIVATE_PAGES = ["timetable", "dayplan"], PRIVATE_CODE = /\/js\/(timetable|dayplan)\//;
export const isPrivate = (page) => PRIVATE_PAGES.includes(page);
// By the size of the screen and whether it is made for fingers; what the browser says of itself isn't looked at
export function deviceKind(width, height, touch) {
  if (!touch) return "desktop";
  return Math.min(width, height) < 600 ? "phone" : "tablet";
}

/* ---- Errors: where in our own code, and a message without anything that could be somebody's ---- */
// The first file of ours that isn't a library, of all the addresses in a text (a stack): "js/map/trees.js:120"
export function placeIn(text, base) {
  const all = [...String(text).matchAll(/(https?:\/\/[^\s()?]+\.js)(?:\?[\w=.-]*)?:(\d+)/g)].filter(([, file]) => file.startsWith(base))
    .map(([, file, line]) => `${file.slice(base.length)}:${line}`);
  return all.find((x) => !x.startsWith("vendor/")) ?? all[0] ?? null;
}
// Quotes often have something of the page in them (a name, an answer that couldn't be read): everything from the first to the last one goes, and
// all that follows one that never ends. An apostrophe stays (can't)
const PRIVATE = [/["'`“”„«»‘’].*["'`“”„«»‘’]/s, /["`“”„«»].*$/s, /(^|[^a-z])['‘’].*$/is, /\b\w+:\/\/\S+/g, /\bwww\.\S+/gi, /\S+@\S+/g, /\b[a-z]{3,10}-[a-z]{3,10}-\d+/gi, /\d{3,}/g];
export function cleanMessage(message) {
  let text = String(message ?? "").slice(0, 500);
  for (const what of PRIVATE) text = text.replace(what, "…");
  return text.replace(/[^\w ()[\]{}<>.,:;'…=+*&|!?$/-]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, 80).trim() || "?";
}
// null: not in our own code (an extension of the browser, for example), or only something that was stopped on purpose
export function errorHit({ error, message, filename, lineno }, base) {
  const name = String(error?.name ?? "Error"); if (name === "AbortError") return null;
  const isOwn = PRIVATE_CODE.test(`${error?.stack ?? ""} ${filename ?? ""}`); // the name of a course could be in it: only where it happened is said
  const at = placeIn(error?.stack ?? "", base) ?? placeIn(filename ? `${filename}:${lineno || 0}` : "", base);
  if (!at) return null;
  return { t: "error", at, what: `${/^[A-Z][A-Za-z]{2,30}$/.test(name) ? name : "Error"}: ${isOwn ? "?" : cleanMessage(error?.message ?? message)}` };
}

/* ---- Failed requests: which of our files, or which part of the service. Never the address: a sync code can be in it ---- */
const SHARING = "https://api.sharedmobility.ch/";
export function fileName(address, base, service) {
  let path; try { path = new URL(address, base).href.split(/[?#]/)[0]; } catch { return null; }
  if (path.startsWith(base)) return path.match(/\/([a-z][\w-]{1,30}\.(?:json|txt))$/)?.[1] ?? null;
  if (service && path.startsWith(`${service}/`)) return path.slice(service.length + 1).match(/^(ratings|places|favs|feedback|buddy)\b/)?.[1] ?? null;
  return path.startsWith(SHARING) ? "sharedmobility" : null;
}
// Our own files are always there; the service also says no on purpose (400, 404 for an unknown code, 429)
export const isFailure = (status, name) => (/\.(json|txt)$/.test(name) ? status >= 400 : status >= 500);
