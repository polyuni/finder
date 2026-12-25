// The green frame and the green man of the guided tour (site/tour.js) never jump: in a real browser this records where both are in every
// drawn frame, while popups open and close, when their size changes on the way or afterwards, and when Next and Back are pressed quickly.
//   node scripts/test_tour_motion_browser.mjs [desktop small phone iphone less lessphone] [--site=folder]   (one or two minutes for each)
// Needs Playwright, and for the iPhone the pictures: node scripts/render_tour.mjs en. The data is the tour's own (tour_data.mjs).
// ONLY=late runs the parts with that in their name, VERBOSE=1 says how long each took, DEBUG=1 shows the frames around a jump.
// --site: another copy of site/, to compare with
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { IPHONE, NODRAW, SITE, chromium, clockAt, serveSite } from "./tour_site.mjs";

const args = process.argv.slice(2), folder = resolve(args.find((a) => a.startsWith("--site="))?.slice(7) || SITE), asked = args.filter((a) => !a.startsWith("--"));
const noon = new Date(); noon.setHours(12, 0, 0, 0); while (noon.getDay() % 6 === 0) noon.setDate(noon.getDate() + 1);
const site = await serveSite({ folder, day: noon.toLocaleDateString("sv") });
const problems = []; let count = 0;

/* ---- Runs in the page ---- */
// Each frame takes 1/60 s for the tour, also when this computer is slower: so what is measured doesn't depend on it
function evenClock() {
  let now = performance.now(), seen = 0;
  const real = window.requestAnimationFrame.bind(window);
  performance.now = () => now;
  window.requestAnimationFrame = (fn) => real((at) => { if (at !== seen) { seen = at; now += 1000 / 60; } fn(now); });
}
// change: what happens to a popup right after it opened (the tour has measured it by then): { menu, card } → [px higher, px wider], or more rows
function changes(change) {
  const more = (e, px) => { const x = document.createElement("div"); x.className = "test-more"; x.style.cssText = `height:${px}px;flex:none`; e.append(x); };
  window.higher = (e, px) => (e.classList.contains("t-pop") ? (e.style.height = `${e.offsetHeight + px}px`) : more(e.querySelector(".bd") || e, px));
  addEventListener("DOMContentLoaded", () => new MutationObserver((list) => {
    for (const { addedNodes, target } of list) for (const e of addedNodes) {
      if (e.id === "dmenu" && change.rows) for (let i = 0; i < change.rows; i++) e.append(e.querySelector("button").cloneNode(true));
      if (e.id === "dmenu" && change.wide) e.style.width = `${change.wide}px`;
      if (change.card && e.classList?.contains("bd") && target.closest("#mlist .li")) more(e, change.card);
    }
  }).observe(document.body, { childList: true, subtree: true }));
}
// Every drawn frame, after the tour has moved everything in it
function record() {
  window.log = [];
  let last = 0;
  const numbers = (text) => (text.match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number);
  const frame = (now) => {
    requestAnimationFrame(frame);
    const s = document.querySelector("#tour")?.stage; if (!s) return;
    const [x, y, size] = numbers(s.w.e.style.transform), [hop, sway] = numbers(s.w.bd.style.transform), [mx, my] = numbers(s.m.e.style.transform);
    const mate = getComputedStyle(s.mate).visibility === "visible";
    window.log.push({
      ms: Math.min(50, now - last), at: now, n: s.n, y: s.top(), F: s.F.slice(0, 4), seeF: s.see * s.ring1 * (s.draw > .02), G: s.G?.slice(0, 4), seeG: s.seeG,
      man: [x, y + hop / 2 * size], feet: [x, y], sway, hop: -hop / 2, seen: s.X ? +s.w.e.style.opacity : 0, mate: mate ? [mx, my] : null, rests: !!s.fs, way: s.way.filter((d) => d[2] > .1).map((d) => d.slice(0, 2)),
    });
    last = now;
  };
  requestAnimationFrame(frame);
}

/* ---- What a jump is: a frame in which something moves much further than in the ones before and after ---- */
const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const edges = ([x, y, w, h]) => [x, y, x + w, y + h];
function jumps(L, get, seen) {
  const way = L.map((f, i) => (i && get(f) && get(L[i - 1]) && seen(f) && seen(L[i - 1]) ? far(get(f), get(L[i - 1])) : 0)), speed = way.map((d, i) => d / Math.max(8, L[i].ms));
  return L.flatMap((f, i) => {
    const near = Math.max(speed[i - 1] || 0, speed[i - 2] || 0, speed[i + 1] || 0, speed[i + 2] || 0), most = 7 + near * 1.8 * Math.max(8, f.ms);
    if (i > 2 && i < L.length - 2 && way[i] > most && process.env.DEBUG) console.log(L.slice(Math.max(0, i - 4), i + 5).map((x, j) => `${j === Math.min(i, 4) ? ">" : " "} step ${x.n} ${Math.round(x.ms)} ms ${get(x)?.map(Math.round)} seen ${Number(seen(x)).toFixed(2)} rests ${x.rests}`).join("\n"));
    return i > 2 && i < L.length - 2 && way[i] > most ? [`${Math.round(way[i])} px in ${Math.round(f.ms)} ms`] : [];
  });
}

/* ---- A visitor in the tour ---- */
const KINDS = { desktop: { width: 1440, height: 900 }, small: { width: 1280, height: 720 }, phone: { width: 390, height: 844 }, iphone: { width: 390, height: 844 }, less: { width: 1440, height: 900 }, lessphone: { width: 390, height: 844 } };
async function visitor(kind, change = {}) {
  const viewport = KINDS[kind], phone = viewport.width <= 760, browser = await chromium.launch({ proxy: { server: "http://127.0.0.1:9", bypass: "localhost" } });
  const context = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, serviceWorkers: "block", deviceScaleFactor: .5, reducedMotion: kind.startsWith("less") ? "reduce" : "no-preference", ...(kind === "iphone" && { userAgent: IPHONE }) });
  await context.addInitScript(NODRAW); await context.addInitScript(clockAt(+noon)); await context.addInitScript(evenClock); await context.addInitScript(changes, change);
  const page = await context.newPage(), v = { page, kind, where: kind };
  page.on("pageerror", (e) => problems.push(`${v.where}: ${e.message}`));
  const check = (ok, what) => { count++; if (!ok) problems.push(`${v.where}: ${what}`); };
  await page.goto(`${site.root}robots.txt`); await page.evaluate(() => { localStorage.setItem("at", '"HG"'); localStorage.setItem("lang", '"en"'); });
  await page.goto(`${site.root}#home`); await page.waitForFunction(() => document.querySelector("#main")?.firstChild);
  const click = (q) => page.evaluate((x) => document.querySelector(x).click(), q);
  v.done = async () => { await page.waitForTimeout(60); await page.waitForFunction(() => { const t = document.querySelector("#tour"); return t?.dataset.step && !t.matches(".busy, .t-loads"); }, null, { polling: 30, timeout: 40000 }); };
  await click("#menuBtn"); await click('#dmenu [data-act="tour"]'); await v.done(); await click('#tour [data-a="start"]');
  await page.waitForFunction(() => document.querySelector("#tour").dataset.step === "1", null, { timeout: 20000 });
  await page.evaluate(record);
  v.jump = async (n) => { await page.evaluate(async (x) => { const { stage } = document.querySelector("#tour"); stage.app.n = x; await stage.jump(x); }, n); await page.waitForTimeout(150); };
  v.go = (n) => page.evaluate((x) => { document.querySelector("#tour").stage.app.go(x); }, n);
  v.toggle = async () => { await page.evaluate(() => { const { stage } = document.querySelector("#tour"); window.toggled = false; stage.toggle().then(() => { window.toggled = true; }); }); };
  v.toggled = () => page.waitForFunction(() => window.toggled, null, { polling: 30, timeout: 20000 });
  v.begin = (name) => { v.where = `${kind}, ${name}`; return page.evaluate(() => { window.log.length = 0; }); };
  // The popup is open and he has landed, or closed again: what was recorded has no jump, and the last frame fits
  v.good = async ({ of = "s", rest = 420 } = {}) => {
    await page.waitForTimeout(rest);
    const { L, want, own } = await page.evaluate((part) => {
      const { stage } = document.querySelector("#tour"), s = stage.cs, spot = part === "s" ? s.s : s.b, boxes = spot.q.map((q) => stage.find(q)?.getBoundingClientRect()).filter(Boolean), [l, t, r, b] = spot.pad;
      const own = [Math.min(...boxes.map((x) => x.left)) - l, Math.min(...boxes.map((x) => x.top)) - t, Math.max(...boxes.map((x) => x.right)) + r, Math.max(...boxes.map((x) => x.bottom)) + b];
      const cut = (x, size) => Math.min(Math.max(x, 4), size - 4), c = stage.cb, free = own.map((x, i) => cut(x, i % 2 ? innerHeight : innerWidth));
      const covered = c && c[0] < free[2] && c[0] + c[2] > free[0] && c[1] < free[3] && c[1] + c[3] > free[1];
      return { L: window.log.slice(), want: stage.box(spot).slice(0, 4), own: covered ? null : free };
    }, of);
    const end = L.at(-1);
    v.smooth(L);
    check(far(edges(end.F), own || edges(want)) < .6, `the frame ends at ${edges(end.F).map(Math.round)}, the popup is ${(own || edges(want)).map(Math.round)}`);
    const [l, t, r, b] = edges(end.F), [x, y] = end.feet, gap = Math.min(Math.abs(x - l), Math.abs(x - r), Math.abs(y - t), Math.abs(y - b));
    check(end.seen === 1 && gap <= 38 && end.hop < .5, `he stands at ${end.feet.map(Math.round)}, the frame is ${edges(end.F).map(Math.round)}`);
    check(x > 0 && x < viewport.width && y > 30 && y <= viewport.height, `he is outside the window: ${end.feet}`);
    return L;
  };
  v.smooth = (L) => {
    for (const [what, get, seen] of [["the frame", (f) => edges(f.F), (f) => f.seeF > .05], ["he", (f) => f.man, (f) => f.seen > .05], ["the second frame", (f) => f.G && edges(f.G), (f) => f.G && f.seeG > .05], ["the other one", (f) => f.mate, (f) => f.mate]]) {
      const J = jumps(L, get, seen); check(!J.length, `${what} jumps: ${J.slice(0, 3).join(", ")}`);
    }
    // the dots of one way: none is suddenly elsewhere
    const D = L.map((f, i) => (i && f.way.length && f.way.length === L[i - 1].way.length ? Math.max(...f.way.map((d, j) => far(d, L[i - 1].way[j]))) : 0)); check(Math.max(...D) < 40, `a dot of his way jumps ${Math.round(Math.max(...D))} px`);
  };
  v.frames = () => page.evaluate(() => window.log.slice());
  v.higher = (px) => page.evaluate((x) => { const { stage } = document.querySelector("#tour"); window.higher(stage.pop?.e || stage.pe, x); }, px);
  v.opened = () => page.waitForFunction(() => { const { stage: s } = document.querySelector("#tour"); return s.isOpen && s.pe && s.ps === s.cs; }, null, { polling: "raf", timeout: 20000 });
  v.wait = (ms) => page.waitForTimeout(ms); v.check = check; v.end = () => browser.close();
  return v;
}

/* ---- The parts ---- */
// Every step with a popup: from the one before, then it closes and opens again
async function steps(kind, list, change, name = "") {
  const v = await visitor(kind, change);
  for (const n of list) {
    await v.jump(n - 1); await v.begin(`${name}step ${n}`); await v.go(n); await v.done();
    const L = await v.good(), arrived = L.findIndex((f, i) => i > 5 && f.rests && L.slice(i).every((x) => x.rests)); // since then nothing moves
    if (!name && arrived > 0 && ![4].includes(n)) v.check(far(edges(L[arrived].F), edges(L.at(-1).F)) < 1.5, `the frame moves on for ${Math.round(far(edges(L[arrived].F), edges(L.at(-1).F)))} px after it has arrived`);
    await v.begin(`${name}step ${n} closes`); await v.toggle(); await v.toggled(); await v.good({ of: "b" });
    if (n === 4) continue; // its taps again: that is the same as before
    await v.begin(`${name}step ${n} opens again`); await v.toggle(); await v.toggled(); await v.good();
  }
  await v.end();
}
// The size changes while the frame grows, and once more after it has arrived: a bit, then a lot
async function late(kind, list) {
  const v = await visitor(kind);
  for (const n of list) {
    await v.jump(n - 1); await v.begin(`step ${n}, higher halfway`); await v.go(n); await v.opened(); await v.wait(200); await v.higher(kind === "iphone" ? -90 : 120); await v.done(); await v.good();
    await v.begin(`step ${n}, a bit higher at rest`); await v.higher(9); await v.wait(300); const few = await v.good({ rest: 300 });
    v.check(few.every((f) => f.hop < 1), "he walks for a few px");
    await v.begin(`step ${n}, much higher at rest`); await v.higher(kind === "iphone" ? -120 : 90); await v.wait(500); const L = await v.good();
    if (!kind.startsWith("less")) for (const [i, f] of L.entries()) if (i > 2 && far(f.feet, L[i - 2].feet) > 25 && Math.max(...L.slice(Math.max(0, i - 6), i + 6).map((x) => Math.abs(x.sway))) < 1) { v.check(false, "he slides"); break; }
  }
  await v.end();
}
// Next and Back while everything moves
async function quick(kind) {
  const v = await visitor(kind);
  for (const [from, list, ms] of [[1, [2, 3, 4], 700], [1, [2, 3, 2], 1400], [4, [5, 6, 7], 900], [5, [6, 5, 6], 1700]]) {
    await v.jump(from); await v.begin(`from ${from} quickly to ${list}`);
    for (const n of list) { await v.go(n); await v.wait(ms); }
    v.smooth(await v.frames()); await v.done(); await v.good();
  }
  await v.end();
}
// Back while the frame grows, and closed while it grows
async function back(kind, n) {
  const v = await visitor(kind);
  for (const ms of [60, 230, 400]) {
    await v.jump(n - 1); await v.begin(`back from step ${n}, ${ms} ms after it opened`); await v.go(n); await v.opened(); await v.wait(ms); await v.go(n - 1); await v.wait(900); v.smooth(await v.frames());
    await v.jump(n - 1); await v.go(n); await v.opened(); await v.wait(ms); await v.begin(`step ${n} closed ${ms} ms after it opened`); await v.toggle(); await v.toggled(); await v.good({ of: "b" });
  }
  await v.end();
}
// The page scrolls while he stands: both stick to their place at once
async function scroll(kind) {
  const v = await visitor(kind); await v.jump(1); await v.page.waitForFunction(() => { const { stage: s } = document.querySelector("#tour"); return s.fs && !s.live.size && far(s.F, s.box(s.fs)) < .1; function far(a, b) { return Math.max(...a.map((x, i) => Math.abs(x - b[i]))); } }, null, { polling: 100 }); v.where = `${kind}, the page scrolls`;
  for (const by of [-30, 50]) {
    const off = await v.page.evaluate(async (px) => {
      const { stage } = document.querySelector("#tour"), frame = () => new Promise((ok) => { requestAnimationFrame(ok); }), was = [stage.F[1], stage.X[1]], y = stage.top();
      stage.scrollNow(y + px); if (stage.pages) stage.look = true; // a picture doesn't say that it scrolls
      await frame(); await frame(); await frame();
      return [stage.F[1] - was[0] + stage.top() - y, stage.X[1] - was[1] + stage.top() - y, stage.top() - y];
    }, by);
    v.check(Math.abs(off[2]) > 10 && Math.abs(off[0]) < 1 && Math.abs(off[1]) < 1, `by ${off[2]} px: the frame is ${off[0]} px off, he is ${off[1]}`);
  }
  await v.end();
}
// Next in the high five
async function meeting(kind) {
  const v = await visitor(kind);
  for (const ms of [600, 1500, 2300]) {
    await v.jump(4); await v.begin(`Next, ${ms} ms into the high five`); await v.go(5);
    await v.page.waitForFunction(() => document.querySelector("#tour").stage.aims.M, null, { polling: "raf", timeout: 30000 }); await v.wait(ms); await v.go(6); await v.wait(1200); v.smooth(await v.frames());
  }
  await v.end();
}
const PARTS = Object.fromEntries(Object.keys(KINDS).map((kind) => {
  const all = [["steps 2 3 4", () => steps(kind, [2, 3, 4])], ["steps 5 6 7", () => steps(kind, [5, 6, 7])], ["late", () => late(kind, [5, 6])], ["scroll", () => scroll(kind)], ["quick", () => quick(kind)], ...[2, 3, 6].map((n) => [`back from ${n}`, () => back(kind, n)]), ["meeting", () => meeting(kind)]];
  if (kind !== "iphone") all.push(["three rows", () => steps(kind, [6], { rows: 3 }, "three more rows, ")], ["wide", () => steps(kind, [6], { wide: 380 }, "a wide menu, ")]);
  if (kind === "desktop" || kind === "small" || kind === "less") all.push(["long card", () => steps(kind, [5], { card: 220 }, "a long card, ")]);
  return [kind, all];
}));
const kinds = asked.length ? asked : Object.keys(KINDS).filter((k) => k !== "iphone" || existsSync(join(folder, "img/tour/en.json")));
if (!asked.length && !kinds.includes("iphone")) console.log("Without the iPhone: there are no pictures (node scripts/render_tour.mjs en)");
const RUN = kinds.flatMap((kind) => PARTS[kind].map(([name, run]) => [`${kind} ${name}`, run])).filter(([name]) => !process.env.ONLY || process.env.ONLY.split(",").some((x) => name.includes(x)));
const t0 = Date.now();
await Promise.all([0, 1, 2].map(async () => {
  for (let part; (part = RUN.shift());) { const t = Date.now(); await part[1]().catch((e) => problems.push(`${part[0]}: ${e.message.split("\n")[0]} ${e.stack.match(/motion_browser\.mjs:\d+/)?.[0]}`)); if (process.env.VERBOSE) console.log(`${part[0]}: ${Math.round((Date.now() - t) / 1000)} s`); }
}));
site.close();
console.log(problems.length ? [...new Set(problems)].join("\n") : `motion ok: ${count} checks in ${Math.round((Date.now() - t0) / 1000)} s, neither of them jumps`);
process.exit(problems.length ? 1 : 0);
