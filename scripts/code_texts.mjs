// Which texts stand in our JavaScript? For scripts/test_languages.mjs: all that people read belongs into site/i18n/.
// A small reader of the language: strings, templates with their holes, comments, regular expressions. Good enough for the style of this repo.

// Where a string, a template or a comment begins and ends: [{ kind, s, e, text, parts: of a template, without its holes }]
export function lex(src) {
  const found = []; let i = 0;
  const canBeRegex = (at) => { // a "/" here: a regular expression or a division?
    let k = at - 1; while (k >= 0 && /\s/.test(src[k])) k--;
    if (k < 0 || /[(,=:[!&|?{};+\-*%~^<>]/.test(src[k])) return true;
    return ["return", "typeof", "case", "in", "of", "do", "else", "void"].includes(src.slice(Math.max(0, k - 10), k + 1).match(/[\w$]+$/)?.[0]);
  };
  function skip(end) { while (!end()) i += src[i] === "\\" ? 2 : 1; i++; }
  function code(isHole) {
    for (let depth = 0; i < src.length; i++) {
      const c = src[i], s = i;
      if (src.startsWith("//", i)) { i = src.indexOf("\n", i); if (i < 0) i = src.length; found.push({ kind: "comment", s, e: i }); continue; }
      if (src.startsWith("/*", i)) { i = src.indexOf("*/", i) + 1; found.push({ kind: "comment", s, e: i + 1 }); continue; }
      if (c === '"' || c === "'") { i++; skip(() => src[i] === c); i--; found.push({ kind: "string", s, e: i + 1, text: src.slice(s + 1, i) }); continue; }
      if (c === "`") { template(); i--; continue; }
      if (c === "/" && canBeRegex(i)) { let isSet = false; i++; skip(() => { if (src[i] === "[") isSet = true; else if (src[i] === "]") isSet = false; return src[i] === "/" && !isSet; }); i--; continue; }
      if (c === "{") depth++;
      if (c === "}" && !depth-- && isHole) return;
    }
  }
  function template() {
    const all = { kind: "template", s: i++, e: 0, parts: [] }; found.push(all);
    for (let from = i; ;) {
      if (src[i] === "`") { all.parts.push({ s: from, e: i }); all.e = ++i; return; }
      if (src.startsWith("${", i)) { all.parts.push({ s: from, e: i }); i += 2; code(true); from = ++i; } else i += src[i] === "\\" ? 2 : 1;
    }
  }
  code(false);
  return found;
}

const HOLE = "\u0001", LETTERS = /\p{L}{2}/u;
const NAMED = /(?:aria-label|aria-description|title|placeholder|alt|label)="([^"]*)"/g;
// What somebody could read: what stands between tags, in the attributes above, and sentences in quotes. [{ line, text }], holes as {}
export function textsIn(src) {
  const all = [], add = (at, text) => all.push({ line: src.slice(0, at).split("\n").length, text: text.replaceAll(HOLE, "{}").replace(/\s+/g, " ").trim() });
  for (const x of lex(src)) {
    if (x.kind === "string" && /^\p{Lu}[\p{L}’'-]*[ .!?…]|^\p{Lu}\p{Ll}{2,}$|\p{L}{2,} \p{L}+ \p{L}/u.test(x.text) && !/^[.#[]|[{};]|=>|^M\d/.test(x.text)) add(x.s, x.text);
    if (x.kind !== "template") continue;
    const html = x.parts.map(({ s, e }) => src.slice(s, e)).join(HOLE);
    for (const [, text] of html.matchAll(NAMED)) if (LETTERS.test(text)) add(x.s, text);
    if (!/<[a-z/]/.test(html)) { if (/\p{L}{2,}[ ,.:]+(\p{L}{2,}|\u0001)|\u0001 \p{L}{2,}/u.test(html) && !/[;={}#[\]]|\/\//.test(html)) add(x.s, html); continue; }
    for (const text of html.replace(/<[^<>]*>/g, "\u0002").split("\u0002")) if (LETTERS.test(text.replace(/&\w+;/g, ""))) add(x.s, text);
  }
  return all;
}
