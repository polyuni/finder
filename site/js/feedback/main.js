// The form for feedback, requests and problems. app.js loads this when somebody opens it: in Settings, or by the link #feedback. Both are
// there only once the service says that it takes messages (features() in js/service.js).
// What is typed is kept on the device until it has arrived (data.js): after a failure, a closed popup or a new start it is still there.
import { cleanText, draft, dropDraft, keepDraft, KINDS, lengthOf, mistakes, MOST, sendMessage } from "./data.js";

/* ---- Every text. {n}: a number, {page}: a page of the site, {email}: the address somebody typed ---- */
const TEXT = {
  title: "Write a message",
  who: "Only the person who runs this site can read it.",
  what: "What is it?",
  text: "Your message",
  count: "{n} of 2,000",
  left: "{n} characters left",
  over: "{n} characters too many",
  email: "Your email",
  optional: "Only if you want an answer",
  emailWhy: "It is used for the answer and nothing else, and deleted after 6 months at the latest.",
  wherePhone: "Also send: “{page}”, on a phone",
  whereDesktop: "Also send: “{page}”, on a computer",
  whereWhy: "The page you are on. It helps to find a problem.",
  sent: "Only what you see here is kept. You don’t have to say who you are.",
  privacy: "Privacy",
  trap: "Leave this empty",
  send: "Send",
  sending: "Sending…",
  close: "Close",
  thanks: "Thank you!",
  arrived: "Your message has arrived.",
  answer: "If it needs an answer, that comes to {email}.",
  again: "Write another",
  done: "Done",
  laterOk: "Thank you! Your message has arrived",
  laterFailed: "Your message couldn’t be sent. It is still in the form",
};
const KIND = {
  feedback: { icon: "msg", name: "Feedback", hint: "What do you like, what not?" },
  request: { icon: "spark", name: "Request", hint: "What is missing? What would help you?" },
  problem: { icon: "alert", name: "Problem", hint: "What went wrong, and where?" },
};
// What is wrong with a field, or why a message didn't go
const WRONG = {
  empty: "Please write something first.",
  short: "That’s very short. Please write at least 10 characters.",
  long: "That’s too long. At most 2,000 characters can be sent.",
  text: "This text can’t be sent. Please write 10 to 2,000 characters.",
  links: "Please use at most 3 links, otherwise it looks like spam.",
  email: "This doesn’t look like an email address. Check it, or leave it empty.",
  failed: "Your message couldn’t be sent. Check your connection and try again. Your text stays here.",
  often: "There were many messages just now. Please try again in 10 minutes. Your text stays here.",
  today: "There were too many messages today. Please try again tomorrow. Your text stays here.",
};
const FIELD = { empty: "text", short: "text", long: "text", text: "text", links: "text", email: "email" }; // where it is said, else above "Send"

let ui = null, popup = null, opened = 0, page = null, waits = false;
const $ = (q) => popup.querySelector(q);
const fill = (text, values) => ui.esc(text.replace(/\{(\w+)\}/g, (_, name) => values[name]));
const number = (n) => n.toLocaleString("en-US");

/* ---- What it looks like. It is drawn once when it opens: later only the parts that change, so that nobody loses the cursor ---- */
const chip = (kind, on) => `<button class="chip" type="button" data-act="fbkind" data-v="${kind}" aria-pressed="${on}">${ui.ic(KIND[kind].icon)}${KIND[kind].name}</button>`;
const closeButton = () => `<button class="schx" type="button" data-act="close" aria-label="${TEXT.close}">${ui.ic("x")}</button>`;
const formHtml = ({ kind, text, email }) => `<form class="scin fb" novalidate>${closeButton()}
  <div class="sch"><div class="st"><h2 id="fbTitle" tabindex="-1">${TEXT.title}</h2><p class="scl">${TEXT.who}</p></div></div>
  <div class="fbin">
    <div class="chips" role="group" aria-label="${TEXT.what}">${KINDS.map((k) => chip(k, k === kind)).join("")}</div>
    <div class="fbf"><label for="fbText">${TEXT.text}</label>
      <textarea id="fbText" rows="5" placeholder="${KIND[kind].hint}" aria-describedby="fbTextBad fbCount">${ui.esc(text)}</textarea>
      <div class="fbn"><p class="fbbad" id="fbTextBad"></p><span id="fbCount"></span></div></div>
    <div class="fbf"><label for="fbEmail">${TEXT.email} <small>${TEXT.optional}</small></label>
      <input id="fbEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" value="${ui.esc(email)}" aria-describedby="fbEmailBad fbEmailWhy">
      <p class="fbbad" id="fbEmailBad"></p><p class="fbwhy" id="fbEmailWhy">${TEXT.emailWhy}</p></div>
    <label class="fbwhere"><span><b>${fill(page.phone ? TEXT.wherePhone : TEXT.whereDesktop, { page: page.name })}</b><small>${TEXT.whereWhy}</small></span><input type="checkbox" class="switch" id="fbWhere"></label>
    <div class="fbtrap" aria-hidden="true"><label>${TEXT.trap}<input name="subject" tabindex="-1" autocomplete="off"></label></div>
    <p class="fbwhy">${TEXT.sent} <a href="privacy.html">${TEXT.privacy}</a></p>
  </div>
  <p class="scn bad" id="fbSay" role="alert"></p><p class="vh" id="fbLeft" role="status"></p>
  <div class="scft"><button class="scok" type="submit">${TEXT.send}</button></div></form>`;
const thanksHtml = (email) => `<div class="scin fb">${closeButton()}
  <div class="fbthanks" role="group" tabindex="-1" aria-labelledby="fbTitle" aria-describedby="fbDone"><span class="sic gr">${ui.ic("check")}</span><h2 id="fbTitle">${TEXT.thanks}</h2>
    <p id="fbDone">${TEXT.arrived}${email ? ` ${fill(TEXT.answer, { email })}` : ""}</p></div>
  <div class="scft"><button class="btn sm" type="button" data-act="fbagain">${TEXT.again}</button><button class="scok" type="button" data-act="close">${TEXT.done}</button></div></div>`;

/* ---- What is typed ---- */
const typed = () => ({ kind: $(".chip[aria-pressed=true]").dataset.v, text: $("#fbText").value, email: $("#fbEmail").value });
let leftSaid = 0;
function showCount() {
  const n = lengthOf($("#fbText").value), left = MOST - n, text = fill(left < 0 ? TEXT.over : TEXT.count, { n: number(left < 0 ? -left : n) });
  $("#fbCount").textContent = text; $("#fbCount").classList.toggle("fbbad", left < 0);
  // read out only near the end, and once somebody stops typing
  clearTimeout(leftSaid); leftSaid = setTimeout(() => { if (popup.open && $("#fbLeft")) $("#fbLeft").textContent = left > 100 ? "" : left < 0 ? text : fill(TEXT.left, { n: left }); }, 800);
}
// why: what is wrong (WRONG), "" for nothing
function showWrong(field, why) {
  const box = $(field === "text" ? "#fbText" : "#fbEmail"), said = $(field === "text" ? "#fbTextBad" : "#fbEmailBad");
  said.textContent = why ? WRONG[why] : "";
  if (why) box.setAttribute("aria-invalid", "true"); else box.removeAttribute("aria-invalid");
}
// A mistake that was said goes as soon as it is mended, and no other comes while somebody is typing
function typing(e) {
  if (e.target.id === "fbText") showCount();
  if (!["fbText", "fbEmail"].includes(e.target.id)) return;
  const field = e.target.id === "fbText" ? "text" : "email"; keepDraft(typed()); $("#fbSay").textContent = "";
  if (e.target.hasAttribute("aria-invalid") && !mistakes(typed())[field]) showWrong(field, "");
}

/* ---- Sending ---- */
function showWaiting(on) {
  waits = on;
  const button = $("[type=submit]"); if (!button) return;
  button.textContent = on ? TEXT.sending : TEXT.send; button.setAttribute("aria-disabled", on);
  for (const box of popup.querySelectorAll("#fbText, #fbEmail")) box.readOnly = on;
}
function refuse(why) {
  if (!FIELD[why]) { $("#fbSay").textContent = WRONG[why]; return; }
  showWrong(FIELD[why], why);
  $(FIELD[why] === "text" ? "#fbText" : "#fbEmail").focus(); // its mistake is read out with it
}
async function send(e) {
  e.preventDefault(); if (waits) return;
  const message = typed(), wrong = mistakes(message); $("#fbSay").textContent = "";
  showWrong("email", ""); showWrong("text", "");
  if (wrong.email) refuse(wrong.email);
  if (wrong.text) refuse(wrong.text); // the first field last: that is where the keyboard goes
  if (wrong.email || wrong.text) return;
  const where = $("#fbWhere").checked ? { page: page.id, device: page.phone ? "phone" : "desktop" } : {};
  showWaiting(true);
  const how = await sendMessage(message, { opened, where, trap: $("[name=subject]").value });
  showWaiting(false);
  if (how === "ok") dropDraft();
  if (!popup.open) { if (how === "ok") popup.innerHTML = ""; ui.toast(how === "ok" ? TEXT.laterOk : TEXT.laterFailed); ui.changed(); return; }
  if (how !== "ok") return refuse(how);
  popup.innerHTML = thanksHtml(cleanText(message.email)); $(".fbthanks").focus();
}

/* ---- The popup ---- */
// With its keyboard open a phone shows less than the page knows of: the popup stays in the part that can be seen
function fit(e) {
  const seen = globalThis.visualViewport; if (!popup?.open || !seen || seen.scale > 1.01) return;
  popup.style.setProperty("--seen", `${Math.round(seen.height)}px`); popup.style.setProperty("--from", `${Math.round(seen.offsetTop)}px`);
  popup.classList.toggle("low", seen.height < 280); // a phone held sideways: no room for a title and a button that stay in place
  const at = document.activeElement; if (e?.type === "resize" && at?.matches("#fbText, #fbEmail")) at.scrollIntoView({ block: "nearest" });
}
function makePopup() {
  popup = Object.assign(document.createElement("dialog"), { className: "prefs scope", id: "fbPopup" }); popup.setAttribute("aria-labelledby", "fbTitle");
  // a click beside it closes it, but not when somebody marks text and lets go outside
  let down = null; popup.addEventListener("pointerdown", (e) => { down = e.target; });
  popup.addEventListener("click", (e) => { if (e.target === popup && down === popup) popup.close(); });
  popup.addEventListener("input", typing); popup.addEventListener("submit", send);
  popup.addEventListener("close", () => { clearTimeout(leftSaid); ui.changed(); });
  globalThis.visualViewport?.addEventListener("resize", fit); globalThis.visualViewport?.addEventListener("scroll", fit);
  document.body.append(popup);
}
function drawForm() {
  opened = performance.now(); page = ui.page(); popup.innerHTML = formHtml(draft()); showCount();
}
export function open() {
  if (!popup) makePopup();
  if (popup.open) return;
  if (!waits) drawForm(); // else the message is still on its way, and the form shows that
  popup.showModal(); fit();
  // on a phone the keyboard would come up at once and hide half of the form
  if (page.phone) $("#fbTitle").focus({ preventScroll: true }); else { const box = $("#fbText"); box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
}

export const actions = {
  fbkind(b) {
    if (waits) return;
    for (const x of popup.querySelectorAll(".chip")) x.setAttribute("aria-pressed", x === b);
    $("#fbText").placeholder = KIND[b.dataset.v].hint; keepDraft(typed());
  },
  fbagain() { drawForm(); $("#fbText").focus(); },
};
// app: esc, ic, toast(text), page(): { id, name, phone }, changed(): it was closed or a message arrived, so the row in Settings may say something else
export function start(app) { ui = app; return { open, actions }; }
