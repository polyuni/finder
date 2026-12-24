// The photos of the study places and dishes, and the pictures of the buildings: smaller ones where the server has them; what is
// in view first, then what is just below; once loaded they stay at hand, so a page that is opened or drawn again has them
// at once. When nothing else is going on, the first ones of the other pages come ahead. sw.js keeps them on the device.

/* ---- Smaller ones ---- */

// The photos of UZH's dishes are as big as the kitchen's camera made them, up to 8 MB. The server of their menus also makes
// smaller ones, in fixed widths. ETH's servers have one size only
const DISHES = "https://storage.googleapis.com/dish-images-prod/", SMALLER = "https://app.food2050.ch/_next/image";

const onPhone = () => Math.min(screen.width, screen.height) < 600;
// One width for the cards and the popup, sharp in both: so the popup has its photo at once
export const smaller = (url, width = onPhone() ? 750 : 1080) =>
  url?.startsWith(DISHES) ? `${SMALLER}?${new URLSearchParams({ url, w: width, q: 75 })}` : url || "";
// The photo as it was, for when no smaller one loads. If others did, this photo is missing altogether
let smallerCame = false;
export const asItWas = (url) => (!smallerCame && url?.startsWith(SMALLER) ? new URL(url).searchParams.get("url") || "" : "");

/* ---- At hand: loaded once, there at once ---- */

const MOST = 60; // pictures in memory; the rest comes from the device, a few frames later
const atHand = new Map(); // address → a picture that has it, so that it stays in memory; the longest unused first

const worker = () => navigator.serviceWorker?.controller;
const fromElsewhere = (url) => url.startsWith("https:") && !url.startsWith(`${location.origin}/`);

function hold(im) {
  atHand.delete(im.src);
  atHand.set(im.src, im);
  if (atHand.size > MOST) atHand.delete(atHand.keys().next().value);
}

function loaded({ target: im }) {
  if (im.localName !== "img" || !im.src) return;
  asked.delete(im);
  if (im.src.startsWith(SMALLER)) smallerCame = true;
  if (im.naturalWidth > 1 && !im.closest("#tour")) hold(im); // the tour's own pictures go with it
  next();
}

// The very same picture again, in the place of a new one: nothing is loaded or decoded anew, so it is painted with the page
function reuse(held, im) {
  for (const name of held.getAttributeNames()) if (name !== "src") held.removeAttribute(name);
  for (const { name, value } of im.attributes) if (name !== "src" && name !== "loading") held.setAttribute(name, value);
  held.decoding = "sync";
  im.replaceWith(held);
  hold(held);
}

// A photo of another site that is broken: sw.js can't see that, so it is told not to keep it
function failed(event) {
  const im = event.target;
  if (im.localName !== "img") return;
  asked.delete(im);
  if (event.isTrusted && im.src && fromElsewhere(im.src)) worker()?.postMessage({ badPhoto: im.src });
  next();
}

/* ---- In view first ---- */

const LONG = 10e3; // a photo that takes longer than this doesn't hold up the others
const waiting = new Set(); // near the screen, not asked for yet
const asked = new Map(); // asked for, not there yet → since when
let near = null;

const expect = (im) => { asked.set(im, performance.now()); setTimeout(next, LONG); };
const inView = (im) => {
  const r = im.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
};
const farAway = (im) => Math.abs(im.getBoundingClientRect().top - innerHeight / 2);

function ask(im) {
  waiting.delete(im);
  near.unobserve(im);
  expect(im);
  im.loading = "eager";
  im.src = im.dataset.src;
  delete im.dataset.src;
}

// Everything in view at once; what is near three at a time, once all in view is there
function next() {
  for (const L of [waiting, asked]) for (const im of [...L.keys()]) if (!im.isConnected) L.delete(im);
  for (const im of [...waiting]) if (inView(im)) ask(im);
  if (stillInView()) return;
  const rest = [...waiting].sort((a, b) => farAway(a) - farAway(b));
  for (const im of rest.slice(0, Math.max(0, 3 - asked.size))) ask(im);
}
const stillInView = () => [...asked].some(([im, since]) => performance.now() - since < LONG && inView(im));

// Called whenever a part of the page was drawn (watch in app.js). What scrolls by itself (a popup, the map's list) keeps the
// browser's own "lazy"
export function photosIn(root) {
  if (!near) return;
  for (const im of atHand.values()) if (!im.isConnected) im.remove(); // only the picture is kept, not the page it was on
  for (const im of root.querySelectorAll("img[src]")) {
    const held = atHand.get(im.src);
    if (held && !held.isConnected) reuse(held, im);
    else if (held) Object.assign(im, { decoding: "sync", loading: "eager" }); // it is on the page already: a second one, out of memory
    else if (im.loading !== "lazy") { if (!im.complete) expect(im); }
    else if (im.closest(".view")) {
      im.dataset.src = im.getAttribute("src");
      im.removeAttribute("src");
      near.observe(im);
    }
  }
}

/* ---- Ahead: the other pages, when nothing else is going on ---- */

const SLOW = 4000; // one photo took longer than this: too slow a connection to load more than is looked at

// Data saver is on, or the connection is very slow
export const thrifty = (connection = navigator.connection) => !!connection && (!!connection.saveData || /2g/.test(connection.effectiveType));

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
const idle = () => new Promise((done) => { if (window.requestIdleCallback) requestIdleCallback(done, { timeout: 2000 }); else setTimeout(done, 200); });
const busy = () => document.hidden || document.readyState !== "complete" || waiting.size > 0 || asked.size > 0;
const quietNow = async () => { while (busy()) await pause(400); await idle(); };

const load = (url) => new Promise((done) => {
  const im = Object.assign(new Image(), { fetchPriority: "low" });
  im.onload = (event) => { loaded(event); done(); };
  im.onerror = (event) => { failed(event); done(); };
  im.src = url;
});
// On the first visit sw.js isn't ready at once, and only with it the photos stay on the device
const ready = () => (!navigator.serviceWorker || worker() ? null : Promise.race([
  new Promise((done) => { navigator.serviceWorker.addEventListener("controllerchange", done, { once: true }); }),
  pause(5000),
]));

// list(): the addresses, the most important first. One after the other, and each only when nothing in view is missing. Says
// whether it got to the end
export async function loadAhead(list) {
  await ready();
  await quietNow();
  if (thrifty()) return false;
  for (const url of list()) {
    await quietNow();
    const since = performance.now();
    if (!atHand.has(new URL(url, location.href).href)) await load(url);
    if (performance.now() - since > SLOW || thrifty()) return false;
  }
  return true;
}

// These now, and ready to be painted: for the guided tour, which soon shows them
export const fetchPhotos = (urls) => Promise.all([...new Set(urls)].filter((url) => url && !atHand.has(new URL(url, location.href).href))
  .map((url) => load(url).then(() => atHand.get(new URL(url, location.href).href)?.decode().catch(() => { /* painted a moment later */ }))));

/* ---- The first visit ---- */

// Until the photos are on the device, the way to their servers is opened while the page's data is still coming
export function openWay(servers) {
  if (worker()) return;
  for (const href of servers) document.head.append(Object.assign(document.createElement("link"), { rel: "preconnect", href }));
}

// sw.js has just taken over: what is at hand goes through it once, out of the browser's own cache. So it is kept on the device,
// and stays at hand: pictures that came without sw.js would be loaded again on the next page
async function handOver() {
  const done = new Set();
  const all = async () => {
    for (const url of [...atHand.keys()].filter((x) => !done.has(x))) { done.add(url); await again(url); }
  };
  await all();
  await quietNow();
  await all(); // what was still on its way before
}
async function again(url) {
  if (url.startsWith("https://idapps.")) await quietNow(); // Safari doesn't keep these: there they are sent once more
  const how = { mode: "no-cors", credentials: "include", cache: "force-cache", priority: "low" };
  if (fromElsewhere(url)) await fetch(url, how).catch(() => { /* next time */ });
  await load(url);
}

export function startPhotos() {
  document.addEventListener("load", loaded, true);
  addEventListener("error", failed, true); // on the window: before the page puts something else in its place
  navigator.serviceWorker?.addEventListener("controllerchange", handOver);
  if (!("IntersectionObserver" in window)) return; // then the browser decides what to load when, as before
  near = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) waiting.add(target); else waiting.delete(target);
    next();
  }, { rootMargin: thrifty() ? "0px" : "150% 0px" });
  let frame = 0;
  addEventListener("scroll", () => { if (waiting.size) frame ||= requestAnimationFrame(() => { frame = 0; next(); }); }, { passive: true });
}
