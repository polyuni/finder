// Settings, "Study buddy": your own link (who sees you, where, pause, new link, erase) and the friends you see.
import { listHtml, linked } from "./friends.js";
import { timeOf, zoneOf, zoneOptions, zoneText } from "./places.js";
import * as service from "./service.js";

const $ = (q) => document.querySelector(q);
// seen: {zone, since}, what friends see of you, null: not asked yet; picked: the library chosen in the menu
let ui = null, seen = null, picked = "", note = "", running = false;

/* ---- The page ---- */
const intro = `<p class="fnote">Show friends which library you are at. Whoever has your link sees your name, the library and since when, until you leave, and for 10 hours at most.</p>`;
const newForm = () => `<form class="join" data-buddy="new"><label class="pks"><input name="name" maxlength="20" placeholder="Your name, as friends see it" aria-label="Your name, as friends see it" autocomplete="nickname"></label><button class="btn main" type="submit">Create my link</button></form>
  <p class="fnote">Create it on the phone you carry with you: only this device can then say where you are. Your exact position and earlier places are never sent or kept.</p>`;

function seenRow(me) {
  const z = zoneOf(seen?.zone), text = me.pause ? ["Nothing", "Paused"] : !seen ? ["…", ""] : z ? [`At ${zoneText(z)}`, `Since ${timeOf(seen.since)}, as ${me.name}`] : ["Not at a library", `As ${me.name}`];
  return `<div class="srow"><span class="sic vi">${ui.ic("group")}</span><span class="st"><b>${ui.esc(text[0])}</b><small>${ui.esc(text[1])}</small></span>${z && !me.pause ? `<button class="btn sm" type="button" data-act="budleft">I left</button>` : ""}</div>`;
}
const pauseRow = (on) => `<button type="button" class="srow" role="switch" data-act="budpause" aria-checked="${on}"><span class="sic or">${ui.ic("still")}</span><span class="st"><b>Pause</b><small>Friends see nothing, and nothing is kept</small></span><i class="sw2"></i></button>`;
const phoneRow = () => `<a class="srow" href="buddy-setup.html"><span class="sic bl">${ui.ic("phone")}</span><span class="st"><b>Let my phone do it</b><small>When you arrive at a library and when you leave</small></span>${ui.ic("go")}</a>`;
const hereForm = (chosen) => `<div class="join"><span class="psel budsel"><select id="budzone" aria-label="Library">${zoneOptions(chosen)}</select>${ui.ic("down")}</span><button class="btn main" type="button" data-act="budhere">I’m here now</button></div>`;

function ownHtml(me) {
  const link = service.linkOf(me.view), chosen = picked || seen?.zone || ui.nearestZone();
  return `<small class="cap">YOUR LINK</small><div class="codebox"><code class="budlink"><span>${ui.esc(link.replace(/^https?:\/\//, ""))}</span></code><button class="btn blt" type="button" data-act="budshare">${ui.ic("share")}${navigator.share ? "Share" : "Copy"}</button></div>
    <small class="cap">WHAT FRIENDS SEE</small><div class="scard">${seenRow(me)}${pauseRow(me.pause)}${phoneRow()}</div>${me.pause ? "" : hereForm(chosen)}
    <div class="pbtns"><button class="btn blt" type="button" data-act="budrotate">${ui.ic("refresh")}<span>New link, end the old one</span></button><button class="btn ort" type="button" data-act="buderase">${ui.ic("trash")}<span>Stop and erase</span></button></div>`;
}
const friendForm = `<form class="join" data-buddy="friend"><label class="pks"><input name="link" placeholder="Paste a friend’s link" aria-label="A friend’s link" autocomplete="off" autocapitalize="none" spellcheck="false"></label><button class="btn blt" type="submit">Add</button></form>`;
export function panelHtml() {
  const me = service.me(), list = listHtml();
  return `<section class="pg" id="pbuddy" data-pg="buddy"><div class="psh"><h3>Study buddy</h3>${me ? `<span class="ok2${me.pause ? " off" : ""}"><i></i>${me.pause ? "Paused" : "Link on"}</span>` : ""}</div>
    ${intro}${me ? ownHtml(me) : newForm()}${note ? `<p class="err" role="alert">${ui.esc(note)}</p>` : ""}
    <small class="cap">FRIENDS YOU SEE</small>${list ? `<div class="scard">${list}</div>` : ""}${friendForm}</section>`;
}
// background: an answer came in by itself. It doesn't disturb whoever is typing
export function paint(background = false) {
  const box = $("#pbuddy");
  if (!box || (background && box.querySelector("input:focus, select:focus"))) return;
  const act = box.contains(document.activeElement) ? document.activeElement.dataset.act : "";
  box.outerHTML = panelHtml();
  if (act) $(`#pbuddy [data-act="${act}"]`)?.focus({ preventScroll: true });
}

/* ---- What the buttons do ---- */
const ended = (e) => {
  if (!e.gone) return "The service doesn’t answer. Check your connection and try again.";
  service.forgetMe(); seen = null;
  return "Your link was no longer there. Create a new one.";
};
async function run(job) {
  if (running) return;
  running = true; note = "";
  try { await job(); } catch (e) { note = ended(e); }
  running = false; paint();
}
// What can't be undone needs a second tap within 4 seconds
function sure(b) {
  if (b.dataset.sure) return true;
  const text = b.querySelector("span"), was = text.textContent;
  b.dataset.sure = "1"; text.textContent = "Tap again to do it";
  setTimeout(() => { delete b.dataset.sure; text.textContent = was; }, 4000);
  return false;
}
async function share() {
  const url = service.linkOf(service.me().view);
  try {
    if (navigator.share) return await navigator.share({ title: "Study buddy", text: "See which library I’m at", url });
    await navigator.clipboard.writeText(url); ui.toast("Link copied");
  } catch { /* closed, or no clipboard: the link can be marked and copied */ }
}
const go = (zone) => run(async () => {
  seen = await service.place(zone); picked = "";
  if (!seen.pause) ui.toast(zone ? `Friends see you at ${zoneText(zoneOf(zone))}` : "Friends no longer see you there");
});

export const actions = {
  budshare: share,
  budhere: () => go($("#budzone").value),
  budleft: () => go(null),
  budpause: () => run(async () => { await service.pause(!service.me().pause); seen = { zone: null, since: null }; }),
  budrotate: (b) => { if (sure(b)) run(async () => { await service.rotate(); ui.toast("Send your friends the new link"); }); },
  buderase: (b) => { if (sure(b)) run(async () => { await service.erase(); seen = null; ui.toast("Erased: nobody sees you any more"); }); },
};
const forms = {
  new: ({ name }) => name.value.trim() ? run(async () => { await service.create(name.value.trim()); seen = { zone: null, since: null }; }) : name.focus(),
  friend({ link }) {
    const token = link.value.match(/\b[0-9a-f]{32}\b/)?.[0] ?? "";
    if (token) link.blur(); // so that the list may be drawn again
    linked(token);
  },
};
export function startPanel(app) {
  ui = app;
  document.addEventListener("change", (e) => { if (e.target.id === "budzone") picked = e.target.value; });
  document.addEventListener("submit", (e) => {
    const form = forms[e.target.dataset?.buddy];
    if (form) { e.preventDefault(); form(e.target.elements); }
  });
}
// Settings were opened: what do friends see right now?
export async function opened() {
  const me = service.me(), was = seen;
  if (!me) return;
  try {
    const answer = await service.look(me.view);
    if (seen === was) seen = answer; // else something was tapped meanwhile, and that is newer
    note = "";
  } catch (e) {
    // the token on this device may still be good, so it stays: a new link brings it back
    if (e.gone && service.isNew(me.made)) return;
    note = e.gone ? "Your link doesn’t work any more. “New link” makes one that does." : ended(e);
  }
  paint(true);
}
