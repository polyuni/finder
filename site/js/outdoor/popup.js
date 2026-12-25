// What a tap on a pin of "Outside" shows, in the shared popup. No state of its own: main.js gives it the point and the app.
import { listText, t } from "../i18n.js";
import { ageText, isLive, linkOf } from "./sharing.js";

const SOURCES = {
  city: ["https://data.stadt-zuerich.ch", t("outside.city")], osm: ["https://www.openstreetmap.org/copyright", "OpenStreetMap"],
  share: ["https://sharedmobility.ch", "sharedmobility.ch"],
};
const sourceOf = (p) => (p.kind === "share" ? SOURCES.share : p.osm ? SOURCES.osm : SOURCES.city);

const typeName = (type) => t(`outside.type.${type}`);
export const titleOf = (p) => {
  if (p.kind === "velo") return t("outside.velo");
  if (p.kind === "water") return p.drink ? t("outside.drinking") : t("outside.fountain");
  return p.station ? p.name || t("outside.station", { name: p.provider }) : listText(p.types.map(typeName), "disjunction");
};
// The number that matters, in a few words; "" if it isn't known
export const shortOf = (p, now) => {
  if (p.kind === "velo") return p.n ? t("outside.spaces", { n: p.n }) : "";
  if (p.kind === "water") return "";
  if (!isLive(p, now)) return t("outside.notLive");
  return p.bikes == null ? "" : t("outside.nFree", { n: p.bikes });
};

function facts(p, now) {
  if (p.kind === "velo") return [
    ["bike", p.n ? t("outside.spaces", { n: p.n }) : t("outside.noNumber"), p.moto ? t("outside.moto") : ""],
    p.roof != null && ["house", p.roof ? t("outside.covered") : t("outside.notCovered")],
    p.fee != null && ["coin", p.fee ? t("outside.paid") : t("outside.freeOfCharge")],
  ];
  if (p.kind === "water") return [["drop", p.drink == null ? t("outside.drinkUnknown") : p.drink ? t("outside.drinking") : t("outside.notDrinking"), p.name]];
  if (p.gone) return [["alert", t("outside.gone"), t("outside.goneText")]];
  if (!isLive(p, now)) return [["alert", t("outside.notLive"), t("outside.lastData", { ago: ageText(p.at, now) })]];
  // what a station has: "bike" for all kinds of them, "e-scooter" if there is nothing else
  const what = p.types.length === 1 ? p.types[0] : p.types.includes("EScooter") ? "vehicle" : "Bike";
  return [
    p.station && [p.icon || "bike", p.bikes == null ? t("outside.numberUnknown") : t(`outside.free.${what}`, { n: p.bikes }), p.types.length > 1 ? p.types.map(typeName).join(", ") : ""],
    ["live", t("outside.updated", { ago: ageText(p.at, now) }), t("outside.canBeGone")],
  ];
}

// app: esc, ic, now(), away(pos) → { long }, from() → "HG" or "where you are", route(pos) → address, phone: "ios", "android" or ""
export function bodyHtml(p, app) {
  const { esc, ic } = app, far = app.away(p.pos), [url, source] = sourceOf(p);
  const row = ([icon, title, small]) => `<li><span class="sic gr">${ic(icon)}</span><div><b>${esc(title)}</b>${small ? `<small>${esc(small)}</small>` : ""}</div></li>`;
  const rows = [...facts(p, app.now()), far.long && ["walk", far.long, t("outside.from", { where: app.from() })]].filter(Boolean).map(row).join("");
  const under = p.kind !== "share" ? "" : !p.station ? t("outside.freeToTake", { name: p.provider }) : p.name ? p.provider : ""; // else the title has it
  return `<div class="pdh"><h2 id="st" tabindex="-1">${esc(titleOf(p))}</h2></div>${under ? `<p class="xs">${esc(under)}</p>` : ""}
    <ul class="gk">${rows}</ul><p class="xs">${t("outside.source", { link: `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(source)}</a>` })}</p>`;
}
export function popupHtml(id, p, app) {
  const { esc, ic } = app, link = p.kind === "share" ? linkOf(p, app.phone) : "";
  const provider = link ? `<a class="btn main" href="${esc(link)}" target="_blank" rel="noopener">${ic("globe")}${t("outside.open", { name: esc(p.provider) })}</a>` : "";
  return `<div class="pd outp" data-out="${id}">${bodyHtml(p, app)}</div>
    <div class="pfoot">${provider}<a class="btn dir" href="${esc(app.route(p.pos))}" target="_blank" rel="noopener">${ic("go")}${t("outside.route")}</a></div>`;
}
// Several that stand too close together to tell apart on the map
export function listHtml(items, app) {
  const { esc, ic } = app, now = app.now();
  const row = ({ id, p }) => `<li><a class="outrow" href="#map-out-${id}"><span class="sic gr">${ic(p.icon)}</span><span class="st"><b>${esc(titleOf(p))}</b><small>${esc([p.kind === "share" ? p.provider : "", shortOf(p, now)].filter(Boolean).join(" · ") || app.away(p.pos).long)}</small></span>${ic("go")}</a></li>`;
  return `<h3>${t("outside.things", { n: items.length })}</h3><ul class="outlist">${items.map(row).join("")}</ul>`;
}
