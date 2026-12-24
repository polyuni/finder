// list.mjs FILE [from] [to]: the texts that somebody could read, with their lines
import { readFileSync } from "node:fs"; import { lex } from "./lex.mjs";
const [file, from = 1, to = 1e9] = process.argv.slice(2), src = readFileSync(file, "utf8"), lineOf = (p) => src.slice(0, p).split("\n").length;
const seen = new Map();
const add = (p, text, how) => { const l = lineOf(p); if (l < +from || l > +to) return; const k = `${how}${text}`; if (seen.has(k)) seen.get(k).lines.push(l); else seen.set(k, { lines: [l], text, how }); };
for (const x of lex(src)) {
  if (x.kind === "string") { const s = x.text; if (/(^|\W)tx?\($/.test(src.slice(x.s - 4, x.s))) continue; if (/[A-Za-zÀ-ü]{2}/.test(s) && (/^[A-Z“]/.test(s) || / /.test(s)) && !/^[.#[]/.test(s)) add(x.s, s, '"'); }
  if (x.kind === "template") {
    let html = "", at = []; x.parts.forEach((p, k) => { if (k) { html += "\u0001"; at.push(p.s); } for (let q = p.s; q < p.e; q++) { html += src[q]; at.push(q); } });
    const holes = (s) => s.replace(/\u0001/g, "${}");
    for (const m of html.matchAll(/(aria-label|title|placeholder|alt|label|data-tip|aria-description|content)="([^"]*[A-Za-z]{2}[^"]*)"/g)) add(at[m.index], holes(m[2]), `${m[1]}=`);
    if (!/<[a-z/]/.test(html)) { if (/[A-Za-zÀ-ü]{2}/.test(html) && (/(^|\u0001)\s*[A-Z]/.test(html) || / /.test(html))) add(x.s, holes(html), "`"); continue; }
    const text = html.replace(/<[^<>]*>/g, (tag) => "\u0002".repeat(tag.length)); let p = 0;
    for (const seg of text.split(/\u0002+/)) { p = text.indexOf(seg, p); if (/[A-Za-zÀ-ü]{2}/.test(seg)) add(at[p], holes(seg), ">"); p += seg.length; }
  }
}
for (const { lines, text, how } of seen.values()) console.log(`${lines.slice(0, 4).join(",")}${lines.length > 4 ? "…" : ""} ${how} ${text.replace(/\n/g, "⏎")}`);
