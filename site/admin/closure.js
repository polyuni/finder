// The form for a closure: shows the line for scripts/closures.txt while it is filled in, and opens a filled-in GitHub issue.
// It stores nothing and sends nothing itself.
import { BUILDINGS, buildingName, campusOf, uniOf, closedText, closureOn, esc, getJSON, opensText, parseClosures } from "../logic.js";
import { nowDate } from "../clock.js";
import { closureLine, issueUrl, missing } from "./closure-line.js";

const $ = (id) => document.getElementById(id);
const FIELDS = ["from", "to", "reason", "opens", "closes", "src", "note"];

// Dark unless the site is set to light, like its pages (the script in index.html)
try { if (JSON.parse(localStorage.getItem("theme")) === "light") document.documentElement.dataset.mode = "light"; } catch { /* dark */ }

/* ---- What can be closed: { who: as in closures.txt, name, more: small text } ---- */
const UNIVERSITIES = [
  { who: "ETH", name: "ETH", more: "All of it, but not the places an ETH card opens day and night" },
  { who: "UZH", name: "UZH", more: "All of it, but not the Zentralbibliothek: it has its own holidays" },
  { who: "ALL", name: "ETH and UZH", more: "Both, with the same exceptions" },
];
const buildings = () => Object.keys(BUILDINGS).sort().map((b) => ({
  who: b, name: buildingName(b) ? `${b}, ${buildingName(b)}` : b, more: `Building, ${uniOf(b).toUpperCase()} ${campusOf(b)}`,
}));
async function studyPlaces() {
  const [eth, uzh] = await Promise.all([getJSON("../data/spaces.json"), getJSON("../data/uzh_spaces.json")]);
  const all = [
    ...eth.data.map(({ attributes: a }) => ({ who: a.roomGlobalIdentifier, name: a.title, more: a.description, b: a.building })),
    ...uzh.spaces.map((s) => ({ who: `uzh:${s.title}`, name: s.title, more: `${s.description}, ${s.building}`, b: s.building })),
  ];
  return all.filter((p) => BUILDINGS[p.b]).sort((a, b) => a.name.localeCompare(b.name)); // the site shows no others
}

const row = (p) => `<label data-q="${esc(`${p.who} ${p.name} ${p.more}`.toLowerCase())}"><input type="radio" name="who" value="${esc(p.who)}" data-name="${esc(p.name)}">
  <span>${esc(p.name)}<small>${esc(p.more)}</small></span></label>`;
const group = (title, list) => `<section><h3>${title}</h3>${list.map(row).join("")}</section>`;

// Shows the rows that have every word of the search, and always the chosen one
function search() {
  const words = $("q").value.toLowerCase().split(/\s+/).filter(Boolean);
  let any = false;
  for (const section of $("places").querySelectorAll("section")) {
    const rows = [...section.querySelectorAll("label")];
    for (const r of rows) r.hidden = !r.control.checked && !words.every((w) => r.dataset.q.includes(w));
    section.hidden = rows.every((r) => r.hidden);
    any ||= !section.hidden;
  }
  $("places").querySelector(".none").hidden = any;
}

/* ---- The line, and what it does on the site ---- */
const chosen = () => $("places").querySelector(":checked");
const fields = () => ({ who: chosen()?.value || "", ...Object.fromEntries(FIELDS.map((k) => [k, $(k).value])) });

function onTheSite(f) {
  const today = nowDate().toLocaleDateString("sv"), c = closureOn(parseClosures(closureLine(f)), f.from, { id: f.who });
  $("closed").textContent = closedText(c);
  $("opened").textContent = c.to < today ? "These days are over: only the averages change, they leave them out." : opensText(c);
}
function update() {
  const f = fields(), todo = missing(f), ready = !todo.length;
  $("line").textContent = ready ? closureLine(f) : "It appears here when these are done:";
  $("line").classList.toggle("wait", !ready);
  $("todo").innerHTML = todo.map((t) => `<li>${esc(t)}</li>`).join("");
  $("shown").hidden = !ready;
  if (ready) onTheSite(f);
  $("copy").disabled = !ready;
  $("said").textContent = "";
  $("issue").setAttribute("aria-disabled", !ready);
  if (ready) $("issue").href = issueUrl(f, chosen().dataset.name); else $("issue").removeAttribute("href");
}
async function copy() {
  try {
    await navigator.clipboard.writeText($("line").textContent);
    $("said").textContent = "Copied";
  } catch {
    getSelection().selectAllChildren($("line"));
    $("said").textContent = "It is marked, copy it from there";
  }
}

/* ---- Start: buildings and universities at once, the study places when they are loaded ---- */
$("places").innerHTML = `${group("Universities", UNIVERSITIES)}${group("Buildings", buildings())}<p class="none" hidden>Nothing found</p>`;
update();
$("q").addEventListener("input", (e) => { e.stopPropagation(); search(); });
$("form").addEventListener("input", update);
$("form").addEventListener("submit", (e) => e.preventDefault());
$("copy").addEventListener("click", copy);
studyPlaces().then((list) => {
  $("places").querySelector(".none").insertAdjacentHTML("beforebegin", group("Study places", list));
  search();
}).catch(() => { $("nolist").hidden = false; });
