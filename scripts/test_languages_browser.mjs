// Every language that can be chosen, in the browser: no English is left, no {value} or key shows, everything fits, and the switch works.
//   node scripts/test_languages_browser.mjs                 the pages, their popups and the switch, in every language
//   node scripts/test_languages_browser.mjs - de zh         only these, and all of it: also every state of test mode, at 320 px, phone and desktop
//   node scripts/test_languages_browser.mjs FOLDER de       with pictures
//   ... swap                                                what was light is dark now and the other way round
// Needs data in site/data. What is English on purpose: names, the free text of the data, the test panel.
import { readFileSync, mkdirSync } from "node:fs";
import { URL0, check, finish, service, test, visitor } from "./browser_help.mjs";

const read = (file) => JSON.parse(readFileSync(new URL(`../site/i18n/${file}.json`, import.meta.url), "utf8"));
const flat = (tree, path = "", all = {}) => { for (const [name, value] of Object.entries(tree)) if (typeof value === "string") all[path + name] = value; else flat(value, `${path}${name}.`, all); return all; };
const plain = (text) => text.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim(), quoted = (text) => text.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
const page0 = readFileSync(new URL("../site/index.html", import.meta.url), "utf8"), READY = JSON.parse(page0.match(/,ready=(\[.*?\]),/)[1]);
const isSwapped = process.argv.includes("swap"), chosen = process.argv.slice(3).filter((x) => x !== "swap"), folder = test.shots === "-" ? "" : test.shots ?? "", isThorough = chosen.length > 0, languages = isThorough ? chosen : READY.filter((x) => x !== "en");
if (folder) mkdirSync(folder, { recursive: true }); await service.fresh();
const en = flat(read("en")), KEY = new RegExp(`\\b(${[...new Set(Object.keys(en).map((key) => key.split(".")[0]))].join("|")})\\.[a-z]\\w+(\\.\\w+)*\\b`);

/* ---- What a state of the page has to keep to ---- */
// All that can be read, and what doesn't fit: [text, where], without the test panel
const looked = (page) => page.evaluate(() => {
  const texts = new Set([document.title]), bad = new Set(), W = innerWidth, NOT = "script,style,svg,#testpanel,#testbtn,#testmode,.testnote,[data-tset]";
  for (const e of document.querySelectorAll("[aria-label],[title],[placeholder],[alt],[label]")) if (!e.closest(NOT)) for (const a of ["aria-label", "title", "placeholder", "alt", "label"]) if (e.getAttribute(a)) texts.add(e.getAttribute(a));
  const clipped = (e, end) => { for (let p = e; p && p !== end; p = p.parentElement) if (/hidden|clip/.test(getComputedStyle(p).overflowX)) return true; return false; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const text = n.data.replace(/\s+/g, " ").trim(), e = n.parentElement; if (text.length < 2 || !e || e.closest(NOT)) continue;
    texts.add(text); if (e.closest(".vh,[hidden],[inert],option") || getComputedStyle(e).clipPath !== "none" || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const range = document.createRange(); range.selectNodeContents(n); const b = range.getBoundingClientRect(); if (!b.width || b.width < 2) continue;
    const say = (why) => bad.add(`${why}: "${text.slice(0, 70)}" in ${e.localName}.${[...e.classList].join(".")} < ${e.parentElement.localName}.${[...e.parentElement.classList].join(".")}`);
    const button = e.closest("button,a.btn,.wtag"); if (button && !e.closest("#pins,.mapv .lb") && !clipped(e, button)) { const q = button.getBoundingClientRect(); if (b.right > q.right + 1.5 || b.left < q.left - 1.5 || b.bottom > q.bottom + 3) say("out of its button"); }
    let scrolls = false; for (let p = e, k = 0; p && p !== document.body && k < 12; p = p.parentElement, k++) {
      const c = getComputedStyle(p), q = p.getBoundingClientRect(); if (/auto|scroll/.test(c.overflowX) && p.scrollWidth > p.clientWidth + 1) { scrolls = true; break; }
      if (/hidden|clip/.test(c.overflowX) && (b.right > q.right + 1.5 || b.left < q.left - 1.5)) { say("cut off"); scrolls = true; break; }
      if (c.position === "fixed") break;
    }
    if (!scrolls && (b.right > W + 1 || b.left < -1)) say("out of the window");
  }
  if (document.documentElement.scrollWidth > W + 1) bad.add(`the page is ${document.documentElement.scrollWidth - W} px too wide`);
  return { texts: [...texts], bad: [...bad] };
});
// Cut on purpose, in English too: the labels on the map, what is typed or picked in the search, rows and small cards, lessons
const MAY_CUT = /< (div\.rl|span\.b|span\.ht|span\.two|p\.line|div\.mapv|span\.lt|div\.db|div\.lb|div\.ax|span\.ttin|div\.fbtrap|div\.dr)$/;
// "{n} places" fits "12 places"
const formOf = (text) => new RegExp(`^${quoted(text).replace(/\{(\w+)\}/g, (_, name) => (name === "n" ? "[\\d.,’]+" : ".+?"))}$`);
function judge(language) {
  const own = flat(read(language)), mine = new Set(Object.values(own).map(plain)), english = new Map(), like = [], seen = new Set(), isOurs = (text) => mine.has(text) || forms.some((rule) => rule.test(text));
  const forms = Object.values(own).map(plain).filter((text) => /\{/.test(text) && text.replace(/\{\w+\}/g, "").trim()).map(formOf);
  for (const [key, value] of Object.entries(en)) { const text = plain(value); if (text.length < 3 || mine.has(text)) continue; if (/\{/.test(text)) { if (text.replace(/\{\w+\}/g, "").trim().length > 3) like.push([formOf(text), key]); } else english.set(text, key); }
  return async (page, name) => {
    test.where = name; const { texts, bad } = await looked(page);
    for (const raw of texts) {
      const text = plain(raw); if (seen.has(text)) continue; seen.add(text); test.count++;
      const key = english.get(text) ?? like.find(([rule]) => rule.test(text))?.[1]; if (key && !mine.has(text) && !KEEP.test(text)) check(false, `English: "${text.slice(0, 100)}" (${key})`);
      check(!/\{\w+\}|undefined|NaN|\[object|\d{6,}(\.\d+)? ?(km|min|分钟)/.test(text), `not filled in: "${text.slice(0, 100)}"`); check(!KEY.test(text) || /\.(ch|com|org|js|ics)\b/.test(text), `a key: "${text.slice(0, 100)}"`);
    }
    for (const text of bad) {
      const id = text.replace(/\d+/g, "0"), said = text.match(/^(?:cut off|out of its button): "(.*)" in /)?.[1]; if (seen.has(id) || (said && (!isOurs(said) || MAY_CUT.test(text)))) continue; seen.add(id); check(false, text);
    }
    if (folder && !shot.has(`${language} ${name}`)) { shot.add(`${language} ${name}`); await page.screenshot({ path: `${folder}/${language} ${name}.png`.replace(/[|>]/g, "-") }); }
  };
}
const KEEP = /^(Room Finder([,，] ?.*)?|Menu|Site|Studio|Buffet|Lounge)$/, shot = new Set(); // names, and "Room Finder" looks like "Room {room}"

/* ---- The pages and what opens on them ---- */
const PAGES = ["home", "study", "rooms", "mensa", "trends", "predict", "saved", "map", "timetable", "dayplan"];
const OPENS = { // page: what is pressed there
  home: ["#todayBtn", "#menuBtn", "#bellBtn"], study: [".trh [data-act=campsheet]", "[data-act=sortmenu]", "[data-act=fsheet]", "#main a[href^='#place']"], rooms: ["[data-act=fsheet]", "[data-act=sortmenu]", "#main a[href^='#room']", "#main a[href^='#bld']"],
  mensa: ["[data-act=fsheet]", "[data-act=sortmenu]", "#main a[href^='#dish']", "#main .rt", "#main [href^='#truck']"], trends: ["[data-act=fsheet]"], map: ["#mlist .li a, #mlist .li button", "[data-act=outside]"],
};
const closeAll = (page) => page.evaluate(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); document.querySelector("#bsback")?.click(); document.querySelector("#dmenu:popover-open")?.hidePopover(); });
const SIZES = { small: { width: 320, height: 640 }, phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
async function pages(language, size, look, theme) {
  const v = await visitor({ ...SIZES[size], theme: isSwapped ? { light: "dark", dark: "light" }[theme] : theme, kept: { lang: JSON.stringify(language), still: "true" } }), { page } = v;
  for (const p of PAGES) {
    await v.open(`#${p}`, p === "map" ? 5000 : 900); await look(page, `${size} ${p}`);
    for (const q of OPENS[p] ?? []) {
      const there = page.locator(q).first(); if (!await there.count()) continue;
      await there.evaluate((e) => e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))); await v.wait(450); await look(page, `${size} ${p} ${q.replace(/[^\w ]/g, "")}`); await closeAll(page); await v.wait(200);
      if (!(await page.evaluate(() => location.hash)).startsWith(`#${p}`)) { await page.evaluate((h) => { location.hash = h; }, `#${p}`); await v.wait(300); }
    }
  }
  // Settings: every section
  await v.open("#home"); await v.press("#menuBtn"); await v.press("#dmenu [data-act=prefs]"); await look(page, `${size} settings`);
  for (const at of await page.evaluate(() => [...document.querySelectorAll("dialog[open] [data-act=ppage]")].map((_, i) => i))) { await page.evaluate((i) => document.querySelectorAll("dialog[open] [data-act=ppage]")[i].click(), at); await v.wait(200); await look(page, `${size} settings ${at}`); }
  await v.ctx.close();
}

/* ---- Every state of test mode that has words of its own ---- */
const STATES = { // control: [pages to look at, what to open there]
  age: [["home", "study"]], only: [["home", "mensa", "rooms"]], places: [["home", "study"], "#main a[href^='#place']"], rooms: [["home", "rooms"], "#main a[href^='#room']"], mensas: [["home", "mensa"]], allergens: [["mensa"], "#main a[href^='#dish']"], dishwhen: [["mensa"], "#main a[href^='#dish']"],
  closures: [["home", "study", "rooms", "mensa", "predict"], "#main a[href^='#place'], #main a[href^='#room']"], trucks: [["mensa"], "#main [href^='#truck']"], trucklook: [["mensa"], "#main [href^='#truck']"], forecast: [["predict", "trends"]], certainty: [["trends"]], examhours: [["study"], "#main a[href^='#place']"],
  closing: [["study", "mensa"], "#main a[href^='#place'], #main a[href^='#dish']"], ratings: [["mensa"], "#main a[href^='#dish']"], said: [["study"], "#main a[href^='#place']"], weather: [["map"]], outside: [["map"], "[data-act=outside]"], offline: [["home"], "#bellBtn"], saved: [["saved"]],
  sync: [["home"], "prefs"], login: [["home"], "prefs"], exam: [["study"]], timetable: [["timetable"]], dayplan: [["dayplan"]], addapp: [["home"]], phone: [["home"]],
};
const FIRE = ["ttask", "ttnewer", "ttbroken", "ttharm", "addnow", "bellold", "belloff", "satmsg", "today", "where", "build", "menu", "filter", "sort", "prefs", "about", "message", "place", "room", "bld", "dish", "rate", "heart", "pin", "tomorrow", "past", "examday", "later", "back", "nostudy", "norooms", "nomensa", "notrend", "nohits"];
async function states(language, size, look) {
  const v = await visitor({ ...SIZES[size], theme: isSwapped ? "light" : "dark", kept: { lang: JSON.stringify(language), "test:app:lang": JSON.stringify(language) } }), { page } = v;
  await page.goto(`${v.home}?test=1#study`); await page.waitForFunction(() => window.testMode && document.querySelector('[data-tset="dayplan"]')?.options.length > 1); await v.wait(800);
  check(await page.evaluate(() => document.documentElement.lang) === (language === "zh" ? "zh-Hans" : language), `test mode is in ${language}`);
  const choose = async (id, value) => { await page.evaluate(([i, x]) => { const s = document.querySelector(`[data-tset="${i}"]`); s.value = x; s.dispatchEvent(new Event("change", { bubbles: true })); }, [id, value]); await v.wait(id === "timetable" || id === "dayplan" ? 1500 : 500); await page.waitForFunction(() => window.testMode && document.querySelector("#main > *")); };
  const go = async (hash, wait) => { await closeAll(page); await page.evaluate((h) => { if (location.hash !== h) location.hash = h; }, `#${hash}`); await v.wait(wait); };
  for (const [id, [on, open]] of Object.entries(STATES)) {
    for (const value of (await page.evaluate((i) => [...document.querySelector(`[data-tset="${i}"]`).options].map((o) => o.value), id)).filter(Boolean)) {
      await choose(id, value);
      for (const p of on) {
        await go(p, p === "map" ? 1200 : 350); const name = `${size} ${id} ${value} ${p}`; await look(page, name);
        const q = open === "prefs" ? "[data-tfire=prefs]" : open, there = q && page.locator(q).first(); if (q && await there.count()) { await there.evaluate((e) => e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))); await v.wait(500); await look(page, `${name} open`); }
      }
    }
    await closeAll(page); await choose(id, "");
  }
  for (const act of FIRE) { await go(/^tt/.test(act) ? "timetable" : "study", 300); await page.evaluate((a) => document.querySelector(`[data-tfire="${a}"]`).click(), act); await v.wait(900); await look(page, `${size} ${act}`); }
  await v.ctx.close();
}

/* ---- The tour, the privacy page ---- */
async function tour(language, size, look) {
  const v = await visitor({ ...SIZES[size], theme: isSwapped ? "light" : "dark", kept: { lang: JSON.stringify(language) } }), { page } = v; await v.ctx.addInitScript("globalThis.tourAtOnce = true;"); await v.open("#home"); await v.press("#menuBtn"); await v.press("#dmenu [data-act=tour]"); await page.waitForSelector("#tour [data-a=start]", { timeout: 30000 }); await v.wait(900); await look(page, `${size} tour`);
  await page.locator("#tour [data-a=start]").click();
  for (let n = 1; n <= 9; n++) { await v.wait(1500); await look(page, `${size} tour ${n}`); const next = page.locator("#tour .t-go"); if (!await next.count()) break; if (await page.locator("#tour [data-a=finish]").count()) break; await next.first().evaluate((e) => e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))); }
  check(await page.locator("#tour [data-a=finish]").count() === 1, "the tour came to its end"); await v.ctx.close();
}
async function privacy(language, size) {
  const v = await visitor({ ...SIZES[size], theme: isSwapped ? "light" : "dark", kept: { lang: JSON.stringify(language) } }), { page } = v; test.where = `${size} privacy ${language}`; await page.goto(`${v.home}privacy.html`); await v.wait(900);
  const words = read(`privacy/${language}`), left = await page.evaluate((list) => { const text = document.body.innerText.replace(/\s+/g, " "); return list.filter((x) => text.includes(x)); }, Object.entries(words).filter(([a, b]) => a !== b && !/</.test(a) && a.length > 12).map(([a]) => a));
  check(!left.length, `English: ${left.slice(0, 3)}`); check(await page.title() === words["Privacy · PolyUni Room Finder"], "its title"); check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "not too wide");
  if (folder) await page.screenshot({ path: `${folder}/${language} ${size} privacy.png` }); await v.ctx.close();
}

/* ---- The switch: Settings and menu, kept, and what happens without its file or with another browser ---- */
async function theSwitch(language) {
  const lang = (page) => page.evaluate(() => document.documentElement.lang.slice(0, 2)), v = await visitor({}), { page } = v; test.where = `switch to ${language}`;
  await v.open("#study"); check(await lang(page) === "en", "English first");
  await v.press("#menuBtn"); await v.press("#dmenu [data-act=language]"); await page.locator(`[data-act=speak][data-v=${language}]`).click(); await v.wait(1500); check(await lang(page) === language, "from the menu"); check(await page.evaluate(() => location.hash) === "#study", "it stays on its page");
  await v.press("#menuBtn"); await v.press("#dmenu [data-act=prefs]"); await page.locator("select[data-set=lang]").first().selectOption("en"); await v.wait(1500); check(await lang(page) === "en", "back in Settings");
  // without a connection the language stays, and Settings show it
  await page.route(new RegExp(`/i18n/${language}\\.json`), (r) => r.abort()); await v.press("#menuBtn"); await v.press("#dmenu [data-act=prefs]"); await page.locator("select[data-set=lang]").first().selectOption(language); await v.wait(600);
  check(await lang(page) === "en" && await page.locator("select[data-set=lang]").first().inputValue() === "en" && await page.evaluate(() => JSON.parse(localStorage.getItem("lang"))) === "en", "no connection: nothing changes"); check(/connection/.test(await v.text("#toast")), "and it says why"); await page.unroute(new RegExp(`/i18n/${language}\\.json`));
  await page.evaluate((x) => localStorage.setItem("lang", JSON.stringify(x)), language); await page.route(new RegExp(`/i18n/${language}\\.json`), (r) => r.fulfill({ status: 404, body: "" })); v.loaded.length = 0; await v.open("#study"); check(await lang(page) === "en" && /Study places/.test(await v.text("#main")), "without its file it is English");
  await v.ctx.close();
}

for (const language of languages) {
  const look = judge(language);
  if (READY.includes(language)) await theSwitch(language);
  await Promise.all([pages(language, "phone", look, "light"), pages(language, "desktop", look, "dark"), ...(isThorough ? [pages(language, "small", look, "dark")] : []), privacy(language, "phone")]);
  if (isThorough) { await Promise.all([states(language, "small", look), states(language, "desktop", look)]); await tour(language, "phone", look); await tour(language, "desktop", look); }
}
// On the first visit the browser's language decides, if the site has it completely
{
  const lang = (page) => page.evaluate(() => document.documentElement.lang.slice(0, 2)), v = await visitor({});
  for (const [own, wanted] of [[["it-CH", "en"], READY.includes("it") ? "it" : "en"], [["de-AT"], READY.includes("de") ? "de" : "en"], [["zh-TW", "en"], READY.includes("zh") ? "zh" : "en"], [["es", "fr-CH"], READY.includes("fr") ? "fr" : "en"], [["es"], "en"]]) {
    const ctx = await v.ctx.browser().newContext({ locale: own[0], serviceWorkers: "block" }), page = await ctx.newPage(); test.where = `first visit with ${own}`;
    await page.addInitScript((list) => Object.defineProperty(Navigator.prototype, "languages", { get: () => list }), own); await ctx.route((u) => u.origin !== new URL(URL0).origin, (r) => r.abort());
    await page.goto(`${URL0}#study`); await page.waitForSelector("#main .view"); check(await lang(page) === wanted, `${await lang(page)}, not ${wanted}`); await ctx.close();
  }
  await v.ctx.close();
}
finish("languages");
