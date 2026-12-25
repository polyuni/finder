// The weather on the map, joined to the "Outside" button (.wxout in style.css). On a desktop: a piece of sky with what was measured and a
// picture, over the edge of a hill. On a phone: a button with an icon and the degrees, and a bubble that says it in words.
// Both are there, style.css shows one of them.
import { keepFocus } from "../focus.js";
import { esc, ic } from "../logic.js";
import { weatherShort, weatherTemp, weatherWord } from "../weather.js";
import { t } from "./i18n.js";

// The icon on a phone and the sky on a desktop. Anything else is the night: nobody can tell clear from cloudy then
const LOOKS = {
  clear: ["sun", "clear"], cloudy: ["cloud", "cloudy"], fog: ["cloud", "cloudy"],
  rain: ["rain", "rain"], heavy_rain: ["rain", "rain"], snow: ["flake", "snow"],
};
const NIGHT = ["moon", "night"];

/* ---- The pictures in the sky, 62 × 36, each moved so that its real middle is in the middle ---- */
const shape = (d, color, place) => `<path d="${d}" transform="${place}" style="fill:var(${color})"/>`;
const cloud = (place, color = "--wx-cloud") => shape("M8 22h26a8 8 0 0 0 .8-16A12 12 0 0 0 12 8.6 7 7 0 0 0 8 22Z", color, place);
const moon = (place) => shape("M56 21A13 13 0 0 1 40 5a13 13 0 1 0 16 16Z", "--wx-moon", place);
const dots = (r, color, spots) => spots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" style="fill:var(${color})"/>`).join("");
const DROPS = '<path class="drops" d="M22 23l-3 7M33 23l-3 7M44 23l-3 7"/>';
const BIG = "translate(12 -2) scale(.95)";
const PICTURES = {
  cloudy: ["-1.1 5.36", cloud("translate(24 0) scale(.85)") + cloud("translate(2 12) scale(.65)", "--wx-cloud-2")],
  clear: ["1.62 2.27", dots(10.5, "--wx-sun", [[40, 14]]) + cloud("translate(6 13) scale(.68)")],
  rain: ["-2.72 4.57", cloud(BIG) + DROPS],
  snow: ["1.96 3.97", cloud(BIG) + dots(2.2, "--wx-flake", [[19, 26], [30, 29], [42, 25], [8, 17]])],
  night: ["-2 .24", moon("translate(-10 0)") + dots(1.5, "--wx-flake", [[10, 8], [16, 24], [56, 7]])],
};
const picture = (sky) => {
  const [middle, parts] = PICTURES[sky];
  return `<svg class="wxpic" width="62" height="36" viewBox="0 0 62 36" aria-hidden="true"><g transform="translate(${middle})">${parts}</g></svg>`;
};
const HILL = '<svg class="hill" width="34" height="48" viewBox="0 0 34 48" aria-hidden="true"><path d="M34 0H31C17 7 23 24 13 33C8 38 4 43 0 48H34Z"/></svg>';

/* ---- What was measured. The temperature or the word can be missing ---- */
const skyHtml = (sky, temp, word, time) => {
  const first = temp || word, rest = [temp && word, time].filter(Boolean).join(" · ");
  return `<div class="sky">${first ? `<b>${first}</b>` : ""}<span>${rest}</span>${picture(sky)}</div>${HILL}`;
};
const phoneHtml = (icon, w, word, time) => {
  const measured = t("map.measuredAt", { time }), label = [word, weatherTemp(w), measured].filter(Boolean).join(", "), short = weatherShort(w);
  return `<button type="button" class="wxtap" data-act="wxsay" data-k="wxsay" data-icon="${icon}" aria-expanded="false" aria-label="${esc(label)}">${ic(icon)}${short ? `<span>${short}</span>` : ""}</button>
    <div class="wxsay" hidden>${word ? `<b>${esc(word)}</b>` : ""}<span>${esc(measured)}</span></div>`;
};

/* ---- The bubble on a phone ---- */
const button = () => document.querySelector("#wxbox .wxtap");
const isOpen = () => button()?.getAttribute("aria-expanded") === "true";
export function sayWeather(open = !isOpen()) {
  const tap = button(); if (!tap || open === isOpen()) return;
  tap.setAttribute("aria-expanded", open);
  tap.nextElementSibling.hidden = !open;
}
const elsewhere = (e) => { if (!e.target.closest?.("#wxbox .wxtap")) sayWeather(false); };

// Draws what was measured (null: nothing is shown) at a time like "11:20". Says whether anything is different now.
// An open bubble stays open and the button keeps the focus
const drawn = new WeakMap();
export function drawWeather(box, w, time) {
  const [icon, sky] = LOOKS[w?.sky] || NIGHT, word = w && weatherWord(w);
  const html = w ? skyHtml(sky, weatherTemp(w), esc(word), time) + phoneHtml(icon, w, word, time) : "";
  if (drawn.get(box) === html) return false;
  const open = isOpen();
  box.hidden = !w; box.dataset.sky = sky;
  keepFocus(box, () => { box.innerHTML = html; });
  if (open) sayWeather(true);
  drawn.set(box, html);
  return true;
}

if (globalThis.document) {
  document.addEventListener("pointerdown", elsewhere, true);
  document.addEventListener("click", elsewhere, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") sayWeather(false); });
}
