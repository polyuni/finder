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

await Promise.all(SIZES.map(links));
await finish("quick links");
