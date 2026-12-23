// "Add the app to your phone": the banner on Home, the strip above the tab bar (Classrooms, Map) and the how-to sheet.
// Phone only: style.css shows none of it above 760px. app.js opens the sheet and says when it would be in the way.
import { nowMs } from "./clock.js";

const KEY = "addApp", HOUR = 60 * 60e3, DAY = 24 * HOUR;
const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#${n}"/></svg>`;
const TILE = `<span class="apptile"><svg class="logo" aria-hidden="true"><use href="#logo"/></svg></span>`;
const X = `<button class="addx" type="button" data-act="addclose" aria-label="Close">${ic("x")}</button>`;

/* ---- What is kept on the device: { installed, off, lastClosed, lastSeen, lastShown }, times in ms ---- */
let kept = {};
const state = () => { try { kept = JSON.parse(localStorage.getItem(KEY)) || kept; } catch { /* private mode: this visit only */ } return kept; };
const keep = (x) => { kept = { ...state(), ...x }; try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* not kept */ } };

// The sheet comes up by itself an hour after it, the banner or a strip was closed, and after a day away; once an hour at most
export const popupDue = (s, now) => {
  if (s.installed || s.off || now - (s.lastShown || 0) < HOUR) return false;
  return s.lastClosed ? now - s.lastClosed >= HOUR : !!s.lastSeen && now - s.lastSeen >= DAY;
};

/* ---- Banner, strip and sheet ---- */
export const addBanner = `<section class="addbanner" aria-label="Add the app to your phone">
  <div class="addtop">${TILE}<div><h2>For the best experience, add the app to your phone</h2><p>Full screen and one tap to open. Free, no app store.</p></div>${X}</div>
  <button class="btn main" type="button" data-act="addhow">Show me how</button></section>`;
const STRIP = `<section class="addstrip" id="addstrip" aria-label="Add the app to your phone"><button class="addgo" type="button" data-act="addhow">${ic("phone")}<span>Add the app to your phone</span>${ic("left")}</button>${X}</section>`;

// [what to tap, where it is, how it looks]
const HOW = {
  iphone: {
    taps: "4 taps, no app store",
    steps: [
      ["Tap the three dots", "Next to Safari’s address bar", `<span class="tapkey round">${ic("dots")}</span>`],
      ["Tap Share", "In the menu that opens", `<span class="tapkey">${ic("share")}Share</span>`],
      ["Tap Add to Home Screen", "Scroll down, or tap View More first", `<span class="tapkey sq">${ic("addbox")}</span>`],
      ["Tap Add", "At the top right. Done!", `<span class="tapkey ok">Add</span>`],
    ],
    tip: "<b>No three dots?</b> On older iPhones, tap the Share button in Safari, then go on with step 3.",
    // Safari doesn't tell a page that it was added
    end: `<button class="btn added" type="button" data-act="added">I’ve added it</button>`,
  },
  android: {
    taps: "3 taps, no app store",
    steps: [
      ["Tap the three dots", "At the top right of Chrome", `<span class="tapkey round">${ic("vdots")}</span>`],
      ["Tap Add to Home screen", "It is in the menu that opens", `<span class="tapkey sq">${ic("addbox")}</span>`],
      ["Tap Install", "Confirm once more. Done!", `<span class="tapkey ok">Install</span>`],
    ],
    tip: "<b>Another browser?</b> Look for “Add to Home screen” or “Install” in its menu.",
    end: "",
  },
};
const myPhone = () => /android/i.test(navigator.userAgent) ? "android" : "iphone";
const tabBtn = (v, t, on) => `<button type="button" data-act="addtab" data-v="${v}" aria-pressed="${v === on}">${t}</button>`;
const step = ([what, where, look]) => `<li><span class="st"><b>${what}</b><small>${where}</small></span><span aria-hidden="true">${look}</span></li>`;
const howHtml = (v) => `<div class="addtop">${TILE}<div><h2>Add to your phone</h2><p>${HOW[v].taps}</p></div></div>
  <div class="addtabs" role="group" aria-label="Your phone">${tabBtn("iphone", "iPhone", v)}${tabBtn("android", "Android", v)}</div>
  <div class="addbody"><ol>${HOW[v].steps.map(step).join("")}</ol><p class="addtip">${HOW[v].tip}</p>${HOW[v].end}</div>`;

/* ---- When it shows ---- */
const onPhone = () => matchMedia("(max-width: 760px)").matches;
const inApp = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

// ui: { open(html), refill(html), close(), busy(), changed() } from app.js
export function initAddApp(ui) {
  let due = false; // stays set while a popup, typing or a map drag is in the way
  const reminds = () => !state().installed && !state().off;
  const allowed = () => !inApp() && reminds();
  const paint = () => {
    const on = allowed() && !state().lastClosed, was = document.body.classList.contains("addapp-on");
    if (on !== was) { document.body.classList.toggle("addapp-on", on); ui.changed(); }
  };
  const closed = () => { due = false; if (allowed()) keep({ lastClosed: nowMs() }); paint(); };
  const later = () => { due = false; if (onPhone()) keep({ lastShown: nowMs() }); }; // something else is shown now: the pop-up waits an hour
  const installed = () => { due = false; keep({ installed: true }); ui.close(); paint(); };
  // The switch in Settings. On again: as on the first visit, so the banner is back at once and no pop-up follows it
  const remind = (on) => { due = false; keep(on ? { off: false, installed: false, lastClosed: 0, lastShown: nowMs() } : { off: true }); paint(); };
  const check = () => {
    if (document.hidden || !onPhone()) return;
    const now = nowMs(); due ||= popupDue(state(), now); keep({ lastSeen: now }); paint();
    if (!due || !allowed() || ui.busy()) return;
    due = false; keep({ lastShown: now }); ui.open(howHtml(myPhone()));
  };
  const start = () => {
    check(); setInterval(check, 15e3);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); else if (onPhone()) keep({ lastSeen: nowMs() }); });
  };
  const actions = {
    addhow() { ui.open(howHtml(myPhone())); },
    addtab(b) { ui.refill(howHtml(b.dataset.v)); document.querySelector(`.addtabs [data-v="${b.dataset.v}"]`)?.focus({ preventScroll: true }); },
    addclose: closed,
    added: installed,
    addremind(b) { remind(!reminds()); b.setAttribute("aria-checked", reminds()); },
  };
  document.body.insertAdjacentHTML("beforeend", STRIP);
  if (inApp()) keep({ installed: true }); // Android: the browser and the installed app share this
  addEventListener("appinstalled", installed);
  addEventListener("beforeinstallprompt", () => { if (state().installed) { keep({ installed: false }); paint(); } }); // Chrome only offers it when it isn't installed (any more)
  paint();
  return { actions, closed, later, start, reminds, inApp };
}
