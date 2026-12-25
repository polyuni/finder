// TEST MODE: switches every control of the panel, on a phone and a desktop, and reports errors in the console.
// Needs Playwright and data in site/data:  node scripts/test_testmode.mjs [folder for screenshots]
// Its parts don't depend on each other and run at the same time, each in its own browser. ONLY=phone-menus runs one.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { execSync } from "node:child_process";

const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"))); }
const SITE = new URL("../site/", import.meta.url).pathname, SHOTS = process.argv[2];
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try { const body = await readFile(join(SITE, path.endsWith("/") ? `${path}index.html` : path)); res.writeHead(200, { "Content-Type": TYPE[extname(path)] || (path.endsWith("/") ? "text/html" : "text/plain") }); res.end(body); } catch { res.writeHead(404); res.end(); }
}).listen(0);
await new Promise((ok) => server.once("listening", ok));
const URL0 = `http://localhost:${server.address().port}/`;
const REAL = { theme: '"dark"', favs: '["space:my real one"]', dishes: '{"curry":{"fav":true}}', addApp: '{"installed":true}', syncCode: '"blue-tiger-4821"', favsRev: "5", likesSeeded: "true" };

const problems = [], PICTURES = ["bellold", "belloff", "addnow", "nostudy", "rate"];
let count = 0;
const MAP = ["map3d", "outside", "season", "weather", "effects", "seasonfx", "motion", "sun", "lights", "parts"]; // menus that change the 3D map
// For the menus a weaker graphics card: everything on the map is still drawn, with coarser shadows and rougher edges. The map is drawn
// in software here, and most of the time of this check goes into that
const WEAK = `{
  const look = HTMLCanvasElement.prototype.getContext, ask = WebGL2RenderingContext.prototype.getParameter;
  HTMLCanvasElement.prototype.getContext = function (kind, o) { return look.call(this, kind, /webgl/.test(kind) ? { ...o, antialias: false } : o); };
  WebGL2RenderingContext.prototype.getParameter = function (p) { const v = ask.call(this, p); return p === this.MAX_TEXTURE_SIZE ? Math.min(v, 1024) : v; };
}`;
const MENUPARTS = 4, SCREENS = { phone: { width: 390, height: 844 }, desktop: { width: 1440, height: 900 } };
async function part(name, step) {
  // a dead proxy: whatever a page asks of another site ends here
  const browser = await chromium.launch({ proxy: { server: "http://127.0.0.1:9", bypass: "localhost" } }), viewport = SCREENS[name], t0 = Date.now(); let where = `${name}, start`;
  const ctx = await browser.newContext({ viewport, serviceWorkers: "block", isMobile: name === "phone", hasTouch: name === "phone", deviceScaleFactor: step.startsWith("menus") ? .5 : SHOTS ? 2 : 1 }); // menus: the same layout, but the map (drawn in software) in half the pixels
  if (step.startsWith("menus")) await ctx.addInitScript(WEAK);
  const sent = [], page = await ctx.newPage();
  // other sites stay out of it; the sync service answers with an empty list
  await ctx.route((u) => u.origin !== new URL(URL0).origin, (r) => {
    const q = r.request(); if (q.method() !== "GET" && q.method() !== "OPTIONS") sent.push(`${q.method()} ${q.url()}`);
    return /\/(favs|ratings)/.test(q.url()) ? r.fulfill({ json: { favs: ["space:my real one"], updated: 5, likes: { d: { curry: { fav: true } }, at: {} }, ratings: {}, versions: [] }, headers: { "access-control-allow-origin": "*" } }) : r.abort();
  });
  page.on("pageerror", (e) => problems.push(`${where}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error" || /Failed to load resource|net::ERR/.test(m.text())) return; // photos of other sites
    if (/3D map/.test(where) && /WebGL/i.test(m.text())) return; // three.js says so itself when the map is made to fail
    problems.push(`${where}: ${m.text()}`);
  });
  const check = (ok, what) => { if (!ok) problems.push(`${name}: ${what}`); };
  const settled = async () => { await page.waitForTimeout(350); await page.waitForLoadState("load"); await page.waitForFunction(() => window.testMode && document.querySelector('[data-tset="season"]')?.options.length > 1); };
  const openPanel = async () => {
    await page.evaluate(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); document.querySelector("#bsheet .mpx, #bsheet [data-act=sheetx]")?.click(); document.querySelector("#bsback")?.click(); });
    if (await page.locator("#testbtn").isVisible()) await page.evaluate(() => document.querySelector("#testbtn").click());
  };
  // one of the panel's clock buttons: "noon" is noon on the next normal weekday, "now" the real time again
  const setClock = async (k) => {
    await openPanel(); await page.evaluate((x) => document.querySelector(`[data-tclock="${x}"]`).click(), k); await page.waitForTimeout(900);
    await page.waitForFunction((on) => !!document.querySelector('#testpanel [data-toff="clock"]') === on, k !== "now");
  };
  const shot = async (id) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}-${id}.png`) }); };

  const half = (L) => L.filter((_, i) => i % 2 === (step.endsWith("2") ? 1 : 0)); // the two halves run side by side
  // The menus in parts that take about as long: the longest first, each into the part with the least to do. A choice on the map takes 5 times as long
  const share = (menus) => {
    const P = Array.from({ length: MENUPARTS }, () => ({ ids: [], n: 0 }));
    for (const [id, n] of menus.map(([id, n]) => [id, n * (MAP.includes(id) ? 5 : 1) + (id === "age" ? 6 : 0)]).sort((a, b) => b[1] - a[1])) { const p = P.reduce((a, b) => b.n < a.n ? b : a); p.ids.push(id); p.n += n; }
    return P[step.slice(-1) - 1].ids;
  };
  // the app's own settings, past test mode's sandbox (a frame has its own, untouched localStorage)
  const kept = () => page.evaluate((keys) => { const f = document.createElement("iframe"); document.body.append(f); const s = f.contentWindow.localStorage, out = Object.fromEntries(keys.map((k) => [k, s.getItem(k)])); f.remove(); return JSON.stringify(out); }, Object.keys(REAL));
  const goTo = (hash, ms) => page.evaluate((x) => { location.hash = x; }, hash).then(() => page.waitForTimeout(ms));
  // what the real site has saved, before test mode is ever opened
  await page.goto(URL0); await page.evaluate((x) => { localStorage.clear(); for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v); }, REAL);
  await page.goto(`${URL0}?test=1#study`); await settled();
  check(await page.locator("#testpanel").isVisible(), "the panel opens"); const before = await kept();
  await page.goto(`${URL0}#study`); await settled(); // remembered without ?test=1

  // What a page shows of closures: how many open and closed things, and how many of them say "opening hours may differ"
  const closedOn = async (hash, thing) => {
    await goTo(hash, 200);
    return page.evaluate((q) => {
      document.querySelector("#res :is([data-act=more], [data-act=bmore])")?.click();
      const L = [...document.querySelectorAll(`#res ${q}`)], note = (E) => E.filter((e) => e.querySelector(".hnote")).length, [off, on] = [true, false].map((x) => L.filter((e) => e.classList.contains("off") === x));
      return { on: on.length, off: off.length, noteOn: note(on), noteOff: note(off), text: document.querySelector("#res").textContent };
    }, thing);
  };
  const TRUCKS = { open: [/Open until/, true], later: [/Opens at/, true], left: [/Was here until/, true], sold: [/Sold out/, true], cancelled: [/Cancelled/, true], unsure: [/Not confirmed/, true], season: [/^Food trucks \S+No food trucks at ETH until \d+ \w+\.$/, false], none: [/No food trucks today\./, false] };
  const NEAREST = /^Nearest: \d+ min/, NOT = /^Not available right now$/, OUTSIDE = {
    many: [NEAREST, NEAREST, /^\d+ on this campus, \d+ minutes ago$/], none: [/^None near/, /^None near/, /^None on this campus/], old: [NEAREST, NEAREST, /^Not live, last data 40 minutes ago$/], down: [NOT, NOT, NOT],
  };
  // what the pages say with each choice: the reports on the cards of study places and on the classrooms
  // The login by email: what Settings show, and what they say after a code was typed (or an address, if they ask for one)
  const LOGIN = {
    on: [/Send me a code/, /We sent a code to a@b\.ch/], limit: [/Send me a code/, /No more codes can be sent today/], ended: [/You were logged out/, /We sent a code to a@b\.ch/],
    sent: [/We sent a code to kim@example\.ch/, /Logged in with your email|Switch to your account/], wrong: [/We sent a code/, /This code is wrong. You can try 4 more times/], tries: [/We sent a code/, /Too many wrong codes/],
    expired: [/We sent a code/, /doesn’t work any more/], down: [/We sent a code/, /The service doesn’t answer/], in: [/Logged in with your email/], other: [/Switch to your account’s sync code\?/],
  };
  const SAID = { closed: ["3 reported: closed", ""], full: ["4 reported: full", ""], broken: ["5 reported: no Wi-Fi", ""], locked: ["", "3 reported: locked"] };
  // The timetable: what its page says at that time
  const TABLE = {
    before: /22 to 26 February 2027.*Your first lesson is on Monday 22 February/, week: /12 to 16 April 2027.*Now, 14:05/, skip: /12 to 16 April 2027.*Juggling for Engineers.*Lecture, Wed 13:15–15:00.*Not going/, free: /29 March to 2 April 2027.*No lessons this week.*Next lessons: 5 Apr/,
    saturday: /19 to 24 April 2027.*Excursion to the Cheese Cellar/, ended: /Your last lesson was on Friday 4 June.*Last lessons: 4 Jun/, none: /Bring your timetable/, "": /Bring your timetable/,
  };
  const PLAN = {
    day: /Tuesday 13 April 2027.*08:15 ?Now.*Study here.*Forecast.*Lunch.*Serves until.*If you want to stay on/i, over: /12:00 12:45 ?Now.*Lunch/i, short: /Stay here.*15 min are too short.*Walk to CAB G 61/, campus: /Go to Hönggerberg.*This doesn’t fit: you need about 30 min, but there are only 15.*Go to Zentrum/,
    skip: /Left out, because you aren’t going:.*Snowball Dynamics, 11:15–13:00.*Tea, Biscuits and Logic.*Study here/, skipall: /You aren’t going to any lessons on this day.*Next lessons: Tuesday 13 April/, noroom: /Which room is it in\?.*The room before this isn’t known. Planned from CAB/, nomenu: /No menu for this day/, closed: /ETH: Closed until.*No mensa and no food truck is open near lunchtime/, far: /18 May 2027.*room bookings of this day aren’t out yet.*menus of this day aren’t out yet/, none: /Bring your timetable first/, "": /Bring your timetable first/,
  };
  const THINGS = [["#study", ".card.pc"], ["#rooms", ".bld"], ["#mensa", ":is(.mh, .drow)"]];

  if (step === "safety") {
  // the TEST button keeps clear of the navigation and the map's controls
  await page.evaluate(() => { document.querySelector("#testpanel").hidden = true; document.querySelector("#testbtn").hidden = false; });
  for (const hash of ["#home", "#rooms", "#map"]) {
    await page.goto(`${URL0}${hash}`); await page.waitForTimeout(hash === "#map" ? 2500 : 500);
    const hit = await page.evaluate(() => { const a = document.querySelector("#testbtn").getBoundingClientRect(); return [...document.querySelectorAll(".nav .tabs, .nav .tools, .nav .brand, .mzoom, .mhide, .mfun, .mtime, .addstrip")].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom; }).map((e) => e.className); });
    check(!hit.length, `TEST button over ${hit} on ${hash}`);
  }

  }
  // every menu, every choice, and then back to real
  if (step.startsWith("menus")) {
  await page.goto(`${URL0}#study`); await openPanel();
  for (const id of share(await page.$$eval("[data-tset]", (L) => L.map((e) => [e.dataset.tset, e.options.length])))) {
    const values = await page.$eval(`[data-tset="${id}"]`, (e) => [...e.options].map((o) => o.value).filter(Boolean));
    // its checks need a weekday at noon: "except" opens HG from 10:00 to 16:00, "holiday" is only today, and at the weekend the pages show Monday
    if (["closures", "trucks", "trucklook", "closing", "said"].includes(id)) { where = `${name}, clock for ${id}`; await setClock("noon"); }
    for (const v of [...(id === "location" ? values.slice(0, 5) : values), ""]) {
      where = `${name}, ${await page.$eval(`[data-tset="${id}"]`, (e) => e.closest("label").querySelector("span").textContent)} = ${v || "real"}`;
      await openPanel(); await page.evaluate(([i, x]) => { const e = document.querySelector(`[data-tset="${i}"]`); e.value = x; e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
      await settled(); if (id === "age" && v === "slow") await page.waitForTimeout(5200);
      if (["places", "rooms", "mensas"].includes(id)) for (const h of ["#rooms", "#mensa", "#trends", "#predict", "#study"]) await goTo(h, 100);
      if (v === "reopen" && id !== "mensas") {
        await goTo(id === "rooms" ? "#rooms" : "#study", 100);
        const L = await page.$$eval("#res .off", (E) => E.map((e) => `${e.querySelector(".shutwhy")?.textContent} | ${e.querySelector(".opens")?.textContent}`));
        check(L.length && L.every((x) => /^· \w+ \| Opens \d+ \w+, \d\d:\d\d to \d\d:\d\d$/.test(x)), `${where}: closed places without a reason and opening hours: ${L[0]}`);
      }
      if (id === "closures" && v) {
        await page.evaluate(() => localStorage.setItem("showTrucks", "true"));
        for (const [hash, thing] of THINGS) {
          const x = await closedOn(hash, v === "many" ? thing.replace(".drow", ".drow:not(.trk)") : thing), at = `${where}, ${hash}`;
          check(!x.noteOff, `${at}: a closed place says that its hours may differ`);
          if (v === "none") check(!x.noteOn, `${at}: the note on a normal day`); else if (v !== "broken") check(x.off > 0 && x.noteOn === x.on, `${at}: ${x.off} closed, ${x.on} open, ${x.noteOn} with the note`);
          if (v === "holiday" && hash === "#rooms") check(!x.on, `${at}: ${x.on} buildings are open on a holiday`);
          if (v === "except" && hash === "#rooms") check(/ETH main building[^]{0,80}free/.test(x.text), `${at}: HG isn't open`);
        }
        const said = await page.evaluate(async () => { document.querySelector("#menuBtn").click(); await new Promise((ok) => setTimeout(ok, 200)); document.querySelector("#dmenu [data-act=prefs]").click(); const t = document.querySelector("#prefs").textContent; document.querySelector("#prefs [data-act=close]").click(); return t; });
        check(/Something is missing: UZH's list of holidays/.test(said) === (v === "broken"), `${where}: Settings, About doesn't say what it should`);
        await goTo("#study", 100);
      }
      if (id === "trucks" && v) {
        await goTo("#mensa", 200);
        const [text, n, open] = await page.evaluate(() => { const L = [...document.querySelectorAll("#res .trk")]; return [document.querySelector("#trucks").textContent + L.map((e) => e.textContent).join(" "), L.length, L.filter((e) => !e.classList.contains("off")).length]; });
        const [say, some] = TRUCKS[v];
        check(say.test(text) && !!n === some && !!open === ["open", "later", "unsure"].includes(v), `${where}: ${n} trucks, ${open} of them there: "${text.slice(0, 160)}"`);
      }
      if (id === "trucklook" && v) {
        const truck = await page.evaluate(async () => Object.keys((await (await fetch("data/foodtrucks.json")).json()).trucks)[0]); await goTo(`#truck-${truck}`, 300);
        const [text, menu, links] = await page.$eval("#sheet", (e) => [e.textContent, [...e.querySelectorAll(".gkh")].some((h) => h.textContent === "Menu"), [...e.querySelectorAll("a[target]")].every((a) => a.href.startsWith("https:") && a.rel === "noopener")]);
        check(links && menu === (v === "menu" || v === "oldmenu") && /Test bowl/.test(text) === (v === "menu") && /checked on/.test(text) === (v === "menu"), `${where}: the popup says "${text.slice(0, 200)}"`);
        await page.evaluate(() => document.querySelector("#sheet [data-act=close]").click()); await goTo("#study", 100);
      }
      if (id === "closing" && v) {
        // what each card or line says: how many of them count down, and which are closed
        for (const [hash, thing, says] of [["#study", ".card.pc", "Closes in"], ["#mensa", ":is(.mh, .dgrid .dc:not(.trk))", "Serves for"]]) {
          await goTo(hash, 250); await page.evaluate(() => document.querySelector("#res [data-act=more]")?.click()); await page.waitForTimeout(150);
          const [on, tone, off] = await page.evaluate(([q, s]) => { const L = [...document.querySelectorAll(`#res ${q}`)], T = L.map((e) => e.querySelector(".soon.on .wtag")).filter((e) => e?.textContent.startsWith(s)); return [T.length, [...new Set(T.map((e) => e.className))].join(), L.filter((e) => e.classList.contains("off")).length]; }, [thing, says]);
          check(v === "closed" ? !on && (hash === "#mensa" || off > 5) : on > 0 && tone === (v === "10" ? "wtag no" : "wtag guess"), `${where}, ${hash}: ${on} labels "${tone}", ${off} closed`);
        }
        await goTo("#study", 100);
      }
      if (id === "said") {
        const tags = () => page.$$eval("#res .saytag", (L) => [...new Set(L.map((e) => e.textContent))].join()), want = SAID[v] || ["", ""];
        if (v && v !== "off") { await goTo("#place-0", 200); await page.waitForSelector('#sheet [data-said="box"] .tcard', { timeout: 15000 }).catch(() => { /* said below */ }); await page.evaluate(() => document.querySelector("#sheet [data-act=close]").click()); await page.waitForTimeout(300); } // the made-up answer is there
        await goTo("#rooms", 250); const rooms = await tags(); await goTo("#study", 250); const places = await tags(), stars = await page.locator("#res .ph .wpill").count();
        check(places === want[0] && rooms === want[1], `${where}: study places say "${places}", classrooms "${rooms}"`);
        check(stars > 0 === !["", "none", "off"].includes(v), `${where}: ${stars} cards with an average`);
        await goTo("#place-0", 300); const box = () => page.evaluate(() => document.querySelector('#sheet [data-said="box"]').textContent.replace(/\s+/g, " "));
        check(/Rate this place/.test(await box()) === !["", "off"].includes(v), `${where}: the popup says "${await box()}"`);
        if (v && v !== "off") {
          await page.evaluate(() => document.querySelector("#sheet [data-k=say5]").click()); await page.waitForTimeout(250); const after = await box();
          check((v === "fails" ? /Saved on this device/ : v === "many" ? /That’s a lot for now/ : /Your rating counts/).test(after), `${where}: after a star it says "${after}"`);
        }
        if (v === "one") {
          await page.evaluate(() => document.querySelector("#sheet [data-act=sayreport]").click()); await page.evaluate(() => { document.querySelector("#sayPopup [data-v=closed]").click(); document.querySelector("#sayPopup [data-act=saysend]").click(); }); await page.waitForTimeout(250);
          check(await page.$eval("#sheet .saynote b", (e) => e.textContent).catch(() => "") === "2 people reported: closed today", `${where}: your report doesn't make it two`);
          await page.evaluate(() => document.querySelector("#sheet [data-act=sayundo]").click()); await page.waitForTimeout(250); check(!await page.locator("#sheet .saynote").count(), `${where}: it is still two after taking it back`);
        }
        await page.evaluate(() => document.querySelector("#sheet [data-act=close]").click()); await goTo("#study", 300);
      }
      if (id === "feedback") {
        await page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=prefs]").click(); }); await page.waitForTimeout(200);
        const on = !["", "off"].includes(v), text = () => page.$eval("#fbPopup", (e) => e.innerText.replace(/\s+/g, " ")); check((await page.locator("#pfeedback").count() === 1) === on, `${where}: Settings ${on ? "without" : "with"} Feedback`);
        if (on) {
          await page.evaluate(() => document.querySelector("#pfeedback [data-act=feedback]").click()); await page.waitForSelector("#fbPopup[open]", { timeout: 15000 }); await page.fill("#fbText", "A message from the test"); await page.click("#fbPopup [type=submit]");
          await page.waitForTimeout(3600); if (v === "slow") check(/Sending…/.test(await text()), `${where}: it isn't slow: "${await text()}"`);
          await page.waitForFunction(() => !/Sending…/.test(document.querySelector("#fbPopup").innerText), null, { timeout: 15000 }); const kept = await page.evaluate(() => localStorage.getItem("feedback"));
          check(({ fails: /couldn’t be sent/, many: /too many messages today/ }[v] || /^Test mode: not sent Write another Done$/).test(await text()) && !!kept === ["fails", "many"].includes(v), `${where}: afterwards the form says "${await text()}", and kept is ${kept}`);
        }
        await page.evaluate(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); localStorage.removeItem("feedback"); });
      }
      if (id === "login") {
        await page.evaluate(() => { document.querySelector("#menuBtn").click(); document.querySelector("#dmenu [data-act=prefs]").click(); });
        const says = (like) => page.waitForFunction((x) => new RegExp(x).test(document.querySelector("#login")?.innerText.replace(/\s+/g, " ")), like.source, { timeout: 15000 }).then(() => true, () => false);
        const [first, then] = LOGIN[v] || [], text = () => page.evaluate(() => document.querySelector("#login")?.innerText);
        if (v) check(await says(first), `${where}: Settings say "${await text()}"`);
        else if (/LOGIN = false/.test(await readFile(join(SITE, "js/service.js"), "utf8"))) { // as the site has it
          await page.waitForTimeout(500); const loaded = await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => /js\/login\/|login\.css/.test(r.name)).length);
          check(!await page.locator("#login").count() && !loaded, `${where}: still something there, ${loaded} files loaded`);
        }
        if (then) {
          await page.evaluate(() => { const code = document.querySelector("#lgCode"), box = code ?? document.querySelector("#lgEmail"); box.value = code ? "123456" : "a@b.ch"; box.dispatchEvent(new Event("input", { bubbles: true })); if (!code) document.querySelector("#lgSend").click(); });
          check(await says(then), `${where}: afterwards "${await text()}"`);
        }
        await page.evaluate(() => { document.querySelector("dialog[open]")?.close(); });
      }
      if (id === "timetable") {
        const text = () => page.evaluate(() => document.querySelector("#tt")?.textContent.replace(/\s+/g, " ")); await page.waitForFunction((like) => new RegExp(like).test(document.querySelector("#tt")?.textContent.replace(/\s+/g, " ")), (name === "phone" && v === "saturday" ? /19 to 24 April 2027.*Excursion/ : name === "phone" && v === "free" ? /29 March to 2 April 2027.*No lessons on this day.*Next lessons: 5 Apr/ : TABLE[v]).source, { timeout: 15000 }).catch(() => { /* said below */ });
        check((name === "phone" && v === "free" ? /No lessons on this day.*Next lessons: 5 Apr/ : TABLE[v]).test(await text()), `${where}: the page says "${(await text())?.slice(0, 300)}"`); await goTo("#study", 100);
      }
      if (id === "dayplan") {
        await page.waitForFunction((like) => new RegExp(like, "i").test(document.querySelector("#dp")?.innerText.replace(/\s+/g, " ")), PLAN[v].source, { timeout: 15000 }).catch(() => {});
        const text = await page.evaluate(() => document.querySelector("#dp")?.innerText.replace(/\s+/g, " ")); check(new RegExp(PLAN[v].source, "i").test(text), `${where}: the page says "${text?.slice(0, 300)}"`); await goTo("#study", 100);
      }
      if (id === "exam" && v) {
        await goTo("#study", 200); const text = await page.$eval("#main .pgh", (e) => e.nextElementSibling?.matches(".pgn") ? e.nextElementSibling.textContent : "");
        check(text === (v === "on" ? "Exam session: quiet places first" : ""), `${where}: under the title "${text}"`);
        check((await page.$eval(".pgh .sortpill", (e) => e.textContent) === "SortQuiet first") === (v === "on"), `${where}: the order is not the right one`);
      }
      if (id === "certainty") {
        await goTo("#trends", 200); const text = await page.$eval(".nowbox .ce", (e) => e.textContent);
        check(({ high: /^Certainty 88%From 12 past days$/, early: /^Certainty 21%From 3 past days, early$/, none: /^Certainty –From 1 past day, including normal-period days, early$/,
          mixed: /^Certainty 37%From 8 past days, including normal-period days and other weekdays$/ }[v] || /^Certainty (\d+%|–)From \d+ past days?/).test(text), `${where}: the page says "${text}"`);
      }
      if (MAP.includes(id)) {
        await goTo("#map", 700);
        if (id === "weather" && v) check(await page.evaluate(() => !document.querySelector("#wxbox").hidden) === !["stale", "missing"].includes(v), `${where}: the weather box is ${["stale", "missing"].includes(v) ? "shown" : "missing"}`);
        if (id === "outside" && v) {
          await page.waitForSelector(".outpins", { state: "attached", timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500);
          await page.evaluate(() => document.querySelector(".outbtn").click()); await page.waitForSelector("[data-ostate]", { timeout: 4000 }).catch(() => {});
          const L = await page.$$eval("[data-ostate]", (E) => E.map((e) => e.textContent)), want = OUTSIDE[v];
          check(L.length === 3 && L.every((t, i) => want[i].test(t)), `${where}: the switches say "${L.join('", "')}"`);
        }
        await goTo("#study", 100);
      }
      check(await page.$eval(`[data-tset="${id}"]`, (e) => e.value) === v, `${where}: not kept`); count++;
    }
    if (["closures", "trucks", "trucklook", "closing", "said"].includes(id)) await setClock("now");
  }
  }
  if (step === "clock") {
  for (const k of await page.$$eval("[data-tclock]", (L) => L.map((e) => e.dataset.tclock))) {
    where = `${name}, clock = ${k}`; await setClock(k);
    for (const h of ["#rooms", "#mensa", "#trends", ...(k === "closure" ? ["#map"] : []), "#study"]) await goTo(h, h === "#map" ? 700 : 150);
    const [t, u] = await page.evaluate(async () => { const a = testMode.now(); await new Promise((ok) => setTimeout(ok, 300)); return [a, testMode.now()]; });
    check(u - t >= 250, `${where}: the clock stands still`); count++;
    if (k === "exam") {
      const text = await page.evaluate(() => document.querySelector("#main .pgn")?.textContent); check(text === "Exam session: quiet places first", `${where}: under the title "${text}"`);
      await goTo("#trends", 200); check(await page.$eval(".wt", (e) => /exam session/i.test(e.textContent)), `${where}: the week doesn't say so`); await goTo("#study", 150);
      const longer = async (v) => { await page.evaluate((x) => { const e = document.querySelector('[data-tset="examhours"]'); e.value = x; e.dispatchEvent(new Event("change", { bubbles: true })); }, v); await settled(); };
      await longer("longer"); await page.evaluate(() => document.querySelector("[data-act=more]")?.click()); await page.waitForTimeout(200);
      const L = await page.$$eval("#res .card", (E) => E.map((e) => e.textContent).filter((t) => t.includes("Exam hours 06:00 to 23:30")));
      check(L.length > 5 && !L.some((t) => /Closed/.test(t)), `${where}: ${L.length} places with exam hours, ${L.filter((t) => /Closed/.test(t)).length} of them closed`); await longer("");
    }
    if (k === "sunday") check(await page.evaluate(() => { location.hash = "#rooms"; return new Promise((ok) => setTimeout(() => ok(/Weekend/.test(document.querySelector("#main").textContent)), 400)); }), "Sunday: no weekend message");
    if (k === "closure") {
      const off = await page.evaluate(() => { document.querySelector("[data-act=more]")?.click(); return [...document.querySelectorAll("#res .card")].map((e) => e.classList.contains("off")); });
      check(off.includes(true) && off.lastIndexOf(false) < off.indexOf(true), `${where}: the closed study places are not the last ones`);
      await page.evaluate(() => localStorage.setItem("showTrucks", "true"));
      for (const [hash, thing] of THINGS) {
        const x = await closedOn(hash, thing);
        check(x.off > 0 && x.noteOn === x.on && !x.noteOff, `${where}, ${hash}: ${x.off} closed, ${x.on} open, ${x.noteOn} and ${x.noteOff} with the note`);
        if (hash === "#rooms") check(!x.on, `${where}: ${x.on} buildings with classrooms are open`);
      }
      const trucks = await page.evaluate(() => [...document.querySelectorAll("#res h2")].find((h) => h.textContent.startsWith("Food trucks"))?.closest(".head").nextElementSibling.querySelectorAll(".drow:not(.off)").length ?? 0);
      check(!trucks, `${where}: ${trucks} food trucks are there`);
      await goTo("#study", 150);
    }
    if (k === "sunday" || k === "closure") await shot(`clock-${k}`);
  }
  }
  if (step.startsWith("buttons")) {
  await setClock("noon");
  for (const id of half(await page.$$eval("[data-tfire]", (L) => L.map((e) => e.dataset.tfire)))) {
    where = `${name}, button ${id}`; await openPanel(); await page.evaluate((x) => document.querySelector(`[data-tfire="${x}"]`).click(), id); await page.waitForTimeout(500);
    const look = () => page.evaluate(() => [document.querySelector("dialog[open]")?.id, document.querySelector("#bsheet")?.className, document.querySelector("#dmenu") && "menu", document.querySelector("#stale:popover-open") && "bell", document.querySelector("#toast.on")?.textContent, document.querySelector("#main .ttsay, #main .none-yet h2, #hits .none, #mlist .li.on b")?.textContent, document.querySelector("#nowBtn:not([hidden])") && "back to now"].filter(Boolean).join(" + "));
    let seen = await look(); for (let i = 0; i < 12 && !seen; i++) { await page.waitForTimeout(200); seen = await look(); }
    if (process.env.VERBOSE) console.log(where, "→", seen);
    // the next buttons are for a day the menus don't cover: offline there would be no dish to open
    if (id === "belloff") { await page.evaluate(() => { const e = document.querySelector('[data-tset="offline"]'); e.value = ""; e.dispatchEvent(new Event("change", { bubbles: true })); }); await page.waitForTimeout(400); }
    check(seen || ["back", "filtersback", "photos"].includes(id), `button ${id} shows nothing`); check(!/Nothing here to open/.test(seen), `button ${id} finds nothing to open`);
    count++; if (PICTURES.includes(id)) await shot(`button-${id}`);
  }
  }
  // Study buddy, answered by its fake: a friend's card, your own link, the phone's page
  if (step === "buddy") {
    const text = (q) => page.evaluate((x) => document.querySelector(x)?.textContent.replace(/\s+/g, " ").trim() ?? "", q);
    const off = /BUDDY = false/.test(await readFile(join(SITE, "buddy.js"), "utf8")); // as the site has it
    const press = async (q) => { await page.evaluate((x) => document.querySelector(x).click(), q); await page.waitForTimeout(250); };
    const choose = async (v) => { where = `${name}, study buddy = ${v || "real"}`; await openPanel(); await page.evaluate((x) => { const e = document.querySelector('[data-tset="buddy"]'); e.value = x; e.dispatchEvent(new Event("change", { bubbles: true })); }, v); await settled(); await goTo("#home", 300); };
    const settings = async () => { await press("#menuBtn"); await press("#dmenu [data-act=prefs]"); };
    await choose("friend"); await page.waitForFunction(() => /Kim is/.test(document.querySelector("#buds")?.textContent) && !/Looking/.test(document.querySelector("#buds").textContent), null, { timeout: 10000 }).catch(() => { /* said below */ }); // the other parts keep the computer busy
    check(/^Kim is at CAB or LFWSince \d\d:\d\d, \d+ min walk/.test(await text("#buds")), `${where}: the card says "${await text("#buds")}"`);
    await goTo("#study", 300); check((await text("#buds")).startsWith("Kim is at"), `${where}: no card on Study places`); await shot("buddy");
    await goTo("#map", 2500); await page.waitForSelector(".budpin", { state: "attached", timeout: 20000 }).catch(() => { /* said below */ }); check(await text(".budpin") === "Kim", `${where}: no label on the map`); await goTo("#home", 200);
    await choose("paused"); check(await text("#buds") === "Kim isn’t at a library right now", `${where}: "${await text("#buds")}"`);
    await choose("on"); check(await text("#buds") === "", `${where}: a friend is left`);
    await settings(); await page.evaluate(() => { document.querySelector("#pbuddy [name=name]").value = "Alex"; }); await press("[data-buddy=new] button"); await press("[data-act=budhere]");
    check(/WHAT FRIENDS SEE ?At \w/.test(await text("#pbuddy")), `${where}: not shown at a library`);
    await page.goto(`${URL0}buddy-setup.html`); await page.waitForTimeout(400); await press("[data-test=leave]");
    check(await text("#answer") === "It works: your friends don’t see you at a library.", `${where}: the phone's page says "${await text("#answer")}"`); await shot("buddy-setup");
    check(!await page.locator("#testbtn").count(), `${where}: the panel is on the phone's page`);
    await page.goto(`${URL0}#buddy=${"f".repeat(32)}`); await settled(); check(!page.url().includes("buddy"), `${where}: the token stays in the address`);
    await choose(""); if (off) check(!await page.locator("#buds").count(), `${where}: still something there`); await settings(); if (off) check(!(await text("#prefs")).includes("Study buddy"), `${where}: still in Settings`);
    await page.goto(`${URL0}buddy-setup.html`); await page.waitForTimeout(300); if (off) check(await text("#state") === "This isn’t available.", `${where}: the phone's page is there`);
    // the privacy page: its parts about the study buddy, and "Delete everything" (here only what test mode kept)
    const parts = () => page.$$eval("[data-buddy]", (L) => L.map((e) => e.checkVisibility()).join());
    await page.goto(`${URL0}privacy.html`); await page.waitForTimeout(300); if (off) check(/^false(,false)+$/.test(await parts()), `${where}: the privacy page has the study buddy`);
    await page.goto(URL0); await settled(); await choose("on"); await page.evaluate(() => localStorage.setItem("theme", '"light"'));
    await page.goto(`${URL0}privacy.html`); await page.waitForTimeout(300); await page.evaluate(() => { document.querySelector(".prv details").open = true; });
    check(/^true(,true)+$/.test(await parts()), `${where}: the privacy page without the study buddy`); await shot("privacy");
    page.once("dialog", (d) => d.accept()); await press("#delete"); await page.waitForTimeout(300);
    check((await text("#deleted")).startsWith("Deleted.") && await page.evaluate(() => localStorage.getItem("theme")) === null, `${where}: "${await text("#deleted")}"`);
    check(!sent.length, `sent to a server: ${sent}`); check(await kept() === before, `${where}: real settings changed`); count += 5;
  }
  if (step !== "safety") { console.log(`${name}-${step}: ${Math.round((Date.now() - t0) / 1000)} s`); return browser.close(); }

  // Settings, Universities: with one of them its study places are shown, and only those
  where = `${name}, universities`; const places = {}, legi = {};
  for (const uni of ["eth", "uzh", ""]) {
    await page.evaluate((v) => {
      document.querySelector('[data-tfire="prefs"]').click();
      const e = document.querySelector('#prefs [data-set="uni"]'); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true }));
    }, uni);
    // the link to ETH's card: in Settings right away, and in the menu; never in a window that can reach this one
    legi[uni] = await page.evaluate(() => {
      const row = document.querySelector('#prefs [data-legi="row"]'); document.querySelector("#prefs").close(); document.querySelector("#menuBtn").click();
      const L = [row, document.querySelector('#dmenu [data-legi="menu"]')].filter(Boolean); document.querySelector("#menuBtn").click();
      return L.map((a) => `${a.href} ${a.target} ${a.rel}`).join();
    });
    await goTo("#study", 200); // all of them: both lists show only the first ones
    for (const more of ["live", "more"]) { await page.evaluate((x) => document.querySelector(`#res [data-act=${x}]`)?.click(), more); await page.waitForTimeout(200); }
    places[uni] = await page.$$eval("#res .card", (L) => L.length);
  }
  check(places.eth && places.uzh && places.eth + places.uzh === places[""], `${where}: ${places.eth} study places of ETH, ${places.uzh} of UZH, ${places[""]} of both`); count++;
  const card = "https://eduapp.ethz.ch/eth-card _blank noopener noreferrer";
  check(legi.uzh === "" && legi.eth === `${card},${card}` && legi[""] === legi.eth, `${where}: the ETH card is ${JSON.stringify(legi)}`); count++;

  // the heart of a dish also opens its popup on a day whose menu is only predicted
  where = `${name}, a heart in 3 weeks`; await page.evaluate(() => document.querySelector('[data-tfire="later"]').click()); await page.waitForTimeout(1200); await goTo("#mensa", 300);
  check(await page.evaluate(() => { const heart = document.querySelector("#main [data-dfav]"); heart?.click(); return !heart || document.querySelector("#scope").open; }), `${where}: nothing happens`); count++;
  await page.evaluate(() => document.querySelector("#scope").close());

  // a heart, a rating and a setting in test mode stay in test mode
  where = `${name}, safety`; await openPanel(); await page.evaluate(() => { document.querySelector("[data-treset]").click(); }); await settled();
  check(await page.$eval("#testpanel .tlist", (e) => /everything is real/.test(e.textContent)), "Reset leaves fakes on");
  await page.goto(`${URL0}#study`); await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector("#main [data-save]").click()); await page.waitForTimeout(500);
  check(await kept() === before, `real settings changed: ${before} to ${await kept()}`);
  check(!sent.length, `sent to a server: ${sent}`);

  // leaving it
  where = `${name}, exit`; await page.goto(`${URL0}?test=1#home`); await settled(); await openPanel();
  await page.evaluate(() => document.querySelector("[data-texit]").click()); await page.waitForTimeout(1200);
  const left = await page.evaluate(() => [location.search, !!window.testMode, !!document.querySelector("#testmode"), Object.keys(localStorage).filter((k) => k.startsWith("test:")).length, document.querySelectorAll("#foot .testnote").length]);
  check(JSON.stringify(left) === '["",false,false,0,1]', `after Exit: ${left}`);
  check(await page.locator("#foot .testnote").isVisible(), "no reminder in the footer");
  await page.evaluate(() => { document.querySelector("#foot .testnote").scrollIntoView({ block: "center", behavior: "instant" }); }); await page.waitForTimeout(400); await shot("footer-reminder");
  await page.evaluate(() => document.querySelector("#menuBtn").click()); check(await page.locator("#dmenu .testnote").isVisible(), "no reminder in the menu");
  await shot("menu-reminder"); console.log(`${name}-${step}: ${Math.round((Date.now() - t0) / 1000)} s`); await browser.close();
}
// the long ones first, so that none is left over at the end
const STEPS = [...Array.from({ length: MENUPARTS }, (_, i) => `menus${i + 1}`), "safety", "buttons2", "clock", "buttons1", "buddy"];
const parts = STEPS.flatMap((s) => ["desktop", "phone"].map((n) => [n, s])).filter((x) => !process.env.ONLY || x.join("-") === process.env.ONLY);
// four at a time, one per core of a small computer
await Promise.all([0, 1, 2, 3].map(async () => { for (let p; (p = parts.shift());) await part(...p).catch((e) => problems.push(`${p.join("-")}: ${e.message}`)); }));
server.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : `test mode ok: ${count} choices and buttons, no errors`);
process.exit(problems.length ? 1 : 0);
