// The form for feedback, requests and problems. app.js loads this when somebody opens it: in Settings, or by the link #feedback. Both are
// there only once the service says that it takes messages (features() in js/service.js).
// What is typed is kept on the device until it has arrived (data.js): after a failure, a closed popup or a new start it is still there.
import { number, t, texts } from "../i18n.js";
import { keepAbove } from "../../focus.js";
import { cleanText, draft, dropDraft, keepDraft, KINDS, lengthOf, mistakes, MOST, sendMessage } from "./data.js";

/* ---- Every text is in site/i18n/, section "message". {n}: a number, {email}: the address somebody typed ---- */
const TEXT = texts("message");
const KIND = Object.fromEntries(Object.entries({ feedback: "msg", request: "spark", problem: "alert" }).map(([kind, icon]) => [kind, { icon, ...texts(`message.${kind}`) }]));
// What is wrong with a field, or why a message didn't go
const WRONG = texts("message.wrong");
const FIELD = { empty: "text", short: "text", long: "text", text: "text", links: "text", email: "email" }; // where it is said, else above "Send"

let ui = null, popup = null, opened = 0, waits = false;
const $ = (q) => popup.querySelector(q);
const fill = (text, values) => ui.esc(text.replace(/\{(\w+)\}/g, (_, name) => values[name]));

/* ---- What it looks like. It is drawn once when it opens: later only the parts that change, so that nobody loses the cursor ---- */
const chip = (kind, on) => `<button class="chip" type="button" data-act="fbkind" data-v="${kind}" aria-pressed="${on}">${ui.ic(KIND[kind].icon)}${KIND[kind].name}</button>`;
const closeButton = () => `<button class="schx" type="button" data-act="close" aria-label="${TEXT.close}">${ui.ic("x")}</button>`;
// The hidden field against spam: a name that means nothing, and what keeps browsers and password managers out of it (1Password, LastPass,
// Bitwarden, Dashlane)
const NO_AUTOFILL = 'tabindex="-1" autocomplete="off" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other"';
const formHtml = ({ kind, text, email }) => `<form class="scin fb" novalidate>${closeButton()}
  <div class="sch"><div class="st"><h2 id="fbTitle" tabindex="-1">${TEXT.title}</h2><p class="scl">${TEXT.who}</p></div></div>
  <div class="fbin">
    <div class="chips" role="group" aria-label="${TEXT.what}">${KINDS.map((k) => chip(k, k === kind)).join("")}</div>
    <div class="fbf"><label for="fbText">${TEXT.text}</label>
      <p class="fbwhy" id="fbPersonal">${TEXT.personal}</p>
      <textarea id="fbText" rows="5" placeholder="${KIND[kind].hint}" aria-describedby="fbPersonal fbTextBad fbCount">${ui.esc(text)}</textarea>
      <div class="fbn"><p class="fbbad" id="fbTextBad"></p><span id="fbCount"></span></div></div>
    <div class="fbf"><label for="fbEmail">${TEXT.email} <small>${TEXT.optional}</small></label>
      <input id="fbEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" value="${ui.esc(email)}" aria-describedby="fbEmailBad fbEmailWhy">
      <p class="fbbad" id="fbEmailBad"></p><p class="fbwhy" id="fbEmailWhy">${TEXT.emailWhy}</p></div>
    <div class="fbtrap" aria-hidden="true"><label>${TEXT.trap}<input id="fbTrap" name="fbq7" ${NO_AUTOFILL}></label></div>
    <p class="fbwhy">${TEXT.sent} <a href="privacy.html">${TEXT.privacy}</a></p>
  </div>
  <p class="scn bad" id="fbSay" role="alert"></p><p class="vh" id="fbLeft" role="status"></p>
  <div class="scft"><button class="scok" type="submit">${TEXT.send}</button></div></form>`;
const thanksHtml = (email) => `<div class="scin fb">${closeButton()}
  <div class="fbthanks" role="group" tabindex="-1" aria-labelledby="fbTitle" aria-describedby="fbDone"><span class="sic gr">${ui.ic("check")}</span><h2 id="fbTitle">${globalThis.testMode ? TEXT.testMode : TEXT.thanks}</h2>
    ${globalThis.testMode ? "" : `<p id="fbDone">${TEXT.arrived}${email ? ` ${fill(TEXT.answer, { email })}` : ""}</p>`}</div>
  <div class="scft"><button class="btn sm" type="button" data-act="fbagain">${TEXT.again}</button><button class="scok" type="button" data-act="close">${TEXT.done}</button></div></div>`;

/* ---- What is typed ---- */
const typed = () => ({ kind: $(".chip[aria-pressed=true]").dataset.v, text: $("#fbText").value, email: $("#fbEmail").value });
let leftSaid = 0;
function showCount() {
  const n = lengthOf($("#fbText").value), left = MOST - n, text = left < 0 ? t("message.over", { n: -left }).replace(-left, number(-left)) : fill(TEXT.count, { n: number(n) });
  $("#fbCount").textContent = text; $("#fbCount").classList.toggle("fbbad", left < 0);
  // read out only near the end, and once somebody stops typing
  clearTimeout(leftSaid); leftSaid = setTimeout(() => { if (popup.open && $("#fbLeft")) $("#fbLeft").textContent = left > 100 ? "" : left < 0 ? text : t("message.left", { n: left }); }, 800);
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
  showWaiting(true);
  const how = await sendMessage(message, { opened, trap: !!$("#fbTrap").value });
  showWaiting(false);
  if (how === "ok") dropDraft();
  if (!popup.open) { if (how === "ok") popup.innerHTML = ""; ui.toast(how !== "ok" ? TEXT.laterFailed : globalThis.testMode ? TEXT.testMode : TEXT.laterOk); ui.changed(); return; }
  if (how !== "ok") return refuse(how);
  popup.innerHTML = thanksHtml(cleanText(message.email)); $(".fbthanks").focus();
}

/* ---- The popup ---- */
const fit = (e) => keepAbove(popup, e); // over a phone's keyboard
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
  opened = performance.now(); popup.innerHTML = formHtml(draft()); showCount();
}
export function open() {
  if (!popup) makePopup();
  if (popup.open) return;
  if (!waits) drawForm(); // else the message is still on its way, and the form shows that
  popup.showModal(); fit();
  // on a phone the keyboard would come up at once and hide half of the form
  if (ui.phone()) $("#fbTitle").focus({ preventScroll: true }); else { const box = $("#fbText"); box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
}

export const actions = {
  fbkind(b) {
    if (waits) return;
    for (const x of popup.querySelectorAll(".chip")) x.setAttribute("aria-pressed", x === b);
    $("#fbText").placeholder = KIND[b.dataset.v].hint; keepDraft(typed());
  },
  fbagain() { drawForm(); $("#fbText").focus(); },
};
// app: esc, ic, toast(text), phone(): is it a small screen, changed(): it was closed or a message arrived, so the row in Settings may say something else
export function start(app) { ui = app; return { open, actions }; }
