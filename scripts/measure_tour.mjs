// How smoothly the guided tour runs: plays the full tour once in Chromium and says for each step how long the frames took.
//   node scripts/measure_tour.mjs [--site=folder] [--as=phone,desktop,iphone] [--cpu=4] [--draw] [--json=file] [--out=folder]
// --site: another copy of site/, to compare with (git worktree add ../old origin/main, then --site=../old/site)
// --as:   phone (Android, 390 x 844), desktop (1440 x 900), iphone (the tour made of pictures)
// --cpu:  how many times slower the processor is made (phone and iphone: 4, desktop: 2)
// --read: seconds until "Full tour" is pressed (5): in that time the tour loads what it needs
// --draw: really draw the 3D map. There is mostly no graphics card where this runs: then the processor draws it, and the times say
//         nothing about a real device. So without --draw the map's drawing commands are counted, but not carried out
// Needs Playwright and data in site/data. What it can't say: how long a real graphics card takes, and anything about Safari.
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { extname, join, resolve } from "node:path";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"))); }

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v = true] = a.replace(/^--/, "").split("="); return [k, v]; }));
const SITE = resolve(args.site || new URL("../site/", import.meta.url).pathname);
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const PIXEL = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DEVICES = {
  phone: { cpu: 4, ctx: { ...phone, deviceScaleFactor: 2.6, userAgent: PIXEL } },
  iphone: { cpu: 4, ctx: { ...phone, deviceScaleFactor: 3, userAgent: IPHONE } },
  desktop: { cpu: 2, ctx: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
};

/* ---- The site, on a port of its own ---- */
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try {
    const body = await readFile(join(SITE, path.endsWith("/") ? `${path}index.html` : path));
    res.writeHead(200, { "Content-Type": TYPE[extname(path)] || (path.endsWith("/") ? "text/html" : "text/plain") }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
await new Promise((ok) => server.once("listening", ok));

/* ---- Runs in the page ---- */
// Every frame with its step, whether something moves, and what the map drew in it
function record({ draw }) {
  const log = (window.tourLog = { frames: [], tris: 0, calls: 0, shadow: 0, pixels: 0 });
  let last = 0, screen = 0;
  const step = () => { const t = document.querySelector("#tour"); return t ? [+(t.dataset.step ?? -1), t.classList.contains("busy")] : [-1, false]; };
  const frame = (now) => {
    const [n, busy] = step();
    if (last) log.frames.push({ ms: now - last, n, busy, calls: log.calls, tris: log.tris, map: screen });
    log.calls = log.tris = screen = 0; last = now; requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const gl = WebGL2RenderingContext.prototype;
  let target = null;
  const wrap = (name, count) => { const real = gl[name]; gl[name] = function (...a) {
    log.calls++; log.tris += count(a) / 3;
    if (!target) { screen = 1; log.pixels = this.drawingBufferWidth * this.drawingBufferHeight; }
    if (draw) real.apply(this, a);
  }; };
  wrap("drawElements", (a) => a[1]); wrap("drawArrays", (a) => a[2]);
  wrap("drawElementsInstanced", (a) => a[1] * a[4]); wrap("drawArraysInstanced", (a) => a[2] * a[3]);
  const bind = gl.bindFramebuffer; gl.bindFramebuffer = function (kind, to) { target = to; bind.call(this, kind, to); };
  const store = gl.texStorage2D; gl.texStorage2D = function (kind, levels, format, w, h) { if (format >= 0x81a5 && format <= 0x81a7 || format === 0x8cac) log.shadow = Math.max(log.shadow, w); return store.call(this, kind, levels, format, w, h); };
  const image = gl.texImage2D; gl.texImage2D = function (...a) { if (a.length === 9 && a[6] === this.DEPTH_COMPONENT) log.shadow = Math.max(log.shadow, a[3]); return image.apply(this, a); };
  const buffer = gl.renderbufferStorage; gl.renderbufferStorage = function (kind, format, w, h) { if (w === h) log.shadow = Math.max(log.shadow, w); return buffer.call(this, kind, format, w, h); };
}
// A weekday at noon, so that an old copy of the site has something to show, too
const noon = (() => { const d = new Date(); d.setHours(12, 0, 0, 0); while (d.getDay() % 6 === 0) d.setDate(d.getDate() + 1); return +d; })();
const clock = `{ const Real = Date, ahead = ${noon} - Real.now(); globalThis.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + ahead); } static now() { return Real.now() + ahead; } }; }`;

/* ---- One tour from the welcome card to the end ---- */
const WORK = ["ScriptDuration", "RecalcStyleDuration", "LayoutDuration", "TaskDuration", "LayoutCount", "RecalcStyleCount"];
async function play(name) {
  const { cpu, ctx } = DEVICES[name], browser = await chromium.launch({ proxy: { server: "http://127.0.0.1:9", bypass: "localhost" } });
  const context = await browser.newContext({ ...ctx, reducedMotion: "no-preference", serviceWorkers: "block" });
  await context.addInitScript(clock); await context.addInitScript(record, { draw: !!args.draw });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  await page.goto(`http://localhost:${server.address().port}/robots.txt`);
  await page.evaluate(() => localStorage.setItem("at", '"HG"')); // somebody who knows the app: the tour doesn't come by itself
  await page.goto(`http://localhost:${server.address().port}/#home`);
  await page.waitForFunction(() => document.querySelector("#main")?.firstChild); await page.waitForTimeout(1500);
  await cdp.send("Performance.enable"); await cdp.send("Emulation.setCPUThrottlingRate", { rate: +(args.cpu || cpu) });
  const work = async () => { const { metrics } = await cdp.send("Performance.getMetrics"); return Object.fromEntries(metrics.filter((m) => WORK.includes(m.name)).map((m) => [m.name, m.value])); };
  const click = (q) => page.evaluate((x) => document.querySelector(x).click(), q);
  const rest = () => page.waitForFunction(() => { const t = document.querySelector("#tour"); return t?.dataset.step && !t.classList.contains("busy") && !t.classList.contains("t-loads"); }, null, { polling: 50, timeout: 180000 });
  await click("#menuBtn"); await click('#dmenu [data-act="tour"]'); await rest();
  await page.waitForTimeout(+(args.read || 5) * 1000); // somebody reads the welcome card: time to load things ahead
  const used = [];
  for (let n = 1, was = await work(); n <= 7; n++) {
    await click(n === 1 ? '#tour [data-a="start"]' : '#tour [data-a="next"]'); await page.waitForTimeout(150); await rest();
    if (args.out) await page.screenshot({ path: join(resolve(args.out), `${name}-${n}.png`) });
    const now = await work(); used[n] = Object.fromEntries(WORK.map((k) => [k, now[k] - was[k]]));
    await page.waitForTimeout(1500); was = await work(); // he stands still: does the map?
  }
  const log = await page.evaluate(() => window.tourLog); await browser.close();
  return { name, cpu: +(args.cpu || cpu), used, ...log };
}

/* ---- The table ---- */
const at = (L, p) => L.length ? L[Math.min(L.length - 1, Math.floor(L.length * p))] : 0, ms = (x) => Math.round(x * 10) / 10;
function table({ name, cpu, frames, used, shadow, pixels }) {
  const rows = [];
  for (let n = 1; n <= 7; n++) {
    const F = frames.filter((f) => f.n === n), moving = F.filter((f) => f.busy), T = moving.map((f) => f.ms).sort((a, b) => a - b), u = used[n];
    rows.push({ step: n, median: ms(at(T, .5)), p95: ms(at(T, .95)), worst: ms(T.at(-1) || 0), "over 50": T.filter((x) => x > 50).length, "of frames": T.length,
      "script s": ms(u.ScriptDuration), "style+layout s": ms(u.RecalcStyleDuration + u.LayoutDuration), layouts: u.LayoutCount,
      "map draws": moving.filter((f) => f.map).length, "draws at rest": F.filter((f) => !f.busy && f.map).length, triangles: Math.round(Math.max(0, ...F.map((f) => f.map ? f.tris : 0)) / 1000) + "k" });
  }
  const all = frames.filter((f) => f.n >= 1 && f.n <= 7 && f.busy).map((f) => f.ms).sort((a, b) => a - b), sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  rows.push({ step: "all", median: ms(at(all, .5)), p95: ms(at(all, .95)), worst: ms(all.at(-1) || 0), "over 50": sum("over 50"), "of frames": all.length, "script s": ms(sum("script s")), "style+layout s": ms(sum("style+layout s")),
    layouts: sum("layouts"), "map draws": sum("map draws"), "draws at rest": sum("draws at rest"), triangles: "" });
  console.log(`\n${name}, processor ${cpu} times slower${args.draw ? ", the map really drawn (in software)" : ", the map's drawing left out"}. Shadow map ${shadow}, map ${(pixels / 1e6).toFixed(2)} million pixels. Times in ms`);
  console.table(rows);
  return { name, cpu, shadow, pixels, rows };
}
const all = [];
for (const name of String(args.as || "phone,desktop").split(",")) all.push(table(await play(name)));
if (args.json) await writeFile(resolve(args.json), JSON.stringify(all, null, 1));
server.close(); process.exit(0);
