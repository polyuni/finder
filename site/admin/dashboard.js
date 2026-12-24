// The owner's page (dashboard.html): asks for the admin key, gets the numbers from the sync service and shows them. With ?demo=1 it
// shows invented ones (dashboard-demo.js) and asks nobody. dashboard-service.js: the key and the requests, dashboard-numbers.js: the
// arithmetic, dashboard-tiles.js and dashboard-charts.js: what is seen, dashboard-inbox.js: the messages.
import { followLines, paint } from "./dashboard-charts.js";
import { loadInbox, showNew, startInbox } from "./dashboard-inbox.js";
import { numbersOf } from "./dashboard-numbers.js";
import { canBeKey, forgetKey, keepKey, keptKey, problemOf, withKey } from "./dashboard-service.js";
import { board } from "./dashboard-tiles.js";
import { demo } from "./dashboard-demo.js";

const $ = (id) => document.getElementById(id);
const isDemo = new URLSearchParams(location.search).get("demo") === "1";
let ask = null, days = 30, loads = 0, resize = null, mail = null; // ask(path, body): the service with the key, or the demo; mail: how many messages

// Dark unless the site is set to light, like its pages (the script in index.html)
try { if (JSON.parse(localStorage.getItem("theme")) === "light") document.documentElement.dataset.mode = "light"; } catch { /* dark */ }

const show = (id, on) => { $(id).hidden = !on; };
const problem = (text) => { $("problem").textContent = text; show("problem", !!text); };
const say = (text, bad = false) => { $("said").textContent = text; if (bad) problem(text); };

/* ---- Signed out: only the field for the key ---- */
function signedOut(text = "") {
  ask = null; loads++;
  for (const id of ["controls", "board", "inbox", "loading"]) show(id, false);
  $("board").innerHTML = ""; $("inbox").innerHTML = ""; $("when").textContent = "For the owner of this site"; $("enter").disabled = false;
  show("signin", true); problem(text); $("key").focus();
}
async function signIn(e) {
  e.preventDefault();
  const key = $("key").value.trim();
  if (!canBeKey(key)) { problem(key ? "This can’t be the key: it has at least 20 characters, and only plain letters, digits and signs." : "Type the admin key first."); $("key").focus(); return; }
  $("enter").disabled = true; problem("");
  if (await open(withKey(key))) { keepKey(key, $("stay").checked); $("key").value = ""; $("title").focus(); }
}

/* ---- Signed in ---- */
// The key isn't right any more, or too many were tried: back to the field
const isLost = (status) => [401, 404, 429].includes(status);
async function lost(got) { if (isLost(got.status)) { forgetKey(); signedOut(await problemOf(got)); } }

function draw(summary) {
  const n = numbersOf(summary), now = Date.now();
  $("board").innerHTML = board(n, now); paint($("board")); show("board", true);
  resize = $("lines") && n.visitors ? followLines($("lines"), $("said"), { days: n.days, label: `Visitors and views per day, ${n.span} days. All numbers are in the table below.`, lines: [{ name: "Visitors", list: n.visitors.list, cls: "c1" }, { name: "Views", list: n.views.list, cls: "c2" }] }) : null;
  $("when").textContent = `${isDemo ? "Invented numbers" : "Numbers"} until ${new Date(now).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}. The changes compare full days, without today.${n.isFull ? " Today’s limit is reached: visits are counted again tomorrow." : ""}`;
  mail = n.messages; showNew(mail);
}
// False if the numbers couldn't be had. What is there stays meanwhile, only paler
async function load(how = ask) {
  const mine = ++loads; show("loading", $("board").hidden); $("board").setAttribute("aria-busy", "true");
  const got = await how(`/admin/summary?days=${days}`), text = got.status === 200 && got.answer ? "" : await problemOf(got);
  if (mine !== loads) return false;
  show("loading", false); $("board").removeAttribute("aria-busy"); $("enter").disabled = false;
  if (text) { if (isLost(got.status)) { forgetKey(); signedOut(text); } else problem(text); return false; }
  problem(""); draw(got.answer); return true;
}
async function open(how) {
  if (!await load(how)) { show("signin", !ask); return false; }
  ask = how; show("signin", false); show("controls", true); show("leave", !isDemo); show("inbox", true);
  startInbox({ el: $("inbox"), ask, say, lost, changed: countNew }); showNew(mail);
  return true;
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

$("signin").addEventListener("submit", signIn);
$("spans").addEventListener("click", (e) => pickDays(e.target.closest("button")));
$("again").addEventListener("click", async () => { if (await load()) { say("Loaded again"); loadInbox(); } });
$("leave").addEventListener("click", () => { forgetKey(); signedOut(); });
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; resize?.(); } });

if (isDemo) { show("demo", true); open(demo); } else if (keptKey()) { open(withKey(keptKey())).then((ok) => { if (!ok) show("signin", true); }); } else signedOut();
