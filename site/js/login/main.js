// "Log in with your email" in Settings, Sync, next to the sync code. app.js loads this only while LOGIN in js/service.js is on and the
// service has it too. It shows one of these: the field for the address, the field for the code, logged in, or a question.
import { t, texts } from "../i18n.js";
import { askCode, asked, deleteAccount, digitsOf, dropAsked, isOld, join, logout, logoutEverywhere, look, looksLikeEmail, session, typeCode, where } from "./data.js";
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

let ui = null, busy = false, bad = "", question = ""; // bad: what is said to be wrong, question: "everywhere", "remove"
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
  tick();
  const box = document.activeElement, text = box?.value;
  if (!["lgEmail", "lgCode"].includes(box?.id) || !text) return;
  box.value = ""; box.value = text;
}
const html = () => { queueMicrotask(drawn); return `<small class="cap">${TEXT.cap}</small><div id="login">${partHtml()}</div>`; };

/* ---- What changes without drawing it again: a mistake, waiting, the time until the next code ---- */
function say(why, left) {
  bad = why ? (why === "wrong" && left === 1 ? WRONG.wrongLast : (WRONG[why] ?? WRONG.failed).replace("{n}", left)) : "";
  if ($("lgBad")) $("lgBad").textContent = bad;
  const box = $("lgEmail") ?? $("lgCode"); if (!box) return;
  if (["email", "code", "wrong", "tries", "expired"].includes(why)) box.setAttribute("aria-invalid", "true"); else box.removeAttribute("aria-invalid");
}
function wait(on, b = $("lgSend"), text = TEXT.working) {
  busy = on;
  const box = $("lgEmail") ?? $("lgCode"); if (box) box.readOnly = on;
  if (!b?.isConnected) return;
  if (on) { b.dataset.was = b.textContent; b.textContent = text; } else b.textContent = b.dataset.was ?? b.textContent;
  b.setAttribute("aria-disabled", on);
}
let ticking = 0, nextAt = 0; // nextAt: when the next code can be sent, in ms
const againIn = () => Math.ceil((nextAt - realMs()) / 1000); // seconds
function tick() {
  clearTimeout(ticking);
  const b = document.querySelector("#login [data-act=lgagain]"); if (!b || busy) return;
  const s = againIn(), text = s > 0 ? fill(TEXT.againIn, { time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` }) : TEXT.again;
  if (b.textContent !== text) b.textContent = text;
  b.setAttribute("aria-disabled", s > 0);
  if (s > 0) ticking = setTimeout(tick, 1000);
}
// Draws Settings again and puts the keyboard where it goes on
function show(focus) {
  ui.changed();
  const el = $(focus); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "nearest" });
}
const showWhere = () => show({ in: "lgIn", other: "lgAsk", apart: "lgBad", out: sentTo ? "lgCode" : "lgEmail" }[where()]);

/* ---- What the forms and buttons do ---- */
async function sendCode(email, b, text) {
  if (busy) return;
  if (!looksLikeEmail(email)) { say("email"); $("lgEmail")?.focus(); return; }
  say(""); wait(true, b, text);
  const how = await askCode(email);
  nextAt = asked()?.again ?? nextAt; wait(false, b); tick();
  if (how !== "ok") { say(how); $("lgEmail")?.focus(); return; }
  digits = "";
  if (sentTo) { $("lgCode").value = ""; $("lgCode").focus(); return ui.toast(TEXT.codeSent); }
  sentTo = email.trim(); show("lgCode");
}
async function sendDigits() {
  if (busy) return;
  const box = $("lgCode"), code = digitsOf(box.value);
  if (code.length < 6) { say("code"); box.focus(); return; }
  say(""); wait(true, $("lgSend"), TEXT.checking);
  const { how, left } = await typeCode(code);
  if (how === "ok") await joined();
  wait(false); tick();
  if (how === "ok") return;
  say(how, left); $("lgCode")?.focus(); $("lgCode")?.select();
}
// Logged in. A device without a sync code gets the account's at once, one with another code is asked first
async function joined() {
  sentTo = typed = digits = "";
  if (where() === "apart") await join();
  ui.synced(); showWhere();
  if (where() === "in") ui.toast(TEXT.loggedIn);
}
// run: what the button does, → "ok" or why not. then: what is said afterwards
async function doIt(b, run, then) {
  if (busy) return;
  say(""); wait(true, b);
  const how = await run(); wait(false, b);
  if (how === "ok") { question = ""; ui.synced(); showWhere(); if (then) ui.toast(then); return; }
  if (how === "session" && await look() === "ended") { question = ""; bad = TEXT.ended; return showWhere(); }
  say(how);
}
const askFirst = (name) => { question = name; bad = ""; show("lgAsk"); };

const actions = {
  lgagain: (b) => { if (b.getAttribute("aria-disabled") !== "true") sendCode(sentTo, b, TEXT.sending); },
  lgchange() { if (busy) return; typed = sentTo; sentTo = digits = bad = ""; dropAsked(); show("lgEmail"); },
  lgjoin: (b) => doIt(b, join, TEXT.loggedIn),
  lgout() { if (busy) return; logout(); question = ""; bad = ""; ui.synced(); showWhere(); ui.toast(TEXT.loggedOut); },
  lgall: () => askFirst("everywhere"),
  lgremove: () => askFirst("remove"),
  lgcancel() { if (busy) return; const back = question === "remove" ? "lgremove" : "lgall"; question = ""; bad = ""; ui.changed(); document.querySelector(`#login [data-act=${back}]`)?.focus(); },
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

/* ---- Settings were opened, or a new day: does the login still count? ---- */
async function check() {
  if (where() === "out" || busy) return;
  const was = where(), how = await look(); if (busy) return;
  if (how === "ended") { bad = TEXT.ended; question = ""; } else if (how === "ok" && where() === "apart") await join();
  if (where() === was) return;
  ui.synced(false); if (!ui.typing()) ui.changed();
}

// Its look, with the same ?v= as this file (the deploy step stamps it)
const css = () => new Promise((ok, no) => {
  const href = new URL(`../../login.css${new URL(import.meta.url).search}`, import.meta.url).href;
  document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: ok, onerror: () => no(new Error("login.css")) }));
});
// app: esc, ic, toast(text), typing(), changed(): draw Settings again, synced(done): the favorites on this device may be
// others now; done: because somebody did something here, not by itself, so what was said about the sync before is over
export async function start(app) {
  ui = app; await css();
  sentTo = asked()?.email ?? ""; nextAt = asked()?.again ?? 0;
  document.addEventListener("submit", (e) => {
    const form = e.target.dataset?.login; if (!form) return;
    e.preventDefault(); if (form === "lgEmail") sendCode($("lgEmail").value, $("lgSend"), TEXT.sending); else sendDigits();
  });
  document.addEventListener("input", typing);
  $("prefs").addEventListener("close", () => { if (busy) return; question = ""; if (bad !== TEXT.ended) bad = ""; });
  if (isOld()) check();
  return { html, actions, opened: check, isIn: () => where() === "in" };
}
