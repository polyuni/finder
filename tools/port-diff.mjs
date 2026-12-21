#!/usr/bin/env node
// Compare the new design (design/parts/*.css) with the live CSS
// (site/css/tokens.css + site/style.css), one component at a time.
// Usage: node tools/port-diff.mjs [--md] [--verbose]
//
// For every component in tools/port-map.mjs, each static selector is paired
// with a live selector (the first candidate that exists in the live CSS).
// Desktop: static rules without .P  vs  live rules outside max-width media.
// Phone:   static rules with .P     vs  live desktop + max-width:760px rules.
// Status:
//   missing   - no live selector found for any static selector
//   identical - every static declaration has the same value live
//   differs   - anything else (other value, absent declaration, unmatched
//               selector, or extra visual declarations live)

import { readFileSync } from "node:fs";
import { COMPONENTS } from "./port-map.mjs";

const args = new Set(process.argv.slice(2));
const PHONE_MQ = /max-width:\s*760px/;
// Extra live declarations that count as a visible difference.
const VISUAL = /^(background|color|border|box-shadow|outline|font|padding|opacity|text-decoration|letter-spacing)/;

// ---------- tiny CSS parser ----------
function stripComments(t) {
  return t.replace(/\/\*[\s\S]*?\*\//g, "");
}

function splitTop(s, sep) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === sep && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

function parseDecls(body) {
  const decls = {};
  for (const d of splitTop(body, ";")) {
    const i = d.indexOf(":");
    if (i < 0) continue;
    decls[d.slice(0, i).trim().toLowerCase()] = normValue(d.slice(i + 1));
  }
  return decls;
}

function normValue(v) {
  return v.trim().toLowerCase()
    .replace(/\s*!important$/, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([,/()])\s*/g, "$1")
    .replace(/(^|[\s(,])0(px|rem|em|%)(?=$|[\s),])/g, "$10")
    .replace(/(^|[\s(,])0\.(\d)/g, "$1.$2");
}

export function normSel(s) {
  return s.replace(/\s+/g, " ").replace(/\s*([>+~])\s*/g, "$1").trim();
}

// returns [{sel, media, decls, order}]
export function parseCss(text) {
  const rules = [];
  const t = stripComments(text);
  let i = 0, order = 0;
  function block(media, end) {
    while (i < end) {
      const open = t.indexOf("{", i);
      if (open < 0 || open >= end) return;
      const head = t.slice(i, open).trim();
      if (head.startsWith("@media") || head.startsWith("@supports")) {
        const close = matchBrace(open);
        i = open + 1;
        block(head, close);
        i = close + 1;
        continue;
      }
      const close = t.indexOf("}", open);
      if (!head.startsWith("@")) {
        const decls = parseDecls(t.slice(open + 1, close));
        for (const s of splitTop(head, ",")) {
          rules.push({ sel: normSel(s), media, decls, order: order++ });
        }
      }
      i = close + 1;
    }
  }
  function matchBrace(open) {
    let d = 0;
    for (let k = open; k < t.length; k++) {
      if (t[k] === "{") d++;
      if (t[k] === "}" && --d === 0) return k;
    }
    return t.length;
  }
  block("", t.length);
  return rules;
}

// ---------- cascade per selector ----------
// A selector plus its broader forms, broadest first:
// ".ctl2 .campcard.on" -> [".campcard", ".campcard.on", ".ctl2 .campcard.on"]
function broader(sel) {
  const parts = sel.split(/(?<=[^>+~( ])[ >+~](?![^(]*\))/);
  const last = parts[parts.length - 1];
  const out = [];
  const first = last.match(/^[.#]?[\w-]+/);
  if (first && first[0] !== last) out.push(first[0]);
  out.push(last);
  if (sel !== last) out.push(sel);
  return out;
}

function cascade(rules, sels, keep) {
  const out = {};
  for (const s of sels) {
    for (const r of rules) if (r.sel === s && keep(r)) Object.assign(out, r.decls);
  }
  return out;
}

function staticDecls(rules, sel, phone) {
  const sels = broader(sel);
  const all = phone ? [...sels, ...sels.map((s) => normSel(".P " + s))] : sels;
  return cascade(rules, all, () => true);
}

function liveDecls(rules, sel, phone) {
  return cascade(rules, broader(sel), (r) => {
    const isPhone = PHONE_MQ.test(r.media);
    const isOther = r.media && !isPhone && !/min-width/.test(r.media);
    return !isOther && (phone || !isPhone);
  });
}

function hasSel(rules, sel) {
  return rules.some((r) => r.sel === sel);
}

function staticHasPhone(rules, sel) {
  return rules.some((r) => r.sel === normSel(".P " + sel));
}

// ---------- compare ----------
function compare(st, lv) {
  const diffs = [];
  // custom properties are implementation details: compare what they feed
  for (const [p, v] of Object.entries(st)) {
    if (p.startsWith("--")) continue;
    if (!(p in lv)) diffs.push(`${p}: ${v} (live: unset)`);
    else if (lv[p] !== v) diffs.push(`${p}: ${v} (live: ${lv[p]})`);
  }
  for (const p of Object.keys(lv)) {
    if (!(p in st) && VISUAL.test(p)) diffs.push(`${p}: unset (live: ${lv[p]})`);
  }
  return diffs;
}

// Live CSS still uses old names (--s1: var(--surface) ...): rewrite them
// to the design's names so equal colors compare equal.
function resolveAliases(rules) {
  const alias = {};
  for (const r of rules) {
    if (r.media || !/^(:root|html|body)$/.test(r.sel)) continue;
    for (const [k, v] of Object.entries(r.decls)) {
      const m = k.startsWith("--") && v.match(/^var\((--[\w-]+)\)$/);
      if (m) alias[k] = m[1];
    }
  }
  const root = (k, n = 0) => (alias[k] && n < 9 ? root(alias[k], n + 1) : k);
  const fix = (v) => v.replace(/var\((--[\w-]+)/g, (_, k) => `var(${root(k)}`);
  for (const r of rules) {
    for (const k of Object.keys(r.decls)) {
      if (!(k in alias)) r.decls[k] = fix(r.decls[k]);
    }
  }
  return rules;
}

function readRules(files) {
  return parseCss(files.map((f) => readFileSync(f, "utf8")).join("\n"));
}

// Class names the live markup emits (index.html + JS templates).
function liveMarkupClasses() {
  const set = new Set();
  const files = ["index.html", "app.js", "logic.js", "mensa.js", "trends.js", "map3d.js"];
  for (const f of files) {
    const t = readFileSync(`site/${f}`, "utf8");
    for (const m of t.matchAll(/class(?:Name)?\s*[=:]\s*["'`]([^"'`]+)["'`]/g)) {
      m[1].split(/[^\w-]+/).forEach((c) => set.add(c)); // also splits ${...}
    }
    // conditional parts inside a class attribute: ${big ? " big1" : ""}
    for (const m of t.matchAll(/\?\s*["']\s([\w-]+)["']/g)) set.add(m[1]);
    for (const m of t.matchAll(/classList\.(?:add|toggle)\(\s*["']([\w-]+)/g)) set.add(m[1]);
  }
  return set;
}
const MARKUP = liveMarkupClasses();

function inMarkup(sel) {
  const classes = [...sel.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  return classes.filter((c) => !MARKUP.has(c));
}

function checkComponent(c, staticRules, liveRules) {
  const notes = [];
  let found = 0, total = 0, diffCount = 0;
  for (const [stSel, cands] of Object.entries(c.map)) {
    total++;
    const st = normSel(stSel);
    const lv = [].concat(cands).map(normSel).find((s) => hasSel(liveRules, s));
    if (!hasSel(staticRules, st) && !staticHasPhone(staticRules, st)) {
      notes.push(`? static selector not found: ${st}`);
    }
    if (!lv) { notes.push(`missing: ${st}`); diffCount++; continue; }
    found++;
    const gone = inMarkup(lv);
    if (gone.length) { notes.push(`markup: live class not emitted: ${gone.join(" ")}`); diffCount++; }
    const modes = c.phone ? [true] : [false, ...(staticHasPhone(staticRules, st) ? [true] : [])];
    for (const phone of modes) {
      const d = compare(staticDecls(staticRules, st, phone), liveDecls(liveRules, lv, phone));
      if (d.length) {
        diffCount++;
        notes.push(`${phone ? "phone" : "desktop"} ${st} -> ${lv}: ${d.join("; ")}`);
      }
    }
  }
  const status = found === 0 ? "missing" : diffCount ? "differs" : "identical";
  return { status, notes, found, total };
}

// ---------- tokens ----------
function tokenDiff(staticRules, liveRules) {
  const pick = (rules, sels) => {
    const out = {};
    for (const r of rules) if (sels.includes(r.sel) && !r.media) Object.assign(out, r.decls);
    return Object.fromEntries(Object.entries(out).filter(([k]) => k.startsWith("--")));
  };
  const sDark = { ...pick(staticRules, [":root"]), ...pick(staticRules, ["body"]) };
  const sLight = { ...sDark, ...pick(staticRules, ["body[data-mode=light]"]) };
  const lLight = pick(liveRules, [":root"]);
  const lDark = { ...lLight, ...pick(liveRules, [":root[data-mode=dark]", "[data-mode=dark]"]) };
  const notes = [];
  for (const [mode, s, l] of [["dark", sDark, lDark], ["light", sLight, lLight]]) {
    for (const [k, v] of Object.entries(s)) {
      if (k === "--canvas") continue; // handoff page background, not the app
      if (!(k in l)) notes.push(`${mode} ${k}: missing live`);
      else if (l[k] !== v) notes.push(`${mode} ${k}: ${v} (live: ${l[k]})`);
    }
  }
  return { status: notes.length ? "differs" : "identical", notes };
}

// ---------- main ----------
const staticRules = readRules(["tokens", "shared-components", "main", "map",
  "study", "classrooms", "mensa", "trends"].map((p) => `design/parts/${p}.css`));
const liveRules = resolveAliases(readRules(["site/css/tokens.css", "site/style.css"]));

const results = [{ section: "tokens", name: "Color + size tokens",
  static: ":root, body, body[data-mode=light]", live: "site/css/tokens.css",
  ...tokenDiff(staticRules, liveRules) }];
for (const c of COMPONENTS) {
  results.push({ ...c, static: Object.keys(c.map).join(" "),
    ...checkComponent(c, staticRules, liveRules) });
}

if (args.has("--md")) {
  console.log("| Done | Section | Component | Static classes | Live file / function | Status | First finding |");
  console.log("|---|---|---|---|---|---|---|");
  const cell = (t) => t.replace(/\|/g, "\\|");
  for (const r of results) {
    const first = r.notes[0] ? cell(r.notes[0].slice(0, 110)) + (r.notes[0].length > 110 ? "…" : "") : "";
    console.log(`| [ ] | ${r.section} | ${r.name} | \`${cell(r.static)}\` | ${r.live} | **${r.status}** | ${first} |`);
  }
} else {
  for (const r of results) {
    console.log(`${r.status.padEnd(9)} ${r.section.padEnd(18)} ${r.name}`);
    if (args.has("--verbose")) r.notes.forEach((n) => console.log("          " + n));
  }
}
const count = (s) => results.filter((r) => r.status === s).length;
console.error(`missing ${count("missing")} · differs ${count("differs")} · identical ${count("identical")}`);
