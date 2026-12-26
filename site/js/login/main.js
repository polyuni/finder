// "Log in with your email" in Settings, Sync, next to the sync code. app.js loads this only while LOGIN in js/service.js is on and the
// service has it too. It shows one of these: the field for the address, the field for the code, logged in, or a question.
// The panel under the account button in the top bar (button.js, panel.js) is the same login: what is typed, sent and wrong is kept here for both.
import { t, texts } from "../i18n.js";
import { askCode, asked, deleteAccount, digitsOf, dropAsked, isOld, join, logout, logoutEverywhere, look, looksLikeEmail, session, typeCode, where } from "./data.js";
import { drawButton, isHere, startButton } from "./button.js";
import { aboveKeyboard, closePanel, drawPanel, drawSync, focusPanel, isOpen, openPanel, startPanel } from "./panel.js";
import { realMs } from "../../clock.js";
import { syncCode } from "../../sync.js";

/* ---- Every text is in site/i18n/, section "login". {email}: the address somebody typed, {time}: 0:45, {n}: a number, {mine} and {code}: sync codes ---- */
const TEXT = texts("login");
// The questions: a title, what happens, and the buttons (text and action). The last one changes nothing
const ASK = {
  other: { ...texts("login.ask.other"), buttons: [[t("login.ask.other.join"), "lgjoin", "main"], [t("login.ask.other.notNow"), "lgout", "blt"]] },
  everywhere: { ...texts("login.ask.everywhere"), buttons: [[t("login.ask.everywhere.all"), "lgalldo", "ort"], [TEXT.cancel, "lgcancel", "blt"]] },
  remove: { ...texts("login.ask.remove"), buttons: [[t("login.ask.remove.keep"), "lgremovekeep", "ort"], [t("login.ask.remove.both"), "lgremoveall", "ort"], [TEXT.cancel, "lgcancel", "blt"]] },
};
// What went wrong, in the words of the service (sync/worker.js) or of data.js
const WRONG = texts("login.wrong");

let ui = null, busy = null, bad = "", badField = false, question = ""; // bad: what is said to be wrong, badField: with what is typed, question: "everywhere", "remove"
let typed = "", digits = "", sentTo = ""; // what is in the fields, and the address a code was sent to: then the field for the code is there
const $ = (id) => document.getElementById(id);
const codes = (text, values) => text.replace(/\{(mine|code)\}/g, (_, name) => `<span class="lgsync">${ui.esc(values[name])}</span>`);
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => ui.esc(String(values[name])));

/* ---- What it looks like ---- */
const button = (text, act, tone) => `<button class="btn ${tone}" type="button" data-act="${act}">${text}</button>`;
const badHtml = () => `<p class="err lgbad" id="lgBad" role="alert">${ui.esc(bad)}</p>`;
// A field with its name above it. It never moves while somebody types: later only its texts change
const field = (id, name, more, value, send) => `<form class="join lgform" data-login="${id}" novalidate>
  <div class="lgfield"><label for="${id}">${name}</label><span class="pks"><input id="${id}" ${more} value="${ui.esc(value)}" aria-describedby="lgBad"></span></div>
  <button class="btn main" type="submit" id="lgSend">${send}</button></form>`;

const emailHtml = () => `<p class="fnote">${TEXT.intro}</p>
  ${field("lgEmail", TEXT.email, 'type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" placeholder="kim@example.ch"', typed, TEXT.send)}
  ${badHtml()}<p class="fnote lgsmall">${TEXT.kept} <a href="privacy.html">${TEXT.privacy}</a></p>`;
const codeHtml = () => `<p class="fnote" id="lgSent">${fill(TEXT.sent, { email: sentTo })}</p>
  ${field("lgCode", TEXT.code, 'inputmode="numeric" autocomplete="one-time-code" autocapitalize="none" spellcheck="false" placeholder="123456"', digits, TEXT.login)}
  ${badHtml()}<div class="pbtns">${button(TEXT.again, "lgagain", "blt")}${button(TEXT.change, "lgchange", "blt")}</div>`;
function askHtml(name) {
  const { title, text, buttons } = ASK[name], values = { mine: syncCode(), code: session()?.sync };
  return `<div class="lgask" id="lgAsk" role="group" tabindex="-1" aria-labelledby="lgAskTitle" aria-describedby="lgAskText"><b id="lgAskTitle">${title}</b><p id="lgAskText">${codes(text, values)}</p></div>
    ${badHtml()}<div class="pbtns">${buttons.map((b) => button(...b)).join("")}</div>`;
}
const inHtml = () => `<div class="scard"><div class="srow" id="lgIn" role="group" tabindex="-1" aria-label="${TEXT.in}"><span class="sic gr">${ui.ic("check")}</span><span class="st"><b>${TEXT.in}</b><small>${TEXT.inHint}</small></span></div></div>
  ${badHtml()}<div class="pbtns">${button(TEXT.out, "lgout", "blt")}${button(TEXT.everywhere, "lgall", "blt")}${button(TEXT.remove, "lgremove", "ort")}</div>`;
const apartHtml = () => `<p class="fnote">${TEXT.apart}</p>${badHtml()}<div class="pbtns">${button(TEXT.connect, "lgjoin", "main")}${button(TEXT.out, "lgout", "blt")}</div>`;

function partHtml() {
  const at = where();
  if (at === "out") return sentTo ? codeHtml() : emailHtml();
  if (at === "other") return askHtml("other");
  if (at === "apart") return apartHtml();
  return question ? askHtml(question) : inHtml();
}
// Settings can be drawn again while somebody types: the keyboard goes on at the end of the field, not at its start
function drawn() {
  tick(); showBusy(); markField();
  const box = document.activeElement, text = box?.value;
  if (!["lgEmail", "lgCode"].includes(box?.id) || !text) return;
  box.value = ""; box.value = text;
}
// What the panel shows. There are no questions about the account in it, they are in Settings
function view() {
  const { title, text, buttons } = ASK.other, at = where();
  return { at, sentTo, typed, digits, bad, ended: bad === TEXT.ended, question: at === "other" && { title, text: codes(text, { mine: syncCode(), code: session().sync }), buttons } };
}
const html = () => { queueMicrotask(drawn); return `<small class="cap">${TEXT.cap}</small><div id="login">${partHtml()}</div>`; };

/* ---- What changes without drawing it again: a mistake, waiting, the time until the next code ---- */
function say(why, left) {
  bad = why ? (why === "wrong" && left === 1 ? WRONG.wrongLast : (WRONG[why] ?? WRONG.failed).replace("{n}", left)) : "";
  badField = ["email", "code", "wrong", "tries", "expired"].includes(why);
  $("lgEnded")?.remove(); if ($("lgBad")) $("lgBad").textContent = bad;
  markField(); aboveKeyboard();
}
const theField = () => $("lgEmail") ?? $("lgCode");
function markField() {
  if (badField) theField()?.setAttribute("aria-invalid", "true"); else theField()?.removeAttribute("aria-invalid");
}
// While the service is asked: the button says so, also when it is drawn again or the login goes on in the panel or in Settings
function wait(b = $("lgSend"), text = TEXT.working) { busy = { button: b.id ? `#${b.id}` : `[data-act=${b.dataset.act}]`, text }; showBusy(); }
function showBusy() {
  const b = busy && document.querySelector(busy.button); if (!b) return;
  if (theField()) theField().readOnly = true;
  b.dataset.was ??= b.textContent; b.textContent = busy.text; b.setAttribute("aria-disabled", "true");
}
function waited() {
  const b = busy && document.querySelector(busy.button); busy = null;
  if (theField()) theField().readOnly = false;
  if (!b) return;
  b.textContent = b.dataset.was ?? b.textContent; delete b.dataset.was; b.setAttribute("aria-disabled", "false");
}
let ticking = 0, nextAt = 0; // nextAt: when the next code can be sent, in ms
const againIn = () => Math.ceil((nextAt - realMs()) / 1000); // seconds
function tick() {
  clearTimeout(ticking);
  const b = document.querySelector("[data-act=lgagain]"); if (!b || busy) return;
  const s = againIn(), text = s > 0 ? fill(TEXT.againIn, { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` }) : TEXT.again;
  if (b.textContent !== text) b.textContent = text;
  b.setAttribute("aria-disabled", s > 0);
  if (s > 0) ticking = setTimeout(tick, 1000);
}
// Draws the panel or Settings again, whichever is open
function redraw() {
  drawButton();
  if (isOpen() && !isHere()) closePanel(); // nobody can log in now, see button.js
  if (isOpen()) { drawPanel(view()); drawn(); } else ui.changed();
}
// The same, and puts the keyboard where it goes on
function show(focus) {
  redraw(); if (isOpen()) return focusPanel(focus);
  const el = $(focus); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "nearest" });
}
const showWhere = () => show({ in: "lgIn", other: "lgAsk", apart: "lgBad", out: sentTo ? "lgCode" : "lgEmail" }[where()]);

/* ---- What the forms and buttons do ---- */
async function sendCode(email, b, text) {
  if (busy) return;
  if (!looksLikeEmail(email)) { say("email"); $("lgEmail")?.focus(); return; }
  say(""); wait(b, text);
  const how = await askCode(email);
  nextAt = asked()?.again ?? nextAt; waited(); tick();
  if (how !== "ok") { say(how); $("lgEmail")?.focus(); return; }
  digits = "";
  if (sentTo) { if ($("lgCode")) { $("lgCode").value = ""; $("lgCode").focus(); } return ui.toast(TEXT.codeSent); }
  sentTo = email.trim(); show("lgCode");
}
async function sendDigits() {
  if (busy) return;
  const box = $("lgCode"), code = digitsOf(box.value);
  if (code.length < 6) { say("code"); box.focus(); return; }
  say(""); wait($("lgSend"), TEXT.checking);
  const { how, left } = await typeCode(code);
  if (how === "ok") await joined();
  waited(); tick();
  if (how === "ok") return;
  say(how, left); $("lgCode")?.focus(); $("lgCode")?.select();
}
// Logged in. A device without a sync code gets the account's at once, one with another code is asked first
async function joined() {
  sentTo = typed = digits = ""; drawButton();
  if (where() === "apart") await join();
  ui.synced(); showWhere();
  if (where() === "in") ui.toast(TEXT.loggedIn);
}
// run: what the button does, → "ok" or why not. then: what is said afterwards
async function doIt(b, run, then) {
  if (busy) return;
  say(""); wait(b);
  const how = await run(); waited();
  if (how === "ok") { question = ""; ui.synced(); showWhere(); if (then) ui.toast(then); return; }
  if (how === "session" && await look() === "ended") { question = ""; bad = TEXT.ended; return showWhere(); }
  say(how);
}
const askFirst = (name) => { question = name; bad = ""; show("lgAsk"); };

const actions = {
  lgagain: (b) => { if (b.getAttribute("aria-disabled") !== "true") sendCode(sentTo, b, TEXT.sending); },
  lgchange() { if (busy) return; typed = sentTo; sentTo = digits = ""; say(""); dropAsked(); show("lgEmail"); },
  lgjoin: (b) => doIt(b, join, TEXT.loggedIn),
  lgout() { if (busy) return; logout(); question = ""; bad = ""; ui.synced(); if (isOpen()) show(); else showWhere(); ui.toast(TEXT.loggedOut); },
  account() { if (isOpen()) return leave(); if (!isHere()) return; openPanel(view()); drawn(); check(); },
  lgclose: () => leave(),
  lgsettings() { closePanel(); ui.settings(); },
  lgall: () => askFirst("everywhere"),
  lgremove: () => askFirst("remove"),
  lgcancel() { if (busy) return; const back = question === "remove" ? "lgremove" : "lgall"; question = ""; bad = ""; ui.changed(); document.querySelector(`[data-act=${back}]`)?.focus(); },
  lgalldo: (b) => doIt(b, logoutEverywhere, TEXT.loggedOut),
  lgremovekeep: (b) => doIt(b, () => deleteAccount(false), TEXT.removed),
  lgremoveall: (b) => doIt(b, () => deleteAccount(true), TEXT.removed),
};
function typing({ target: box }) {
  if (box.id === "lgEmail") { typed = box.value; if (bad && looksLikeEmail(typed)) say(""); }
  if (box.id !== "lgCode" || busy) return;
  digits = digitsOf(box.value); if (box.value !== digits) box.value = digits;
  if (digits.length === 6) sendDigits(); // it goes on by itself
}

// Settings or the panel were closed: the address and the code stay for the next time, what was wrong doesn't
function forgive() { if (busy) return; question = ""; if (bad !== TEXT.ended) { bad = ""; badField = false; } }
function leave() { closePanel(); forgive(); }

/* ---- Settings or the panel were opened, or a new day: does the login still count? ---- */
async function check() {
  if (where() === "out" || busy) return;
  const was = where(), how = await look(); if (busy) return;
  if (how === "ended") { bad = TEXT.ended; question = ""; } else if (how === "ok" && where() === "apart") await join();
  if (where() === was) return;
  ui.synced(false); if (ui.typing()) drawButton(); else redraw();
}

// Its look, with the same ?v= as this file (the deploy step stamps it)
const css = () => new Promise((ok, no) => {
  const href = new URL(`../../login.css${new URL(import.meta.url).search}`, import.meta.url).href;
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: ok, onerror: () => no(new Error("login.css")) }));
});
// app: esc, ic, stamp(date), toast(text), typing(), isPhone(), changed(): draw Settings again, settings(): open them at Sync, syncFailed(): the
// sync service couldn't be reached last time, synced(done): the favorites on this device may be others now; done: because somebody did
// something here, not by itself, so what was said about the sync before is over
export async function start(app) {
  ui = app; await css();
  sentTo = asked()?.email ?? ""; nextAt = asked()?.again ?? 0;
  document.addEventListener("submit", (e) => {
    const form = e.target.dataset?.login; if (!form) return;
    e.preventDefault(); if (form === "lgEmail") sendCode($("lgEmail").value, $("lgSend"), TEXT.sending); else sendDigits();
  });
  document.addEventListener("input", typing);
  $("prefs").addEventListener("close", forgive);
  startButton(); startPanel(app, leave);
  if (isOld() || where() === "apart") check(); // apart: the sync code is gone, or it couldn't connect last time
  return { html, actions, opened: check, drawButton, drawSync, closePanel, isIn: () => where() === "in" };
}
