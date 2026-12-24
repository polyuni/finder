// The login by email without a page: what this device keeps of it, and what the service is asked (sync/worker.js, "Login by email").
//   login     {token, sync, day}          logged in: the secret of this login, the account's sync code, and the day it was last checked
//   loginAsk  {email, ask, again, until}  only while a code is on its way, 10 minutes at most. ask: only with it the code can be used;
//                                         again: when the next one can be sent; both times in ms
// The email address isn't kept anywhere after that. The favourites stay with sync.js: an account only knows which sync code is its own.
import { realMs } from "../../clock.js";
import { connect, create, disconnect, KEYS, syncCode, validCode, write } from "../../sync.js";
import { askService } from "../service.js";

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) ?? null; } catch { return null; } };
const today = () => new Date(realMs()).toISOString().slice(0, 10);

/* ---- What this device knows ---- */
export function session() {
  const kept = read("login");
  return /^[0-9a-f]{64}$/.test(kept?.token) && validCode(kept.sync) ? kept : null;
}
const forget = () => { localStorage.removeItem("login"); };
// The code that is on its way, null if there is none or it is too old
export function asked() {
  const kept = read("loginAsk"); if (!kept) return null;
  if (typeof kept.email === "string" && /^[0-9a-f]{32}$/.test(kept.ask) && kept.until > realMs() && kept.until < realMs() + 3600e3) return kept;
  dropAsked(); return null;
}
export const dropAsked = () => { localStorage.removeItem("loginAsk"); };
// Is this device where its account is? "in"; "other": it has another sync code; "apart": it has none; "out": not logged in
export function where() {
  const mine = session(), code = syncCode(); if (!mine) return "out";
  return code === mine.sync ? "in" : code ? "other" : "apart";
}

/* ---- Logging in. These say "ok" or why not, as the service does: see WRONG in main.js ---- */
const why = ({ status, answer }) => (status && typeof answer?.why === "string" ? answer.why : "failed");
export const looksLikeEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email.trim());

export async function askCode(email) {
  const r = await askService("/login/start", { email: email.trim() }), { ask, again, works } = r.answer ?? {};
  if (r.status !== 200) return why(r);
  write("loginAsk", { email: email.trim(), ask, again: realMs() + again * 1000, until: realMs() + works * 1000 });
  return "ok";
}
// The six digits in whatever was typed or pasted: "123 456", or a whole sentence of the mail
export function digitsOf(text) {
  const six = text.match(/(?:^|\D)(\d{3})[\s-]?(\d{3})(?!\d)/);
  return six ? six[1] + six[2] : text.replace(/\D/g, "").slice(0, 6);
}
// → { how, left }: left, how many tries there still are after a wrong code
export async function typeCode(code) {
  const now = asked(); if (!now) return { how: "expired" };
  const r = await askService("/login/check", { email: now.email, code, ask: now.ask, ...(syncCode() && { sync: syncCode() }) });
  if (r.status !== 200) {
    const how = why(r); if (how === "expired" || how === "tries") dropAsked();
    return { how, left: r.answer?.left };
  }
  dropAsked(); write("login", { token: r.answer.token, sync: r.answer.sync, day: today() });
  return { how: "ok" };
}

/* ---- Logged in ---- */
// Connects this device to the account's sync code: the favourites of both are kept (sync.js). If it fails the device stays as it was
export async function join() {
  const { sync } = session(), before = KEYS.map((key) => [key, localStorage.getItem(key)]);
  try {
    await connect(sync).catch((e) => { if (e.code !== "unknown") throw e; return create(sync); }); // unknown: nothing is saved under it yet
    return "ok";
  } catch {
    for (const [key, value] of before) if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    return "failed";
  }
}
// Does the login still count, and which sync code is the account's? "ended": logged out on another device, or after 12 months
export async function look() {
  const mine = session(); if (!mine) return "out";
  const r = await askService("/login/me", null, { token: mine.token });
  if (session()?.token !== mine.token) return "out"; // logged out meanwhile
  if (r.status === 401) { forget(); return "ended"; }
  if (r.status !== 200 || !validCode(r.answer?.sync)) return "failed";
  write("login", { ...mine, sync: r.answer.sync, day: today() });
  return "ok";
}
// Once a day is enough: the service forgets an account that nobody has used for 13 months
export const isOld = () => session()?.day !== today();

// This device forgets the login and the account's sync code (a code of its own it keeps); the favourites stay
function leave({ sync }, forgetCode = true) {
  forget(); if (forgetCode && syncCode() === sync) disconnect();
}
// Without a connection too: the token is gone then, and nobody else has it
export function logout() {
  const mine = session(); leave(mine);
  return askService("/login/out", {}, { token: mine.token });
}
// Every device, this one too, and the account gets a new sync code
export async function logoutEverywhere() {
  const mine = session(), r = await askService("/login/out", { everywhere: true }, { token: mine.token });
  if (r.status !== 200) return why(r);
  leave(mine); return "ok";
}
// synced: also what is saved under the sync code. Else this device goes on with it, without an account
export async function deleteAccount(synced) {
  const mine = session(), r = await askService("/login/account", { synced }, { method: "DELETE", token: mine.token });
  if (r.status !== 200) return why(r);
  leave(mine, synced); return "ok";
}
