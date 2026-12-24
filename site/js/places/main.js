// What people say of study places and classrooms: stars (study places only) and today's reports ("closed", "full", "room was locked").
// app.js loads this once the service has it (features() in js/service.js). In its pages and popups it leaves empty spots,
//   <div class="said" data-said="stars | short | note | box" data-key="space:…"></div>
// and paint() fills them in. They stay or become empty when there is nothing to say, the service is off, or the day is over.
// A report never changes what the site itself says of a place: not its state, not the order, filters, suggestions or the map.
import { keepFocus } from "../../focus.js";
import { kindsOf, known, learn as learnAll, myReport, myStars, ratingOf, refresh, reportsOf, sendReport, sendStars } from "./data.js";

/* ---- Every text. {n}: how many, {avg}: the average, {place}: its name ---- */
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
  failed: "This couldn’t be sent, so it doesn’t count yet. Check your connection and try again.",
  many: "That’s a lot for now, so it wasn’t sent. Please try again later.",
};

/* ---- What fills the spots ---- */
let ui = null, message = null; // message: the last answer to a tap, { el: the spot it stands in, text, bad }
const fill = (text, values) => ui.esc(text.replace(/\{(\w+)\}/g, (_, name) => values[name]));
const count = (text, n, values = {}) => fill(n === 1 ? text.one : text.other, { n, ...values });
const button = (act, text, icon = "") => `<button class="btn sm" type="button" data-act="${act}">${icon && ui.ic(icon)}<span>${text}</span></button>`;
const line = (text, bad = false) => `<p class="xs${bad ? " bad" : ""}" role="status">${text}</p>`;

const avgText = (r) => r.avg.toFixed(1), avgShort = (r) => avgText(r).replace(".0", ""); // as at the dishes
function starsHtml(key) {
  const r = ratingOf(key); if (!r) return "";
  return `<span class="wpill">${ui.ic("star")}<span aria-hidden="true">${avgShort(r)}</span><span class="vh">${count(TEXT.onCard, r.n, { avg: avgText(r) })}</span></span>`;
}
function rateHtml(key, said) {
  const r = ratingOf(key), waits = sending?.key === key ? sending.stars : null, mine = waits ?? myStars(key);
  const text = waits != null ? line(TEXT.sending) : said ? line(said.text, said.bad) : line(mine ? count(TEXT.mine, mine) : TEXT.hint);
  return `<div class="tch"><b>${TEXT.rate}</b><small>${r ? count(TEXT.average, r.n, { avg: avgText(r) }) : TEXT.unrated}</small></div>
    ${ui.stars(mine, (n) => `data-act="saystar" data-k="say${n}" data-v="${n}"`)}
    <div class="sayrow">${text}${mine && waits == null ? button("sayunrate", TEXT.remove) : ""}</div>`;
}
const PARTS = {
  stars: starsHtml,
  short: () => "",
  note: () => "",
  box(key, said) {
    const stars = key.startsWith("space:") ? rateHtml(key, said) : "";
    return stars && `<div class="tcard">${stars}</div>`;
  },
};

const painted = new WeakMap(); // what each spot has
function paint(root = document) {
  if (!ui) return;
  for (const el of root.querySelectorAll("[data-said]")) {
    const { said, key } = el.dataset, isNew = !painted.has(el), html = known() && !ui.busy() ? PARTS[said](key, message?.el === el ? message : null) : "";
    if (isNew ? html : painted.get(el) !== html) keepFocus(el, () => { el.innerHTML = html; });
    painted.set(el, html);
    if (isNew && said === "box" && html) refresh().then((more) => { if (more) paint(); }); // a popup that opens
  }
}

/* ---- Stars: a tap is the vote. It shows at once, and is taken back if it didn't arrive ---- */
let sending = null; // { key, stars }
const spotOf = (b) => b.closest("[data-said]");
async function sendRating(b, stars) {
  const el = spotOf(b), { key } = el.dataset; if (sending) return;
  sending = { key, stars }; message = null; paint();
  const how = await sendStars(key, stars, ui.device());
  sending = null; message = { el, text: how === "ok" ? (stars ? TEXT.thanks : TEXT.removed) : TEXT[how], bad: how !== "ok" };
  paint();
}

export const actions = {
  saystar: (b) => sendRating(b, +b.dataset.v),
  sayunrate: (b) => sendRating(b, 0),
};

export function learn(now) { learnAll(now); paint(); }
// app: esc, ic, stars(how many, attributes of a button), device() the random number, busy() while the tour shows the pages
export function start(app) { ui = app; return { learn, paint, actions }; }
