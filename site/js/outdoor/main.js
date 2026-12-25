// "Outside" on the map: velo parking, fountains, shared bikes and scooters. app.js loads this only once somebody taps "Outside"
// or has left a switch on, and gives it what it may use of the app and the map (see start()). Another map, a flat one for
// example, only has to answer view().
import { nowMs } from "../../clock.js";
import { joined, t } from "../i18n.js";
import { count, nearest, readOutdoor } from "./data.js";
import { isOff } from "../offline/net.js";
import { ASK_EVERY, ageText, askSharing, isLive, stillThere } from "./sharing.js";
import { addIcons } from "./icons.js";
import { Pins, spread } from "./pins.js";
import { bodyHtml, listHtml, popupHtml, shortOf } from "./popup.js";

// The switches. A new one (car parking, step-free entrances, defibrillators) is an entry here, and a list of points
// in lists() below
const KINDS = [
  { id: "velo", name: t("outside.velo"), icon: "bike", off: t("outside.veloOff") },
  { id: "water", name: t("outside.water"), icon: "drop", off: t("outside.waterOff") },
  { id: "share", name: t("outside.share"), icon: "scooter", off: t("outside.shareOff") },
];
const FILE = "data/outdoor.json", AGAIN = 60e3; // a file that didn't load is asked for again after a minute
const TICK = 10e3, ANSWER = 12e3; // how often it looks whether it is time to ask, and how long an answer may take
const NEAR_HOUSE = 500; // metres: a velo parking further away than this isn't one of the building

let app = null, on = new Set(), pins = null, timer = 0, chosen = null, labels = [];
let outdoor = null, fileAt = 0, fileFails = false, waiting = false; // data/outdoor.json
const live = new Map(); // campus → { list, at: when the last good answer came, asked, fails, busy }
const ids = new Map(), seen = new Map(); // a point's key → its number in the address (#map-out-3) → the point

const icons = Object.fromEntries(KINDS.map((k) => [k.id, k.icon]));
const iconOf = (p) => (p.kind === "share" && !p.types.every((type) => type === "EScooter") ? "bike" : icons[p.kind]);
const numbered = (p) => {
  if (!ids.has(p.key)) ids.set(p.key, ids.size + 1);
  const full = Object.assign(p, { icon: iconOf(p) }, app.flat(p.pos)); seen.set(ids.get(p.key), full);
  return full;
};
const getJson = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(ANSWER), ...(url === FILE ? {} : { credentials: "omit", referrerPolicy: "no-referrer" }) });
  if (!res.ok) throw new Error(`${res.status} ${url.split("?")[0]}`);
  return res.json();
};

/* ---- Getting the data: only what is switched on ---- */
const wantsFile = () => on.has("velo") || on.has("water");
async function loadFile() {
  if (!wantsFile() || waiting || (outdoor && !fileFails) || (fileFails && nowMs() - fileAt < AGAIN)) return;
  waiting = true; fileAt = nowMs();
  try {
    const got = readOutdoor(await getJson(FILE));
    for (const L of [got.velo, got.water]) L?.forEach(numbered);
    outdoor = got; fileFails = !got.velo && !got.water;
  } catch { fileFails = true; }
  waiting = false; changed();
}
const liveHere = () => live.get(app.campus());
async function loadLive() {
  const campus = app.campus(), was = live.get(campus) || { list: null, at: 0, asked: -Infinity };
  if (!on.has("share") || was.busy || !app.visible() || nowMs() - was.asked < ASK_EVERY) return;
  live.set(campus, { ...was, busy: true, asked: nowMs() });
  const now = { asked: nowMs(), busy: false };
  try { now.list = (await askSharing(campus, getJson, nowMs)).map(numbered); now.at = nowMs(); now.fails = false; } catch { now.fails = true; }
  live.set(campus, { ...live.get(campus), ...now });
  if (now.list) for (const p of was.list || []) if (!now.list.some((x) => x.key === p.key)) p.gone = true;
  if (on.has("share")) changed();
}
function tick() {
  if (!app.visible()) return;
  loadFile(); loadLive(); retell(); // the ages count on
}
function follow() {
  clearInterval(timer); timer = on.size ? setInterval(tick, TICK) : 0;
  tick();
}

/* ---- What is shown ---- */
const lists = () => ({ velo: outdoor?.velo, water: outdoor?.water, share: liveHere()?.list && stillThere(liveHere().list, nowMs()) });
const here = (id) => (lists()[id] || []).filter((p) => app.onMap(p.pos));
const shownPoints = () => KINDS.filter((k) => on.has(k.id)).flatMap((k) => here(k.id));
// The data or a switch has changed: the pins, the lines in the popups and the switches
function changed() {
  if (on.size) { pins ??= new Pins(); pins.set(shownPoints()); } else { pins?.remove(); pins = null; }
  retell(); app.redraw();
}
function retell() {
  for (const el of document.querySelectorAll("[data-oline]")) { const html = lineOf(el.dataset.oline); if (el.innerHTML !== html) el.innerHTML = html; el.hidden = !html; }
  const open = document.querySelector("#sheet[open] [data-out]"), p = open && seen.get(+open.dataset.out);
  if (p?.kind === "share") { const html = bodyHtml(p, ui()); if (open.dataset.html !== html) app.keepFocus(open, () => { open.innerHTML = html; }); open.dataset.html = html; }
  for (const el of document.querySelectorAll("[data-act=outswitch]")) el.setAttribute("aria-checked", on.has(el.dataset.v));
  for (const el of document.querySelectorAll("[data-ostate]")) { const t = stateOf(el.dataset.ostate); if (el.textContent !== t) el.textContent = t; }
}

/* ---- The switches ---- */
const none = () => t(isOff() ? "legi.offline" : "common.notNow"); // "Needs internet"
const isWaiting = (id) => (id === "share" ? !liveHere() || (liveHere().busy && !liveHere().list) : waiting || (!outdoor && !fileFails));
function stateOf(id) {
  const kind = KINDS.find((k) => k.id === id); if (!on.has(id)) return kind.off;
  if (isWaiting(id)) return id === "share" && isOff() ? none() : t("common.loading");
  if (id === "share") {
    const { list, at, fails } = liveHere(), newest = list?.length ? Math.max(...list.map((p) => p.at)) : at, old = !isLive({ at: newest }, nowMs());
    if (!list || (fails && old)) return none();
    return old ? t("outside.oldData", { ago: ageText(newest, nowMs()) }) : here(id).length ? t("outside.onCampus", { n: here(id).length, ago: ageText(newest, nowMs()) }) : t("outside.noneOnCampus", { ago: ageText(newest, nowMs()) });
  }
  if (!lists()[id]) return none();
  const best = nearest(here(id), (p) => app.away(p.pos).m); if (!best) return t("outside.noneNear");
  return t("outside.nearest", { what: joined(app.away(best.pos).text, shortOf(best, nowMs())) });
}
const switchHtml = ({ id, name, icon }) => `<button type="button" class="srow" role="switch" data-act="outswitch" data-v="${id}" data-k="out:${id}" aria-checked="${on.has(id)}"><span class="sic gr">${app.ic(icon)}</span><span class="st"><b>${name}</b><small data-ostate="${id}">${app.esc(stateOf(id))}</small></span><i class="sw2" aria-hidden="true"></i></button>`;
const switchesHtml = () => `<h3>${t("outside.title")}</h3><div class="scard outs">${KINDS.map(switchHtml).join("")}</div>`;
const read = () => { on = new Set(app.saved().filter((id) => KINDS.some((k) => k.id === id))); };

/* ---- Popups ---- */
const ui = () => ({ ...app, now: nowMs });
// "Velo parking: 2 min, 40 places": the closest one to a building
function lineOf(b) {
  const best = on.has("velo") && nearest(outdoor?.velo, (p) => app.away(p.pos, b).m, NEAR_HOUSE); if (!best) return "";
  return `${app.ic("bike")}${t("outside.veloNear", { what: joined(app.away(best.pos, b).text, shortOf(best)) })}`;
}
const open = (p) => app.go(`#map-out-${ids.get(p.key)}`);

export function start(given) {
  app = given; addIcons(); read();
  return {
    // The map is there, or shows another campus, or the settings were changed elsewhere
    shown() { read(); changed(); follow(); },
    // under: the element the pins are right above; boxes: where the labels of the buildings are now
    draw(under, boxes) {
      labels = boxes || labels; const view = pins && app.view(); if (!view) return;
      pins.put(under); pins.draw(view, chosen, labels);
    },
    over: (x, y) => !!pins?.at(x, y),
    // A tap on the map: true if it was on a pin
    tap(x, y) {
      const pin = pins?.at(x, y); if (!pin) return false;
      if (pin.items.length === 1) open(pin.items[0]);
      else if (!app.closer(pin.pos, spread(pin))) app.list(listHtml(pin.items.map((p) => ({ id: ids.get(p.key), p })), ui()));
      return true;
    },
    popup(id) {
      const p = seen.get(count(id)); if (!p) return "";
      chosen = p.key; app.redraw();
      return popupHtml(id, p, ui());
    },
    closed() { if (!chosen) return; chosen = null; app.redraw(); },
    line: lineOf, switches: switchesHtml,
    turn(id) {
      if (on.has(id)) on.delete(id); else on.add(id);
      app.keep([...on]); changed(); follow(); retell(); // the last one: "Loading…"
    },
  };
}
