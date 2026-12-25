// For test_offline_browser.mjs: a server that can be slow, silent or break off, the site published on it (published.mjs) with the data of the
// guided tour (always the same Wednesday at 11:00), and visitors whose browser is closed and opened again. The real sw.js runs.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { fakeD1, fakeKv } from "./fake_cloudflare.mjs";
import { publish } from "./published.mjs";

const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"))); }
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain", ".webmanifest": "application/manifest+json" };
const BELOW = "/finder/", wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/* ---- The data: the tour's Wednesday, with a menu and bookings for its week ---- */
const tour = JSON.parse(readFileSync(new URL("../site/js/tour/content.json", import.meta.url), "utf8"));
export const MOMENT = Date.parse(`${tour.moment}+02:00`);
const day = (n) => new Date(MOMENT + n * 864e5).toISOString().slice(0, 10);
function dataFiles() {
  const files = { "closures.txt": "", "exam_hours.txt": "", "health.json": { ok: true, problems: [] }, "weather.json": {}, "foodtrucks.json": { v: 3, generated: tour.moment, places: {}, trucks: {}, visits: [], season: { spans: {} } }, "eth_extra.json": {}, "outdoor.json": { velo: [], water: [] }, "status.json": { at: tour.moment }, "forecast.json": { spaces: {} }, "uzh_spaces.json": { spaces: [] }, "menu_history.json": {}, ...structuredClone(tour.files) };
  for (const room of files["rooms.json"].rooms) room.busy = [-2, -1, 0, 1, 2].flatMap((n) => room.busy.map((span) => span.map((time) => day(n) + time.slice(10))));
  // the menu of that day and what is usual then, on every day of its week
  const menus = files["menus.json"], week = [-2, -1, 0, 1, 2].map(day), today = day(0);
  menus.dishes = week.flatMap((date) => menus.dishes.filter((d) => d.date === today).map((d) => ({ ...d, date })));
  for (const m of Object.values(menus.mensas)) { if (m.days?.[today]) m.days = Object.fromEntries(week.map((date) => [date, m.days[today]])); if (m.official) m.official = week; }
  for (const s of Object.values(files["forecast.json"].spaces)) s.days = s.days.map((levels, i) => (i < 5 ? s.days[2] : levels));
  files["rooms.json"].generated = `${day(0)}T06:00:00+02:00`;
  return Object.fromEntries(Object.entries(files).map(([name, x]) => [name, typeof x === "string" ? x : JSON.stringify(x)]));
}

/* ---- The server. mode: "" as usual, "off" nobody there, "silent" takes a question and never answers, a number: that many ms for each
   answer, "half": breaks off in the middle of an answer. only: a pattern of what the mode is for ---- */
export const net = { mode: "", only: null, site: "", asked: [], bytes: 0, data: dataFiles(), service: null, sent: [] };
const sockets = new Set();
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), path = decodeURIComponent(url.pathname), mode = !net.only || net.only.test(path) ? net.mode : "";
  if (mode === "off") return req.socket.destroy();
  if (mode === "silent") { req.socket.silent = true; return; }
  if (typeof mode === "number") { req.socket.silent = true; await wait(mode); req.socket.silent = false; if (req.socket.destroyed) return; }
  if (path.startsWith("/service")) {
    const chunks = []; for await (const c of req) chunks.push(c);
    if (req.method !== "GET" && req.method !== "OPTIONS") net.sent.push(`${path.slice(8)} ${Buffer.concat(chunks)}`);
    const answer = await net.service.fetch(new Request(`https://x${path.slice(8)}`, { method: req.method, headers: { Origin: "https://polyuni.github.io", "Content-Type": "application/json" }, body: chunks.length ? Buffer.concat(chunks) : undefined }), net.env);
    return res.writeHead(answer.status, { "Content-Type": "application/json" }).end(Buffer.from(await answer.arrayBuffer()));
  }
  const file = path.startsWith(BELOW) ? path.slice(BELOW.length) || "index.html" : "";
  let body; try { if (file.startsWith("data/")) { body = net.data[file.slice(5)]; if (body == null) throw new Error("no data"); body = Buffer.from(body); } else body = await readFile(join(net.site, file)); } catch { net.asked.push(`404 ${file}`); return res.writeHead(404, { "Content-Type": "text/plain" }).end(); }
  net.asked.push(file);
  const type = TYPE[extname(file)] || "text/plain", etag = `"${createHash("sha1").update(body).digest("hex")}"`, head = { "Content-Type": type, ETag: etag, "Cache-Control": "max-age=600" }; // as GitHub Pages
  if (mode !== "half" && req.headers["if-none-match"] === etag) return res.writeHead(304, head).end();
  if (/text|json|svg/.test(type)) { body = gzipSync(body); head["Content-Encoding"] = "gzip"; }
  if (mode === "half") { res.writeHead(200, { ...head, "Content-Length": body.length }); res.write(body.subarray(0, body.length >> 1)); return setTimeout(() => req.socket.destroy(), 50); }
  net.bytes += body.length; res.writeHead(200, { ...head, "Content-Length": body.length }).end(body);
}).listen(0);
server.on("connection", (s) => { sockets.add(s); s.on("close", () => sockets.delete(s)); });
await new Promise((ok) => server.once("listening", ok));
export const ORIGIN = `http://localhost:${server.address().port}`, HOME = ORIGIN + BELOW;
export const close = () => { for (const s of sockets) s.destroy(); server.close(); };
// From now on the network is like this. Whatever is still open ends, as when the reception changes
export function network(mode, only = null) { Object.assign(net, { mode, only }); for (const s of sockets) if (mode === "off" || s.silent) s.destroy(); }
export async function freshService() { net.env = { FAVS: fakeKv(), DB: await fakeD1() }; net.service = (await import(`../sync/worker.js?offline${Math.random()}`)).default; net.sent = []; }
await freshService();

// A version of the site. The service is on this server, and sw.js lives on the tour's Wednesday as the pages do
const AHEAD = MOMENT - Date.now();
export const version = (change = () => {}) => publish((site) => {
  const put = (file, from, to) => { const at = join(site, file), text = readFileSync(at, "utf8"); if (!text.includes(from)) throw new Error(`${file}: no ${from}`); writeFileSync(at, text.replace(from, to)); };
  put("sync.js", "https://polyuni-sync.lolhalolha131.workers.dev", `${ORIGIN}/service`);
  put("sw.js", "// Offline mode", `{ const real = Date.now; Date.now = () => real() + ${AHEAD}; }\n// Offline mode`);
  put("index.html", '<script src="js/test/load.js"></script>', "");
  rmSync(join(site, "data"), { recursive: true, force: true }); mkdirSync(join(site, "data"));
  for (const [name, text] of Object.entries(net.data)) writeFileSync(join(site, "data", name), text);
  change(site, put);
});

/* ---- Visitors ---- */
const folder = () => mkdtempSync(join(tmpdir(), "visitor-"));
// days: how many days after that Wednesday it is; kept: what is in the browser's storage at first
export async function visitor({ width = 390, height = 844, dir = folder(), days = 0, kept = {}, isNew = false, ...more } = {}) {
  const phone = width <= 760, problems = [];
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width, height }, isMobile: phone, hasTouch: phone, timezoneId: "Europe/Zurich", locale: "en-GB", proxy: { server: "http://127.0.0.1:9", bypass: "localhost" }, ...more });
  await ctx.addInitScript(({ ahead, start }) => {
    const Real = Date; globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + ahead])); } static now() { return Real.now() + ahead; } };
    if (location.protocol !== "about:" && !localStorage.getItem("tour")) for (const [k, v] of Object.entries(start)) localStorage.setItem(k, v);
  }, { ahead: AHEAD + days * 864e5, start: isNew ? {} : { tour: '{"done":true}', addApp: '{"off":true}', ...kept } });
  const page = ctx.pages()[0] || await ctx.newPage(), v = { ctx, page, dir, problems, phone };
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(m.text()); });
  v.wait = (ms) => page.waitForTimeout(ms);
  v.open = async (hash = "", { ready = "#main .view, #main .mapv", ms = 30e3 } = {}) => { await page.goto("about:blank"); const since = Date.now(); await page.goto(HOME + hash, { waitUntil: "commit" }); await page.waitForSelector(ready, { timeout: ms }); return Date.now() - since; };
  v.text = (q = "body") => page.evaluate((x) => [...document.querySelectorAll(x)].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s+/g, " ").trim()).join(" | "), q);
  v.press = async (q) => { await page.locator(q).first().scrollIntoViewIfNeeded(); await page.locator(q).first().click(); await v.wait(250); };
  v.stored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  // what sw.js says it has (the row in Settings)
  v.status = () => page.evaluate(() => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = (e) => ok(e.data); if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ status: true }, [c.port2]); else ok(null); }));
  v.copies = () => page.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (name) => [name, (await (await caches.open(name)).keys()).length]))));
  // the versions of the site that are complete
  v.complete = () => page.evaluate(async () => { let n = 0; for (const name of await caches.keys()) if (name.startsWith("rf-app-") && await (await caches.open(name)).match(new URL("ready", location.href.split("#")[0]).href)) n++; return n; });
  v.until = async (is, ms = 20e3) => { const end = Date.now() + ms; while (!await is()) { if (Date.now() > end) return false; await v.wait(200); } return true; };
  v.ready = async (ms = 60e3) => { const end = Date.now() + ms; let s; while (!(s = await v.status())?.ready) { if (Date.now() > end) throw new Error(`never ready: ${JSON.stringify(s)}`); await v.wait(250); } return s; };
  v.settings = async () => { await page.evaluate(() => document.querySelector("#menuBtn").click()); await v.wait(200); await v.press("#dmenu [data-act=prefs]"); await v.wait(500); };
  v.shot = (path) => page.screenshot({ path });
  return v;
}
