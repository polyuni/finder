// The messages from the form under Settings, for the owner: a table with a filter, and what can be done with each. A message is written by
// a stranger: it is only ever shown as text, its links can't be tapped, and "Answer" only opens the owner's own mail program.
import { esc, ic } from "../logic.js";
import { dayText } from "./dashboard-charts.js";

const KIND_NAMES = { feedback: "Feedback", request: "Request", problem: "Problem" };
const STATES = [["new", "New"], ["done", "Done"], ["", "All"]];
const SUBJECT = "Your message to PolyUni Room Finder", QUOTED = 400; // characters of the message in the answer
const FAILED = "That didn’t work. Check your connection and try again.";

let ui = null; // { el, ask, say, lost: called with an answer that isn't 200, changed: called after a change }
let list = [], more = false, state = "new", kind = "", asks = null, failed = false, loads = 0; // asks: the id whose "Delete?" is open

// The @ stays as it is, everything else that could mean something in an address is written out
export function answerLink({ email, text, day }) {
  const quote = [...text].slice(0, QUOTED).join("") + (text.length > QUOTED ? " …" : "");
  const body = `\n\n\nOn ${dayText(day)} you wrote:\n${quote.split("\n").map((line) => `> ${line}`).join("\n")}`;
  return `mailto:${email.split("@").map(encodeURIComponent).join("@")}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(body.replace(/\n/g, "\r\n"))}`;
}

const button = (act, id, text, cls = "") => `<button class="btn sm ${cls}" type="button" data-do="${act}" data-id="${id}">${text}</button>`;
function actions(m) {
  if (asks !== m.id) return `${m.email ? `<a class="btn sm answer" href="${esc(answerLink(m))}">Answer</a>` : ""}${m.state === "new" ? button("done", m.id, `${ic("check")}Done`) : button("new", m.id, "Not done")}${button("ask", m.id, `${ic("trash")}Delete`)}`;
  return `<span class="sure" id="sure${m.id}">Delete for good?</span>${button("delete", m.id, "Delete this one", "danger")}${m.email ? button("deleteFrom", m.id, "All from this address", "danger") : ""}${button("keep", m.id, "Keep")}`;
}
// Only messages from before 2027 have a page and a device
const from = (m) => [m.page && `page “${esc(m.page)}”`, m.device && esc(m.device)].filter(Boolean).join(", ");
const cell = (cls, html) => `<td role="cell" class="${cls}">${html}</td>`;
const row = (m) => `<tr role="row" data-row="${m.id}" class="${m.state === "new" ? "isnew" : ""}">${cell("mday", dayText(m.day))}${cell("kind", `<span class="cnt k-${esc(m.kind)}">${esc(KIND_NAMES[m.kind] ?? m.kind)}</span>`)}
  ${cell("text", `${m.spam ? '<span class="cnt k-spam">Possible spam</span>' : ""}<p>${esc(m.text)}</p>${from(m) ? `<small>${from(m)}</small>` : ""}`)}${cell("mail", m.email ? esc(m.email) : '<span class="nobody">No address</span>')}${cell("mact", actions(m))}</tr>`;

const NONE = { new: "No new messages.", done: "No messages are marked as done.", "": "No messages yet: they come from the form under Settings, Feedback." };
function table() {
  if (failed) return `<p class="empty">The messages couldn’t be loaded.</p>${button("again", 0, "Try again")}`;
  if (!list.length) return `<p class="empty">${kind && state !== "" ? "Nothing of this kind." : NONE[state]}</p>`;
  const heads = ["Day", "Kind", "Message", "From", "What to do"].map((h) => `<th role="columnheader" scope="col">${h}</th>`).join("");
  return `<table role="table" aria-label="Messages"><thead role="rowgroup"><tr role="row">${heads}</tr></thead><tbody role="rowgroup">${list.map(row).join("")}</tbody></table>${more ? button("older", 0, "Older messages") : ""}`;
}
function draw() {
  ui.el.querySelector(".msgs").innerHTML = table();
  for (const b of ui.el.querySelectorAll("[data-state]")) b.setAttribute("aria-pressed", b.dataset.state === state);
}
const focusOn = (q) => (ui.el.querySelector(q) || ui.el.querySelector("h2")).focus();

/* ---- Loading ---- */
const query = (before) => `/admin/feedback?${new URLSearchParams({ state, kind, ...(before && { before }) })}`;
export async function loadInbox({ older = false } = {}) {
  const mine = ++loads, got = await ui.ask(query(older ? list.at(-1)?.id : null));
  if (mine !== loads) return; // another filter was picked meanwhile
  failed = !Array.isArray(got.answer?.messages); asks = null;
  if (failed) {
    if (!older) list = [];
    ui.lost(got);
  } else {
    list = older ? [...list, ...got.answer.messages] : got.answer.messages; more = !!got.answer.more;
  }
  draw();
}

/* ---- What a button does ---- */
async function change(what, m) {
  const body = what === "deleteFrom" ? { do: what, email: m.email } : { do: what, id: m.id }, got = await ui.ask("/admin/feedback", body);
  if (got.status !== 200) { draw(); ui.say(FAILED, true); ui.lost(got); return; } // drawn again: its buttons work again
  const at = list.indexOf(m), same = (x) => x.email?.toLowerCase() === m.email?.toLowerCase();
  if (what === "deleteFrom") list = list.filter((x) => !same(x)); else if (what === "delete") list = list.filter((x) => x !== m); else m.state = what;
  if (state && what === m.state && what !== state) /* it doesn't belong to this filter any more */ list = list.filter((x) => x !== m);
  asks = null; draw(); ui.changed();
  ui.say({ done: "Marked as done.", new: "Marked as new.", delete: "Deleted.", deleteFrom: `Deleted everything from this address: ${got.answer?.changed ?? 0}.` }[what]);
  focusOn(list.includes(m) ? `[data-row="${m.id}"] button` : list.length ? `[data-row="${list[Math.min(at, list.length - 1)].id}"] button` : "h2");
}
const DO = {
  ask(m) { asks = m.id; draw(); focusOn(`[data-row="${m.id}"] [data-do=keep]`); },
  keep(m) { asks = null; draw(); focusOn(`[data-row="${m.id}"] [data-do=ask]`); },
  again: () => loadInbox(), older: () => loadInbox({ older: true }),
};

export function startInbox(app) {
  ui = app;
  ui.el.innerHTML = `<div class="ihead"><h2 id="inboxhead" tabindex="-1">Messages <span id="inboxnew" class="cnt" hidden></span></h2>
    <div class="ifilter"><div class="dbspans" role="group" aria-label="Which messages">${STATES.map(([v, t]) => `<button class="btn sm" type="button" data-state="${v}" aria-pressed="${v === state}">${t}</button>`).join("")}</div>
    <span class="psel"><select id="inboxkind" aria-label="Kind of message"><option value="">Every kind</option>${Object.entries(KIND_NAMES).map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>${ic("down")}</span></div></div>
    <p class="dbhint">Written by strangers: don’t open an address in a message without a look at it. “Possible spam” had something in a field that people don’t see: a program, or a password manager. A message is deleted after 12 months, an email address after 6.</p><div class="msgs"><p class="empty">Loading…</p></div>`;
  ui.el.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if ("state" in b.dataset) { state = b.dataset.state; loadInbox(); return; }
    const m = list.find((x) => x.id === Number(b.dataset.id)), what = b.dataset.do;
    if (Object.hasOwn(DO, what)) DO[what](m); else if (m) { b.disabled = true; change(what, m); }
  };
  ui.el.onkeydown = (e) => { if (e.key === "Escape" && asks !== null) DO.keep(list.find((x) => x.id === asks)); };
  ui.el.querySelector("#inboxkind").onchange = (e) => { kind = e.target.value; loadInbox(); };
  return loadInbox();
}
export function showNew(messages) {
  const n = ui?.el.querySelector("#inboxnew"); if (!n) return;
  n.hidden = !messages?.new; n.textContent = `${messages?.new ?? 0} new`;
}
