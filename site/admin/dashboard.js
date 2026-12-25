// The owner's page (dashboard.html): gets the numbers from the sync service and shows them, once the owner is signed in. With ?demo=1 it
// shows invented ones (dashboard-demo.js) and asks nobody. dashboard-signin.js: the key and the code, dashboard-service.js: the token and the
// requests, dashboard-numbers.js: the arithmetic, dashboard-tiles.js and dashboard-charts.js: what is seen, dashboard-inbox.js: the messages.
import { followLines, paint } from "./dashboard-charts.js";
import { loadInbox, showNew, startInbox } from "./dashboard-inbox.js";
import { numbersOf } from "./dashboard-numbers.js";
import { dropOldKey, endLogin, forgetToken, keptToken, problemOf, withToken } from "./dashboard-service.js";
import { hideSignIn, showSignIn, startSignIn } from "./dashboard-signin.js";
import { board } from "./dashboard-tiles.js";
import { demo } from "./dashboard-demo.js";

const $ = (id) => document.getElementById(id);
const isDemo = new URLSearchParams(location.search).get("demo") === "1";
let token = keptToken(); // of this login, "" for none
let ask = null, days = 30, loads = 0, resize = null, mail = null; // ask(path, body): the service with the token, or the demo; mail: how many messages

// Dark unless the site is set to light, like its pages (the script in index.html)
try { if (JSON.parse(localStorage.getItem("theme")) === "light") document.documentElement.dataset.mode = "light"; } catch { /* dark */ }

const show = (id, on) => { $(id).hidden = !on; };
const problem = (text) => { $("problem").textContent = text; show("problem", !!text); };
const say = (text, bad = false) => { $("said").textContent = text; problem(bad ? text : ""); };

/* ---- Signed out: only the two steps of dashboard-signin.js ---- */
function signedOut(text = "") {
  ask = null; token = ""; loads++; forgetToken();
  for (const id of ["controls", "board", "inbox", "loading"]) show(id, false);
  $("board").innerHTML = ""; $("inbox").innerHTML = ""; $("when").textContent = "For the owner of this site";
  showSignIn(text);
}
function signedIn(given) { token = given; open(withToken(token)); $("title").focus(); }
// Here it is over at once, whatever the service answers. 401: it was over there already
async function signOut() {
  const mine = token; signedOut();
  const { status } = await endLogin(mine);
  if (status === 200 || status === 401) say("Signed out"); else problem("Signed out in this browser. But the service couldn’t end the login: it ends by itself after 30 days at most, or at once with a new ADMIN_KEY.");
}

/* ---- Signed in ---- */
// The login is over, or the Worker has no key any more: back to the start. After anything else the token may still be good
const isLost = (status) => [401, 404].includes(status);
async function lost(got) { if (isLost(got.status)) signedOut(await problemOf(got)); }

function draw(summary) {
  const n = numbersOf(summary), now = Date.now();
  $("board").innerHTML = board(n, now); paint($("board")); show("board", true);
  resize = $("lines") ? followLines($("lines"), $("said"), {
    days: n.days, label: `Visitors and views per day, ${n.span} days. All numbers are in the table below.`,
    lines: [{ name: "Visitors", list: n.visitors.list, cls: "c1" }, { name: "Views", list: n.views.list, cls: "c2" }],
  }) : null;
  $("when").textContent = `${isDemo ? "Invented numbers" : "Numbers"} until ${new Date(now).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. The changes compare full days, without today.${n.isFull ? " Today’s limit is reached: visits are counted again tomorrow." : ""}`;
  mail = n.messages; showNew(mail);
}
// False if the numbers couldn't be had. What is there stays meanwhile, only paler
async function load() {
  const mine = ++loads; show("loading", $("board").hidden); $("board").setAttribute("aria-busy", "true");
  const got = await ask(`/admin/summary?days=${days}`), text = got.status === 200 && got.answer ? "" : await problemOf(got);
  if (mine !== loads) return false;
  show("loading", false); $("board").removeAttribute("aria-busy");
  if (text) { if (isLost(got.status)) signedOut(text); else problem(text); return false; }
  problem(""); draw(got.answer); if ($("inbox").hidden) openInbox();
  return true;
}
function openInbox() {
  show("inbox", true);
  startInbox({ el: $("inbox"), ask, say, lost, changed: countNew }); showNew(mail);
}
// If the numbers can't be had now, "Reload" tries again: that needs no new code
function open(how) {
  ask = how; hideSignIn(); show("controls", true); show("leave", !isDemo);
  return load();
}
// After a message was marked or deleted: how many are new now
async function countNew() {
  const got = await ask?.(`/admin/summary?days=${days}`);
  if (got?.answer) showNew(numbersOf(got.answer).messages);
}
function pickDays(b) {
  if (!b) return;
  days = Number(b.dataset.days);
  for (const x of $("spans").children) x.setAttribute("aria-pressed", x === b);
  load().then((ok) => { if (ok) say(`The numbers of ${days} days`); });
}

dropOldKey();
startSignIn({ problem, say, done: signedIn });
$("spans").addEventListener("click", (e) => pickDays(e.target.closest("button")));
$("again").addEventListener("click", async () => { if (await load()) { say("Loaded again"); loadInbox(); } });
$("leave").addEventListener("click", signOut);
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; resize?.(); } });

if (isDemo) { show("demo", true); open(demo); } else if (token) open(withToken(token)); else signedOut();
