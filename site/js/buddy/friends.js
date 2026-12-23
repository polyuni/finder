// The friends whose link was opened on this device: a card on Home and Study places, a label on the map, a list in Settings.
import { nowMs } from "../../clock.js";
import { campusOfZone, timeOf, zoneOf, zoneText } from "./places.js";
import * as service from "./service.js";

const EVERY = 2 * 60e3, BACK = 15e3; // asked again after this long; when the app comes back to the front
const OLD = 10 * 60e3;               // an answer counts for this long when the service can't be reached
const answers = new Map();           // view token → {zone, since, at}
let ui = null, asked = -Infinity, failed = false;

const ago = (t) => Math.abs(nowMs() - t);
const and = (names) => names.join(", ").replace(/, ([^,]+)$/, " and $1");
const nameOf = (f) => f.name || "your friend";

/* ---- Asking ---- */
async function askOne(f) {
  try {
    const { name, zone, since } = await service.look(f.view);
    answers.set(f.view, { zone, since, at: nowMs() });
    service.nameFriend(f.view, name);
    if (!f.name) ui.toast(`You now see when ${name} is at a library`);
    return true;
  } catch (e) {
    if (!e.gone || (!f.name && ago(f.added) < service.NEW)) return false;
    service.dropFriend(f.view); answers.delete(f.view); // erased, or replaced by a new link
    ui.toast(f.name ? `${f.name}’s link has ended` : "That link doesn’t work any more");
    return true;
  }
}
async function ask() {
  const list = service.friends();
  asked = nowMs();
  if (!list.length) return;
  failed = !(await Promise.all(list.map(askOne))).every(Boolean);
  ui.changed();
}
const askAfter = (ms) => { if (!document.hidden && !ui.busy() && service.friends().length && ago(asked) >= ms) ask(); };

/* ---- Where a friend is: {z, since}, null when away, undefined when not known ---- */
function where(f) {
  const a = answers.get(f.view);
  if (!a || ago(a.at) > OLD) return undefined;
  if (!a.zone) return null;
  const z = zoneOf(a.zone);
  return z ? { z, since: a.since } : undefined;
}
// "5 min walk", from the building you are at to the nearest one of the zone
function way(z) {
  const known = z.buildings.filter((b) => ui.data().b[b]);
  if (!known.length) return "";
  if (z.buildings.length > 1 && z.buildings.includes(ui.S.at)) return ", close to you";
  const next = known.sort((a, b) => ui.dist(a) - ui.dist(b))[0], text = ui.near(next);
  return `, ${text[0].toLowerCase()}${text.slice(1)}`;
}

/* ---- What is shown ---- */
const row = (f, i, { z, since }) => `<div class="mpinfo bud"><span class="sic vi">${ui.ic("group")}</span>
  <span class="st"><b>${ui.esc(nameOf(f))} is at ${ui.esc(zoneText(z))}</b><small>Since ${timeOf(since)}${ui.esc(way(z))}</small></span>
  <a class="btn ghost" href="#map-study-${z.buildings[0]}" aria-label="Show ${ui.esc(z.name)} on the map">${ui.ic("map")}</a>
  <button class="btn ghost" type="button" data-act="budhide" data-v="${i}" aria-label="Hide ${ui.esc(nameOf(f))}">Hide</button></div>`;
function quietLine(list) {
  const known = list.every((f) => where(f) !== undefined), who = list.length > 1 ? "your friends are" : `${nameOf(list[0])} is`;
  if (!known) return failed ? `Can’t tell where ${who}: the service doesn’t answer` : `Looking where ${who} …`;
  return list.length > 1 ? `None of your ${list.length} friends is at a library right now` : `${list[0].name} isn’t at a library right now`;
}
export function cardsHtml() {
  const list = service.friends(), there = list.map((f, i) => [f, i, where(f)]).filter(([, , w]) => w);
  if (there.length) return there.map((x) => row(...x)).join("");
  return list.length ? `<p class="budq">${ui.ic("group")}<span>${ui.esc(quietLine(list))}</span></p>` : "";
}
export function listHtml() {
  const text = (w) => (w ? `At ${zoneText(w.z)} since ${timeOf(w.since)}` : w === null ? "Not at a library" : failed ? "The service doesn’t answer" : "…");
  return service.friends().map((f, i) => `<div class="srow"><span class="sic vi">${ui.ic("group")}</span>
    <span class="st"><b>${ui.esc(f.name || "A new friend")}</b><small>${ui.esc(text(where(f)))}</small></span>
    <button class="btn sm" type="button" data-act="budhide" data-v="${i}" aria-label="Hide ${ui.esc(nameOf(f))}">Hide</button></div>`).join("");
}

/* ---- On the map: one label per zone, on the ground in its middle ---- */
export function pinsHtml(campus) {
  const zones = new Map();
  for (const f of service.friends()) {
    const z = where(f)?.z;
    if (z && campusOfZone(z) === campus) zones.set(z, [...(zones.get(z) || []), nameOf(f)]);
  }
  return [...zones].map(([z, names]) => `<a class="budpin" href="#map-study-${z.buildings[0]}" data-at="${z.lat} ${z.lon}" aria-label="${ui.esc(`${and(names)}, at ${zoneText(z)}`)}"><b>${ui.ic("group")}${ui.esc(names[0])}${names.length > 1 ? ` +${names.length - 1}` : ""}</b></a>`).join("");
}
// For every picture of the map. at(lat, lon) gives the spot on the screen; used: where the buildings' labels can't go
export function placePins(box, at, used) {
  for (const p of box.querySelectorAll(".budpin")) {
    const [x, y] = at(...p.dataset.at.split(" ").map(Number)), w = (p.dataset.w ||= p.firstElementChild.offsetWidth) / 2 + 3;
    p.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    used.push([x - w, y - 42, x + w, y + 2]);
  }
}

/* ---- A link was opened, or pasted in Settings. "": only a part of one ---- */
export function linked(view) {
  const list = service.friends();
  if (!view) return ui.toast("This link isn’t complete. Copy all of it");
  if (view === service.me()?.view) return ui.toast("This is your own link: send it to a friend");
  if (!list.some((f) => f.view === view)) {
    if (list.length >= service.MAX_FRIENDS) return ui.toast(`${service.MAX_FRIENDS} friends at most: hide one in Settings`);
    service.addFriend(view);
  }
  ui.changed();
  return ask();
}
export function hide(i) {
  const f = service.friends()[i];
  if (!f) return;
  service.dropFriend(f.view); answers.delete(f.view);
  ui.toast(`${f.name || "Friend"} hidden. To undo, open the link again`);
  ui.changed();
}
export function startFriends(app) {
  ui = app;
  askAfter(0);
  setInterval(askAfter, 10e3, EVERY);
  document.addEventListener("visibilitychange", () => askAfter(BACK));
  addEventListener("online", () => askAfter(0));
}
