// The login by email, made up on this device: the same answers as sync/worker.js, but no mail is sent and nothing leaves this device.
// Any code works but 000000. Kept under "test:login": { sync: the account's sync code, wrong: how many wrong codes }
import { fake, raw, appSet, appGone, appReal, now } from "./state.js";

const KEY = "test:login", KIM = "kim@example.ch";
export const ACCOUNT = "test-mode-0000", DEVICE = "test-other-0000"; // sync codes that are answered here, see network.js
const SYNC = ["syncCode", "syncedAt", "syncLog", "favsRev", "favsOps", "dishOps", "likesSeeded"], OWN = ["login", "loginAsk"];
const TOKEN = "a".repeat(64), ASK = "b".repeat(32);
const kept = () => { try { return JSON.parse(raw.get(KEY)) || {}; } catch { return {}; } };
const keep = (all) => raw.set(KEY, JSON.stringify(all));
const online = (code, favs) => raw.set(`test:sync:${code}`, typeof favs === "string" ? favs : JSON.stringify({ favs, updated: now(), likes: { d: {}, at: {} } }));

// Is it switched on? undefined: as the site has it
export const loginSwitch = () => (fake("login") ? true : undefined);
export const hasLogin = (real) => (fake("login") ? true : !!real);

/* ---- A choice in the panel: what the device knows then. app.js starts again afterwards ---- */
const connected = (code) => { appSet("syncCode", code); appSet("syncedAt", now()); appSet("favsRev", 1); appSet("likesSeeded", true); appSet("favsOps", []); appSet("dishOps", []); };
const loggedIn = () => { appSet("login", { token: TOKEN, sync: ACCOUNT, day: "" }); keep({ sync: ACCOUNT }); };
// These times are always the real ones, as in js/login/data.js
const codeSent = () => appSet("loginAsk", { email: KIM, ask: ASK, again: Date.now() + 60e3, until: Date.now() + 600e3 });
export function loginState(app, v) {
  for (const code of [ACCOUNT, DEVICE, "test-moved-0000"]) raw.del(`test:sync:${code}`);
  raw.del(KEY); appReal(...OWN, ...SYNC);
  if (!v) return "reload";
  appGone(...OWN, ...SYNC);
  if (["sent", "wrong", "tries", "expired", "down"].includes(v)) codeSent();
  if (v === "in") { loggedIn(); connected(ACCOUNT); }
  if (v === "other") { const places = app.data().spaces.map((s) => s.key); loggedIn(); connected(DEVICE); online(ACCOUNT, places.slice(0, 2)); online(DEVICE, places.slice(2, 3)); }
  if (v === "ended") { loggedIn(); connected(ACCOUNT); raw.del(KEY); }
  return "reload";
}

/* ---- What the service would answer: [status, answer] ---- */
const no = (status, why, more) => [status, { error: `test mode: ${why}`, why, ...more }];
function check(how, { code, sync }) {
  const all = kept(), wrong = (all.wrong || 0) + 1;
  if (how === "expired") return no(410, "expired");
  if (how === "tries" || wrong > 5) return no(429, "tries");
  if (how === "wrong" || code === "000000") { keep({ ...all, wrong }); return wrong < 5 ? no(401, "wrong", { left: 5 - wrong }) : no(429, "tries"); }
  const account = all.sync || sync || ACCOUNT; keep({ sync: account });
  return [200, { token: TOKEN, sync: account, isNew: !all.sync }];
}
function start(how) {
  if (how === "limit") return no(429, "today");
  keep({ ...kept(), wrong: 0 });
  return [200, { sent: true, ask: ASK, again: 60, works: 600 }];
}
export function loginAnswer(path, text) {
  const how = fake("login"), body = text ? JSON.parse(text) : {}, { sync } = kept();
  if (how === "down") throw new TypeError("Failed to fetch (test mode)");
  if (path === "/login/start") return start(how);
  if (path === "/login/check") return check(how, body);
  if (path === "/login/out" && !body.everywhere) return [200, { out: true }];
  if (!sync) return no(401, "session");
  if (path === "/login/me") return [200, { sync }];
  if (path === "/login/out") { const old = raw.get(`test:sync:${sync}`); if (old) online("test-moved-0000", old); online(sync, "gone"); keep({ sync: "test-moved-0000" }); return [200, { out: true }]; }
  if (body.synced) online(sync, "gone");
  keep({}); return [200, { deleted: true }];
}
