// "Log in with your email" in Settings, Sync, next to the sync code. app.js loads this only while LOGIN in js/service.js is on and the
// service has it too. It shows one of these: the field for the address, the field for the code, logged in, or a question.
import { askCode, asked, deleteAccount, digitsOf, dropAsked, isOld, join, logout, logoutEverywhere, look, looksLikeEmail, session, typeCode, where } from "./data.js";
import { realMs } from "../../clock.js";
import { syncCode } from "../../sync.js";

/* ---- Every text. {email}: the address somebody typed, {time}: 0:45, {n}: a number, {mine} and {code}: sync codes ---- */
const TEXT = {
  cap: "EMAIL LOGIN",
  intro: "The same without remembering a code: log in with your email on each device. You get a code by email, no password.",
  email: "Your email",
  send: "Send me a code",
  sending: "Sending…",
  kept: "Your address is only used to send the code. It isn’t kept.",
  privacy: "Privacy",
  sent: "We sent a code to {email}. It works for 10 minutes. If you don’t see it, look in the spam folder.",
  code: "Code from the email, 6 digits",
  login: "Log in",
  checking: "Checking…",
  again: "Send a new code",
  againIn: "New code in {time}",
  change: "Use another email",
  codeSent: "A new code is on its way",
  in: "Logged in with your email",
  inHint: "On another device, log in with the same email",
  out: "Log out",
  everywhere: "Log out everywhere",
  remove: "Delete my account",
  cancel: "Cancel",
  loggedIn: "Logged in",
  loggedOut: "Logged out. Your favorites are still on this device",
  removed: "Your account is deleted",
  ended: "You were logged out. Your favorites are still on this device.",
  apart: "This device isn’t connected to your account yet. The sync service didn’t answer.",
  connect: "Connect",
  connecting: "Connecting…",
  working: "One moment…",
};
// The questions: a title, what happens, and the buttons (text and action). The last one changes nothing
const ASK = {
  other: {
    title: "Switch to your account’s sync code?",
    text: "Your account uses the code {code}, this device uses {mine}. If you switch, the favorites of both are kept. Other devices with {mine} go on as before, without this one.",
    buttons: [["Switch, keep all favorites", "lgjoin", "main"], ["Not now, log out", "lgout", "blt"]],
  },
  everywhere: {
    title: "Log out everywhere?",
    text: "For example when you lost a device. All your devices are logged out, this one too, and your sync code changes: whoever has the old one can’t see or change your favorites any more. What is on a device stays there. Then log in again where you need it.",
    buttons: [["Log out everywhere", "lgalldo", "ort"], [TEXT.cancel, "lgcancel", "blt"]],
  },
  remove: {
    title: "Delete your account?",
    text: "You can keep syncing with the sync code, without an account. Or also delete what is saved online under this code: then every device with the code stops syncing, also those of other people you gave it to. In both cases your favorites stay on your devices.",
    buttons: [["Delete the account, keep syncing", "lgremovekeep", "ort"], ["Delete the account and the online copy", "lgremoveall", "ort"], [TEXT.cancel, "lgcancel", "blt"]],
  },
};
// What went wrong, in the words of the service (sync/worker.js) or of data.js
const WRONG = {
  email: "This doesn’t look like an email address. Please check it.",
  code: "The code has 6 digits.",
  wrong: "This code is wrong. You can try {n} more times.",
  wrongLast: "This code is wrong. You can try once more.",
  tries: "Too many wrong codes. Send a new one.",
  expired: "This code doesn’t work any more. Send a new one.",
  wait: "A code was sent less than a minute ago. Look in your inbox, or try again in a minute.",
  mailbox: "This email already got 5 codes today. Please try again tomorrow, or use a sync code.",
  often: "There were too many tries just now. Please try again in 10 minutes.",
  today: "No more codes can be sent today. Please try again tomorrow, or use a sync code.",
  send: "The email couldn’t be sent. Check the address and try again in a minute.",
  failed: "The service doesn’t answer. Check your connection and try again.",
};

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
