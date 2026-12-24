// The tiles of the owner's page: from the numbers (dashboard-numbers.js) to HTML. Names that come from the service (places, errors, files)
// are made up of what strangers may have sent: everything goes through esc().
import { esc, ic } from "../logic.js";
import { bars, dayText, ring, spark, strip, whole } from "./dashboard-charts.js";

const PAGE_NAMES = { home: "Home", study: "Study places", rooms: "Classrooms", mensa: "Mensa", map: "Map", trends: "Trends", predict: "Prediction", saved: "Saved" };
const DEVICE_NAMES = { phone: "Phone", desktop: "Computer", tablet: "Tablet" };
const REPORTS = { closed: "Closed", full: "Full", wifi: "No Wi-Fi", power: "No power", noise: "Too noisy", other: "Something else is broken", locked: "Room was locked" };
const NOT_SET_UP = "Not set up: run sync/schema.sql again in the Console of the database.";
const NO_CHECKS = "Not set up: the Worker needs the cron trigger */10 * * * *, or it hasn’t run yet.";
const NO_NUMBERS = "No numbers yet: they come with the first visitors.";

const name = (of, key) => esc(Object.hasOwn(of, key) ? of[key] : key), place = (key) => esc(key.replace(/^(space|room):/, ""));
const plural = (n, one, many) => `${whole(n)} ${n === 1 ? one : many}`;
export const minutes = (m) => (m === null ? "unknown" : m < 100 ? `${Math.round(m)} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`);
const lowAndHigh = (list) => `per day: at least ${whole(Math.min(...list))}, at most ${whole(Math.max(...list))}, today ${whole(list.at(-1))}`;

/* ---- The change against the time before. good: "up", "down", or "" when it is neither good nor bad ---- */
function delta(change, good, days, unit = "%") {
  if (change === null) return '<p class="delta"><span class="none">No comparison yet</span></p>';
  const way = Math.sign(change), tone = !way || !good ? "" : (way > 0) === (good === "up") ? "up" : "bad";
  const text = way ? `<span aria-hidden="true">${way > 0 ? "▲" : "▼"}</span> <span class="vh">${way > 0 ? "up" : "down"}</span> ${Math.abs(change).toLocaleString("en")}${unit}` : "No change";
  return `<p class="delta"><span class="${tone}">${text}</span> <small>vs. the ${days} days before</small></p>`;
}
const tile = (title, body, size = "") => `<section class="panel tile ${size}"><h2>${title}</h2>${body}</section>`;
const empty = (text) => `<p class="empty">${text}</p>`;
const figure = (n) => `<p class="figure">${n}</p>`;

/* ---- Small tiles: a number, the change, a line ---- */
function countTile(title, x, { good, days, more = "" }) {
  if (!x) return tile(title, figure("–") + empty(NOT_SET_UP));
  return tile(title, `${figure(whole(x.total))}${delta(x.change, good, days)}${spark(x.list, `${title}, ${lowAndHigh(x.list)}`)}${more ? `<p class="note">${more}</p>` : ""}`);
}
// Rounded down: 100% only if there was no failure at all
const percent = (share) => `${(Math.floor(share * 100) / 100).toLocaleString("en")}%`;
const STATES = { good: "Up", slow: "Up, but slow", failed: "Down" };
function lastCheck({ at, state }, now) {
  const ago = Math.max(0, Math.round((now - at) / 60e3)), old = ago > 30;
  return `<p class="note state ${old || state === "failed" ? "bad" : ""}">${old ? `${ic("alert")}No check for ${minutes(ago)}` : `${state === "failed" ? ic("alert") : ic("check")}${name(STATES, state)}, checked ${ago ? `${minutes(ago)} ago` : "just now"}`}</p>`;
}
function uptimeTile(check, days, now) {
  if (!check || check.share === null) return tile("Uptime", figure("–") + empty(NO_CHECKS));
  const bad = check.days.filter((d) => d?.failed).length, label = `Uptime per day: ${plural(bad, "day", "days")} with a failed check, ${plural(check.days.filter((d) => d && !d.failed).length, "day", "days")} without`;
  return tile("Uptime", `${figure(percent(check.share))}${delta(check.points, "up", days, " points")}${strip(check.days, label)}
    ${check.last ? lastCheck(check.last, now) : ""}<p class="note">${plural(check.failed, "failed check", "failed checks")}, ${whole(check.slow)} slow</p>`);
}
function ageTile(check, days) {
  if (!check || check.age.average === null) return tile("Age of the data", figure("–") + empty(NO_CHECKS));
  const { average, most, list, change } = check.age, now = check.last?.age ?? null, known = list.filter((x) => x !== null);
  return tile("Age of the data", `${figure(minutes(now))}${delta(change, "down", days)}${spark(list, `Age of the data per day, on average ${minutes(Math.min(...known))} to ${minutes(Math.max(...known))}`)}
    ${now > 60 ? `<p class="note state bad">${ic("alert")}The data stands still</p>` : ""}<p class="note">On average ${minutes(average)}, at most ${minutes(most)}</p>`);
}
const stars = (what, x) => (x ? `<span class="avg">${ic("star")}<b>${x.stars.toFixed(1)}</b> ${what} (${whole(x.votes)})</span>` : "");

/* ---- Large tiles ---- */
function linesTile(n) {
  if (!n.visitors) return tile("Visitors and views per day", empty(NOT_SET_UP), "wide3");
  const rows = n.days.map((d, i) => `<tr><th scope="row">${dayText(d)}</th><td>${whole(n.visitors.list[i])}</td><td>${whole(n.views.list[i])}</td></tr>`).reverse().join("");
  return tile("Visitors and views per day", `<p class="keys"><span><i class="c1"></i>Visitors</span><span><i class="c2"></i>Views</span></p>
    ${n.views.total ? "" : empty(NO_NUMBERS)}<div id="lines" class="lines" role="group" tabindex="0" aria-label="Chart of visitors and views. The arrow keys go from day to day."></div>
    <details><summary>As a table</summary><div class="scroll" tabindex="0" role="group" aria-label="Visitors and views per day, as a table"><table><thead><tr><th scope="col">Day</th><th scope="col">Visitors</th><th scope="col">Views</th></tr></thead><tbody>${rows}</tbody></table></div></details>`, "wide3");
}
function devicesTile(d) {
  if (!d) return tile("Devices", empty(NOT_SET_UP));
  if (!d.all) return tile("Devices", empty(NO_NUMBERS));
  const part = (n) => `${Math.round(n / d.all * 100)}%`, list = d.kinds.map(([kind, n], i) => [DEVICE_NAMES[kind], n, `c${[1, 3, 4][i]}`]);
  return tile("Devices", `${ring(list, list.map(([k, n]) => `${k}: ${part(n)}`).join(", "), [whole(d.all), d.all === 1 ? "visitor" : "visitors"])}
    <ul class="legend">${list.map(([k, n, cls]) => `<li><i class="${cls}"></i>${k}<b>${part(n)}</b></li>`).join("")}</ul><p class="note">${part(d.app)} used the app on the home screen</p>`);
}
const pagesTile = (list) => tile("Pages", list?.length ? bars(list.map(([k, n]) => [PAGE_NAMES[k] ?? k, n])) : empty(list ? NO_NUMBERS : NOT_SET_UP), "wide2");
const topTile = (list) => tile("Top 5: most rated study places", list?.length
  ? `<ol class="top">${list.map((p) => `<li><span class="nm">${place(p.place)}</span><span class="avg">${ic("star")}<b>${p.stars.toFixed(1)}</b></span><small>${plural(p.votes, "rating", "ratings")}</small></li>`).join("")}</ol>` : empty(list ? "No study place has been rated yet." : NOT_SET_UP));
const reportsTile = (list) => tile("Reports today", list?.length
  ? `<ul class="rows">${list.map((r) => `<li><b>${place(r.place)}</b><span>${name(REPORTS, r.kind)}</span><small>${plural(r.people, "person", "people")}</small></li>`).join("")}</ul>` : empty(list ? "Nobody has reported anything today." : NOT_SET_UP));
const errorsTile = (list) => tile("Newest errors", list?.length
  ? `<ul class="rows errors">${list.map((e) => `<li><code>${esc(e.name)}</code><small>${plural(e.n, "visit", "visits")}, last on ${dayText(e.last)}</small></li>`).join("")}</ul>` : empty(list ? "No errors in these days." : NOT_SET_UP), "wide3");
const filesTile = (list) => tile("Couldn’t be loaded", list?.length ? bars(list.slice(0, 8)) : empty(list ? "Everything could be loaded." : NOT_SET_UP));

export function board(n, now) {
  const days = n.span, today = (x) => (x ? `Today ${whole(x.list.at(-1))}` : "");
  return [
    countTile("Visitors", n.visitors, { good: "up", days, more: `${today(n.visitors)}. A browser counts once a day` }),
    countTile("Page views", n.views, { good: "up", days, more: today(n.views) }),
    uptimeTile(n.check, days, now), ageTile(n.check, days), linesTile(n), devicesTile(n.devices),
    countTile("Errors", n.errors, { good: "down", days }), countTile("Failed requests", n.failed, { good: "down", days }),
    countTile("Ratings", n.ratings, { good: "", days, more: [stars("dishes", n.dishes), stars("study places", n.places)].filter(Boolean).join(" ") || "On average: nothing yet" }),
    countTile("Reports", n.reports, { good: "", days, more: today(n.reports) }),
    pagesTile(n.pages), topTile(n.top), reportsTile(n.today_reports), errorsTile(n.newest), filesTile(n.files),
  ].join("");
}
