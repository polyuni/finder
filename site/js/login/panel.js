// The panel under the account button: the same login as in Settings, Sync. What is typed, sent and wrong stays in main.js, which says what
// to show (view) and does what the buttons say; here is only what it looks like, and how it opens and closes. The ids of the fields are the
// same as in Settings, so the two are never on the page at once.
import { realMs } from "../../clock.js";
import { keepAbove, stayInside } from "../../focus.js";
import { lastSynced } from "../../sync.js";
import { t, texts } from "../i18n.js";
import { button } from "./button.js";

const TEXT = texts("login");
const OUT = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10M14.5 8l4.5 4-4.5 4M18.5 12H9.5"/></svg>';
let ui = null, box = null, clock = 0; // box: the panel, clock: "Synced just now" gets old

/* ---- What it looks like ---- */
const closer = () => `<button class="lgx" type="button" data-act="lgclose" aria-label="${t("common.close")}">${ui.ic("x")}</button>`;
const title = (text) => `<div class="lghead"><h2 id="lgTitle">${text.replace(/\S+-\S+/g, '<span class="lgword">$&</span>')}</h2>${closer()}</div>`; // "E-Mail" stays on one line
const main = (text, more) => `<button class="btn main" ${more}>${text}</button>`;
const small = (text, act) => `<button class="lgsmallbtn" type="button" data-act="${act}">${text}</button>`;
const row = (icon, text, act) => `<button class="lgrow" type="button" data-act="${act}">${icon}<span>${text}</span></button>`;
const badHtml = (bad) => `<p class="lgbad" id="lgBad" role="alert">${ui.esc(bad)}</p>`;
const form = (id, name, more, value, bad, send) => `<form data-login="${id}" novalidate><label for="${id}">${name}</label>
  <input id="${id}" ${more} value="${ui.esc(value)}" autocapitalize="none" spellcheck="false" aria-describedby="lgBad">${badHtml(bad)}
  ${main(send, 'type="submit" id="lgSend"')}</form>`;

const emailHtml = ({ typed, bad, ended }) => `${title(TEXT.title)}<p class="lgwhy">${TEXT.why}</p>${ended ? `<p class="lgended" id="lgEnded" role="alert">${TEXT.ended}</p>` : ""}
  ${form("lgEmail", TEXT.email, 'type="email" inputmode="email" autocomplete="email" placeholder="name@example.ch"', typed, ended ? "" : bad, TEXT.send)}
  <p class="lgkept">${TEXT.kept}</p>`;
const codeHtml = ({ digits, bad }) => `${title(TEXT.title)}<p class="lgwhy">${TEXT.sentYou}</p>
  ${form("lgCode", TEXT.code, 'inputmode="numeric" autocomplete="one-time-code" placeholder="000000"', digits, bad, TEXT.login)}
  <div class="lgtwo">${small(TEXT.again, "lgagain")}${small(TEXT.change, "lgchange")}</div>`;
const loggedIn = (line) => `<div class="lghead" id="lgIn"><span class="lgok">${ui.ic("check")}</span><div><h2 id="lgTitle">${TEXT.loggedIn}</h2>${line}</div>${closer()}</div>`;
const inHtml = ({ bad }) => `${loggedIn(`<p id="lgSync">${syncLine()}</p>`)}${badHtml(bad)}<hr>
  <div class="lgrows">${row(ui.ic("gear"), TEXT.settings, "lgsettings")}${row(OUT, TEXT.out, "lgout")}</div>`;
const apartHtml = ({ bad }) => `${loggedIn("")}<p class="lgwhy">${TEXT.apart}</p>${badHtml(bad)}
  ${main(TEXT.connect, 'type="button" data-act="lgjoin"')}<div class="lgrows">${row(OUT, TEXT.out, "lgout")}</div>`;
const otherHtml = ({ bad, question }) => `${title(question.title)}<p class="lgwhy">${question.text}</p>${badHtml(bad)}
  ${question.buttons.map(([text, act], i) => (i ? small(text, act) : main(text, `type="button" data-act="${act}"`))).join("")}`;

const html = (view) => (view.at === "out" ? (view.sentTo ? codeHtml : emailHtml) : { in: inHtml, apart: apartHtml, other: otherHtml }[view.at])(view);

// "Just now" only for a sync that worked less than a minute ago
function syncLine() {
  const at = lastSynced(), ago = realMs() - at;
  if (ui.syncFailed()) return t("sync.unreachable");
  return at && ago >= 0 && ago < 60e3 ? TEXT.syncedNow : `${t("sync.last")} · ${at ? ui.stamp(new Date(at)) : t("sync.notYet")}`;
}
export function drawSync() {
  const line = document.getElementById("lgSync"), text = line && syncLine();
  if (line && line.textContent !== text) line.textContent = text;
}

/* ---- Open and closed ---- */
export const isOpen = () => !!box?.open;
export function drawPanel(view) {
  const hadFocus = box.contains(document.activeElement);
  box.innerHTML = html(view); if (hadFocus) box.focus({ preventScroll: true });
  aboveKeyboard();
}
// Into the field that is there; on a phone only once somebody taps it or has just typed, so that the keyboard doesn't jump up by itself
export function focusPanel(id) {
  const field = document.getElementById(id); (field?.matches("input") ? field : box).focus({ preventScroll: true }); aboveKeyboard();
}
// Over the keyboard of a phone there is room for the field and its button, whatever else there is
export function aboveKeyboard(event) {
  if (!isOpen()) return;
  keepAbove(box, event);
  const part = box.querySelector("form"); if (!part?.contains(document.activeElement)) return;
  const from = part.offsetTop - 8, to = part.offsetTop + part.offsetHeight + 8 - box.clientHeight;
  if (box.scrollTop < to || box.scrollTop > from) box.scrollTop = Math.min(from, Math.max(0, to));
}
export function openPanel(view) {
  document.querySelector("#prefs:not([open]) #login")?.remove(); // Settings are drawn anew whenever they open
  box.show(); button.setAttribute("aria-expanded", "true"); drawPanel(view);
  clearInterval(clock); clock = setInterval(drawSync, 5e3);
  focusPanel(ui.isPhone() ? "" : view.sentTo ? "lgCode" : "lgEmail");
}
// The keyboard goes back to the button, unless somebody is in another field already
export function closePanel() {
  if (!isOpen()) return;
  if (box.contains(document.activeElement) || document.activeElement === document.body) button.focus({ preventScroll: true });
  box.close(); box.innerHTML = ""; clearInterval(clock); button.setAttribute("aria-expanded", "false");
}

// app: as in main.js; leave(): somebody closed it
export function startPanel(app, leave) {
  ui = app;
  box = Object.assign(document.createElement("dialog"), { id: "account", className: "account-panel", tabIndex: -1 });
  box.setAttribute("aria-labelledby", "lgTitle"); document.body.append(box);
  document.addEventListener("keydown", (e) => {
    if (!isOpen()) return;
    if (e.key === "Escape") { e.preventDefault(); leave(); } else if (e.key === "Tab") stayInside(box, e);
  });
  // a tap outside, not a finger that scrolls the page. The button closes it by itself
  let down = null;
  document.addEventListener("pointerdown", (e) => { down = isOpen() && !box.contains(e.target) && !button.contains(e.target) ? e : null; }, true);
  document.addEventListener("pointerup", (e) => { if (down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 10) leave(); down = null; }, true);
  addEventListener("hashchange", () => { if (isOpen()) leave(); }); // another page
  for (const name of ["resize", "scroll"]) globalThis.visualViewport?.addEventListener(name, aboveKeyboard);
}
