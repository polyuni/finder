// The TEST button and its panel: a bottom sheet on the phone, a floating window on wider screens.
import { CONTROLS, BUTTONS, seasonSnow } from "./controls.js";
import { fake, setFake, setClock, now, iso, hhmm, raw, wipe, appChanged } from "./state.js";
import { examSessions } from "./data.js";
import { keepOut } from "./map.js";

const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const ic = (n) => `<svg class="i" aria-hidden="true"><use href="#${n}"/></svg>`;
let app = null;

/* ---- Clock presets: the next day of that kind, counted from the real today ---- */
const at = (d, h) => +new Date(new Date(d).setHours(h, 0, 0, 0));
// The days a whole university is closed: [{ from, to, who: ETH, UZH or ALL }]
async function closures() {
  try {
    const text = await (await fetch("data/closures.txt", { cache: "no-store" })).text();
    return [...text.matchAll(/^(\S+)\s+(?:(\d\S+)\s+)?(ETH|UZH|ALL)\b(?!.*\bopen=)/gm)].map(([, from, to = from, who]) => ({ from, to, who }));
  } catch { return []; }
}
// fits(day of the week, how many universities are closed, is it an exam day)
async function nextDay(fits) {
  const [lines, exams] = await Promise.all([closures(), examSessions()]), d = new Date(); d.setHours(12, 0, 0, 0);
  const on = (list) => list.some((c) => c.from <= iso(d) && iso(d) <= c.to);
  const shut = () => ["ETH", "UZH"].filter((uni) => on(lines.filter((c) => c.who === uni || c.who === "ALL"))).length;
  for (let i = 0; i < 400; i++, d.setDate(d.getDate() + 1)) if (fits(d.getDay(), shut(), on(exams))) return d;
  return new Date(new Date().getFullYear(), 11, 25, 12); // nothing like that on the list
}
const work = (wd, shut) => wd > 0 && wd < 6 && !shut;
const PRESETS = {
  now: ["Now", null],
  noon: ["Weekday noon", [work, 12]],
  evening: ["Weekday evening", [work, 18]],
  sunday: ["Sunday", [(wd) => wd === 0, 14]],
  night: ["Outside opening hours", [work, 23]],
  closure: ["Closure day", [(wd, shut) => shut === 2 && wd > 0 && wd < 6, 12]],
  exam: ["Exam session day", [(wd, shut, exam) => exam && work(wd, shut), 12]],
  examwe: ["Exam session, Saturday", [(wd, shut, exam) => exam && wd === 6 && !shut, 12]],
};

/* ---- The page of the panel ---- */
const optionsOf = (c) => typeof c.options === "function" ? (app ? c.options(app) : [["", "…"]]) : c.options;
// A location is kept with its coordinates, the menu shows the building
const valueOf = (c) => { const v = fake(c.id); return v == null ? "" : v.name || v; };
const row = (c) => c.group ? `<h3>${c.group}</h3>`
  : c.fire ? `<div class="testrow"><button class="btn blt" type="button" data-tfire="${c.fire}">${c.label}</button></div>`
  : `<label class="testrow"><span>${c.label}</span><select data-tset="${c.id}"></select>${c.hint ? `<small>${c.hint}</small>` : ""}</label>`;
const buttons = ([title, list]) => `<h3>${title}</h3><div class="tbtns">${list.map(([id, t]) => `<button class="btn blt" type="button" data-tfire="${id}">${t}</button>`).join("")}</div>`;
const HTML = `<button type="button" id="testbtn" aria-controls="testpanel">TEST<b hidden></b></button>
  <section id="testpanel" aria-label="Test mode" hidden>
    <header><h2>Test mode</h2><button type="button" class="testx" data-tmin aria-label="Minimize">${ic("x")}</button></header>
    <div class="tscroll">
      <h3>Active fakes</h3><ul class="tlist"></ul>
      <h3>Clock</h3><div class="tclock"><input type="date" aria-label="Date"><input type="time" aria-label="Time"><output></output></div>
      <div class="tbtns">${Object.entries(PRESETS).map(([k, [t]]) => `<button class="btn blt" type="button" data-tclock="${k}">${t}</button>`).join("")}</div>
      ${CONTROLS.map(row).join("")}${BUTTONS.map(buttons).join("")}
    </div>
    <footer><button class="btn main" type="button" data-treset>Reset everything</button><button class="btn ghost" type="button" data-texit>Exit test mode</button></footer>
  </section>`;

const clockText = () => new Date(now()).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const PRIVATE = new Set(["addApp", "tour", "recent", "dev", "syncedAt", "favsRev"]); // the app writes these by itself
function activeList() {
  const list = CONTROLS.filter((c) => c.id && fake(c.id) != null).map((c) => [c.id, `${c.label}: ${optionsOf(c).find(([v]) => v === valueOf(c))?.[1] || valueOf(c)}`]);
  if (fake("clock")) list.unshift(["clock", `Clock: ${clockText().slice(0, -3)}`]);
  const own = appChanged().filter((k) => !PRIVATE.has(k));
  return { list, own };
}
function paint() {
  for (const c of CONTROLS) if (c.id) {
    const el = $(`[data-tset="${c.id}"]`), html = optionsOf(c).map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
    if (el.dataset.n !== String(html.length)) { el.innerHTML = html; el.dataset.n = html.length; }
    el.value = valueOf(c); el.classList.toggle("on", !!el.value);
  }
  const { list, own } = activeList(), n = $("#testbtn b"); n.textContent = list.length; n.hidden = !list.length;
  $("#testpanel .tlist").innerHTML = list.map(([k, t]) => `<li><span>${esc(t)}</span><button type="button" data-toff="${k}" aria-label="Turn off ${esc(t)}">${ic("x")}</button></li>`).join("")
    + (own.length ? `<li class="own">Changed in test mode only: ${esc(own.join(", "))}</li>` : "") || `<li class="own">None: everything is real.</li>`;
  const d = new Date(now()), [date, time] = document.querySelectorAll("#testpanel .tclock input");
  if (document.activeElement !== date) date.value = iso(d); if (document.activeElement !== time) time.value = hhmm(d);
}

/* ---- Making a change ---- */
let queue = Promise.resolve(); // one load at a time, so that an earlier one can't finish last
const inTurn = (f) => (queue = queue.then(f).catch((e) => console.error(e)));
const again = async () => { app.S.staleHid = null; await app.refresh(); app.showWhen(); };

export const choose = (id, value) => inTurn(async () => {
  const c = CONTROLS.find((x) => x.id === id), b = app.data().b[value];
  setFake(id, id !== "location" || ["", "denied", "unsupported"].includes(value) ? value : { name: value, at: b ? [b.y, b.x] : [47.05, 8.31] });
  if (id === "location") { raw.del("test:app:homeMode"); raw.del("test:app:at"); localStorage.setItem("geoOk", value ? "true" : "false"); if (!value) raw.del("test:app:geoOk"); }
  document.activeElement?.blur(); // the app holds its popups back while something is being filled in
  const then = typeof c.then === "function" ? await c.then(app, value) : c.then;
  if (then === "reload") return location.reload();
  if (then === "data") await again();
  paint();
});
export const setTime = (ms) => inTurn(async () => { setClock(ms); app.S.staleHid = null; await app.refresh(); app.ACT.whennow(); paint(); });
const preset = async (k) => { const p = PRESETS[k][1]; setTime(p && at(await nextDay(p[0]), p[1])); };

const show = (on) => { $("#testpanel").hidden = !on; $("#testbtn").hidden = on; raw.set("test:open", on ? "1" : ""); if (on) paint(); };
function leave() {
  const url = new URL(location.href); url.searchParams.delete("test"); wipe({ exit: true });
  history.replaceState(null, "", url); location.reload();
}
function fire(id) {
  const run = CONTROLS.find((c) => c.fire === id)?.run || BUTTONS.flatMap(([, L]) => L).find(([k]) => k === id)[2];
  document.activeElement?.blur(); if (innerWidth <= 760) show(false); // the phone's panel would cover it
  Promise.resolve(run(app)).catch((e) => console.error(e)).then(paint);
}

function clicked(e) {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (b.id === "testbtn") return show(true);
  if ("tmin" in d) return show(false);
  if ("texit" in d) return leave();
  if ("treset" in d) { wipe(); return location.reload(); }
  if (!app) return;
  if (d.tclock) preset(d.tclock);
  else if (d.toff) d.toff === "clock" ? setTime(null) : choose(d.toff, "");
  else if (d.tfire) fire(d.tfire);
}
function changed(e) {
  if (!app) return;
  if (e.target.dataset.tset) return choose(e.target.dataset.tset, e.target.value);
  const [date, time] = document.querySelectorAll("#testpanel .tclock input");
  if (date.value && time.value) setTime(+new Date(`${date.value}T${time.value}`));
}

export function buildPanel() {
  const box = document.createElement("div"); box.id = "testmode"; box.innerHTML = HTML; document.body.append(box);
  box.addEventListener("click", clicked); box.addEventListener("change", changed);
  setInterval(() => { if (!$("#testpanel").hidden) $("#testpanel .tclock output").textContent = clockText(); }, 1000);
  show(raw.get("test:open") !== ""); // open on the first visit
}
// app.js hands over what the panel needs (see connect() there)
export function connectPanel(x) {
  app = { ...x, choose }; seasonSnow(app); keepOut(app); paint();
}
