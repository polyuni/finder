// The languages (site/js/i18n.js, site/i18n/): every text the code asks for is there, every language has all of them with the same values in
// it, nothing people read still stands in the code, and the privacy page is complete too.
//   node scripts/test_languages.mjs          all languages that can be chosen (READY); what others still miss is only counted
//   node scripts/test_languages.mjs de       this one has to be complete too, and shows what is missing
import "./words.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { textsIn } from "./code_texts.mjs";
import * as i18n from "../site/js/i18n.js";

const root = new URL("../", import.meta.url), read = (file) => readFileSync(new URL(file, root), "utf8"), json = (file) => JSON.parse(read(file));
const isForms = (value) => typeof value === "object" && typeof value.other === "string" && Object.keys(value).every((form) => ["one", "two", "few", "many", "other"].includes(form));
function flat(tree, path = "", all = {}) { for (const [name, value] of Object.entries(tree)) if (typeof value === "string" || isForms(value)) all[path + name] = value; else flat(value, `${path}${name}.`, all); return all; }
const en = flat(json("site/i18n/en.json")), keys = Object.keys(en), { LANGUAGES, READY } = i18n, wanted = [...READY, ...process.argv.slice(2)];

/* ---- The code: all of the site but what stays English: test mode, the owner's pages, the study buddy (switched off), the test page for Wi-Fi ---- */
const ENGLISH = /^(js\/(test|buddy)\/|admin\/|vendor\/|data\/|buddy|wifi-test|trends\.js|sw\.js)/;
const files = readdirSync(new URL("site/", root), { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => /\.(js|html)$/.test(f) && !ENGLISH.test(f) && !f.startsWith("img/"));
const code = Object.fromEntries(files.map((f) => [f, read(`site/${f}`)])), all = Object.values(code).join("\n");

/* ---- Every text that is asked for is there, and every one that is there is asked for ---- */
{
  const asked = new Set([...all.matchAll(/\btx?\(\s*"([\w.]+)"/g), ...all.matchAll(/data-t(?:-\w+)?="([\w.]+)"/g)].map((m) => m[1]));
  for (const [, key] of all.matchAll(/["`]([a-z]\w*(?:\.\w+)+)["`]/g)) if (key in en) asked.add(key); // chosen first: tx(open ? "a.b" : "a.c")
  const sections = [...all.matchAll(/\btexts\("([\w.]+)"\)/g)].map((m) => m[1]), parts = [...all.matchAll(/\b(?:tx?|texts)\(`([\w.]+)\$\{/g)].map((m) => m[1]);
  assert.deepEqual([...asked].filter((key) => !(key in en)), [], "texts that site/i18n/en.json doesn't have");
  const isUsed = (key) => asked.has(key) || parts.some((part) => key.startsWith(part)) || sections.some((s) => key.startsWith(`${s}.`) && !key.includes(".", s.length + 1));
  assert.deepEqual(keys.filter((key) => !isUsed(key)), [], "texts that nothing asks for"); assert.ok(asked.size > 600 && sections.length > 5);
  for (const part of parts) assert.ok(keys.some((key) => key.startsWith(part)), `nothing begins with ${part}`);
}

/* ---- English stands in the pages already: the same as in the file ---- */
{
  const html = code["index.html"], plain = (text) => text.replace(/\s+/g, " ").trim(); let n = 0;
  for (const [, tag, key, text] of html.matchAll(/<(\w+)[^>]* data-t="([\w.]+)"[^>]*>(.*?)<\/\1>/gs)) { n++; assert.equal(plain(text), plain(en[key]), `site/index.html: ${key}, in <${tag}>`); }
  for (const [tag] of html.matchAll(/<[^<>]* data-t-[^<>]*>/g)) for (const [, name, key] of tag.matchAll(/data-t-(\w+)="([\w.]+)"/g)) { n++; assert.ok(tag.includes(`${name === "label" ? "aria-label" : name}="${en[key]}"`), `site/index.html: ${key} in ${tag}`); }
  assert.equal(n, html.match(/ data-t(-\w+)?="/g).length, "every fixed text was compared"); assert.ok(n > 30);
  const picks = [code["index.html"], code["privacy.html"]].map((page) => page.match(/const all=(\[.*?\]),ready=(\[.*?\]),/)); // both pages pick the language before anything is loaded
  for (const [, every, ready] of picks) { assert.deepEqual(JSON.parse(every), Object.keys(LANGUAGES)); assert.deepEqual(JSON.parse(ready), READY, "ready in site/index.html and site/privacy.html: the same as READY in site/js/i18n.js"); }
}

/* ---- Nothing that people read still stands in the code ---- */
{
  // names, addresses and codes; and the parts of app.js that docs/UNUSED.md lists (the Lab page, hist, LEG, saveBtn)
  const NAMES = /^(Zentrum|Hönggerberg|Irchel|Oerlikon|ETH|UZH|ETH Zentrum|UZH Zentrum|ETH & UZH|ETH \{\}|UZH, \{\}|UZH \{\}, \{\}|HG E 3|Android|OpenStreetMap|PolyUni Finder|WhatsApp|Telegram|Moodle|Limmat|CHF \{\}|\{\} km|Hauptgebäude|Escape|Tab|Enter|Files|Error|Other|Bike|Both|This|Next|Zentralbibliothek|Study room \{\}|ETH library, reading room|English|Deutsch|Français|Italiano)$/;
  const CODE = /^\{\}[/{}]|:\{\}|\.c?\{\}|^\{\}\.json|\{\}px|^(occ|meter|pin|t-pop|Bearer|sync|no pictures?|Tour: |data-tour=|content\.json|uniform|vec3|#include|\\nvI|800 11px)\b|Standard Time$|^\.\.?\/|^[A-Z0-9]{2,3}( [A-Z0-9]{2,3}){9}|\{\}: not in the tour|^#include/;
  const ELSEWHERE = { // names in the menus, in the data or of streets, texts of errors, unused parts
    "allergens.js": /./, "mensa.js": /./, "seasons.js": /./, "js/outdoor/sharing.js": /^(Lime|Voi|Dott|Bolt|Bird|Velospot|Carvelo|Nextbike|Donkey Republic)$/, "js/dayplan/plan.js": /^(Hönggerberg|Irchel|Oerlikon) \S+$/, "privacy.js": /./, "sync.js": /^no favourites saved/,
    "logic.js": /strasse|gasse|-Strasse|steig|weg\b|-Platz|Polyterrasse|Tierspital|Careum|^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$|as usual$|than usual$|min walk$|^(New Year|Labour Day|National Day|ETH Day|Construction work|Building maintenance|Staff excursion)$/, "trucks.js": /food truck foodtruck$/,
    "app.js": /^(No usual level for the rest|\{\}, \{\}% full|classrooms free for an hour|study places there|at \{\}$|All$|Day before|Next day|A place to try|\d\. |Instead of|One day at a time|Quick steps|The three answers|Rows instead|All filters in|\{\}Open the sheet|In \d h|Evening|No live count|\{\} free until|No free classroom now|No menu now|<li>No live|Room$|Filling up|Full$|Many free|A few|None$|Open$|Save$|\{\} mensa|\{\} in a sheet|On a phone this|Show study places|When are you going)/,
  };
  const left = Object.entries(code).filter(([f]) => f.endsWith(".js")).flatMap(([f, src]) => textsIn(src).filter(({ text }) => !NAMES.test(text) && !CODE.test(text) && !ELSEWHERE[f]?.test(text)).map(({ line, text }) => `site/${f}:${line} ${text}`));
  assert.deepEqual(left, [], "texts in the code: they belong into site/i18n/");
  // the search itself works
  assert.deepEqual(textsIn('x(`<b title="Tap here">${a ? "Not open" : `Open ${b}`}</b> now`); // No text\nconst r = /"Not one"/, c = "btn sm";').map((x) => x.text), ["Tap here", "now", "Not open", "Open {}"]);
}

/* ---- Why something is closed: the notes our own script writes are said in the language of the site ---- */
{
  const names = read("scripts/draft_closures.py").match(/^ETH_NAMES = [\s\S]*?^HOLIDAYS = |^ZB_NAMES = [\s\S]*?^[A-Z_]+ = /gm).join("\n"), notes = new Set([...names.matchAll(/: "([A-Z][^"]*)"/g)].map((m) => m[1])), known = code["logic.js"].match(/const KNOWN = \{([\s\S]*?)\};/)[1];
  assert.ok(notes.size > 10); assert.deepEqual([...notes].filter((note) => !/^(Sechseläuten|Knabenschiessen)$/.test(note) && !new RegExp(`(^|\\W)"?${note}"?: "`).test(known)), [], "notes of scripts/draft_closures.py that KNOWN in site/logic.js doesn't have");
}

/* ---- Each language: the same texts, the same values and tags in them, all forms for one and many ---- */
const valuesIn = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), tagsIn = (text) => [...text.matchAll(/<\/?\w+/g)].map((m) => m[0]).sort();
const formsOf = (text) => (typeof text === "string" ? { other: text } : text);
const LOOKS = { // what no text of a language has
  de: [/ß/, /"/, /„|“/, /[\wäöü,«] (Sie|Ihnen|Ihre?[mnrs]?)\b/], fr: [/"/, /[^\s\u00a0\u202f{]([?!;])(?!\w)/, /(?<![\p{L}-])(vous|votre|vos|(?!(?:assez|chez)(?!\p{L}))\p{L}{2,}ez)(?![\p{L}])/iu], it: [/"/, /\bvoi\b/], zh: [/"/, /[\u4e00-\u9fff] [\u4e00-\u9fff]/, /[，。！？] /, /[\u4e00-\u9fff][,.!?](?!\w)/],
};
const report = [];
for (const language of Object.keys(LANGUAGES).filter((x) => x !== "en")) {
  const file = `site/i18n/${language}.json`; if (!existsSync(new URL(file, root))) { assert.ok(!wanted.includes(language), `${file} is missing`); continue; }
  const own = flat(json(file)), missing = keys.filter((key) => !(key in own)), rules = new Intl.PluralRules(language), wrong = [];
  for (const [key, text] of Object.entries(own)) {
    if (!(key in en)) { wrong.push(`${key}: English doesn't have it`); continue; }
    const mine = formsOf(text), theirs = formsOf(en[key]);
    if (typeof text === "string" && typeof en[key] === "object" && language !== "zh") wrong.push(`${key}: English has one and many`);
    if (typeof text === "object") { if (typeof en[key] === "string" && !valuesIn(theirs.other).includes("n")) wrong.push(`${key}: no {n} to choose by`); for (const form of ["one", "other"]) if (rules.resolvedOptions().pluralCategories.includes(form) && !mine[form]) wrong.push(`${key}: no "${form}"`); }
    for (const [form, value] of Object.entries(mine)) {
      if (!value.trim() && theirs.other.trim()) wrong.push(`${key}: empty`);
      const values = valuesIn(value), all2 = valuesIn(theirs.other); if (JSON.stringify([...new Set(values)]) !== JSON.stringify([...new Set(all2)]) && !(form === "one" && all2.filter((v) => v !== "n").every((v) => values.includes(v)))) wrong.push(`${key}: {${values}} instead of {${all2}}`);
      if (JSON.stringify(tagsIn(value)) !== JSON.stringify(tagsIn(theirs.other))) wrong.push(`${key}: other tags`);
      if (/^\s/.test(value) !== /^\s/.test(theirs.other) && language !== "zh") wrong.push(`${key}: a space at its start or not`);
      for (const like of LOOKS[language] ?? []) if (like.test(value.replace(/<[^>]*>/g, ""))) wrong.push(`${key}: ${like} in "${value}"`);
    }
  }
  assert.deepEqual(wrong, [], file); if (wanted.includes(language)) assert.deepEqual(missing, [], `${file}: missing texts`); else if (missing.length) report.push(`${language}: ${missing.length} of ${keys.length} missing`);
}

/* ---- The privacy page: every sentence in every language, none that isn't there any more ---- */
{
  const page = code["privacy.html"], sentences = new Set(["Privacy · PolyUni Room Finder", ...[...code["privacy.js"].matchAll(/^const (?:QUESTION|DELETED|FAILED) = "(.*)";$/gm)].map((m) => m[1])]), body = page.slice(page.indexOf("<main"));
  for (const [, tag, , html] of body.matchAll(/<(h1|h2|h3|li|dt|dd|summary|button|p)((?: [\w-]+(?:="[^"]*")?)*)>(.*?)<\/\1>/g)) {
    const text = html.trim(); if (!text) continue;
    if (tag === "p" && /<code/.test(text)) { const [, name] = text.match(/^<b>(.*?)<\/b>/) ?? []; if (name) sentences.add(name); } else if (!/^<a class="btn/.test(text)) sentences.add(text);
  }
  for (const [, text] of body.matchAll(/<a class="btn[^"]*"[^>]*>(.*?)<\/a>/g)) sentences.add(text);
  assert.ok(sentences.size > 100, `${sentences.size} sentences`);
  for (const language of Object.keys(LANGUAGES).filter((x) => x !== "en")) {
    const file = `site/i18n/privacy/${language}.json`; if (!existsSync(new URL(file, root))) { assert.ok(!wanted.includes(language), `${file} is missing`); continue; }
    const own = json(file), missing = [...sentences].filter((text) => !(text in own)), old = Object.keys(own).filter((text) => !sentences.has(text));
    assert.deepEqual(old, [], `${file}: not on the page any more`); if (wanted.includes(language)) assert.deepEqual(missing, [], `${file}: missing`); else if (missing.length) report.push(`${language}, privacy page: ${missing.length} of ${sentences.size} missing`);
    for (const [, mine] of Object.entries(own)) for (const like of LOOKS[language] ?? []) if (language === "fr" || language === "de") assert.doesNotMatch(mine.replace(/<[^>]*>/g, "|"), like, file);
    const inside = (text) => [...text.matchAll(/<[^>]*>/g)].map((m) => m[0]).sort(); for (const [text, mine] of Object.entries(own)) assert.deepEqual(inside(mine), inside(text), `${file}: other tags in "${mine}"`);
  }
}

/* ---- i18n.js itself ---- */
{
  const { t, texts, number, dateText, listText, weekdayName, oneOrMany, putIn, sentence, sentences } = i18n;
  assert.equal(t("way.walk", { n: 5 }), "5 min walk"); assert.equal(t("rooms.count", { n: 1 }), "1 free classroom"); assert.equal(t("rooms.count", { n: 0 }), "0 free classrooms"); assert.equal(t("not.there"), "not.there", "a text that is missing shows its key"); assert.equal(t("sync.dish", { name: "{n} $& soup" }), "♥ or rating: {n} $& soup");
  assert.equal(putIn("Closed {until}. {x} {y}…", { until: "bis 3. Jan.", x: "a" }), "Closed bis 3. Jan. a {y}…", "no second full stop"); assert.equal(putIn("{a}...", { a: "b." }), "b....");
  assert.equal(sentence("bis 3. Jan."), "bis 3. Jan."); assert.equal(sentences("One", false, "Two!", "Three"), "One. Two! Three.");
  assert.equal(oneOrMany({ one: "a", other: "b" }, 1), "a"); assert.equal(oneOrMany("c", 1), "c"); assert.ok("title" in texts("message") && !("wrong.empty" in texts("message")) && "empty" in texts("message.wrong"));
  assert.equal(number(1234.5), "1,234.5"); assert.equal(dateText(new Date(2026, 11, 24, 12), { day: "numeric", month: "short" }), "24 Dec"); assert.equal(weekdayName(0), "Monday"); assert.equal(weekdayName(6, "short"), "Sun"); assert.equal(listText(["a", "b"]), "a and b");
}
/* ---- In each language, as the page starts it ---- */
{
  globalThis.document = { documentElement: {} }; const start = async (lang) => { globalThis.pickedWords = { lang, file: Promise.resolve(json(`site/i18n/${lang}.json`)), stamp: "" }; await i18n.wordsReady(); };
  await start("it"); assert.equal(document.documentElement.lang, "it");
  assert.equal(i18n.t("full.percent", { n: 80 }), "pieno all’80%"); assert.equal(i18n.t("full.percent", { n: 18 }), "pieno al 18%"); assert.equal(i18n.t("closed.until", { day: "8 gen" }), "fino all’8 gen"); assert.equal(i18n.t("mensa.openUntil", { time: "08:00" }), "Aperto fino alle 08:00");
  const before = /(?<![\p{L}’])(al|dal|del|nel|il|i|ai|dai|dei) (8|11|80|8 gen|1%)(?![\d:])/u; for (const [key, text] of Object.entries(flat(json("site/i18n/it.json")))) for (const n of [8, 11, 80, "8 gen"]) for (const one of Object.values(formsOf(text))) { const said = i18n.putIn(one, Object.fromEntries(valuesIn(one).map((v) => [v, n]))); assert.doesNotMatch(said, before, `${key}: ${said}`); }
  assert.equal(i18n.inText("Noci del Brasile"), "noci del Brasile"); assert.equal(i18n.atStart("lun 23"), "Lun 23"); assert.equal(i18n.joined("a", "", ["b", null]), "a, b"); assert.equal(i18n.t("rooms.count", { n: 1 }), "1 aula libera");
  await start("de"); assert.equal(i18n.inText("Milch"), "Milch"); assert.equal(i18n.t("trucks.irchelUntil", { day: "3. Jan." }), "Der Irchel ist bis 3. Jan. geschlossen."); assert.match(i18n.number(1234), /^1['’]234$/);
  await start("zh"); assert.equal(document.documentElement.lang, "zh-Hans"); assert.equal(i18n.joined("今天", "12:00"), "今天，12:00"); assert.equal(i18n.sentences("甲", "乙。"), "甲。乙。"); assert.equal(i18n.t("rooms.count", { n: 1 }), "1 间空教室");
  await start("fr"); assert.equal(i18n.t("rooms.count", { n: 0 }), "0 salle libre"); assert.equal(i18n.t("rooms.count", { n: 2 }), "2 salles libres"); await start("en");
}
console.log(`languages ok: ${keys.length} texts, ${READY.join(", ")} can be chosen${report.length ? `; ${report.join("; ")}` : ""}`);
