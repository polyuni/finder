// A small reader of JavaScript: which parts are quoted strings, templates (with their holes) and comments. Good enough for this repo's style
export function lex(src) {
  const out = []; let i = 0;
  const reOk = (p) => { // can a "/" at p start a regular expression?
    let k = p - 1; while (k >= 0 && /\s/.test(src[k])) k--;
    if (k < 0) return true;
    if (/[(,=:[!&|?{};+\-*%~^<>]/.test(src[k])) return true;
    const w = src.slice(Math.max(0, k - 10), k + 1).match(/[\w$]+$/)?.[0];
    return ["return", "typeof", "case", "in", "of", "do", "else", "void"].includes(w);
  };
  function code(end) {
    let depth = 0;
    while (i < src.length) {
      const c = src[i], n = src[i + 1];
      if (c === "/" && n === "/") { const s = i; i = src.indexOf("\n", i); if (i < 0) i = src.length; out.push({ kind: "comment", s, e: i }); continue; }
      if (c === "/" && n === "*") { const s = i; i = src.indexOf("*/", i) + 2; out.push({ kind: "comment", s, e: i }); continue; }
      if (c === '"' || c === "'") { const s = i++; while (src[i] !== c) i += src[i] === "\\" ? 2 : 1; i++; out.push({ kind: "string", s, e: i, text: src.slice(s + 1, i - 1) }); continue; }
      if (c === "`") { template(); continue; }
      if (c === "/" && reOk(i)) { const s = i++; let set = false; while (src[i] !== "/" || set) { if (src[i] === "[") set = true; else if (src[i] === "]") set = false; i += src[i] === "\\" ? 2 : 1; } i++; while (/[a-z]/.test(src[i])) i++; out.push({ kind: "regex", s, e: i }); continue; }
      if (c === "{") depth++;
      if (c === "}") { if (!depth && end) return; depth--; }
      i++;
    }
  }
  function template() {
    const s = i++, tpl = { kind: "template", s, e: 0, parts: [] }; out.push(tpl); let from = i;
    for (;;) {
      if (src[i] === "`") { tpl.parts.push({ s: from, e: i }); i++; break; }
      if (src[i] === "$" && src[i + 1] === "{") { tpl.parts.push({ s: from, e: i }); i += 2; code(true); i++; from = i; continue; }
      i += src[i] === "\\" ? 2 : 1;
    }
    tpl.e = i;
  }
  code(false);
  return out;
}
