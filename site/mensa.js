// The Mensa tab: today's dishes with photos, the whole week sorted by price, your rated dishes, and one dish's window.
// Data: data/menus.json and data/menu_history.json (scripts/fetch_menus.py); the food trucks on campus from
// data/foodtrucks.json (scripts/fetch_foodtrucks.py). Ratings and ♥ live on this device
// (localStorage "dishes": {dish key: {r: 1–5, fav: true, name}}, "dishSplit": ["keyA|keyB"] for "Not the same").
import { esc, distance, walkMinutes, BUILDINGS } from "./logic.js";

const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const GROUPS = ["Student", "Staff", "External"];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayName = (s) => WEEKDAYS[(new Date(`${s}T12:00`).getDay() + 6) % 7];
const dateLabel = (s) => { const d = new Date(`${s}T12:00`); return `${dayName(s)} ${d.getDate()}.${d.getMonth() + 1}.`; };
// "today", "tomorrow" or "Thu 17.12."
const whenLabel = (s) => { const t = new Date(); const tm = new Date(t); tm.setDate(t.getDate() + 1); return s === iso(t) ? "today" : s === iso(tm) ? "tomorrow" : dateLabel(s); };
// Monday of the week a date is in
const mondayOf = (s) => { const d = new Date(`${s}T12:00`); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };

// ---- the same dish under another name: keys are sorted words (fetch_menus.py dish_key)
const VEG_TAGS = new Set(["vegi", "vegan", "vegetarisch"]);
const tokens = (k) => new Set(String(k || "").split(" ").filter(Boolean));
const nameTokens = (k) => {
  const s = tokens(k);
  for (const v of VEG_TAGS) s.delete(v);
  return s;
};
export function similarity(a, b) {
  const A = a instanceof Set ? a : tokens(a), B = b instanceof Set ? b : tokens(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const t of A) if (B.has(t)) both++;
  return both / (A.size + B.size - both);
}
const splits = () => new Set(read("dishSplit", []));
const apart = (a, b) => { const s = splits(); return s.has(`${a}|${b}`) || s.has(`${b}|${a}`); };
// Same dish: the same key, or 2/3 of the dish-name words in common (or one name's words all in the other's, 2 or more
// name words), excluding dietary tags (vegi/vegan) so a 1-word dish like "Spätzli vegi" never matches "Spinat Spätzli vegi".
export function sameDish(a, b) {
  if (a === b) return true;
  if (!a || !b || apart(a, b)) return false;
  const ta = tokens(a), tb = tokens(b);
  // the meat and the vegetarian version are two dishes (fetch_menus.py adds "vegi"/"vegan" to the key)
  if (["vegi", "vegan"].some((v) => ta.has(v) !== tb.has(v))) return false;
  const A = nameTokens(a), B = nameTokens(b), [small, big] = A.size <= B.size ? [A, B] : [B, A];
  if (!small.size) return false;
  return similarity(A, B) >= 0.66 || (small.size >= 2 && [...small].every((t) => big.has(t)));
}

// ---- your ratings and favourite dishes
export const mine = () => read("dishes", {});
// The stored entry for a dish: its own key, else a dish it is the same as.
export function myEntry(key) {
  const all = mine();
  if (all[key]) return [key, all[key]];
  for (const [k, v] of Object.entries(all)) if (sameDish(k, key)) return [k, v];
  return [key, null];
}
export function setMine(key, name, change) {
  const all = mine(), [k] = myEntry(key), cur = all[k] || { name };
  const next = { ...cur, ...change, name: cur.name || name };
  if (!next.r && !next.fav) delete all[k]; else all[k] = next;
  write("dishes", all);
}
export function notSame(a, b) { write("dishSplit", [...splits(), `${a}|${b}`]); }

// ---- which day and meal the Today view shows
export function showDay(data, now = new Date()) {
  const dates = [...new Set((data?.dishes || []).map((d) => d.date))].sort();
  const today = iso(now);
  return dates.find((d) => d >= today) || today; // the weekend: the next day with menus (Monday)
}
export function autoMeal(data, day, now = new Date()) {
  const dinner = data?.dishes?.some((d) => d.date === day && d.meal === "dinner");
  return dinner && day === iso(now) && now.getHours() * 60 + now.getMinutes() >= 14 * 60 + 30 ? "dinner" : "lunch";
}

// The dishes after the tab's filters: uni, campus chips, vegi/vegan, search, ♥ only.
export function filtered(data, ui, f) {
  return (data?.dishes || []).filter((d) => {
    const m = data.mensas[d.m];
    if (!m || (f.uni !== "both" && m.uni !== f.uni)) return false;
    if (f.campuses.length && !f.campuses.includes(m.campus)) return false;
    if (f.vegan && d.veg < 2) return false;
    if (f.vegi && d.veg < 1) return false;
    if (f.q && ![d.name, d.desc, m.name, d.line].some((s) => s && s.toLowerCase().includes(f.q))) return false;
    if (ui.favOnly && !myEntry(d.key)[1]?.fav) return false;
    return true;
  });
}

const price = (d, g) => d.p?.[g] ?? d.p?.find((x) => x != null) ?? null;
const fmt = (v) => (v == null ? "–" : v.toFixed(2));
const stars = (n) => "★".repeat(n) + "☆".repeat(5 - n);
function mensaDist(m, pos) {
  const c = m && BUILDINGS[m.building];
  return pos && c ? distance(pos, c) : null;
}
export function sortDishes(list, data, ui, ctx) {
  const g = ctx.group, home = ctx.home;
  // a buffet by weight, or anything under CHF 4 (a side, a soup: a plate costs more), after the full meals
  const p = (d) => { const v = price(d, g) ?? 999; return v + (d.per || v < 4 ? 1000 : 0); };
  const pDesc = (d) => price(d, g) ?? -1;
  const r = (d) => myEntry(d.key)[1]?.r ?? 0;
  const far = (d) => { const m = data.mensas[d.m], x = mensaDist(m, ctx.pos); return x ?? (m?.campus === home ? 0 : 1e6); };
  const by = {
    price: (a, b) => p(a) - p(b),
    price_desc: (a, b) => pDesc(b) - pDesc(a),
    rating: (a, b) => r(b) - r(a) || p(a) - p(b),
    nearest: (a, b) => far(a) - far(b) || p(a) - p(b),
  }[ui.sort] || ((a, b) => p(a) - p(b));
  return [...list].sort(by);
}

// ---- food trucks (data/foodtrucks.json): what they serve, where and when; no menus or prices are published
const mins = (t) => { const [h, m] = String(t).split(":").map(Number); return h * 60 + m; };
// The visits after the tab's filters: uni, campus chips, search (♥ only: none, trucks can't be ♥ yet)
export function truckVisits(ft, ui, f) {
  if (!ft?.visits || ui.favOnly) return [];
  return ft.visits.filter((v) => {
    const p = ft.places?.[v.place], t = ft.trucks?.[v.t];
    if (!p || !t) return false;
    if (f.uni !== "both" && p.uni !== "both" && p.uni !== f.uni) return false; // the Zentralbibliothek: both
    if (f.campuses.length && !f.campuses.includes(p.campus)) return false;
    // vegi/vegan: the trucks that say they have such dishes (the API's food tags)
    if (f.vegan && !t.tags?.includes("vegan")) return false;
    if (f.vegi && !t.tags?.some((x) => x === "vegan" || x === "vegetarian")) return false;
    if (f.q && ![t.name, t.what, t.about, p.name, v.where].some((s) => s && s.toLowerCase().includes(f.q))) return false;
    return true;
  });
}
// walking distance: from the truck's own position when the API gave one, else the place's building
const visitDist = (v, p, pos) => (pos && v.pos ? distance(pos, v.pos) : mensaDist(p, pos));
// "open until 14:00", "11:30–14:00", "was here 11:00–14:00" (today, after it left), "sold out"
export function truckStatus(v, now = new Date()) {
  if (v.sold) return { open: false, over: true, text: "sold out" };
  if (v.date !== iso(now)) return { open: false, over: false, text: `${v.from}–${v.to}` };
  const n = now.getHours() * 60 + now.getMinutes();
  if (n >= mins(v.to)) return { open: false, over: true, text: `was here ${v.from}–${v.to}` };
  if (n >= mins(v.from)) return { open: true, over: false, text: `open until ${v.to}` };
  return { open: false, over: false, text: `${v.from}–${v.to}` };
}
// open now first, then by start time, the ones that left already last; nearest first among the same
function sortVisits(list, ft, ctx) {
  const rank = (v) => { const s = truckStatus(v); return s.open ? 0 : s.over ? 2 : 1; };
  const far = (v) => visitDist(v, ft.places[v.place], ctx.pos) ?? 0;
  return [...list].sort((a, b) => a.date.localeCompare(b.date) || rank(a) - rank(b) || mins(a.from) - mins(b.from) || far(a) - far(b));
}
const TRUCK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 16V6h12v10M14 9h4l4 4v3h-8M2 16h1m4 0h7m4 0h1"/><circle cx="5" cy="17" r="2"/><circle cx="18" cy="17" r="2"/></svg>`;
const truckImg = (t, cls) => (t.photos?.[0] || t.logo)
  ? `<img class="${cls} dishimg" src="${esc(t.photos?.[0] || t.logo)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
  : `<span class="${cls} nophoto">${TRUCK}</span>`;
const vid = (v) => `${esc(v.t)}|${esc(v.date)}|${esc(v.from)}`;

function truckCard(v, ft, ctx) {
  const t = ft.trucks[v.t], p = ft.places[v.place], st = truckStatus(v), dist = visitDist(v, p, ctx.pos);
  return `<button type="button" class="dish truck${st.over ? " over" : ""}" data-truck="${vid(v)}">
    <span class="dphoto">${truckImg(t, "dimg")}<span class="dbadge truckb">Food truck</span>${t.logo && t.photos?.length ? `<img class="tlogo dishimg" src="${esc(t.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</span>
    <span class="dbody">
      <span class="dname">${esc(t.name)}</span>
      ${t.what ? `<span class="ddesc">${esc(t.what)}</span>` : ""}
      <span class="dwhere">${esc([p.name, dist != null ? `${walkMinutes(dist)} min` : ""].filter(Boolean).join(" · "))}</span>
      <span class="dfoot"><span class="ttime${st.open ? " soon" : ""}">${esc(st.text)}</span></span>
    </span>
  </button>`;
}
function truckRow(v, ft, withDay) {
  const t = ft.trucks[v.t], p = ft.places[v.place];
  return `<li><button type="button" class="drow" data-truck="${vid(v)}">
    ${truckImg(t, "rimg")}
    <span class="rtext"><b>${esc(t.name)}</b><small>${esc([withDay ? dayName(v.date) : "", p.name, t.what].filter(Boolean).join(" · "))}</small></span>
    <span class="rside"><b class="ttime">${esc(v.from)}–${esc(v.to)}</b><small>food truck</small></span>
  </button></li>`;
}
// Today: a row of cards above the mensas' dishes. This week: a list, folded away so the dishes stay first.
function trucksToday(ft, ui, ctx, day) {
  const list = sortVisits(truckVisits(ft, ui, ctx).filter((v) => v.date === day), ft, ctx);
  if (!list.length) return "";
  return `<section class="trucks"><p class="mhead">Food trucks · ${list.length} ${day === iso(new Date()) ? "today" : `on ${dateLabel(day)}`}</p>
    <div class="truckrow">${list.map((v) => truckCard(v, ft, ctx)).join("")}</div></section>`;
}
function trucksWeek(ft, ui, ctx, days) {
  const list = sortVisits(truckVisits(ft, ui, ctx).filter((v) => days.includes(v.date)), ft, ctx);
  if (!list.length) return "";
  return `<details class="trucksweek"${store("truckOpen") ? " open" : ""}><summary>Food trucks · ${list.length}</summary>
    <ul class="drows">${list.map((v) => truckRow(v, ft, days.length > 1)).join("")}</ul></details>`;
}
const store = (k) => read(k, false);
export const setTrucksOpen = (on) => write("truckOpen", on);

export const findTruck = (ft, id) => {
  const [t, date, from] = String(id).split("|");
  return ft?.visits?.find((v) => v.t === t && v.date === date && v.from === from);
};
// One truck's window: photos, what it serves, about it, this week's visits on campus, the address on a map.
export function truckHtml(v, ft, ctx) {
  const t = ft.trucks[v.t], p = ft.places[v.place], st = truckStatus(v), now = iso(new Date());
  const all = ft.visits.filter((x) => x.t === v.t && x.date >= now);
  const maps = (a) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
  const photos = (t.photos || []).slice(1);
  return `<div class="dhero truckhero">${truckImg(t, "himg")}</div>
    <div class="dhead">
      <div><h2 id="dishTitle">${esc(t.name)}</h2>
        <p class="sub">Food truck · ${esc(p.name)} · ${dateLabel(v.date)}, ${esc(v.from)}–${esc(v.to)}${st.open ? ` · <b class="soon">open now</b>` : ""}</p></div>
      ${t.logo ? `<img class="tlogo2 dishimg" src="${esc(t.logo)}" alt="" referrerpolicy="no-referrer">` : ""}
    </div>
    ${t.what || t.tags?.length ? `<p class="dprices">${t.what ? `<span class="mine">${esc(t.what)}</span>` : ""}${(t.tags || []).map((x) => `<span class="vtag">${x === "vegan" ? "vegan" : "vegi"} options</span>`).join("")}</p>` : ""}
    ${t.about ? `<p class="ddesc2">${esc(t.about)}</p>` : ""}
    <section><h3>Where</h3><p>${esc(v.where)} · <a href="${esc(maps(v.pos ? v.pos.join(",") : v.where))}" target="_blank" rel="noopener">Map</a></p>
      ${v.note ? `<p class="sub">“${esc(v.note)}”</p>` : ""}${v.sold ? `<p><b class="soldout">Sold out</b></p>` : ""}</section>
    <section><h3>On campus this week</h3><ul class="tvisits">${all.map((x) =>
      `<li${x === v ? ' class="this"' : ""}><b>${whenLabel(x.date)}</b> ${esc(x.from)}–${esc(x.to)} · ${esc(ft.places[x.place]?.name || "")}</li>`).join("")}</ul></section>
    ${photos.length ? `<section><h3>Photos</h3><div class="tphotos">${photos.map((u) => `<img class="dishimg" src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join("")}</div></section>` : ""}
    ${t.pay?.length || v.place === "irchel" ? `<section><h3>Pay with</h3><p>${esc([...new Set([...(t.pay || []), ...(v.place === "irchel" ? ["Lunch-Check (every truck at Irchel)"] : [])])].join(", "))}</p></section>` : ""}
    <p class="sub">Menu and prices: at the truck (the plan doesn’t publish them).</p>
    <p><a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.name)} plan on foodtrucks-schweiz.ch</a></p>`;
}

const FORK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 21V3c-2.2 0-4 2.5-4 6v5h4"/></svg>`;
const HEART = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`;
const SORT_DESC = { price: "cheapest first", price_desc: "highest price first", rating: "highest rated first", nearest: "nearest first" };
// A photo, or a plain tile with a fork when the mensa has none (or it fails to load, see app.js)
export const photo = (d, cls) => d.img
  ? `<img class="${cls} dishimg" src="${esc(d.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
  : `<span class="${cls} nophoto">${FORK}</span>`;
export const noPhoto = (cls, truck) => `<span class="${cls} nophoto">${truck ? TRUCK : FORK}</span>`;

// counter names: "Green", "Classic Pot Abend" as they come; "STREET" (all caps) as "Street"
const lineName = (l) => !l ? "" : l.charAt(0).toUpperCase() + (l === l.toUpperCase() ? l.slice(1).toLowerCase() : l.slice(1));
function vegTag(d) { return d.veg === 2 ? "vegan" : d.veg === 1 ? "vegi" : ""; }

function card(d, data, ctx) {
  const m = data.mensas[d.m], [, me] = myEntry(d.key), dist = mensaDist(m, ctx.pos);
  const id = `${esc(d.m)}|${esc(d.date)}|${esc(d.line)}|${esc(d.meal)}`;
  const badge = me?.r && me.r <= 2 ? `<span class="dbadge low">Didn’t like it</span>` : "";
  const where = [m.name, lineName(d.line), vegTag(d), dist != null ? `${walkMinutes(dist)} min` : ""].filter(Boolean).join(" · ");
  const favLabel = me?.fav ? "Remove from favourites" : "Add to favourites";
  return `<article class="dish${me?.fav ? " isfav" : ""}" data-dish="${id}">
    <div class="dphoto">${photo(d, "dimg")}${badge}<button type="button" class="cfav" data-dish-fav="${id}" aria-pressed="${!!me?.fav}" aria-label="${favLabel}" title="${favLabel}">${HEART}</button></div>
    <div class="dbody">
      <div class="dname"><button type="button" class="dopen">${esc(d.name)}</button></div>
      ${d.desc ? `<span class="ddesc">${esc(d.desc)}</span>` : ""}
      <span class="dwhere">${esc(where)}</span>
      <span class="dfoot"><span class="drate ${me?.r ? (me.r <= 2 ? "low" : "") : "none"}">${me?.r ? stars(me.r) : "☆ Rate"}</span><b class="dprice">${fmt(price(d, ctx.group))}${d.per ? `<small>/${d.per}</small>` : ""}</b></span>
    </div>
  </article>`;
}

function row(d, data, ctx, withDay) {
  const m = data.mensas[d.m], [, me] = myEntry(d.key);
  const sub = [withDay ? dayName(d.date) : "", m.name, d.meal === "dinner" ? "dinner" : "", vegTag(d)].filter(Boolean).join(" · ");
  return `<li><button type="button" class="drow" data-dish="${esc(d.m)}|${esc(d.date)}|${esc(d.line)}|${esc(d.meal)}">
    ${photo(d, "rimg")}
    <span class="rtext"><b>${me?.fav ? "♥ " : ""}${esc(d.name)}</b><small>${esc(sub)}</small></span>
    <span class="rside"><b>${fmt(price(d, ctx.group))}${d.per ? `<small>/${d.per}</small>` : ""}</b><span class="drate ${me?.r ? (me.r <= 2 ? "low" : "") : "none"}">${me?.r ? stars(me.r) : ""}</span></span>
  </button></li>`;
}

// The whole tab. ui: {view: "today"|"week"|"mine", sort, favOnly, meal, wday}; ctx: {group, pos, home, uni, campuses, vegi, vegan, q, history, trucks}
export function view(data, ui, ctx) {
  const seg = `<div class="mseg" role="group" aria-label="Menus">${[["today", "Today"], ["week", "This week"], ["mine", "My dishes"]].map(([v, l]) =>
    `<button type="button" data-mview="${v}" aria-pressed="${ui.view === v}">${l}</button>`).join("")}</div>`;
  if (!data) return seg + `<p class="empty">Loading menus…</p>`;
  if (!data.dishes?.length && !ctx.trucks?.visits?.length) return seg + `<p class="empty">No menus yet. They update a few times a day.</p>`;
  const uzhNote = "";
  const all = filtered(data, ui, ctx);
  const group = GROUPS[ctx.group].toLowerCase();

  const sortNote = SORT_DESC[ui.sort] || SORT_DESC.price;

  if (ui.view === "today") {
    const day = ui.day && data.dishes.some((d) => d.date === ui.day) ? ui.day : showDay(data), meal = ui.meal || autoMeal(data, day);
    const list = sortDishes(all.filter((d) => d.date === day && d.meal === meal), data, ui, ctx);
    const today = day === iso(new Date());
    const head = `<p class="mhead">${today ? (meal === "dinner" ? "Dinner today" : "Lunch today") : `${meal === "dinner" ? "Dinner" : "Lunch"} on ${dateLabel(day)}`} · ${list.length} dish${list.length === 1 ? "" : "es"} · CHF for ${group}s · ${sortNote}</p>`;
    const trucks = meal === "lunch" ? trucksToday(ctx.trucks, ui, ctx, day) : "";
    return seg + uzhNote + trucks + head + (list.length
      ? `<div class="dishes">${list.map((d) => card(d, data, ctx)).join("")}</div>`
      : `<p class="empty">${ui.favOnly ? "None of your ♥ dishes is on today." : "Nothing matches. Try removing a filter."}</p>`);
  }

  if (ui.view === "week") {
    // the week Today shows (at the weekend: the next one), from today on
    const mon = mondayOf(showDay(data)), now = iso(new Date());
    const week = [...new Set([...all.map((d) => d.date), ...truckVisits(ctx.trucks, ui, ctx).map((v) => v.date)])].sort().filter((d) => mondayOf(d) === mon && d >= now);
    const pick = week.includes(ui.wday) ? ui.wday : "all";
    const chips = `<div class="mdays" role="group" aria-label="Day">${[["all", "All"], ...week.map((d) => [d, dayName(d)])].map(([v, l]) =>
      `<button type="button" class="chip" data-mday="${v}" aria-pressed="${pick === v}">${l}</button>`).join("")}</div>`;
    const list = sortDishes(all.filter((d) => (pick === "all" ? week.includes(d.date) : d.date === pick)), data, ui, ctx);
    return seg + uzhNote + chips + trucksWeek(ctx.trucks, ui, ctx, pick === "all" ? week : [pick]) + `<p class="mhead">${list.length} dishes · CHF for ${group}s · ${sortNote}</p>`
      + (list.length ? `<ul class="drows">${list.map((d) => row(d, data, ctx, pick === "all")).join("")}</ul>` : `<p class="empty">Nothing matches. Try removing a filter.</p>`);
  }

  // My dishes: everything you rated or ♥, with when it's next on (this or next week) or when you last saw it
  const entries = Object.entries(mine()).sort(([, a], [, b]) => (b.fav - a.fav) || (b.r || 0) - (a.r || 0));
  if (!entries.length) return seg + `<p class="empty">Rate a dish or tap ♥ in its window, and it shows up here with when it’s on next.</p>`;
  const now = iso(new Date());
  const upcoming = (data.dishes || []).filter((d) => d.date >= now);
  const items = entries.map(([k, v]) => {
    const next = upcoming.find((d) => sameDish(d.key, k));
    const past = Array.isArray(ctx.history?.[k]) ? ctx.history[k].slice(-1)[0] : null;
    const when = next ? `On ${whenLabel(next.date)} at ${esc(data.mensas[next.m]?.name || "")}` : past ? `Last on ${dateLabel(past[0])}` : "Not on the menu these two weeks";
    return `<li><button type="button" class="drow"${next ? ` data-dish="${esc(next.m)}|${esc(next.date)}|${esc(next.line)}|${esc(next.meal)}"` : " disabled"}>
      ${next ? photo(next, "rimg") : noPhoto("rimg")}
      <span class="rtext"><b>${v.fav ? "♥ " : ""}${esc(v.name || k)}</b><small class="${next ? "soon" : ""}">${when}</small></span>
      <span class="rside"><span class="drate${v.r && v.r <= 2 ? " low" : ""}">${v.r ? stars(v.r) : ""}</span></span>
    </button></li>`;
  });
  return seg + `<ul class="drows">${items.join("")}</ul>`;
}

// One dish's window: photo, prices, your rating and ♥, the names it came under, how often it comes back.
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "the web"; } };
// FOOD2050's climate rating (UZH): its three colours, low / medium / high warming
const climateTag = (d) => d.climate ? `<span class="ctag ${esc(d.climate)}" title="Climate impact (FOOD2050)">climate: ${esc(d.climate)}</span>` : "";
const NUTRI = [["kcal", "Energy", "kcal"], ["protein", "Protein", "g"], ["carbs", "Carbohydrates", "g"], ["sugar", "of which sugar", "g"],
  ["fat", "Fat", "g"], ["fibre", "Fibre", "g"], ["salt", "Salt", "g"]];
// Ingredients, allergens (and traces) and nutrition per portion, where the mensa gives them
function factsHtml(d) {
  const parts = [];
  if (d.ingr) parts.push(`<section><h3>Ingredients</h3><p>${esc(d.ingr)}</p></section>`);
  if (d.allerg?.length || d.trace?.length) {
    parts.push(`<section><h3>Allergens</h3>${d.allerg?.length ? `<p class="allerg">${d.allerg.map((a) => `<span>${esc(a)}</span>`).join("")}</p>` : `<p class="sub">None declared.</p>`}
      ${d.trace?.length ? `<p class="sub">May contain traces of ${d.trace.map(esc).join(", ")}.</p>` : ""}
      <p class="sub">Ask at the counter if it matters: recipes can change on the day.</p></section>`);
  }
  const n = d.nutri;
  if (n?.kcal) {
    parts.push(`<section><h3>Nutrition <small>per portion${n.g ? `, ${n.g} g` : ""}</small></h3><table class="nutri">${NUTRI.filter(([k]) => n[k] != null)
      .map(([k, label, unit]) => `<tr><th scope="row">${label}</th><td>${k === "kcal" ? Math.round(n[k]) : n[k].toFixed(1)} ${unit}</td></tr>`).join("")}</table></section>`);
  }
  return parts.join("");
}

export function dishHtml(d, data, ctx) {
  const m = data.mensas[d.m], [k, me] = myEntry(d.key);
  const hist = Object.entries(ctx.history || {}).filter(([hk, v]) => hk !== "_v" && Array.isArray(v) && sameDish(hk, d.key));
  const seen = hist.flatMap(([, v]) => v).sort((a, b) => a[0].localeCompare(b[0]));
  const names = [...new Set([d.name, ...seen.map((e) => e[2])])];
  const others = hist.filter(([hk]) => hk !== d.key && hk !== k);
  const now = iso(new Date());
  const next = (data.dishes || []).filter((x) => x.date > d.date && x.date >= now && sameDish(x.key, d.key))[0];
  const times = new Set(seen.map((e) => e[0])).size;
  return `<div class="dhero">${photo(d, "himg")}</div>
    <div class="dhead">
      <div><h2 id="dishTitle">${esc(d.name)}</h2>
        <p class="sub">${esc(m.name)}${d.line ? ` · ${esc(lineName(d.line))}` : ""} · ${dateLabel(d.date)}, ${d.meal === "dinner" ? "dinner" : "lunch"} ${esc(m.hours)}</p></div>
      <button type="button" class="dfav" data-dfav aria-pressed="${!!me?.fav}" aria-label="Favourite dish">${me?.fav ? "♥" : "♡"}</button>
    </div>
    ${d.desc ? `<p class="ddesc2">${esc(d.desc)}</p>` : ""}
    <p class="dprices">${GROUPS.map((g, i) => d.p?.[i] != null ? `<span${i === ctx.group ? ' class="mine"' : ""}>${g} <b>${fmt(d.p[i])}</b>${d.per ? ` /${d.per}` : ""}</span>` : "").join("")}${vegTag(d) ? `<span class="vtag">${vegTag(d)}</span>` : ""}${climateTag(d)}${d.bal ? `<span class="btag">balanced</span>` : ""}</p>
    ${factsHtml(d)}
    <section><h3>Your rating</h3>
      <div class="dstars" role="group" aria-label="Your rating">${[1, 2, 3, 4, 5].map((n) =>
        `<button type="button" data-drate="${n}" aria-label="${n} star${n > 1 ? "s" : ""}" aria-pressed="${me?.r === n}">${n <= (me?.r || 0) ? "★" : "☆"}</button>`).join("")}</div>
      <p class="sub">${me?.r ? ["", "Didn’t like it", "Meh", "Fine", "Good", "Love it"][me.r] + (k !== d.key ? ` · from “${esc(me.name)}”` : "") : "Tap a star. It counts for this dish under other names too."}</p></section>
    <section><h3>When it’s on</h3>
      <p>${next ? `<b class="soon">Next: ${whenLabel(next.date)}</b> at ${esc(data.mensas[next.m]?.name || "")}` : "Not again in this or next week’s menus."}</p>
      ${times > 1 ? `<p class="sub">Served ${times} times, first on ${dateLabel(seen[0][0])}</p>` : `<p class="sub">First time on the menu since menus are kept (December 2026).</p>`}</section>
    ${names.length > 1 || others.length ? `<section><h3>Counted as the same dish</h3><ul class="snames">${names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>
      ${others.map(([hk, v]) => `<p class="sub">“${esc(v.slice(-1)[0][2])}” <button type="button" class="linkbtn" data-split="${esc(hk)}">Not the same</button></p>`).join("")}</section>` : ""}
    <p><a href="${esc(m.link)}" target="_blank" rel="noopener">${esc(m.name)} on ${esc(hostOf(m.link))}</a></p>`;
}

export const findDish = (data, id) => {
  const [m, date, line, meal] = id.split("|");
  return data?.dishes?.find((d) => d.m === m && d.date === date && d.line === line && d.meal === meal);
};
