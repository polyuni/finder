// For the tests that need a browser (test_*_browser.mjs): the site on localhost, the real Worker (sync/worker.js) behind it with a pretend KV
// and D1, visitors, and what every page has to keep to: contrast, width. Needs Playwright and data in site/data. Nothing goes over the network.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { execSync } from "node:child_process";
import { fakeD1, fakeKv } from "./fake_cloudflare.mjs";

const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"))); }
const SITE = new URL("../site/", import.meta.url).pathname, SERVICE = "polyuni-sync"; // the start of the service's name, see SYNC_URL in site/sync.js
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
// A file of the site by its address: [status, type, body]
async function fileAt(address) {
  const path = decodeURIComponent(address), folder = path.endsWith("/");
  try { return [200, folder ? TYPE[".html"] : TYPE[extname(path)] || "text/plain", await readFile(join(SITE, folder ? `${path}index.html` : path))]; } catch { return [404, "text/plain", ""]; }
}
const server = createServer(async (req, res) => { const [status, type, body] = await fileAt(new URL(req.url, "http://x").pathname); res.writeHead(status, { "Content-Type": type }); res.end(body); }).listen(0);
await new Promise((ok) => server.once("listening", ok));
export const URL0 = `http://localhost:${server.address().port}/`, ORIGIN = new URL(URL0).origin;
export const PUBLISHED = "https://polyuni.github.io/finder/"; // where a visitor with "published" sees the site: these files too, nothing is loaded from there
const browser = await chromium.launch({ proxy: { server: "http://127.0.0.1:9", bypass: "localhost" } }); // a dead proxy: whatever a page asks of another site ends here

/* ---- What went wrong. test.where says in which part ---- */
export const test = { where: "", problems: [], count: 0, shots: process.argv[2] };
export const check = (ok, what) => { test.count++; if (!ok) test.problems.push(`${test.where}: ${what}`); };
export async function finish(name) {
  await browser.close(); server.close();
  console.log(test.problems.length ? [...new Set(test.problems)].join("\n") : `${name} ok: ${test.count} checks`);
  process.exit(test.problems.length ? 1 : 0);
}

/* ---- The service: service.env and service.worker are the ones of now. A page may get another answer from its visitor's "service" ---- */
let workers = 0;
export const service = {
  env: null, worker: null,
  async fresh({ db = true } = {}) { service.env = { FAVS: fakeKv(), ...(db ? { DB: await fakeD1() } : {}) }; service.worker = (await import(`../sync/worker.js?browser${++workers}`)).default; },
};
export const answers = (body, status = 200) => (r) => r.fulfill({ status, json: body, headers: { "access-control-allow-origin": "*" } });

/* ---- A visitor with a browser of their own ---- */
// service: "real" (the Worker) or a function that answers instead; kept: what the browser's storage has, isNew: nothing at all, as on a first visit
// published: at the site's real address and not steered by a program, as far as the page can tell (only then visits are counted)
export async function visitor({ width = 390, height = 844, theme = "dark", service: how = "real", kept = {}, isNew = false, published = false } = {}) {
  const phone = width <= 760, ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", isMobile: phone, hasTouch: phone }), page = await ctx.newPage(), asked = [], loaded = [];
  const start = { theme: JSON.stringify(theme), tour: '{"done":true}', addApp: '{"off":true}', ...kept };
  if (!isNew) await ctx.addInitScript((all) => { if (location.protocol !== "about:" && !localStorage.getItem("theme")) for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, start);
  const home = published ? PUBLISHED : URL0, origin = new URL(home).origin, v = { page, ctx, asked, loaded, phone, service: how, home, missing: null };
  if (published) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  await ctx.route((u) => u.origin !== ORIGIN, async (r) => {
    const q = r.request(), url = new URL(q.url());
    if (published && url.href.startsWith(PUBLISHED)) { const [status, contentType, body] = v.missing?.test(url.pathname) ? [404, "text/plain", ""] : await fileAt(url.pathname.slice("/finder".length)); return r.fulfill({ status, contentType, body }); }
    if (!url.hostname.startsWith(SERVICE)) return r.abort();
    if (q.method() !== "OPTIONS") asked.push(`${q.method()} ${url.pathname}`);
    if (v.service !== "real") return v.service(r);
    const res = await service.worker.fetch(new Request(q.url(), { method: q.method(), headers: { Origin: origin, ...(q.headers().authorization && { Authorization: q.headers().authorization }) }, body: q.postData() || undefined }), service.env);
    return r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  page.on("request", (q) => { if (q.url().startsWith(origin)) loaded.push(new URL(q.url()).pathname); });
  page.on("pageerror", (e) => test.problems.push(`${test.where}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) test.problems.push(`${test.where}: ${m.text()}`); }); // photos of other sites are blocked here
  v.wait = (ms) => page.waitForTimeout(ms);
  v.open = async (hash, wait = 600) => { await page.goto("about:blank"); await page.goto(`${home}${hash}`); /* loaded again, also at the same address */ await page.waitForFunction(() => document.querySelector("#main .view, #main .mapv")); await v.wait(wait); };
  v.text = (q) => page.evaluate((x) => [...document.querySelectorAll(x)].filter((e) => e.checkVisibility()).map((e) => e.innerText.replace(/\s+/g, " ").trim()).join(" | "), q);
  v.there = (q) => page.evaluate((x) => [...document.querySelectorAll(x)].some((e) => e.checkVisibility()), q);
  v.press = async (q) => { await page.locator(q).first().scrollIntoViewIfNeeded(); await page.locator(q).first().click(); await v.wait(250); };
  v.focus = () => page.evaluate(() => { const e = document.activeElement; return e?.id ? `#${e.id}` : e?.dataset.act || e?.className || e?.localName; });
  v.stored = (key) => page.evaluate((k) => localStorage.getItem(k), key);
  v.shot = async (name) => { if (test.shots) await page.screenshot({ path: join(test.shots, `${name}.png`) }); };
  return v;
}

/* ---- What every page has to keep to ---- */
// Text whose contrast to what is under it is less than 4.5: [text, contrast]. Not for what stands on a photo
export const lowContrast = (page, q) => page.evaluate(async (sel) => {
  // a color that is still changing (.btn fades for 0.2 s) isn't the one people read
  await Promise.race([Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1000))]);
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data; return [r, g, b, a / 255]; };
  const light = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const under = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c[3] > .98) return c; } return rgba("white"); };
  const hasText = (e) => e.matches("input:not([type=checkbox], [type=radio]), textarea") || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
  return [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility() && !e.closest(":disabled") && hasText(e)).flatMap((e) => ["", ...(e.placeholder ? ["::placeholder"] : [])].map((part) => {
    const [a, b] = [light(rgba(getComputedStyle(e, part).color)), light(under(e))]; return [(e.textContent.trim() || e.id).slice(0, 30) + part, Math.round((Math.max(a, b) + .05) / (Math.min(a, b) + .05) * 100) / 100];
  })).filter(([, c]) => c < 4.5);
}, q);
// What is wider than its box, so that something is cut off or the page moves sideways
export const tooWide = (page, q) => page.evaluate((x) => [document.documentElement, ...document.querySelectorAll(x)].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.id || e.className || e.localName} ${e.scrollWidth} > ${e.clientWidth}`), q);
// Buttons that are lower than 40 px where a finger can hit them (::before makes some of them higher)
export const tooLow = (page, q) => page.evaluate((x) => [...document.querySelectorAll(x)].filter((e) => { if (!e.checkVisibility()) return false; const more = parseFloat(getComputedStyle(e, "::before").height) || 0; return Math.max(e.getBoundingClientRect().height, more) < 40; }).map((e) => e.textContent.trim() || e.id), q);
