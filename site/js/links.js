// The addresses people share. A link names what it is about ("#place=hg-g-14-1"), never its position in a list: another day the list
// is a different one, and the link would open something else. Links with numbers ("#place-12") are only for inside the page, and
// still work. Food trucks ("#truck-pita-s") and buildings ("#bld-HG", "#map-study-HG") always had a name.
// Nothing here needs a page, so scripts/test_share.mjs can try all of it.

// The only place that knows where the site is: wherever it is open now, without test mode and the like
export const siteAddress = (at = location) => at.origin + at.pathname.replace(/[^/]*$/, "");

// "Älplermagronen, HG G 14.1" → "alplermagronen-hg-g-14-1": letters that no app cuts off a link, changes or encodes twice
export const slug = (text) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const named = (kind, ...parts) => (parts.every(Boolean) ? `${kind}=${parts.join("/")}` : "");

/* ---- What is linked → its address. s, r, m, d: as app.js has them in D ---- */
export const placeLink = (s) => named("place", slug(s.t));
export const roomLink = (r) => named("room", slug(r.title));
// The id says lunch or dinner too: the link to a mensa is for both
export const mensaLink = (m) => named("mensa", slug(m.id.replace(/:(lunch|dinner)$/, "")));
// The mensa, the day and the dish; the counter too, if two of them have the same dish that day
export const dishLink = (d, m, date, all = []) => {
  const twice = all.some((o) => o !== d && o.m === d.m && o.i === d.i && slug(o.n) === slug(d.n)) && slug(d.l);
  return named("dish", slug(m.id), date, slug(d.n), ...(twice ? [twice] : []));
};

/* ---- And back ---- */
// { kind, id } of a shared link, for a dish { kind, id: of the mensa, date, dish, line }. What makes no sense is "" in it, and null is for
// every other address
export function readLink(hash) {
  let text = hash; try { text = decodeURIComponent(hash); } catch { /* cut off in the middle: what is there has to do */ }
  const [, kind, rest] = text.toLowerCase().match(/^#(place|room|mensa|dish)=(.*)$/s) || []; if (!kind) return null;
  const [id, ...more] = rest.split(/[&?]/)[0].split("/").map((part) => slug(part.slice(0, 120)));
  if (kind !== "dish") return { kind, id };
  const [date = "", dish = "", line = ""] = more, isDay = /^\d{4}-\d\d-\d\d$/.test(date) && !isNaN(new Date(`${date}T12:00`));
  return { kind, id, date: isDay ? date : "", dish, line };
}
// The only one of a list with this name, else null: rather nothing than the wrong one
const only = (list, fits) => { const found = list.filter(fits); return found.length === 1 ? found[0] : null; };
export const placeOf = (link, spaces) => only(spaces, (s) => slug(s.t) === link.id);
export const roomOf = (link, rooms) => only(rooms, (r) => slug(r.title) === link.id);
// The mensa at this meal if it serves it, else at the other one. A dish's link has the meal in it
export function mensaOf(link, mensas, meal) {
  const id = link.id.replace(/-(lunch|dinner)$/, ""), found = link.id && mensas.filter((m) => slug(m.id.replace(/:(lunch|dinner)$/, "")) === id);
  return (found && (found.find((m) => slug(m.id) === link.id) || found.find((m) => m.meal === meal) || found[0])) || null;
}
// dishes: of all days shown; day: which of them it is
export function dishOf(link, dishes, m, day) {
  const same = m && link.dish ? dishes.filter((d) => d.m === m.i && d.i === day && slug(d.n) === link.dish) : [];
  return (link.line ? same.find((d) => slug(d.l) === link.line) : same[0]) || null;
}
// "alplermagronen-mit-apfelmus" for people, when nobody knows the dish any more. Plain letters and numbers only
export const wordsOf = (name) => (name.charAt(0).toUpperCase() + name.slice(1)).replaceAll("-", " ").slice(0, 60).trim();
