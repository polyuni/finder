// The guided tour (site/tour.js) in a real browser: every step on phones, tablets and desktops, by mouse, by keyboard and with
// reduced motion, that it leaves everything as it was, and when it comes by itself.
// Needs Playwright and data in site/data:  node scripts/test_tour.mjs [folder for screenshots]
// Its parts run at the same time, each in its own browser. ONLY=phone runs the parts with that in their name.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { execSync } from "node:child_process";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright")));
}
const SITE = new URL("../site/", import.meta.url).pathname,
  SHOTS = process.argv[2];
const TYPE = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try {
    const body = await readFile(join(SITE, path.endsWith("/") ? `${path}index.html` : path));
    res.writeHead(200, { "Content-Type": TYPE[extname(path)] || (path.endsWith("/") ? "text/html" : "text/plain") });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0);
await new Promise((ok) => server.once("listening", ok));
const URL0 = `http://localhost:${server.address().port}/`;
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const PHONE = { width: 390, height: 844 },
  DESKTOP = { width: 1440, height: 900 };
const problems = [];
let count = 0;

// Another time for the page: its clock goes on from there
const clock = (t) =>
  `{ const Real = Date, ahead = ${t} - Real.now(); globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } }; }`;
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
async function visitor(name, { size = PHONE, still = true, once = still, map = true, time = noon, iphone = false } = {}) {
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
  if (once) await ctx.addInitScript("globalThis.tourAtOnce = true;");
  if (time) await ctx.addInitScript(clock(time));
  const page = await ctx.newPage(),
    v = { page, phone, iphone, where: name };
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
      { at: "HG", ...store },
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
// The next weekday at noon that is no holiday, so that there are counts and menus
const shut = [...(await readFile(join(SITE, "data/closures.txt"), "utf8").catch(() => "")).matchAll(/^(\S+)\s+(?:(\S+)\s+)?(?:ETH|ALL)\b/gm)].map(
  ([, a, b = a]) => [a, b],
);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const noon = (() => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  while (d.getDay() % 6 === 0 || shut.some(([a, b]) => a <= iso(d) && iso(d) <= b)) d.setDate(d.getDate() + 1);
  return +d;
})();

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
    [x, y, w, h] = s.f;
  v.check(s.text?.endsWith(`step ${no} of ${of}`), `the text box says "${s.text}"`);
  v.check(x >= 0 && y >= 0 && x + w <= s.W && y + h <= s.H, `the frame is outside the window: ${s.f}`);
  v.check(w > 40 && h > 40 && +s.ring === 1, `the frame is only ${Math.round(w)} x ${Math.round(h)}`);
  v.check(!s.over, `the text box covers the frame: ${s.f} and ${s.card}`);
  v.check(s.man[0] > 0 && s.man[0] < s.W && s.man[1] > 30 && s.man[1] <= s.H + 6, `he stands outside the window: ${s.man}`);
  v.check(s.dim > 0.5, "the page isn't dimmed");
  v.check(s.card[0] >= 0 && s.card[1] >= 0 && s.card[2] <= s.W && s.card[3] <= s.H, `the text box is outside the window: ${s.card}`);
  v.check(s.focus === "next", `the focus is on ${s.focus}`);
  if (n > 1) v.check(/^Close the /.test(s.hit), `the button in the frame says "${s.hit}"`);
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
    v.check(s.second[0] > 90 && s.second[1] > 70, `the frame around the dishes is only ${s.second}`);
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
  await v.page.route(/img\/tour\/.*webp/, async (r) => {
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
  // the last button leads to the study places, with the visitor's own filters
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
  await v.press("find");
  await v.gone();
  v.check(
    /^#study/.test(await v.page.evaluate(() => location.hash)) && /1/.test(await v.page.textContent(".fbtn3")),
    "the last button doesn't show the study places",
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
  v.check(asked.length > 25 && asked.every((u) => /\/en\/(dark\/|boxes\.json)/.test(u)), `for a dark page it asks for ${asked.filter((u) => !/dark/.test(u))}`);
  asked.length = 0;
  await v.open("#home");
  await v.start();
  await v.press("start");
  await v.done();
  v.check(asked.some((u) => /light\/map-1/.test(u)) && asked.some((u) => /dark\/study-1/.test(u)) && !asked.some((u) => /dark\/map|light\/study/.test(u)), `without a theme: ${asked}`);
  await v.page.keyboard.press("Escape");
  await v.gone();
  // Slow: the tour waits for them. Broken: the live one, from the card he is at
  v.where = `${name}, slow`;
  await v.page.route("**/study-2.webp*", async (route) => { await new Promise((ok) => setTimeout(ok, 1500)); await route.continue(); });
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
    await v.page.unroute("**/study-2.webp*");
    await v.page.route("**/study-2.webp*", handle);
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
  ["phone fixed", () => fixed(PHONE)],
  ["desktop fixed", () => fixed(DESKTOP)],
  ["phone new", () => byItself(PHONE)],
  ["desktop new", () => byItself(DESKTOP)],
  [
    "sizes small",
    () =>
      sizes("small", [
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
].filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY));
const t0 = Date.now();
await Promise.all(
  [0, 1, 2, 3].map(async () => {
    for (let p; (p = PARTS.shift());) {
      const t = Date.now();
      await p[1]().catch((e) => problems.push(`${p[0]}: ${e.message.split("\n")[0]} ${e.stack.match(/test_tour\.mjs:\d+/)?.[0] || ""}`));
      if (process.env.VERBOSE) console.log(`${p[0]}: ${Math.round((Date.now() - t) / 1000)} s`);
    }
  }),
);
server.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : `tour ok: ${count} checks in ${Math.round((Date.now() - t0) / 1000)} s, no errors`);
process.exit(problems.length ? 1 : 0);
