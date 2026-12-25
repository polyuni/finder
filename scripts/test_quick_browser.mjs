// Quick links on the start page and in Settings, the flags next to the languages, and the shortcuts of the app icon, in the browser.
// Needs Playwright and data in site/data:  node scripts/test_quick_browser.mjs [folder for screenshots]
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { check as checkAll, finish, lowContrast, service, tooLow, tooWide, visitor } from "./browser_help.mjs";

await service.fresh();
const checker = (v) => (ok, what) => checkAll(ok, `${v.at}: ${what}`), LANGUAGES = ["en", "de", "fr", "it", "zh"];
const SIZES = [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1440, height: 900 }];
const settings = async (v, page) => { await v.press("#menuBtn"); await v.press("#dmenu [data-act=prefs]"); if (!v.phone) await v.press(`[data-act=ppage][data-v=${page}]`); };

/* ---- Quick links: the ones of the chosen university, in a new tab, closed once and for all, back from Settings ---- */
async function links(size) {
  const v = await visitor({ ...size, theme: size.width === 390 ? "light" : "dark" }), check = checker(v), { page } = v; v.at = `links ${size.width}`; await v.open("#home");
  const list = (box) => page.locator(`${box} .ql a`).evaluateAll((L) => L.map((a) => [a.textContent, a.href, a.target, a.rel, a.querySelector("img") === null])), all = await list(".qls");
  check(all.length === 12 && all.every(([name, href, target, rel, noPicture]) => name && href.startsWith("https://") && target === "_blank" && rel === "noopener" && noPicture), JSON.stringify(all));
  check((await tooWide(page, ".qls, .qls *")).length + (await lowContrast(page, ".qls *")).length + (await tooLow(page, ".qls a, .qls button")).length === 0, "fits, can be read and tapped");
  const inRow = await page.evaluate(() => { const T = [...document.querySelectorAll(".qls .ql")][0].children; return [...T].filter((t) => t.offsetTop === T[0].offsetTop).length; }); check(inRow === (v.phone ? 3 : 6), `${inRow} in a row`);
  await settings(v, "links"); check(JSON.stringify(await list("#plinks")) === JSON.stringify(all), "the same in Settings"); if (!v.phone) await v.press("[data-act=ppage][data-v=look]");
  for (const [uni, first] of [["eth", "myStudies"], ["uzh", "Module booking"]]) { await page.locator("select[data-set=uni]").selectOption(uni); await v.wait(300); for (const box of ["#plinks", ".qls"]) { const some = await list(box); check(some.length === 6 && some[0][0] === first, `${uni}, ${box}: ${some.map((x) => x[0])}`); } }
  await v.press("#prefs [data-act=close]"); await v.press(".qlx"); check(!await v.there(".qls") && /Settings/.test(await v.text("#toast")), "closed, with a word where it is"); await v.open("#home"); check(!await v.there(".qls"), "stays closed");
  await settings(v, "links"); const on = page.locator("[data-act=quickstart]"); check(await on.getAttribute("aria-checked") === "false", "Settings know it"); await on.click(); await v.press("#prefs [data-act=close]"); check(await v.there(".qls"), "back again"); await v.ctx.close();
}

/* ---- Flags: in every place where a language can be chosen, always with the name. hasEmoji: false as on Windows ---- */
const FLAG = { en: "gb", de: "de", fr: "fr", it: "it", zh: "cn" }, NAME = { en: "English", de: "Deutsch", fr: "Français", it: "Italiano", zh: "中文" };
async function flags(size, hasEmoji) {
  for (const lang of size.width === 320 ? LANGUAGES : ["en", "zh"]) {
    const v = await visitor({ ...size, theme: "light", kept: { lang: JSON.stringify(lang) } }), check = checker(v), { page } = v; v.at = `flags ${size.width} ${lang}${hasEmoji ? "" : " without emoji"}`;
    if (!hasEmoji) await v.ctx.addInitScript(() => { CanvasRenderingContext2D.prototype.fillText = () => {}; });
    const flagsIn = (q) => page.locator(`${q} img.flag`).evaluateAll((L) => L.filter((i) => i.checkVisibility()).map((i) => [i.src.match(/(\w+)\.svg$/)[1], i.naturalWidth > 0, i.alt, i.getAttribute("aria-hidden"), getComputedStyle(i).boxShadow !== "none"].join()));
    const good = (k) => `${FLAG[k]},true,,true,true`, select = async (box) => {
      const [now, ...options] = await page.locator(`${box} select[data-set=lang]`).evaluate((e) => [e.selectedOptions[0].textContent, ...[...e.options].map((o) => o.textContent)]), beside = (await flagsIn(`${box} .lsel`)).join("|");
      check(now.endsWith(NAME[lang]) && options.every((o, i) => o.endsWith(Object.values(NAME)[i])), `names: ${options}`); check(options.every((o) => /^\p{RI}{2} /u.test(o) === hasEmoji) && beside === (hasEmoji ? "" : good(lang)), `${box}: ${options} ${beside}`);
    };
    await v.open("#home"); await v.press("#menuBtn"); check((await flagsIn("#dmenu")).join() === good(lang) && (await v.text("#dmenu [data-act=language]")).includes(NAME[lang]), "the menu"); await v.shot(`${size.width}-${lang}-menu`);
    await v.press("#dmenu [data-act=language]"); await v.wait(300); check((await flagsIn("#bsheet")).join("|") === LANGUAGES.map(good).join("|") && (await v.text("#bsheet .langs button")) === Object.values(NAME).join(" | "), `the list: ${await flagsIn("#bsheet")}`); await v.shot(`${size.width}-${lang}-list`);
    await v.press("#bsheet .bsx"); await settings(v, "look"); await page.locator("#prefs select[data-set=lang]").scrollIntoViewIfNeeded(); await select("#prefs"); check(!(await tooWide(page, "#plook .srow, #plook .psel")).length && await page.locator("#prefs .lsel select").evaluate((e) => { const c = Object.assign(document.createElement("canvas").getContext("2d"), { font: getComputedStyle(e).font }), s = getComputedStyle(e); return c.measureText(e.selectedOptions[0].textContent).width <= e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) + 1; }), "Settings: the name isn’t cut"); await v.shot(`${size.width}-${lang}-settings${hasEmoji ? "" : "-own"}`);
    // the welcome card of the tour
    await v.press("#prefs [data-act=close]"); await page.evaluate(() => { location.hash = "#tour"; }); await page.waitForSelector("#tour .t-lang select", { timeout: 20000 });
    await page.waitForFunction(() => { const y = document.querySelector("#tour .t-modal").getBoundingClientRect().top, was = globalThis.cardAt; globalThis.cardAt = y; return y === was && y < innerHeight / 2; }, null, { polling: 300, timeout: 20000 }); // it has come up
    await select("#tour");
    const box = await page.evaluate(() => { const c = document.querySelector("#tour .t-modal"), r = c.getBoundingClientRect(), l = c.querySelector(".t-lang").getBoundingClientRect(); return { top: r.top, bottom: r.bottom, high: innerHeight, over: c.scrollHeight - c.clientHeight, left: l.left - r.left, right: r.right - l.right, others: [...c.querySelectorAll("h2, svg[width='64'], button")].filter((e) => { const x = e.getBoundingClientRect(); return e.checkVisibility() && x.top < l.bottom && x.bottom > l.top && x.left < l.right && x.right > l.left; }).map((e) => e.localName) }; });
    check(box.top >= 0 && box.bottom <= box.high && box.over <= 0 && box.left >= 0 && box.right >= 0 && !box.others.length, `the welcome card: ${JSON.stringify(box)}`); await v.shot(`${size.width}-${lang}-welcome${hasEmoji ? "" : "-own"}`); await v.ctx.close();
  }
}

/* ---- Holding the app's icon on Android: every shortcut has its icon, in the size it says, and leads to its page ---- */
async function shortcuts() {
  const site = new URL("../site/", import.meta.url), { shortcuts: all, scope } = JSON.parse(readFileSync(new URL("site.webmanifest", site))); assert.deepEqual(all.map((s) => s.url), ["./#study", "./#rooms", "./#mensa", "./#map"]); assert.equal(scope, "./");
  const v = await visitor({}), check = checker(v); v.at = "shortcuts";
  for (const { name, url, icons: [icon] } of all) {
    const png = readFileSync(new URL(icon.src, site)); check(existsSync(new URL(icon.src, site)) && `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}` === icon.sizes, `${name}: its icon`);
    await v.open(url.slice(2), 300); check(await v.page.locator(`#tabs a[href="${url.slice(2)}"][aria-current=page]`).count() === 1, `${name}: ${v.page.url()}`);
  }
  await v.ctx.close();
}

await Promise.all([shortcuts(), ...SIZES.map(links), flags(SIZES[0], true), flags(SIZES[2], false), flags(SIZES[0], false)]);
await finish("quick links, flags and shortcuts");
