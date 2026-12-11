// The Trends tab: how full each library or lounge usually is per weekday and hour, separately for lecture weeks
// ("Semester") and study/exam weeks ("Lernphase"), from data/trends.json (scripts/trends.py). Weekends, holidays and
// the days between periods are left out there. app.js passes in the places (already narrowed by the uni switch,
// campus chips, search and favourites) and the tab's own settings (ui), and handles the clicks.
import { esc, occupancyLevel, openingStatus } from "./logic.js";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const H0 = 7, H1 = 21; // the hours trends.json covers
const FULL = 80;       // from here on a place counts as full (occupancyLevel's "high")

export const period = (meta, ui) => ui.period || meta?.current || "semester";
const label = (p) => p === "lernphase" ? "Lernphase" : "Semester";

// Open (and not a Mensa at meal time) on weekday wd at hour h, by the posted hours; UZH libraries have none: open.
const openCache = new Map();
function openAt(s, wd, h) {
  if (!s.hours?.length) return true;
  const k = `${s.title}|${wd}|${h}`;
  if (!openCache.has(k)) {
    const d = new Date(), today = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() + ((wd - today + 7) % 7)); d.setHours(h, 15, 0, 0);
    const o = openingStatus(s.hours, s.has24h, d);
    openCache.set(k, o.open !== false && !o.mealNow);
  }
  return openCache.get(k);
}

// How full s usually is in period p, weekday wd (0 = Mon), at hour h; null without data or while it's closed
export const usual = (s, p, wd, h) => { const v = s.tr?.[p]?.v?.[wd]?.[h - H0]; return v == null || !openAt(s, wd, h) ? null : v; };

// ETH spaces have a code as title and the name as description; UZH libraries have the name as title.
const nameOf = (s) => s.uni === "eth" && s.description ? s.description : s.title;
// the building on the map, its popup open (map.html#spaces@HG)
const mapHref = (s) => `map.html#spaces@${encodeURIComponent(s.building)}`;
const subOf = (s) => [s.uni === "eth" && s.description ? s.title : "", s.campus, s.seats ? `${s.seats} seats` : ""].filter(Boolean).join(" · ");

// A time you can change: a clock, the time and a thin arrow; the real (invisible) <select> lies on top, so the
// phone shows its own picker. data-tp says which setting it changes.
const CLOCK = '<svg class="ck" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const CHEV = '<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
export function tpick(key, v, what, from = H0, to = H1) {
  let opts = "";
  for (let h = from; h <= to; h++) opts += `<option value="${h}"${h === v ? " selected" : ""}>${h}:00</option>`;
  return `<label class="tpick">${CLOCK}<span>${v}:00</span>${CHEV}<select data-tp="${key}" aria-label="${esc(what)}">${opts}</select></label>`;
}

const pctBadge = (v) => v == null ? `<span class="trpct unknown">–</span>` : `<span class="trpct ${occupancyLevel(v)}">${v}%</span>`;
const fmtDate = (iso) => new Date(`${iso}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

// The next period of kind p that hasn't ended yet, for "starts on …"
const nextOf = (meta, p) => (meta?.periods || []).find((x) => x.kind === p && new Date(`${x.to}T23:59`) >= new Date());

export function updatedText(meta, ui) {
  if (!meta) return "Trends";
  const p = period(meta, ui), n = meta.days?.[p] || 0;
  return `Usual occupancy · ${label(p)} · ${n} day${n === 1 ? "" : "s"} of data`;
}

function head(meta, p) {
  const seg = ["semester", "lernphase"].map((k) =>
    `<button type="button" data-trp="${k}" aria-pressed="${k === p}">${label(k)}${meta?.current === k ? " <small>now</small>" : ""}</button>`).join("");
  const n = meta?.days?.[p] || 0;
  const what = p === "lernphase" ? "Lernphase" : "lecture";
  const basis = n
    ? `From ${n} ${what} day${n === 1 ? "" : "s"} · Mon–Fri · holidays left out${n < 10 ? " · few days so far, the numbers get steadier every week" : ""}`
    : "";
  return `<div class="trhead"><div class="seg trseg" role="group" aria-label="Period">${seg}</div>${basis ? `<p class="sub">${basis}</p>` : ""}</div>`;
}

function empty(meta, p) {
  const nx = nextOf(meta, p);
  const when = nx ? (new Date(`${nx.from}T00:00`) > new Date() ? ` The next one starts on ${fmtDate(nx.from)}` : " It has started") : "";
  return `<div class="trcard"><p class="sub">No ${label(p)} days recorded yet.${when}${when ? ", and its numbers show up here from its first weekday." : ""}
    The site saves how full every place is every 10 minutes, so this fills up by itself.</p></div>`;
}

// Mon–Fri: the place that is usually emptiest at the chosen hour
function bestPerDay(places, p, ui) {
  const today = (new Date().getDay() + 6) % 7;
  const rows = DAYS.map((d, wd) => {
    let best = null, bv = null;
    for (const s of places) {
      const v = usual(s, p, wd, ui.best);
      if (v != null && (bv == null || v < bv)) { best = s; bv = v; }
    }
    return `<li${wd === today ? ' class="today"' : ""}><span class="d">${d}</span>
      <span class="n">${best ? `<a href="${mapHref(best)}" title="Show on the map">${esc(nameOf(best))}</a>` : '<span class="muted">no data yet</span>'}</span>${best ? pctBadge(bv) : ""}</li>`;
  }).join("");
  return `<section class="trcard"><div class="trtitle"><h2>Best pick each day</h2><span class="at">at ${tpick("best", ui.best, "Time for the best pick")}</span></div>
    <ul class="trbest">${rows}</ul></section>`;
}

// One day from ui.from to ui.until: the place that stays emptiest, three more, and one to skip
function planDay(places, p, ui) {
  const from = ui.from, until = Math.max(ui.until, from + 1), wd = ui.day;
  const chips = DAYS.map((d, i) => `<button type="button" class="chip" data-trday="${i}" aria-pressed="${i === wd}">${d}</button>`).join("");
  const hours = Array.from({ length: until - from }, (_, i) => from + i);
  const rated = places.map((s) => {
    const xs = hours.map((h) => usual(s, p, wd, h));
    const known = xs.filter((v) => v != null);
    return { s, xs, peak: known.length ? Math.max(...known) : null, enough: known.length * 2 >= xs.length };
  }).filter((r) => r.enough && r.peak != null).sort((a, b) => a.peak - b.peak);
  const bars = (xs) => `<div class="trbars" aria-hidden="true">${xs.map((v) =>
    `<i class="${v == null ? "unknown" : occupancyLevel(v)}" style="height:${Math.max(v ?? 0, 4)}%"></i>`).join("")}</div>`;
  const pickers = `<div class="trwin">${tpick("from", from, "From", H0, H1 - 1)}<span class="muted">–</span>${tpick("until", until, "Until", H0 + 1, H1)}</div>`;
  let body;
  if (!rated.length) body = `<p class="sub">No data for ${LONG[wd]}s at these times yet.</p>`;
  else {
    const top = rated[0], more = rated.slice(1, 4), worst = rated[rated.length - 1];
    const note = top.peak < 50 ? "stays quiet" : top.peak < FULL ? "busy, but seats left" : "may fill up";
    const fullAt = worst.xs.findIndex((v) => v != null && v >= FULL);
    const skip = rated.length > 1 && fullAt >= 0
      ? `<p class="trskip"><i class="high"></i><span><b>Skip:</b> ${esc(nameOf(worst.s))} is usually full from ${from + fullAt}:00 on ${LONG[wd]}s.</span></p>` : "";
    body = `<div class="trtop">
        <div class="trtopline"><span class="n">${esc(nameOf(top.s))}</span><b class="${occupancyLevel(top.peak)}">≤ ${top.peak}%</b></div>
        <p class="sub">${esc(subOf(top.s))} · ${note} · <a href="${mapHref(top.s)}">Map</a></p>
        ${bars(top.xs)}
        <div class="ticks"><span>${from}:00</span><span>${Math.round((from + until) / 2)}:00</span><span>${until}:00</span></div>
      </div>
      ${more.length ? `<p class="trlabel">Also good</p><ul class="trmore">${more.map((r) =>
        `<li><span class="n">${esc(nameOf(r.s))}<small>${esc(subOf(r.s))}</small></span>${bars(r.xs)}${pctBadge(r.peak)}</li>`).join("")}</ul>` : ""}
      ${skip}`;
  }
  return `<section class="trcard"><div class="trtitle"><h2>Plan a day</h2>${pickers}</div>
    <div class="trdays" role="group" aria-label="Weekday">${chips}</div>${body}</section>`;
}

// One place opened in the table: its usual week hour by hour, a few tips, and Lernphase vs semester
function details(s, p, ui) {
  const lv = (v) => v == null ? "unknown" : occupancyLevel(v);
  let grid = `<span></span>`;
  for (let h = H0; h <= H1; h++) grid += `<span class="hh">${h % 2 ? "" : h}</span>`;
  DAYS.forEach((d, wd) => {
    grid += `<span class="dd">${d}</span>`;
    for (let h = H0; h <= H1; h++) {
      const v = usual(s, p, wd, h);
      grid += `<i class="${lv(v)}" title="${LONG[wd]} ${h}:00: ${v == null ? "no data" : `${v}%`}"></i>`;
    }
  });
  // tips from the same numbers
  let quiet = null, fullDays = [], fullFrom = [];
  DAYS.forEach((d, wd) => {
    let first = null;
    for (let h = 9; h <= 18; h++) {
      const v = usual(s, p, wd, h);
      if (v == null) continue;
      if (!quiet || v < quiet.v) quiet = { v, wd, h };
      if (first == null && v >= FULL) first = h;
    }
    if (first != null) { fullDays.push(d); fullFrom.push(first); }
  });
  const tips = [];
  if (quiet) tips.push(`<li><i class="low"></i>Quietest: ${LONG[quiet.wd]} ${quiet.h}:00 (${quiet.v}%)</li>`);
  if (fullDays.length) tips.push(`<li><i class="high"></i>Usually full from ${Math.min(...fullFrom)}:00 on ${fullDays.length === 5 ? "every weekday" : fullDays.join(", ")}</li>`);
  else if (quiet) tips.push(`<li><i class="low"></i>Doesn't usually get full between 9:00 and 18:00</li>`);
  // Lernphase vs semester at ui.cmp
  const cmp = DAYS.map((d, wd) => {
    const l = usual(s, "lernphase", wd, ui.cmp), m = usual(s, "semester", wd, ui.cmp);
    if (l == null && m == null) return "";
    const diff = l != null && m != null ? `${l - m >= 0 ? "+" : ""}${l - m}` : "";
    return `<li><span class="d">${d}</span><span class="pair"><i class="lern" style="width:${l ?? 0}%"></i><i class="sem" style="width:${m ?? 0}%"></i></span>
      <span class="v">${l ?? "–"} / ${m ?? "–"}%${diff ? ` <small>${diff}</small>` : ""}</span></li>`;
  }).join("");
  return `<div class="trdetail">
    <p class="sub">${esc(subOf(s))} · ${label(p)}, usual week · <a href="${mapHref(s)}">Show on the map</a></p>
    <div class="trweek" role="img" aria-label="How full ${esc(nameOf(s))} usually is, Monday to Friday, ${H0}:00 to ${H1}:00">${grid}</div>
    ${tips.length ? `<ul class="trtips">${tips.join("")}</ul>` : ""}
    <div class="trtitle sm"><h3>Lernphase vs semester</h3><span class="at">at ${tpick("cmp", ui.cmp, "Time for the comparison")}</span></div>
    ${cmp ? `<ul class="trcmp">${cmp}</ul><p class="trkey"><i class="lern"></i>Lernphase <i class="sem"></i>Semester</p>`
      : `<p class="sub">No data at ${ui.cmp}:00 yet.</p>`}
  </div>`;
}

// Every place × Mon–Fri at the chosen hour, emptiest first; tap a name for its whole week
function table(places, p, ui) {
  const avg = (s) => { const xs = DAYS.map((_, wd) => usual(s, p, wd, ui.heat)).filter((v) => v != null); return xs.length ? xs.reduce((a, b) => a + b) / xs.length : 999; };
  const rows = places.filter((s) => s.tr?.[p]).sort((a, b) => avg(a) - avg(b));
  const head = `<span></span>${DAYS.map((d) => `<span class="dh">${d}</span>`).join("")}`;
  const body = rows.map((s) => {
    const open = ui.open.has(s.title), id = `tr-${s.title.replace(/\W+/g, "-")}`;
    return `<button type="button" class="trname expand" data-tropen="${esc(s.title)}" aria-expanded="${open}" aria-controls="${id}">${esc(nameOf(s))}</button>`
      + DAYS.map((_, wd) => { const v = usual(s, p, wd, ui.heat); return `<span class="cell ${v == null ? "unknown" : occupancyLevel(v)}">${v == null ? "–" : `${v}%`}</span>`; }).join("")
      + (open ? `<div class="trrow" id="${id}">${details(s, p, ui)}</div>` : "");
  }).join("");
  return `<section class="trcard"><div class="trtitle"><h2>How full</h2><span class="at">at ${tpick("heat", ui.heat, "Time for the table")}</span></div>
    ${rows.length ? `<div class="trgrid">${head}${body}</div>
      <p class="trkey"><i class="low"></i>under 50% <i class="medium"></i>50–80% <i class="high"></i>over 80% <span>tap a name for its week</span></p>`
      : `<p class="sub">No data yet for these places.</p>`}</section>`;
}

export function view(places, meta, ui) {
  const p = period(meta, ui);
  if (!meta) return `<p class="empty">Couldn't load the trends. Please reload.</p>`;
  if (!(meta.days?.[p] > 0)) return head(meta, p) + empty(meta, p);
  const withData = places.filter((s) => s.tr?.[p]);
  if (!withData.length) return head(meta, p) + `<p class="empty">No places with data match. Try removing a filter.</p>`;
  return head(meta, p) + bestPerDay(withData, p, ui) + planDay(withData, p, ui) + table(withData, p, ui);
}

// ---- "This week": a short summary from the same numbers, on the Libraries tab (closable for the week) and on
// top of the Trends tab. places: the list's places (home campus first is up to the caller: pass `home` to focus).
// Returns "" while there are fewer than MIN_DAYS days of the current period.
const MIN_DAYS = 5;
export function digest(places, meta, { home = "", favs = new Set(), closable = false, minDays = MIN_DAYS } = {}) {
  const p = meta?.current;
  if (!p || (meta.days?.[p] || 0) < minDays) return "";
  const all = places.filter((s) => s.tr?.[p]);
  const pool = home && all.some((s) => s.campus === home) ? all.filter((s) => s.campus === home) : all;
  if (!pool.length) return "";
  const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  const mean = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b) / v.length : null; };
  const lines = [];
  // the calmest and busiest weekday over all these places, 9:00–18:00
  const byDay = DAYS.map((_, wd) => mean(pool.flatMap((s) => HOURS.map((h) => usual(s, p, wd, h)))));
  const known = byDay.map((v, wd) => [v, wd]).filter(([v]) => v != null).sort((a, b) => a[0] - b[0]);
  if (known.length >= 2) {
    const [lo, hi] = [known[0], known[known.length - 1]];
    lines.push(["low", `Calmest day: <b>${LONG[lo[1]]}</b> (about ${Math.round(lo[0])}% full); busiest: ${LONG[hi[1]]} (${Math.round(hi[0])}%)`]);
  }
  // the quietest place, and its best hour
  const rated = pool.map((s) => {
    const byHour = HOURS.map((h) => mean(DAYS.map((_, wd) => usual(s, p, wd, h))));
    return { s, avg: mean(byHour), byHour };
  }).filter((r) => r.avg != null);
  if (rated.length) {
    const q = rated.reduce((a, b) => (b.avg < a.avg ? b : a));
    const bi = q.byHour.reduce((bi, v, i) => (v != null && (q.byHour[bi] == null || v < q.byHour[bi]) ? i : bi), 0);
    lines.push(["low", `Quietest: <a href="${mapHref(q.s)}">${esc(nameOf(q.s))}</a>, best around ${HOURS[bi]}:00 (${Math.round(q.byHour[bi])}%)`]);
    // the one that fills up first
    const fills = rated.map((r) => ({ ...r, at: r.byHour.findIndex((v) => v != null && v >= FULL) })).filter((r) => r.at >= 0).sort((a, b) => a.at - b.at);
    if (fills.length) lines.push(["high", `Fills up first: ${esc(nameOf(fills[0].s))}, usually full by ${HOURS[fills[0].at]}:00`]);
    else lines.push(["low", "No place here usually gets full between 9:00 and 18:00"]);
  }
  // your favourites: the best weekday and hour of up to two
  for (const s of all.filter((s) => favs.has(`space:${s.title}`)).slice(0, 2)) {
    let best = null;
    DAYS.forEach((_, wd) => HOURS.forEach((h) => { const v = usual(s, p, wd, h); if (v != null && (!best || v < best.v)) best = { v, wd, h }; }));
    if (best) lines.push(["fav", `★ ${esc(nameOf(s))}: quietest ${LONG[best.wd]} at ${best.h}:00 (${best.v}%)`]);
  }
  // a new period starts within a week
  const soon = (meta.periods || []).find((x) => { const d = (new Date(`${x.from}T00:00`) - new Date()) / 864e5; return d > 0 && d <= 7; });
  if (soon) lines.push(["medium", `${label(soon.kind)} starts on ${new Date(`${soon.from}T12:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}${soon.kind === "lernphase" ? ": libraries usually get busier" : ""}`]);
  if (!lines.length) return "";
  const where = pool === all ? "" : ` · ${esc(home)}`;
  return `<section class="trcard digest" aria-label="This week">
    <div class="trtitle"><h2>This week</h2><span class="sub">${label(p)}, usual levels${where}</span>${closable ? '<button type="button" class="x" data-digest-close aria-label="Hide until next week">×</button>' : ""}</div>
    <ul class="trtips">${lines.map(([c, t]) => `<li><i class="${c}"></i><span>${t}</span></li>`).join("")}</ul></section>`;
}
