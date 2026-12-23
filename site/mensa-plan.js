// What the mensas serve on a day, and when: from data/menus.json (this week and next, scripts/fetch_menus.py) and, before that,
// data/menu_history.json. For a day whose week has no menus yet the menu of the last normal week stands in: a prediction.
// No DOM, no clock. Tested by scripts/test_logic.mjs.
//
// A prediction is only shown where the mensa would really serve it. It never opens a mensa: the hours don't look at it.

const noon = (date) => new Date(`${date}T12:00Z`);
export const plus = (date, n) => { const d = noon(date); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = (date) => (noon(date).getUTCDay() + 6) % 7; // 0 to 6, Monday first
export const monday = (date) => plus(date, -weekday(date));
const minutes = (t) => { const [h, m] = t.split(/[:.]/); return h * 60 + +m; };
// "11:15–13:30" → [675, 810]
export const span = (text) => { const t = String(text || "").match(/\d{1,2}[:.]\d\d/g); return t?.length === 2 ? t.map(minutes) : null; };
const clip = ([a, b], [from, to]) => (Math.max(a, from) < Math.min(b, to) ? [Math.max(a, from), Math.min(b, to)] : null);
const within = (ranges, date) => (ranges || []).find(([from, to]) => from <= date && date <= to);
const byDate = (list) => { const out = {}; for (const d of list) (out[d.date] ??= []).push(d); return out; };

// The history as dishes of their day. byKey: the same dish in the menus of these weeks, with its photo and price
function historyByDate(history, byKey) {
  const all = Object.entries(history || {}).filter(([, seen]) => Array.isArray(seen));
  return byDate(all.flatMap(([key, seen]) => seen.map(([date, m, name]) => ({
    ...(byKey.get(key) || { name, key, p: null, veg: 0 }), m, date, meal: m.endsWith(":dinner") ? "dinner" : "lunch",
  }))));
}

/* menus, history: the two files. today: "2026-12-24".
   closed(place, date): the closure of a place { b, uni, own }, or null; opening(place, date): a line that opens it (openingOn in logic.js)
   normal(date): no university is closed on it, so it says something about other days
   → hours(id, date), until(id, date), shut(id, date), menu(date), isOut(id, date): its menus of that week are published; id: a mensa's in menus.json, "eth:9:lunch" (one meal of one mensa) */
export function mensaPlan({ menus, history, today, closed, opening, normal }) {
  const mensas = menus?.mensas || {}, dishes = menus?.dishes || [], on = byDate(dishes);
  const before = historyByDate(history, new Map([...dishes].reverse().map((d) => [d.key, d])));
  const uniOf = (id) => mensas[id]?.uni, hasMenu = (id, date) => !!on[date]?.some((d) => d.m === id);

  // Only a menu or hours published for that very day keep a mensa open while its whole university is closed
  const official = (id, date) => mensas[id].official?.includes(date) ?? hasMenu(id, date);
  const place = (id, date) => ({ b: mensas[id].building, uni: uniOf(id), own: official(id, date) });
  const closureOn = (id, date) => closed(place(id, date), date);

  // The weeks that a university has its menus out for. A standing plan, the same all year, isn't one of them
  const out = new Set();
  for (const id of Object.keys(mensas)) {
    for (const date of mensas[id].official || dishes.filter((d) => d.m === id).map((d) => d.date)) out.add(`${uniOf(id)} ${monday(date)}`);
  }
  const isOut = (id, date) => out.has(`${uniOf(id)} ${monday(date)}`);

  // On which days of the week a mensa served this meal lately; without a history nobody knows
  const served = new Set([...Object.entries(on), ...Object.entries(before)]
    .flatMap(([date, L]) => (normal(date) ? L.map((d) => `${d.m} ${weekday(date)}`) : [])));
  const usually = (id, date) => (weekday(date) < 5 && !within(mensas[id].off, date) && (!history || served.has(`${id} ${weekday(date)}`))
    ? span(mensas[id].hours) : null);

  // When it serves this meal on a date, [from, to] in minutes, or null: closed, or not on that day
  function hours(id, date) {
    if (closureOn(id, date)) return null;
    const { days } = mensas[id], usual = span(mensas[id].hours);
    const planned = !days || (!isOut(id, date) && !days[date]) ? usually(id, date) : span(days[date]) || (hasMenu(id, date) ? usual : null);
    const line = opening(place(id, date), date)?.hours;
    return line ? clip(planned || usual || line, line) : planned;
  }
  // The last day before it serves this meal again, or null if nobody knows yet
  function until(id, date) {
    let last = null;
    for (let day = date, i = 0; i < 40; i++, day = plus(day, 1)) {
      const end = closureOn(id, day)?.to || within(mensas[id].off, day)?.[1];
      if (end) last = day = end;
      else if (!isOut(id, day)) return last;
      else if (hours(id, day)) return plus(day, -1);
    }
    return last;
  }
  // Closed on a date: { to, opens, reopen, why } as closureOn in logic.js, or null
  function shut(id, date) {
    if (hours(id, date)) return null;
    const c = closureOn(id, date), to = until(id, date);
    return c && (!to || to <= c.to) ? c : { to, opens: to && plus(to, 1), reopen: null, why: "" };
  }

  // The menu of a date: { list: [dish], predicted }. What is published always shows, but a standing plan doesn't on a holiday
  function menu(date) {
    const known = on[date] || (date < today ? before[date] : null);
    if (known) return { list: known.filter((d) => mensas[d.m] && !closureOn(d.m, date)), predicted: false };
    const days = [...new Set([...Object.keys(on), ...Object.keys(before)])].filter((d) => d < date && weekday(d) === weekday(date));
    const from = date < today ? null : days.sort((a, b) => normal(a) - normal(b) || a.localeCompare(b)).pop();
    if (!from) return { list: [], predicted: false };
    const again = (before[from] || []).filter((d) => !on[from]?.some((x) => x.m === d.m && x.key === d.key));
    const list = [...(on[from] || []), ...again].filter((d) => mensas[d.m] && !isOut(d.m, date) && hours(d.m, date));
    return { list: list.map((d) => ({ ...d, date })), predicted: true };
  }
  // The dates a mensa has a dish on its menu, past ones and published ones. same(key): is it that dish
  function dates(id, same) {
    const has = (L) => L.some((d) => d.m === id && same(d.key));
    const known = [...Object.entries(before), ...Object.entries(on)].filter(([, L]) => has(L)).map(([date]) => date);
    return [...new Set(known)].filter((date) => (date < today ? !closureOn(id, date) : hours(id, date))).sort();
  }
  // Does it serve this meal at all in the week of a Monday?
  const opens = (id, week) => [0, 1, 2, 3, 4].some((i) => hours(id, plus(week, i)));
  const since = Object.keys(before).sort()[0] || null; // the first day of the history
  return { hours, until, shut, menu, isOut, dates, opens, since };
}
