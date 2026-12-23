// The study buddy, loaded by buddy.js when it is switched on. app.js gives it what it may use of the app (ui) and shows what
// it gets back: cards() on Home and Study places, pins() on the map, panel() in Settings.
import { ZONES } from "../../zones.js";
import { cardsHtml, hide, linked, pinsHtml, placePins, startFriends } from "./friends.js";
import { actions, opened, paint, panelHtml, startPanel } from "./panel.js";

const $ = (q) => document.querySelector(q);

// Its look, with the same ?v= as this file (the deploy step stamps it)
const css = () => new Promise((ok, no) => {
  const href = new URL(`../../buddy.css${new URL(import.meta.url).search}`, import.meta.url).href;
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: ok, onerror: () => no(new Error("buddy.css")) }));
});
const cards = () => `<div class="buds" id="buds">${cardsHtml()}</div>`;
// The page may have been drawn before this was loaded
function show(S) {
  const box = $("#buds");
  if (box) box.innerHTML = cardsHtml();
  else if (S.tab === "home" || S.tab === "study") $("#main :is(.now, #res)")?.insertAdjacentHTML("beforebegin", cards());
}

// ui: S, data(), esc, ic, near(building), dist(building), toast(text), busy(), pinsChanged()
export async function start(app) {
  await css();
  const nearestZone = () => {
    const far = (z) => Math.min(...z.buildings.map((b) => (app.data().b[b] ? app.dist(b) : Infinity)));
    return ZONES.reduce((a, b) => (far(b) < far(a) ? b : a)).id;
  };
  const ui = { ...app, nearestZone, changed() { show(app.S); app.pinsChanged(); paint(true); } };
  startPanel(ui); startFriends(ui); show(app.S);
  return { cards, pins: pinsHtml, placePins, panel: panelHtml, opened, linked, actions: { ...actions, budhide: (b) => hide(+b.dataset.v) } };
}
