// Signing in on the owner's page (dashboard.html), in two steps: the admin key, then the code that the sync service sends to the owner's
// mailbox. The key is only in the memory of this module, and only until the code was right or somebody goes back. What is kept is the token
// that the service gives for the code (dashboard-service.js).
import { canBeKey, keepToken, problemOf, sendCode, typeCode } from "./dashboard-service.js";

const $ = (id) => document.getElementById(id);
const DIGITS = 6;
let ui = null; // { problem(text), say(text), done(token) }
let key = "", ask = "", busy = false; // ask: what belongs to the code that is on its way, only with it the code counts

/* ---- Which of the two steps is seen ---- */
function step(name) {
  $("signin").hidden = name !== "key"; $("codein").hidden = name !== "code";
  $({ key: "key", code: "code" }[name])?.focus();
}
function forget() { key = ask = ""; $("key").value = $("code").value = ""; }
export function hideSignIn() { forget(); step(""); }
export function showSignIn(text = "") { forget(); ui.problem(text); step("key"); }

// While the service is asked nothing else can be started
async function wait(run) {
  busy = true; ui.problem("");
  for (const id of ["enter", "open", "resend", "back"]) $(id).disabled = true;
  $("key").readOnly = $("code").readOnly = true;
  try { return await run(); } finally {
    busy = false;
    for (const id of ["enter", "open", "resend", "back"]) $(id).disabled = false;
    $("key").readOnly = $("code").readOnly = false;
  }
}
// The key isn't right any more, or the Worker has none: back to the first step
const isKeyLost = ({ status, answer }) => status === 404 || answer?.why === "key" || answer?.why === "short";

/* ---- Step 1: the key ---- */
async function enterKey(e) {
  e.preventDefault(); if (busy) return;
  const typed = $("key").value.trim();
  if (!canBeKey(typed)) { ui.problem(typed ? "This can’t be the key: it has at least 20 characters, and only plain letters, digits and signs." : "Type the admin key first."); $("key").focus(); return; }
  const got = await wait(() => sendCode(typed));
  if (!got.answer?.ask) { ui.problem(await problemOf(got)); $("key").focus(); return; }
  forget(); key = typed; ask = got.answer.ask; step("code");
}

/* ---- Step 2: the code ---- */
async function enterCode(e) {
  e?.preventDefault(); if (busy) return;
  const code = $("code").value;
  if (code.length < DIGITS) { ui.problem("Type the 6 digits from the email."); $("code").focus(); return; }
  const got = await wait(() => typeCode(key, code, ask)), token = got.status === 200 && got.answer?.token;
  if (token) { keepToken(token, $("stay").checked); hideSignIn(); ui.done(token); return; }
  const text = await problemOf(got);
  if (isKeyLost(got)) { showSignIn(text); return; }
  ui.problem(text); $("code").focus(); $("code").select();
}
// Only digits, also from "123 456" or a whole line of the email. With the sixth it goes on by itself
function digitsOnly() {
  const box = $("code"), digits = box.value.replace(/\D/g, "").slice(0, DIGITS);
  if (box.value !== digits) box.value = digits;
  if (digits.length === DIGITS) enterCode();
}
async function sendAgain() {
  if (busy) return;
  const got = await wait(() => sendCode(key));
  if (got.answer?.ask) { ask = got.answer.ask; $("code").value = ""; ui.say("A new code is on its way. The old one doesn’t work any more."); $("code").focus(); return; }
  const text = await problemOf(got);
  if (isKeyLost(got)) showSignIn(text); else { ui.problem(text); $("code").focus(); }
}

export function startSignIn(app) {
  ui = app;
  $("signin").addEventListener("submit", enterKey);
  $("codein").addEventListener("submit", enterCode);
  $("code").addEventListener("input", digitsOnly);
  $("resend").addEventListener("click", sendAgain);
  $("back").addEventListener("click", () => { if (!busy) showSignIn(); });
}
