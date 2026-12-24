// What people say of study places and classrooms: stars (study places only) and today's reports ("closed", "full", "room was locked").
// app.js loads this once the service has it (features() in js/service.js). In its pages and popups it leaves empty spots,
//   <div class="said" data-said="stars | short | note | box" data-key="space:…"></div>
// and paint() fills them in. They stay or become empty when there is nothing to say, the service is off, or the day is over.
// A report never changes what the site itself says of a place: not its state, not the order, filters, suggestions or the map.
import { keepFocus } from "../../focus.js";
import { kindsOf, known, learn as learnAll, myReport, myStars, ratingOf, refresh, reportsOf, sendReport, sendStars, zurichDay } from "./data.js";

/* ---- Every text. {n}: how many, {avg}: the average ---- */
const TEXT = {
  rate: "Rate this place",
  average: { one: "{avg} on average, 1 rating", other: "{avg} on average, {n} ratings" },
  onCard: { one: "Rated {avg} of 5 by 1 person", other: "Rated {avg} of 5 by {n} people" },
  unrated: "No ratings yet",
  hint: "Tap a star. Nobody sees that it was you.",
  mine: { one: "You gave it 1 star.", other: "You gave it {n} stars." },
  remove: "Remove my rating",
  sending: "Sending…",
  thanks: "Thank you! Your rating counts.",
  removed: "Your rating is removed.",
  wrong: "Something wrong here today?",
  report: "Report",
  title: "Report a problem",
  which: "What is wrong?",
  rules: "It counts for today only. Others see it once 2 people report the same.",
  send: "Send report",
  first: "Thank you! Others see it once 2 people report the same.",
  joined: "Thank you! Others see it for the rest of the day.",
  undo: "Take it back",
  undone: "Your report is taken back.",
  source: "From people who use this site. Not official.",
  close: "Close",
  failed: "This couldn’t be sent, so it doesn’t count yet. Check your connection and try again.",
  many: "That’s a lot for now, so it wasn’t sent. Please try again later.",
};

// For each kind: its icon, its name to choose, what others see in a popup and on a card, and what you see after you sent it.
// Never for fewer than 2 people, so there is no text for one
const KIND = {
  closed: { icon: "clock", name: "Closed", many: "{n} people reported: closed today", short: "{n} reported: closed", mine: "You reported: closed today." },
  full: { icon: "group", name: "Full", many: "{n} people reported: full today", short: "{n} reported: full", mine: "You reported: full today." },
  wifi: { icon: "live", name: "No Wi-Fi", many: "{n} people reported: no Wi-Fi today", short: "{n} reported: no Wi-Fi", mine: "You reported: no Wi-Fi today." },
  power: { icon: "sock", name: "No power", many: "{n} people reported: no power today", short: "{n} reported: no power", mine: "You reported: no power today." },
  noise: { icon: "loud", name: "Too noisy", many: "{n} people reported: too noisy today", short: "{n} reported: too noisy", mine: "You reported: too noisy today." },
  other: { icon: "alert", name: "Something else is broken", many: "{n} people reported: something else is broken today", short: "{n} reported: a problem", mine: "You reported: something else is broken today." },
  locked: { icon: "lock", name: "Room was locked", many: "{n} people reported: locked today", short: "{n} reported: locked", mine: "You reported: locked today." },
};

/* ---- What fills the spots ---- */
// message: the answer to the last tap, { el: the spot it stands in, about: "stars" or "report", text, bad, day: gone with the day }
let ui = null, message = null;
const say = (el, about, text, bad = false) => { message = { el, about, text, bad, day: zurichDay() }; };
const said = (el) => (message?.el === el && message.day === zurichDay() ? message : null);
const fill = (text, values) => ui.esc(text.replace(/\{(\w+)\}/g, (_, name) => values[name]));
const count = (text, n, values = {}) => fill(n === 1 ? text.one : text.other, { n, ...values });
const button = (act, text) => `<button class="btn sm" type="button" data-act="${act}" data-k="${act === "sayundo" ? "sayreport" : act}">${text}</button>`; // data-k: for the focus
const line = (text, bad = false) => `<p class="xs${bad ? " bad" : ""}" role="status">${text}</p>`;

const avgText = (r) => r.avg.toFixed(1), avgShort = (r) => avgText(r).replace(".0", ""); // as at the dishes
function starsHtml(key) {
  const r = ratingOf(key); if (!r) return "";
  return `<span class="wpill">${ui.ic("star")}<span aria-hidden="true">${avgShort(r)}</span><span class="vh">${count(TEXT.onCard, r.n, { avg: avgText(r) })}</span></span>`;
}
function rateHtml(key, answer) {
  const r = ratingOf(key), waits = sending?.key === key ? sending.stars : null, mine = waits ?? myStars(key);
  const text = waits != null ? line(TEXT.sending) : answer?.about === "stars" ? line(answer.text, answer.bad) : line(mine ? count(TEXT.mine, mine) : TEXT.hint);
  return `<div class="tch"><b>${TEXT.rate}</b><small>${r ? count(TEXT.average, r.n, { avg: avgText(r) }) : TEXT.unrated}</small></div>
    ${ui.stars(mine, (n) => `data-act="saystar" data-k="say${n}" data-v="${n}"`)}
    <div class="sayrow">${text}${mine && waits == null ? button("sayunrate", TEXT.remove) : ""}</div>`;
}
function reportHtml(key, answer) {
  const mine = myReport(key), text = answer?.about === "report" ? line(answer.text, answer.bad) : line(mine ? KIND[mine].mine : TEXT.wrong);
  return `<div class="sayrow">${text}${mine ? button("sayundo", TEXT.undo) : button("sayreport", TEXT.report)}</div>`;
}
// Reports are about today: nothing of them while the page shows another day
const PARTS = {
  stars: starsHtml,
  short(key) {
    const [most] = ui.today(key) ? reportsOf(key) : [];
    return most ? `<span class="saytag">${ui.ic("group")}<span>${fill(KIND[most[0]].short, { n: most[1] })}</span></span>` : "";
  },
  note(key) {
    const L = ui.today(key) ? reportsOf(key) : [];
    return L.length ? `<div class="saynote" role="note">${ui.ic("group")}<div>${L.map(([kind, n]) => `<b>${fill(KIND[kind].many, { n })}</b>`).join("")}<small>${TEXT.source}</small></div></div>` : "";
  },
  box(key, answer) {
    const parts = [key.startsWith("space:") && rateHtml(key, answer), ui.today(key) && reportHtml(key, answer)].filter(Boolean);
    return parts.length ? `<div class="tcard">${parts.join("")}</div>` : "";
  },
};

const painted = new WeakMap(); // what each spot has
function paint(root = document) {
  if (!ui) return;
  for (const el of root.querySelectorAll("[data-said]")) {
    const { said: part, key } = el.dataset, isNew = !painted.has(el), html = known() && !ui.busy() ? PARTS[part](key, said(el)) : "";
    if (isNew ? html : painted.get(el) !== html) keepFocus(el, () => { el.innerHTML = html; });
    painted.set(el, html);
    if (isNew && part === "box" && html) refresh().then((more) => { if (more) paint(); }); // a popup that opens
  }
}

/* ---- Stars: a tap is the vote. It shows at once, and is taken back if it didn't arrive ---- */
let sending = null; // { key, stars }
const spotOf = (b) => b.closest("[data-said]");
async function sendRating(b, stars) {
  const el = spotOf(b), { key } = el.dataset; if (sending) return;
  sending = { key, stars }; message = null; paint();
  const how = await sendStars(key, stars, ui.device());
  sending = null; say(el, "stars", how === "ok" ? (stars ? TEXT.thanks : TEXT.removed) : TEXT[how], how !== "ok");
  paint(); focusIn(el, `[data-k=say${stars || 1}]`);
}
// The button that was tapped may be gone: the keyboard goes on next to it
const focusIn = (el, to) => { if (el.isConnected && !el.contains(document.activeElement)) el.querySelector(to)?.focus({ preventScroll: true }); };

/* ---- Reports: a small popup to choose what is wrong. A tap only picks, "Send report" sends it ---- */
let popup = null, asked = null; // asked: { el, key, kind, waits, text } while it is open
const chip = (kind) => `<button class="chip" type="button" data-act="saykind" data-k="${kind}" data-v="${kind}" aria-pressed="${asked.kind === kind}">${ui.ic(KIND[kind].icon)}${KIND[kind].name}</button>`;
function drawPopup() {
  const { key, kind, waits, text, place } = asked;
  keepFocus(popup, () => {
    popup.innerHTML = `<div class="scin"><button class="schx" type="button" data-act="close" aria-label="${TEXT.close}">${ui.ic("x")}</button>
      <div class="sch"><div class="st"><h2 id="sayTitle">${TEXT.title}</h2><p class="scl">${ui.esc(place)}</p></div></div>
      <div class="chips" role="group" aria-label="${TEXT.which}">${kindsOf(key).map(chip).join("")}</div>
      <p class="scn${text ? " bad" : ""}" role="status">${text || TEXT.rules}</p>
      <div class="scft"><button type="button" class="scok" data-act="saysend" data-k="saysend"${kind && !waits ? "" : " disabled"}>${waits ? TEXT.sending : TEXT.send}</button></div></div>`;
  });
}
function openPopup(b) {
  if (!popup) {
    popup = Object.assign(document.createElement("dialog"), { className: "prefs scope", id: "sayPopup" });
    popup.setAttribute("aria-labelledby", "sayTitle");
    popup.addEventListener("click", (e) => { if (e.target === popup) popup.close(); });
    popup.addEventListener("close", () => { asked = null; });
    document.body.append(popup);
  }
  const el = spotOf(b), { key } = el.dataset, kinds = kindsOf(key);
  asked = { el, key, place: document.querySelector("#st")?.textContent || "", kind: kinds.length === 1 ? kinds[0] : "", waits: false, text: "" };
  message = null; drawPopup(); popup.showModal();
}
async function send() {
  const { el, key, kind } = asked, mine = asked; if (mine.waits || !kind) return;
  Object.assign(mine, { waits: true, text: "" }); drawPopup();
  const how = await sendReport(key, kind, ui.device());
  Object.assign(mine, { waits: false, text: how === "ok" ? "" : TEXT[how] });
  if (how === "ok") {
    say(el, "report", reportsOf(key).some(([k]) => k === kind) ? TEXT.joined : TEXT.first);
    if (asked === mine) popup.close();
    paint(); focusIn(el, "[data-k=sayreport]");
  } else if (asked === mine) { drawPopup(); focusIn(popup, "[data-k=saysend]"); }
}
async function takeBack(b) {
  const el = spotOf(b); b.disabled = true;
  const how = await sendReport(el.dataset.key, null, ui.device());
  b.disabled = false; say(el, "report", how === "ok" ? TEXT.undone : TEXT[how], how !== "ok");
  paint(); focusIn(el, "[data-k=sayreport]");
}

export const actions = {
  saystar: (b) => sendRating(b, +b.dataset.v),
  sayunrate: (b) => sendRating(b, 0),
  sayreport: openPopup,
  saykind(b) { Object.assign(asked, { kind: b.dataset.v, text: "" }); drawPopup(); },
  saysend: send,
  sayundo: takeBack,
};

export function learn(now) { learnAll(now); paint(); }
// app: esc, ic, stars(how many, attributes of a button), device() the random number, today(key): does the page show today,
// busy(): the tour shows the pages
export function start(app) { ui = app; return { learn, paint, actions }; }
