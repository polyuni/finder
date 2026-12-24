// move.mjs FILE SPEC [name of t]: moves texts out of FILE into site/i18n/en.json. SPEC, one per line:
//   key :: text with ${name=expression}      every place in FILE where it stands
//   + key :: one || many                     only into the file (use a raw change for the code)
//   <<< old === new >>>                      a raw change (blocks over several lines)
import { readFileSync, writeFileSync } from "node:fs"; import { lex } from "../../../scripts/code_texts.mjs";
const [file, specFile, T = "tx"] = process.argv.slice(2), root = "/home/user/finder-8/", EN = `${root}site/i18n/en.json`;
let src = readFileSync(root + file, "utf8"); const words = JSON.parse(readFileSync(EN, "utf8")), errors = [];
const put = (key, text) => { const path = key.split("."), last = path.pop(); let at = words; for (const p of path) at = at[p] ??= {}; const same = JSON.stringify(at[last]) === JSON.stringify(text); if (at[last] !== undefined && !same) { errors.push(`${key} is already "${JSON.stringify(at[last])}"`); return false; } at[last] = text; return true; };
const holesOf = (text) => { let out = "", code = "", values = [], i = 0; while (i < text.length) { if (text.startsWith("${", i)) { let d = 1, k = i + 2; while (d) { if (text[k] === "{") d++; else if (text[k] === "}") d--; k++; } const inner = text.slice(i + 2, k - 1), m = inner.match(/^(\w+)=(?!=|>)([\s\S]+)$/); if (!m) { errors.push(`no name in ${text}`); return null; } out += `{${m[1]}}`; code += `\${${m[2]}}`; if (!values.some(([n]) => n === m[1])) values.push([m[1], m[2]]); i = k; } else { out += text[i]; code += text[i++]; } } return { json: out, code, values }; };
function move(key, text) {
  const h = holesOf(text); if (!h) return; const plain = h.json.replaceAll('\\"', '"'); let n = 0, from = 0;
  const call = `${T}("${key}"${h.values.length ? `, { ${h.values.map(([a, b]) => (a === b ? a : `${a}: ${b}`)).join(", ")} }` : ""})`;
  for (;;) {
    const at = src.indexOf(h.code, from); if (at < 0) break; const end = at + h.code.length; from = end;
    if (/\w/.test(h.code[0]) && /[\w]/.test(src[at - 1]) || /\w/.test(h.code.at(-1)) && /[\w]/.test(src[end])) continue; // in the middle of a word
    const tokens = lex(src), inside = tokens.filter((x) => (x.kind === "string" && x.s < at + 1 && end <= x.e - 1 + 0 && x.s + 1 <= at) || (x.kind === "template" && x.parts.some((p) => p.s <= at && (at < p.e || (at === p.e && src.startsWith("${", at)))) && x.s < at && end < x.e)).sort((a, b) => b.s - a.s)[0];
    if (!inside) continue;
    let s, e, put1;
    if (inside.kind === "string") { if (inside.s + 1 !== at || inside.e - 1 !== end) continue; s = inside.s; e = inside.e; put1 = call; }
    else if (inside.s + 1 === at && inside.e - 1 === end) { s = inside.s; e = inside.e; put1 = call; }
    else {
      // only whole texts: what stands around it must not be more of the same text
      const b = src.slice(0, at).trimEnd().at(-1), a = src.slice(end).trimStart()[0], gapB = /\s/.test(src[at - 1]), gapA = /\s/.test(src[end]);
      if (!(gapB ? /[>"(·`|]/ : /[>"}(`|]/).test(b) || !(gapA ? /[<"·`|]/ : /[<"$)`|]/).test(a)) { console.log(`  left: ${src.slice(at - 25, end + 25).replace(/\n/g, " ")}`); continue; } s = at; e = end; put1 = `\${${call}}`;
    }
    src = src.slice(0, s) + put1 + src.slice(e); from = s + put1.length; n++;
  }
  if (!n) { errors.push(`not found: ${key} :: ${text}`); return; } if (put(key, plain)) console.log(`${n} ${key}`);
}
const lines = readFileSync(specFile, "utf8").split("\n");
for (let i = 0; i < lines.length; i++) {
  const line = lines[i]; if (!line.trim() || line.startsWith("#")) continue;
  if (line === "<<<") { const m = lines.indexOf("===", i), e = lines.indexOf(">>>", m), old = lines.slice(i + 1, m).join("\n"), now = lines.slice(m + 1, e).join("\n"), n = src.split(old).length - 1; if (n !== 1) errors.push(`raw change found ${n} times: ${old.slice(0, 100)}`); else src = src.replace(old, () => now); i = e; continue; }
  const m = line.match(/^(\+ )?([\w.]+) :: (.+)$/); if (!m) { errors.push(`can't read: ${line}`); continue; }
  if (m[1]) { const [one, other] = m[3].split(" || "); put(m[2], other ? { one, other } : one.replace("␣", " ")); } else move(m[2], m[3]);
}
if (errors.length && !process.env.FORCE) { console.log(`NOTHING WRITTEN\n${errors.join("\n")}`); process.exit(1); }
writeFileSync(root + file, src); writeFileSync(EN, `${JSON.stringify(words, null, 2)}\n`); console.log(errors.join("\n") || "ok");
