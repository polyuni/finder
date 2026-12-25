// The guided tour (site/tour.js) in a real browser: every step on phones, tablets and desktops, by mouse and by keyboard, the tour for
// Reduce Motion, the welcome card with its language and its box, how it closes, that it leaves everything as it was, that it goes on when
// something is missing, and when it comes by itself. Needs Playwright, and for the iPhone the pictures: node scripts/render_tour.mjs
//   node scripts/test_tour.mjs [folder for screenshots]
// Its parts run at the same time, four of them, each in its own browser. ONLY=phone runs the parts with that in their name, ONLY=phone,which
// more. GROUP=phone (iphone, desktop, map) runs what a pull request runs in one job (.github/workflows/tour-test.yml).
// The data is the tour's own (tour_data.mjs), so it needs no other server and is the same every day.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { allSeasons, tourSeason } from "../site/js/tour/season.js";
import { IPHONE, SITE, NODRAW, chromium, clockAt, serveSite } from "./tour_site.mjs";

const SHOTS = process.argv[2];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// The next weekday at noon: the data is for that day
const noon = (() => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  while (d.getDay() % 6 === 0) d.setDate(d.getDate() + 1);
  return +d;
})();
const site = await serveSite({ day: iso(new Date(noon)) }), URL0 = site.root;
const PICTURES = join(SITE, "img/tour"), setOf = async (lang = "en") => JSON.parse(await readFile(join(PICTURES, `${lang}.json`), "utf8"));
const PHONE = { width: 390, height: 844 },
  DESKTOP = { width: 1440, height: 900 };
const problems = [];
let count = 0;
// The texts of the tour in a language, as { key: text }
const flat = (tree, path = "", all = {}) => {
  for (const [name, x] of Object.entries(tree)) if (typeof x === "string") all[path + name] = x; else flat(x, `${path}${name}.`, all);
  return all;
};
const words = async (lang) => flat(JSON.parse(await readFile(join(SITE, `i18n/${lang}.json`), "utf8")).tour);
const WORDS = Object.fromEntries(await Promise.all(["en", "de", "fr", "it", "zh"].map(async (lang) => [lang, await words(lang)])));

const NOMAP =
  "HTMLCanvasElement.prototype.getContext = ((real) => function (kind, ...more) { return /webgl/.test(kind) ? null : real.call(this, kind, ...more); })(HTMLCanvasElement.prototype.getContext);";
// The map is drawn in software here: a weaker graphics card, as in test_testmode.mjs, keeps that short
const WEAK = `{
  const look = HTMLCanvasElement.prototype.getContext, ask = WebGL2RenderingContext.prototype.getParameter;
  HTMLCanvasElement.prototype.getContext = function (kind, o) { return look.call(this, kind, /webgl/.test(kind) ? { ...o, antialias: false } : o); };
  WebGL2RenderingContext.prototype.getParameter = function (p) { const v = ask.call(this, p); return p === this.MAX_TEXTURE_SIZE ? Math.min(v, 1024) : v; };
}`;

/* ---- One page, with what a visitor and this test do on it ---- */
// iphone: the tour from pictures of the pages. still: Reduce Motion is on. once: each step is there at once (tour.js), without its movements
// and pauses
// map: "fast": it is there, but nothing is drawn on it, so that all takes the time it takes on a real computer
async function visitor(name, { size = PHONE, still = true, once = still, map = true, time = noon, iphone = false, lang = "en" } = {}) {
  const browser = await chromium.launch({ proxy: { server: "http://127.0.0.1:9", bypass: "localhost" } }),
    phone = size.width <= 760; // a dead proxy: other sites stay out of it
  const ctx = await browser.newContext({
    viewport: size,
    serviceWorkers: "block",
    isMobile: phone,
    hasTouch: phone,
    deviceScaleFactor: SHOTS ? 1 : 0.5,
    reducedMotion: still ? "reduce" : "no-preference",
    ...(iphone && { userAgent: IPHONE }),
  });
  await ctx.addInitScript(map ? WEAK : NOMAP);
  if (map === "fast") await ctx.addInitScript(NODRAW);
  if (once) await ctx.addInitScript("globalThis.tourAtOnce = true;");
  if (time) await ctx.addInitScript(clockAt(time));
  const page = await ctx.newPage(),
    v = { page, phone, iphone, lang, where: name };
  v.check = (ok, what) => {
    count++;
    if (!ok) problems.push(`${v.where}: ${what}`);
  };
  page.on("pageerror", (e) => problems.push(`${v.where}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|net::ERR|WebGL/i.test(m.text())) problems.push(`${v.where}: ${m.text()}`);
  });
  v.size = async (s) => {
    await page.setViewportSize(s);
  };
  // Somebody who knows the app (at is kept), with these settings
  v.open = async (hash = "#home", store = {}) => {
    await page.goto(`${URL0}robots.txt`);
    await page.evaluate(
      (s) => {
        localStorage.clear();
        for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x));
      },
      { at: "HG", lang, ...store },
    );
    await page.goto(`${URL0}?n=${count}${hash}`);
    await page.waitForFunction(() => document.querySelector("#main")?.firstChild);
    await page.waitForTimeout(100);
  };
  const click = (q) =>
    page.evaluate((x) => {
      const e = document.querySelector(x);
      if (!e) throw new Error(`nothing to click: ${x}`);
      e.click();
    }, q);
  v.press = async (a) => {
    await click(`#tour [data-a="${a}"]`);
    if (/^(start|quick)$/.test(a) && v.iphone && !v.slow) await page.waitForFunction(() => document.querySelector("#tour")?.dataset.step !== "0", null, { polling: 20, timeout: 15000 }); // the pictures are there
  };
  v.click = click;
  v.start = async () => {
    await click("#menuBtn");
    await click('#dmenu [data-act="tour"]');
    await v.done();
  };
  v.done = () =>
    page.waitForFunction(
      () => {
        const t = document.querySelector("#tour");
        return t?.dataset.step && !t.classList.contains("busy") && !t.classList.contains("t-loads");
      },
      null,
      { polling: 30, timeout: 45000 },
    ); // the software-drawn map is slow
  v.gone = () => page.waitForFunction(() => !document.querySelector("#tour"), null, { polling: 30, timeout: 8000 });
  v.step = () => page.evaluate(() => +document.querySelector("#tour")?.dataset.step);
  v.shot = async (id) => {
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `tour-${name}-${id}.png`) });
  };
  v.end = () => browser.close();
  return v;
}
/* ---- What a finished step must look like ---- */
const OPEN = { 2: "#bsheet.pk", 3: "#sheet[open]", 4: "#bsheet.fs", 6: "#dmenu", 7: "#bsheet.td" };
const look = (v) =>
  v.page.evaluate(() => {
    const { stage } = document.querySelector("#tour"),
      c = document.querySelector("#tour .t-card")?.getBoundingClientRect(),
      m = document
        .querySelector("#tour .t-world > .t-ptr")
        .style.transform.match(/-?[\d.]+/g)
        .map(Number);
    const f = stage.F.slice(0, 4),
      hit = document.querySelector("#tour .t-hit"),
      over = c && Math.min(c.right, f[0] + f[2]) - Math.max(c.left, f[0]) > 1 && Math.min(c.bottom, f[1] + f[3]) - Math.max(c.top, f[1]) > 1;
    return {
      f,
      over,
      pictures: !!document.querySelector("#tour .t-pages"),
      pop: stage.pop?.p.q, // the open one of the pictures, and what a tap has changed on it
      taps: stage.pop?.changed.map((e) => +e.style.opacity),
      second: stage.G && stage.G.slice(2, 4),
      ring: stage.draw * stage.ring1 * stage.see,
      man: m,
      text: document.querySelector("#tour .t-k")?.textContent,
      focus: document.activeElement?.dataset.a,
      W: innerWidth,
      H: innerHeight,
      hit: !hit.hidden && hit.getAttribute("aria-label"),
      dim: stage.dimA,
      card: c && [c.left, c.top, c.right, c.bottom],
    };
  });
async function good(v, n, no, of) {
  const s = await look(v),
    [x, y, w, h] = s.f,
    own = WORDS[v.lang],
    says = own.progress.replace("{page}", "").replace("{n}", no).replace("{of}", of);
  v.check(s.text?.endsWith(says), `the text box says "${s.text}"`);
  v.check(x >= 0 && y >= 0 && x + w <= s.W && y + h <= s.H, `the frame is outside the window: ${s.f}`);
  v.check(w > 40 && h > 40 && +s.ring === 1, `the frame is only ${Math.round(w)} x ${Math.round(h)}`);
  v.check(!s.over, `the text box covers the frame: ${s.f} and ${s.card}`);
  v.check(s.man[0] > 0 && s.man[0] < s.W && s.man[1] > 30 && s.man[1] <= s.H + 6, `he stands outside the window: ${s.man}`);
  v.check(s.dim > 0.5, "the page isn't dimmed");
  v.check(s.card[0] >= 0 && s.card[1] >= 0 && s.card[2] <= s.W && s.card[3] <= s.H, `the text box is outside the window: ${s.card}`);
  v.check(s.focus === "next", `the focus is on ${s.focus}`);
  if (n > 1) v.check(Object.entries(own).some(([key, text]) => key.startsWith("close.") && text === s.hit), `the button in the frame says "${s.hit}"`);
  const open = OPEN[n] || (n === 5 && (v.phone ? "#mv:not(.sidehid) .mside" : "#mlist .li.on"));
  v.check(s.pictures === v.iphone, s.pictures ? "it shows pictures" : "it doesn't show pictures");
  if (v.iphone) {
    v.check(!!s.pop === n > 1, `the popup ${s.pop} is open`);
    if (n === 4) v.check(s.taps.join() === "1,1" && (s.H < 600 || (s.second?.[0] > 90 && s.second[1] > 70)), `after the taps: ${s.taps}, the frame around the dishes ${s.second}`);
    return;
  }
  if (open) v.check(await v.page.locator(open).count(), `${open} isn't open`);
  if (n === 4) {
    v.check(await v.page.locator('#bsheet .tchip.out[data-tchip="mensaHide:beef"]').count(), "beef isn't left out");
    v.check(s.H < 600 || (s.second?.[0] > 90 && s.second[1] > 70), `the frame around the dishes is only ${s.second}`);
  }
}

/* ---- The parts ---- */
const ALL = [1, 2, 3, 4, 5, 6, 7];
// Every step by keyboard, there and back, and the end card
async function keyboard(size, iphone) {
  const name = iphone ? "iphone, keyboard" : size === PHONE ? "phone, keyboard" : "desktop, keyboard",
    v = await visitor(name, { size, iphone }),
    key = (k) => v.page.keyboard.press(k);
  await v.open();
  await v.start();
  v.check((await v.page.evaluate(() => document.activeElement.dataset.a)) === "quick", "the focus isn't on the quick tour");
  await v.shot("welcome");
  await key("Tab");
  await key("Enter"); // the full tour
  for (const n of ALL) {
    v.where = `${name}, step ${n}`;
    await v.page.waitForTimeout(60);
    await v.done();
    v.check((await v.step()) === n, `it is step ${await v.step()}`);
    await good(v, n, n, 7);
    await v.shot(n);
    if (n < 7) await key("ArrowRight");
  }
  // Tab goes round: Skip, Back, Next, the button in the frame, the bars
  v.where = `${name}, tab`;
  const seen = new Set();
  for (let i = 0; i < 11; i++) {
    await key("Tab");
    seen.add(
      await v.page.evaluate(() => {
        const e = document.activeElement;
        return e.closest("#tour") ? e.dataset.a + (e.dataset.n || "") : "outside";
      }),
    );
  }
  v.check(!seen.has("outside") && seen.size === 11, `it reaches ${[...seen]}`);
  // a swipe on the text box: back, and on again
  const swipe = async (by) => {
    const b = await v.page.locator("#tour .t-card h2").boundingBox(),
      x = b.x + 90,
      y = b.y + 10;
    await v.page.mouse.move(x, y);
    await v.page.mouse.down();
    await v.page.mouse.move(x + by / 2, y, { steps: 3 });
    await v.page.mouse.move(x + by, y);
    await v.page.mouse.up();
    await v.page.waitForTimeout(60);
    await v.done();
  };
  v.where = `${name}, swipe`;
  await swipe(80);
  v.check((await v.step()) === 6, `to the right it goes to ${await v.step()}`);
  await swipe(-20);
  v.check((await v.step()) === 6, "a short one changes the step");
  await swipe(-80);
  v.check((await v.step()) === 7, `to the left it goes to ${await v.step()}`);
  v.where = `${name}, end`;
  await v.page.evaluate(() => document.querySelector("#tour [data-a=next]").focus());
  await key("Enter");
  await v.page.waitForTimeout(60);
  await v.done();
  v.check((await v.step()) === 8, "no end card");
  await v.shot("end");
  await key("ArrowLeft");
  await v.page.waitForTimeout(60);
  await v.done();
  v.check((await v.step()) === 7, "no way back from the end card");
  await key("Escape");
  await v.gone();
  await v.page.waitForTimeout(400);
  v.check((await v.page.evaluate(() => document.activeElement.id)) === "menuBtn", "after the tour the keyboard is nowhere");
  await v.end();
}
// The other sizes, without the 3D model (as in a browser that can't show it) and with Animations switched off in the settings.
// The window changes its size in the middle, too
async function sizes(name, list, iphone) {
  const v = await visitor(name, { size: list[0], map: false, still: false, once: true, iphone });
  for (const s of list) {
    await v.size(s);
    v.phone = s.width <= 760;
    v.where = `${s.width}x${s.height}`;
    await v.open("#home", { still: true });
    await v.start();
    await v.press("start");
    for (const n of ALL) {
      v.where = `${s.width}x${s.height}, step ${n}`;
      await v.page.waitForTimeout(40);
      await v.done();
      await good(v, n, n, 7);
      await v.shot(`${s.width}x${s.height}-${n}`);
      if (n < 7) await v.press("next");
    }
  }
  v.where = `${name}, turned`;
  const [a] = list;
  await v.size({ width: a.height, height: a.width });
  await v.page.waitForTimeout(400);
  v.phone = a.height <= 760;
  v.iphone = false; // held sideways an iPhone shows the live tour, at the same step
  if (iphone) await v.page.waitForFunction(() => !document.querySelector("#tour .t-pages"), null, { timeout: 8000 });
  await v.done();
  await good(v, 7, 7, 7);
  await v.end();
}
// Step 4: the boxes "Tap once" and "Tap twice" light up one after the other
const watchTaps = (v) =>
  v.page.evaluate(() => {
    window.taps = [];
    const look = () => {
      const on = [...document.querySelectorAll("#tour .t-tp")].findIndex((e) => e.classList.contains("on"));
      if (on >= 0 && window.taps.at(-1) !== on) window.taps.push(on);
      requestAnimationFrame(look);
    };
    look();
  });
// Safari's and Chrome's bars come and go: at every finished step the window gets lower and higher. What is open stays open, the page
// stays where it is, and the frames are where they belong a moment later, also while the reminder waits
async function bars(iphone) {
  const name = iphone ? "iphone, bars" : "phone, bars",
    low = { width: 390, height: 664 },
    v = await visitor(name, { size: low, still: false, map: false, iphone });
  const state = () =>
    v.page.evaluate(() => {
      const { stage } = document.querySelector("#tour"),
        { g, c } = stage.dim,
        k = c.width / innerWidth,
        dark = g.getImageData(Math.round(k), Math.round((innerHeight - 3) * k), 1, 1).data[3] > 90,
        off = (s, f) => (s ? Math.max(...stage.box(s).slice(0, 4).map((x, i) => Math.abs(x - f[i]))) : 0);
      return { dark, off: Math.max(off(stage.fs, stage.F), off(stage.gs, stage.G)), y: Math.round(stage.top()), pop: !!stage.pe?.isConnected && stage.pe.getBoundingClientRect().height > 100 };
    });
  await v.open();
  await v.start();
  await v.press("start");
  for (const n of ALL) {
    v.where = `${name}, step ${n}`;
    await v.page.waitForTimeout(60);
    await v.done();
    const was = await state();
    for (const height of [746, 664]) {
      await v.size({ width: 390, height });
      await v.page.waitForTimeout(350);
      const is = await state();
      v.check(is.off < 2, `${height} high: a frame is ${Math.round(is.off)} px off`);
      v.check(is.dark, `${height} high: the lowest part isn't dimmed`);
      v.check(is.pop === was.pop && (!is.pop || n > 1), `${height} high: the popup was ${was.pop ? "open" : "closed"}, it isn't any more`);
      v.check(Math.abs(is.y - was.y) < 90, `${height} high: the page went from ${was.y} to ${is.y}`);
      await good(v, n, n, 7);
    }
    if (n < 7) await v.press("next");
  }
  await v.end();
}
// What comes late: the place of the phone and an answer of the sync service that were asked for before the tour. Nothing of it may show
// in the tour, get lost, or take something away
async function late(iphone) {
  const name = iphone ? "iphone, late" : "phone, late",
    v = await visitor(name, { map: false, iphone }),
    favs = ["space:mine", "space:other"];
  let asked = 0,
    answer;
  await v.page.route(/workers\.dev\/favs/, async (r) => {
    if (asked++) await new Promise((ok) => (answer = ok)); // the second time it takes long
    await r.fulfill({ json: { favs: asked > 1 ? favs : favs.slice(0, 1), updated: 9e15 + asked, likes: { d: {}, at: {} } }, headers: { "Access-Control-Allow-Origin": "*" } }).catch(() => {});
  });
  await v.page.context().grantPermissions(["geolocation"]);
  await v.page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (ok) => (window.here = () => ok({ coords: { latitude: 47.4085, longitude: 8.5072 } })); // Hönggerberg
  });
  await v.open("#study", { favs: ["space:mine"], syncCode: "blue-tiger-4821", favsRev: 5, geoOk: true });
  await v.page.waitForFunction(() => window.here, null, { timeout: 4000 }).catch(() => {}); // the app asked where the phone is
  await v.page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); // back from another app: it asks for the hearts again
  for (let i = 0; i < 40 && !answer; i++) await v.page.waitForTimeout(50);
  await v.start();
  await v.press("start");
  await v.done();
  const at = () => v.page.textContent("#at b"),
    was = await at();
  answer?.();
  await v.page.evaluate(() => window.here?.());
  await v.page.waitForTimeout(300);
  v.check(!!answer && (await v.page.evaluate(() => !!window.here)), "nobody asked for the hearts and the place");
  v.check((await at()) === was, `in the middle of the tour the place became ${await at()}`);
  await v.press("skip");
  await v.gone();
  await v.page.waitForTimeout(400);
  v.check((await at()) !== was, "the place that was found is lost");
  v.check(/2/.test((await v.page.textContent("#nsaved")) || ""), `the hearts are gone: ${await v.page.textContent("#nsaved")}`);
  await v.end();
}
// Started on the map, at another campus: the map of the tour is built while the first steps are read, not when step 5 opens. And after
// the graphics card was away for a moment it is drawn again
async function fromMap() {
  const v = await visitor("desktop, from the map", { size: DESKTOP, still: false });
  await v.open("#map", { at: "HIL" });
  await v.page.waitForSelector("#mv.ready", { state: "attached", timeout: 60000 });
  await v.start();
  await v.page.waitForTimeout(3000); // somebody reads the welcome card
  await v.press("start");
  const built = () => !!document.querySelector("#tour")?.stage.ui.map3d()?.S.zentrum;
  v.check(!(await v.page.evaluate(built)), "the map of Zentrum was already there");
  await v.done();
  v.check(
    await v.page.waitForFunction(built, null, { timeout: 40000 }).then(
      () => true,
      () => false,
    ),
    "the map isn't prepared during step 1",
  );
  await v.page.evaluate(() => (window.map = document.querySelector("#tour").stage.ui.map3d()));
  await v.press("skip");
  await v.gone();
  await v.page.waitForSelector("#mv.ready", { state: "attached", timeout: 60000 });
  const again = await v.page.evaluate(async () => {
    const { R } = window.map,
      lose = R.getContext().getExtension("WEBGL_lose_context");
    lose.loseContext();
    await new Promise((ok) => setTimeout(ok, 300));
    R.shadowMap.needsUpdate = false;
    const seen = new Promise((ok) => R.domElement.addEventListener("webglcontextrestored", () => ok(R.shadowMap.needsUpdate)));
    lose.restoreContext();
    return seen;
  });
  v.check(again, "the shadows aren't drawn again after the graphics card was away");
  await v.end();
}
// Turned while the pictures are still on their way: the live tour starts, and the buttons work
async function turnedEarly() {
  const v = await visitor("iphone, turned early", { map: false, iphone: true });
  v.slow = true;
  await v.page.route(/img\/tour\/.*webp/, async (r) => { // all of them
    await new Promise((ok) => setTimeout(ok, 2500));
    await r.continue().catch(() => {});
  });
  await v.open();
  await v.click("#menuBtn");
  await v.click('#dmenu [data-act="tour"]');
  await v.page.waitForSelector("#tour .t-modal");
  await v.press("start");
  await v.page.waitForTimeout(200);
  v.check(await v.page.evaluate(() => document.querySelector("#tour").classList.contains("t-loads")), "it doesn't wait for the pictures");
  await v.size({ width: PHONE.height, height: PHONE.width });
  await v.page.waitForFunction(() => document.querySelector("#tour").dataset.step === "1", null, { timeout: 9000 }).catch(() => {});
  v.check((await v.step()) === 1, "Full tour does nothing any more");
  v.check(!(await v.page.locator("#tour.t-loads").count()), "the buttons still wait");
  await v.press("skip");
  await v.gone();
  await v.end();
}
// The welcome card has to be seen while it goes: from the tap on, "seen" is how clear it was in the frames in which it had moved
const watchCard = (v) =>
  v.page.evaluate(async () => {
    const card = document.querySelector("#tour .t-modal");
    await Promise.allSettled(card.getAnimations().map((x) => x.finished)); // it is still coming in
    window.seen = 0;
    const look = () => {
      if (!card.isConnected) return;
      const c = getComputedStyle(card);
      if (c.transform !== "none" && !new DOMMatrix(c.transform).isIdentity) window.seen = Math.max(window.seen, +c.opacity);
      requestAnimationFrame(look);
    };
    window.addEventListener("click", look, { capture: true, once: true }); // the tour itself stops the tap on its way to the card
  });
// With all the motion: the quick tour as it is, on the phone with the real map, where the two meet
async function motion(size, iphone) {
  const name = iphone ? "iphone, motion" : size === PHONE ? "phone, motion" : "desktop, motion",
    map = size === PHONE,
    v = await visitor(name, { size, still: false, map, iphone });
  await v.open();
  await v.start();
  await watchCard(v);
  await watchTaps(v);
  await v.press("quick");
  let met = false;
  for (const [i, n] of [1, 4, 5].entries()) {
    v.where = `${name}, quick ${n}`;
    await v.page.waitForTimeout(100);
    v.check(await v.page.evaluate(() => document.querySelector("#tour").classList.contains("busy")), "nothing moves");
    if (!i) v.check((await v.page.evaluate(() => window.seen)) > 0.3, "the welcome card vanishes instead of moving away");
    if (n === 5 && map)
      met = await v.page.waitForSelector("#tour .t-mate.busy ~ .t-fx .t-spark", { state: "attached", timeout: 40000 }).then(
        () => true,
        () => false,
      ); // the sparks of the high five
    await v.done();
    await v.page.waitForTimeout(500);
    await good(v, n, i + 1, 3);
    if (n === 4) v.check((await v.page.evaluate(() => String(window.taps))) === "0,1", "the boxes Tap once, Tap twice don't light up");
    if (!map && !i)
      v.check(
        await v.page.waitForSelector("#tour .t-wig", { timeout: 7000 }).then(
          () => true,
          () => false,
        ),
        "no reminder after 5 seconds",
      );
    if (i < 2) await v.press("next");
  }
  if (map) {
    v.check(met, "no high five");
    v.check(!(await v.page.locator("html.tour-mate").count()), "the map's own figure is still hidden");
    await v.press("skip");
    await v.gone();
    return v.end();
  }
  // the end card, the rest of the steps with Next pressed in the middle of everything, and back
  v.where = `${name}, end`;
  await v.press("next");
  await v.page.waitForTimeout(1200);
  v.check(await v.page.locator("#tour .t-party").count(), "no party");
  v.check(/other 4 steps/.test(await v.page.textContent("#tour .t-modal")), "the other steps aren't offered");
  await v.press("rest");
  for (const [i, n] of [2, 3, 6, 7].entries()) {
    v.where = `${name}, early ${n}`;
    await v.page.waitForTimeout(150 + 420 * i);
    v.check((await v.step()) === n, `it is step ${await v.step()}`);
    await v.press("next");
  }
  v.where = `${name}, back`;
  await v.page.waitForTimeout(300);
  await v.press("start");
  await v.page.waitForTimeout(700);
  await v.press("next");
  await v.page.waitForTimeout(300);
  await v.press("back");
  await v.done();
  await v.page.waitForTimeout(500);
  const s = await look(v);
  v.check(s.text.endsWith("step 1 of 7") && !s.over, `after going back: ${s.text}`);
  await v.page.keyboard.press("Escape");
  await v.gone();
  await v.end();
}
// Escape at every step, and the button in the frame that closes and opens again
async function leaving(size, iphone) {
  const name = iphone ? "iphone, escape" : size === PHONE ? "phone, escape" : "desktop, escape",
    v = await visitor(name, { size, map: false, iphone });
  await v.open("#mensa");
  await v.page.evaluate(() => scrollTo(0, 700));
  const state = () =>
      v.page.evaluate(() =>
        [
          location.hash,
          Math.round(scrollY),
          document.querySelectorAll("dialog[open], #bsheet, #dmenu").length,
          document.documentElement.className,
          document.querySelectorAll("#main .dc").length,
        ].join(" "),
      ),
    was = await state();
  for (const n of [0, ...ALL, 8]) {
    v.where = `${name} at ${n}`;
    await v.start();
    if (n) {
      await v.press("start");
      await v.page.waitForTimeout(30);
      if (n > 1) await v.click(`#tour [data-a=go][data-n="${Math.min(n, 7)}"]`);
      await v.page.waitForTimeout(40);
      await v.done();
      if (n === 8) {
        await v.press("next");
        await v.page.waitForTimeout(40);
        await v.done();
      }
    }
    if (n > 1 && n < 8) {
      await v.press("hit");
      await v.page.waitForTimeout(80);
      v.check(/^Open/.test((await look(v)).hit), "the button in the frame doesn't close");
      if (n % 2) {
        await v.press("hit");
        await v.page.waitForTimeout(80);
        v.check(/^Close/.test((await look(v)).hit), "it doesn't open again");
      }
    }
    await v.page.keyboard.press("Escape");
    await v.gone();
    await v.page.waitForTimeout(40);
    if (n === 8) { // like Done
      v.check(/^#home 0 0 /.test(await state()), `from the last card it leads to ${await state()}`);
      await v.page.evaluate(() => { location.hash = "#mensa"; });
      await v.page.waitForTimeout(150);
      await v.page.evaluate(() => scrollTo(0, 700));
    }
    v.check((await state()) === was, `it left ${await state()} instead of ${was}`);
  }
  // the browser's own Back ends it, on the page that was before
  v.where = `${name}, back`;
  await v.page.evaluate(() => {
    location.hash = "#rooms";
  });
  await v.page.waitForTimeout(100);
  await v.start();
  await v.press("start");
  await v.page.waitForTimeout(60);
  await v.done();
  await v.page.evaluate(() => history.back());
  await v.gone();
  v.check(/^#mensa 0/.test(await state()), `Back leads to ${await state()}`);
  await v.end();
}
// Somebody with filters, another campus and another day: all of it is back afterwards, and nothing was written meanwhile
async function untouched(size, iphone) {
  const name = iphone ? "iphone, own settings" : size === PHONE ? "phone, own settings" : "desktop, own settings",
    v = await visitor(name, { size, map: false, iphone });
  const mine = {
    theme: "light",
    uni: "eth",
    spaceF: { calm: 1 },
    mensaHide: { pork: -1, beef: 1 },
    favs: ["space:mine"],
    at: "CAB",
    showTrucks: true,
  };
  await v.open("#study", mine);
  await v.click("#todayBtn");
  await v.click(".tdays [data-act=tdday]:nth-child(2)");
  await v.click("#tdgo");
  await v.click(".trh [data-act=campsheet]");
  await v.click('#bsheet [data-act=pkarea][data-v="ez"]');
  await v.click("#bsheet .pkx");
  await v.page.waitForTimeout(700);
  /* the site scrolls to its popups */ await v.page.evaluate(() => scrollTo(0, 300));
  const kept = () =>
    v.page.evaluate(() =>
      JSON.stringify(
        Object.entries(localStorage)
          .filter(([k]) => !/^(tour|addApp)$/.test(k))
          .sort(),
      ),
    );
  const page = () =>
    v.page.evaluate(() =>
      [
        location.hash,
        Math.round(scrollY),
        document.querySelector("#todayL").textContent,
        document.querySelector(".trh .cmp").textContent,
        document.querySelector(".fbtn3").textContent,
        document.querySelector("#main .only")?.textContent.slice(0, 12),
        document.querySelectorAll("#res .card").length,
      ].join(" | "),
    );
  const stored = await kept(),
    shown = await page();
  await v.start();
  await v.press("start");
  await v.page.waitForTimeout(40);
  await v.done();
  if (iphone) v.check((await page()) === shown, `the page under the pictures changed: ${await page()}`);
  else {
    v.check((await v.page.textContent("#todayL")) === "Today", "the tour doesn't show today");
    v.check(!(await v.page.locator("#main .only").count()), "the tour shows only one university");
  }
  await v.press("next");
  await v.page.waitForTimeout(40);
  await v.done();
  if (!iphone) v.check(/All/.test(await v.page.textContent(".trh .cmp")), "the tour shows one campus");
  await v.click('#tour [data-a=go][data-n="4"]');
  await v.page.waitForTimeout(60);
  await v.done();
  await good(v, 4, 4, 7);
  v.check((await kept()) === stored, "the tour wrote to the visitor's settings");
  await v.press("skip");
  await v.gone();
  v.check((await kept()) === stored, "settings changed");
  v.check((await page()) === shown, `it was "${shown}", now it is "${await page()}"`);
  // the page closed in the middle of it
  v.where = `${name}, closed`;
  await v.start();
  await v.press("start");
  await v.page.waitForTimeout(40);
  await v.click('#tour [data-a=go][data-n="4"]');
  await v.page.waitForTimeout(60);
  await v.done();
  await v.page.goto(`${URL0}robots.txt`);
  v.check((await kept()) === stored, "settings changed");
  // the last button leads to the start page
  v.where = `${name}, end`;
  await v.page.goto(`${URL0}#mensa`);
  await v.page.waitForTimeout(700);
  await v.start();
  await v.press("start");
  await v.page.waitForTimeout(40);
  await v.click('#tour [data-a=go][data-n="7"]');
  await v.page.waitForTimeout(40);
  await v.done();
  await v.press("next");
  await v.page.waitForTimeout(40);
  await v.done();
  await v.press("finish");
  await v.gone();
  v.check(
    /^#home$/.test(await v.page.evaluate(() => location.hash)) && (await v.page.evaluate(() => scrollY)) === 0,
    "Done doesn't lead to the start page",
  );
  await v.end();
}
// When it comes by itself: without test mode, a visitor's real browser
async function byItself(size) {
  const name = size === PHONE ? "phone, new" : "desktop, new",
    v = await visitor(name, { size, map: false, time: 0 }),
    HALF = 31 * 60e3;
  const come = async (hash, away) => {
    // opens the site again, after being away that long
    await v.page.goto(`${URL0}robots.txt`);
    await v.page.evaluate((ms) => {
      const s = JSON.parse(localStorage.getItem("tour") || "null");
      if (s?.seen && ms) {
        s.seen -= ms;
        localStorage.setItem("tour", JSON.stringify(s));
      }
    }, away);
    await v.page.goto(`${URL0}?n=${count}${hash}`);
    await v.page.waitForFunction(() => document.querySelector("#main")?.firstChild);
    await v.page.waitForTimeout(1500);
    return v.page.evaluate(() => !!document.querySelector("#tour[data-step='0']"));
  };
  const fresh = async () => {
    await v.page.goto(`${URL0}robots.txt`);
    await v.page.evaluate(() => localStorage.clear());
  };
  await fresh();
  v.check(!(await come("#place-3")), "it comes on a link to a place");
  await fresh();
  v.check(!(await come("#map-study-HG")), "it comes on a link to the map");
  await fresh();
  v.check(await come(""), "it doesn't come for a new visitor");
  await v.press("done");
  await v.gone();
  v.check(!(await come("", 0)), "it comes again after a reload");
  v.check(!(await come("", HALF)), "it comes on the second visit");
  await v.page.evaluate(() => localStorage.setItem("addApp", '{"lastClosed":1}'));
  v.check(await come("", HALF), "it doesn't come on the third visit");
  v.check(!(await v.page.locator("#bsheet").count()), "the add to phone pop-up is open, too");
  await v.press("done");
  await v.gone();
  v.check(!(await come("", HALF)), "it comes on the fourth visit");
  v.where = `${name}, started`;
  await fresh();
  await come("");
  await v.press("quick");
  await v.page.waitForTimeout(60);
  await v.done();
  await v.press("skip");
  await v.gone();
  for (const i of [2, 3]) v.check(!(await come("", HALF)), `it comes on visit ${i} after it was left on the way`);
  v.where = `${name}, known`;
  await fresh();
  await v.page.evaluate(() => localStorage.setItem("at", '"CAB"'));
  for (const i of [1, 2, 3]) v.check(!(await come("", HALF)), `it comes on visit ${i} of somebody who knows the app`);
  // the address: also when it was finished, and the address is clean afterwards
  v.where = `${name}, #tour`;
  await v.page.evaluate(() => localStorage.setItem("tour", '{"done":true}'));
  v.check(await come("#tour", 0), "the address #tour doesn't open it");
  v.check((await v.page.evaluate(() => location.hash)) === "#home", "the address isn't cleaned");
  await v.press("done");
  await v.gone();
  await v.page.evaluate(() => {
    location.hash = "#mensa";
  });
  await v.page.waitForTimeout(150);
  await v.page.evaluate(() => {
    location.hash = "#tour";
  });
  await v.page.waitForSelector("#tour .t-modal");
  v.check((await v.page.evaluate(() => location.hash)) === "#mensa", "the address isn't the one of the page");
  await v.page.keyboard.press("Escape");
  await v.gone();
  // from the settings, which close first
  v.where = `${name}, settings`;
  await v.click("#menuBtn");
  await v.click('#dmenu [data-act="about"]');
  await v.click('#prefs [data-act="tour"]');
  await v.page.waitForSelector("#tour .t-modal");
  v.check((await v.page.evaluate(() => document.querySelectorAll("dialog[open]").length)) === 1, "the settings are still open");
  await v.page.keyboard.press("Escape");
  await v.gone();
  await v.end();
}

// Always the same content, also in the night of a holiday and with everything set differently: a weekday at 11:00, all mensas with a
// menu, every campus, no filters, nothing that closes soon, no trucks, nothing outside, no "Add the app". And at each step a skip
// gives everything back, also what came from the network in the meantime
async function fixed(size) {
  const name = size === PHONE ? "phone, fixed" : "desktop, fixed",
    v = await visitor(name, { size, time: +new Date(2026, 11, 25, 23, 40) });
  const mine = { at: "HIL", showTrucks: true, outside: ["velo", "water"], mensaHide: { fish: -1, "no-milk": -1 }, ssort: "seats", msort: "price", mmv: "week", snow: true, priceGroup: 2,
    favs: ["space:mine"], dishes: { "bowl chicken satay": { r: 5, fav: true, name: "Bowl" } }, mprof: [["Mine", { vegan: 1 }]], addApp: { lastSeen: Date.now() } };
  await v.open("#mensa", mine);
  await v.page.waitForTimeout(400);
  const stored = () => v.page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !/^(tour|addApp)$/.test(k)).sort()));
  const page = () => v.page.evaluate(() => {
    const text = (q) => document.querySelector(q)?.textContent.replace(/\s+/g, " ").trim();
    return [location.hash, Math.round(scrollY), document.documentElement.className, text("#todayL"), text("#at b"), text("#sub"), text("#nsaved"), text("#main"), document.querySelectorAll("#main .card").length].join(" | ");
  });
  const kept = await stored(), was = await page();
  const seen = (n) => v.page.evaluate((step) => {
    const all = (q) => [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length), texts = (q) => all(q).map((e) => e.textContent.replace(/\s+/g, " ").trim());
    const me = document.querySelector("#pins .me")?.getBoundingClientRect(), side = document.querySelector(".mside")?.getBoundingClientRect(), text = document.querySelector("#tour .t-card").getBoundingClientRect();
    return { step, day: texts("#todayL")[0] ?? document.querySelector("#todayL").textContent, soon: all(".wtag").length, add: all(".addbanner, .addstrip").length, bell: all("#bellBtn").length, closed: all(".shuttag").length,
      places: all("#res .pc").length, live: texts("#res .pc .occ b").filter((t) => /% full/.test(t)).length, dishes: all("#res .dc").length, mensas: new Set(texts("#res .dc .ml")).size,
      trucks: all(".tk, [data-spot]").length, saved: all(".heart[aria-pressed=true]").length, campus: texts("#mv .camp [aria-pressed=true]")[0], kind: texts("#mv .seg3 [aria-pressed=true]")[0],
      time: texts("#tdt")[0], figure: !!me, card: texts("#mlist .li.on .xph")[0], go: document.querySelector("#pins .me b")?.textContent,
      // the figure on the map stands in the free part of it
      at: me && [me.left, me.top, me.right, me.bottom].map(Math.round), free: me && me.left > side.right && me.right < innerWidth && me.top > 74 && me.bottom < innerHeight && !(me.right > text.left && me.bottom > text.top) };
  }, n);
  for (const n of ALL) {
    v.where = `${name}, step ${n}`;
    await v.start();
    await v.press("start");
    await v.page.waitForTimeout(30);
    if (n > 1) await v.click(`#tour [data-a=go][data-n="${n}"]`);
    await v.page.waitForTimeout(40);
    await v.done();
    if (n === 5) await v.page.waitForSelector("#mv.ready #pins .me", { state: "attached", timeout: 60000 }).then(() => v.page.waitForTimeout(500)); // drawn in software here
    const x = await seen(n);
    v.check(x.day === "Today" && !x.soon && !x.add && !x.bell && !x.closed && !x.trucks && !x.saved, `it shows ${JSON.stringify(x)}`);
    if (n < 4) v.check(x.places > 12 && x.live >= 8, `only ${x.places} places, ${x.live} with a count`);
    if (n === 4) v.check(x.dishes > 12 && x.mensas > 7, `only ${x.dishes} dishes of ${x.mensas} mensas`);
    if (n === 5) {
      v.check(x.figure && /Zentrum/.test(x.campus) && /Study/.test(x.kind), `the map shows ${JSON.stringify(x)}`);
      if (!v.phone) v.check(/^[34] min/.test(x.card) && /^[34] min/.test(x.go) && x.free, `the open building and the figure: ${JSON.stringify(x)}`);
    }
    if (n === 7) v.check(x.time === "11:00", `the time is ${x.time}`);
    await v.press("skip");
    await v.gone();
    await v.page.waitForTimeout(60);
    v.check((await stored()) === kept, "settings changed");
    v.check((await page()) === was, `it was "${was.slice(0, 200)}", now it is "${(await page()).slice(0, 200)}"`);
  }
  // an update of the data that comes in the middle, and one that is still on its way when the tour begins
  v.where = `${name}, update`;
  let late;
  const wait = new Promise((ok) => { late = ok; });
  await v.page.route("**/data/status.json", async (route) => { await wait; await route.continue(); });
  const come = () => v.page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await come();
  await v.page.waitForTimeout(200);
  await v.start();
  await v.press("start");
  await v.page.waitForTimeout(40);
  await v.done();
  const before = await v.page.textContent("#main");
  late();
  await come();
  await v.page.waitForTimeout(600);
  v.check((await v.page.textContent("#main")) === before, "an update changed the page in the middle of the tour");
  await v.press("skip");
  await v.gone();
  await v.page.waitForTimeout(500);
  v.check((await page()) === was, `after an update it is "${(await page()).slice(0, 200)}"`);
  await v.end();
}

// The pictures: every frame is where the live tour has it, they come only with the tour, in the right mode, and when they don't come
// the live tour takes over
async function pictures() {
  const name = "iphone, pictures",
    frames = async (v) => {
      const L = [];
      await v.open("#home", { theme: "dark" });
      await v.start();
      await v.press("start");
      for (const n of ALL) {
        await v.page.waitForTimeout(40);
        await v.done();
        if (n === 5) await v.page.waitForTimeout(300);
        L.push(await v.page.evaluate(() => { const { stage } = document.querySelector("#tour"); return [stage.F, stage.X, stage.cb].map((b) => b.slice(0, 4).map(Math.round)); }));
        if (n < 7) await v.press("next");
      }
      return L;
    };
  const live = await visitor("phone, frames", { map: false }), v = await visitor(name, { iphone: true, map: false }), asked = [];
  v.page.on("request", (r) => /img\/tour\//.test(r.url()) && asked.push(r.url()));
  await v.open("#home", { theme: "light" });
  await v.page.waitForTimeout(500);
  v.check(!asked.length, `they are loaded before the tour: ${asked}`);
  const [a, b] = [await frames(live), await frames(v)];
  // Step 1 scrolls: there only the size counts. The menu of the real page has a line of test mode
  const size = ([x, , w, h]) => [x, w, h], far = (p, q) => p.some((n, i) => Math.abs(n - q[i]) > 2);
  for (const n of ALL) {
    v.where = `${name}, step ${n}`;
    const [[f, m, c], [f2, m2, c2]] = [a[n - 1], b[n - 1]];
    v.check(!far(size(f).slice(0, n === 6 ? 2 : 3), size(f2)) && (n === 1 || Math.abs(f[1] - f2[1]) <= 2) && !far([m[0]], [m2[0]]) && !far(c, c2), `the frame is ${f2}, on the real page ${f}; he stands at ${m2}, there at ${m}`);
  }
  v.where = `${name}, modes`;
  const set = await setOf(), fileOf = (u) => u.match(/(\w+)\.webp/)?.[1], season = tourSeason(new Date(noon)).id, of = (page, mode) => set.files[page].map((x) => set.seasons[season][mode][x] || set.img[mode][x]);
  const wanted = (modes) => [...new Set(Object.entries(modes).flatMap(([page, mode]) => [...of(page, mode), ...(page === "map" ? set.scenes[season][mode] : [])]))].sort().join();
  const got = () => [...new Set(asked.map(fileOf).filter(Boolean))].sort().join();
  v.check(asked.length > 25 && got() === wanted({ study: "dark", mensa: "dark", map: "dark", home: "dark" }), `for a dark page it asks for ${asked.length} files, but not those that are needed`);
  asked.length = 0;
  await v.open("#home");
  await v.start();
  await v.press("start");
  await v.done();
  v.check(got() === wanted({ study: "dark", mensa: "dark", map: "light", home: "dark" }), `without a theme: ${asked}`);
  await v.page.keyboard.press("Escape");
  await v.gone();
  asked.length = 0;
  await v.open("#home", { theme: "light" });
  await v.start();
  await v.press("start");
  await v.done();
  v.check(got() === wanted({ study: "light", mensa: "light", map: "light", home: "light" }), `for a light page: ${asked}`);
  await v.page.keyboard.press("Escape");
  await v.gone();
  const STUDY2 = `**/${set.img.dark["study-2"]}.webp`;
  // Slow: the tour waits for them. Broken: the live one, from the card he is at
  v.where = `${name}, slow`;
  await v.page.route(STUDY2, async (route) => { await new Promise((ok) => setTimeout(ok, 1500)); await route.continue(); });
  await v.open("#home");
  await v.start();
  v.slow = true;
  await v.press("quick");
  v.slow = false;
  v.check(await v.page.evaluate(() => document.querySelector("#tour.t-loads")?.dataset.step === "0"), "it doesn't wait for its pictures");
  await v.done();
  await v.page.waitForTimeout(60);
  await good(v, 1, 1, 3);
  await v.page.keyboard.press("Escape");
  await v.gone();
  for (const [what, handle] of [["one is missing", (route) => route.fulfill({ status: 404 })], ["one is broken", (route) => route.fulfill({ contentType: "image/webp", body: "no picture" })]]) {
    v.where = `${name}, ${what}`;
    v.iphone = true;
    await v.page.unroute(STUDY2);
    await v.page.route(STUDY2, handle);
    await v.open("#home");
    await v.start();
    await v.press("start");
    await v.page.waitForFunction(() => document.querySelector("#tour")?.dataset.step === "1", null, { timeout: 8000 });
    await v.done();
    v.iphone = false;
    await good(v, 1, 1, 7);
    await v.press("next");
    await v.page.waitForTimeout(40);
    await v.done();
    await good(v, 2, 2, 7);
    await v.press("skip");
    await v.gone();
    v.check((await v.page.evaluate(() => document.documentElement.className + document.querySelectorAll("dialog[open], #bsheet").length)) === "still0", "something of it is left");
  }
  await live.end();
  await v.end();
}

/* ---- The tour for Reduce Motion, and which one runs ---- */
const kindOf = (size, iphone) => (iphone ? "iphone" : size === PHONE ? "phone" : "desktop");
const card = (v) =>
  v.page.evaluate(() => {
    const tour = document.querySelector("#tour"),
      box = document.querySelector("#tour .t-box:not([hidden])");
    return {
      box: box && box.innerText,
      title: box?.querySelector("h3")?.textContent,
      how: !!box?.querySelector("#tour-how:not([hidden])"),
      less: tour?.classList.contains("t-less"),
      focus: document.activeElement?.dataset.a,
      lang: document.documentElement.lang.slice(0, 2),
      select: tour?.querySelector(".t-lang select")?.value,
      all: tour?.querySelector(".t-box .switch")?.checked,
    };
  });
const kept = (v) => v.page.evaluate(() => [document.documentElement.className, location.hash, JSON.stringify(Object.entries(localStorage).filter(([k]) => !/^(tour|addApp)$/.test(k)).sort())].join(" "));
async function which(size, iphone) {
  const name = `${kindOf(size, iphone)}, which tour`;
  // still: Reduce Motion on the device, hand: Animations in the settings (still: true is off), less: the tour for Reduce Motion runs
  const CASES = [
    ["Reduce Motion", { still: true, box: true, less: true }],
    ["Reduce Motion, all animations", { still: true, box: true, all: true, less: false }],
    ["Reduce Motion, on by hand", { still: true, hand: { still: false }, less: false }],
    ["off by hand", { still: false, hand: { still: true }, less: true }],
    ["nothing", { still: false, less: false }],
    ["switched off meanwhile", { still: true, box: true, turned: "no-preference", less: false }],
    ["switched on meanwhile", { still: false, turned: "reduce", less: true }],
  ];
  for (const [what, x] of CASES) {
    const v = await visitor(`${name}: ${what}`, { size, iphone, still: x.still, once: false, map: false });
    await v.open("#home", x.hand);
    const was = await kept(v);
    await v.start();
    let c = await card(v);
    v.check(c.title === (x.box ? "Reduce Motion is on" : undefined), `the box says ${c.title}`);
    v.check(c.focus === "quick", `the focus is on ${c.focus}`);
    if (x.box && !x.all) {
      v.check(!c.how && c.all === false, "how to turn it off is open, or the switch is on");
      await v.press("how");
      c = await card(v);
      v.check(c.how && (iphone ? /Open Settings\..*then Motion\..*Per-App Settings\./s : /Look for Reduce Motion|Open System Settings/).test(c.box), `opened, the box says ${c.box}`);
      await v.press("how");
      v.check(!(await card(v)).how, "it doesn't close again");
    }
    if (x.all) await v.page.locator("#tour .t-box .switch").click();
    if (x.turned) {
      await v.page.emulateMedia({ reducedMotion: x.turned });
      // a busy computer tells the page later. If the text never comes, the check below says what is there instead
      const says = `Reduce Motion is ${x.turned === "reduce" ? "on" : "off"}`;
      await v.page.waitForFunction((text) => document.querySelector("#tour .t-box:not([hidden])")?.innerText.startsWith(text), says, { polling: 30, timeout: 8000 }).catch(() => {});
      c = await card(v);
      v.check(x.turned === "reduce" ? c.title === "Reduce Motion is on" : /^Reduce Motion is off\. You’ll see all animations\.$/.test(c.box), `after the change the box says ${c.box}`);
    }
    await v.press("start");
    await v.page.waitForTimeout(500);
    c = await card(v);
    v.check(c.less === x.less, `it is the ${c.less ? "one for Reduce Motion" : "normal one"}`);
    v.check(await v.page.evaluate(() => document.querySelector("#tour").classList.contains("busy")), "nothing moves");
    await v.press("skip");
    await v.gone();
    const now = await kept(v);
    v.check(now === (x.turned ? now : was), `it was ${was}, now it is ${now}`);
    if (x.turned) v.check(/still/.test(now) === (x.turned === "reduce"), `afterwards the site has ${now}`);
    await v.end();
  }
}
// Step 1 of the normal tour, where the page scrolls while he walks: Next is nearly full when he is done (a slow computer makes him later, never earlier)
async function fills(size, iphone) {
  const name = `${kindOf(size, iphone)}, Next in step 1`,
    v = await visitor(name, { size, iphone, once: false, map: "fast" });
  await v.open();
  await v.start();
  await v.page.evaluate(() => {
    const look = () => {
      const tour = document.querySelector("#tour"), t = tour?.stage.busyFor;
      if (t && tour.dataset.step === "1") window.nextWas = [t.ms, performance.now() - t.from];
      requestAnimationFrame(look);
    };
    look();
  });
  await v.press("start");
  await v.done();
  const [guess, was] = await v.page.evaluate(() => window.nextWas);
  v.check(was / guess > 0.85, `the guess was ${Math.round(guess)} ms, he took ${Math.round(was)} ms`);
  await v.press("skip");
  await v.gone();
}
// How far he goes in one go while he can be seen, the boxes of step 4 and the high five, how full Next is when a step ends
const watchHim = (v) =>
  v.page.evaluate(() => {
    const seen = (window.seen = { most: 0, taps: [], met: 0, full: {}, zoom: 0 });
    let go = null, rest = 0;
    const look = () => {
      const tour = document.querySelector("#tour");
      if (!tour) return;
      const s = tour.stage, X = s.X && s.xo > 0.02 ? [...s.X] : null, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), n = tour.dataset.step;
      if (!X) go = null;
      else if (!go) go = [X, X];
      else if (far(X, go[1]) > 0.05) {
        go[1] = X;
        rest = 0;
        if (far(...go) > seen.most) Object.assign(seen, { most: far(...go), at: `step ${n}, ${go.map((p) => p.map(Math.round))}` });
      } else if (++rest > 3) go = [X, X]; // he stands: the next go begins
      seen.zoom = Math.max(seen.zoom, s.k);
      const on = [...tour.querySelectorAll(".t-tp")].findIndex((e) => e.classList.contains("on"));
      if (on >= 0 && seen.taps.at(-1) !== on) seen.taps.push(on);
      if (tour.querySelector(".t-mate.busy ~ .t-fx .t-spark")) seen.met++;
      if (tour.classList.contains("busy") && s.busyFor && s.filling) seen.full[n] = Math.min(1, s.filling.currentTime / s.busyFor.ms);
      requestAnimationFrame(look);
    };
    look();
  });
async function less(size, iphone) {
  const name = `${kindOf(size, iphone)}, Reduce Motion`,
    v = await visitor(name, { size, iphone, once: false, map: "fast" });
  await v.open();
  const was = await kept(v);
  await v.start();
  await watchHim(v);
  await v.press("start");
  for (const n of ALL) {
    v.where = `${name}, step ${n}`;
    await v.page.waitForTimeout(80);
    v.check(await v.page.evaluate(() => document.querySelector("#tour").classList.contains("busy")), "nothing moves");
    await v.done();
    await v.page.waitForTimeout(150);
    await good(v, n, n, 7);
    await v.shot(n);
    if (n === 2)
      v.check(
        await v.page.waitForSelector("#tour .t-lit", { timeout: 15000 }).then(
          () => true,
          () => false,
        ),
        "no reminder after 5 seconds",
      );
    if (n < 7) await v.press("next");
  }
  v.where = `${name}, end`;
  await v.press("next");
  await v.page.waitForTimeout(1300);
  v.check((await v.page.locator("#tour .t-party .t-ptr").count()) === 2, "the two don't cheer");
  v.check(!!(await v.page.locator("#tour .t-con").count()), "no confetti");
  await v.shot("end");
  const seen = await v.page.evaluate(() => window.seen);
  v.check(seen.most > 25 && seen.most <= 42, `he goes ${Math.round(seen.most)} px in one go: ${seen.at}`);
  v.check(seen.taps.join() === "0,1", `Tap once, Tap twice: ${seen.taps}`);
  v.check(seen.met > 5, "no high five");
  v.check(seen.zoom <= 1, `he grows to ${seen.zoom}`);
  for (const [n, full] of Object.entries(seen.full)) v.check(full > 0.85, `step ${n}: Next is only ${Math.round(full * 100)}% full when he is done`);
  await v.press("finish");
  await v.gone();
  v.check((await kept(v)) === was, `it was ${was}, now it is ${await kept(v)}`);
  await v.end();
}
// Next in the middle of everything, Skip at each step, and Reduce Motion switched in the middle: no errors, and the site is as it was
async function hasty(size, iphone, still) {
  const name = `${kindOf(size, iphone)}, in a hurry${still ? ", Reduce Motion" : ""}`,
    v = await visitor(name, { size, iphone, still, once: false, map: false });
  await v.open();
  const was = await kept(v),
    same = async (what) => {
      await v.gone();
      await v.page.waitForTimeout(60);
      const now = `${await kept(v)}${await v.page.evaluate(() => document.querySelectorAll("dialog[open], #bsheet, #dmenu").length + document.querySelector("#main").style.opacity)}`;
      v.check(now === `${was}0`, `${what}: it was ${was}, now it is ${now}`);
    };
  for (const wait of [40, 260, 700]) {
    v.where = `${name}, Next every ${wait} ms`;
    await v.start();
    await v.press("start");
    for (const n of ALL) {
      await v.page.waitForTimeout(wait + 37 * n);
      v.check((await v.step()) === n, `it is step ${await v.step()}, not ${n}`);
      if (n === 4) await v.press("back").then(() => v.page.waitForTimeout(wait)).then(() => v.press("next"));
      await v.press("next");
    }
    await v.page.waitForTimeout(wait);
    v.check((await v.step()) === 8, "no end card");
    await v.press("finish");
    await v.gone();
    await v.page.evaluate(() => { location.hash = "#home"; });
    await v.page.waitForTimeout(150);
  }
  for (const n of ALL) {
    v.where = `${name}, Skip at ${n}`;
    await v.start();
    await v.press("start");
    await v.page.waitForTimeout(30);
    if (n > 1) await v.click(`#tour [data-a=go][data-n="${n}"]`);
    await v.page.waitForTimeout(300 + 230 * n);
    await v.press("skip");
    await same("after Skip");
  }
  v.where = `${name}, switched`;
  await v.start();
  await v.press("start");
  for (const n of ALL) {
    await v.page.waitForTimeout(500);
    const now = (still ? n : n + 1) % 2 === 1, // with n = 1 as it was at the beginning
      { less: is } = await card(v);
    v.check(is === now, `step ${n} is ${is ? "the one for Reduce Motion" : "the normal one"}`);
    await v.page.emulateMedia({ reducedMotion: now ? "no-preference" : "reduce" });
    await v.page.waitForTimeout(120);
    v.check((await card(v)).less === now, `step ${n} changed in the middle`);
    if (n < 7) await v.press("next");
  }
  await v.page.emulateMedia({ reducedMotion: still ? "reduce" : "no-preference" });
  await v.press("skip");
  await same("afterwards");
  await v.end();
}
// How fast he walks: on desktops faster in the two steps on the map, in both tours, on phones the same everywhere. And there Next is full
// when he is done
async function speed(size, iphone, route) {
  const name = `${kindOf(size, iphone)}, walking, ${route}`,
    v = await visitor(name, { size, iphone, still: false, map: "fast" }),
    list = route === "quick" ? [1, 4, 5] : ALL;
  await v.open();
  await v.start();
  await v.page.evaluate(() => {
    const { stage } = document.querySelector("#tour"), { walk, tw } = stage;
    window.walks = [];
    let now = null;
    stage.walk = function (place, ...more) { const to = place(); now = Math.hypot(to[0] - this.X[0], to[1] - this.X[1]); return walk.call(this, place, ...more); };
    stage.tw = function (ms, ...more) { if (now > 200) window.walks.push([+document.querySelector("#tour").dataset.step, Math.round(now / ms * 1000)]); now = null; return tw.call(this, ms, ...more); };
  });
  await watchHim(v);
  await v.press(route);
  for (const n of list) {
    await v.page.waitForTimeout(80);
    await v.done();
    if (n !== list.at(-1)) await v.press("next");
  }
  const walks = await v.page.evaluate(() => window.walks), { full } = await v.page.evaluate(() => window.seen);
  const want = (n) => (v.phone ? 475 : n === 5 || n === 6 ? 1100 : 750);
  v.check(walks.filter(([n]) => n === 5 || n === 6).length >= (route === "quick" ? 2 : 3), `only ${walks.length} walks`);
  for (const [n, fast] of walks) v.check(Math.abs(fast - want(n)) < 4, `step ${n}: ${fast} px per second instead of ${want(n)}`);
  for (const n of [5, 6].filter((x) => list.includes(x))) v.check(full[n] > 0.85, `step ${n}: Next is only ${Math.round(full[n] * 100)}% full when he is there`);
  await v.end();
}
// The language on the welcome card: after each change it is there again, in the new language, and the choice stays
async function language(iphone) {
  const name = iphone ? "iphone, language" : "desktop, language",
    v = await visitor(name, { size: iphone ? PHONE : DESKTOP, iphone, once: false, map: false }),
    asked = [];
  v.page.on("request", (r) => /img\/tour\//.test(r.url()) && asked.push(r.url().match(/tour\/(\w+)\./)[1]));
  v.page.on("framenavigated", () => (asked.length = 0)); // only what the page in the new language asks for
  const pick = async (lang, there) => {
    const loaded = v.page.waitForEvent("load");
    await v.page.locator("#tour .t-lang select").selectOption(lang);
    await loaded;
    await v.done();
    await v.page.waitForTimeout(500);
    const c = await card(v),
      title = await v.page.textContent("#tour #tour-h");
    v.check(title === WORDS[lang].welcome && c.lang === lang && c.select === lang, `the card says "${title}", the language is ${c.lang}, the select ${c.select}`);
    v.check(c.focus === "quick", `the focus is on ${c.focus}`);
    v.check(c.all === there, `the switch is ${c.all}, not ${there}`);
    if (iphone) {
      const set = await setOf(lang), own = [set.img, ...Object.values(set.seasons)].flatMap((x) => [x.dark, x.light]).flatMap(Object.values).concat(Object.values(set.scenes).flatMap((x) => [...x.dark, ...x.light]), lang);
      v.check(asked.length > 25 && asked.every((x) => own.includes(x)), `for ${lang} it asks for ${asked.filter((x) => !own.includes(x))}`);
    }
    v.check((await v.page.evaluate(() => sessionStorage.length)) === 0, "the card would come again");
  };
  const reload = async () => {
    await v.page.reload();
    await v.page.waitForFunction(() => document.querySelector("#main")?.firstChild);
    await v.page.waitForTimeout(1400);
    return v.page.evaluate(() => [document.documentElement.lang.slice(0, 2), !!document.querySelector("#tour")].join());
  };
  // by itself, for a new visitor
  await v.page.goto(`${URL0}robots.txt`);
  await v.page.evaluate(() => localStorage.clear());
  await v.page.goto(URL0);
  await v.done();
  v.where = `${name}, by itself`;
  await pick("de", false);
  await v.page.locator("#tour .t-box .switch").click();
  await pick("zh", true);
  await pick("en", true);
  await pick("de", true);
  await v.press("done");
  await v.gone();
  v.check((await reload()) === "de,false", `after Skip and a reload: ${await reload()}`);
  v.check((await v.page.evaluate(() => JSON.parse(localStorage.tour).asked)) === 1, "it was counted more than once");
  // from the menu, on another page
  v.where = `${name}, from the menu`;
  await v.open("#mensa", { mensaHide: { pork: -1 }, tour: { done: true } });
  const kept = () => v.page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !/^(lang|addApp)$/.test(k)).sort())),
    was = await kept();
  await v.start();
  await pick("zh", false);
  v.check((await v.page.evaluate(() => location.hash)) === "#mensa", "it isn't on the page it was started on");
  // the tour runs in that language, and nothing but the language is kept
  await v.press("quick");
  await v.page.waitForTimeout(900);
  v.check((await v.page.textContent("#tour .t-card h2")) === WORDS.zh.s1, "the first step is in another language");
  await v.press("skip");
  await v.gone();
  v.check((await kept()) === was, `kept: ${await kept()} instead of ${was}`);
  v.check((await reload()) === "zh,false", `after a normal reload: ${await reload()}`);
  // without a connection
  v.where = `${name}, no connection`;
  await v.start();
  await v.page.route("**/i18n/fr.json*", (r) => r.abort());
  await v.page.locator("#tour .t-lang select").selectOption("fr");
  await v.page.waitForSelector("#tour .toast.on");
  const c = await card(v),
    [text, wanted, above] = [
      await v.page.textContent("#tour .toast"),
      JSON.parse(await readFile(join(SITE, "i18n/zh.json"), "utf8")).common.checkConnection,
      await v.page.evaluate(() => { const e = document.querySelector("#tour .toast"), b = e.getBoundingClientRect(); e.style.pointerEvents = "auto"; return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === e || getComputedStyle(e).transform !== "none"; }),
    ];
  v.check(text === wanted && above, `the message says "${text}"`);
  v.check(c.lang === "zh" && c.select === "zh" && (await v.step()) === 0, `the language is ${c.lang}, the select says ${c.select}`);
  await v.press("done");
  await v.gone();
  v.check((await reload()) === "zh,false", `without a connection it became ${await reload()}`);
  await v.end();
}
// With how to turn it off open the card is higher than the phone: a finger scrolls it, and nothing under it. And a browser that doesn't say
// when Reduce Motion was switched off: then the page looks when somebody comes back
async function cardFinger() {
  const v = await visitor("iphone, welcome card by finger", { size: { width: 320, height: 568 }, iphone: true, once: false, map: false }),
    { page } = v,
    top = () => page.evaluate(() => [Math.round(document.querySelector("#tour .t-modal").scrollTop), Math.round(scrollY)]);
  await page.addInitScript("MediaQueryList.prototype.addEventListener = () => {};");
  await v.open();
  await v.start();
  await page.waitForTimeout(700);
  const cdp = await page.context().newCDPSession(page),
    drag = async (from, to) => {
      const at = (y) => [{ x: 150, y }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(from) });
      for (let i = 1; i <= 12; i++) {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(from + ((to - from) * i) / 12) });
        await page.waitForTimeout(16);
      }
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForTimeout(500);
    };
  await drag(500, 250);
  v.check(String(await top()) === "0,0", `closed, a finger moves it to ${await top()}`);
  await v.press("how");
  await page.evaluate(() => (document.querySelector("#tour .t-modal").scrollTop = 0));
  await drag(500, 60);
  const [went, below] = await top(),
    most = await page.evaluate(() => { const m = document.querySelector("#tour .t-modal"); return m.scrollHeight - m.clientHeight; });
  v.check(most > 40 && Math.abs(went - most) < 2 && below === 0, `open, a finger scrolls the card by ${went} of ${most} and the page by ${below}`);
  v.check(await page.evaluate(() => document.querySelector("#tour [data-a=done]").getBoundingClientRect().bottom <= innerHeight), "Skip can't be reached");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  v.check((await card(v)).how, "back on the page with Reduce Motion still on, the steps are closed");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForTimeout(100);
  v.check((await card(v)).title === "Reduce Motion is on", "it knew without looking");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  v.check(/^Reduce Motion is off/.test((await card(v)).box), `back on the page the box says ${(await card(v)).box}`);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow")));
  v.check((await card(v)).title === "Reduce Motion is on", "pageshow doesn't make it look");
  await v.end();
}
// By keyboard: the language, the switch and how to turn it off can be reached and used, and don't start the tour
async function cardKeys() {
  const name = "desktop, welcome card by keyboard",
    v = await visitor(name, { size: DESKTOP, map: false }),
    key = (k) => v.page.keyboard.press(k),
    on = () => v.page.evaluate(() => { const e = document.activeElement; return [e.dataset.a || e.localName, e.labels?.[0]?.innerText.split("\n")[0] || e.textContent.trim()].join(": "); });
  await v.open();
  await v.start();
  const seen = [];
  for (let i = 0; i < 6; i++) {
    await key("Tab");
    seen.push(await on());
  }
  v.check(seen.join(", ") === "start: Full tour, 7 steps, done: Skip, select: Language, input: All animations, how: How to turn it off, quick: Quick tour, 3 steps", `Tab reaches ${seen.join(", ")}`);
  await key("Shift+Tab");
  await key("Enter");
  v.check((await card(v)).how, "Enter doesn't open how to turn it off");
  await key("Shift+Tab");
  await key("Space");
  v.check((await card(v)).all, "Space doesn't press the switch");
  await key("ArrowRight");
  v.check((await v.step()) === 0, "an arrow on the switch starts the tour");
  await key("Escape");
  await v.gone();
  await v.end();
}
// The other languages: the welcome card with its box fits, and the tour for Reduce Motion goes through, with nothing cut off and nothing English
const fits = (v) =>
  v.page.evaluate(() => {
    const bad = [], W = innerWidth, H = innerHeight;
    for (const e of document.querySelectorAll("#tour .t-hud :is(h2, h3, p, b, small, button, li, select)")) {
      if (!e.checkVisibility()) continue;
      const b = e.getBoundingClientRect();
      if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") bad.push(`cut off: ${e.textContent.slice(0, 40)}`);
      if (b.left < 0 || b.right > W + 1 || b.top < 0 || b.bottom > H + 1) bad.push(`outside: ${e.textContent.slice(0, 40)}`);
    }
    return { bad, texts: [...document.querySelectorAll("#tour .t-hud :is(h2, h3, p, b, small, button, li)")].map((e) => (e.children.length ? "" : e.textContent.trim())).filter(Boolean) };
  });
async function inLanguage(lang) {
  const own = new Set(Object.values(WORDS[lang])),
    english = new Set(Object.values(WORDS.en).filter((text) => text.length > 2 && !own.has(text)));
  const lookAt = async (v) => {
    const { bad, texts } = await fits(v);
    v.check(!bad.length, bad.join("; "));
    v.check(!texts.some((x) => english.has(x)), `English: ${texts.filter((x) => english.has(x))}`);
  };
  // on the real pages: each step at once
  for (const size of [PHONE, DESKTOP]) {
    const v = await visitor("", { size, map: false, lang });
    await v.open();
    await v.start();
    await v.press("start");
    for (const n of ALL) {
      v.where = `${kindOf(size)}, ${lang}, step ${n}`;
      await v.page.waitForTimeout(60);
      await v.done();
      await good(v, n, n, 7);
      await lookAt(v);
      if (n < 7) await v.press("next");
    }
    await v.end();
  }
  const name = `iphone, ${lang}`,
    v = await visitor(name, { iphone: true, once: false, lang }),
    look = () => lookAt(v);
  for (const size of [{ width: 320, height: 568 }, PHONE]) {
    v.where = `${name}, welcome card ${size.width}x${size.height}`;
    await v.size(size);
    await v.open();
    await v.start();
    await v.page.waitForTimeout(700); // it has come up
    await look();
    const { high, seen } = await v.page.evaluate(() => { const m = document.querySelector("#tour .t-modal"); return { high: m.scrollHeight, seen: m.clientHeight }; });
    v.check(high <= seen, `the card has to be scrolled: ${high} in ${seen}`);
    await v.shot(`card-${size.width}`);
    await v.press("how");
    v.check((await v.page.locator("#tour-how li").count()) === 4, "the steps for the iPhone aren't there");
    if (size !== PHONE) await v.press("done").then(v.gone);
  }
  await v.press("start");
  for (const n of ALL) {
    v.where = `${name}, step ${n}`;
    await v.page.waitForTimeout(80);
    await v.done();
    await v.page.waitForTimeout(250);
    await good(v, n, n, 7);
    await look();
    const off = await v.page.evaluate(() => { const { stage } = document.querySelector("#tour"), want = stage.box(stage.cs.s); return Math.max(...stage.F.slice(0, 4).map((x, i) => Math.abs(x - want[i]))); });
    v.check(off < 2, `the frame is ${Math.round(off)} px off`);
    await v.press("next");
  }
  await v.page.waitForTimeout(900);
  v.where = `${name}, end`;
  await look();
  await v.end();
}

/* ---- How it closes ---- */
// Where a tap lands next to the card, and a button of the page is below it
const beside = (v) => v.page.evaluate(() => {
  const c = document.querySelector("#tour .t-modal").getBoundingClientRect();
  return innerWidth <= 760 ? [innerWidth / 2, Math.max(20, c.top / 2)] : [Math.max(20, c.left / 2), innerHeight / 2];
});
const tapAt = (v, [x, y]) => (v.phone ? v.page.touchscreen.tap(x, y) : v.page.mouse.click(x, y));
const isOpen = (v) => v.page.evaluate(() => !!document.querySelector("#tour"));
// Straight to the last card
const toEnd = async (v) => {
  await v.press("start");
  await v.page.waitForTimeout(30);
  await v.click('#tour [data-a=go][data-n="7"]');
  await v.page.waitForTimeout(40);
  await v.done();
  await v.press("next");
  await v.page.waitForTimeout(40);
  await v.done();
};
async function closing(size, iphone) {
  const name = `${kindOf(size, iphone)}, closing`,
    v = await visitor(name, { size, iphone, map: false });
  const mine = { spaceF: { calm: 1 }, mensaHide: { pork: -1, beef: 1 }, favs: ["space:mine"], at: "CAB" };
  // what the page says, and that nothing on it was pressed
  const says = () => v.page.evaluate(() => {
    const text = (q) => document.querySelector(q)?.textContent.replace(/\s+/g, " ").trim();
    return [location.hash, text("#todayL"), text("#at b"), text(".trh .cmp"), text(".fbtn3"), text("#mv .camp [aria-pressed=true]"), text("#mv .seg3 [aria-pressed=true]"), document.querySelectorAll("#main .card").length, document.querySelectorAll("dialog[open], #bsheet, #dmenu").length].join(" | ");
  });
  const WAYS = {
    done: () => v.press("finish"),
    escape: () => v.page.keyboard.press("Escape"),
    "Android's back button": () => v.page.evaluate(() => document.querySelector("#tour").dispatchEvent(new Event("cancel", { cancelable: true }))),
    "a tap next to it": async () => { await v.page.waitForTimeout(550); await tapAt(v, await beside(v)); },
  };
  const visit = (hash) => v.page.evaluate((to) => { location.hash = to; }, hash).then(() => v.page.waitForTimeout(250));
  await v.open("#home", mine);
  for (const [i, hash] of ["#mensa", "#study", "#map", "#home"].entries()) {
    const [way, close] = Object.entries(WAYS)[i];
    await visit(hash);
    if (hash === "#study") { // another day and only one campus
      await v.click("#todayBtn");
      await v.click(".tdays [data-act=tdday]:nth-child(2)");
      await v.click("#tdgo");
      await v.click(".trh [data-act=campsheet]");
      await v.click('#bsheet [data-act=pkarea][data-v="ez"]');
      await v.click("#bsheet .pkx");
      await v.page.waitForTimeout(400);
    }
    await v.page.evaluate(() => scrollTo(0, 400));
    const was = await says(), stored = await kept(v);
    v.where = `${name}, ${way}, from ${hash}`;
    await v.start();
    await toEnd(v);
    await close();
    await v.gone();
    await v.page.waitForTimeout(100);
    v.check((await v.page.evaluate(() => [location.hash, scrollY, document.querySelectorAll("dialog[open], #bsheet, #dmenu").length].join())) === "#home,0,0", `it leads to ${await says()}, ${await v.page.evaluate(() => scrollY)} px down`);
    await visit(hash);
    v.check((await says()) === was, `it was ${was}, now it is ${await says()}`);
    v.check((await kept(v)).replace(/^\S* /, "") === stored.replace(/^\S* /, ""), "settings changed");
    // a tap next to the welcome card: like Skip, the page stays
    v.where = `${name}, welcome card, from ${hash}`;
    await v.page.evaluate(() => scrollTo(0, 400));
    const top = await v.page.evaluate(() => scrollY);
    await v.start();
    await v.page.waitForTimeout(550);
    await tapAt(v, await beside(v));
    await v.gone();
    await v.page.waitForTimeout(100);
    v.check((await says()) === was && (await v.page.evaluate(() => scrollY)) === top, `it was ${was}, now it is ${await says()}`);
  }
  await v.end();
}
// What isn't a tap next to the card, and must not close it. With all the motion: it still comes in when somebody taps too early
async function notClosing(size, iphone) {
  const name = `${kindOf(size, iphone)}, not closing`,
    v = await visitor(name, { size, iphone, map: false, still: false });
  await v.open("#home");
  const stays = async (what) => { await v.page.waitForTimeout(150); v.check(await isOpen(v), `${what} closes it`); };
  const swipe = async ([x, y]) => {
    if (!v.phone) {
      await v.page.mouse.move(x, y); await v.page.mouse.down(); await v.page.mouse.move(x + 60, y + 50, { steps: 4 }); await v.page.mouse.up();
      return;
    }
    const cdp = await v.page.context().newCDPSession(v.page), send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await send("touchStart", [{ x, y }]);
    for (let i = 1; i <= 4; i++) await send("touchMove", [{ x: x + 15 * i, y: y + 12 * i }]);
    await send("touchEnd", []);
  };
  await v.click("#menuBtn");
  await v.click('#dmenu [data-act="tour"]');
  await v.page.waitForSelector("#tour .t-modal");
  await tapAt(v, v.phone ? [size.width / 2, 20] : [20, size.height / 2]);
  await stays("a tap right after the welcome card came");
  await v.done();
  await v.page.waitForTimeout(600);
  await swipe(await beside(v));
  await stays("a swipe next to the welcome card");
  // the language: opening the list, closing it with a tap next to it, and choosing the one that is chosen already
  const select = v.page.locator("#tour .t-lang select"), box = await select.boundingBox();
  await tapAt(v, [box.x + box.width / 2, box.y + box.height / 2]);
  await v.page.waitForTimeout(200);
  await tapAt(v, await beside(v));
  await stays("the tap that closes the list of languages");
  await select.dispatchEvent("change");
  await tapAt(v, await beside(v));
  await stays("choosing a language");
  // the steps
  await v.press("start");
  await v.done();
  await v.page.waitForTimeout(700);
  v.phone ? await v.page.touchscreen.tap(8, 330) : await v.page.mouse.click(8, 450);
  await stays("a tap during the steps");
  v.check((await v.step()) === 1, `a tap during the steps leads to ${await v.step()}`);
  // Next, Next, Next: the last card stays
  await v.click('#tour [data-a=go][data-n="7"]');
  await v.page.waitForTimeout(60);
  const next = await v.page.locator("#tour [data-a=next]").last().boundingBox(), at = [next.x + next.width / 2, next.y + next.height / 2];
  const under = await v.page.evaluate(() => { window.pressed = []; document.addEventListener("click", (e) => window.pressed.push(e.target.className), true); return true; });
  for (let i = 0; i < 4; i++) { await tapAt(v, at); await v.page.waitForTimeout(60); }
  v.check(under && (await v.step()) === 8, `after tapping Next quickly it is step ${await v.step()}`);
  await stays("tapping Next quickly");
  await v.page.waitForTimeout(700);
  await tapAt(v, await beside(v));
  await v.gone();
  v.check((await v.page.evaluate(() => [location.hash, document.querySelectorAll("dialog[open], #bsheet, #dmenu").length].join())) === "#home,0", "the tap pressed something on the page behind");
  await v.end();
}

/* ---- Light, dark and automatic: each step is as its page is ---- */
async function looks(size, iphone, theme, still) {
  const name = `${kindOf(size, iphone)}, ${theme}${still ? ", Reduce Motion" : ""}`,
    v = await visitor(name, { size, iphone, still, once: true, map: "fast" });
  await v.open("#home", theme === "auto" ? {} : { theme });
  await v.start();
  await v.press("start");
  for (const n of ALL) {
    v.where = `${name}, step ${n}`;
    await v.page.waitForTimeout(40);
    await v.done();
    await good(v, n, n, 7);
    const want = theme !== "auto" ? theme : n === 5 || n === 6 ? "light" : "dark";
    const x = await v.page.evaluate(() => {
      const tour = document.querySelector("#tour"), paper = getComputedStyle(tour.querySelector(".t-card .t-bg")).backgroundColor, bright = paper.match(/[\d.]+/g).slice(0, 3).reduce((sum, c) => sum + +c, 0) > 380;
      return { mode: tour.stage.mode(), paper, card: bright ? "light" : "dark", rule: window.lookOf(`#${tour.stage.cs.page}`), less: tour.classList.contains("t-less") };
    });
    v.check(x.mode === want && x.rule === want, `the page is ${x.mode}, the rule says ${x.rule}`);
    v.check(x.card === want, `the text box isn't ${want}: ${x.paper}`);
    v.check(x.less === still, `it is the ${x.less ? "one for Reduce Motion" : "normal one"}`);
    if (n < 7) await v.press("next");
  }
  await v.end();
}

/* ---- The seasons: the map, the weather and the days are those of the season that runs, in light and dark ---- */
const seasonNow = (v) => v.page.evaluate(async () => {
  const { stage } = document.querySelector("#tour"), { seasonLook } = await import("./seasons.js"), { nowDate } = await import("./clock.js"), E = stage.ui.map3d?.();
  return { day: nowDate().toLocaleDateString("sv"), wears: E && JSON.stringify(E.season), look: JSON.stringify(seasonLook()), weather: document.querySelector("#wxbox")?.textContent.replace(/\s+/g, " "), hidden: document.querySelector("#wxbox")?.hidden };
});
async function seasons(size, iphone, theme) {
  const name = `${kindOf(size, iphone)}, seasons, ${theme}`, set = iphone && (await setOf()), list = allSeasons();
  const v = await visitor(name, { size, iphone, map: "fast", time: Date.parse(`${list[0].day}T12:00:00`) }), asked = [];
  v.page.on("request", (r) => asked.push(r.url().match(/img\/tour\/(\w+)\.webp/)?.[1]));
  // step 5, 6 and 7 in the season that the clock or the address says
  const go = async (season, { address = "", store = {}, scene = season.id, today = season.day } = {}) => {
    asked.length = 0;
    await v.open(`${address}#home`, { theme, ...store });
    await v.page.evaluate((ms) => window.setClock(ms), Date.parse(`${today}T15:30:00`));
    await v.start();
    await v.press("start");
    for (const n of [5, 6, 7]) {
      await v.page.waitForTimeout(30);
      await v.click(`#tour [data-a=go][data-n="${n}"]`);
      await v.page.waitForTimeout(40);
      await v.done();
      await good(v, n, n, 7);
      if (n === 5) await check(season, scene);
      if (n === 5) await v.shot(`${season.id}-${theme}`);
    }
    await v.press("skip");
    await v.gone();
  };
  const check = async (season, scene) => {
    if (iphone) {
      const own = set.scenes[scene]?.[theme] || [], wx = set.seasons[season.id][theme]["wx-map"] || set.img[theme]["wx-map"], all = Object.values(set.scenes).flatMap((x) => [...x.dark, ...x.light]);
      v.check(own.length > 1 && own.every((x) => asked.includes(x)) && asked.includes(wx), "it doesn't show the pictures of this season");
      v.check(asked.filter((x) => all.includes(x)).length === own.length, "it loads the map of other seasons, too");
      return;
    }
    await v.page.waitForSelector("#mv.ready", { state: "attached", timeout: 30000 });
    const x = await seasonNow(v);
    v.check(x.wears === (scene === "none" ? "{}" : x.look), `the map wears ${x.wears}, not ${x.look}`);
    v.check(x.day === season.day, `the day is ${x.day}, not ${season.day}`);
    v.check(!x.hidden && x.weather.includes(`${String(season.weather.temp).replace("-", "−")}`), `the weather is ${x.weather}`);
  };
  for (const season of list) {
    v.where = `${name}, ${season.id}`;
    await go(season);
  }
  if (theme === "light") {
    const [winter] = list, summer = list.find((s) => s.id === "summer");
    v.where = `${name}, ?season=summer in winter`;
    await go(summer, { address: "&season=summer", today: winter.day });
    v.where = `${name}, switched off`;
    await go(winter, { store: { seasons: false }, scene: "none" });
    v.where = `${name}, ?season=none`;
    await go(winter, { address: "&season=none", scene: "none" });
  }
  await v.end();
}

/* ---- Broken on purpose: it goes on, or doesn't start ---- */
// A mark that isn't on the page any more: the step is left out, in both tours, and test mode says so
async function missing(size, iphone, mark, step, isTest) {
  const name = `${kindOf(size, iphone)}, no data-tour="${mark}"${isTest ? ", test mode" : ""}`,
    v = await visitor(name, { size, iphone, map: false });
  if (iphone) await v.page.route(/img\/tour\/en\.json/, async (route) => { // as if the pictures were made without it
    const set = await setOf(), drop = (x) => { delete x.marks[mark]; for (const f of x.fixed || []) delete f.marks[mark]; };
    for (const x of [...Object.values(set.pages), ...Object.values(set.pops)]) drop(x);
    await route.fulfill({ json: set });
  });
  else for (const file of ["app.js", "index.html", ""]) await v.page.route(new RegExp(`:\\d+/${file ? file.replace(".", "\\.") : ""}(\\?|$)`), async (route) => {
    const body = await readFile(join(SITE, file || "index.html"), "utf8");
    await route.fulfill({ contentType: file === "app.js" ? "text/javascript" : "text/html", body: body.replaceAll(`data-tour="${mark}`, 'data-gone="') });
  });
  await v.open(isTest ? "&test=1#home" : "#home");
  await v.start();
  await v.press("start");
  const seen = [];
  for (let i = 0; i < 9; i++) {
    await v.page.waitForTimeout(80);
    await v.done();
    await v.page.waitForTimeout(80);
    await v.done();
    const n = await v.step();
    seen.push(n);
    if (n === 8) break;
    const s = await look(v), [, no, of] = s.text.match(/step (\d+) of (\d+)$/);
    await good(v, n, +no, +of);
    if (isTest && n === step + 1) v.check((await v.page.textContent("#tour .toast").catch(() => "")).includes(`data-tour="${mark}"`), "test mode doesn't say so");
    await v.press("next");
  }
  v.check(seen.join() === [...ALL.filter((n) => n !== step), 8].join(), `the steps were ${seen}`);
  const out = await v.page.evaluate(() => document.querySelector("#tour").stage.app.leftOut.map((x) => [x.step, x.mark]).join());
  v.check(out === `${step},${mark}`, `left out: ${out}`);
  await v.press("finish");
  await v.gone();
  await v.end();
}
// Pictures that don't belong to this version of the site, or to this season, or that aren't there: the live tour, from the first step on
async function oldPictures() {
  const name = "iphone, old pictures", v = await visitor(name, { iphone: true, map: false }), set = await setOf();
  const BROKEN = {
    "none at all": (route) => route.fulfill({ status: 404 }),
    "no answer": (route) => route.abort(),
    "nonsense": (route) => route.fulfill({ contentType: "application/json", body: "<html>" }),
    "of other steps": (route) => route.fulfill({ json: { ...set, fit: "old" } }),
    "without this season": (route) => route.fulfill({ json: { ...set, scenes: { none: set.scenes.none } } }),
    "of a season that has changed": (route) => route.fulfill({ json: { ...set, scenes: Object.fromEntries(Object.entries(set.scenes).map(([id, x]) => [id, { ...x, look: '{"tree":"red"}' }])) } }),
  };
  for (const [what, answer] of Object.entries(BROKEN)) {
    v.where = `${name}, ${what}`;
    v.iphone = true;
    await v.page.unroute(/img\/tour\/en\.json/);
    await v.page.route(/img\/tour\/en\.json/, answer);
    await v.open("#home");
    await v.start();
    await v.press("start");
    await v.page.waitForFunction(() => document.querySelector("#tour")?.dataset.step === "1", null, { timeout: 8000 });
    await v.done();
    v.iphone = false; // the live one
    await good(v, 1, 1, 7);
    await v.press("next");
    await v.page.waitForTimeout(40);
    await v.done();
    await good(v, 2, 2, 7);
    await v.press("skip");
    await v.gone();
  }
  await v.end();
}
// Without a connection: before the tour it doesn't start and says so, in the middle of it it goes on
async function offline(size, iphone) {
  const name = `${kindOf(size, iphone)}, no connection`, v = await visitor(name, { size, iphone, map: false });
  const cut = (is) => v.page.context().setOffline(is);
  await v.open("#home");
  await cut(true);
  await v.click("#menuBtn");
  await v.click('#dmenu [data-act="tour"]');
  await v.page.waitForSelector("#toast.on, .toast.on", { timeout: 5000 });
  v.check(!(await isOpen(v)), "it starts without its files");
  v.check((await v.page.evaluate(() => document.documentElement.classList.contains("tour-on"))) === false, "the page stays as in the tour");
  await cut(false);
  await v.open("#home");
  await v.start();
  await v.press("start");
  await v.page.waitForTimeout(40);
  await v.done();
  await cut(true);
  for (const n of ALL) {
    v.where = `${name}, step ${n}`;
    await v.page.waitForTimeout(40);
    await v.done();
    await good(v, n, n, 7);
    await v.press("next");
  }
  await v.page.waitForTimeout(40);
  await v.done();
  await v.press("finish");
  await v.gone();
  v.check((await v.page.evaluate(() => location.hash)) === "#home", "Done doesn't lead to the start page");
  await v.end();
}
// The last card in each language
async function lastCards() {
  const v = await visitor("last card", { map: false });
  for (const lang of Object.keys(WORDS)) {
    v.where = `last card, ${lang}`;
    await v.open("#mensa", { lang });
    await v.start();
    await toEnd(v);
    const x = await v.page.evaluate(() => ({ button: document.querySelector("#tour .t-modal .t-go").textContent, title: document.querySelector("#tour-h").textContent }));
    v.check(x.button === WORDS[lang].done && x.title === WORDS[lang].ready, `it says ${JSON.stringify(x)}`);
    await v.press("finish");
    await v.gone();
  }
  await v.end();
}

const KINDS = [["phone", PHONE, false], ["iphone", PHONE, true], ["desktop", DESKTOP, false]];
const PARTS = [
  ["desktop motion", () => motion(DESKTOP)],
  ["phone motion", () => motion(PHONE)],
  ["desktop keyboard", () => keyboard(DESKTOP)],
  ["phone keyboard", () => keyboard(PHONE)],
  ["iphone motion", () => motion(PHONE, true)],
  ["iphone keyboard", () => keyboard(PHONE, true)],
  ["iphone escape", () => leaving(PHONE, true)],
  ["iphone own settings", () => untouched(PHONE, true)],
  ["iphone pictures", pictures],
  [
    "iphone sizes",
    () =>
      sizes(
        "iphone, sizes",
        [
          { width: 375, height: 553 }, // an iPhone SE with the bars of Safari
          { width: 320, height: 568 },
          { width: 375, height: 667 },
          { width: 390, height: 664 },
          { width: 393, height: 852 },
          { width: 430, height: 932 },
        ].reverse(),
        true,
      ),
  ],
  ["iphone less", () => less(PHONE, true)],
  ["phone less", () => less(PHONE)],
  ["desktop less", () => less(DESKTOP)],
  ["iphone fills", () => fills(PHONE, true)],
  ["phone fills", () => fills(PHONE)],
  ["desktop fills", () => fills(DESKTOP)],
  ["iphone which", () => which(PHONE, true)],
  ["desktop which", () => which(DESKTOP)],
  ["iphone hasty", () => hasty(PHONE, true, true)],
  ["phone hasty", () => hasty(PHONE, false, true)],
  ["desktop hasty", () => hasty(DESKTOP, false, true)],
  ["iphone hurry", () => hasty(PHONE, true, false)],
  ["desktop hurry", () => hasty(DESKTOP, false, false)],
  ["desktop walking, start", () => speed(DESKTOP, false, "start")],
  ["desktop walking, quick", () => speed(DESKTOP, false, "quick")],
  ["phone walking", () => speed(PHONE, false, "quick")],
  ["iphone walking", () => speed(PHONE, true, "quick")],
  ["iphone language", () => language(true)],
  ["desktop language", () => language(false)],
  ["desktop card keys", cardKeys],
  ["iphone card finger", cardFinger],
  ...["de", "fr", "it", "zh"].map((lang) => [`words ${lang}`, () => inLanguage(lang)]),
  ["phone fixed", () => fixed(PHONE)],
  ["desktop fixed", () => fixed(DESKTOP)],
  ["phone new", () => byItself(PHONE)],
  ["desktop new", () => byItself(DESKTOP)],
  [
    "sizes small",
    () =>
      sizes("small", [
        { width: 320, height: 568 },
        { width: 360, height: 640 },
        { width: 390, height: 664 },
      ]),
  ],
  [
    "sizes big",
    () =>
      sizes("big", [
        { width: 1024, height: 768 },
        { width: 768, height: 1024 },
        { width: 1920, height: 1080 },
      ]),
  ],
  ["desktop from map", fromMap],
  ["phone late", () => late(false)],
  ["iphone late", () => late(true)],
  ["iphone turned early", turnedEarly],
  ["phone bars", () => bars(false)],
  ["iphone bars", () => bars(true)],
  ["phone escape", () => leaving(PHONE)],
  ["desktop escape", () => leaving(DESKTOP)],
  ["phone own settings", () => untouched(PHONE)],
  ["desktop own settings", () => untouched(DESKTOP)],
  ["phone last card", lastCards],
  ["iphone old pictures", oldPictures],
  ...KINDS.flatMap(([kind, size, iphone]) => [
    [`${kind} closing`, () => closing(size, iphone)],
    [`${kind} not closing`, () => notClosing(size, iphone)],
    [`${kind} no connection`, () => offline(size, iphone)],
    [`${kind} missing, page`, () => missing(size, iphone, "filters", 4)],
    [`${kind} missing, popup`, () => missing(size, iphone, "beef", 4)],
    ...["light", "dark"].map((theme) => [`map ${kind} seasons ${theme}`, () => seasons(size, iphone, theme)]),
    ...["light", "dark", "auto"].flatMap((theme) => [true, false].map((still) => [`map ${kind} looks ${theme} ${still}`, () => looks(size, iphone, theme, still)])),
  ]),
  ["phone missing, test mode", () => missing(PHONE, false, "menu-button", 6, true)],
];
// What a pull request runs in one job. Only by hand: each language through the whole tour, on phones that needs all the pictures
const GROUPS = { phone: /^(phone|sizes small)/, iphone: /^iphone(?! language)/, desktop: /^(desktop|sizes big)/, map: /^map/ };
const isWanted = ([name]) => (process.env.GROUP ? GROUPS[process.env.GROUP].test(name) : !process.env.ONLY || process.env.ONLY.split(",").some((part) => name.includes(part)));
const RUN = PARTS.filter(isWanted);
if (RUN.some(([name]) => /iphone/.test(name)) && !existsSync(join(PICTURES, "en.json"))) {
  console.log("There are no pictures for the iPhone in site/img/tour. Make them first: node scripts/render_tour.mjs en");
  process.exit(1);
}
const t0 = Date.now();
await Promise.all(
  [0, 1, 2, 3].map(async () => {
    for (let p; (p = RUN.shift());) {
      const t = Date.now();
      await p[1]().catch((e) => problems.push(`${p[0]}: ${e.message.split("\n")[0]} ${e.stack.match(/test_tour\.mjs:\d+/)?.[0] || ""}`));
      if (process.env.VERBOSE) console.log(`${p[0]}: ${Math.round((Date.now() - t) / 1000)} s`);
    }
  }),
);
site.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : `tour ok: ${count} checks in ${Math.round((Date.now() - t0) / 1000)} s, no errors`);
process.exit(problems.length ? 1 : 0);
