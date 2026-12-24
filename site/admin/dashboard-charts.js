// The charts of the owner's page: SVG written by hand, no library. Each has its numbers as text too: in its label, in the tooltip (also
// with the arrow keys) and in a table below it. Colors are classes (dashboard.css), never written here: the page's security policy
// allows no style in the HTML, so widths of bars are set by paint().
import { esc } from "../logic.js";

export const whole = (n) => Math.round(n).toLocaleString("en");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayText = (day) => (/^\d{4}-\d\d-\d\d$/.test(day) ? `${+day.slice(8)} ${MONTHS[+day.slice(5, 7) - 1]}` : "");
const r1 = (x) => Math.round(x * 10) / 10;
const path = (points) => points.map(([x, y], i) => `${i ? "L" : "M"}${r1(x)} ${r1(y)}`).join("");

/* ---- A small line without axes, for a tile. null: nothing is known of that day, the line has a gap there ---- */
export function spark(values, label) {
  const W = 200, H = 40, top = Math.max(1, ...values.map((v) => v ?? 0)), step = W / Math.max(1, values.length - 1);
  const parts = [[]];
  values.forEach((v, i) => { if (v === null) parts.push([]); else parts.at(-1).push([i * step, H - 3 - (H - 8) * v / top]); });
  const dot = ([x, y]) => `<circle class="pt" cx="${r1(Math.min(W - 3, Math.max(3, x)))}" cy="${r1(y)}" r="2.5"/>`;
  const line = (p) => `<path class="area" d="${path(p)}L${r1(p.at(-1)[0])} ${H}L${r1(p[0][0])} ${H}Z"/><path class="line" d="${path(p)}"/>`;
  const lines = parts.filter((p) => p.length).map((p) => (p.length > 1 ? line(p) : dot(p[0])));
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${lines.join("")}</svg>`;
}

/* ---- One bar per day: was the site up all the time? ---- */
export function strip(days, label) {
  const W = 200, H = 40, step = W / days.length, gap = days.length > 60 ? .7 : 2;
  const bars = days.map((d, i) => `<rect class="${!d ? "none" : d.failed ? "bad" : "good"}" x="${r1(i * step)}" y="${d ? 6 : 30}" width="${r1(step - gap)}" height="${d ? 34 : 10}" rx="${Math.min(2, step / 3)}"/>`);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${bars.join("")}</svg>`;
}

/* ---- A ring: parts of a whole, [[name, number, class]] ---- */
export function ring(parts, label, middle) {
  const all = parts.reduce((n, p) => n + p[1], 0), R = 42, around = 2 * Math.PI * R, GAP = parts.filter((p) => p[1]).length > 1 ? 2 : 0; let from = 0;
  const arcs = parts.filter(([, n]) => n).map(([, n, cls]) => {
    const size = n / all * around, arc = `<circle class="${cls}" cx="50" cy="50" r="${R}" stroke-dasharray="${r1(Math.max(.6, size - GAP))} ${r1(around)}" stroke-dashoffset="${r1(-from)}"/>`;
    from += size; return arc;
  });
  return `<svg class="ring" viewBox="0 0 100 100" role="img" aria-label="${esc(label)}"><circle class="track" cx="50" cy="50" r="${R}"/><g transform="rotate(-90 50 50)">${arcs.join("")}</g><text class="big" x="50" y="52">${esc(middle[0])}</text><text class="small" x="50" y="64">${esc(middle[1])}</text></svg>`;
}

/* ---- Bars with a name and a number: [[name, number]] ---- */
export function bars(list) {
  const top = Math.max(1, ...list.map(([, n]) => n));
  return `<ul class="bars">${list.map(([name, n]) => `<li><span class="nm">${esc(name)}</span><span class="track"><i data-wide="${r1(n / top * 100)}"></i></span><b>${whole(n)}</b></li>`).join("")}</ul>`;
}
export const paint = (el) => { for (const bar of el.querySelectorAll("[data-wide]")) bar.style.width = `${bar.dataset.wide}%`; };

/* ---- The chart with axes: several lines over the same days ---- */
// 0 and up to 4 round numbers above it
export function ticks(most) {
  const rough = Math.max(1, most) / 4, size = 10 ** Math.floor(Math.log10(rough)), step = Math.max(1, [1, 2, 5, 10].find((k) => k * size >= rough) * size);
  return Array.from({ length: Math.ceil(Math.max(1, most) / step) + 1 }, (_, i) => i * step);
}
// lines: [{ name, list, cls }]. It is as wide as the box it stands in, so that its text always has the same size
export function drawLines(box, { days, lines, label }) {
  const W = Math.max(240, box.clientWidth), H = W < 500 ? 200 : 260, L = 40, R = 10, T = 12, B = 26, scale = ticks(Math.max(...lines.flatMap((l) => l.list))), most = scale.at(-1);
  const x = (i) => L + (W - L - R) * (days.length > 1 ? i / (days.length - 1) : .5), y = (v) => T + (H - T - B) * (1 - v / most);
  const grid = scale.map((v) => `<line class="gridline" x1="${L}" x2="${W - R}" y1="${r1(y(v))}" y2="${r1(y(v))}"/>
    <text x="${L - 8}" y="${r1(y(v) + 4)}" text-anchor="end">${whole(v)}</text>`).join("");
  // as many days as there is room for, always with the last one
  const each = Math.max(1, Math.ceil(days.length / Math.floor((W - L - R) / 72))), inside = (px) => r1(Math.min(W - R - 18, Math.max(L + 14, px)));
  const names = days.map((d, i) => ((days.length - 1 - i) % each ? "" : `<text x="${inside(x(i))}" y="${H - 6}" text-anchor="middle">${dayText(d)}</text>`)).join("");
  // the first one lies on top and has a light area under it
  const drawn = lines.map((l, k) => {
    const p = l.list.map((v, i) => [x(i), y(v)]), under = `${path(p)}L${r1(x(days.length - 1))} ${y(0)}L${r1(x(0))} ${y(0)}Z`;
    return `${k ? "" : `<path class="area ${l.cls}" d="${under}"/>`}<path class="line ${l.cls}" d="${path(p)}"/>`;
  }).reverse().join("");
  const cross = `<g class="cross" visibility="hidden"><line y1="${T}" y2="${H - B}"/>${lines.map((l) => `<circle class="${l.cls}" r="4.5"/>`).join("")}</g>`;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${grid}${names}${drawn}${cross}</svg><div class="tip" hidden></div>`;
  return { x, y, W };
}
// The tooltip: on the nearest day under the mouse or a finger, and with the arrow keys once the chart has the focus
export function followLines(box, said, data) {
  const { days, lines } = data; let at = -1, map = drawLines(box, data);
  const show = (i) => {
    at = Math.min(days.length - 1, Math.max(0, i));
    const cross = box.querySelector(".cross"), tip = box.querySelector(".tip"), px = map.x(at); cross.setAttribute("visibility", "visible");
    const line = cross.querySelector("line"); line.setAttribute("x1", px); line.setAttribute("x2", px);
    cross.querySelectorAll("circle").forEach((c, k) => { c.setAttribute("cx", px); c.setAttribute("cy", map.y(lines[k].list[at])); });
    tip.innerHTML = `<small>${dayText(days[at])}</small>${lines.map((l) => `<span><i class="${l.cls}"></i>${esc(l.name)} <b>${whole(l.list[at])}</b></span>`).join("")}`;
    tip.hidden = false;
    tip.style.left = `${Math.min(map.W - tip.offsetWidth, Math.max(0, px + (px > map.W / 2 ? -tip.offsetWidth - 12 : 12)))}px`;
  };
  const hide = () => {
    at = -1;
    box.querySelector(".cross").setAttribute("visibility", "hidden"); box.querySelector(".tip").hidden = true;
  };
  const nearest = (e) => {
    const px = e.clientX - box.getBoundingClientRect().left, far = (i) => Math.abs(map.x(i) - px);
    return days.reduce((best, _, i) => (far(i) < far(best) ? i : best), 0);
  };
  box.onpointermove = box.onpointerdown = (e) => show(nearest(e));
  box.onpointerleave = () => { if (document.activeElement !== box) hide(); };
  box.onblur = hide;
  box.onkeydown = (e) => {
    const to = { ArrowLeft: at < 0 ? days.length - 1 : at - 1, ArrowRight: at < 0 ? 0 : at + 1, Home: 0, End: days.length - 1 }[e.key];
    if (e.key === "Escape") hide();
    if (to === undefined) return;
    e.preventDefault(); show(to);
    said.textContent = `${dayText(days[at])}: ${lines.map((l) => `${l.name} ${whole(l.list[at])}`).join(", ")}`;
  };
  return () => { hide(); map = drawLines(box, data); };
}
