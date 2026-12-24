// The language of the site. Every text people read is in site/i18n/<language>.json: sections with texts in them, "home.best" is the text "best"
// of the section "home". Values go into {names}; a text with one and many has an object, {"one": "{n} place", "other": "{n} places"}, chosen by n.
//
// Only the file of the language in use is loaded. The script at the top of index.html picks the language and asks for the file, js/start.js waits
// for it and then starts app.js: so texts can also be used while a module starts. A language that isn't complete isn't in READY, so nobody gets
// it by themselves; if it is used all the same, English is loaded too and fills the gaps.
// How to change a text or add a language: README, "Languages". scripts/test_languages.mjs finds what is missing.

export const LANGUAGES = { en: "English", de: "Deutsch", fr: "Français", it: "Italiano", zh: "中文" }; // each in its own words
export const READY = ["en", "de", "fr", "it", "zh"]; // complete, so it can be chosen: the script in index.html has the same list
const LOCALES = { en: "en-GB", de: "de-CH", fr: "fr-CH", it: "it-CH", zh: "zh-CN" }; // for numbers, dates and the choice between one and many

const isText = (value) => typeof value === "string" || (typeof value.other === "string" && Object.keys(value).every((form) => ["one", "two", "few", "many", "other"].includes(form)));
function flat(tree, path = "", all = {}) {
  for (const [name, value] of Object.entries(tree)) { if (isText(value)) all[path + name] = value; else flat(value, `${path}${name}.`, all); }
  return all;
}
// Node has no page: scripts/words.mjs puts the English file here before any module that needs texts
let words = flat(globalThis.siteWords ?? {}), english = {}, plurals = new Intl.PluralRules("en-GB");
export let lang = "en", locale = LOCALES.en;

function use(language, tree, fallback = {}) {
  lang = language; locale = LOCALES[language]; words = flat(tree); english = flat(fallback); plurals = new Intl.PluralRules(locale); formats.clear();
}
// The text of a key. values: { name: value }, put in as they are: what comes from somebody else is escaped before
export function t(key, values) {
  const found = words[key] ?? english[key] ?? key, text = typeof found === "string" ? found : oneOrMany(found, values.n);
  return values ? putIn(text, values) : text;
}
// Values into a text, through how() if they need it. "until 3 Jan." at the end of a sentence gets no second full stop
export const putIn = (text, values, how = String) => articles(text.replace(/\{(\w+)\}(\.(?!\.))?/g, (all, name, stop = "") => {
  if (!(name in values)) return all;
  const value = how(values[name]); return value.endsWith(".") ? value : value + stop;
}));
// Italian says "all’8", "dall’11" and "gli 80", because these numbers begin with a vowel
const ELIDED = { al: "all’", dal: "dall’", del: "dell’", nel: "nell’", il: "l’", i: "gli ", ai: "agli ", dai: "dagli ", dei: "degli " };
const articles = (text) => (lang !== "it" ? text : text.replace(/(?<![\p{L}’])(al|dal|del|nel|il|i|ai|dai|dei) (?=(?:8\d{0,2}|11)(?![\d:]|[.,]\d)|1%)/gu, (_, word) => ELIDED[word]));
// A text that stands alone elsewhere, here as a sentence; and several sentences after each other (Chinese has no space between them)
export const sentence = (text) => (/[.!?…。！？]$/.test(text) ? text : `${text}${lang === "zh" ? "。" : "."}`);
export const sentences = (...all) => all.filter(Boolean).map(sentence).join(lang === "zh" ? "" : " ");

// A word that stands alone elsewhere, now in the middle of a line: "Contains milk". German nouns keep their capital
export const inText = (word) => (lang === "de" ? word : word.charAt(0).toLowerCase() + word.slice(1));
// The other way round: "lun. 23" at the start of a line
export const atStart = (text) => text.charAt(0).toUpperCase() + text.slice(1);
// What stands between the parts of a line
export const joined = (...parts) => parts.flat().filter(Boolean).join(lang === "zh" ? "，" : ", ");

// A text with one and many, for n. For modules that put the values in themselves
export const oneOrMany = (text, n) => (typeof text === "string" ? text : text[plurals.select(n)] ?? text.other);
// A whole section as { name: text }, without the sections in it, for modules that keep their texts together
export function texts(section) {
  const all = {}, from = section.length + 1;
  for (const [key, text] of Object.entries({ ...english, ...words })) if (key.startsWith(`${section}.`) && !key.includes(".", from)) all[key.slice(from)] = text;
  return all;
}

/* ---- Numbers, dates and lists as the language writes them ---- */
const formats = new Map();
function format(Kind, options) {
  const id = `${Kind.name} ${JSON.stringify(options)}`; if (!formats.has(id)) formats.set(id, new Kind(locale, options));
  return formats.get(id);
}
export const number = (n, options = {}) => format(Intl.NumberFormat, options).format(n);
export const dateText = (date, options) => format(Intl.DateTimeFormat, options).format(date);
export const listText = (items, type = "conjunction") => format(Intl.ListFormat, { type }).format(items); // "a, b and c", "disjunction": "a, b or c"
export const weekdayName = (day, weekday = "long") => dateText(new Date(2027, 2, 1 + day, 12), { weekday }); // 0: Monday (1 March 2027)

/* ---- The page ---- */
const load = (language) => fetch(`i18n/${language}.json${globalThis.pickedWords?.stamp ?? ""}`).then((res) => { if (!res.ok) throw new Error(`${language}.json: ${res.status}`); return res.json(); });
// Waits for the file the page has asked for. If it can't be had English has to do, and if that can't be had either, it is tried again later
export async function wordsReady() {
  const picked = globalThis.pickedWords ?? { lang: "en" };
  try {
    const own = await (picked.file ?? load(picked.lang)), isDone = READY.includes(picked.lang);
    use(picked.lang, own, isDone ? {} : await load("en").catch(() => ({})));
  } catch {
    try { use("en", await load("en")); } catch { await new Promise((ok) => { addEventListener("online", ok, { once: true }); setTimeout(ok, 5000); }); return wordsReady(globalThis.pickedWords = { ...picked, file: null }); }
  }
  document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
}
// Fixed texts of a page: data-t="home.best" for what is in it, data-t-label="home.best" for its aria-label, data-t-title, data-t-placeholder and data-t-content
// in the same way. English is in the page already
const PARTS = { t: (e, text) => { e.innerHTML = text; }, tLabel: "aria-label", tTitle: "title", tPlaceholder: "placeholder", tContent: "content" };
export function fillPage(root = document) {
  for (const [name, how] of Object.entries(PARTS)) for (const e of root.querySelectorAll(`[data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}]`)) {
    const text = t(e.dataset[name]); if (typeof how === "string") e.setAttribute(how, text); else how(e, text);
  }
  delete document.documentElement.dataset.words; // the page may be seen now
}
