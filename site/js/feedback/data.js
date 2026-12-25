// What the form knows without a page: what a message may be, the one that isn't sent yet, and sending it.
//   feedback  {kind, text, email}   on this device until the message has arrived, so that it can't get lost
import { askService } from "../service.js";

export const KINDS = ["feedback", "request", "problem"];
export const LEAST = 10, MOST = 2000; // characters
const EMAIL_MOST = 254, LINKS_MOST = 3;
const OPEN_LEAST = 3000; // ms from opening the form to sending it: faster than that is a program

/* ---- The same rules as in sync/worker.js ("Feedback"), so that most mistakes are said before anything is sent ---- */
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;
const LINK = /https?:\/\/(?:www\.)?|www\./gi;
// Without control and invisible characters. Line breaks stay, but at most one empty line in a row
export const cleanText = (text) => text.replace(/\r\n?|[\v\f\u2028\u2029]/g, "\n").replace(/[^\S\n]/g, " ").replace(/(?!\n)[\p{C}\p{DI}]/gu, "")
  .replace(/\n(?: *\n){2,}/g, "\n\n").trim();
export const lengthOf = (text) => [...cleanText(text)].length;

// What is wrong with it, by the field: { text: "empty" | "short" | "long" | "links", email: "email" }
export function mistakes({ text, email }) {
  const n = lengthOf(text), mail = cleanText(email), wrong = {};
  if (n < LEAST) wrong.text = n ? "short" : "empty";
  else if (n > MOST) wrong.text = "long";
  else if ((text.match(LINK) || []).length > LINKS_MOST) wrong.text = "links";
  if (mail && (mail.length > EMAIL_MOST || !EMAIL.test(mail))) wrong.email = "email";
  return wrong;
}

/* ---- The message that isn't sent yet ---- */
const NONE = { kind: KINDS[0], text: "", email: "" };
export function draft() {
  let kept = null; try { kept = JSON.parse(localStorage.getItem("feedback")); } catch { /* nothing that can be read */ }
  const text = (x) => (typeof x === "string" ? x : "");
  return { kind: KINDS.includes(kept?.kind) ? kept.kind : NONE.kind, text: text(kept?.text), email: text(kept?.email) };
}
export function keepDraft({ kind, text, email }) {
  try {
    if (text.trim() || email.trim()) localStorage.setItem("feedback", JSON.stringify({ kind, text, email })); else localStorage.removeItem("feedback");
  } catch { /* private mode: not kept */ }
}
export const dropDraft = () => keepDraft(NONE);

/* ---- Sending ---- */
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// opened: when the form was opened (performance.now()). trap: is something in the field that people don't see? Not what: a password manager
// may have put a name there. The service then marks the message as possible spam.
// "ok", "often" (too many from here for now), "today" (too many from everybody), what is wrong with it ("text", "links", "email"), or "failed"
export async function sendMessage({ kind, text, email }, { opened, trap = false }) {
  const left = opened + OPEN_LEAST + 100 - performance.now(); if (left > 0) await wait(left);
  const { status, answer } = await askService("/feedback", {
    kind, text: cleanText(text), open: Math.round(performance.now() - opened),
    ...(cleanText(email) && { email: cleanText(email) }), ...(trap && { trap: true }),
  });
  if (status === 200 && answer?.sent) return "ok";
  if (status === 429) return answer?.why === "often" ? "often" : "today";
  return status === 400 && ["text", "links", "email"].includes(answer?.why) ? answer.why : "failed";
}
