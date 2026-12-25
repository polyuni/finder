// The guided tour in WebKit, the engine of Safari and of every browser on an iPhone: the tour from pictures through all its steps on
// phones of several sizes, and the live tour on a phone and a desktop. scripts/test_tour.mjs does the same in Chromium, more thoroughly.
// WebKitGTK isn't Safari: another graphics system, no notch, no touch, no memory limit of a phone. It finds what this engine doesn't know.
// Needs Linux with WebKitGTK and Xvfb (apt install webkit2gtk-driver xvfb) and data in site/data; without them it says so and ends well.
//   node scripts/test_tour_webkit_browser.mjs [folder for screenshots]      ONLY=iphone runs the parts with that in their name
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

const SITE = new URL("../site/", import.meta.url).pathname, SHOTS = process.argv[2], sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const inPath = (name) => (process.env.PATH || "").split(":").map((dir) => join(dir, name)).find(existsSync);
const LIB = "/usr/lib", BROWSER = existsSync(LIB) && readdirSync(LIB).flatMap((d) => ["4.1", "4.0"].map((v) => join(LIB, d, `webkit2gtk-${v}`, "MiniBrowser"))).find(existsSync);
const DRIVER = inPath("WebKitWebDriver"), XVFB = inPath("Xvfb");
if (!DRIVER || !BROWSER || !XVFB || !existsSync(join(SITE, "data/spaces.json"))) {
  console.log(`tour in WebKit: skipped, missing: ${[!DRIVER && "WebKitWebDriver", !BROWSER && "MiniBrowser", !XVFB && "Xvfb", !existsSync(join(SITE, "data/spaces.json")) && "site/data"].filter(Boolean).join(", ")}`);
  process.exit(0);
}

/* ---- The site, with a few lines in front of it: they note errors, how long each frame took and whether the tour scrolls itself ---- */
const NOTES = `<script>{
  const notes = window.notes = { errors: [], frames: [], scrolled: 0 }; let last = 0;
  addEventListener("error", (e) => { if (e.message) notes.errors.push(e.message); });
  addEventListener("unhandledrejection", (e) => notes.errors.push("not caught: " + e.reason));
  for (const kind of ["error", "warn"]) { const real = console[kind]; console[kind] = (...a) => { notes.errors.push(a.join(" ")); real.apply(console, a); }; }
  const beat = (t) => { if (last) notes.frames.push(Math.round(t - last)); last = t; notes.scrolled = Math.max(notes.scrolled, document.querySelector("#tour")?.scrollTop || 0); requestAnimationFrame(beat); }; requestAnimationFrame(beat);
}</script>`;
const TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" };
const asked = [];
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname); asked.push(path);
  try {
    let body = await readFile(join(SITE, path.endsWith("/") ? `${path}index.html` : path));
    if (path === "/") body = body.toString().replace("<head>", `<head>${NOTES}`);
    res.writeHead(200, { "Content-Type": TYPE[extname(path)] || (path.endsWith("/") ? "text/html" : "text/plain") }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0, "127.0.0.1");
await new Promise((ok) => { server.once("listening", ok); });
const ROOT = `http://localhost:${server.address().port}/`;

/* ---- The browser, through the plain WebDriver protocol ---- */
const PORT = 4470, SCREEN = ":97", BAR = 20; // px, what is left of the browser's own bar
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
// Without this look its bar needs 447 px, wider than any phone
const config = mkdtempSync(join(tmpdir(), "webkit-")); mkdirSync(join(config, "gtk-3.0"));
writeFileSync(join(config, "gtk-3.0/gtk.css"), "* { min-width: 0; min-height: 0; padding: 0; margin: 0; border-width: 0; font-size: 1px; } image { -gtk-icon-transform: scale(.05); }");
const screen = spawn(XVFB, [SCREEN, "-screen", "0", "2200x3000x24"], { stdio: "ignore" }); await sleep(1000);

async function command(method, path, body) {
  const answer = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, body: body && JSON.stringify(body) }), { value } = await answer.json();
  if (!answer.ok) throw new Error(`${value.error}: ${value.message}`);
  return value;
}
// sharp: how many pixels a px has. Its own driver each time: the size of a pixel is fixed when it starts
async function browser({ agent, width, height, sharp = 1 }) {
  const env = { ...process.env, DISPLAY: SCREEN, GDK_BACKEND: "x11", GDK_SCALE: `${sharp}`, XDG_CONFIG_HOME: config, LIBGL_ALWAYS_SOFTWARE: "1" };
  const driver = spawn(DRIVER, [`--port=${PORT}`], { env, stdio: "ignore" }); await sleep(700);
  // a dead proxy: other sites stay out of it
  const args = ["--automation", `--user-agent=${agent}`, "--proxy=http://127.0.0.1:9", "--ignore-host=localhost", "--ignore-host=127.0.0.1"];
  const { sessionId, capabilities } = await command("POST", "/session", { capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary: BROWSER, args } } } });
  const S = `/session/${sessionId}`, b = {
    version: capabilities.browserVersion,
    go: (url) => command("POST", `${S}/url`, { url }),
    // f runs in the page
    run: (f, ...args) => command("POST", `${S}/execute/sync`, { script: `return (${f}).apply(null, arguments)`, args }),
    size: (w, h) => command("POST", `${S}/window/rect`, { x: 0, y: 0, width: w, height: h + BAR }),
    shot: async (name) => { if (SHOTS) writeFileSync(join(SHOTS, `webkit-${name}.png`), Buffer.from(await command("GET", `${S}/screenshot`), "base64")); },
    async until(f, ms, what) { for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await b.run(f)) return; throw new Error(`waited for ${what}`); },
    async end() { await command("DELETE", S).catch(() => {}); driver.kill(); await sleep(300); },
  };
  await b.size(width, height); return b;
}
// MB of memory that the page's process uses
const memory = () => Math.max(0, ...readdirSync("/proc").filter((p) => /^\d+$/.test(p)).map((p) => {
  try { const s = readFileSync(`/proc/${p}/status`, "utf8"); return /^Name:\s+WebKitWebProces/m.test(s) ? Math.round(+s.match(/RssAnon:\s+(\d+)/)[1] / 1024) : 0; } catch { return 0; }
}));

/* ---- A visitor ---- */
const problems = [], said = []; let count = 0;
async function visitor(name, options) {
  const b = await browser(options), v = { ...b, name, where: name, asked };
  v.check = (ok, what) => { count++; if (!ok) problems.push(`${v.where}: ${what}`); };
  v.click = (q) => b.run((x) => { const e = document.querySelector(x); if (!e) throw new Error(`nothing to click: ${x}`); e.click(); }, q);
  v.open = async (hash, store = {}) => {
    await b.go(`${ROOT}robots.txt`);
    await b.run((s) => { localStorage.clear(); for (const [k, x] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(x)); }, { at: "HG", ...store });
    await b.go(`${ROOT}?n=${count}${hash}`);
    await b.until(() => !!document.querySelector("#main")?.firstChild, 20e3, "the page");
  };
  v.done = () => b.until(() => { const t = document.querySelector("#tour"); return !!t?.dataset.step && !t.matches(".busy, .t-loads"); }, 60e3, "the end of a step");
  v.start = async (which = "start") => {
    await v.click("#menuBtn"); await v.click('#dmenu [data-act="tour"]'); await v.done(); await v.shot(`${name}-0`);
    await v.click(`#tour [data-a="${which}"]`); await b.until(() => +document.querySelector("#tour").dataset.step > 0, 30e3, "the first step");
  };
  v.gone = () => b.until(() => !document.querySelector("#tour"), 10e3, "the end of the tour");
  // Errors since the last time. Photos and the sync service can't be reached here
  // three.min.js always says this when it is loaded, it is no problem of the tour
  v.errors = async () => { for (const e of await b.run(() => window.notes.errors.splice(0))) if (!/^Scripts "build\/three\.js"|Failed to load|access control|network|connect|Load failed|WebGL/i.test(e)) problems.push(`${v.where}: ${e}`); };
  return v;
}
// The frame, the figure, the text box and the popup of a finished step
const look = (v) => v.run(() => {
  const { stage } = document.querySelector("#tour"), c = document.querySelector("#tour .t-card").getBoundingClientRect(), f = stage.F.slice(0, 4), pop = stage.pop?.e.getBoundingClientRect();
  return { f, text: document.querySelector("#tour .t-k").textContent, X: stage.X, dim: stage.dimA, W: innerWidth, H: innerHeight, card: [c.left, c.top, c.right, c.bottom], pictures: !!document.querySelector("#tour .t-pages"),
    pop: pop && [pop.left, pop.top, pop.right, pop.bottom], over: Math.min(c.right, f[0] + f[2]) - Math.max(c.left, f[0]) > 1 && Math.min(c.bottom, f[1] + f[3]) - Math.max(c.top, f[1]) > 1,
    unpainted: [...document.querySelectorAll("#tour .t-world img")].filter((e) => !e.complete || !e.naturalWidth).length };
});
async function good(v, n, pictures) {
  const s = await look(v), [x, y, w, h] = s.f; v.where = `${v.name}, step ${n}`;
  v.check(s.text.endsWith(`step ${n} of 7`), `the text box says "${s.text}"`);
  v.check(s.pictures === pictures, s.pictures ? "it shows pictures" : "it doesn't show pictures");
  v.check(x >= 0 && y >= 0 && x + w <= s.W && y + h <= s.H && w > 40 && h > 40, `the frame is ${s.f}, the window ${s.W} x ${s.H}`);
  v.check(!s.over, `the text box ${s.card} covers the frame ${s.f}`);
  v.check(s.X?.[0] > 0 && s.X[0] < s.W && s.X[1] > 30 && s.X[1] <= s.H + 6, `he stands at ${s.X}`);
  v.check(s.dim > .5, "the page isn't dimmed");
  v.check(await v.run(() => window.notes.scrolled) === 0, "the dialog of the tour scrolls, so its cards jump"); // WebKit scrolls to what has the focus
  v.check(s.card[0] >= 0 && s.card[1] >= 0 && s.card[2] <= s.W && s.card[3] <= s.H + 1, `the text box is at ${s.card}`);
  v.check(!s.unpainted, `${s.unpainted} pictures aren't there`);
  if (pictures) v.check(!!s.pop === n > 1, `the popup is at ${s.pop}`);
  await v.shot(`${v.name}-${n}`); await v.errors();
}
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] || 0;

/* ---- The parts ---- */
// Every step with all its motion: how long the frames took, how much memory it needed. Then a skip, and everything is as it was
async function moving(name, options, pictures) {
  const v = await visitor(name, options), state = () => v.run(() => [location.hash, Math.round(scrollY), document.documentElement.className, document.querySelectorAll("dialog[open], #bsheet, #dmenu").length, JSON.stringify(Object.entries(localStorage).filter(([k]) => !/^(tour|addApp)$/.test(k)).sort())].join(" "));
  await v.open("#mensa", { theme: options.theme, showTrucks: true, mensaHide: { pork: -1 } }); await sleep(500);
  const was = await state(), before = memory(); v.asked.length = 0;
  await v.start(); v.check(v.asked.some((p) => p.includes("/img/tour/")) === pictures, "which pictures it loads"); await v.run(() => { window.notes.frames.length = 0; });
  for (let n = 1; n <= 7; n++) {
    v.where = `${name}, step ${n}`;
    await v.done(); const frames = await v.run(() => window.notes.frames.splice(0));
    said.push(`${name}, step ${n}: ${frames.length} frames, middle ${middle(frames)} ms, longest ${Math.max(0, ...frames)} ms, over 50 ms: ${frames.filter((t) => t > 50).length}, memory ${memory()} MB (${before} before)`);
    await good(v, n, pictures);
    if (n < 7) await v.click("#tour [data-a=next]");
    await sleep(60);
  }
  await v.click("#tour [data-a=next]"); await sleep(1500); await v.shot(`${name}-end`); await v.done();
  await v.click("#tour [data-a=start]"); await sleep(500); await v.click("#tour [data-a=skip]"); await v.gone(); await sleep(500);
  v.where = `${name}, afterwards`; v.check((await state()) === was, `it was ${was}, now it is ${await state()}`); await v.shot(`${name}-after`); await v.errors();
  said.push(`${name}, afterwards: memory ${memory()} MB`); await v.end();
}
// Every step at once, on phones of other sizes
async function sizes(list) {
  const v = await visitor("iphone sizes", { agent: IPHONE, width: 390, height: 664 });
  for (const [w, h] of list) {
    await v.size(w, h); v.name = `iphone ${w}x${h}`; await v.open("#home", { still: true }); await v.run(() => { globalThis.tourAtOnce = true; }); await v.start();
    for (let n = 1; n <= 7; n++) { await v.done(); await good(v, n, true); if (n < 7) await v.click("#tour [data-a=next]"); await sleep(60); }
    await v.click("#tour [data-a=skip]"); await v.gone();
  }
  await v.end();
}
// Safari's bars come and go: the window gets higher or lower once a step is finished, and in the middle of its movements
async function bars() {
  const v = await visitor("iphone bars", { agent: IPHONE, width: 390, height: 664 }), LOW = 664, HIGH = 746;
  const fits = async (n, what) => {
    const s = await v.run(() => {
      const { stage } = document.querySelector("#tour"), want = stage.cut(stage.measure(stage.cs.s));
      return { F: stage.F.slice(0, 4), want, pop: !!stage.pop && getComputedStyle(stage.pop.e).visibility === "visible", dim: stage.dim.c.clientHeight, H: innerHeight };
    });
    v.where = `iphone bars, step ${n}, ${what}`;
    v.check(s.want.slice(0, 4).every((x, i) => Math.abs(x - s.F[i]) <= 2), `the frame is ${s.F.map(Math.round)} instead of ${s.want.slice(0, 4).map(Math.round)}`);
    v.check(s.pop === n > 1, s.pop ? "a popup is open" : "the popup is gone");
    v.check(s.dim >= s.H, `only ${s.dim} of ${s.H} px are dimmed`);
  };
  await v.open("#home"); await v.start();
  for (let n = 1; n <= 7; n++) {
    await v.done(); await v.size(390, HIGH); await sleep(900); await fits(n, "higher"); await v.size(390, LOW); await sleep(900); await fits(n, "lower again");
    if (n < 7) { await v.click("#tour [data-a=next]"); await sleep(200 + 350 * n); await v.size(390, HIGH); await v.done(); await sleep(900); await fits(n + 1, "higher on the way"); await v.size(390, LOW); await sleep(500); }
  }
  await v.errors(); await v.end();
}
const PARTS = [
  ["iphone dark", () => moving("iphone dark", { agent: IPHONE, width: 390, height: 664, sharp: 2, theme: "dark" }, true)],
  ["iphone light", () => moving("iphone light", { agent: IPHONE, width: 393, height: 852, sharp: 2, theme: "light" }, true)],
  ["iphone sizes", () => sizes([[320, 568], [375, 553], [375, 667], [430, 932]])],
  ["iphone bars", bars],
  ["live phone", () => moving("live phone", { agent: MAC, width: 390, height: 844 }, false)],
  ["live desktop", () => moving("live desktop", { agent: MAC, width: 1440, height: 900 }, false)],
].filter(([name]) => !process.env.ONLY || name.includes(process.env.ONLY));
const from = Date.now();
for (const [name, part] of PARTS) await part().catch((e) => problems.push(`${name}: ${e.message}`));
screen.kill(); server.close();
if (process.env.VERBOSE) console.log(said.join("\n"));
console.log(problems.length ? [...new Set(problems)].join("\n") : `tour in WebKit ok: ${count} checks in ${Math.round((Date.now() - from) / 1000)} s`);
process.exit(problems.length ? 1 : 0);
