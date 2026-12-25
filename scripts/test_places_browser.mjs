// Ratings and reports of places in the browser: the real site and the real Worker (sync/worker.js) behind it, with a pretend KV and D1.
// Needs Playwright, data in site/data and the SQLite of Node (22.5 or newer):  node scripts/test_places_browser.mjs [folder for screenshots]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { execSync } from "node:child_process";
import { fakeD1, fakeKv } from "./fake_cloudflare.mjs";

const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"))); }
const SITE = new URL("../site/", import.meta.url).pathname, SHOTS = process.argv[2], SERVICE = "polyuni-sync";
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try { const body = await readFile(join(SITE, path.endsWith("/") ? `${path}index.html` : path)); res.writeHead(200, { "Content-Type": TYPE[extname(path)] || (path.endsWith("/") ? "text/html" : "text/plain") }); res.end(body); } catch { res.writeHead(404); res.end(); }
}).listen(0);
await new Promise((ok) => server.once("listening", ok));
const URL0 = `http://localhost:${server.address().port}/`, ORIGIN = new URL(URL0).origin;

/* ---- One clock for the Worker and the pages: a normal Wednesday morning ---- */
const realNow = Date.now; let ahead = 0;
Date.now = () => realNow() + ahead;
const setClock = (iso) => { ahead = Date.parse(iso) - realNow(); };
const NOON = "2026-12-16T11:00:00Z";
const shiftClock = (ms) => { // runs in the page, before anything else
  const Real = Date; globalThis.ahead = ms;
  globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + globalThis.ahead); } static now() { return Real.now() + globalThis.ahead; } };
};

/* ---- The service ---- */
let env, worker, workers = 0;
const fresh = async ({ db = true } = {}) => { env = { FAVS: fakeKv(), ...(db ? { DB: await fakeD1() } : {}) }; worker = (await import(`../sync/worker.js?browser${++workers}`)).default; };
const device = (n) => `device${String(n).padStart(14, "0")}`;
const others = (path, body) => worker.fetch(new Request(`https://x${path}`, { method: "POST", headers: { Origin: ORIGIN }, body: JSON.stringify(body) }), env);
const report = async (place, kind, ...people) => { for (const n of people) await others("/places/report", { device: device(n), place, kind }); };

const problems = [], browser = await chromium.launch({ proxy: { server: "http://127.0.0.1:9", bypass: "localhost" } });
let count = 0, where = "";
const check = (ok, what) => { count++; if (!ok) problems.push(`${where}: ${what}`); };

// A new visitor. service: "real" (the Worker), or a function that answers instead of it
async function visitor({ width = 390, height = 844, theme = "dark", service = "real" } = {}) {
  const phone = width <= 760, ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", isMobile: phone, hasTouch: phone }), page = await ctx.newPage(), asked = [];
  await ctx.addInitScript(shiftClock, ahead);
  await ctx.addInitScript((t) => { if (location.protocol === "about:") return; localStorage.setItem("theme", JSON.stringify(t)); localStorage.setItem("tour", '{"done":true}'); localStorage.setItem("addApp", '{"off":true}'); }, theme);
  const v = { page, ctx, asked, service };
  await ctx.route((u) => u.origin !== ORIGIN, async (r) => {
    const q = r.request(), url = new URL(q.url()); if (!url.hostname.startsWith(SERVICE)) return r.abort();
    if (q.method() !== "OPTIONS") asked.push(`${q.method()} ${url.pathname}`);
    if (v.service !== "real") return v.service(r);
    const res = await worker.fetch(new Request(q.url(), { method: q.method(), headers: { Origin: ORIGIN }, body: q.postData() || undefined }), env);
    return r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  page.on("pageerror", (e) => problems.push(`${where}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(`${where}: ${m.text()}`); }); // photos of other sites are blocked here
  v.open = async (hash) => { await page.goto("about:blank"); await page.goto(`${URL0}${hash}`); /* loaded again, also at the same address */ await page.waitForFunction(() => document.querySelector("#main .card, #main .bld, #main .none-yet")); await page.waitForTimeout(500); };
  v.go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(450); };
  v.text = (q) => page.evaluate((x) => [...document.querySelectorAll(x)].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s+/g, " ").trim()).join(" | "), q);
  v.press = async (q) => { await page.locator(q).first().scrollIntoViewIfNeeded(); await page.locator(q).first().click(); await page.waitForTimeout(250); };
  v.shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`) }); };
  return v;
}
const BOX = '#sheet [data-said="box"]', NOTE = '#sheet [data-said="note"]';
// The keys of the first cards, and what everything else on the page says (order and official state): it must never change by a report
const keysOn = (v, part) => v.page.$$eval(`#main [data-said="${part}"]`, (L) => L.map((e) => e.dataset.key));
const withoutSaid = (v) => v.page.evaluate(() => { const c = document.querySelector("#main").cloneNode(true); c.querySelectorAll(".said").forEach((e) => { e.textContent = ""; }); return c.textContent.replace(/\s+/g, " "); });

/* ---- Nothing of it is there: an older service, one that can't be reached, one without its database, one that answers nonsense ---- */
setClock(NOON);
const json = (body, status = 200) => (r) => r.fulfill({ status, json: body, headers: { "access-control-allow-origin": "*" } });
for (const [name, service, db] of [["old service", json({ ratings: {} })], ["not reachable", (r) => r.abort()], ["no database", "real", false], ["an error", json({ error: "x" }, 500)], ["nonsense", (r) => r.fulfill({ status: 200, body: "<html>", headers: { "access-control-allow-origin": "*" } })]]) {
  where = name; await fresh({ db: db !== false }); const v = await visitor({ service });
  const loaded = []; v.page.on("request", (q) => { if (/js\/places\//.test(q.url())) loaded.push(q.url()); });
  await v.open("#study"); const [key] = await keysOn(v, "stars"); check(key?.startsWith("space:"), "no spots on the cards");
  await v.go("#place-0"); check(await v.text(".said") === "" && await v.page.locator(".said:not(:empty)").count() === 0, `something is there: ${await v.text(".said")}`);
  check(await v.page.evaluate(() => [...document.querySelectorAll(".said")].every((e) => e.getBoundingClientRect().height === 0)), "an empty box");
  await v.go("#room-0"); check(await v.page.locator(".said:not(:empty)").count() === 0, "something in the popup of a classroom");
  check(!loaded.length, "js/places is loaded for nothing"); check(v.asked.every((x) => x === "GET /ratings") && v.asked.length === 1, `asked: ${v.asked}`);
  await v.ctx.close();
}

/* ---- The whole way, on each screen and in both looks ---- */
// Not for what stands on a photo: --on-photo on --photo-veil, as the walking time does
const contrast = (page, q) => page.evaluate((sel) => {
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const light = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const under = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c[3] > .98) return c; } return rgba("white"); };
  return [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility() && !e.closest(":disabled, .wpill") && e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((e) => {
    const [a, b] = [light(rgba(getComputedStyle(e).color)), light(under(e))]; return [e.textContent.trim().slice(0, 30), Math.round((Math.max(a, b) + .05) / (Math.min(a, b) + .05) * 100) / 100];
  }).filter(([, c]) => c < 4.5);
}, q);
const tooWide = (page) => page.evaluate(() => [document.documentElement, ...document.querySelectorAll("#sheet, #sheet .pd, #sayPopup :is(.sch, .chips, .scn), .said")].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => `${e.id || e.className} ${e.scrollWidth} > ${e.clientWidth}`));

async function wholeWay(width, height, theme) {
  where = `${width} ${theme}`; await fresh(); const v = await visitor({ width, height, theme }), { page } = v;
  await v.open("#study"); check(v.asked.join() === "GET /ratings", `one request at the start: ${v.asked}`);
  const [key] = await keysOn(v, "stars"), before = await withoutSaid(v), card = `#main .card:has([data-key="${key}"])`, CARD = `${card} .said`;
  const link = await page.getAttribute(`${card} h3 a`, "href"), name = await v.text(`${card} h3`); check(await v.text(CARD) === "", "an average that nobody gave");
  // stars
  await v.go(link); const state = await v.text("#sheet .big3"); check(/^Rate this place No ratings yet Tap a star\. Nobody sees that it was you\. Something wrong here today\? Report$/.test(await v.text(BOX)), `at first the popup says "${await v.text(BOX)}"`); check(await v.text(NOTE) === "", "a note without reports");
  await v.press("#sheet [data-k=say4]"); check(/4\.0 on average, 1 rating Thank you! Your rating counts\. Remove my rating/.test(await v.text(BOX)), `after 4 stars: "${await v.text(BOX)}"`);
  check(await page.$$eval("#sheet .dstars [aria-pressed=true]", (L) => L.length) === 4, "4 stars aren't lit"); check(/^4/.test(await v.text(CARD)) || (await page.textContent(CARD)).startsWith("4"), "the card doesn't have the average");
  await others("/places/rate", { device: device(2), place: key, stars: 5 });
  // a report, alone: nobody else is told
  await v.press("#sheet [data-act=sayreport]"); check(await page.locator("#sayPopup").evaluate((d) => d.open), "no popup to choose"); check((await v.text("#sayPopup")).startsWith(`Report a problem ${name} Closed Full No Wi-Fi No power Too noisy Something else is broken`), `the popup says "${await v.text("#sayPopup")}"`);
  check(await page.locator("#sayPopup .scok").isDisabled(), "it can be sent without a choice"); check(!(await tooWide(page)).length, `too wide: ${await tooWide(page)}`); await v.shot(`${width}-${theme}-choose`);
  const small = await page.$$eval("#sayPopup .chip, #sayPopup .schx", (L) => L.filter((e) => e.getBoundingClientRect().height < 40).length); check(!small, `${small} buttons are too low to tap`);
  await v.press("#sayPopup [data-v=closed]"); check(!(await contrast(page, "#sayPopup *")).length, `contrast in the popup: ${JSON.stringify(await contrast(page, "#sayPopup *"))}`);
  await v.press("#sayPopup .scok"); check(!await page.locator("#sayPopup").evaluate((d) => d.open), "the popup stays open"); check(/Thank you! Others see it once 2 people report the same\. Take it back/.test(await v.text(BOX)), `after the report: "${await v.text(BOX)}"`);
  check(await page.evaluate(() => document.activeElement?.dataset.act) === "sayundo", "the keyboard is lost after sending"); check(await v.text(NOTE) === "", "one report alone is shown");
  // two more people
  await report(key, "closed", 2, 3); await report(key, "wifi", 4, 5); await report(key, "noise", 6);
  await v.open("#study"); check(await v.text(`${card} .saytag`) === "3 reported: closed", `the card says "${await v.text(`${card} .saytag`)}"`); check(await withoutSaid(v) === before, "the order or something else on the page changed");
  check(!(await tooWide(page)).length, `too wide: ${await tooWide(page)}`); check(!(await contrast(page, ".said, .said *")).length, `contrast on the cards: ${JSON.stringify(await contrast(page, ".said, .said *"))}`);
  await page.locator(card).scrollIntoViewIfNeeded(); await v.shot(`${width}-${theme}-card`);
  await v.go(link); check(await v.text(NOTE) === "3 people reported: closed today 2 people reported: no Wi-Fi today From people who use this site. Not official.", `the note says "${await v.text(NOTE)}"`);
  check(await v.text("#sheet .big3") === state, "the official state changed"); check(/4\.5 on average, 2 ratings You gave it 4 stars\. Remove my rating You reported: closed today\. Take it back/.test(await v.text(BOX)), `the popup later: "${await v.text(BOX)}"`);
  check(!(await tooWide(page)).length, `too wide: ${await tooWide(page)}`); check(!(await contrast(page, "#sheet .said *")).length, `contrast in the popup of the place: ${JSON.stringify(await contrast(page, "#sheet .said *"))}`); await v.shot(`${width}-${theme}-place`);
  // taking both back
  await v.press("#sheet [data-act=sayundo]"); check(/Your report is taken back\. Report/.test(await v.text(BOX)), `taken back: "${await v.text(BOX)}"`); check((await v.text(NOTE)).startsWith("2 people reported: closed today"), "it isn't one less");
  await v.press("#sheet [data-act=sayunrate]"); check(/5\.0 on average, 1 rating Your rating is removed\./.test(await v.text(BOX)), `removed: "${await v.text(BOX)}"`); check(await page.$$eval("#sheet .dstars [aria-pressed=true]", (L) => L.length) === 0, "stars are still lit");
  check(await page.evaluate(() => JSON.stringify([localStorage.placeStars, JSON.parse(localStorage.placeReports).kinds])) === '["{}",{}]', "something of it is still kept");
  // a classroom
  await v.go("#rooms"); await page.evaluate(() => { if (document.querySelector("#sheet").open) document.querySelector("#sheet").close(); }); const [room] = await keysOn(v, "short"), row = `#main .row:has([data-key="${room}"])`; await v.go(await page.getAttribute(`${row} a`, "href"));
  check(await v.text(BOX) === "Something wrong here today? Report", `a classroom: "${await v.text(BOX)}"`); await v.press("#sheet [data-act=sayreport]"); check(/Report a problem .+ Room was locked It counts for today only/.test(await v.text("#sayPopup")), `a classroom, the popup: "${await v.text("#sayPopup")}"`);
  await v.press("#sayPopup .scok"); await report(room, "locked", 2); await v.open("#rooms"); check(await v.text(`${row} .saytag`) === "2 reported: locked", `the row says "${await v.text(`${row} .saytag`)}"`); check(!(await tooWide(page)).length, `too wide: ${await tooWide(page)}`);
  await page.locator(row).scrollIntoViewIfNeeded(); await v.shot(`${width}-${theme}-rooms`);
  await v.go(await page.getAttribute(`${row} a`, "href")); check((await v.text(NOTE)).startsWith("2 people reported: locked today"), `the note of a classroom says "${await v.text(NOTE)}"`); check(/You reported: locked today\. Take it back/.test(await v.text(BOX)), `your report: "${await v.text(BOX)}"`);
  await v.shot(`${width}-${theme}-room`); await v.ctx.close();
}
for (const [w, h, theme] of [[390, 844, "dark"], [390, 844, "light"], [1440, 900, "dark"], [1440, 900, "light"], [320, 568, "dark"], [320, 568, "light"]]) await wholeWay(w, h, theme);

/* ---- By keyboard alone ---- */
{
  where = "keyboard"; await fresh(); const v = await visitor({ width: 1440, height: 900 }), { page } = v; await v.open("#study"); await v.go("#place-0");
  await page.locator("#sheet [data-k=say3]").focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(250); check(await page.evaluate(() => document.activeElement?.dataset.k) === "say3", "the star loses the keyboard");
  await page.locator("#sheet [data-act=sayunrate]").focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(250); check(await page.evaluate(() => document.activeElement?.dataset.k) === "say1", "after removing it the keyboard is lost");
  await page.locator("#sheet [data-act=sayreport]").focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(250); await page.keyboard.press("Escape"); await page.waitForTimeout(250);
  check(await page.evaluate(() => [document.querySelector("#sayPopup").open, document.querySelector("#sheet").open, document.activeElement?.dataset.act].join()) === "false,true,sayreport", "Escape closes more than the choice");
  await v.ctx.close();
}

/* ---- It can't be sent: said, not kept, and another try works ---- */
{
  // no answer: it is kept on the device and sent later by itself (js/offline/outbox.js, more in test_offline_browser.mjs). Too many: said, not kept
  where = "sending fails"; await fresh(); const v = await visitor(), { page } = v; await v.open("#study"); await v.go("#place-0"); const LATER = /Saved on this device\. It is sent by itself/, waits = () => page.evaluate(() => localStorage.getItem("outbox"));
  const lit = () => page.$$eval("#sheet .dstars [aria-pressed=true]", (L) => L.length);
  v.service = json({ error: "too many for now" }, 429); await v.press("#sheet [data-k=say5]"); check(/That’s a lot for now, so it wasn’t sent/.test(await v.text(BOX)), `too many: "${await v.text(BOX)}"`); check(await lit() === 0 && await waits() === null, "the stars look as if they counted");
  await v.press("#sheet [data-act=sayreport]"); await v.press("#sayPopup [data-v=full]"); await v.press("#sayPopup .scok"); check(/That’s a lot for now/.test(await v.text("#sayPopup")) && await page.locator("#sayPopup [data-v=full]").getAttribute("aria-pressed") === "true", `the choice is gone: "${await v.text("#sayPopup")}"`); await v.shot("failed");
  check(!(await contrast(page, "#sayPopup *, #sheet .said *")).length, "contrast of the message");
  v.service = (r) => r.abort(); await v.press("#sayPopup .scok"); check(LATER.test(await v.text(BOX)) && /if there is internet again today/.test(await v.text(BOX)), `no answer: "${await v.text(BOX)}"`);
  await v.press("#sheet [data-k=say4]"); check(LATER.test(await v.text(BOX)) && await lit() === 4 && !!await waits(), `the stars don't wait: "${await v.text(BOX)}"`);
  v.service = "real"; await v.press("#sheet [data-k=say5]"); check(/Your rating counts/.test(await v.text(BOX)) && !Object.keys(JSON.parse(await waits()).stars).length, "the next try doesn't work, or the older one still waits");
  await v.ctx.setOffline(true); await v.press("#sheet [data-k=say2]"); check(LATER.test(await v.text(BOX)), `offline: "${await v.text(BOX)}"`); check(await lit() === 2, "offline: the stars");
  await v.ctx.setOffline(false); for (let i = 0; i < 20 && await waits(); i++) await page.waitForTimeout(250); check(await waits() === null, `online again it isn't sent: ${await waits()}`); await v.ctx.close();
}

/* ---- Midnight in Zurich while the page and a popup stay open; another day picked ---- */
for (const [before, day] of [["2026-12-16T22:59:56Z", "winter"], ["2027-07-07T21:59:56Z", "summer"]]) {
  where = `midnight, ${day}`; setClock(before.replace(/\d\d:59:56Z/, "10:00:00Z")); await fresh();
  const v = await visitor(), { page } = v; await v.open("#study"); const [key] = await keysOn(v, "stars"); await report(key, "closed", 2, 3); await v.open("#study");
  const card = `#main .card:has([data-key="${key}"])`; check(await v.text(`${card} .saytag`) === "2 reported: closed", "not on the card"); await v.go(await page.getAttribute(`${card} h3 a`, "href"));
  await v.press("#sheet [data-act=sayreport]"); await v.press("#sayPopup [data-v=closed]"); await v.press("#sayPopup .scok"); check((await v.text(NOTE)).startsWith("3 people reported: closed today"), "not in the popup");
  setClock(before); await page.evaluate((ms) => { globalThis.ahead = ms; dispatchEvent(new Event("pageshow")); }, ahead); await page.waitForTimeout(400); // pageshow: the page looks at the clock again
  check((await v.text(NOTE)).startsWith("3 people reported"), "gone too early"); await page.waitForTimeout(1200);
  const asked = v.asked.length; await page.evaluate(() => { globalThis.ahead += 4000; dispatchEvent(new Event("pageshow")); }); await page.waitForTimeout(400); ahead += 4000;
  check(await v.text(NOTE) === "" && /Something wrong here today\? Report/.test(await v.text(BOX)), `after midnight: "${await v.text(NOTE)}", "${await v.text(BOX)}"`); check(v.asked.length === asked, "it needed the network for that");
  check(await page.$$eval("#main .saytag", (L) => L.length) === 0, "still on the cards"); await v.ctx.close();
}
{
  where = "another day"; setClock(NOON); await fresh(); const v = await visitor({ width: 1440, height: 900 }), { page } = v; await v.open("#study"); const [key] = await keysOn(v, "stars"); await report(key, "full", 2, 3); await others("/places/rate", { device: device(2), place: key, stars: 5 }); await v.open("#study");
  const link = await page.getAttribute(`#main .card:has([data-key="${key}"]) h3 a`, "href"); check(await page.locator("#main .saytag").count() === 1, "not there today");
  await v.press("#todayBtn"); await page.evaluate(() => { const L = [...document.querySelectorAll("[data-act=tdday]")]; L[L.findIndex((b) => b.getAttribute("aria-pressed") === "true") + 1].click(); }); await v.press("[data-act=tdgo]"); await page.waitForTimeout(400);
  check(await page.locator("#nowBtn").isVisible(), "no other day is picked"); check(await page.locator("#main .saytag").count() === 0, "today's reports on another day"); check(await page.locator("#main .ph .wpill").count() === 1, "the average is gone on another day");
  await v.go(link); check(await v.text(NOTE) === "" && /^Rate this place/.test(await v.text(BOX)) && !/Report/.test(await v.text(BOX)), `the popup on another day: "${await v.text(NOTE)}", "${await v.text(BOX)}"`); await v.ctx.close();
}

/* ---- The guided tour shows nothing of it ---- */
{
  where = "tour"; await fresh(); const v = await visitor({ width: 1440, height: 900 }), { page } = v; await v.open("#study"); const [key] = await keysOn(v, "stars"); await report(key, "closed", 2, 3); await v.open("#study"); check(await page.locator("#main .saytag").count() === 1, "not there before the tour");
  await page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=tour]").click(); }); await page.waitForSelector("#tour", { state: "attached", timeout: 15000 }); await page.waitForTimeout(1500); await page.keyboard.press("Enter"); await page.waitForTimeout(2500);
  check(await page.locator(".said:not(:empty)").count() === 0, "reports in the tour"); await v.ctx.close();
}

await browser.close(); server.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : `places in the browser ok: ${count} checks`);
process.exit(problems.length ? 1 : 0);
