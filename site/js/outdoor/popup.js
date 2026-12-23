// What a tap on a pin of "Outside" shows, in the shared popup. No state of its own: main.js gives it the point and the app.
import { ageText, isLive, linkOf } from "./sharing.js";

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SOURCES = {
  city: ["https://data.stadt-zuerich.ch", "City of Zurich"], osm: ["https://www.openstreetmap.org/copyright", "OpenStreetMap"],
  share: ["https://sharedmobility.ch", "sharedmobility.ch"],
};
const sourceOf = (p) => (p.kind === "share" ? SOURCES.share : p.osm ? SOURCES.osm : SOURCES.city);

export const titleOf = (p) => {
  if (p.kind === "velo") return "Velo parking";
  if (p.kind === "water") return p.drink ? "Drinking water" : "Fountain";
  return p.station ? p.name || `${p.provider} station` : p.types.join(" or ");
};
// The number that matters, in a few words; "" if it isn't known
export const shortOf = (p, now) => {
  if (p.kind === "velo") return p.n ? plural(p.n, "place") : "";
  if (p.kind === "water") return "";
  if (!isLive(p, now)) return "Not live";
  return p.bikes == null ? "" : `${p.bikes} free`;
};

function facts(p, now) {
  if (p.kind === "velo") return [
    ["bike", p.n ? plural(p.n, "place") : "Number of places not known", p.moto ? "Motorbikes may park here too" : ""],
    p.roof != null && ["house", p.roof ? "Covered" : "Not covered"],
    p.fee != null && ["coin", p.fee ? "Paid" : "Free of charge"],
  ];
  if (p.kind === "water") return [["drop", p.drink ? "Drinking water" : "Not known whether you can drink it", p.name]];
  if (p.gone) return [["alert", "Not in the newest data", "Somebody may have taken it"]];
  if (!isLive(p, now)) return [["alert", "Not live", `Last data ${ageText(p.at, now)}, so no numbers`]];
  // what a station has: "bike" for all kinds of them, "e-scooter" if there is nothing else
  const [one] = p.types, what = p.types.length === 1 ? one[0].toLowerCase() + one.slice(1) : p.types.includes("E-scooter") ? "vehicle" : "bike";
  return [
    p.station && [p.icon || "bike", p.bikes == null ? "Number not known" : `${plural(p.bikes, what)} free`, p.types.length > 1 ? p.types.join(", ") : ""],
    ["live", `Updated ${ageText(p.at, now)}`, "Can be gone when you get there"],
  ];
}

// app: esc, ic, now(), away(pos) → { long }, from() → "HG" or "where you are", route(pos) → address, phone: "ios", "android" or ""
export function bodyHtml(p, app) {
  const { esc, ic } = app, far = app.away(p.pos), [url, source] = sourceOf(p);
  const row = ([icon, title, small]) => `<li><span class="sic gr">${ic(icon)}</span><div><b>${esc(title)}</b>${small ? `<small>${esc(small)}</small>` : ""}</div></li>`;
  const rows = [...facts(p, app.now()), ["walk", far.long, `From ${app.from()}`]].filter(Boolean).map(row).join("");
  const under = p.kind !== "share" ? "" : !p.station ? `${p.provider}, free to take` : p.name ? p.provider : ""; // else the title has it
  return `<div class="pdh"><h2 id="st" tabindex="-1">${esc(titleOf(p))}</h2></div>${under ? `<p class="xs">${esc(under)}</p>` : ""}
    <ul class="gk">${rows}</ul><p class="xs">Source: <a href="${esc(url)}" target="_blank" rel="noopener">${esc(source)}</a></p>`;
}
export function popupHtml(id, p, app) {
  const { esc, ic } = app, link = p.kind === "share" ? linkOf(p, app.phone) : "";
  const provider = link ? `<a class="btn main" href="${esc(link)}" target="_blank" rel="noopener">${ic("globe")}Open ${esc(p.provider)}</a>` : "";
  return `<div class="pd outp" data-out="${id}">${bodyHtml(p, app)}</div>
    <div class="pfoot">${provider}<a class="btn dir" href="${esc(app.route(p.pos))}" target="_blank" rel="noopener">${ic("go")}Route</a></div>`;
}
// Several that stand too close together to tell apart on the map
export function listHtml(items, app) {
  const { esc, ic } = app, now = app.now();
  const row = ({ id, p }) => `<li><a class="outrow" href="#map-out-${id}"><span class="sic gr">${ic(p.icon)}</span><span class="st"><b>${esc(titleOf(p))}</b><small>${esc([p.kind === "share" ? p.provider : "", shortOf(p, now)].filter(Boolean).join(" · ") || app.away(p.pos).long)}</small></span>${ic("go")}</a></li>`;
  return `<h3>${plural(items.length, "thing")} here</h3><ul class="outlist">${items.map(row).join("")}</ul>`;
}
