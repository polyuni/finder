// The tour from pictures (iPhone), what scripts/test_tour.mjs doesn't look at: that the published copy finds its files, that the
// pictures still look like the site (if not: node scripts/render_tour.mjs), that it needs no network once it has begun, that nothing of
// it stays in memory, and that every page is afterwards as it was.
// Needs Linux, Playwright, data in site/data and the pictures (node scripts/render_tour.mjs en):  node scripts/test_tour_pictures_browser.mjs [folder for screenshots]
import { createServer } from "node:http";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const require = createRequire(import.meta.url), SHOTS = process.argv[2];
let chromium;
try { ({ chromium } = require("playwright")); } catch { try { ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"))); } catch { /* said below */ } }
const ROOT = new URL("../", import.meta.url).pathname, BELOW = "/finder/"; // the address on GitHub Pages
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const lacks = [!chromium && "Playwright", !existsSync(join(ROOT, "site/data/spaces.json")) && "site/data", !existsSync(join(ROOT, "site/img/tour/en.json")) && "site/img/tour (node scripts/render_tour.mjs en)"].filter(Boolean);
if (lacks.length) { console.log(`tour pictures: skipped, missing: ${lacks.join(", ")}`); process.exit(0); }
const problems = []; let count = 0;
const check = (ok, what) => { count++; if (!ok) problems.push(what); };

/* ---- The published copy: the lines of update.yml that write ?v= behind the addresses ---- */
const published = mkdtempSync(join(tmpdir(), "tour-")), STAMP = "abc1234";
cpSync(join(ROOT, "site"), join(published, "_site"), { recursive: true });
const stamps = readFileSync(join(ROOT, ".github/workflows/update.yml"), "utf8").split("\n").map((line) => line.trim()).filter((line) => /^sed -i .*_site/.test(line));
writeFileSync(join(published, "stamp.sh"), [`v=${STAMP}`, ...stamps].join("\n"));
execSync("bash stamp.sh", { cwd: published });

const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const missing = [];
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname), file = path.startsWith(BELOW) ? path.slice(BELOW.length) : null;
  try {
    if (file === null) throw new Error("not below /finder/");
    const body = await readFile(join(published, "_site", !file || file.endsWith("/") ? `${file}index.html` : file));
    res.writeHead(200, { "Content-Type": TYPE[extname(file)] || (/(^|\/)$/.test(file) ? "text/html" : "text/plain") }).end(body);
  } catch { if (!/favicon/.test(path)) missing.push(path); res.writeHead(404).end(); }
}).listen(0);
await new Promise((ok) => { server.once("listening", ok); });
const URL0 = `http://localhost:${server.address().port}${BELOW}`;

/* ---- A visitor ---- */
const NOMAP = "HTMLCanvasElement.prototype.getContext = ((real) => function (kind, ...more) { return /webgl/.test(kind) ? null : real.call(this, kind, ...more); })(HTMLCanvasElement.prototype.getContext);";
const browser = await chromium.launch({ proxy: { server: "http://127.0.0.1:9", bypass: "localhost" } }); // a dead proxy: other sites stay out of it
async function visitor(pictures = true) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: "reduce", serviceWorkers: "block", ...(pictures && { userAgent: IPHONE }) });
  await context.addInitScript(NOMAP); await context.addInitScript("globalThis.tourAtOnce = true;"); /* each step is there at once */ await context.route("**/js/test/load.js*", (route) => route.abort()); // its line in the menu
  const page = await context.newPage(), asked = [], v = { page, context, asked };
  page.on("pageerror", (e) => problems.push(e.message)); page.on("request", (r) => asked.push(r.url()));
  v.open = async (hash, store = {}) => {
    await page.goto(`${URL0}robots.txt`); await page.evaluate((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, { at: "HG", ...store });
    await page.goto(`${URL0}?n=${count++}${hash}`); await page.waitForFunction(() => document.querySelector("#main")?.firstChild); await page.waitForTimeout(400);
  };
  v.click = (q) => page.evaluate((x) => document.querySelector(x).click(), q);
  v.done = () => page.waitForFunction(() => { const t = document.querySelector("#tour"); return t?.dataset.step && !t.matches(".busy, .t-loads"); }, null, { polling: 30, timeout: 45000 });
  v.start = async () => { await v.click("#menuBtn"); await v.click('#dmenu [data-act="tour"]'); await v.done(); await v.click("#tour [data-a=start]"); await page.waitForFunction(() => document.querySelector("#tour")?.dataset.step === "1", null, { timeout: 20000 }); await v.done(); };
  v.next = async () => { await v.click("#tour [data-a=next]"); await page.waitForTimeout(50); await v.done(); };
  v.skip = async () => { await v.click("#tour [data-a=skip]"); await page.waitForFunction(() => !document.querySelector("#tour"), null, { polling: 30, timeout: 8000 }); };
  return v;
}

/* ---- The parts ---- */
// Everything has its address below /finder/, with the ?v= of this publishing, and each picture is asked for once
async function addresses() {
  const v = await visitor(); await v.open("#home", { theme: "dark" }); await v.page.waitForTimeout(500);
  check(!v.asked.some((u) => /tour\.js|tour\/|tour\.css/.test(u)), `asked for before the tour: ${v.asked.filter((u) => /tour\.js|tour\/|tour\.css/.test(u))}`);
  v.asked.length = 0; missing.length = 0; await v.start();
  const own = v.asked.filter((u) => u.startsWith(URL0)), code = own.filter((u) => /\.(js|css|json)(\?|$)/.test(u)), pictures = own.filter((u) => /img\/tour\/.*webp/.test(u));
  for (const file of ["tour.js", "tour.css", "js/tour/pictures.js", "js/tour/steps.js", "js/tour/season.js"]) check(code.some((u) => u.endsWith(`/${file}?v=${STAMP}`)), `${file} isn't asked for with the new ?v=: ${code.filter((u) => u.includes(file))}`);
  // the list of the pictures is asked for anew each time, and they have the names of their content: so they need no ?v=
  check(code.some((u) => u.endsWith("/img/tour/en.json")), "the list of the pictures isn't asked for");
  check(pictures.length > 25 && pictures.every((u) => /\/img\/tour\/\w{12}\.webp$/.test(u)) && new Set(pictures).size === pictures.length, `the pictures: ${pictures.length}, ${pictures.find((u) => !/\/\w{12}\.webp$/.test(u)) || "some twice"}`);
  check(!missing.length, `not there: ${missing}`);
  // Nothing more is needed from here on
  await v.context.setOffline(true); v.asked.length = 0;
  for (let n = 2; n <= 8; n++) await v.next();
  check(!v.asked.some((u) => u.startsWith(URL0)), `in the middle of the tour it asks for ${v.asked}`);
  check(await v.page.evaluate(() => document.querySelector("#tour").dataset.step) === "8", "it doesn't get to the end without a network");
  await v.context.close();
  // The live tour reads its content below /finder/, too
  const live = await visitor(false); await live.open("#home"); missing.length = 0; live.asked.length = 0; await live.start();
  check(live.asked.some((u) => u.endsWith(`${BELOW}js/tour/content.json?v=${STAMP}`)) && !missing.length, `the content of the live tour: ${live.asked.filter((u) => /content/.test(u))}, not there: ${missing}`);
  await live.context.close();
}

// The pictures next to the live tour, step by step. Photos and the map don't count: they are never the same. Compared at a third of
// the size, so that half a px here or there doesn't matter
const loose = (v) => v.page.evaluate(() => [...document.querySelectorAll("img, canvas, .nopic, #mv .gl, #pins")].filter((e) => !e.closest("#tour") && e.getClientRects().length)
  .map((e) => { const r = e.getBoundingClientRect(); return [r.left - 4, r.top - 4, r.width + 8, r.height + 8]; }));
const differs = (canvas, a, b, boxes) => canvas.evaluate(async ([p, q, L]) => {
  const read = async (data) => {
    const im = new Image(); im.src = `data:image/png;base64,${data}`; await im.decode();
    const w = Math.round(im.width / 3), h = Math.round(im.height / 3), g = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, w, h); for (const box of L) g.clearRect(...box.map((x) => x / 3)); return g.getImageData(0, 0, w, h).data;
  };
  const [A, B] = [await read(p), await read(q)]; let all = 0, other = 0;
  for (let i = 0; i < A.length; i += 4) { if (A[i + 3] < 255) continue; all++; if ([0, 1, 2].some((k) => Math.abs(A[i + k] - B[i + k]) > 48)) other++; }
  return Math.round(1000 * other / all) / 10;
}, [a.toString("base64"), b.toString("base64"), boxes]);
async function alike(theme) {
  const v = await visitor(), live = await visitor(false), canvas = await (await browser.newContext()).newPage(), found = [];
  for (const x of [v, live]) { await x.open("#home", { theme }); await x.start(); }
  for (let n = 2; n <= 7; n++) { // step 1 scrolls to another place with Animations off
    await v.next(); await live.next(); await v.page.waitForTimeout(600); await live.page.waitForTimeout(600);
    // without 3D graphics there is no map here: at steps 5 and 6 only the popup is compared
    const [x, y, width, height] = await v.page.evaluate((map) => { if (!map) return [0, 0, innerWidth, innerHeight]; const r = document.querySelector("#tour").stage.pop.e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }, n === 5 || n === 6);
    const boxes = (await loose(live)).filter(([, , w, h]) => w < 380 || h < 500).map(([l, t, w, h]) => [l - x, t - y, w, h]), clip = { x, y, width, height };
    const a = await live.page.screenshot({ clip }), b = await v.page.screenshot({ clip }), share = await differs(canvas, a, b, boxes);
    found.push(`${share}%`); check(share < 4, `step ${n}, ${theme}: ${share}% of the picture isn't as on the site. Look at it, and run node scripts/render_tour.mjs`);
    if (SHOTS) { writeFileSync(join(SHOTS, `alike-${theme}-${n}-site.png`), a); writeFileSync(join(SHOTS, `alike-${theme}-${n}-picture.png`), b); }
  }
  await v.context.close(); await live.context.close(); return found.join(" ");
}

// A tour that is over is gone from memory, with its 34 pictures. And every page is as it was, wherever it began
async function afterwards() {
  const v = await visitor(), mine = { theme: "light", spaceF: { calm: 1 }, mensaHide: { pork: -1 }, favs: ["space:mine"], showTrucks: true, outside: ["velo"] };
  const cleaner = await v.context.newCDPSession(v.page); // empties the browser's memory of what nobody needs any more
  const state = () => v.page.evaluate(() => [location.hash, Math.round(scrollY), document.documentElement.className, document.querySelectorAll("dialog[open], #bsheet, #dmenu").length, document.querySelector("#main").textContent.replace(/\d+ min ago/g, ""), JSON.stringify(Object.entries(localStorage).filter(([k]) => !/^(tour|addApp)$/.test(k)).sort())].join(" | "));
  for (const hash of ["#home", "#study", "#rooms", "#mensa", "#map", "#predict", "#saved"]) {
    await v.open(hash, mine); await v.page.evaluate(() => scrollTo(0, 300)); await v.page.waitForTimeout(150);
    const was = await state(); await v.start(); await v.page.evaluate(() => { window.gone = new WeakRef(document.querySelector("#tour")); });
    await v.next(); await v.skip(); await v.page.waitForTimeout(150);
    check((await state()) === was, `${hash}: it was "${was.slice(0, 160)}", now it is "${(await state()).slice(0, 160)}"`);
    let kept = true; for (let i = 0; i < 15 && kept; i++) { await cleaner.send("HeapProfiler.collectGarbage"); await v.page.waitForTimeout(i ? 700 : 100); kept = await v.page.evaluate(() => !!window.gone.deref()); }
    check(!kept, `${hash}: the tour is still in memory`);
  }
  await v.context.close();
}

const from = Date.now(), said = [];
for (const [name, part] of [["addresses", addresses], ["dark", () => alike("dark")], ["light", () => alike("light")], ["afterwards", afterwards]]) said.push(`${name}: ${await part().catch((e) => { problems.push(`${name}: ${e.message.split("\n")[0]}`); }) ?? "done"}`);
await browser.close(); server.close(); rmSync(published, { recursive: true });
if (process.env.VERBOSE) console.log(said.join("\n"));
console.log(problems.length ? [...new Set(problems)].join("\n") : `tour pictures ok: ${count} checks in ${Math.round((Date.now() - from) / 1000)} s`);
process.exit(problems.length ? 1 : 0);
